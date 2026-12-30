"""User registration, authentication, and HMAC-signed session tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
import threading
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

USERS_FILE = Path("data/users.json")
AUTH_SECRET_FILE = Path("data/.auth_secret")

USERNAME_RE = re.compile(r"^[a-zA-Z0-9а-яА-ЯёЁ_-]{2,24}$")
TOKEN_TTL_SECONDS = 90 * 24 * 3600  # 90 days
PBKDF2_ITERATIONS = 120_000

_AUTH_LOCK = threading.Lock()


@dataclass(frozen=True)
class AuthUser:
    """Authenticated user identity."""

    user_id: str
    username: str


def _get_auth_secret() -> bytes:
    """Load or auto-generate the HMAC signing key in data/.auth_secret."""
    AUTH_SECRET_FILE.parent.mkdir(parents=True, exist_ok=True)
    if AUTH_SECRET_FILE.is_file():
        raw = AUTH_SECRET_FILE.read_text(encoding="utf-8").strip()
        if raw:
            return raw.encode("utf-8")
    secret_hex = secrets.token_hex(32)
    tmp_path = AUTH_SECRET_FILE.parent / f".auth_secret.{uuid.uuid4().hex[:6]}.tmp"
    tmp_path.write_text(secret_hex, encoding="utf-8")
    tmp_path.replace(AUTH_SECRET_FILE)
    return secret_hex.encode("utf-8")


def _read_users_locked() -> list[dict[str, object]]:
    if not USERS_FILE.is_file():
        return []
    try:
        data = json.loads(USERS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _write_users_locked(users: list[dict[str, object]]) -> None:
    USERS_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = USERS_FILE.parent / f".users.{uuid.uuid4().hex[:6]}.tmp"
    tmp_path.write_text(
        json.dumps(users, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    tmp_path.replace(USERS_FILE)


def _hash_password(password: str, salt_bytes: bytes) -> str:
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt_bytes,
        PBKDF2_ITERATIONS,
    )
    return dk.hex()


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(val: str) -> bytes:
    padding = "=" * (-len(val) % 4)
    return base64.urlsafe_b64decode(val + padding)


def _create_token(user: AuthUser) -> str:
    secret = _get_auth_secret()
    payload = {
        "user_id": user.user_id,
        "username": user.username,
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    payload_b64 = _b64url_encode(
        json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    )
    sig = hmac.new(secret, payload_b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{payload_b64}.{sig}"


def register_user(
    username: str, password: str, promo_code: str = ""
) -> tuple[str, AuthUser]:
    """Register a new user (requiring promo code if configured) and return (token, AuthUser)."""
    from backend.config import settings

    expected_promo = (settings.registration_promo_code or "").strip().lower()
    provided_promo = (promo_code or "").strip().lower()
    if expected_promo and not hmac.compare_digest(provided_promo, expected_promo):
        raise PermissionError("Неверный промокод для регистрации.")

    clean_name = (username or "").strip()
    if not USERNAME_RE.match(clean_name):
        raise ValueError(
            "Имя пользователя должно быть от 2 до 24 символов (буквы, цифры, _ или -)."
        )
    if not password or len(password) < 4:
        raise ValueError("Пароль должен содержать не менее 4 символов.")

    with _AUTH_LOCK:
        users = _read_users_locked()
        lowered = clean_name.lower()
        for existing in users:
            if str(existing.get("username") or "").lower() == lowered:
                raise ValueError("Пользователь с таким именем уже существует.")

        salt_bytes = secrets.token_bytes(16)
        user_id = f"u_{uuid.uuid4().hex[:12]}"
        record = {
            "user_id": user_id,
            "username": clean_name,
            "password_hash": _hash_password(password, salt_bytes),
            "salt": salt_bytes.hex(),
            "created_at": time.time(),
        }
        users.append(record)
        _write_users_locked(users)

    user = AuthUser(user_id=user_id, username=clean_name)
    return _create_token(user), user


def login_user(username: str, password: str) -> tuple[str, AuthUser]:
    """Authenticate an existing user and return (token, AuthUser)."""
    clean_name = (username or "").strip()
    if not clean_name or not password:
        raise ValueError("Введите имя пользователя и пароль.")

    with _AUTH_LOCK:
        users = _read_users_locked()

    lowered = clean_name.lower()
    matched: dict[str, object] | None = None
    for item in users:
        if str(item.get("username") or "").lower() == lowered:
            matched = item
            break

    if matched is None:
        raise ValueError("Неверное имя пользователя или пароль.")

    try:
        salt_bytes = bytes.fromhex(str(matched.get("salt") or ""))
    except ValueError as exc:
        raise ValueError("Неверное имя пользователя или пароль.") from exc

    expected_hash = str(matched.get("password_hash") or "")
    actual_hash = _hash_password(password, salt_bytes)
    if not hmac.compare_digest(actual_hash, expected_hash):
        raise ValueError("Неверное имя пользователя или пароль.")

    user = AuthUser(
        user_id=str(matched["user_id"]),
        username=str(matched["username"]),
    )
    return _create_token(user), user


def verify_user_token(token: str) -> AuthUser | None:
    """Verify an HMAC-signed user token and return AuthUser or None."""
    raw = (token or "").strip()
    if not raw or "." not in raw:
        return None

    parts = raw.split(".", 1)
    if len(parts) != 2:
        return None
    payload_b64, sig = parts
    if not payload_b64 or not sig:
        return None

    try:
        secret = _get_auth_secret()
        expected_sig = hmac.new(
            secret, payload_b64.encode("ascii"), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None

        payload_raw = _b64url_decode(payload_b64)
        payload = json.loads(payload_raw.decode("utf-8"))
        if not isinstance(payload, dict):
            return None

        exp = float(payload.get("exp") or 0)
        if exp <= time.time():
            return None

        user_id = str(payload.get("user_id") or "").strip()
        username = str(payload.get("username") or "").strip()
        if not user_id or not username:
            return None
        return AuthUser(user_id=user_id, username=username)
    except Exception:
        return None
