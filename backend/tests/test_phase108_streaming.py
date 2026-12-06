"""فاز ۱۰۸ — استریم ویدئو/فایل حجیم با بلیت امضاشده + Range (رفع باگ گزارش کاربر:
پخش ویدئوهای حجیم آکادمی/چت با دانلود کامل blob کُند و ناموفق بود).

پوشش آزمون‌ها:
- آکادمی: بلیت پخش برای واجد شرط؛ استریم بدون هدر Authorization؛ پشتیبانی
  Range (206 + بخش درخواستی)؛ dl=1 → attachment؛ بلیت نامعتبر/نامربوط → 401؛
  فایل قرنطینه → پخش ممنوع؛ دسترسی غیرواجد → 403.
- چت: بلیت پخش فایل پیام برای عضو؛ استریم بدون هدر + Range 206؛ dl=1.
"""
import uuid

import pytest

from conftest import bearer, login
from test_phase100_session_files import _mk_course, _mk_session, _upload

API = "/api/v1"

VIDEO_BYTES = b"\x00\x00\x00\x18ftypmp4" + b"V" * 500  # ۵۰۸ بایت «ویدئوی» آزمایشی


# ---------------- آکادمی ----------------

@pytest.fixture()
def manager_headers(client, env):
    return bearer(login(client, "t_manager"))


def _mk_video_file(client, headers) -> tuple[dict, dict]:
    """دوره + جلسه + فایل ویدئوی بارگذاری‌شده؛ خروجی (course, file)."""
    course = _mk_course(client, headers)
    sess = _mk_session(client, headers, course["id"])
    r = _upload(client, headers, course["id"], sess["id"], [
        ("files", ("lesson.mp4", VIDEO_BYTES, "video/mp4")),
    ])
    assert r.status_code == 201, r.text
    return course, r.json()["files"][0]


def test_academy_play_ticket_and_stream_without_auth_header(client, env, manager_headers):
    course, f = _mk_video_file(client, manager_headers)
    r = client.get(f"{API}/academy/session-files/{f['id']}/play", headers=manager_headers)
    assert r.status_code == 200, r.text
    url = r.json()["url"]
    assert "/stream?ticket=" in url and "session-files" in url

    # استریم بدون هیچ هدر احراز هویت — همان رفتار <video src=…>
    r2 = client.get(url)
    assert r2.status_code == 200, r2.text
    assert r2.content == VIDEO_BYTES
    assert r2.headers["content-type"].startswith("video/mp4")
    assert r2.headers["accept-ranges"] == "bytes"


def test_academy_stream_supports_range_requests(client, env, manager_headers):
    course, f = _mk_video_file(client, manager_headers)
    path = client.get(f"{API}/academy/session-files/{f['id']}/play", headers=manager_headers).json()["url"]

    r = client.get(path, headers={"Range": "bytes=0-9"})
    assert r.status_code == 206, r.status_code
    assert r.content == VIDEO_BYTES[:10]
    assert r.headers["content-range"] == f"bytes 0-9/{len(VIDEO_BYTES)}"


def test_academy_stream_dl_param_forces_attachment(client, env, manager_headers):
    course, f = _mk_video_file(client, manager_headers)
    url = client.get(f"{API}/academy/session-files/{f['id']}/play", headers=manager_headers).json()["url"]
    r = client.get(f"{url}&dl=1")
    assert r.status_code == 200
    assert r.headers["content-disposition"].startswith("attachment")


def test_academy_stream_rejects_bad_and_foreign_tickets(client, env, manager_headers):
    course, f = _mk_video_file(client, manager_headers)
    course2, f2 = _mk_video_file(client, manager_headers)

    # بدون بلیت / بلیت نامعتبر
    r = client.get(f"{API}/academy/session-files/{f['id']}/stream?ticket=nonsense")
    assert r.status_code == 401, r.text
    # بلیت فایل دیگر برای این فایل
    url2 = client.get(f"{API}/academy/session-files/{f2['id']}/play", headers=manager_headers).json()["url"]
    ticket2 = url2.split("ticket=")[1]
    r = client.get(f"{API}/academy/session-files/{f['id']}/stream?ticket={ticket2}")
    assert r.status_code == 401, r.text


def test_academy_play_denied_for_outsider_and_quarantined(client, env, manager_headers):
    course, f = _mk_video_file(client, manager_headers)
    # کاربر بدون مدیریت/ثبت‌نام
    other = bearer(login(client, "t_reception"))
    r = client.get(f"{API}/academy/session-files/{f['id']}/play", headers=other)
    assert r.status_code == 403, r.text

    # فایل قرنطینه‌شده (EICAR)
    sess = _mk_session(client, manager_headers, course["id"])
    r = _upload(client, manager_headers, course["id"], sess["id"], [
        ("files", ("evil.mp4", b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*", "video/mp4")),
    ])
    assert r.status_code == 201 and r.json()["files"][0]["scan_status"] == "quarantined"
    qf = r.json()["files"][0]
    r = client.get(f"{API}/academy/session-files/{qf['id']}/play", headers=manager_headers)
    assert r.status_code == 403, r.text


# ---------------- چت ----------------

@pytest.fixture()
def chat_ctx(client, env):
    """گروه با دو عضو + فایل ویدئوی بارگذاری‌شده توسط سازنده."""
    a = bearer(login(client, "t_counsa"))
    b = bearer(login(client, "t_counsb"))
    from sqlalchemy import select as _select
    from app.models.user import User as _User
    db = env["db"]
    b_id = str(db.scalars(_select(_User.id).where(_User.username == "t_counsb")).first())
    r = client.post(f"{API}/chat/conversations/group", headers=a, json={
        "kind": "group", "title": "گروه استریم ف۱۰۸", "member_ids": [b_id],
    })
    assert r.status_code == 201, r.text
    gid = r.json()["id"]
    r = client.post(
        f"{API}/chat/conversations/{gid}/files", headers=a,
        files={"file": ("clip.mp4", VIDEO_BYTES, "video/mp4")},
    )
    assert r.status_code == 201, r.text
    msg = r.json()
    return a, b, gid, msg


def test_chat_play_ticket_and_stream_without_auth_header(client, env, chat_ctx):
    a, b, gid, msg = chat_ctx
    r = client.get(f"{API}/chat/files/{msg['id']}/play", headers=b)
    assert r.status_code == 200, r.text
    url = r.json()["url"]
    assert "/chat/files/" in url and "/stream?ticket=" in url

    r2 = client.get(url)
    assert r2.status_code == 200, r2.text
    assert r2.content == VIDEO_BYTES
    assert r2.headers["accept-ranges"] == "bytes"


def test_chat_stream_range_and_dl(client, env, chat_ctx):
    a, b, gid, msg = chat_ctx
    path = client.get(f"{API}/chat/files/{msg['id']}/play", headers=a).json()["url"]

    r = client.get(path, headers={"Range": "bytes=10-19"})
    assert r.status_code == 206
    assert r.content == VIDEO_BYTES[10:20]
    assert r.headers["content-range"] == f"bytes 10-19/{len(VIDEO_BYTES)}"

    r = client.get(f"{path}&dl=1")
    assert r.status_code == 200
    assert r.headers["content-disposition"].startswith("attachment")


def test_chat_play_denied_for_non_member(client, env, chat_ctx):
    a, b, gid, msg = chat_ctx
    other = bearer(login(client, "t_reception"))
    r = client.get(f"{API}/chat/files/{msg['id']}/play", headers=other)
    assert r.status_code == 403, r.text
