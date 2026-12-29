"""Registry of popular OpenRouter models and live catalog fetcher."""

from __future__ import annotations

import asyncio
import time
from typing import Any

import httpx

OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models"
_CACHE_TTL_SECONDS = 600.0

POPULAR_MODELS: list[dict[str, Any]] = [
    {
        "id": "deepseek/deepseek-v4.1-flash-1017",
        "name": "DeepSeek V4.1 Flash (1017)",
        "label": "DeepSeek V4.1 Flash 1017 — Дешёвый и быстрый хит ($0.04/$0.30)",
        "tier": "fast",
        "supports_strict_json": False,
        "popular": True,
    },
    {
        "id": "deepseek/deepseek-v4.1-flash-1214",
        "name": "DeepSeek V4.1 Flash (1214)",
        "label": "DeepSeek V4.1 Flash 1214 — Ультра-дешёвый ($0.015/$0.06)",
        "tier": "fast",
        "supports_strict_json": False,
        "popular": True,
    },
    {
        "id": "tencent/hy4.1-flash",
        "name": "Tencent Hy4.1 Flash",
        "label": "Tencent Hy4.1 Flash — Молниеносная базовая ($0.035/$0.14)",
        "tier": "fast",
        "supports_strict_json": True,
        "popular": True,
    },
    {
        "id": "qwen/qwen4-35b-a3b",
        "name": "Qwen4 35B A3B",
        "label": "Qwen4 35B A3B — Свежая MoE, крутая русская культура ($0.06/$0.36)",
        "tier": "balanced",
        "supports_strict_json": False,
        "popular": True,
    },
    {
        "id": "mistralai/mistral-5-flash",
        "name": "Mistral 5 Flash",
        "label": "Mistral 5 Flash — Быстрая европейская модель ($0.08/$0.24)",
        "tier": "fast",
        "supports_strict_json": True,
        "popular": True,
    },
    {
        "id": "openai/gpt-6-luna",
        "name": "GPT-6 Luna",
        "label": "OpenAI GPT-6 Luna — Стабильный JSON и логика ($0.10/$0.50)",
        "tier": "fast",
        "supports_strict_json": True,
        "popular": True,
    },
    {
        "id": "anthropic/claude-haiku-5.5",
        "name": "Claude Haiku 5.5",
        "label": "Claude Haiku 5.5 — Остроумный слог и каламбуры ($0.10/$0.50)",
        "tier": "balanced",
        "supports_strict_json": False,
        "popular": True,
    },
    {
        "id": "minimax/minimax-m3.1-flash",
        "name": "MiniMax M3.1 Flash",
        "label": "MiniMax M3.1 Flash — Креативные вопросы ($0.075/$0.30)",
        "tier": "fast",
        "supports_strict_json": False,
        "popular": True,
    },
]

_POPULAR_BY_ID: dict[str, dict[str, Any]] = {m["id"]: m for m in POPULAR_MODELS}

_cached_remote_models: list[dict[str, Any]] = []
_cache_expires_at: float = 0.0
_cache_lock = asyncio.Lock()


def _infer_supports_strict_json(raw_model: dict[str, Any]) -> bool:
    """Determine whether an OpenRouter model entry supports response_format."""
    model_id = str(raw_model.get("id", "")).lower()
    if model_id in _POPULAR_BY_ID:
        return bool(_POPULAR_BY_ID[model_id]["supports_strict_json"])

    supported_params = raw_model.get("supported_parameters") or []
    if isinstance(supported_params, list):
        params_lower = {str(p).lower() for p in supported_params}
        if "response_format" in params_lower or "structured_outputs" in params_lower:
            return True

    return model_id.startswith(("openai/gpt-4o", "openai/o1", "openai/o3", "google/gemini-2"))


def model_supports_strict_json(model_id: str) -> bool:
    """Check if the given model_id is known to support strict JSON mode."""
    if model_id in _POPULAR_BY_ID:
        return bool(_POPULAR_BY_ID[model_id]["supports_strict_json"])

    for cached in _cached_remote_models:
        if cached.get("id") == model_id:
            return bool(cached.get("supports_strict_json", False))

    lower = model_id.lower()
    return lower.startswith(("openai/gpt-4o", "openai/o1", "openai/o3", "google/gemini-2"))


def _normalize_remote_model(raw: dict[str, Any]) -> dict[str, Any]:
    """Convert an OpenRouter API model object into a unified dict."""
    model_id = str(raw.get("id", ""))
    name = str(raw.get("name") or model_id)
    description = str(raw.get("description") or "")
    return {
        "id": model_id,
        "name": name,
        "label": name,
        "description": description,
        "tier": "balanced",
        "supports_strict_json": _infer_supports_strict_json(raw),
        "context_length": raw.get("context_length"),
        "pricing": raw.get("pricing"),
        "popular": False,
    }


async def _get_remote_models_cached() -> list[dict[str, Any]]:
    """Fetch and cache OpenRouter models for 10 minutes."""
    global _cached_remote_models, _cache_expires_at

    now = time.monotonic()
    if _cached_remote_models and now < _cache_expires_at:
        return _cached_remote_models

    async with _cache_lock:
        now = time.monotonic()
        if _cached_remote_models and now < _cache_expires_at:
            return _cached_remote_models

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(OPENROUTER_MODELS_URL)
                resp.raise_for_status()
                payload = resp.json()
        except Exception:
            return _cached_remote_models

        raw_items = payload.get("data") if isinstance(payload, dict) else None
        if not isinstance(raw_items, list):
            return _cached_remote_models

        normalized = [
            _normalize_remote_model(item)
            for item in raw_items
            if isinstance(item, dict) and item.get("id")
        ]
        _cached_remote_models = normalized
        _cache_expires_at = time.monotonic() + _CACHE_TTL_SECONDS
        return _cached_remote_models


def _matches_search(model: dict[str, Any], needle: str) -> bool:
    """Case-insensitive substring match across model id, name, label, description."""
    if not needle:
        return True
    haystack = " ".join(
        str(model.get(field) or "")
        for field in ("id", "name", "label", "description")
    ).lower()
    return needle in haystack


async def fetch_openrouter_models(search: str = "") -> list[dict[str, Any]]:
    """Return OpenRouter models with popular presets first, optionally filtered by search."""
    remote_models = await _get_remote_models_cached()
    remote_by_id = {m["id"]: m for m in remote_models}

    merged: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for preset in POPULAR_MODELS:
        entry = dict(preset)
        remote = remote_by_id.get(preset["id"])
        if remote:
            entry.setdefault("description", remote.get("description", ""))
            entry["context_length"] = remote.get("context_length")
            entry["pricing"] = remote.get("pricing")
        merged.append(entry)
        seen_ids.add(preset["id"])

    for remote in remote_models:
        if remote["id"] not in seen_ids:
            merged.append(remote)
            seen_ids.add(remote["id"])

    needle = search.strip().lower()
    if not needle:
        return merged

    return [m for m in merged if _matches_search(m, needle)]
