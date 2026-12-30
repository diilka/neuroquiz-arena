"""sibrowser.ru browser, universal .siq (SI v4 / v5) parser, and theme splitter."""

from __future__ import annotations

import html
import io
import json
import logging
import re
import tempfile
import urllib.parse
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import httpx
from pydantic import BaseModel, Field

from backend.schemas import (
    FinalThemeItem,
    GamePack,
    MediaKind,
    QuestionItem,
    QuestionType,
    RoundData,
    ThemeItem,
)

logger = logging.getLogger(__name__)

SIQ_MEDIA_DIR = Path("data/siq_media")
SIQ_CACHE_DIR = Path("data/siq_cache")

MAX_SIQ_DOWNLOAD_BYTES = 300 * 1024 * 1024  # 300 MB (streamed on disk)
MAX_SIQ_MEDIA_DISK_BYTES = 1_200 * 1024 * 1024  # 1.2 GB disk cache cap

_ARTICLE_RE = re.compile(r"<article\b[^>]*>(.*?)</article>", re.DOTALL | re.IGNORECASE)
_PKG_ID_RE = re.compile(r'href="/packages/(\d+)"', re.IGNORECASE)
_TAG_STRIP_RE = re.compile(r"<[^>]+>")
_AUTHOR_RE = re.compile(r'itemprop="name"[^>]*>(.*?)</', re.DOTALL | re.IGNORECASE)
_TAG_LINK_RE = re.compile(r'href="/tags/[^"]*"[^>]*>(.*?)</a>', re.DOTALL | re.IGNORECASE)
_TIME_RE = re.compile(r"<time[^>]*>(.*?)</time>", re.DOTALL | re.IGNORECASE)

_SIQ_EXT_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
    ".svg": "image/svg+xml",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".oga": "audio/ogg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".aac": "audio/mp4",
    ".flac": "audio/flac",
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".webm": "video/webm",
}

_SI_TYPE_MAP: dict[str, QuestionType] = {
    "auction": "auction",
    "stake": "auction",
    "cat": "cat_in_bag",
    "bagcat": "cat_in_bag",
    "sponsored": "no_risk",
    "norisk": "no_risk",
    "forall": "for_all",
    "stakeall": "stake_self",
}


class SiBrowserPackSummary(BaseModel):
    """Summary of a pack listed on sibrowser.ru."""

    package_id: int
    title: str
    authors: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    date: str = ""
    logo_url: str
    direct_download_url: str


class SiBrowserThemePreview(BaseModel):
    """Preview metadata of one theme inside a .siq pack."""

    theme_key: str
    title: str
    questions_count: int
    has_multimedia: bool = False


class SiBrowserRoundPreview(BaseModel):
    """Preview metadata of one round inside a .siq pack."""

    round_number: int
    name: str
    themes: list[SiBrowserThemePreview] = Field(default_factory=list)


class SiBrowserPackPreview(BaseModel):
    """Structured preview of a .siq pack for selective theme import."""

    package_id: int
    title: str
    rounds: list[SiBrowserRoundPreview] = Field(default_factory=list)
    final_count: int = 0


class SiBrowserImportRequest(BaseModel):
    """Request to import selected themes from a sibrowser.ru package into a room."""

    package_id: int
    selected_theme_keys: list[str] = Field(default_factory=list)
    split_size: int = 5
    title: str = ""


class SiqUploadRequest(BaseModel):
    """Base64-encoded .siq file upload payload."""

    filename: str = "pack.siq"
    content_base64: str


def _clean_html_text(raw: str) -> str:
    text = _TAG_STRIP_RE.sub(" ", raw)
    text = html.unescape(text)
    return " ".join(text.split()).strip()


def _tag_name(el: ET.Element) -> str:
    return el.tag.rsplit("}", 1)[-1].lower()


def _save_siq_media(data: bytes, content_type: str) -> str:
    SIQ_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    token = f"siq_{uuid.uuid4().hex[:16]}"
    bin_path = SIQ_MEDIA_DIR / f"{token}.bin"
    meta_path = SIQ_MEDIA_DIR / f"{token}.meta"
    bin_path.write_bytes(data)
    meta_path.write_text(
        json.dumps({"content_type": content_type}),
        encoding="utf-8",
    )
    return token


async def search_sibrowser(query: str = "", page: int = 1) -> list[SiBrowserPackSummary]:
    """Search packages on sibrowser.ru and parse article cards."""
    params: dict[str, str | int] = {"page": max(1, page)}
    if query.strip():
        params["q"] = query.strip()

    async with httpx.AsyncClient(
        timeout=15.0,
        follow_redirects=True,
        headers={"User-Agent": "SvoyaIgraNeuroPack/1.0"},
    ) as client:
        resp = await client.get("https://www.sibrowser.ru/", params=params)
        resp.raise_for_status()
        body = resp.text

    results: list[SiBrowserPackSummary] = []
    seen_ids: set[int] = set()
    for block in _ARTICLE_RE.findall(body):
        id_match = _PKG_ID_RE.search(block)
        if not id_match:
            continue
        pkg_id = int(id_match.group(1))
        if pkg_id in seen_ids:
            continue
        seen_ids.add(pkg_id)

        title = ""
        title_link_re = re.compile(
            rf'<a[^>]*href="/packages/{pkg_id}"[^>]*>(.*?)</a>',
            re.DOTALL | re.IGNORECASE,
        )
        for m in title_link_re.finditer(block):
            candidate = _clean_html_text(m.group(1))
            if candidate:
                title = candidate
                break
        if not title:
            h_match = re.search(r"<h[1-4][^>]*>(.*?)</h[1-4]>", block, re.DOTALL | re.IGNORECASE)
            if h_match:
                title = _clean_html_text(h_match.group(1))
        if not title:
            title = f"Пакет #{pkg_id}"

        authors = [
            a for a in (_clean_html_text(m) for m in _AUTHOR_RE.findall(block)) if a
        ]
        tags = [
            t for t in (_clean_html_text(m) for m in _TAG_LINK_RE.findall(block)) if t
        ]
        time_match = _TIME_RE.search(block)
        date_str = _clean_html_text(time_match.group(1)) if time_match else ""

        results.append(
            SiBrowserPackSummary(
                package_id=pkg_id,
                title=title,
                authors=authors,
                tags=tags,
                date=date_str,
                logo_url=f"https://www.sibrowser.ru/packages/{pkg_id}/logo.webp",
                direct_download_url=f"https://www.sibrowser.ru/packages/{pkg_id}/direct_download",
            )
        )
    return results


def _build_zip_lookup(zf: zipfile.ZipFile) -> tuple[dict[str, str], dict[str, str]]:
    by_rel: dict[str, str] = {}
    by_name: dict[str, str] = {}
    for info in zf.infolist():
        if info.is_dir():
            continue
        norm = urllib.parse.unquote(info.filename).replace("\\", "/").lstrip("/")
        by_rel[norm.lower()] = info.filename
        base = Path(norm).name.lower()
        if base and base not in by_name:
            by_name[base] = info.filename
    return by_rel, by_name


def _resolve_siq_media(
    zf: zipfile.ZipFile,
    by_rel: dict[str, str],
    by_name: dict[str, str],
    ref_raw: str,
    media_hint: str,
) -> tuple[str, MediaKind] | None:
    cleaned = urllib.parse.unquote(ref_raw.strip().lstrip("@")).replace("\\", "/").lstrip("/")
    if not cleaned:
        return None

    candidates = [
        cleaned.lower(),
        f"images/{cleaned.lower()}",
        f"audio/{cleaned.lower()}",
        f"video/{cleaned.lower()}",
    ]
    zip_entry: str | None = None
    for cand in candidates:
        if cand in by_rel:
            zip_entry = by_rel[cand]
            break
    if zip_entry is None:
        zip_entry = by_name.get(Path(cleaned).name.lower())
    if zip_entry is None:
        return None

    try:
        data = zf.read(zip_entry)
    except Exception:
        return None
    if not data:
        return None

    hint_lower = media_hint.lower()
    if hint_lower == "image":
        media_kind: MediaKind = "image"
        default_mime = "image/jpeg"
    elif hint_lower in ("audio", "voice"):
        media_kind = "audio_clip"
        default_mime = "audio/mpeg"
    elif hint_lower == "video":
        media_kind = "muted_video"
        default_mime = "video/mp4"
    else:
        return None

    ext = Path(zip_entry).suffix.lower()
    content_type = _SIQ_EXT_MIME.get(ext, default_mime)
    token = _save_siq_media(data, content_type)
    return token, media_kind


def _extract_question_content(
    q_el: ET.Element,
    zf: zipfile.ZipFile,
    by_rel: dict[str, str],
    by_name: dict[str, str],
) -> tuple[str, MediaKind, str | None, str | None]:
    """Extract question text, media_kind, media_token, and cat_topic from SI v4 or v5 XML."""
    text_parts: list[str] = []
    media_kind: MediaKind = "none"
    media_token: str | None = None
    cat_topic: str | None = None

    for child in q_el:
        cname = _tag_name(child)
        # SI v5: <params><param name="question" type="content"><item ...>...</item></param></params>
        if cname == "params":
            for param in child:
                if _tag_name(param) != "param":
                    continue
                p_name = (param.attrib.get("name") or "").lower()
                if p_name == "theme" and (param.text or "").strip():
                    cat_topic = (param.text or "").strip()
                if p_name != "question":
                    continue
                for item in param:
                    if _tag_name(item) != "item":
                        continue
                    itype = (item.attrib.get("type") or "text").lower()
                    is_ref = (item.attrib.get("isRef") or "").lower() == "true"
                    val = (item.text or "").strip()
                    if not val:
                        continue
                    if itype in ("image", "audio", "voice", "video") and (is_ref or val.startswith("@")):
                        if media_token is None:
                            resolved = _resolve_siq_media(zf, by_rel, by_name, val, itype)
                            if resolved is not None:
                                media_token, media_kind = resolved
                    elif itype in ("text", "say", ""):
                        text_parts.append(val)
                    elif itype in ("image", "audio", "voice", "video") and media_token is None:
                        resolved = _resolve_siq_media(zf, by_rel, by_name, val, itype)
                        if resolved is not None:
                            media_token, media_kind = resolved
                        else:
                            text_parts.append(val)

        # SI v4: <scenario><atom type="image|audio|video|say|text">@file_or_text</atom></scenario>
        elif cname == "scenario":
            for atom in child:
                if _tag_name(atom) != "atom":
                    continue
                atype = (atom.attrib.get("type") or "text").lower()
                val = (atom.text or "").strip()
                if not val:
                    continue
                if atype in ("image", "audio", "voice", "video"):
                    if media_token is None:
                        resolved = _resolve_siq_media(zf, by_rel, by_name, val, atype)
                        if resolved is not None:
                            media_token, media_kind = resolved
                            continue
                if val.startswith("@") and media_token is None:
                    guess_type = "image"
                    ext = Path(val).suffix.lower()
                    if ext in (".mp3", ".ogg", ".oga", ".wav", ".m4a", ".aac", ".flac"):
                        guess_type = "audio"
                    elif ext in (".mp4", ".m4v", ".webm"):
                        guess_type = "video"
                    resolved = _resolve_siq_media(zf, by_rel, by_name, val, guess_type)
                    if resolved is not None:
                        media_token, media_kind = resolved
                        continue
                text_parts.append(val)

    question_text = "\n".join(p for p in text_parts if p).strip()
    if not question_text:
        if media_kind == "image":
            question_text = "Посмотрите на изображение и дайте ответ."
        elif media_kind == "audio_clip":
            question_text = "Прослушайте аудиофрагмент и дайте ответ."
        elif media_kind == "muted_video":
            question_text = "Посмотрите видеофрагмент и дайте ответ."
        else:
            question_text = "Вопрос без текста."

    return question_text, media_kind, media_token, cat_topic


def _extract_answers_and_comment(q_el: ET.Element) -> tuple[str, list[str], list[str], str]:
    accepted: list[str] = []
    rejected: list[str] = []
    comments: list[str] = []

    for child in q_el:
        cname = _tag_name(child)
        if cname == "right":
            for ans_el in child:
                if _tag_name(ans_el) == "answer" and (ans_el.text or "").strip():
                    accepted.append((ans_el.text or "").strip())
        elif cname == "wrong":
            for ans_el in child:
                if _tag_name(ans_el) == "answer" and (ans_el.text or "").strip():
                    rejected.append((ans_el.text or "").strip())
        elif cname == "info":
            for sub in child:
                if _tag_name(sub) == "comments" and (sub.text or "").strip():
                    comments.append((sub.text or "").strip())

    main_answer = accepted[0] if accepted else "Ответ"
    return main_answer, accepted or [main_answer], rejected, "\n".join(comments).strip()


def _extract_question_type(q_el: ET.Element) -> QuestionType:
    for child in q_el:
        if _tag_name(child) == "type":
            tname = (child.attrib.get("name") or "").strip().lower()
            return _SI_TYPE_MAP.get(tname, "standard")
    return "standard"


def _prune_siq_media_if_needed() -> None:
    """Keep extracted .siq media directory under MAX_SIQ_MEDIA_DISK_BYTES."""
    if not SIQ_MEDIA_DIR.is_dir():
        return
    try:
        bins = list(SIQ_MEDIA_DIR.glob("*.bin"))
        total = sum(p.stat().st_size for p in bins)
        if total <= MAX_SIQ_MEDIA_DISK_BYTES:
            return
        bins.sort(key=lambda p: p.stat().st_mtime)
        for p in bins:
            if total <= int(MAX_SIQ_MEDIA_DISK_BYTES * 0.8):
                break
            sz = p.stat().st_size
            p.unlink(missing_ok=True)
            p.with_suffix(".meta").unlink(missing_ok=True)
            total -= sz
    except Exception:
        pass


def parse_siq_file(archive_path: Path | io.BytesIO, source_label: str = "pack.siq") -> GamePack:
    """Parse a .siq archive from disk path or BytesIO into a GamePack with disk-backed media."""
    _prune_siq_media_if_needed()
    try:
        zf = zipfile.ZipFile(archive_path)
    except zipfile.BadZipFile as exc:
        raise ValueError("Файл не является корректным .siq (ZIP) архивом.") from exc

    with zf:
        by_rel, by_name = _build_zip_lookup(zf)
        xml_entry = by_rel.get("content.xml") or by_name.get("content.xml")
        if not xml_entry:
            raise ValueError("В архиве .siq не найден файл content.xml.")

        xml_bytes = zf.read(xml_entry)
        try:
            root = ET.fromstring(xml_bytes)
        except ET.ParseError as exc:
            raise ValueError(f"Ошибка разбора content.xml: {exc}") from exc

        pack_title = (root.attrib.get("name") or "").strip() or Path(source_label).stem or "SIQ Пак"
        rounds: list[RoundData] = []
        final_themes: list[FinalThemeItem] = []

        rounds_el = next((c for c in root if _tag_name(c) == "rounds"), None)
        if rounds_el is None:
            raise ValueError("В content.xml отсутствует секция <rounds>.")

        regular_round_num = 0
        for round_el in rounds_el:
            if _tag_name(round_el) != "round":
                continue
            r_type = (round_el.attrib.get("type") or "").strip().lower()
            themes_el = next((c for c in round_el if _tag_name(c) == "themes"), None)
            if themes_el is None:
                continue

            if r_type == "final":
                for theme_el in themes_el:
                    if _tag_name(theme_el) != "theme":
                        continue
                    t_title = (theme_el.attrib.get("name") or "").strip() or "Финал"
                    questions_el = next((c for c in theme_el if _tag_name(c) == "questions"), None)
                    if questions_el is None:
                        continue
                    first_q = next((c for c in questions_el if _tag_name(c) == "question"), None)
                    if first_q is None:
                        continue
                    q_text, _mk, _mt, _ct = _extract_question_content(first_q, zf, by_rel, by_name)
                    ans, acc, _rej, comment = _extract_answers_and_comment(first_q)
                    final_themes.append(
                        FinalThemeItem(
                            id=f"final_{len(final_themes) + 1}",
                            title=t_title,
                            question_text=q_text,
                            answer=ans,
                            accepted_answers=acc,
                            comment=comment,
                        )
                    )
                continue

            regular_round_num += 1
            round_themes: list[ThemeItem] = []
            for t_idx, theme_el in enumerate(themes_el):
                if _tag_name(theme_el) != "theme":
                    continue
                t_title = (theme_el.attrib.get("name") or "").strip() or f"Тема {t_idx + 1}"
                questions_el = next((c for c in theme_el if _tag_name(c) == "questions"), None)
                if questions_el is None:
                    continue

                questions: list[QuestionItem] = []
                q_counter = 0
                for q_el in questions_el:
                    if _tag_name(q_el) != "question":
                        continue
                    q_counter += 1
                    try:
                        raw_price = int(q_el.attrib.get("price") or (q_counter * 100 * regular_round_num))
                    except ValueError:
                        raw_price = q_counter * 100 * regular_round_num
                    if raw_price <= 0:
                        raw_price = q_counter * 100 * regular_round_num
                    base_price = max(100, raw_price // regular_round_num)
                    q_type = _extract_question_type(q_el)
                    q_text, media_kind, media_token, cat_topic = _extract_question_content(
                        q_el, zf, by_rel, by_name
                    )
                    ans, acc, rej, comment = _extract_answers_and_comment(q_el)

                    questions.append(
                        QuestionItem(
                            id=f"r{regular_round_num}_t{len(round_themes) + 1}_q{q_counter}",
                            base_price=base_price,
                            price=raw_price,
                            type=q_type,
                            cat_topic=cat_topic,
                            media_kind=media_kind,
                            media_effect="normal",
                            media_token=media_token,
                            question_text=q_text,
                            fallback_text=q_text,
                            answer=ans,
                            accepted_answers=acc,
                            rejected_answers=rej,
                            comment=comment,
                        )
                    )

                if questions:
                    round_themes.append(ThemeItem(title=t_title, questions=questions))

            if round_themes:
                rounds.append(
                    RoundData(
                        round_number=regular_round_num,
                        multiplier=regular_round_num,
                        themes=round_themes,
                    )
                )

    if not rounds:
        raise ValueError("В файле .siq не найдено ни одного раунда с вопросами.")

    return GamePack(
        pack_id=f"siq_{uuid.uuid4().hex[:10]}",
        title=pack_title,
        language="ru",
        rounds=rounds,
        final_themes=final_themes,
    )


def parse_siq_bytes(raw_bytes: bytes, source_label: str = "pack.siq") -> GamePack:
    """Parse an in-memory .siq archive (SI v4 or SI v5 XML) into a GamePack."""
    return parse_siq_file(io.BytesIO(raw_bytes), source_label=source_label)


async def load_or_download_sibrowser_pack(package_id: int) -> GamePack:
    """Load a parsed sibrowser.ru pack from disk cache or stream & parse it from disk."""
    SIQ_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_path = SIQ_CACHE_DIR / f"{package_id}.json"
    if cache_path.is_file():
        try:
            return GamePack.model_validate_json(cache_path.read_text(encoding="utf-8"))
        except Exception:
            pass

    url = f"https://www.sibrowser.ru/packages/{package_id}/direct_download"
    total = 0
    tmp_dl = tempfile.NamedTemporaryFile(
        dir=SIQ_CACHE_DIR, prefix=f"_dl_{package_id}_", suffix=".siq", delete=False
    )
    tmp_dl_path = Path(tmp_dl.name)
    try:
        with tmp_dl:
            async with httpx.AsyncClient(
                timeout=120.0,
                follow_redirects=True,
                headers={"User-Agent": "SvoyaIgraNeuroPack/1.0"},
            ) as client:
                async with client.stream("GET", url) as resp:
                    resp.raise_for_status()
                    async for chunk in resp.aiter_bytes(chunk_size=131072):
                        total += len(chunk)
                        if total > MAX_SIQ_DOWNLOAD_BYTES:
                            raise ValueError(
                                "Файл .siq превышает максимально допустимый размер 300 МБ."
                            )
                        tmp_dl.write(chunk)

        pack = parse_siq_file(tmp_dl_path, source_label=f"sibrowser_{package_id}.siq")
    finally:
        tmp_dl_path.unlink(missing_ok=True)

    tmp_path = SIQ_CACHE_DIR / f".{package_id}.{uuid.uuid4().hex[:6]}.tmp"
    tmp_path.write_text(pack.model_dump_json(indent=2), encoding="utf-8")
    tmp_path.replace(cache_path)
    return pack


async def inspect_sibrowser_pack(package_id: int) -> SiBrowserPackPreview:
    """Return round and theme breakdown for a sibrowser.ru package."""
    pack = await load_or_download_sibrowser_pack(package_id)
    rounds_preview: list[SiBrowserRoundPreview] = []
    for r_idx, rnd in enumerate(pack.rounds):
        themes_preview = [
            SiBrowserThemePreview(
                theme_key=f"{r_idx}:{t_idx}",
                title=theme.title,
                questions_count=len(theme.questions),
                has_multimedia=any(q.media_kind != "none" for q in theme.questions),
            )
            for t_idx, theme in enumerate(rnd.themes)
        ]
        rounds_preview.append(
            SiBrowserRoundPreview(
                round_number=rnd.round_number,
                name=f"Раунд {rnd.round_number}",
                themes=themes_preview,
            )
        )
    return SiBrowserPackPreview(
        package_id=package_id,
        title=pack.title,
        rounds=rounds_preview,
        final_count=len(pack.final_themes),
    )


def build_pack_from_siq(
    parsed_pack: GamePack,
    selected_theme_keys: list[str],
    split_size: int = 5,
    title: str = "",
) -> GamePack:
    """Build a GamePack from selected .siq themes, optionally splitting large themes into chunks."""
    chosen_themes: list[ThemeItem] = []

    if not selected_theme_keys:
        for rnd in parsed_pack.rounds:
            for theme in rnd.themes:
                chosen_themes.append(theme.model_copy(deep=True))
    else:
        for key in selected_theme_keys:
            parts = key.split(":")
            if len(parts) != 2:
                continue
            try:
                r_idx, t_idx = int(parts[0]), int(parts[1])
            except ValueError:
                continue
            if 0 <= r_idx < len(parsed_pack.rounds):
                rnd = parsed_pack.rounds[r_idx]
                if 0 <= t_idx < len(rnd.themes):
                    chosen_themes.append(rnd.themes[t_idx].model_copy(deep=True))

    if not chosen_themes:
        raise ValueError("Не выбрано ни одной корректной темы из .siq пака.")

    expanded_themes: list[ThemeItem] = []
    for theme in chosen_themes:
        if split_size > 0 and len(theme.questions) > split_size:
            chunks = [
                theme.questions[i : i + split_size]
                for i in range(0, len(theme.questions), split_size)
            ]
            for c_idx, chunk in enumerate(chunks, start=1):
                expanded_themes.append(
                    ThemeItem(
                        title=f"{theme.title} (ч. {c_idx})",
                        description=theme.description,
                        questions=[q.model_copy(deep=True) for q in chunk],
                    )
                )
        else:
            expanded_themes.append(theme)

    per_round = 5
    rounds: list[RoundData] = []
    for r_num, start in enumerate(range(0, len(expanded_themes), per_round), start=1):
        chunk_themes = expanded_themes[start : start + per_round]
        for t_idx, theme in enumerate(chunk_themes, start=1):
            for q_idx, q in enumerate(theme.questions, start=1):
                q.base_price = q_idx * 100
                q.price = q.base_price * r_num
                q.id = f"r{r_num}_t{t_idx}_q{q_idx}"
                q.played = False
        rounds.append(
            RoundData(
                round_number=r_num,
                multiplier=r_num,
                themes=chunk_themes,
            )
        )

    final_themes: list[FinalThemeItem] = [
        ft.model_copy(deep=True, update={"eliminated": False})
        for ft in parsed_pack.final_themes[:6]
    ]
    if not final_themes:
        from backend.game.room import create_demo_pack

        for idx, ft in enumerate(create_demo_pack().final_themes[:6], start=1):
            ft_copy = ft.model_copy(deep=True)
            ft_copy.id = f"final_{idx}"
            ft_copy.eliminated = False
            final_themes.append(ft_copy)

    return GamePack(
        pack_id=f"siq_{uuid.uuid4().hex[:10]}",
        title=(title or "").strip() or parsed_pack.title,
        language=parsed_pack.language or "ru",
        rounds=rounds,
        final_themes=final_themes,
    )
