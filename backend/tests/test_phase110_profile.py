"""فاز ۱۱۰ — پروفایل کاربر (تصویر + مشخصات)، پاک شدن نشان نخوانده و حضور آنلاین.

گزارش کاربر:
1) «وقتی پیام را می‌خوانه باید دیگه دیده نشود» → پس از markRead، شمارندهٔ
   نخواندهٔ گفتگو در لیست باید صفر شود.
2) تایپینگ/آنلاین → رویداد presence روی WS هنگام اتصال/قطع به اعضای گفتگو.
3) عکس پروفایل و مشخصات → GET/PATCH /users/me + POST/DELETE /users/me/avatar
   + سرو تصویر GET /users/{id}/avatar + avatar_url در اعضای چت و فهرست مخاطبان.
"""
import uuid

import pytest

from conftest import bearer, login

API = "/api/v1"
WS = "/api/v2/chat/ws"

# PNG یک‌پیکسلی معتبر (۱×۱ شفاف) برای آزمون بارگذاری آواتار
PNG_1PX = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
    "0000000d4944415478da6364000000060002308102ba0000000049454e44ae426082"
)


@pytest.fixture()
def dm_pair(client, env):
    """گفتگوی دو نفرهٔ از پیش ساخته بین t_counsa و t_counsb."""
    a = login(client, "t_counsa")
    b = login(client, "t_counsb")
    from sqlalchemy import select as _select
    from app.models.user import User as _User
    db = env["db"]
    uid = {}
    for name in ("t_counsa", "t_counsb"):
        uid[name] = str(db.scalars(_select(_User.id).where(_User.username == name)).first())
    r = client.post(f"{API}/chat/conversations", headers=bearer(a), json={"peer_id": uid["t_counsb"]})
    assert r.status_code == 201, r.text
    return {"tokens": {"a": a, "b": b}, "ids": uid, "cid": r.json()["id"]}


def recv_of(ws, want: str) -> dict:
    """پیام WS از نوع دلخواه — presence/pong/message نادیده بر اساس نیاز آزمون."""
    while True:
        msg = ws.receive_json()
        if msg.get("type") == want:
            return msg
        if msg.get("type") in ("pong",):
            continue
        raise AssertionError(f"پیام غیرمنتظره: {msg}")


# ---------------------------------------------------------------------------
# مشخصات پروفایل
# ---------------------------------------------------------------------------

def test_me_profile_get_and_patch(client, env, dm_pair):
    a = dm_pair["tokens"]["a"]
    r = client.get(f"{API}/users/me", headers=bearer(a))
    assert r.status_code == 200, r.text
    assert r.json()["bio"] is None

    r = client.patch(f"{API}/users/me", headers=bearer(a), json={
        "display_name": "دکتر آزمون ف۱۱۰", "bio": "روان‌شناس بالینی — آزمون پروفایل",
    })
    assert r.status_code == 200, r.text
    assert r.json()["display_name"] == "دکتر آزمون ف۱۱۰"
    assert r.json()["bio"] == "روان‌شناس بالینی — آزمون پروفایل"

    # اعتبارسنجی: بیوی بلندتر از سقف ۴۲۲
    r = client.patch(f"{API}/users/me", headers=bearer(a), json={"bio": "x" * 601})
    assert r.status_code == 422
    # نام خالی ۴۲۲
    r = client.patch(f"{API}/users/me", headers=bearer(a), json={"display_name": ""})
    assert r.status_code == 422


def test_avatar_upload_serve_and_delete(client, env, dm_pair):
    a = dm_pair["tokens"]["a"]
    uid_a = dm_pair["ids"]["t_counsa"]

    # بارگذاری
    r = client.post(f"{API}/users/me/avatar", headers=bearer(a),
                    files={"file": ("avatar.png", PNG_1PX, "image/png")})
    assert r.status_code == 201, r.text
    avatar_url = r.json()["avatar_url"]
    assert avatar_url and f"/chat/users/{uid_a}/avatar?v=" in avatar_url

    # سرو برای کاربر واردشده
    b = dm_pair["tokens"]["b"]
    r = client.get(avatar_url, headers=bearer(b))  # avatar_url با /api/v2 آغاز می‌شود
    assert r.status_code == 200, r.text
    assert r.headers["content-type"].startswith("image/png")
    assert r.headers.get("cache-control", "").startswith("private")

    # بدون نسخهٔ نسخه‌شکن هم سرو می‌شود
    r = client.get(f"/api/v2/chat/users/{uid_a}/avatar", headers=bearer(b))
    assert r.status_code == 200

    # mime نامعتبر ۴۲۲
    r = client.post(f"{API}/users/me/avatar", headers=bearer(a),
                    files={"file": ("x.txt", b"hello", "text/plain")})
    assert r.status_code == 422

    # حجم بیش از سقف ۴۱۳
    big = PNG_1PX + b"\x00" * (5 * 1024 * 1024)
    r = client.post(f"{API}/users/me/avatar", headers=bearer(a),
                    files={"file": ("big.png", big, "image/png")})
    assert r.status_code == 413

    # حذف → ۲۰۴ و avatar_url تهی
    r = client.delete(f"{API}/users/me/avatar", headers=bearer(a))
    assert r.status_code == 204
    r = client.get(f"{API}/users/me", headers=bearer(a))
    assert r.json()["avatar_url"] is None
    # سرو پس از حذف ۴۰۴
    r = client.get(f"/api/v2/chat/users/{uid_a}/avatar", headers=bearer(b))
    assert r.status_code == 404


def test_avatar_url_in_chat_members_and_directory(client, env, dm_pair):
    a, b = dm_pair["tokens"]["a"], dm_pair["tokens"]["b"]
    r = client.post(f"{API}/users/me/avatar", headers=bearer(a),
                    files={"file": ("avatar.png", PNG_1PX, "image/png")})
    assert r.status_code == 201

    r = client.get(f"{API}/chat/conversations", headers=bearer(b))
    assert r.status_code == 200
    conv = next(c for c in r.json()["items"] if c["id"] == dm_pair["cid"])
    me_member = next(m for m in conv["members"] if m["user_id"] == dm_pair["ids"]["t_counsa"])
    assert me_member["avatar_url"], conv["members"]

    r = client.get(f"{API}/users/directory", headers=bearer(b))
    assert r.status_code == 200
    row = next(u for u in r.json()["items"] if u["id"] == dm_pair["ids"]["t_counsa"])
    assert row["avatar_url"]


# ---------------------------------------------------------------------------
# پاک شدن نشان نخوانده پس از خواندن (گزارش کاربر)
# ---------------------------------------------------------------------------

def test_unread_clears_after_mark_read(client, env, dm_pair):
    a, b = dm_pair["tokens"]["a"], dm_pair["tokens"]["b"]
    r = client.post(f"{API}/chat/conversations/{dm_pair['cid']}/messages", headers=bearer(a),
                    json={"body": "پیام آزمون نخوانده"})
    assert r.status_code == 200, r.text
    msg_id = r.json()["id"]

    r = client.get(f"{API}/chat/conversations", headers=bearer(b))
    conv = next(c for c in r.json()["items"] if c["id"] == dm_pair["cid"])
    # گفتگوی get-or-create ممکن است پیام‌های آزمون‌های پیشین را هم داشته باشد
    assert conv["unread"] >= 1, conv["unread"]

    # خواندن → نشان باید دیگر دیده نشود (صفر شود)
    r = client.post(f"{API}/chat/conversations/{dm_pair['cid']}/read", headers=bearer(b),
                    json={"message_id": msg_id})
    assert r.status_code == 200, r.text
    r = client.get(f"{API}/chat/conversations", headers=bearer(b))
    conv = next(c for c in r.json()["items"] if c["id"] == dm_pair["cid"])
    assert conv["unread"] == 0, conv["unread"]


# ---------------------------------------------------------------------------
# حضور آنلاین روی WS
# ---------------------------------------------------------------------------

def test_presence_online_broadcast_on_connect(client, env, dm_pair):
    a, b = dm_pair["tokens"]["a"], dm_pair["tokens"]["b"]
    with client.websocket_connect(f"{WS}?token={b}") as ws_b:
        with client.websocket_connect(f"{WS}?token={a}") as ws_a:
            # اتصال a → عضو دیگر (b) رویداد presence online می‌گیرد
            msg = recv_of(ws_b, "presence")
            assert msg["user_id"] == dm_pair["ids"]["t_counsa"]
            assert msg["online"] is True
            # last_seen_at در اتصال به‌روز شده است
            r = client.get(f"{API}/chat/conversations", headers=bearer(b))
            conv = next(c for c in r.json()["items"] if c["id"] == dm_pair["cid"])
            peer = next(m for m in conv["members"] if m["user_id"] == dm_pair["ids"]["t_counsa"])
            assert peer["online"] is True
        # قطع a → رویداد آفلاین
        msg = recv_of(ws_b, "presence")
        assert msg["user_id"] == dm_pair["ids"]["t_counsa"]
        assert msg["online"] is False
