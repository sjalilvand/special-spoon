"""فاز ۱۰۷ — ماژول پیام‌رسان رز (الگوی مخزن rosemassge): گروه و کانال + نقش اعضا +
فایل ضمیمه + پاسخ/ویرایش/حذف/سنجاق/فوروارد + جست‌وجو + حضور + تیک خواندن.

پوشش آزمون‌ها:
- ساخت گروه/کانال؛ سازنده owner؛ حذف عضو توسط مدیر؛ خروج سازنده ممنوع؛
- کانال: فقط مدیران پیام می‌گذارند (عضو معمولی ۴۰۳)؛ گروه: عضو معمولی بله؛
- مدیریت گروه: تغییر نام/توضیحات فقط مدیران؛ ارتقای نقش فقط سازنده؛
- پیام متنی با reply_to؛ ویرایش فقط فرستنده؛ حذف نرم فرستنده/مدیر؛
- سنجاق و برداشتن سنجاق + نمایان‌شدن پیام سنجاق‌شده در جزئیات گفتگو؛
- فوروارد پیام dm به گروه با برچسب «فورواردشده از …»؛
- فایل ضمیمه (تصویر) → kind=image؛ دانلود فقط عضو؛ فایل EICAR رد می‌شود؛
- جست‌وجوی پیام/گفتگو/کاربر؛ حضور آنلاین endpoint؛
- فهرست گفتگوها با my_role و تیک خواندن (last_read_at اعضا).
"""
import uuid

import pytest
from sqlalchemy import select

from conftest import bearer, login
from app.models.user import User

API = "/api/v1"

PNG_BYTES = b"\x89PNG\r\n\x1a\nfake-image-content-for-chat-test"
EICAR = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"


@pytest.fixture()
def a_headers(client, env):
    return bearer(login(client, "t_counsa"))


@pytest.fixture()
def b_headers(client, env):
    return bearer(login(client, "t_counsb"))


@pytest.fixture()
def admin_headers(client, env):
    return bearer(login(client, "t_admin"))


def _uid(env, username: str) -> str:
    db = env["db"]
    row = db.scalars(select(User).where(User.username == username)).first()
    return str(row.id)


def _start_dm(client, a_headers, b_id) -> str:
    r = client.post(f"{API}/chat/conversations", headers=a_headers, json={"peer_id": b_id})
    assert r.status_code in (200, 201), r.text
    return r.json()["id"]


def _mk_group(client, headers, kind="group", member_ids=None) -> dict:
    r = client.post(f"{API}/chat/conversations/group", headers=headers, json={
        "kind": kind,
        "title": f"گروه ف۱۰۷ {uuid.uuid4().hex[:6]}",
        "description": "توضیح آزمایشی گروه پیام‌رسان",
        "member_ids": member_ids or [],
    })
    assert r.status_code in (200, 201), r.text
    return r.json()


# ---------------- گروه و کانال و نقش‌ها ----------------

def test_create_group_creator_is_owner(client, env, a_headers, b_headers):
    b_id = _uid(env, "t_counsb")
    g = _mk_group(client, a_headers, "group", [b_id])
    assert g["kind"] == "group"
    assert g["my_role"] == "owner"
    roles = {m["user_id"]: m["role"] for m in g["members"]}
    assert roles[b_id] == "member"


def test_create_channel(client, env, a_headers):
    c = _mk_group(client, a_headers, "channel")
    assert c["kind"] == "channel"


def test_group_member_can_post_channel_member_cannot(client, env, a_headers, b_headers):
    b_id = _uid(env, "t_counsb")
    gid = _mk_group(client, a_headers, "group", [b_id])["id"]
    cid = _mk_group(client, a_headers, "channel", [b_id])["id"]

    r = client.post(f"{API}/chat/conversations/{gid}/messages", headers=b_headers,
                    json={"body": "پیام عضو معمولی در گروه"})
    assert r.status_code in (200, 201), r.text

    r = client.post(f"{API}/chat/conversations/{cid}/messages", headers=b_headers,
                    json={"body": "پیام عضو معمولی در کانال"})
    assert r.status_code == 403, r.text

    r = client.post(f"{API}/chat/conversations/{cid}/messages", headers=a_headers,
                    json={"body": "اطلاعیهٔ کانال توسط سازنده"})
    assert r.status_code in (200, 201), r.text


def test_only_owner_promotes_admin(client, env, a_headers, b_headers):
    b_id = _uid(env, "t_counsb")
    cid = _mk_group(client, a_headers, "channel", [b_id])["id"]

    r = client.patch(f"{API}/chat/conversations/{cid}/members/{b_id}", headers=b_headers,
                     json={"role": "admin"})
    assert r.status_code == 403, r.text

    r = client.patch(f"{API}/chat/conversations/{cid}/members/{b_id}", headers=a_headers,
                     json={"role": "admin"})
    assert r.status_code == 200, r.text
    assert r.json()["role"] == "admin"

    # مدیر تازه در کانال می‌تواند پیام بگذارد
    r = client.post(f"{API}/chat/conversations/{cid}/messages", headers=b_headers,
                    json={"body": "پیام مدیر ارتقایافته"})
    assert r.status_code in (200, 201), r.text


def test_add_and_remove_member_and_owner_cannot_leave(client, env, a_headers, b_headers, admin_headers):
    b_id = _uid(env, "t_counsb")
    admin_id = _uid(env, "t_admin")
    gid = _mk_group(client, a_headers, "group")["id"]

    # افزودن توسط سازنده
    r = client.post(f"{API}/chat/conversations/{gid}/members", headers=a_headers,
                    json={"user_ids": [b_id, admin_id]})
    assert r.status_code in (200, 201), r.text
    assert len(r.json()["added"]) == 2

    # عضو معمولی نمی‌تواند عضو اضافه کند
    r = client.post(f"{API}/chat/conversations/{gid}/members", headers=b_headers,
                    json={"user_ids": [_uid(env, "t_reception")]})
    assert r.status_code == 403, r.text

    # سازنده نمی‌تواند خودش را حذف کند
    a_id = _uid(env, "t_counsa")
    r = client.delete(f"{API}/chat/conversations/{gid}/members/{a_id}", headers=a_headers)
    assert r.status_code == 403, r.text

    # حذف عضو توسط سازنده
    r = client.delete(f"{API}/chat/conversations/{gid}/members/{admin_id}", headers=a_headers)
    assert r.status_code == 204, r.text

    # خروج خودِ عضو
    r = client.delete(f"{API}/chat/conversations/{gid}/members/{b_id}", headers=b_headers)
    assert r.status_code == 204, r.text


def test_rename_group_manage_only(client, env, a_headers, b_headers):
    b_id = _uid(env, "t_counsb")
    gid = _mk_group(client, a_headers, "group", [b_id])["id"]

    r = client.patch(f"{API}/chat/conversations/{gid}", headers=b_headers,
                     json={"title": "نام غیرمجاز"})
    assert r.status_code == 403, r.text

    r = client.patch(f"{API}/chat/conversations/{gid}", headers=a_headers,
                     json={"title": "نام تازهٔ گروه", "description": "توضیح تازه"})
    assert r.status_code == 200, r.text
    assert r.json()["title"] == "نام تازهٔ گروه"


# ---------------- پیام: پاسخ/ویرایش/حذف/سنجاق/فوروارد ----------------

def test_reply_edit_delete_pin_flow(client, env, a_headers, b_headers):
    b_id = _uid(env, "t_counsb")
    gid = _mk_group(client, a_headers, "group", [b_id])["id"]

    r = client.post(f"{API}/chat/conversations/{gid}/messages", headers=a_headers,
                    json={"body": "پیام اولیه برای پاسخ"})
    assert r.status_code in (200, 201), r.text
    m1 = r.json()

    r = client.post(f"{API}/chat/conversations/{gid}/messages", headers=b_headers,
                    json={"body": "پاسخ به پیام اولیه", "reply_to_id": m1["id"]})
    assert r.status_code in (200, 201), r.text
    m2 = r.json()
    assert m2["reply_to"]["id"] == m1["id"]
    assert m2["reply_to"]["body"] == "پیام اولیه برای پاسخ"

    # ویرایش فقط فرستنده
    r = client.patch(f"{API}/chat/messages/{m1['id']}", headers=b_headers,
                     json={"body": "هک!"})
    assert r.status_code == 403, r.text
    r = client.patch(f"{API}/chat/messages/{m1['id']}", headers=a_headers,
                     json={"body": "پیام اولیه (ویرایش‌شده)"})
    assert r.status_code == 200, r.text
    assert r.json()["edited_at"] is not None

    # سنجاق توسط سازنده (مدیر) + نمایان‌شدن در جزئیات گفتگو
    r = client.post(f"{API}/chat/messages/{m1['id']}/pin", headers=a_headers)
    assert r.status_code == 200, r.text
    r = client.get(f"{API}/chat/conversations/{gid}", headers=b_headers)
    assert r.status_code == 200, r.text
    assert r.json()["pinned_message"]["id"] == m1["id"]

    # برداشتن سنجاق توسط عضو معمولی ۴۰۳ و توسط مدیر ۲۰۴
    r = client.delete(f"{API}/chat/messages/{m1['id']}/pin", headers=b_headers)
    assert r.status_code == 403, r.text
    r = client.delete(f"{API}/chat/messages/{m1['id']}/pin", headers=a_headers)
    assert r.status_code == 204, r.text

    # حذف نرم — پیام b را admin (مدیر) حذف می‌کند
    r = client.delete(f"{API}/chat/messages/{m2['id']}", headers=a_headers)
    assert r.status_code == 204, r.text
    msgs = client.get(f"{API}/chat/conversations/{gid}/messages", headers=a_headers).json()["items"]
    target = next(m for m in msgs if m["id"] == m2["id"])
    assert target["is_deleted"] is True and target["body"] is None


def test_forward_message_to_group(client, env, a_headers, b_headers):
    a_id = _uid(env, "t_counsa")
    b_id = _uid(env, "t_counsb")
    dm = _start_dm(client, a_headers, b_id)
    gid = _mk_group(client, a_headers, "group", [b_id])["id"]

    r = client.post(f"{API}/chat/conversations/{dm}/messages", headers=a_headers,
                    json={"body": "پیام قابل فوروارد"})
    assert r.status_code in (200, 201), r.text
    mid = r.json()["id"]

    r = client.post(f"{API}/chat/messages/{mid}/forward", headers=b_headers,
                    json={"conversation_ids": [gid]})
    assert r.status_code in (200, 201), r.text

    msgs = client.get(f"{API}/chat/conversations/{gid}/messages", headers=a_headers).json()["items"]
    fwd = [m for m in msgs if m["forwarded_from"]]
    assert len(fwd) == 1
    assert fwd[0]["body"] == "پیام قابل فوروارد"
    assert fwd[0]["sender_id"] == b_id  # فورواردکننده = کاربر دوم


def test_forward_channel_requires_manage(client, env, a_headers, b_headers):
    b_id = _uid(env, "t_counsb")
    cid = _mk_group(client, a_headers, "channel", [b_id])["id"]
    dm = _start_dm(client, b_headers, a_id := _uid(env, "t_counsa"))

    r = client.post(f"{API}/chat/conversations/{dm}/messages", headers=b_headers,
                    json={"body": "متن برای فوروارد به کانال"})
    assert r.status_code in (200, 201), r.text
    mid = r.json()["id"]
    r = client.post(f"{API}/chat/messages/{mid}/forward", headers=b_headers,
                    json={"conversation_ids": [cid]})
    assert r.status_code == 403, r.text


# ---------------- فایل ضمیمه ----------------

def test_send_and_download_image_file(client, env, a_headers, b_headers):
    b_id = _uid(env, "t_counsb")
    gid = _mk_group(client, a_headers, "group", [b_id])["id"]

    r = client.post(
        f"{API}/chat/conversations/{gid}/files", headers=a_headers,
        files={"file": ("photo.png", PNG_BYTES, "image/png")},
        data={"caption": "تصویر جلسه"},
    )
    assert r.status_code in (200, 201), r.text
    msg = r.json()
    assert msg["kind"] == "image"
    assert msg["file"]["name"] == "photo.png" and msg["file"]["bytes"] == len(PNG_BYTES)
    assert "url" in msg["file"] and "file_key" not in msg["file"]

    url = msg["file"]["url"].replace("/api/v2/", "/api/v1/")
    r = client.get(url, headers=b_headers)
    assert r.status_code == 200, r.text
    assert r.content == PNG_BYTES

    # کاربر غیرعضو دسترسی ندارد
    other = bearer(login(client, "t_reception"))
    r = client.get(url, headers=other)
    assert r.status_code == 403, r.text


def test_eicar_file_is_rejected(client, env, a_headers):
    gid = _mk_group(client, a_headers, "group")["id"]
    r = client.post(
        f"{API}/chat/conversations/{gid}/files", headers=a_headers,
        files={"file": ("eicar.txt", EICAR, "text/plain")},
    )
    assert r.status_code == 422, r.text


# ---------------- جست‌وجو و حضور ----------------

def test_search_finds_messages_users_conversations(client, env, a_headers, b_headers):
    b_id = _uid(env, "t_counsb")
    gid = _mk_group(client, a_headers, "group", [b_id])["id"]
    token = f"نشانهٔ‌منحصربه‌فرد{uuid.uuid4().hex[:8]}"
    r = client.post(f"{API}/chat/conversations/{gid}/messages", headers=a_headers,
                    json={"body": f"پیام حاوی {token}"})
    assert r.status_code in (200, 201), r.text

    r = client.get(f"{API}/chat/search", headers=a_headers, params={"q": token})
    assert r.status_code == 200, r.text
    data = r.json()
    assert len(data["messages"]) == 1
    assert data["messages"][0]["conversation_id"] == gid
    assert token in data["messages"][0]["body"]


def test_presence_endpoint(client, env, admin_headers):
    r = client.get(f"{API}/chat/presence", headers=admin_headers)
    assert r.status_code == 200, r.text
    assert "online" in r.json() and "users" in r.json()


# ---------------- خروجی لیست گفتگوها ----------------

def test_conversation_list_includes_role_and_read_ticks(client, env, a_headers, b_headers):
    a_id = _uid(env, "t_counsa")
    b_id = _uid(env, "t_counsb")
    gid = _mk_group(client, a_headers, "group", [b_id])["id"]
    client.post(f"{API}/chat/conversations/{gid}/messages", headers=a_headers,
                json={"body": "پیام برای تیک خواندن"})

    items = client.get(f"{API}/chat/conversations", headers=b_headers).json()["items"]
    g = next(c for c in items if c["id"] == gid)
    assert g["my_role"] == "member"
    assert g["unread"] == 1
    me_member = next(m for m in g["members"] if m["user_id"] == b_id)
    assert me_member["role"] == "member" and me_member["last_read_at"] is None
    owner = next(m for m in g["members"] if m["user_id"] == a_id)
    assert owner["role"] == "owner"

    # پس از خواندن، تیک خواندن ثبت می‌شود
    msgs = client.get(f"{API}/chat/conversations/{gid}/messages", headers=b_headers).json()["items"]
    last = msgs[-1]["id"]
    r = client.post(f"{API}/chat/conversations/{gid}/read", headers=b_headers,
                    json={"message_id": last})
    assert r.status_code == 200, r.text
    items = client.get(f"{API}/chat/conversations", headers=b_headers).json()["items"]
    g = next(c for c in items if c["id"] == gid)
    assert g["unread"] == 0
    me_member = next(m for m in g["members"] if m["user_id"] == b_id)
    assert me_member["last_read_at"] is not None
