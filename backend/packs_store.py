"""Persistent local disk store for generated/imported GamePacks and reusable themes."""

from __future__ import annotations

import json
import logging
import re
import time
import uuid
from pathlib import Path

from backend.schemas import (
    AssemblePackRequest,
    FinalThemeItem,
    GamePack,
    RoundData,
    SavedPackSummary,
    SavedThemeEntry,
    ThemeItem,
)

logger = logging.getLogger(__name__)

PACKS_HISTORY_DIR = Path("data/packs_history")


def _ensure_history_dir() -> Path:
    PACKS_HISTORY_DIR.mkdir(parents=True, exist_ok=True)
    return PACKS_HISTORY_DIR


def _safe_pack_id(pack_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "_", (pack_id or "").strip())
    return cleaned or f"pack_{uuid.uuid4().hex[:8]}"


def _reset_pack_progress(pack: GamePack) -> GamePack:
    clean = pack.model_copy(deep=True)
    for rnd in clean.rounds:
        for theme in rnd.themes:
            for q in theme.questions:
                q.played = False
    for ft in clean.final_themes:
        ft.eliminated = False
    return clean


def _pack_to_summary(
    pack: GamePack,
    saved_at: float,
    model_id: str = "",
    owner_id: str = "",
    owner_name: str = "",
) -> SavedPackSummary:
    theme_titles = [t.title for r in pack.rounds for t in r.themes]
    questions_count = sum(len(t.questions) for r in pack.rounds for t in r.themes)
    return SavedPackSummary(
        pack_id=pack.pack_id,
        title=pack.title,
        model_id=model_id,
        created_at=saved_at,
        rounds_count=len(pack.rounds),
        themes_count=len(theme_titles),
        questions_count=questions_count,
        theme_titles=theme_titles,
        owner_id=owner_id,
        owner_name=owner_name,
    )


def save_pack_to_history(
    pack: GamePack,
    model_id: str = "",
    owner_id: str = "",
    owner_name: str = "",
) -> SavedPackSummary:
    """Persist a clean copy of a GamePack to disk and return its summary."""
    history_dir = _ensure_history_dir()
    clean_pack = _reset_pack_progress(pack)
    safe_id = _safe_pack_id(clean_pack.pack_id)
    clean_pack.pack_id = safe_id
    saved_at = time.time()

    payload = {
        "saved_at": saved_at,
        "model_id": model_id,
        "owner_id": owner_id,
        "owner_name": owner_name,
        "pack": clean_pack.model_dump(mode="json"),
    }
    target_path = history_dir / f"{safe_id}.json"
    tmp_path = history_dir / f".{safe_id}.{uuid.uuid4().hex[:6]}.tmp"
    tmp_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    tmp_path.replace(target_path)
    return _pack_to_summary(
        clean_pack,
        saved_at=saved_at,
        model_id=model_id,
        owner_id=owner_id,
        owner_name=owner_name,
    )


def _read_history_records() -> list[tuple[float, str, str, str, GamePack]]:
    history_dir = _ensure_history_dir()
    records: list[tuple[float, str, str, str, GamePack]] = []
    for path in history_dir.glob("*.json"):
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            saved_at = float(raw.get("saved_at") or path.stat().st_mtime)
            model_id = str(raw.get("model_id") or "")
            owner_id = str(raw.get("owner_id") or "")
            owner_name = str(raw.get("owner_name") or "")
            pack = GamePack.model_validate(raw["pack"])
            records.append((saved_at, model_id, owner_id, owner_name, pack))
        except Exception as exc:
            logger.warning("Skipping invalid pack history file %s: %s", path.name, exc)
    records.sort(key=lambda item: item[0], reverse=True)
    return records


def list_saved_packs(owner_id: str | None = None) -> list[SavedPackSummary]:
    """List all saved packs ordered from newest to oldest, optionally filtered by owner_id."""
    if owner_id is not None and not owner_id:
        return []
    return [
        _pack_to_summary(
            pack,
            saved_at=saved_at,
            model_id=model_id,
            owner_id=p_owner_id,
            owner_name=p_owner_name,
        )
        for saved_at, model_id, p_owner_id, p_owner_name, pack in _read_history_records()
        if owner_id is None or p_owner_id == owner_id
    ]


def list_saved_themes(
    query: str = "", owner_id: str | None = None
) -> list[SavedThemeEntry]:
    """Extract all themes from saved packs, optionally filtered by query and owner_id."""
    if owner_id is not None and not owner_id:
        return []
    q_norm = query.strip().lower()
    entries: list[SavedThemeEntry] = []
    for saved_at, _model_id, p_owner_id, p_owner_name, pack in _read_history_records():
        if owner_id is not None and p_owner_id != owner_id:
            continue
        for r_idx, rnd in enumerate(pack.rounds):
            for t_idx, theme in enumerate(rnd.themes):
                if q_norm and (
                    q_norm not in theme.title.lower()
                    and q_norm not in pack.title.lower()
                ):
                    continue
                entries.append(
                    SavedThemeEntry(
                        theme_key=f"{pack.pack_id}:{r_idx}:{t_idx}",
                        pack_id=pack.pack_id,
                        pack_title=pack.title,
                        title=theme.title,
                        questions_count=len(theme.questions),
                        has_multimedia=any(
                            q.media_kind != "none" for q in theme.questions
                        ),
                        created_at=saved_at,
                        owner_id=p_owner_id,
                        owner_name=p_owner_name,
                    )
                )
    return entries


def load_pack_from_history(pack_id: str) -> GamePack | None:
    """Load a GamePack by ID from disk with all progress flags reset."""
    history_dir = _ensure_history_dir()
    safe_id = _safe_pack_id(pack_id)
    path = history_dir / f"{safe_id}.json"
    if not path.is_file():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        pack = GamePack.model_validate(raw["pack"])
        return _reset_pack_progress(pack)
    except Exception as exc:
        logger.warning("Failed to load pack %s from history: %s", safe_id, exc)
        return None


def delete_pack_from_history(
    pack_id: str, requester_user_id: str | None = None
) -> bool:
    """Delete a saved pack file from disk, enforcing owner_id if present."""
    history_dir = _ensure_history_dir()
    safe_id = _safe_pack_id(pack_id)
    path = history_dir / f"{safe_id}.json"
    if not path.is_file():
        return False
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        owner_id = str(raw.get("owner_id") or "")
        if owner_id and requester_user_id != owner_id:
            raise PermissionError("Удалить этот пак может только его владелец.")
    except PermissionError:
        raise
    except Exception:
        pass
    path.unlink()
    return True


def assemble_pack_from_themes(
    req: AssemblePackRequest,
    owner_id: str = "",
    owner_name: str = "",
) -> GamePack:
    """Assemble a fresh GamePack from selected saved theme_keys and save it."""
    if not req.theme_keys:
        raise ValueError("Не выбрано ни одной темы для сборки пака.")

    pack_cache: dict[str, GamePack | None] = {}
    selected_themes: list[ThemeItem] = []
    source_packs: list[GamePack] = []

    for key in req.theme_keys:
        parts = key.split(":")
        if len(parts) != 3:
            continue
        pack_id, r_str, t_str = parts
        try:
            r_idx = int(r_str)
            t_idx = int(t_str)
        except ValueError:
            continue

        if pack_id not in pack_cache:
            pack_cache[pack_id] = load_pack_from_history(pack_id)
        src_pack = pack_cache[pack_id]
        if src_pack is None:
            continue
        if r_idx < 0 or r_idx >= len(src_pack.rounds):
            continue
        rnd = src_pack.rounds[r_idx]
        if t_idx < 0 or t_idx >= len(rnd.themes):
            continue

        if src_pack not in source_packs:
            source_packs.append(src_pack)
        selected_themes.append(rnd.themes[t_idx].model_copy(deep=True))

    if not selected_themes:
        raise ValueError("Ни одна из выбранных тем не найдена в истории.")

    per_round = max(1, req.themes_per_round)
    rounds: list[RoundData] = []
    for r_num, start in enumerate(range(0, len(selected_themes), per_round), start=1):
        chunk = selected_themes[start : start + per_round]
        for t_idx, theme in enumerate(chunk, start=1):
            for q_idx, q in enumerate(theme.questions, start=1):
                base = q.base_price if q.base_price > 0 else q_idx * 100
                q.base_price = base
                q.id = f"r{r_num}_t{t_idx}_q{q_idx}"
                q.price = base * r_num
                q.played = False
        rounds.append(
            RoundData(
                round_number=r_num,
                multiplier=r_num,
                themes=chunk,
            )
        )

    final_themes: list[FinalThemeItem] = []
    seen_finals: set[tuple[str, str]] = set()
    for src_pack in source_packs:
        for ft in src_pack.final_themes:
            sig = (ft.title.strip(), ft.question_text.strip())
            if sig in seen_finals:
                continue
            seen_finals.add(sig)
            ft_copy = ft.model_copy(deep=True)
            ft_copy.eliminated = False
            ft_copy.id = f"ft_{len(final_themes) + 1}"
            final_themes.append(ft_copy)
            if len(final_themes) >= 6:
                break
        if len(final_themes) >= 6:
            break

    if not final_themes:
        from backend.game.room import create_demo_pack

        for ft in create_demo_pack().final_themes[:6]:
            ft_copy = ft.model_copy(deep=True)
            ft_copy.eliminated = False
            ft_copy.id = f"ft_{len(final_themes) + 1}"
            final_themes.append(ft_copy)

    assembled = GamePack(
        pack_id=f"mix_{uuid.uuid4().hex[:8]}",
        title=(req.title or "").strip() or "Сборный микс из готовых тем",
        language=source_packs[0].language if source_packs else "ru",
        rounds=rounds,
        final_themes=final_themes,
    )
    save_pack_to_history(
        assembled,
        model_id="assembled",
        owner_id=owner_id,
        owner_name=owner_name,
    )
    return assembled
