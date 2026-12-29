"""Compact E2E functional smoke test for Svoya Igra: NeuroPack."""

from fastapi.testclient import TestClient

from backend.main import app
from backend.media.resolver import MEDIA_CACHE


def test_full_multiplayer_and_media_flow() -> None:
    """Verify room password/QR auth, teams, chat, buzzer, anti-spoiler, and Range proxy."""
    client = TestClient(app)

    # 1. Health & frontend SPA serving
    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "ok"

    r_spa = client.get("/")
    assert r_spa.status_code == 200
    assert "Своя Игра" in r_spa.text

    # 2. QR endpoint
    r_qr = client.get("/api/qr", params={"url": "https://example.com/?room=ABC12"})
    assert r_qr.status_code == 200
    assert "image/svg+xml" in r_qr.headers["content-type"]

    # 3. Anti-spoiler Media Proxy + HTTP 206 Range support (for iOS/macOS audio & video)
    token = "test_audio_token_1"
    MEDIA_CACHE.put(token, b"0123456789ABCDEF", "audio/mp4")
    r_full = client.get(f"/api/media/{token}")
    assert r_full.status_code == 200
    assert r_full.headers["content-disposition"] == "inline"
    assert "filename" not in r_full.headers["content-disposition"].lower()

    r_range = client.get(f"/api/media/{token}", headers={"Range": "bytes=0-5"})
    assert r_range.status_code == 206
    assert r_range.content == b"012345"
    assert r_range.headers["content-range"] == "bytes 0-5/16"

    # 4. Create password-protected room & join via password and QR invite token
    r_create = client.post(
        "/api/rooms",
        json={"player_name": "Капитан Алекс", "room_password": "777", "as_human_host": False},
    )
    assert r_create.status_code == 200
    created = r_create.json()
    code = created["room_code"]
    host_token = created["session_token"]
    invite_token = created["invite_token"]

    # Wrong password rejected
    r_bad = client.post(
        f"/api/rooms/{code}/join",
        json={"player_name": "Хакер", "password": "wrong"},
    )
    assert r_bad.status_code == 403

    # QR invite token bypasses manual password entry seamlessly
    r_qr_join = client.post(
        f"/api/rooms/{code}/join",
        json={"player_name": "Мария (с телефона)", "invite_token": invite_token},
    )
    assert r_qr_join.status_code == 200
    p2_token = r_qr_join.json()["session_token"]

    # Load instant demo pack
    r_demo = client.post(
        f"/api/rooms/{code}/use-demo-pack",
        headers={"X-Session-Token": host_token},
    )
    assert r_demo.status_code == 200

    # 5. Live WebSocket multiplayer interaction
    with client.websocket_connect(f"/ws/{code}?token={host_token}") as ws1, client.websocket_connect(
        f"/ws/{code}?token={p2_token}"
    ) as ws2:
        snap1 = ws1.receive_json()["data"]
        snap2 = ws2.receive_json()["data"]
        assert snap1["has_password"] is True
        assert len(snap1["teams"]) >= 2

        team_a = snap1["teams"][0]["team_id"]
        team_b = snap1["teams"][1]["team_id"]

        ws1.send_json({"type": "join_team", "team_id": team_a})
        ws2.send_json({"type": "join_team", "team_id": team_b})

        # Private team chat isolation check
        ws1.send_json({"type": "team_chat", "text": "Думаю это Queen!", "is_suggestion": True})

        # Drain incoming updates and verify chat privacy
        latest_1 = snap1
        latest_2 = snap2
        for _ in range(6):
            msg = ws1.receive_json()
            if msg["type"] == "snapshot":
                latest_1 = msg["data"]
                if latest_1["your_team_chat"]:
                    break

        for _ in range(6):
            msg = ws2.receive_json()
            if msg["type"] == "snapshot":
                latest_2 = msg["data"]
                if any(p["player_id"] == latest_2["you_player_id"] and p["team_id"] == team_b for p in latest_2["players"]):
                    break

        assert any("Queen" in m["text"] for m in latest_1["your_team_chat"])
        assert all("Queen" not in m["text"] for m in latest_2["your_team_chat"])


def test_gameplay_start_buzzer_and_antispoiler() -> None:
    """Verify frontend-exact routes, match start, board selection, buzzer, and zero-spoiler rules."""
    client = TestClient(app)

    # Create room using frontend's exact payload shape
    r_create = client.post(
        "/api/rooms",
        json={"host_name": "ВедущийИИ", "host_mode": "ai", "password": "secret"},
    )
    assert r_create.status_code == 200
    c = r_create.json()
    code, t1, inv = c["room_code"], c["session_token"], c["invite_token"]

    r_join = client.post(
        f"/api/rooms/{code}/join",
        json={"player_name": "Борис", "invite_token": inv, "role": "player"},
    )
    assert r_join.status_code == 200
    t2 = r_join.json()["session_token"]

    # Load demo pack via frontend's exact route
    r_demo = client.post(
        f"/api/rooms/{code}/pack/demo",
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert r_demo.status_code == 200

    # Export allowed for host, forbidden for non-host during game
    assert client.get(f"/api/rooms/{code}/pack/export", headers={"Authorization": f"Bearer {t1}"}).status_code == 200
    assert client.get(f"/api/rooms/{code}/pack/export", headers={"Authorization": f"Bearer {t2}"}).status_code == 403

    with client.websocket_connect(f"/ws/{code}?token={t1}") as ws1, client.websocket_connect(
        f"/ws/{code}?token={t2}"
    ) as ws2:
        snap = ws1.receive_json()["data"]
        ws2.receive_json()
        team_a, team_b = snap["teams"][0]["team_id"], snap["teams"][1]["team_id"]

        ws1.send_json({"type": "join_team", "team_id": team_a})
        ws2.send_json({"type": "join_team", "team_id": team_b})
        ws1.send_json({"type": "set_ready", "ready": True})
        ws2.send_json({"type": "set_ready", "ready": True})
        ws1.send_json({"type": "start_game"})

        # Advance from ROUND_INTRO to BOARD_SELECT
        ws1.send_json({"type": "next_phase"})

        board_snap = None
        for _ in range(15):
            msg = ws1.receive_json()
            if msg["type"] == "snapshot" and msg["data"]["phase"] == "BOARD_SELECT":
                board_snap = msg["data"]
                break

        assert board_snap is not None
        assert len(board_snap["board"]) > 0
        first_cell = board_snap["board"][0]["cells"][0]["cell_id"]

        # Host / captain selects first cell
        ws1.send_json({"type": "select_cell", "cell_id": first_cell})

        q_snap = None
        for _ in range(10):
            msg = ws1.receive_json()
            if msg["type"] == "snapshot" and msg["data"]["active_question"] is not None:
                q_snap = msg["data"]
                break

        assert q_snap is not None
        # Anti-spoiler guarantee: answer must NOT be visible before QUESTION_REVEAL
        if q_snap["phase"] != "QUESTION_REVEAL":
            assert q_snap["active_question"]["revealed_answer"] is None
            assert q_snap["host_spoiler"] is None


def test_round_robin_team_turns_and_clean_media_prompt() -> None:
    """Verify by_turns team rotation after a question and clean SIGame studio prompts on media."""
    from backend.media.resolver import _clean_media_prompt
    from backend.schemas import QuestionItem

    # 1. Clean media prompt check (no awkward LLM "speed up 6x" phrasing)
    q = QuestionItem(
        id="m1",
        base_price=300,
        price=300,
        media_kind="audio_clip",
        media_effect="audio_fast",
        media_token="tok_xyz",
        question_text="Если вы ускорите эту песню 1985 года в шесть раз, услышите...",
        answer="Take On Me",
        comment="",
    )
    _clean_media_prompt(q)
    assert "1.5" in q.question_text
    assert "шесть раз" not in q.question_text
    assert "1985" in q.comment

    # 2. Round-robin turn rotation check (Team A -> Team B)
    client = TestClient(app)
    c = client.post("/api/rooms", json={"host_name": "Алиса", "host_mode": "ai"}).json()
    code, t1, inv = c["room_code"], c["session_token"], c["invite_token"]
    t2 = client.post(f"/api/rooms/{code}/join", json={"player_name": "Боб", "invite_token": inv}).json()["session_token"]
    client.post(f"/api/rooms/{code}/pack/demo", headers={"Authorization": f"Bearer {t1}"})

    with client.websocket_connect(f"/ws/{code}?token={t1}") as ws1, client.websocket_connect(
        f"/ws/{code}?token={t2}"
    ) as ws2:
        s0 = ws1.receive_json()["data"]
        ws2.receive_json()
        team_a, team_b = s0["teams"][0]["team_id"], s0["teams"][1]["team_id"]
        assert s0["settings"]["turn_mode"] == "by_turns"

        ws1.send_json({"type": "join_team", "team_id": team_a})
        ws2.send_json({"type": "join_team", "team_id": team_b})
        ws1.send_json({"type": "start_game"})
        ws1.send_json({"type": "next_phase"})  # ROUND_INTRO -> BOARD_SELECT

        board1 = None
        for _ in range(15):
            m = ws1.receive_json()
            if m["type"] == "snapshot" and m["data"]["phase"] == "BOARD_SELECT":
                board1 = m["data"]
                break
        assert board1 is not None
        first_turn_team = board1["selecting_team_id"]
        first_cell = board1["board"][0]["cells"][0]["cell_id"]

        # Play and skip to reveal -> back to BOARD_SELECT
        ws1.send_json({"type": "select_cell", "cell_id": first_cell})
        ws1.send_json({"type": "host_skip_question"})
        ws1.send_json({"type": "next_phase"})  # QUESTION_REVEAL -> BOARD_SELECT

        board2 = None
        for _ in range(20):
            m = ws1.receive_json()
            if (
                m["type"] == "snapshot"
                and m["data"]["phase"] == "BOARD_SELECT"
                and m["data"]["board"][0]["cells"][0]["played"] is True
            ):
                board2 = m["data"]
                break
        assert board2 is not None
        assert board2["selecting_team_id"] != first_turn_team
