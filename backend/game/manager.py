"""Room lifecycle manager for Svoya Igra."""

from __future__ import annotations

import asyncio
import secrets
import time
from typing import Optional

from backend.game.room import GameRoom, PlayerInternal

ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
ROOM_TTL_SECONDS = 6 * 3600  # 6 hours


class RoomManager:
    """In-memory registry of active GameRoom instances."""

    def __init__(self) -> None:
        self._rooms: dict[str, GameRoom] = {}
        self._cleanup_task: asyncio.Task[None] | None = None

    def _generate_room_code(self) -> str:
        for _ in range(100):
            code = "".join(secrets.choice(ROOM_CODE_ALPHABET) for _ in range(5))
            if code not in self._rooms:
                return code
        raise RuntimeError("Не удалось сгенерировать уникальный код комнаты.")

    def create_room(
        self,
        player_name: str,
        room_password: str = "",
        as_human_host: bool = False,
    ) -> tuple[GameRoom, PlayerInternal]:
        """Create a new room and its host player."""
        code = self._generate_room_code()
        room = GameRoom(
            room_code=code,
            host_player_id="",
            password=room_password.strip(),
        )
        host_player = room.add_or_reconnect_player(
            player_name=player_name,
            as_spectator=False,
            as_human_host=as_human_host,
        )
        room.host_player_id = host_player.player_id
        self._rooms[code] = room
        return room, host_player

    def get_room(self, room_code: str) -> Optional[GameRoom]:
        """Find a room by code (case-insensitive)."""
        if not room_code:
            return None
        return self._rooms.get(room_code.strip().upper())

    def verify_access(
        self,
        room: GameRoom,
        password: str = "",
        invite_token: str = "",
        existing_session_token: str = "",
    ) -> bool:
        """Verify room access via existing session, QR invite token, or password."""
        if existing_session_token and existing_session_token in room.players:
            return True
        if invite_token and secrets.compare_digest(invite_token, room.invite_token):
            return True
        if not room.password:
            return True
        return secrets.compare_digest(password.strip(), room.password)

    async def cleanup_inactive_rooms(self) -> int:
        """Remove rooms inactive for > 6 hours and wipe their BYOK keys."""
        now = time.time()
        expired = [
            code
            for code, room in self._rooms.items()
            if (now - room.last_activity_at) > ROOM_TTL_SECONDS
            and not room.connections
        ]
        for code in expired:
            room = self._rooms.pop(code, None)
            if room:
                await room.shutdown()
        return len(expired)

    def start_cleanup_loop(self) -> None:
        """Start periodic background cleanup task if not already running."""
        if self._cleanup_task is None or self._cleanup_task.done():
            self._cleanup_task = asyncio.create_task(self._cleanup_loop())

    async def _cleanup_loop(self) -> None:
        try:
            while True:
                await asyncio.sleep(900)  # Check every 15 minutes
                await self.cleanup_inactive_rooms()
        except asyncio.CancelledError:
            return


room_manager = RoomManager()
