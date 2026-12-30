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


def test_user_auth_ownership_and_delete_protection(tmp_path: Path, monkeypatch) -> None:
    """Verify registration, login, X-User-Token ownership filtering (mine vs all), and delete protection."""
    import backend.auth as auth_mod

    monkeypatch.setattr(auth_mod, "USERS_FILE", tmp_path / "users.json")
    monkeypatch.setattr(auth_mod, "AUTH_SECRET_FILE", tmp_path / ".auth_secret")
    monkeypatch.setattr(packs_store, "PACKS_HISTORY_DIR", tmp_path / "packs_history")

    client = TestClient(app)

    # Registration requires valid promo code ("diilka" by default)
    r_bad_promo = client.post(
        "/api/auth/register",
        json={"username": "RandomGuy", "password": "secret1", "promo_code": "wrong"},
    )
    assert r_bad_promo.status_code == 403

    r_no_promo = client.post(
        "/api/auth/register",
        json={"username": "RandomGuy", "password": "secret1"},
    )
    assert r_no_promo.status_code == 403

    # Register two users with valid promo code
    r1 = client.post(
        "/api/auth/register",
        json={"username": "Алиса_1", "password": "secret1", "promo_code": "diilka"},
    )
    assert r1.status_code == 200
    tok1 = r1.json()["token"]
    uid1 = r1.json()["user"]["user_id"]

    # Case-insensitive duplicate username rejected
    r_dup = client.post(
        "/api/auth/register",
        json={"username": "алиса_1", "password": "secret2", "promo_code": "DIILKA"},
    )
    assert r_dup.status_code == 400

    # Login
    r_login = client.post("/api/auth/login", json={"username": "Алиса_1", "password": "secret1"})
    assert r_login.status_code == 200
    assert r_login.json()["user"]["user_id"] == uid1

    # /api/auth/me
    assert client.get("/api/auth/me", headers={"X-User-Token": tok1}).json()["user"]["username"] == "Алиса_1"
    assert client.get("/api/auth/me").json()["user"] is None

    r2 = client.post(
        "/api/auth/register",
        json={"username": "Bob", "password": "secret2", "promo_code": "diilka"},
    )
    assert r2.status_code == 200
    tok2 = r2.json()["token"]

    # Unauthenticated visitor cannot generate using the server OpenRouter key
    room_resp = client.post("/api/rooms", json={"host_name": "Хост", "host_mode": "ai"}).json()
    code, host_tok = room_resp["room_code"], room_resp["session_token"]
    r_unauth_gen = client.post(
        f"/api/rooms/{code}/pack/generate",
        json={"topic_prompt": "Кино", "key_mode": "server"},
    )
    assert r_unauth_gen.status_code == 403
    client.post(f"/api/rooms/{code}/pack/demo")
    demo_pack = client.get(
        f"/api/rooms/{code}/pack/export", headers={"Authorization": f"Bearer {host_tok}"}
    ).json()

    pack_a = {**demo_pack, "pack_id": "pack_alice", "title": "Пак Алисы"}
    pack_b = {**demo_pack, "pack_id": "pack_bob", "title": "Пак Боба"}
    assert (
        client.post(
            f"/api/rooms/{code}/pack/import",
            json=pack_a,
            headers={"X-User-Token": tok1},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/rooms/{code}/pack/import",
            json=pack_b,
            headers={"X-User-Token": tok2},
        ).status_code
        == 200
    )

    # scope=all returns both, scope=mine filters to caller
    all_hist = client.get("/api/packs/history", params={"scope": "all"}).json()
    assert len(all_hist["packs"]) == 2

    alice_hist = client.get(
        "/api/packs/history",
        params={"scope": "mine"},
        headers={"X-User-Token": tok1},
    ).json()
    assert [p["pack_id"] for p in alice_hist["packs"]] == ["pack_alice"]
    assert alice_hist["packs"][0]["owner_name"] == "Алиса_1"

    unauth_mine = client.get("/api/packs/history", params={"scope": "mine"}).json()
    assert unauth_mine["packs"] == []

    # Bob cannot delete Alice's pack (403)
    del_forbidden = client.delete(
        "/api/packs/history/pack_alice",
        headers={"X-User-Token": tok2},
    )
    assert del_forbidden.status_code == 403

    # Alice can delete her own pack (200)
    del_ok = client.delete(
        "/api/packs/history/pack_alice",
        headers={"X-User-Token": tok1},
    )
    assert del_ok.status_code == 200
    assert del_ok.json()["ok"] is True

    shutil.rmtree(tmp_path, ignore_errors=True)


def test_return_to_lobby_from_match_summary() -> None:
    """Verify return_to_lobby resets scores, round, and pack played flags while preserving teams/players."""
    from backend.game.manager import room_manager

    client = TestClient(app)
    created = client.post("/api/rooms", json={"host_name": "Хост", "host_mode": "ai"}).json()
    code, host_token, inv = (
        created["room_code"],
        created["session_token"],
        created["invite_token"],
    )
    p2_token = client.post(
        f"/api/rooms/{code}/join", json={"player_name": "Игрок 2", "invite_token": inv}
    ).json()["session_token"]

    assert client.post(f"/api/rooms/{code}/pack/demo").status_code == 200

    room = room_manager.get_room(code)
    assert room is not None

    with client.websocket_connect(f"/ws/{code}?token={host_token}") as ws1, client.websocket_connect(
        f"/ws/{code}?token={p2_token}"
    ) as ws2:
        ws1.receive_json()
        ws2.receive_json()

        # Simulate finished match state
        room.phase = "MATCH_SUMMARY"
        room.round_number = 3
        for t in room.teams.values():
            t.score = 1500
        for p in room.players.values():
            p.correct_answers = 3
            p.fast_buzzes = 2
        assert room.pack is not None
        room.pack.rounds[0].themes[0].questions[0].played = True
        room.pack.final_themes[0].eliminated = True

        ws1.send_json({"type": "return_to_lobby"})

        snap = None
        for _ in range(15):
            msg = ws1.receive_json()
            if msg["type"] == "snapshot" and msg["data"]["phase"] == "LOBBY":
                snap = msg["data"]
                break

        assert snap is not None
        assert snap["phase"] == "LOBBY"
        assert snap["round_number"] == 1
        assert len(snap["teams"]) == 2
        assert len(snap["players"]) == 2
        assert all(t["score"] == 0 for t in snap["teams"])
        assert all(p["correct_answers"] == 0 and p["fast_buzzes"] == 0 for p in snap["players"])
        assert room.pack.rounds[0].themes[0].questions[0].played is False
        assert room.pack.final_themes[0].eliminated is False


def test_pack_generator_media_per_round_and_custom_themes() -> None:
    """Verify media_per_round quota allocation and 1-by-1 custom_themes merging."""
    from backend.ai.pack_generator import (
        _allocate_round_media_quotas,
        _build_planning_prompts,
        _build_theme_prompts,
        _normalize_plan,
    )
    from backend.schemas import CustomThemeSpec, PackGenerateRequest

    req = PackGenerateRequest(
        topic_prompt="Кино и музыка",
        rounds_count=1,
        themes_per_round=5,
        media_per_round=8,
        include_multimedia=True,
        custom_themes=[
            CustomThemeSpec(title="Саундтреки 90-х", format="audio_hits"),
            CustomThemeSpec(title="Культовые постеры", format="image_visual"),
        ],
    )
    assert req.media_per_round == 8

    # Clamping check
    req_clamped = PackGenerateRequest(media_per_round=99)
    assert req_clamped.media_per_round == 30

    # Partial custom_themes asks AI for remaining 3 themes and lists user themes
    plan_sys, plan_usr = _build_planning_prompts(
        req,
        remaining_count=3,
        custom_theme_titles=["Саундтреки 90-х", "Культовые постеры"],
    )
    assert "ТОЛЬКО 3 недостающих тем" in plan_sys
    assert "Саундтреки 90-х" in plan_usr

    # Full custom_themes asks only for title and final_themes
    full_sys, _ = _build_planning_prompts(
        req,
        remaining_count=0,
        custom_theme_titles=["Т1", "Т2", "Т3", "Т4", "Т5"],
    )
    assert "final_themes" in full_sys
    assert '"rounds"' not in full_sys

    # Merge custom + AI themes
    raw_plan = {
        "title": "Мой кастомный пак",
        "rounds": [
            {
                "round_number": 1,
                "themes": [
                    {"title": "ИИ Тема 1", "description": "d1", "style_hint": "normal"},
                    {"title": "ИИ Тема 2", "description": "d2", "style_hint": "muted_clips"},
                    {"title": "ИИ Тема 3", "description": "d3", "style_hint": "normal"},
                ],
            }
        ],
        "final_themes": [],
    }
    title, planned_rounds, _finals = _normalize_plan(raw_plan, req)
    assert title == "Мой кастомный пак"
    assert [t["title"] for t in planned_rounds[0]] == [
        "Саундтреки 90-х",
        "Культовые постеры",
        "ИИ Тема 1",
        "ИИ Тема 2",
        "ИИ Тема 3",
    ]

    quotas = _allocate_round_media_quotas(planned_rounds[0], media_per_round=8, include_multimedia=True)
    # Dedicated interactive themes ("Саундтреки 90-х", "Культовые постеры", "ИИ Тема 2" [muted_clips]) get 5/5
    assert quotas == [5, 5, 0, 5, 0]

    t_sys, _ = _build_theme_prompts(
        req=req,
        round_number=1,
        theme_title="Саундтреки 90-х",
        theme_desc="",
        style_hint="audio_hits",
        target_media_count=5,
    )
    assert "5 ИЗ 5" in t_sys
    assert "audio_clip" in t_sys

    m_sys, _ = _build_theme_prompts(
        req=req,
        round_number=1,
        theme_title="Клипы без звука",
        theme_desc="",
        style_hint="normal",
        target_media_count=5,
    )
    assert "5 ИЗ 5" in m_sys
    assert "muted_video" in m_sys


def test_siq_parser_v4_v5_and_theme_splitter(tmp_path: Path, monkeypatch) -> None:
    """Verify parse_siq_bytes for SI v4 and v5 XML, disk media serving, and 5+3 theme splitting."""
    import io
    import zipfile
    import backend.sibrowser as sibrowser

    monkeypatch.setattr(sibrowser, "SIQ_MEDIA_DIR", tmp_path / "siq_media")

    # 1. SI v5 XML with image + audio + 8-question theme
    q_blocks_v5 = "\n".join(
        f"""
        <question price="{i * 100}">
          <params>
            <param name="question" type="content">
              {"<item type='image' isRef='True'>pic.png</item>" if i == 1 else ""}
              <item type="text">Вопрос номер {i}</item>
            </param>
          </params>
          <right><answer>Ответ {i}</answer></right>
        </question>
        """
        for i in range(1, 9)
    )
    xml_v5 = f"""<?xml version="1.0" encoding="utf-8"?>
    <package name="Тестовый SIQ v5" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
      <rounds>
        <round name="Раунд 1">
          <themes>
            <theme name="Большая тема">
              <questions>{q_blocks_v5}</questions>
            </theme>
          </themes>
        </round>
        <round name="Финал" type="final">
          <themes>
            <theme name="Финальная">
              <questions>
                <question price="0">
                  <params><param name="question" type="content"><item type="text">Финал?</item></param></params>
                  <right><answer>Да</answer></right>
                </question>
              </questions>
            </theme>
          </themes>
        </round>
      </rounds>
    </package>""".encode("utf-8")

    buf_v5 = io.BytesIO()
    with zipfile.ZipFile(buf_v5, "w") as zf:
        zf.writestr("content.xml", xml_v5)
        zf.writestr("Images/pic.png", b"\x89PNG\r\n\x1a\nFAKEPNGDATA")

    pack_v5 = sibrowser.parse_siq_bytes(buf_v5.getvalue(), "v5.siq")
    assert pack_v5.title == "Тестовый SIQ v5"
    assert len(pack_v5.rounds) == 1
    assert len(pack_v5.rounds[0].themes[0].questions) == 8
    q1 = pack_v5.rounds[0].themes[0].questions[0]
    assert q1.media_kind == "image"
    assert q1.media_token is not None
    assert len(pack_v5.final_themes) == 1

    # Verify disk-backed media is served via /api/media/{token}
    client = TestClient(app)
    media_resp = client.get(f"/api/media/{q1.media_token}")
    assert media_resp.status_code == 200
    assert media_resp.content == b"\x89PNG\r\n\x1a\nFAKEPNGDATA"

    # Split 8-question theme into 5 + 3 chunks
    split_pack = sibrowser.build_pack_from_siq(
        parsed_pack=pack_v5,
        selected_theme_keys=["0:0"],
        split_size=5,
        title="Нарезанный пак",
    )
    assert split_pack.title == "Нарезанный пак"
    assert len(split_pack.rounds[0].themes) == 2
    assert split_pack.rounds[0].themes[0].title == "Большая тема (ч. 1)"
    assert len(split_pack.rounds[0].themes[0].questions) == 5
    assert split_pack.rounds[0].themes[1].title == "Большая тема (ч. 2)"
    assert len(split_pack.rounds[0].themes[1].questions) == 3

    # 2. SI v4 XML with <scenario><atom> and <type name="auction">
    xml_v4 = """<?xml version="1.0" encoding="utf-8"?>
    <package name="Тестовый SIQ v4" version="4">
      <rounds>
        <round name="Первый">
          <themes>
            <theme name="Классика v4">
              <questions>
                <question price="200">
                  <type name="auction" />
                  <scenario>
                    <atom type="audio">@track.mp3</atom>
                    <atom type="say">Угадайте мелодию</atom>
                  </scenario>
                  <right><answer>Мелодия</answer></right>
                </question>
              </questions>
            </theme>
          </themes>
        </round>
      </rounds>
    </package>""".encode("utf-8")

    buf_v4 = io.BytesIO()
    with zipfile.ZipFile(buf_v4, "w") as zf:
        zf.writestr("content.xml", xml_v4)
        zf.writestr("Audio/track.mp3", b"ID3FAKEMP3")

    pack_v4 = sibrowser.parse_siq_bytes(buf_v4.getvalue(), "v4.siq")
    assert pack_v4.title == "Тестовый SIQ v4"
    q_v4 = pack_v4.rounds[0].themes[0].questions[0]
    assert q_v4.type == "auction"
    assert q_v4.media_kind == "audio_clip"
    assert q_v4.media_token is not None
    assert "Угадайте мелодию" in q_v4.question_text

    shutil.rmtree(tmp_path, ignore_errors=True)
