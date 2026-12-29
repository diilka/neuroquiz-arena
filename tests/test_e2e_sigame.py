"""E2E functional test suite for Svoya Igra: NeuroPack v2.0."""

import shutil
from pathlib import Path

from fastapi.testclient import TestClient

from backend.main import app
from backend.media.resolver import MEDIA_CACHE
import backend.packs_store as packs_store


def test_full_multiplayer_and_media_flow() -> None:
    """Verify room password/QR auth, auto-team assignment, private chat, and HTTP 206 Range proxy."""
    client = TestClient(app)

    assert client.get("/api/health").status_code == 200
    assert client.get("/api/qr", params={"url": "https://example.com/?room=ABC12"}).status_code == 200

    # Anti-spoiler Media Proxy + HTTP 206 Range support
    token = "test_audio_token_1"
    MEDIA_CACHE.put(token, b"0123456789ABCDEF", "audio/mp4")
    r_full = client.get(f"/api/media/{token}")
    assert r_full.status_code == 200
    assert r_full.headers["content-disposition"] == "inline"
    assert "filename" not in r_full.headers["content-disposition"].lower()

    r_range = client.get(f"/api/media/{token}", headers={"Range": "bytes=0-5"})
    assert r_range.status_code == 206
    assert r_range.content == b"012345"

    # Password-protected room & QR invite bypass
    created = client.post(
        "/api/rooms",
        json={"host_name": "Капитан Алекс", "host_mode": "ai", "password": "777"},
    ).json()
    code, host_token, invite_token = (
        created["room_code"],
        created["session_token"],
        created["invite_token"],
    )

    assert (
        client.post(
            f"/api/rooms/{code}/join",
            json={"player_name": "Хакер", "password": "wrong"},
        ).status_code
        == 403
    )

    p2_token = client.post(
        f"/api/rooms/{code}/join",
        json={"player_name": "Мария", "invite_token": invite_token},
    ).json()["session_token"]

    with client.websocket_connect(f"/ws/{code}?token={host_token}") as ws1, client.websocket_connect(
        f"/ws/{code}?token={p2_token}"
    ) as ws2:
        snap1 = ws1.receive_json()["data"]
        snap2 = ws2.receive_json()["data"]

        # Verify automatic assignment into separate teams on join!
        p1_obj = next(p for p in snap1["players"] if p["player_id"] == snap1["you_player_id"])
        p2_obj = next(p for p in snap2["players"] if p["player_id"] == snap2["you_player_id"])
        assert p1_obj["team_id"] is not None
        assert p2_obj["team_id"] is not None
        assert p1_obj["team_id"] != p2_obj["team_id"]

        # Private team chat isolation
        ws1.send_json({"type": "team_chat", "text": "Версия Queen!", "is_suggestion": True})
        latest_1 = snap1
        for _ in range(6):
            m = ws1.receive_json()
            if m["type"] == "snapshot":
                latest_1 = m["data"]
                if latest_1["your_team_chat"]:
                    break
        assert any("Queen" in m["text"] for m in latest_1["your_team_chat"])


def test_two_players_consecutive_questions_turn_rotation_and_answers() -> None:
    """Verify Player 1 answers Q1, then Player 2 can select Q2 and answer Q2 without lockouts."""
    client = TestClient(app)

    c = client.post("/api/rooms", json={"host_name": "Игрок 1", "host_mode": "ai"}).json()
    code, t1, inv = c["room_code"], c["session_token"], c["invite_token"]
    p2 = client.post(
        f"/api/rooms/{code}/join", json={"player_name": "Игрок 2", "invite_token": inv}
    ).json()
    t2 = p2["session_token"]

    assert (
        client.post(
            f"/api/rooms/{code}/pack/demo", headers={"Authorization": f"Bearer {t1}"}
        ).status_code
        == 200
    )

    def wait_phase(ws, target_phase: str, limit: int = 25) -> dict:
        for _ in range(limit):
            msg = ws.receive_json()
            if msg["type"] == "snapshot" and msg["data"]["phase"] == target_phase:
                return msg["data"]
        raise AssertionError(f"Did not reach phase {target_phase}")

    with client.websocket_connect(f"/ws/{code}?token={t1}") as ws1, client.websocket_connect(
        f"/ws/{code}?token={t2}"
    ) as ws2:
        ws1.receive_json()
        ws2.receive_json()

        # Disable falsestarts for instant buzz in test
        ws1.send_json({"type": "update_settings", "settings": {"falsestart_mode": "off"}})
        ws1.send_json({"type": "start_game"})
        ws1.send_json({"type": "next_phase"})  # ROUND_INTRO -> BOARD_SELECT

        b1_p1 = wait_phase(ws1, "BOARD_SELECT")
        b1_p2 = wait_phase(ws2, "BOARD_SELECT")

        # Question 1: Player 1's team has first turn
        assert b1_p1["can_select_cell"] is True
        assert b1_p2["can_select_cell"] is False

        q1_id = b1_p1["board"][0]["cells"][0]["cell_id"]
        ws1.send_json({"type": "select_cell", "cell_id": q1_id})
        q1_snap = wait_phase(ws1, "QUESTION_READING")
        assert q1_snap["active_question"]["revealed_answer"] is None

        # Player 1 buzzes and answers Q1
        ws1.send_json({"type": "buzz"})
        ans1_snap = wait_phase(ws1, "TEAM_ANSWER_INPUT")
        assert ans1_snap["can_submit_answer"] is True
        ws1.send_json({"type": "submit_answer", "answer": "Шрек"})

        rev1_snap = wait_phase(ws1, "QUESTION_REVEAL")
        assert rev1_snap["active_question"]["revealed_answer"] is not None
        ws1.send_json({"type": "next_phase"})  # QUESTION_REVEAL -> BOARD_SELECT

        # Question 2: Turn MUST rotate to Player 2, and Player 2 MUST be able to select & answer!
        b2_p1 = wait_phase(ws1, "BOARD_SELECT")
        b2_p2 = wait_phase(ws2, "BOARD_SELECT")
        assert b2_p2["can_select_cell"] is True
        assert b2_p1["can_select_cell"] is False

        # Pick standard question r1_t2_q2 ("Сатурн") for Player 2
        q2_id = b2_p2["board"][1]["cells"][1]["cell_id"]
        ws2.send_json({"type": "select_cell", "cell_id": q2_id})
        wait_phase(ws2, "QUESTION_READING")

        ws2.send_json({"type": "buzz"})
        ans2_snap = wait_phase(ws2, "TEAM_ANSWER_INPUT")
        assert ans2_snap["can_submit_answer"] is True
        ws2.send_json({"type": "submit_answer", "answer": "Сатурн"})

        rev2_snap = wait_phase(ws2, "QUESTION_REVEAL")
        assert rev2_snap["active_question"]["revealed_answer"] is not None


def test_pack_history_and_theme_assembler(tmp_path: Path, monkeypatch) -> None:
    """Verify saving packs to history, listing themes, loading saved pack, and assembling custom mix."""
    monkeypatch.setattr(packs_store, "PACKS_HISTORY_DIR", tmp_path / "packs_history")
    client = TestClient(app)

    c = client.post("/api/rooms", json={"host_name": "Хост", "host_mode": "ai"}).json()
    code, t1 = c["room_code"], c["session_token"]

    # Load demo pack -> export -> import to persist into history
    client.post(f"/api/rooms/{code}/pack/demo")
    demo_pack = client.get(
        f"/api/rooms/{code}/pack/export", headers={"Authorization": f"Bearer {t1}"}
    ).json()
    r_imp = client.post(f"/api/rooms/{code}/pack/import", json=demo_pack)
    assert r_imp.status_code == 200

    hist = client.get("/api/packs/history").json()
    assert len(hist["packs"]) >= 1
    assert len(hist["themes"]) >= 2

    saved_pack_id = hist["packs"][0]["pack_id"]
    theme_keys = [th["theme_key"] for th in hist["themes"][:2]]

    # Load full pack directly from history
    r_load = client.post(f"/api/rooms/{code}/pack/from-history/{saved_pack_id}")
    assert r_load.status_code == 200

    # Assemble brand-new game from selected existing themes without AI regeneration
    r_asm = client.post(
        f"/api/rooms/{code}/pack/assemble",
        json={"title": "Мой микс тем", "theme_keys": theme_keys, "themes_per_round": 2},
    )
    assert r_asm.status_code == 200
    assert r_asm.json()["pack_title"] == "Мой микс тем"
    shutil.rmtree(tmp_path, ignore_errors=True)


def test_delete_team_and_block_start_with_empty_team() -> None:
    """Verify host can delete teams in LOBBY, cannot delete last team, and cannot start with empty teams."""
    client = TestClient(app)

    created = client.post("/api/rooms", json={"host_name": "Хост", "host_mode": "ai"}).json()
    code, host_token, inv = created["room_code"], created["session_token"], created["invite_token"]
    p2_token = client.post(
        f"/api/rooms/{code}/join", json={"player_name": "Гость", "invite_token": inv}
    ).json()["session_token"]

    assert (
        client.post(f"/api/rooms/{code}/pack/demo", headers={"Authorization": f"Bearer {host_token}"}).status_code
        == 200
    )

    def recv_until(ws, predicate, limit: int = 15):
        for _ in range(limit):
            msg = ws.receive_json()
            if predicate(msg):
                return msg
        raise AssertionError("Expected message not received")

    with client.websocket_connect(f"/ws/{code}?token={host_token}") as ws_host, client.websocket_connect(
        f"/ws/{code}?token={p2_token}"
    ) as ws_guest:
        snap_h = ws_host.receive_json()["data"]
        ws_guest.receive_json()
        assert len(snap_h["teams"]) == 2

        # Host creates a 3rd empty team
        ws_host.send_json({"type": "create_team", "name": "Лишняя команда"})
        snap_h = recv_until(ws_host, lambda m: m["type"] == "snapshot" and len(m["data"]["teams"]) == 3)["data"]
        extra_tid = next(t["team_id"] for t in snap_h["teams"] if t["name"] == "Лишняя команда")

        # Non-host cannot delete a team
        ws_guest.send_json({"type": "delete_team", "team_id": extra_tid})
        toast_g = recv_until(ws_guest, lambda m: m["type"] == "toast")
        assert "Только хост" in toast_g["message"]

        # Starting game while an empty team exists MUST be blocked
        ws_host.send_json({"type": "start_game"})
        toast_empty = recv_until(ws_host, lambda m: m["type"] == "toast")
        assert "пустой командой" in toast_empty["message"]

        # Host deletes the empty 3rd team
        ws_host.send_json({"type": "delete_team", "team_id": extra_tid})
        snap_h = recv_until(ws_host, lambda m: m["type"] == "snapshot" and len(m["data"]["teams"]) == 2)["data"]

        # Delete 2nd team (which has Guest) -> Guest becomes unassigned, 1 team remains
        t2_id = snap_h["teams"][1]["team_id"]
        ws_host.send_json({"type": "delete_team", "team_id": t2_id})
        snap_h = recv_until(ws_host, lambda m: m["type"] == "snapshot" and len(m["data"]["teams"]) == 1)["data"]
        last_tid = snap_h["teams"][0]["team_id"]

        # Cannot delete the last remaining team
        ws_host.send_json({"type": "delete_team", "team_id": last_tid})
        toast_last = recv_until(ws_host, lambda m: m["type"] == "toast")
        assert "хотя бы одна команда" in toast_last["message"]

        # Now 1 team exists and has a player (no empty teams) -> start_game succeeds
        ws_host.send_json({"type": "start_game"})
        started = recv_until(ws_host, lambda m: m["type"] == "snapshot" and m["data"]["phase"] == "ROUND_INTRO")
        assert started["data"]["phase"] == "ROUND_INTRO"


def test_pack_generator_prompts_enforce_topic_and_tone() -> None:
    """Verify AI pack prompts prioritize user topic_prompt and 18+ / dark humor fidelity."""
    from backend.ai.pack_generator import _build_planning_prompts, _build_theme_prompts
    from backend.schemas import PackGenerateRequest

    req = PackGenerateRequest(
        topic_prompt="черный юмор и 18+",
        rounds_count=1,
        themes_per_round=5,
        difficulty="medium",
        include_multimedia=True,
        sigame_fun_mode=True,
    )
    plan_sys, plan_usr = _build_planning_prompts(req)
    assert "черный юмор и 18+" in plan_usr
    assert "ПРИОРИТЕТ ТЕМЫ ЗАПРОСА" in plan_sys
    assert "НЕ навязывай музыкальные/клиповые темы" in plan_sys
    assert "18+" in plan_sys

    theme_sys, theme_usr = _build_theme_prompts(
        req=req,
        round_number=1,
        theme_title="Премии Дарвина",
        theme_desc="Самые абсурдные нелепые смерти",
        style_hint="normal",
    )
    assert "черный юмор и 18+" in theme_usr
    assert "без ханжеской самоцензуры" in theme_sys
    assert "не пихай поп-песни в немузыкальные темы" in theme_sys
