"""فاز ۱۰۰ — ACAD-02/LMS-001 سند تحویل: بارگذاری چند فایل مستقل برای هر جلسه آکادمی.

الزام کلیدی سند تحویل (بند ACAD-02): «بارگذاری هم‌زمان چند فایل و مشاهده/
دانلود همهٔ فایل‌ها» + ACAD-03 (پشتیبانی ویدئو، صوت، PDF، جزوه و تمرین).

پوشش آزمون‌ها:
- بارگذاری هم‌زمان ۳ فایل (ویدئو/PDF/جزوه) در یک درخواست؛ حدس kind از
  mime وقتی kinds داده نشود؛ فرادادهٔ خروجی هیچ آدرس ذخیره‌سازی ندارد.
- کنترل دسترسی: کاربر بدون ثبت‌نام ۴۰۳؛ ثبت‌نام فعال پس از پرداخت
  sandbox فهرست و دانلود همهٔ فایل‌ها دارد؛ جلسهٔ رایگان برای هر کاربر
  واردشده باز است؛ انتشار پلکانی (release_after_days) → ۴۰۳ coming_soon.
- قرنطینه (B39/SEC-03): فایل اجرایی ثبت می‌شود اما دانلود ۴۰۳ می‌گیرد.
- نقش‌ها: مشاور/پذیرش اجازهٔ بارگذاری ندارد (۴۰۳)؛ مدیریت فقط
  SYSTEM_ADMIN/ORG_MANAGER.
- ویرایش (PATCH) و حذف (DELETE) فایل + ثبت رویداد Audit.
"""
import uuid

import pytest
from sqlalchemy import select

from conftest import bearer, login

API = "/api/v1"


@pytest.fixture()
def manager_headers(client, env):
    return bearer(login(client, "t_manager"))


@pytest.fixture()
def applicant_headers(client, env):
    return bearer(login(client, "t_appa"))


@pytest.fixture()
def counselor_headers(client, env):
    return bearer(login(client, "t_counsa"))


# ---------------- helpers ----------------

def _mk_course(client, headers, price=0, status="published") -> dict:
    suffix = uuid.uuid4().hex[:8]
    r = client.post(f"{API}/courses", headers=headers, json={
        "slug": f"course-f100-{suffix}",
        "title": f"دوره فاز ۱۰۰ {suffix}",
        "summary": "دوره آزمایشی چندفایلی",
        "price_amount": price,
    })
    assert r.status_code == 201, r.text
    course = r.json()
    if status:
        r = client.patch(f"{API}/courses/{course['id']}", headers=headers,
                         json={"status": status})
        assert r.status_code == 200, r.text
        course = r.json()
    return course


def _mk_session(client, headers, course_id, is_free=False, release_after_days=0) -> dict:
    r = client.post(f"{API}/courses/{course_id}/sessions", headers=headers, json={
        "title": f"جلسه ف۱۰۰ {uuid.uuid4().hex[:6]}",
        "duration_minutes": 90,
        "is_free": is_free,
        "release_after_days": release_after_days,
    })
    assert r.status_code == 201, r.text
    return r.json()


def _upload(client, headers, course_id, session_id, files, kinds=None):
    data = {"kinds": kinds} if kinds else None
    return client.post(
        f"{API}/academy/courses/{course_id}/sessions/{session_id}/files",
        headers=headers, files=files, data=data,
    )


def _enroll_and_pay(client, course, applicant_headers, manager_headers) -> None:
    r = client.post(f"{API}/public/courses/{course['slug']}/enroll",
                    headers=applicant_headers)
    assert r.status_code == 200, r.text
    order = r.json()["order"]
    r = client.post(f"{API}/orders/{order['id']}/payments", headers=manager_headers,
                    json={"gateway": "sandbox"})
    assert r.status_code == 201, r.text
    authority = r.json()["authority"]
    r = client.post(f"{API}/payments/{authority}/verify", headers=manager_headers)
    assert r.status_code == 200 and r.json()["ok"] is True, r.text


EICAR_ACADEMY = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"


MULTI_FILES = [
    ("files", ("video.mp4", b"\x00\x00\x00\x18ftypmp4fake-video-bytes", "video/mp4")),
    ("files", ("lesson.pdf", b"%PDF-1.4 fake-pdf-bytes", "application/pdf")),
    ("files", ("handout.txt", "جزوهٔ آزمایشی جلسه اول".encode("utf-8"), "text/plain")),
]


# ---------------- آزمون‌ها ----------------

def test_upload_multiple_files_at_once(client, env, manager_headers):
    """الزام کلیدی ACAD-02: چند فایل در یک درخواست، همه ثبت و فهرست می‌شوند."""
    course = _mk_course(client, manager_headers)
    sess = _mk_session(client, manager_headers, course["id"])

    r = _upload(client, manager_headers, course["id"], sess["id"], MULTI_FILES,
                kinds=["video", "pdf", "handout"])
    assert r.status_code == 201, r.text
    files = r.json()["files"]
    assert len(files) == 3
    assert [f["kind"] for f in files] == ["video", "pdf", "handout"]
    # هیچ آدرس ذخیره‌سازی در خروجی نیست (قاعدهٔ «ویدیو هرگز در خروجی عمومی نمی‌رود»)
    for f in files:
        assert "storage_key" not in f and "url" not in f and "download_url" not in f
        assert f["scan_status"] == "clean" and f["size_bytes"] > 0

    # فهرست هر بار با کنترل دسترسی — همان ۳ فایل مرتب
    r = client.get(f"{API}/academy/courses/{course['id']}/sessions/{sess['id']}/files",
                   headers=manager_headers)
    assert r.status_code == 200, r.text
    listed = r.json()["files"]
    assert len(listed) == 3
    assert [f["original_name"] for f in listed] == ["video.mp4", "lesson.pdf", "handout.txt"]


def test_kind_guessed_from_mime_when_not_given(client, env, manager_headers):
    course = _mk_course(client, manager_headers)
    sess = _mk_session(client, manager_headers, course["id"])
    r = _upload(client, manager_headers, course["id"], sess["id"], MULTI_FILES)
    assert r.status_code == 201, r.text
    assert [f["kind"] for f in r.json()["files"]] == ["video", "pdf", "other"]


def test_purchased_user_lists_and_downloads_all_files(client, env, manager_headers,
                                                      applicant_headers):
    """ACAD-02: «مشاهده/دانلود همه فایل‌ها» برای واجد شرط پس از خرید."""
    course = _mk_course(client, manager_headers, price=500000)
    sess = _mk_session(client, manager_headers, course["id"])
    up = _upload(client, manager_headers, course["id"], sess["id"], MULTI_FILES,
                 kinds=["video", "pdf", "handout"])
    assert up.status_code == 201, up.text
    uploaded = up.json()["files"]

    _enroll_and_pay(client, course, applicant_headers, manager_headers)

    r = client.get(f"{API}/academy/courses/{course['id']}/sessions/{sess['id']}/files",
                   headers=applicant_headers)
    assert r.status_code == 200, r.text
    listed = {f["id"]: f for f in r.json()["files"]}
    assert set(listed) == {f["id"] for f in uploaded}

    # دانلود همهٔ فایل‌ها و تطبیق بایت‌ها
    payloads = [b"\x00\x00\x00\x18ftypmp4fake-video-bytes", b"%PDF-1.4 fake-pdf-bytes",
                "جزوهٔ آزمایشی جلسه اول".encode("utf-8")]
    for f, expected in zip(uploaded, payloads):
        r = client.get(f"{API}/academy/session-files/{f['id']}/download",
                       headers=applicant_headers)
        assert r.status_code == 200, r.text
        assert r.headers.get("content-disposition", "").find(f["original_name"]) >= 0
        assert r.content == expected


def test_learner_without_enrollment_is_forbidden(client, env, manager_headers,
                                                 counselor_headers):
    """مسیر منفی: کاربر واردشدهٔ بدون ثبت‌نام ۴۰۳ می‌گیرد (فهرست و دانلود)."""
    course = _mk_course(client, manager_headers, price=500000)
    sess = _mk_session(client, manager_headers, course["id"])
    up = _upload(client, manager_headers, course["id"], sess["id"], MULTI_FILES)
    assert up.status_code == 201, up.text
    fid = up.json()["files"][0]["id"]

    r = client.get(f"{API}/academy/courses/{course['id']}/sessions/{sess['id']}/files",
                   headers=counselor_headers)
    assert r.status_code == 403, r.text
    r = client.get(f"{API}/academy/session-files/{fid}/download", headers=counselor_headers)
    assert r.status_code == 403, r.text


def test_free_session_open_to_any_logged_in_user(client, env, manager_headers,
                                                 counselor_headers):
    """جلسهٔ پیش‌نمایش رایگان: هر کاربر واردشده فایل‌ها را می‌بیند."""
    course = _mk_course(client, manager_headers, price=500000)
    sess = _mk_session(client, manager_headers, course["id"], is_free=True)
    up = _upload(client, manager_headers, course["id"], sess["id"], MULTI_FILES[:1])
    assert up.status_code == 201, up.text

    r = client.get(f"{API}/academy/courses/{course['id']}/sessions/{sess['id']}/files",
                   headers=counselor_headers)
    assert r.status_code == 200, r.text
    assert len(r.json()["files"]) == 1


def test_release_window_blocks_until_unlock(client, env, manager_headers,
                                            applicant_headers):
    """انتشار پلکانی: ثبت‌نام فعال اما جلسه هنوز آزاد نشده → ۴۰۳؛ مدیر bypass."""
    course = _mk_course(client, manager_headers, price=500000)
    sess = _mk_session(client, manager_headers, course["id"], release_after_days=7)
    up = _upload(client, manager_headers, course["id"], sess["id"], MULTI_FILES[:1])
    assert up.status_code == 201, up.text
    fid = up.json()["files"][0]["id"]

    _enroll_and_pay(client, course, applicant_headers, manager_headers)
    r = client.get(f"{API}/academy/courses/{course['id']}/sessions/{sess['id']}/files",
                   headers=applicant_headers)
    assert r.status_code == 403, r.text
    r = client.get(f"{API}/academy/session-files/{fid}/download", headers=applicant_headers)
    assert r.status_code == 403, r.text

    # مدیر محتوا بدون ثبت‌نام دسترسی دارد
    r = client.get(f"{API}/academy/courses/{course['id']}/sessions/{sess['id']}/files",
                   headers=manager_headers)
    assert r.status_code == 200, r.text


def test_quarantined_file_recorded_but_not_downloadable(client, env, manager_headers,
                                                        applicant_headers):
    """SEC-03/B39: فایل اجرایی ردیف ثبت می‌شود اما دانلود ۴۰۳ می‌گیرد."""
    course = _mk_course(client, manager_headers, price=500000)
    sess = _mk_session(client, manager_headers, course["id"])
    files = [("files", ("evil.exe", b"MZfake-binary", "application/x-msdownload"))]
    up = _upload(client, manager_headers, course["id"], sess["id"], files)
    assert up.status_code == 201, up.text
    row = up.json()["files"][0]
    assert row["scan_status"] == "quarantined"

    _enroll_and_pay(client, course, applicant_headers, manager_headers)
    r = client.get(f"{API}/academy/session-files/{row['id']}/download",
                   headers=applicant_headers)
    assert r.status_code == 403, r.text
    # مدیر هم فایل قرنطینه را دانلود نمی‌کند
    r = client.get(f"{API}/academy/session-files/{row['id']}/download",
                   headers=manager_headers)
    assert r.status_code == 403, r.text


def test_upload_requires_manage_role(client, env, manager_headers, counselor_headers):
    """نقش غیرمجاز (مشاور/پذیرش) نمی‌تواند فایل بارگذاری کند؛ ۴۰۱ بدون توکن."""
    course = _mk_course(client, manager_headers)
    sess = _mk_session(client, manager_headers, course["id"])
    r = _upload(client, counselor_headers, course["id"], sess["id"], MULTI_FILES[:1])
    assert r.status_code == 403, r.text
    r = _upload(client, {}, course["id"], sess["id"], MULTI_FILES[:1])
    assert r.status_code == 401, r.text


def test_patch_and_delete_session_file(client, env, manager_headers):
    course = _mk_course(client, manager_headers)
    sess = _mk_session(client, manager_headers, course["id"])
    up = _upload(client, manager_headers, course["id"], sess["id"], MULTI_FILES[:1])
    fid = up.json()["files"][0]["id"]

    r = client.patch(f"{API}/academy/session-files/{fid}", headers=manager_headers,
                     json={"title": "ویدئوی ویرایش‌شده", "kind": "audio", "sort_order": 5})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["title"] == "ویدئوی ویرایش‌شده" and body["kind"] == "audio" \
        and body["sort_order"] == 5

    r = client.patch(f"{API}/academy/session-files/{fid}", headers=manager_headers,
                     json={"kind": "not-a-kind"})
    assert r.status_code == 422, r.text

    r = client.delete(f"{API}/academy/session-files/{fid}", headers=manager_headers)
    assert r.status_code == 204, r.text
    r = client.get(f"{API}/academy/courses/{course['id']}/sessions/{sess['id']}/files",
                   headers=manager_headers)
    assert r.status_code == 200 and r.json()["files"] == []


def test_empty_file_rejected(client, env, manager_headers):
    course = _mk_course(client, manager_headers)
    sess = _mk_session(client, manager_headers, course["id"])
    files = [("files", ("empty.pdf", b"", "application/pdf"))]
    r = _upload(client, manager_headers, course["id"], sess["id"], files)
    assert r.status_code == 422, r.text


def test_audit_events_recorded(client, env, manager_headers):
    """ثبت رویدادهای امنیتی upload/update/delete در Audit (الزام جدول شواهد)."""
    from app.db.session import SessionLocal
    from app.models.audit import AuditEvent

    course = _mk_course(client, manager_headers)
    sess = _mk_session(client, manager_headers, course["id"])
    up = _upload(client, manager_headers, course["id"], sess["id"], MULTI_FILES[:1])
    fid = up.json()["files"][0]["id"]
    client.patch(f"{API}/academy/session-files/{fid}", headers=manager_headers,
                 json={"sort_order": 3})
    client.delete(f"{API}/academy/session-files/{fid}", headers=manager_headers)

    db = SessionLocal()
    try:
        actions = [
            a for (a,) in db.execute(
                select(AuditEvent.action).where(
                    AuditEvent.entity_type == "course_session_file",
                    AuditEvent.entity_id == fid,
                ).order_by(AuditEvent.created_at, AuditEvent.id)
            ).all()
        ]
    finally:
        db.close()
    assert actions == [
        "academy.session_file.upload",
        "academy.session_file.update",
        "academy.session_file.delete",
    ], actions


# ---------------- فاز ۱۰۴ — رفع باگ «ویدیو به‌زودی» در صفحهٔ دوره ----------------

def test_course_detail_counts_uploaded_video_as_has_video(client, env, manager_headers):
    """فایل ویدئو/صوتِ بارگذاری‌شدهٔ جلسه (ACAD-02/03) در خروجی عمومی دوره
    باید has_video=True و files_count بدهد؛ تا حالا فقط video_url ملاک بود و
    جلسات دارای فایل در سایت «ویدیو به‌زودی» نشان می‌دادند (گزارش کاربر:
    rosedoctor.ir/academy/c/cbt-essentials پس از پرداخت)."""
    course = _mk_course(client, manager_headers)
    s1 = _mk_session(client, manager_headers, course["id"])  # دارای فایل ویدئو
    s2 = _mk_session(client, manager_headers, course["id"])  # بدون فایل

    r = _upload(client, manager_headers, course["id"], s1["id"], [
        ("files", ("lesson.mp4", b"\x00\x00\x00\x18ftypmp4fake-video", "video/mp4")),
    ])
    assert r.status_code == 201, r.text

    r = client.get(f"{API}/academy/courses/{course['slug']}")
    assert r.status_code == 200, r.text
    eps = {e["id"]: e for e in r.json()["episodes"]}
    assert eps[s1["id"]]["has_video"] is True
    assert eps[s1["id"]]["files_count"] == 1
    assert eps[s2["id"]]["has_video"] is False
    assert eps[s2["id"]]["files_count"] == 0


def test_quarantined_video_file_does_not_make_episode_playable(client, env, manager_headers):
    """فایل قرنطینه‌شده قابل پخش نیست؛ نباید has_video جلسه را روشن کند
    (وگرنه دکمهٔ پخش در سایت به صفحهٔ خالی می‌رسد)."""
    course = _mk_course(client, manager_headers)
    sess = _mk_session(client, manager_headers, course["id"])
    r = _upload(client, manager_headers, course["id"], sess["id"], [
        ("files", ("evil.mp4", EICAR_ACADEMY, "video/mp4")),
    ])
    assert r.status_code == 201, r.text
    assert r.json()["files"][0]["scan_status"] == "quarantined"

    r = client.get(f"{API}/academy/courses/{course['slug']}")
    eps = {e["id"]: e for e in r.json()["episodes"]}
    assert eps[sess["id"]]["has_video"] is False
    assert eps[sess["id"]]["files_count"] == 0


def test_audio_file_also_counts_as_playable_media(client, env, manager_headers):
    """صوت (ACAD-03) هم در «فایل‌های قابل پخش جلسه» می‌آید و دکمهٔ مشاهدهٔ
    جلسه در سایت ظاهر می‌شود."""
    course = _mk_course(client, manager_headers)
    sess = _mk_session(client, manager_headers, course["id"])
    r = _upload(client, manager_headers, course["id"], sess["id"], [
        ("files", ("podcast.mp3", b"ID3fake-audio-bytes", "audio/mpeg")),
    ])
    assert r.status_code == 201, r.text

    r = client.get(f"{API}/academy/courses/{course['slug']}")
    eps = {e["id"]: e for e in r.json()["episodes"]}
    assert eps[sess["id"]]["has_video"] is True
    assert eps[sess["id"]]["files_count"] == 1
