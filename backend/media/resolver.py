"""Free multi-source media resolver and thread-safe in-memory TTL/LRU cache."""

from __future__ import annotations

import io
import logging
import secrets
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass
from typing import Any

import httpx

from backend.schemas import QuestionItem

logger = logging.getLogger(__name__)

USER_AGENT = "SvoyaIgraNeuroPack/1.0 (https://github.com/svoya-igra; opensource-quiz)"

CACHE_MAX_BYTES = 240 * 1024 * 1024  # ~240 MB
CACHE_TTL_SECONDS = 3 * 3600  # 3 hours
MAX_MEDIA_DOWNLOAD_BYTES = 15 * 1024 * 1024  # 15 MB per item
HTTP_TIMEOUT_SECONDS = 10.0
MIN_IMAGE_DIMENSION_PX = 220

ALLOWED_IMAGE_MIMES = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_AUDIO_MIMES = {
    "audio/mpeg",
    "audio/mp4",
    "audio/x-m4a",
    "audio/x-m4p",
    "audio/aac",
    "audio/ogg",
    "audio/webm",
}
ALLOWED_VIDEO_MIMES = {
    "video/mp4",
    "video/x-m4v",
    "video/webm",
}

IGNORED_COMMONS_PREFIXES = (
    "commons-logo",
    "ambox",
    "question_book",
)

MIME_NORMALIZATION = {
    "audio/x-m4a": "audio/mp4",
    "audio/x-m4p": "audio/mp4",
    "audio/aac": "audio/mp4",
    "audio/aacp": "audio/mp4",
    "audio/mp3": "audio/mpeg",
    "video/x-m4v": "video/mp4",
    "image/jpg": "image/jpeg",
}

EXTENSION_TO_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".oga": "audio/ogg",
    ".m4v": "video/mp4",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
}


@dataclass(frozen=True)
class MediaEntry:
    """Cached media payload with MIME type and insertion timestamp."""

    data: bytes
    content_type: str
    created_at: float


class MediaCache:
    """Thread-safe in-memory TTL + LRU cache bounded by total byte size."""

    def __init__(
        self,
        max_bytes: int = CACHE_MAX_BYTES,
        ttl_seconds: float = CACHE_TTL_SECONDS,
    ) -> None:
        self._max_bytes = max_bytes
        self._ttl_seconds = ttl_seconds
        self._lock = threading.Lock()
        self._entries: OrderedDict[str, MediaEntry] = OrderedDict()
        self._total_bytes = 0

    def _evict_expired_locked(self, now: float) -> None:
        expired_keys = [
            key
            for key, entry in self._entries.items()
            if (now - entry.created_at) >= self._ttl_seconds
        ]
        for key in expired_keys:
            entry = self._entries.pop(key)
            self._total_bytes -= len(entry.data)

    def get(self, token: str) -> MediaEntry | None:
        """Retrieve a non-expired entry by token and refresh its LRU position."""
        now = time.time()
        with self._lock:
            entry = self._entries.get(token)
            if entry is None:
                return None
            if (now - entry.created_at) >= self._ttl_seconds:
                self._entries.pop(token, None)
                self._total_bytes -= len(entry.data)
                return None
            self._entries.move_to_end(token)
            return entry

    def put(self, token: str, data: bytes, content_type: str) -> None:
        """Store media bytes in cache, evicting expired and oldest entries if needed."""
        size = len(data)
        if size == 0 or size > self._max_bytes:
            return
        now = time.time()
        with self._lock:
            self._evict_expired_locked(now)
            existing = self._entries.pop(token, None)
            if existing is not None:
                self._total_bytes -= len(existing.data)

            while self._entries and (self._total_bytes + size) > self._max_bytes:
                _, oldest = self._entries.popitem(last=False)
                self._total_bytes -= len(oldest.data)

            self._entries[token] = MediaEntry(
                data=data,
                content_type=content_type,
                created_at=now,
            )
            self._total_bytes += size

    def delete(self, token: str) -> None:
        """Remove a specific token from the cache."""
        with self._lock:
            entry = self._entries.pop(token, None)
            if entry is not None:
                self._total_bytes -= len(entry.data)

    def clear(self) -> None:
        """Remove all entries from the cache."""
        with self._lock:
            self._entries.clear()
            self._total_bytes = 0

    @property
    def total_bytes(self) -> int:
        with self._lock:
            return self._total_bytes

    def __len__(self) -> int:
        with self._lock:
            return len(self._entries)


MEDIA_CACHE = MediaCache()


def _has_cyrillic(text: str) -> bool:
    return any("\u0400" <= ch <= "\u04ff" for ch in text)


def _is_ignored_service_file(name_or_url: str) -> bool:
    lowered = name_or_url.lower()
    return any(marker in lowered for marker in IGNORED_COMMONS_PREFIXES)


def _normalize_mime(raw_mime: str | None, url: str) -> str:
    if raw_mime:
        mime = raw_mime.split(";")[0].strip().lower()
        mime = MIME_NORMALIZATION.get(mime, mime)
        if mime and mime != "application/octet-stream":
            return mime
    lower_url = url.split("?")[0].lower()
    for ext, mime in EXTENSION_TO_MIME.items():
        if lower_url.endswith(ext):
            return mime
    return ""


async def _fetch_json(
    client: httpx.AsyncClient,
    url: str,
    params: dict[str, Any],
) -> dict[str, Any] | None:
    try:
        resp = await client.get(url, params=params)
        resp.raise_for_status()
        data = resp.json()
        return data if isinstance(data, dict) else None
    except Exception as exc:
        logger.debug("JSON fetch failed for %s: %s", url, exc)
        return None


async def _download_media_bytes(
    client: httpx.AsyncClient,
    url: str,
    allowed_mimes: set[str],
    max_bytes: int = MAX_MEDIA_DOWNLOAD_BYTES,
) -> tuple[bytes, str] | None:
    """Stream-download media bytes with size limit and MIME validation."""
    try:
        async with client.stream("GET", url) as resp:
            if resp.status_code >= 400:
                return None

            content_length_raw = resp.headers.get("content-length")
            if content_length_raw:
                try:
                    if int(content_length_raw) > max_bytes:
                        return None
                except ValueError:
                    pass

            mime = _normalize_mime(resp.headers.get("content-type"), str(resp.url))
            if mime not in allowed_mimes:
                return None

            buf = io.BytesIO()
            total = 0
            async for chunk in resp.aiter_bytes(chunk_size=65536):
                total += len(chunk)
                if total > max_bytes:
                    return None
                buf.write(chunk)

            data = buf.getvalue()
            if not data:
                return None
            return data, mime
    except Exception as exc:
        logger.debug("Media download failed for %s: %s", url, exc)
        return None


async def _search_wikipedia_pageimage(
    client: httpx.AsyncClient,
    lang: str,
    query: str,
) -> list[str]:
    """Query Wikipedia pageimages API and return candidate image URLs."""
    api_url = f"https://{lang}.wikipedia.org/w/api.php"
    params = {
        "action": "query",
        "format": "json",
        "formatversion": 2,
        "redirects": 1,
        "titles": query,
        "prop": "pageimages",
        "piprop": "thumbnail|original",
        "pithumbsize": 900,
    }
    payload = await _fetch_json(client, api_url, params)
    if not payload:
        return []

    pages = payload.get("query", {}).get("pages", [])
    urls: list[str] = []
    for page in pages:
        if not isinstance(page, dict) or page.get("missing"):
            continue
        thumb = page.get("thumbnail")
        original = page.get("original")

        for candidate in (thumb, original):
            if not isinstance(candidate, dict):
                continue
            src = candidate.get("source")
            if not isinstance(src, str) or not src:
                continue
            if _is_ignored_service_file(src):
                continue
            width = candidate.get("width") or 0
            height = candidate.get("height") or 0
            if width < MIN_IMAGE_DIMENSION_PX or height < MIN_IMAGE_DIMENSION_PX:
                continue
            # Skip raw SVG originals; prefer rasterized PNG thumbnails.
            if src.split("?")[0].lower().endswith(".svg"):
                continue
            urls.append(src)
    return urls


async def _search_wikimedia_commons(
    client: httpx.AsyncClient,
    query: str,
    allowed_mimes: set[str],
    is_image: bool = False,
) -> list[str]:
    """Search Wikimedia Commons namespace 6 for images, audio, or video."""
    api_url = "https://commons.wikimedia.org/w/api.php"
    params: dict[str, Any] = {
        "action": "query",
        "format": "json",
        "formatversion": 2,
        "generator": "search",
        "gsrnamespace": 6,
        "gsrlimit": 5,
        "gsrsearch": query,
        "prop": "imageinfo",
        "iiprop": "url|mime|size",
    }
    if is_image:
        params["iiurlwidth"] = 900

    payload = await _fetch_json(client, api_url, params)
    if not payload:
        return []

    pages = payload.get("query", {}).get("pages", [])
    urls: list[str] = []
    for page in pages:
        if not isinstance(page, dict):
            continue
        title = str(page.get("title") or "")
        if _is_ignored_service_file(title):
            continue
        infos = page.get("imageinfo") or []
        if not infos or not isinstance(infos[0], dict):
            continue
        info = infos[0]
        raw_mime = str(info.get("mime") or "").lower()
        mime = MIME_NORMALIZATION.get(raw_mime, raw_mime)
        size = int(info.get("size") or 0)
        if size > MAX_MEDIA_DOWNLOAD_BYTES:
            continue

        if is_image:
            if mime == "image/svg+xml":
                thumb_url = info.get("thumburl")
                tw = int(info.get("thumbwidth") or 0)
                th = int(info.get("thumbheight") or 0)
                if (
                    isinstance(thumb_url, str)
                    and thumb_url
                    and tw >= MIN_IMAGE_DIMENSION_PX
                    and th >= MIN_IMAGE_DIMENSION_PX
                    and not _is_ignored_service_file(thumb_url)
                ):
                    urls.append(thumb_url)
                continue

            if mime not in allowed_mimes:
                continue

            # Prefer thumburl if available and >= 220px, otherwise original url.
            thumb_url = info.get("thumburl")
            tw = int(info.get("thumbwidth") or 0)
            th = int(info.get("thumbheight") or 0)
            if (
                isinstance(thumb_url, str)
                and thumb_url
                and tw >= MIN_IMAGE_DIMENSION_PX
                and th >= MIN_IMAGE_DIMENSION_PX
                and not _is_ignored_service_file(thumb_url)
            ):
                urls.append(thumb_url)
                continue

            orig_url = info.get("url")
            w = int(info.get("width") or 0)
            h = int(info.get("height") or 0)
            if (
                isinstance(orig_url, str)
                and orig_url
                and w >= MIN_IMAGE_DIMENSION_PX
                and h >= MIN_IMAGE_DIMENSION_PX
                and not _is_ignored_service_file(orig_url)
            ):
                urls.append(orig_url)
        else:
            if mime not in allowed_mimes:
                continue
            orig_url = info.get("url")
            if isinstance(orig_url, str) and orig_url:
                urls.append(orig_url)

    return urls


async def _search_itunes(
    client: httpx.AsyncClient,
    query: str,
    media: str,
    entity: str,
    countries: list[str],
) -> list[str]:
    """Query Apple iTunes Search API and return previewUrl candidates."""
    urls: list[str] = []
    clean_term = query.replace(" - ", " ").replace(" — ", " ").strip()
    for country in countries:
        params = {
            "term": clean_term,
            "media": media,
            "entity": entity,
            "country": country,
            "limit": 5,
        }
        payload = await _fetch_json(client, "https://itunes.apple.com/search", params)
        if not payload:
            continue
        results = payload.get("results") or []
        for item in results:
            if not isinstance(item, dict):
                continue
            preview = item.get("previewUrl")
            if isinstance(preview, str) and preview and preview not in urls:
                urls.append(preview)
    return urls


async def _resolve_image(
    client: httpx.AsyncClient,
    query_en: str,
    query_ru: str,
    fallback_answer: str = "",
) -> tuple[bytes, str] | None:
    candidates: list[str] = []

    if query_en:
        candidates.extend(await _search_wikipedia_pageimage(client, "en", query_en))
    ru_or_en = query_ru or query_en
    if ru_or_en:
        candidates.extend(await _search_wikipedia_pageimage(client, "ru", ru_or_en))

    for url in candidates:
        result = await _download_media_bytes(client, url, ALLOWED_IMAGE_MIMES)
        if result is not None:
            return result

    seen_queries = {q.lower() for q in (query_en, query_ru) if q}
    for q in (query_en, query_ru):
        if not q:
            continue
        commons_urls = await _search_wikimedia_commons(
            client, q, ALLOWED_IMAGE_MIMES, is_image=True
        )
        for url in commons_urls:
            result = await _download_media_bytes(client, url, ALLOWED_IMAGE_MIMES)
            if result is not None:
                return result

    if fallback_answer and fallback_answer.lower() not in seen_queries:
        fb_urls: list[str] = []
        if _has_cyrillic(fallback_answer):
            fb_urls.extend(await _search_wikipedia_pageimage(client, "ru", fallback_answer))
        else:
            fb_urls.extend(await _search_wikipedia_pageimage(client, "en", fallback_answer))
            fb_urls.extend(await _search_wikipedia_pageimage(client, "ru", fallback_answer))
        for url in fb_urls:
            result = await _download_media_bytes(client, url, ALLOWED_IMAGE_MIMES)
            if result is not None:
                return result
        commons_urls = await _search_wikimedia_commons(
            client, fallback_answer, ALLOWED_IMAGE_MIMES, is_image=True
        )
        for url in commons_urls:
            result = await _download_media_bytes(client, url, ALLOWED_IMAGE_MIMES)
            if result is not None:
                return result

    return None


async def _resolve_audio(
    client: httpx.AsyncClient,
    query_en: str,
    query_ru: str,
    fallback_answer: str = "",
) -> tuple[bytes, str] | None:
    queries: list[str] = []
    for q in (query_ru, query_en, fallback_answer):
        if q and q not in queries:
            queries.append(q)
    for q in queries:
        countries = ["RU", "US"] if _has_cyrillic(q) else ["US"]
        if "US" not in countries:
            countries.append("US")
        itunes_urls = await _search_itunes(
            client, q, media="music", entity="song", countries=countries
        )
        for url in itunes_urls:
            result = await _download_media_bytes(client, url, ALLOWED_AUDIO_MIMES)
            if result is not None:
                return result

    for q in queries:
        commons_urls = await _search_wikimedia_commons(
            client, q, {"audio/ogg", "audio/mpeg"}, is_image=False
        )
        for url in commons_urls:
            result = await _download_media_bytes(client, url, ALLOWED_AUDIO_MIMES)
            if result is not None:
                return result

    return None


async def _resolve_video(
    client: httpx.AsyncClient,
    query_en: str,
    query_ru: str,
    fallback_answer: str = "",
) -> tuple[bytes, str] | None:
    queries: list[str] = []
    for q in (query_en, query_ru, fallback_answer):
        if q and q not in queries:
            queries.append(q)
    for q in queries:
        itunes_urls = await _search_itunes(
            client, q, media="musicVideo", entity="musicVideo", countries=["US", "RU"]
        )
        for url in itunes_urls:
            result = await _download_media_bytes(
                client, url, ALLOWED_VIDEO_MIMES, max_bytes=MAX_MEDIA_DOWNLOAD_BYTES
            )
            if result is not None:
                return result

    for q in queries:
        commons_urls = await _search_wikimedia_commons(
            client, q, {"video/webm", "video/mp4"}, is_image=False
        )
        for url in commons_urls:
            result = await _download_media_bytes(
                client, url, ALLOWED_VIDEO_MIMES, max_bytes=MAX_MEDIA_DOWNLOAD_BYTES
            )
            if result is not None:
                return result

    return None


_MEDIA_STUDIO_PROMPTS: dict[tuple[str, str], str] = {
    ("audio_clip", "audio_reversed"): (
        "🔄 АПОЖ! Припев звучит задом наперёд — назовите песню или исполнителя."
    ),
    ("audio_clip", "audio_fast"): (
        "⚡ Припев ускорен в 1.5 раза — угадайте хит или исполнителя!"
    ),
    ("audio_clip", "audio_slow"): (
        "🐢 Замедленный припев с низким басом — угадайте этот трек!"
    ),
    ("audio_clip", "normal"): (
        "🎵 Угадайте песню или исполнителя по фрагменту припева!"
    ),
    ("muted_video", "video_bw"): (
        "🎬 Чёрно-белый фрагмент клипа без звука — назовите песню или артиста!"
    ),
    ("muted_video", "normal"): (
        "🔇 Фрагмент клипа без звука — угадайте песню или исполнителя!"
    ),
}


def _clean_media_prompt(question: QuestionItem) -> None:
    """Replace noisy LLM media text with an accurate studio prompt, preserving facts in comment."""
    if question.media_kind not in ("audio_clip", "muted_video"):
        return

    studio_prompt = _MEDIA_STUDIO_PROMPTS.get(
        (question.media_kind, question.media_effect)
    ) or _MEDIA_STUDIO_PROMPTS.get((question.media_kind, "normal"))
    if not studio_prompt:
        return

    old_text = (question.question_text or "").strip()
    existing_comment = (question.comment or "").strip()
    if old_text and old_text != studio_prompt:
        if not existing_comment:
            question.comment = old_text
        elif len(existing_comment) < 80 and old_text not in existing_comment:
            question.comment = f"{existing_comment} ({old_text})"

    question.question_text = studio_prompt


def _apply_graceful_degradation(question: QuestionItem) -> None:
    question.media_token = None
    question.media_kind = "none"
    question.media_effect = "normal"
    if question.fallback_text and question.fallback_text.strip():
        question.question_text = question.fallback_text


async def resolve_question_media(question: QuestionItem) -> None:
    """Resolve and cache media for a single question, degrading gracefully on failure."""
    if question.media_kind == "none":
        return

    query_en = (question.media_query_en or "").strip()
    query_ru = (question.media_query_ru or "").strip()
    fallback_answer = (question.answer or "").strip()
    if not query_en and not query_ru and not fallback_answer:
        _apply_graceful_degradation(question)
        return

    headers = {"User-Agent": USER_AGENT}
    timeout = httpx.Timeout(HTTP_TIMEOUT_SECONDS)

    resolved: tuple[bytes, str] | None = None
    try:
        async with httpx.AsyncClient(
            headers=headers, timeout=timeout, follow_redirects=True
        ) as client:
            if question.media_kind == "image":
                resolved = await _resolve_image(
                    client, query_en, query_ru, fallback_answer=fallback_answer
                )
            elif question.media_kind == "audio_clip":
                resolved = await _resolve_audio(
                    client, query_en, query_ru, fallback_answer=fallback_answer
                )
            elif question.media_kind == "muted_video":
                resolved = await _resolve_video(
                    client, query_en, query_ru, fallback_answer=fallback_answer
                )
    except Exception as exc:
        logger.warning("Media resolution failed for %s: %s", question.id, exc)
        resolved = None

    if resolved is None:
        _apply_graceful_degradation(question)
        return

    data, content_type = resolved
    token = secrets.token_urlsafe(16)
    MEDIA_CACHE.put(token, data, content_type)
    question.media_token = token
    _clean_media_prompt(question)
