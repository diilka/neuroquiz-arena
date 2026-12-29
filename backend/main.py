"""Unified FastAPI entrypoint for Svoya Igra: NeuroPack."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.game.manager import room_manager
from backend.game.router import api_router, ws_router
from backend.media.router import router as media_router

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Manage background room cleanup loop and graceful shutdown."""
    room_manager.start_cleanup_loop()
    try:
        yield
    finally:
        cleanup_task = getattr(room_manager, "_cleanup_task", None)
        if cleanup_task is not None and not cleanup_task.done():
            cleanup_task.cancel()
        rooms = list(getattr(room_manager, "_rooms", {}).values())
        for room in rooms:
            await room.shutdown()


app = FastAPI(title="Своя Игра: НейроПак", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok", "service": "svoya-igra-neuropack"}


app.include_router(media_router)
app.include_router(api_router)
app.include_router(ws_router)

if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str) -> FileResponse:
        """Serve built frontend static files and SPA index.html fallback."""
        normalized = full_path.lstrip("/")
        if (
            normalized == "api"
            or normalized.startswith("api/")
            or normalized == "ws"
            or normalized.startswith("ws/")
        ):
            raise HTTPException(status_code=404, detail="Not found")

        if normalized:
            candidate = (FRONTEND_DIST / normalized).resolve()
            try:
                candidate.relative_to(FRONTEND_DIST.resolve())
                if candidate.is_file():
                    return FileResponse(candidate)
            except ValueError:
                pass

        return FileResponse(FRONTEND_DIST / "index.html")
