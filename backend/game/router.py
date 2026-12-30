"""REST API and WebSocket router for Svoya Igra."""

from __future__ import annotations

import base64
import logging
from typing import Any

from fastapi import (
    APIRouter,
    Body,
    Header,
    HTTPException,
    Query,
    Request,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from pydantic import BaseModel

from backend.auth import (
    login_user,
    register_user,
    verify_user_token,
)
from backend.config import SecretKey, settings
from backend.game.manager import room_manager
from backend.game.room import create_demo_pack
from backend.packs_store import (
    assemble_pack_from_themes,
    delete_pack_from_history,
    list_saved_packs,
    list_saved_themes,
    load_pack_from_history,
    save_pack_to_history,
)
from backend.schemas import AssemblePackRequest, GamePack, PackGenerateRequest
from backend.sibrowser import (
    SiBrowserImportRequest,
    SiqUploadRequest,
    build_pack_from_siq,
    inspect_sibrowser_pack,
    load_or_download_sibrowser_pack,
    parse_siq_bytes,
    search_sibrowser,
)

logger = logging.getLogger(__name__)

api_router = APIRouter(prefix="/api", tags=["game"])
ws_router = APIRouter(tags=["ws"])


class CreateRoomRequest(BaseModel):
    player_name: str = ""
    host_name: str = ""
    room_password: str = ""
    password: str | None = None
    as_human_host: bool | None = None
    host_mode: str | None = None


class JoinRoomRequest(BaseModel):
    player_name: str
    password: str | None = ""
    invite_token: str | None = ""
    as_spectator: bool = False
    role: str | None = None
    existing_session_token: str = ""


class ByokRequest(BaseModel):
    api_key: str = ""


class AuthCredentialsRequest(BaseModel):
    username: str
    password: str
    promo_code: str = ""


@api_router.post("/auth/register")
async def auth_register(req: AuthCredentialsRequest) -> dict[str, Any]:
    """Register a new user account and return an HMAC-signed token."""
    try:
        token, user = register_user(req.username, req.password, req.promo_code)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "token": token,
        "user": {"user_id": user.user_id, "username": user.username},
    }


@api_router.post("/auth/login")
async def auth_login(req: AuthCredentialsRequest) -> dict[str, Any]:
    """Authenticate an existing user and return an HMAC-signed token."""
    try:
        token, user = login_user(req.username, req.password)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    return {
        "token": token,
        "user": {"user_id": user.user_id, "username": user.username},
    }


@api_router.get("/auth/me")
async def auth_me(
    x_user_token: str = Header(default="", alias="X-User-Token"),
) -> dict[str, Any]:
    """Return the currently authenticated user or null."""
    user = verify_user_token(x_user_token)
    if not user:
        return {"user": None}
    return {"user": {"user_id": user.user_id, "username": user.username}}


@api_router.get("/models")
async def get_models(q: str = Query(default="")) -> dict[str, Any]:
    """Return available OpenRouter models and server AI key policy."""
    models: list[dict[str, Any]] = []
    try:
        from backend.ai.models_registry import fetch_openrouter_models

        raw_models = await fetch_openrouter_models(q)
        models = [
            m.model_dump() if hasattr(m, "model_dump") else dict(m)
            for m in raw_models
        ]
    except Exception as exc:
        logger.warning("Failed to fetch OpenRouter models: %s", exc)
        models = [
            {
                "id": settings.default_openrouter_model,
                "label": settings.default_openrouter_model,
                "tier": "default",
                "supports_strict_json": True,
            }
        ]

    return {
        "models": models,
        "ai_key_policy": settings.ai_key_policy,
        "server_has_key": bool(settings.openrouter_api_key),
        "requires_pin": bool(settings.server_key_pin),
        "default_model": settings.default_openrouter_model,
    }


@api_router.post("/rooms")
async def create_room(req: CreateRoomRequest) -> dict[str, str]:
    """Create a new game room and return host credentials + invite token."""
    room_manager.start_cleanup_loop()
    effective_name = (req.player_name or req.host_name or "Хост").strip()
    effective_password = (req.room_password or req.password or "").strip()
    effective_human_host = (
        req.as_human_host
        if req.as_human_host is not None
        else (req.host_mode == "human")
    )
    room, host = room_manager.create_room(
        player_name=effective_name,
        room_password=effective_password,
        as_human_host=effective_human_host,
    )
    return {
        "room_code": room.room_code,
        "session_token": host.session_token,
        "player_id": host.player_id,
        "invite_token": room.invite_token,
    }


@api_router.post("/rooms/{room_code}/join")
async def join_room(room_code: str, req: JoinRoomRequest) -> dict[str, str]:
    """Join an existing room via password, QR invite_token, or session reconnect."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    if not room_manager.verify_access(
        room=room,
        password=req.password or "",
        invite_token=req.invite_token or "",
        existing_session_token=req.existing_session_token,
    ):
        raise HTTPException(status_code=403, detail="Неверный пароль комнаты.")

    is_spec = req.as_spectator or (req.role == "spectator")
    player = room.add_or_reconnect_player(
        player_name=req.player_name,
        as_spectator=is_spec,
        existing_session_token=req.existing_session_token,
    )
    return {
        "room_code": room.room_code,
        "session_token": player.session_token,
        "player_id": player.player_id,
    }


@api_router.post("/rooms/{room_code}/ai-key")
@api_router.post("/rooms/{room_code}/byok")
async def set_room_ai_key(
    room_code: str,
    payload: ByokRequest | None = Body(default=None),
    x_openrouter_key: str = Header(default="", alias="X-OpenRouter-Key"),
) -> dict[str, Any]:
    """Bind and verify a BYOK OpenRouter API key for the room."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    key_val = (x_openrouter_key or (payload.api_key if payload else "")).strip()
    if not key_val:
        room.byok_key = None
        await room.broadcast_snapshot()
        return {"ok": True, "room_has_byok_key": False}

    secret = SecretKey(key_val)
    try:
        from backend.ai.openrouter_client import OpenRouterClient

        client = OpenRouterClient(api_key=secret)
        valid, detail_msg = await client.verify_key()
        if not valid:
            raise HTTPException(
                status_code=401,
                detail=detail_msg or "Недействительный ключ OpenRouter.",
            )
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("BYOK key verification error: %s", exc)
        raise HTTPException(
            status_code=400, detail=f"Не удалось проверить ключ: {exc}"
        ) from exc

    room.byok_key = secret
    await room.broadcast_snapshot()
    return {"ok": True, "room_has_byok_key": True}


@api_router.post("/rooms/{room_code}/generate", status_code=status.HTTP_202_ACCEPTED)
@api_router.post("/rooms/{room_code}/pack/generate", status_code=status.HTTP_202_ACCEPTED)
async def generate_pack(
    room_code: str,
    req: PackGenerateRequest,
    x_openrouter_key: str = Header(default="", alias="X-OpenRouter-Key"),
    x_user_token: str = Header(default="", alias="X-User-Token"),
) -> dict[str, str]:
    """Start asynchronous AI pack generation for the room."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    if "/" not in (req.model_id or "").strip():
        raise HTTPException(
            status_code=400,
            detail="Укажите корректный ID модели OpenRouter в формате provider/model.",
        )

    override_key = SecretKey(x_openrouter_key.strip()) if x_openrouter_key.strip() else None
    user = verify_user_token(x_user_token)

    if req.key_mode == "server":
        if not override_key and not room.byok_key and user is None:
            raise HTTPException(
                status_code=403,
                detail="Для генерации за счёт серверного ключа войдите в аккаунт (регистрация по промокоду) или укажите свой ключ OpenRouter (BYOK).",
            )
        if settings.ai_key_policy == "byok_only" and not override_key and not room.byok_key:
            raise HTTPException(
                status_code=403,
                detail="Сервер работает в режиме BYOK-only. Укажите свой OpenRouter ключ.",
            )
        if settings.server_key_pin and req.server_pin != settings.server_key_pin:
            raise HTTPException(
                status_code=403, detail="Неверный PIN-код для серверного AI-ключа."
            )
        if not settings.openrouter_api_key and not override_key and not room.byok_key:
            raise HTTPException(
                status_code=400, detail="На сервере не настроен OpenRouter API ключ."
            )
    else:
        if not override_key and not room.byok_key:
            raise HTTPException(
                status_code=400, detail="Укажите свой OpenRouter ключ (BYOK)."
            )

    if override_key:
        room.byok_key = override_key

    room.start_generation(
        req,
        override_key=override_key,
        owner_id=user.user_id if user else "",
        owner_name=user.username if user else "",
    )
    await room.broadcast_snapshot()
    return {"status": "accepted", "room_code": room.room_code}


@api_router.post("/rooms/{room_code}/use-demo-pack")
@api_router.post("/rooms/{room_code}/pack/demo")
async def use_demo_pack(room_code: str) -> dict[str, Any]:
    """Load the built-in demonstration pack into the room."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    pack = create_demo_pack()
    room.load_pack(pack)
    await room.broadcast_snapshot()
    await room.broadcast_toast("Демо-пак загружен!", "success")
    return {"ok": True, "pack_title": pack.title}


@api_router.post("/rooms/{room_code}/import-pack")
@api_router.post("/rooms/{room_code}/pack/import")
async def import_pack(
    room_code: str,
    pack: GamePack,
    x_user_token: str = Header(default="", alias="X-User-Token"),
) -> dict[str, Any]:
    """Import a custom JSON GamePack into the room."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    user = verify_user_token(x_user_token)
    room.load_pack(pack)
    save_pack_to_history(
        pack,
        model_id="imported",
        owner_id=user.user_id if user else "",
        owner_name=user.username if user else "",
    )
    await room.broadcast_snapshot()
    await room.broadcast_toast(f"Пак «{pack.title}» импортирован!", "success")
    return {"ok": True, "pack_title": pack.title}


@api_router.get("/packs/history")
async def get_packs_history(
    q: str = Query(default=""),
    scope: str = Query(default="all"),
    x_user_token: str = Header(default="", alias="X-User-Token"),
) -> dict[str, Any]:
    """Return saved packs and searchable themes from local server history."""
    owner_id: str | None = None
    if scope == "mine":
        user = verify_user_token(x_user_token)
        if not user:
            return {"packs": [], "themes": []}
        owner_id = user.user_id

    return {
        "packs": list_saved_packs(owner_id=owner_id),
        "themes": list_saved_themes(q, owner_id=owner_id),
    }


@api_router.delete("/packs/history/{pack_id}")
async def delete_pack_history_item(
    pack_id: str,
    x_user_token: str = Header(default="", alias="X-User-Token"),
) -> dict[str, bool]:
    """Delete a saved pack from local server history."""
    user = verify_user_token(x_user_token)
    try:
        ok = delete_pack_from_history(
            pack_id,
            requester_user_id=user.user_id if user else None,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    return {"ok": ok}


@api_router.post("/rooms/{room_code}/pack/from-history/{pack_id}")
async def load_pack_into_room_from_history(
    room_code: str, pack_id: str
) -> dict[str, Any]:
    """Load a previously saved pack from history into the room."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    pack = load_pack_from_history(pack_id)
    if not pack:
        raise HTTPException(status_code=404, detail="Пак не найден в истории.")

    await room.ensure_pack_media_resolved(pack)
    room.load_pack(pack)
    await room.broadcast_snapshot()
    await room.broadcast_toast(f"Пак «{pack.title}» загружен из истории!", "success")
    return {"ok": True, "pack_title": pack.title}


@api_router.post("/rooms/{room_code}/pack/assemble")
async def assemble_pack_into_room(
    room_code: str,
    req: AssemblePackRequest,
    x_user_token: str = Header(default="", alias="X-User-Token"),
) -> dict[str, Any]:
    """Assemble a custom GamePack from saved themes and load it into the room."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    if not req.theme_keys:
        raise HTTPException(
            status_code=400, detail="Не выбрано ни одной темы для сборки пака."
        )

    user = verify_user_token(x_user_token)
    try:
        pack = assemble_pack_from_themes(
            req,
            owner_id=user.user_id if user else "",
            owner_name=user.username if user else "",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    await room.ensure_pack_media_resolved(pack)
    room.load_pack(pack)
    await room.broadcast_snapshot()
    await room.broadcast_toast(f"Сборный пак «{pack.title}» загружен!", "success")
    return {"ok": True, "pack_title": pack.title}


@api_router.get("/sibrowser/search")
async def sibrowser_search(
    q: str = Query(default=""),
    page: int = Query(default=1, ge=1),
) -> dict[str, Any]:
    """Search packages on sibrowser.ru."""
    try:
        items = await search_sibrowser(query=q, page=page)
    except Exception as exc:
        logger.warning("sibrowser search failed: %s", exc)
        raise HTTPException(
            status_code=502, detail=f"Не удалось получить список паков с sibrowser.ru: {exc}"
        ) from exc
    return {"items": [item.model_dump() for item in items], "page": page}


@api_router.get("/sibrowser/package/{package_id}")
async def sibrowser_package_preview(package_id: int) -> dict[str, Any]:
    """Download/cache a sibrowser.ru .siq package and return its round/theme structure."""
    try:
        preview = await inspect_sibrowser_pack(package_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.warning("sibrowser inspect failed for %s: %s", package_id, exc)
        raise HTTPException(
            status_code=502, detail=f"Не удалось загрузить .siq пакет #{package_id}: {exc}"
        ) from exc
    return preview.model_dump()


@api_router.post("/rooms/{room_code}/pack/from-sibrowser")
async def import_pack_from_sibrowser(
    room_code: str,
    req: SiBrowserImportRequest,
    x_user_token: str = Header(default="", alias="X-User-Token"),
) -> dict[str, Any]:
    """Import selected themes (with optional splitting) from a sibrowser.ru package."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    try:
        parsed_pack = await load_or_download_sibrowser_pack(req.package_id)
        pack = build_pack_from_siq(
            parsed_pack=parsed_pack,
            selected_theme_keys=req.selected_theme_keys,
            split_size=req.split_size,
            title=req.title,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.warning("sibrowser import failed: %s", exc)
        raise HTTPException(
            status_code=502, detail=f"Ошибка импорта пака с sibrowser.ru: {exc}"
        ) from exc

    user = verify_user_token(x_user_token)
    room.load_pack(pack)
    save_pack_to_history(
        pack,
        model_id="sibrowser",
        owner_id=user.user_id if user else "",
        owner_name=user.username if user else "",
    )
    await room.broadcast_snapshot()
    await room.broadcast_toast(f"Пак «{pack.title}» загружен с sibrowser.ru!", "success")
    return {"ok": True, "pack_title": pack.title}


@api_router.post("/rooms/{room_code}/pack/import-siq")
async def import_siq_file(
    room_code: str,
    request: Request,
    x_user_token: str = Header(default="", alias="X-User-Token"),
    x_filename: str = Header(default="", alias="X-Filename"),
) -> dict[str, Any]:
    """Parse an uploaded .siq archive (raw binary or base64 JSON) and load it into the room."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")

    content_type = (request.headers.get("content-type") or "").lower()
    raw_body = await request.body()
    if not raw_body:
        raise HTTPException(status_code=400, detail="Пустой .siq файл.")

    if "application/json" in content_type:
        try:
            req = SiqUploadRequest.model_validate_json(raw_body)
            raw_bytes = base64.b64decode(req.content_base64, validate=True)
            filename = req.filename or "pack.siq"
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Некорректные base64-данные файла .siq.") from exc
    else:
        from urllib.parse import unquote

        raw_bytes = raw_body
        filename = unquote(x_filename) if x_filename else "pack.siq"

    try:
        pack = parse_siq_bytes(raw_bytes, source_label=filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    user = verify_user_token(x_user_token)
    room.load_pack(pack)
    save_pack_to_history(
        pack,
        model_id="siq_upload",
        owner_id=user.user_id if user else "",
        owner_name=user.username if user else "",
    )
    await room.broadcast_snapshot()
    await room.broadcast_toast(f"SIQ-пак «{pack.title}» загружен!", "success")
    return {"ok": True, "pack_title": pack.title}


@api_router.get("/rooms/{room_code}/export-pack")
@api_router.get("/rooms/{room_code}/pack/export")
async def export_pack(
    room_code: str,
    token: str = Query(default=""),
    x_session_token: str = Header(default="", alias="X-Session-Token"),
    authorization: str = Header(default="", alias="Authorization"),
) -> GamePack:
    """Export the room's GamePack (allowed only for host or after MATCH_SUMMARY)."""
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена.")
    if not room.pack:
        raise HTTPException(status_code=404, detail="В комнате ещё нет пака.")

    bearer_tok = (
        authorization.removeprefix("Bearer ").strip()
        if authorization.startswith("Bearer ")
        else ""
    )
    session_tok = token or x_session_token or bearer_tok
    player = room.get_player_by_token(session_tok) if session_tok else None
    is_host = player is not None and player.player_id == room.host_player_id

    if not is_host and room.phase != "MATCH_SUMMARY":
        raise HTTPException(
            status_code=403,
            detail="Экспорт пака доступен только ведущему или после окончания матча.",
        )
    return room.pack


@ws_router.websocket("/ws/{room_code}")
async def room_websocket(
    websocket: WebSocket,
    room_code: str,
    token: str = Query(default=""),
) -> None:
    """WebSocket endpoint for real-time multiplayer room communication."""
    room = room_manager.get_room(room_code)
    if not room:
        await websocket.accept()
        await websocket.close(code=4004, reason="Room not found")
        return

    player = room.get_player_by_token(token)
    if not player:
        await websocket.accept()
        await websocket.close(code=4001, reason="Invalid session token")
        return

    await websocket.accept()
    await room.connect_ws(player, websocket)

    try:
        while True:
            data = await websocket.receive_json()
            if isinstance(data, dict):
                await room.handle_action(player.player_id, data)
    except WebSocketDisconnect:
        await room.disconnect_ws(player)
    except Exception:
        logger.exception("WebSocket error in room %s for player %s", room_code, player.player_id)
        await room.disconnect_ws(player)
