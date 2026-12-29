"""Anti-spoiler media proxy (with HTTP Range support) and SVG QR code endpoint."""

from __future__ import annotations

import io
import re

import qrcode
import qrcode.constants
from fastapi import APIRouter, HTTPException, Query, Request, Response
from qrcode.image.svg import SvgPathImage

from backend.media.resolver import MEDIA_CACHE

router = APIRouter(prefix="/api", tags=["media"])

_RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")

_ANTI_SPOILER_HEADERS = {
    "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=3600",
    "Accept-Ranges": "bytes",
}


def _parse_byte_range(range_header: str, total: int) -> tuple[int, int] | None:
    """Parse a single HTTP Range header into inclusive (start, end) byte offsets."""
    match = _RANGE_RE.match(range_header.strip())
    if not match or total <= 0:
        return None

    start_str, end_str = match.group(1), match.group(2)
    if not start_str and not end_str:
        return None

    if not start_str:
        # Suffix byte range: bytes=-N
        suffix = int(end_str)
        if suffix <= 0:
            return None
        start = max(0, total - suffix)
        end = total - 1
        return start, end

    start = int(start_str)
    if start >= total:
        return None

    if not end_str:
        end = total - 1
    else:
        end = min(int(end_str), total - 1)

    if end < start:
        return None

    return start, end


@router.get("/media/{token}")
async def get_media(token: str, request: Request) -> Response:
    """Serve cached media with anti-spoiler headers and HTTP 206 Range support."""
    entry = MEDIA_CACHE.get(token)
    if entry is None:
        raise HTTPException(status_code=404, detail="Media not found")

    total = len(entry.data)
    range_header = request.headers.get("range")

    if range_header:
        parsed = _parse_byte_range(range_header, total)
        if parsed is None:
            return Response(
                status_code=416,
                headers={
                    **_ANTI_SPOILER_HEADERS,
                    "Content-Range": f"bytes */{total}",
                },
            )

        start, end = parsed
        chunk = entry.data[start : end + 1]
        return Response(
            content=chunk,
            status_code=206,
            media_type=entry.content_type,
            headers={
                **_ANTI_SPOILER_HEADERS,
                "Content-Range": f"bytes {start}-{end}/{total}",
                "Content-Length": str(len(chunk)),
            },
        )

    return Response(
        content=entry.data,
        status_code=200,
        media_type=entry.content_type,
        headers={
            **_ANTI_SPOILER_HEADERS,
            "Content-Length": str(total),
        },
    )


@router.get("/qr")
async def get_qr(url: str = Query(..., min_length=1, max_length=2048)) -> Response:
    """Generate a compact vector SVG QR code for the given URL."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(image_factory=SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    return Response(
        content=buf.getvalue(),
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=3600"},
    )
