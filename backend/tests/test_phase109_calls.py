"""فاز ۱۰۹ — آزمون تماس صوتی/تصویری: رلهٔ سیگنالینگ WebRTC روی WS چت.

گزارش کاربر: «من یکی را انتخاب می‌کنم جواب بهش نمی‌رسد» — این آزمون‌ها
مسیر رسیدن زنگ/سیگنال به طرف مقابل را سرتاسری ثابت می‌کنند:
- join (زنگ ورودی) به همهٔ اعضای دیگر می‌رسد (با from_user_id/from_name)؛
- offer/answer/ice هدفمند فقط به مخاطب موردنظر می‌رسد؛
- عضو غیرمخاطب و غیرعضو هیچ سیگنالی نمی‌گیرند؛
- سیگنال از غیرعضو رله نمی‌شود؛
- hangup پیام سیستمی تاریخچهٔ تماس می‌سازد.
"""
import uuid

import pytest

from conftest import bearer, login

API = "/api/v1"
WS = "/api/v2/chat/ws"


@pytest.fixture()
def call_group(client, env):
    """گروه با سه عضو (a، b، c) — a سازنده."""
    a = login(client, "t_counsa")
    b = login(client, "t_counsb")
    c = login(client, "t_reception")
    from sqlalchemy import select as _select
    from app.models.user import User as _User
    db = env["db"]
    uid = {}
    for name in ("t_counsa", "t_counsb", "t_reception"):
        uid[name] = str(db.scalars(_select(_User.id).where(_User.username == name)).first())
    r = client.post(f"{API}/chat/conversations/group", headers=bearer(a), json={
        "kind": "group", "title": "گروه تماس ف۱۰۹",
        "member_ids": [uid["t_counsb"], uid["t_reception"]],
    })
    assert r.status_code == 201, r.text
    return {"tokens": {"a": a, "b": b, "c": c}, "ids": uid, "gid": r.json()["id"]}


def recv_of(ws, want: str) -> dict:
    """پیام WS از نوع دلخواه — رویدادهای حضور (presence) و pong نادیده گرفته می‌شوند (فاز ۱۱۰)."""
    while True:
        msg = ws.receive_json()
        if msg.get("type") == want:
            return msg
        if msg.get("type") in ("presence", "pong"):
            continue
        raise AssertionError(f"پیام غیرمنتظره: {msg}")


def test_join_rings_all_other_members(client, env, call_group):
    g = call_group
    with client.websocket_connect(f"{WS}?token={g['tokens']['a']}") as ws_a, \
         client.websocket_connect(f"{WS}?token={g['tokens']['b']}") as ws_b, \
         client.websocket_connect(f"{WS}?token={g['tokens']['c']}") as ws_c:
        ws_a.send_json({
            "type": "call-signal", "conversation_id": g["gid"],
            "event": "join", "media": "video", "payload": {},
        })
        for ws_other, who in ((ws_b, "t_counsb"), (ws_c, "t_reception")):
            msg = recv_of(ws_other, "call-signal")
            assert msg["event"] == "join"
            assert msg["media"] == "video"
            assert msg["conversation_id"] == g["gid"]
            assert msg["from_user_id"] == g["ids"]["t_counsa"]
            assert msg["from_name"]
        # آغازگر خودش سیگنال نمی‌گیرد — ping/pong به‌عنوان مرز (presence نادیده)
        ws_a.send_json({"type": "ping"})
        assert recv_of(ws_a, "pong") == {"type": "pong"}


def test_targeted_offer_reaches_only_addressee(client, env, call_group):
    g = call_group
    with client.websocket_connect(f"{WS}?token={g['tokens']['a']}") as ws_a, \
         client.websocket_connect(f"{WS}?token={g['tokens']['b']}") as ws_b, \
         client.websocket_connect(f"{WS}?token={g['tokens']['c']}") as ws_c:
        ws_a.send_json({
            "type": "call-signal", "conversation_id": g["gid"],
            "event": "offer", "media": "audio", "to": g["ids"]["t_counsb"],
            "payload": {"sdp": {"type": "offer", "sdp": "v=0"}},
        })
        got = recv_of(ws_b, "call-signal")
        assert got["event"] == "offer" and got["payload"]["sdp"]["type"] == "offer"
        # عضو c (غیرمخاطب): هیچ سیگنالی نمی‌گیرد — نخستین پیام پس از ارسال، pong است
        ws_c.send_json({"type": "ping"})
        assert ws_c.receive_json() == {"type": "pong"}


def test_non_member_signal_is_not_relayed(client, env, call_group):
    g = call_group
    outsider = login(client, "t_manager")
    with client.websocket_connect(f"{WS}?token={outsider}") as ws_x, \
         client.websocket_connect(f"{WS}?token={g['tokens']['b']}") as ws_b:
        ws_x.send_json({
            "type": "call-signal", "conversation_id": g["gid"],
            "event": "offer", "media": "audio",
            "payload": {"sdp": {"type": "offer", "sdp": "v=0"}},
        })
        # سیگنال غیرعضو رله نمی‌شود؛ عضو b فقط ping/pong خودش را می‌بیند
        ws_b.send_json({"type": "ping"})
        assert ws_b.receive_json() == {"type": "pong"}


def test_hangup_broadcast_and_system_history_message(client, env, call_group):
    g = call_group
    with client.websocket_connect(f"{WS}?token={g['tokens']['a']}") as ws_a, \
         client.websocket_connect(f"{WS}?token={g['tokens']['b']}") as ws_b:
        ws_a.send_json({
            "type": "call-signal", "conversation_id": g["gid"],
            "event": "hangup", "media": "audio",
            "payload": {"duration_sec": 75},
        })
        msg = recv_of(ws_b, "call-signal")
        assert msg["event"] == "hangup"
    r = client.get(f"{API}/chat/conversations/{g['gid']}/messages", headers=bearer(g["tokens"]["a"]))
    assert r.status_code == 200, r.text
    kinds = [m["kind"] for m in r.json()["items"]]
    bodies = [m.get("body") or "" for m in r.json()["items"]]
    assert "system" in kinds
    assert any("پایان یافت" in b and "01:15" in b for b in bodies), bodies


def test_decline_reaches_caller(client, env, call_group):
    g = call_group
    with client.websocket_connect(f"{WS}?token={g['tokens']['a']}") as ws_a, \
         client.websocket_connect(f"{WS}?token={g['tokens']['b']}") as ws_b:
        # b در پاسخ به زنگ a، تماس را رد می‌کند
        ws_b.send_json({
            "type": "call-signal", "conversation_id": g["gid"],
            "event": "decline", "media": "audio", "to": g["ids"]["t_counsa"],
            "payload": {},
        })
        msg = recv_of(ws_a, "call-signal")
        assert msg["event"] == "decline"
        assert msg["from_user_id"] == g["ids"]["t_counsb"]
