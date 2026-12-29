"""Resilient async OpenRouter HTTP client with JSON extraction and retries."""

from __future__ import annotations

import asyncio
import hashlib
import json
import random
import re
from typing import Any

import httpx

from backend.ai.models_registry import model_supports_strict_json
from backend.config import SecretKey, settings

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
_RETRYABLE_STATUS_CODES = {429, 502, 503}
_MAX_ATTEMPTS = 3

_THINK_BLOCK_RE = re.compile(r"<think>.*?(?:</think>|$)", re.IGNORECASE | re.DOTALL)
_CODE_FENCE_RE = re.compile(r"```(?:json)?\s*(.*?)```", re.IGNORECASE | re.DOTALL)
_TRAILING_COMMA_RE = re.compile(r",\s*([}\]])")

# In-memory cache mapping SHA-256 of a Management/Provisioning key -> provisioned inference key
_PROVISIONED_KEY_CACHE: dict[str, str] = {}
_PROVISION_LOCK = asyncio.Lock()


class OpenRouterError(RuntimeError):
    """Error raised when an OpenRouter API call fails without leaking secrets."""


def _find_balanced_json_span(text: str) -> str | None:
    """Locate the first balanced JSON object {...} or array [...] in text."""
    start = -1
    open_ch = ""
    close_ch = ""
    for idx, ch in enumerate(text):
        if ch == "{":
            start, open_ch, close_ch = idx, "{", "}"
            break
        if ch == "[":
            start, open_ch, close_ch = idx, "[", "]"
            break

    if start == -1:
        return None

    depth = 0
    in_string = False
    escaped = False

    for idx in range(start, len(text)):
        ch = text[idx]
        if in_string:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_string = False
            continue

        if ch == '"':
            in_string = True
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return text[start : idx + 1]

    return text[start:]


def _loads_with_repair(candidate: str) -> Any:
    """Parse JSON string, repairing trailing commas if standard parsing fails."""
    try:
        return json.loads(candidate)
    except json.JSONDecodeError:
        repaired = _TRAILING_COMMA_RE.sub(r"\1", candidate)
        return json.loads(repaired)


def extract_json_payload(raw_text: str) -> dict[str, Any]:
    """Extract a JSON object from LLM output, stripping <think> and markdown fences."""
    if not raw_text or not raw_text.strip():
        raise ValueError("Пустой ответ от модели")

    cleaned = _THINK_BLOCK_RE.sub("", raw_text).strip()

    candidates: list[str] = []
    for match in _CODE_FENCE_RE.finditer(cleaned):
        fenced = match.group(1).strip()
        if fenced:
            candidates.append(fenced)

    candidates.append(cleaned)

    last_error: Exception | None = None
    for candidate in candidates:
        span = _find_balanced_json_span(candidate) or candidate
        try:
            parsed = _loads_with_repair(span)
        except Exception as exc:
            last_error = exc
            continue

        if isinstance(parsed, dict):
            return parsed
        if isinstance(parsed, list):
            return {"items": parsed}

    raise ValueError(f"Не удалось извлечь корректный JSON: {last_error}")


class OpenRouterClient:
    """Async client for OpenRouter chat completions and key verification."""

    def __init__(self, api_key: SecretKey) -> None:
        self._api_key = api_key

    def _build_headers(self, token_override: str | None = None) -> dict[str, str]:
        token = (token_override or self._api_key.reveal()).strip()
        return {
            "Authorization": f"Bearer {token}",
            "HTTP-Referer": settings.app_public_url,
            "X-Title": "SvoyaIgra-NeuroPack",
            "Content-Type": "application/json",
        }

    async def _resolve_inference_token(self, client: httpx.AsyncClient) -> str:
        """Return a usable inference key, auto-provisioning one in RAM if a Management key was supplied."""
        raw_key = self._api_key.reveal().strip()
        key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
        cached = _PROVISIONED_KEY_CACHE.get(key_hash)
        if cached:
            return cached

        async with _PROVISION_LOCK:
            cached = _PROVISIONED_KEY_CACHE.get(key_hash)
            if cached:
                return cached

            try:
                info_resp = await client.get(
                    f"{OPENROUTER_BASE_URL}/key",
                    headers=self._build_headers(raw_key),
                )
                if info_resp.status_code == 200:
                    data = info_resp.json().get("data", {})
                    if data.get("is_provisioning_key") or data.get("is_management_key"):
                        create_resp = await client.post(
                            f"{OPENROUTER_BASE_URL}/keys",
                            headers=self._build_headers(raw_key),
                            json={"name": "SvoyaIgra-Runtime-Auto"},
                        )
                        if create_resp.status_code in (200, 201):
                            created_key = create_resp.json().get("key")
                            if isinstance(created_key, str) and created_key.startswith("sk-or-"):
                                _PROVISIONED_KEY_CACHE[key_hash] = created_key
                                return created_key
            except httpx.HTTPError:
                pass

            return raw_key

    async def verify_key(self) -> tuple[bool, str]:
        """Verify the OpenRouter API key via GET /api/v1/key."""
        if not self._api_key or not self._api_key.reveal().strip():
            return False, "API-ключ OpenRouter не задан"

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    f"{OPENROUTER_BASE_URL}/key",
                    headers=self._build_headers(),
                )
        except httpx.TimeoutException:
            return False, "Таймаут при проверке ключа OpenRouter"
        except httpx.HTTPError as exc:
            return False, f"Ошибка сети при проверке ключа: {type(exc).__name__}"

        if resp.status_code == 200:
            try:
                data = resp.json().get("data", {})
                label = data.get("label") or "активен"
                return True, f"Ключ OpenRouter подтверждён ({label})"
            except Exception:
                return True, "Ключ OpenRouter подтверждён"

        if resp.status_code in (401, 403):
            return False, "Недействительный или отклонённый API-ключ OpenRouter"

        return False, f"OpenRouter вернул статус {resp.status_code} при проверке ключа"

    async def chat_json(
        self,
        model_id: str,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.8,
        max_tokens: int = 2500,
        timeout: float = 45.0,
        fast_latency: bool = False,
    ) -> dict[str, Any]:
        """Send a chat completion request and return parsed JSON with retries."""
        if not self._api_key or not self._api_key.reveal().strip():
            raise OpenRouterError("API-ключ OpenRouter не задан")

        use_response_format = model_supports_strict_json(model_id)
        use_fast_provider = fast_latency
        use_low_reasoning = True
        effective_max_tokens = max(max_tokens, 1800 if fast_latency else 6500)
        last_error: Exception | None = None

        async with httpx.AsyncClient(timeout=timeout) as client:
            inference_token = await self._resolve_inference_token(client)
            req_headers = self._build_headers(inference_token)
            for attempt in range(_MAX_ATTEMPTS):
                payload: dict[str, Any] = {
                    "model": model_id,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "temperature": temperature,
                    "max_tokens": effective_max_tokens,
                }
                if use_low_reasoning:
                    payload["reasoning"] = {"effort": "low"}
                if use_response_format:
                    payload["response_format"] = {"type": "json_object"}
                if use_fast_provider:
                    payload["provider"] = {"sort": "latency"}

                try:
                    resp = await client.post(
                        f"{OPENROUTER_BASE_URL}/chat/completions",
                        headers=req_headers,
                        json=payload,
                    )
                except (httpx.TimeoutException, httpx.TransportError) as exc:
                    last_error = OpenRouterError(
                        f"Сетевая ошибка OpenRouter ({type(exc).__name__})"
                    )
                    if attempt < _MAX_ATTEMPTS - 1:
                        await asyncio.sleep((1.0 * (2**attempt)) + random.uniform(0.05, 0.3))
                        continue
                    raise last_error from exc

                if resp.status_code == 400 and (
                    use_response_format or use_fast_provider or use_low_reasoning
                ):
                    # Retry immediately without optional provider/response_format/reasoning constraints.
                    use_response_format = False
                    use_fast_provider = False
                    use_low_reasoning = False
                    try:
                        fallback_payload = {
                            "model": model_id,
                            "messages": payload["messages"],
                            "temperature": temperature,
                            "max_tokens": effective_max_tokens,
                        }
                        resp = await client.post(
                            f"{OPENROUTER_BASE_URL}/chat/completions",
                            headers=req_headers,
                            json=fallback_payload,
                        )
                    except (httpx.TimeoutException, httpx.TransportError) as exc:
                        last_error = OpenRouterError(
                            f"Сетевая ошибка OpenRouter ({type(exc).__name__})"
                        )
                        if attempt < _MAX_ATTEMPTS - 1:
                            await asyncio.sleep((1.0 * (2**attempt)) + random.uniform(0.05, 0.3))
                            continue
                        raise last_error from exc

                if resp.status_code in _RETRYABLE_STATUS_CODES:
                    last_error = OpenRouterError(
                        f"Временная ошибка OpenRouter: HTTP {resp.status_code}"
                    )
                    if attempt < _MAX_ATTEMPTS - 1:
                        await asyncio.sleep((1.0 * (2**attempt)) + random.uniform(0.1, 0.4))
                        continue
                    raise last_error

                if resp.status_code >= 400:
                    detail = self._safe_error_detail(resp)
                    raise OpenRouterError(
                        f"Ошибка OpenRouter HTTP {resp.status_code}: {detail}"
                    )

                finish_reason: str | None = None
                try:
                    data = resp.json()
                    choice = data["choices"][0]
                    if isinstance(choice, dict):
                        finish_reason = choice.get("finish_reason")
                    msg_obj = choice.get("message") or {}
                    content = msg_obj.get("content")
                    if not content or not str(content).strip():
                        # Fallback if a reasoning provider placed JSON output in reasoning field
                        reasoning_text = msg_obj.get("reasoning") or msg_obj.get("reasoning_content") or ""
                        if "{" in str(reasoning_text) and "}" in str(reasoning_text):
                            content = str(reasoning_text)
                    return extract_json_payload(str(content or ""))
                except (KeyError, IndexError, TypeError, ValueError) as exc:
                    last_error = OpenRouterError(
                        f"Некорректный JSON-ответ модели {model_id}: {exc}"
                    )
                    if finish_reason == "length" or "Пустой ответ" in str(exc):
                        effective_max_tokens = min(effective_max_tokens * 2, 16000)
                    if attempt < _MAX_ATTEMPTS - 1:
                        await asyncio.sleep((0.8 * (2**attempt)) + random.uniform(0.05, 0.25))
                        continue
                    raise last_error from exc

        raise last_error or OpenRouterError("Не удалось выполнить запрос к OpenRouter")

    @staticmethod
    def _safe_error_detail(resp: httpx.Response) -> str:
        """Extract a short error message from OpenRouter response without secrets."""
        try:
            err = resp.json().get("error")
            if isinstance(err, dict):
                return str(err.get("message") or "неизвестная ошибка")[:200]
            if err:
                return str(err)[:200]
        except Exception:
            pass
        return resp.text[:200] if resp.text else "нет описания"
