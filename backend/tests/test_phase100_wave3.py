"""فاز ۱۰۰ موج ۳ سند اجرایی: AI-001/002، SITE-001/002، TEST-002/003، INT-001."""
import uuid as _uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from conftest import bearer, login, next_national_code

from app.db.session import SessionLocal
from app.models.farakhan import FarakhanSubmission
from app.models.people import Counselor
from app.models.psych_test import (
    PsychAttempt,
    PsychInterpretation,
    PsychQuestion,
    PsychStatus,
    PsychTest,
    PsychTestVersion,
)
from app.models.user import User, UserStatus

API = "/api/v1"



from app.core.security import hash_password  # noqa: E402


def _mk_w3_user(db, label: str) -> User:
    """کاربر اختصاصی موج ۳ — شرکت در آزمون/گفتگو بدون آلودگی شمارش‌های سایر تست‌ها."""
    u = User(username=f"t_w3_{label}_{_uuid.uuid4().hex[:8]}", display_name=f"کاربر موج۳ {label}",
             status=UserStatus.ACTIVE, must_change_password=False)
    u.password_hash = hash_password("TestPass!1234")
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def _w3_token(client: TestClient, db_user: User) -> dict:
    return bearer(login(client, db_user.username))


def _admin(client: TestClient) -> dict:
    return bearer(login(client, "t_admin"))


def _user_id(username: str) -> _uuid.UUID:
    db = SessionLocal()
    try:
        return db.query(User).filter(User.username == username).one().id
    finally:
        db.close()


# ---------------------------------------------------------------- ابزار آزمون
def _mk_published_test(db, *, slug: str, with_scale: bool = False) -> PsychTest:
    """ابزار منتشرشده با دو سؤال دوگزینه‌ای (نمره‌ها ۰/۱) و بازهٔ تفسیر."""
    t = PsychTest(
        slug=slug, title="آزمون موج ۳", description="ابزار آزمایشی فاز ۱۰۰",
        status=PsychStatus.PUBLISHED,
        reviewed_at=datetime.now(timezone.utc),
    )
    db.add(t)
    db.flush()
    db.add(PsychQuestion(
        test_id=t.id, prompt="سؤال اول", sort_order=0,
        options=[{"label": "خیر", "score": 0}, {"label": "بله", "score": 1}],
    ))
    db.add(PsychQuestion(
        test_id=t.id, prompt="سؤال دوم", sort_order=1,
        options=[{"label": "خیر", "score": 0}, {"label": "بله", "score": 1}],
    ))
    db.add(PsychInterpretation(test_id=t.id, score_min=0, score_max=1, label="طبیعی", sort_order=0))
    db.add(PsychInterpretation(test_id=t.id, score_min=2, score_max=2, label="بالای حد", sort_order=1))
    db.commit()
    db.refresh(t)
    return t


# ---------------------------------------------------------------- AI-001
def test_ai_policy_blocks_role(client: TestClient, env, monkeypatch):
    from app.core.config import get_settings

    s = get_settings()
    monkeypatch.setattr(s, "ai_blocked_roles", "APPLICANT")
    h = bearer(login(client, "t_appa"))
    r = client.post(f"{API}/ai/chat", headers=h, json={"message": "سلام"})
    assert r.status_code == 403, r.text
    r2 = client.post(f"{API}/ai/agent/chat", headers=h, json={"message": "سلام"})
    assert r2.status_code == 403, r2.text
    # مدیر بدون مسدودی پاسخ می‌گیرد
    monkeypatch.setattr(s, "ai_blocked_roles", "")
    r3 = client.post(f"{API}/ai/chat", headers=_admin(client), json={"message": "سلام"})
    assert r3.status_code == 200, r3.text

    # پنل سیاست مدیر
    r4 = client.get(f"{API}/ai/admin/policy", headers=_admin(client))
    assert r4.status_code == 200, r4.text
    assert r4.json()["policy"]["enabled"] is True
    # کاربر عادی به پنل سیاست راه ندارد
    h5 = bearer(login(client, "t_counsa"))
    r5 = client.get(f"{API}/ai/admin/policy", headers=h5)
    assert r5.status_code == 403, r5.text


def test_ai_redacts_sensitive_data(client: TestClient, env):
    """مرز پرونده: دادهٔ حساسِ در جریان گفتگو در پاسخ/لاگ ماسک می‌شود."""
    h = _admin(client)
    secret = "کد ملی: 1234567890 و کارت 6037-9975-1234-5678 و mail a.b@x.com"
    r = client.post(f"{API}/ai/agent/chat", headers=h, json={"message": secret})
    assert r.status_code == 200, r.text
    body = r.json()
    assert "1234567890" not in body["response"], body
    assert "6037-9975-1234-5678" not in body["response"], body
    assert "a.b@x.com" not in body["response"], body
    # در بازپخش نشست هم ماسک شده است (پیام‌های assistant/tool — ورودی خود کاربر مستثنا)
    sid = body["session_id"]
    r2 = client.get(f"{API}/ai/agent/sessions/{sid}/messages", headers=h)
    assert r2.status_code == 200, r2.text
    joined = "\n".join(m["content"] for m in r2.json()["items"] if m["role"] != "user")
    assert "1234567890" not in joined and "a.b@x.com" not in joined
    # سرویس خالص ماسک (قطعی)
    from app.services.ai_governance import redact_sensitive

    assert "**********" in redact_sensitive("کد ملی 1234567890")
    assert redact_sensitive("موبایل 09121234567 عادی") .count("09121234567") == 1  # موبایل ماسک نمی‌شود


# ---------------------------------------------------------------- AI-002
def test_ai_usage_limit_and_log(client: TestClient, env, monkeypatch):
    from app.core.config import get_settings

    s = get_settings()
    monkeypatch.setattr(s, "ai_daily_message_limit", 2)
    uid = _user_id("t_counsb")
    h = bearer(login(client, "t_counsb"))
    r1 = client.post(f"{API}/ai/chat", headers=h, json={"message": "سلام"})
    assert r1.status_code == 200, r1.text
    r2 = client.post(f"{API}/ai/chat", headers=h, json={"message": "سلام"})
    assert r2.status_code == 200, r2.text
    r3 = client.post(f"{API}/ai/chat", headers=h, json={"message": "سلام"})
    assert r3.status_code == 429, r3.text
    assert "روزانه" in r3.json()["detail"]
    monkeypatch.setattr(s, "ai_daily_message_limit", 100)

    # ردیف مصرف ثبت شده است
    from app.models.ai import AiUsageLog  # noqa: E402

    db = SessionLocal()
    try:
        n = db.query(AiUsageLog).filter(AiUsageLog.user_id == uid).count()
        assert n >= 2, n
        row = db.query(AiUsageLog).filter(AiUsageLog.user_id == uid).first()
        assert row.feature == "chat" and row.total_tokens > 0
    finally:
        db.close()
    r4 = client.get(f"{API}/ai/admin/usage?days=7", headers=_admin(client))
    assert r4.status_code == 200, r4.text
    body = r4.json()
    assert body["total_interactions"] >= 2
    assert any(u["display_name"] for u in body["top_users"])


# ---------------------------------------------------------------- TEST-002
def test_psych_version_snapshot_and_activate(client: TestClient, env):
    db = SessionLocal()
    try:
        t = _mk_published_test(db, slug=f"wave3-ver-{_uuid.uuid4().hex[:8]}")
    finally:
        db.close()
    h = _admin(client)
    r = client.post(f"{API}/psych-tests/{t.id}/versions", headers=h, json={
        "source_name": "پرسشنامهٔ آزمایشی رز، ۱۴۰۵",
        "source_detail": "کلید و هنجار طبق دفترچهٔ داخلی — دارای حق نشر",
    })
    assert r.status_code == 201, r.text
    v1 = r.json()
    assert v1["version"] == 1 and v1["is_active"] is True
    assert v1["question_count"] == 2 and v1["max_score"] == 2
    assert v1["has_source"] is True

    r2 = client.get(f"{API}/psych-tests/{t.id}/versions", headers=h)
    assert r2.status_code == 200 and len(r2.json()["items"]) == 1

    # نسخهٔ دوم بعد از ویرایش سؤال‌ها → شمار سؤال به‌روز و فعال‌شدن نسخهٔ جدید
    db = SessionLocal()
    try:
        db.add(PsychQuestion(
            test_id=t.id, prompt="سؤال سوم", sort_order=2,
            options=[{"label": "خیر", "score": 0}, {"label": "بله", "score": 3}],
        ))
        db.commit()
    finally:
        db.close()
    r3 = client.post(f"{API}/psych-tests/{t.id}/versions", headers=h, json={})
    assert r3.status_code == 201, r3.text
    v2 = r3.json()
    assert v2["version"] == 2 and v2["question_count"] == 3 and v2["is_active"] is True
    r4 = client.post(f"{API}/psych-tests/{t.id}/versions/{v1['id']}/activate", headers=h)
    assert r4.status_code == 200 and r4.json()["is_active"] is True
    # اجرای آزمون به نسخهٔ فعال ارجاع می‌شود (کاربر اختصاصی موج ۳)
    db = SessionLocal()
    try:
        w3u = _mk_w3_user(db, "ver")
    finally:
        db.close()
    h_user = _w3_token(client, w3u)
    r5 = client.post(f"{API}/public/psych-tests/{t.slug}/attempts", headers=h_user,
                     json={"answers": [1, 1, 0]})
    assert r5.status_code == 201, r5.text
    att = r5.json()["attempt"]
    assert att["test_version_id"] == v1["id"], att
    # نمره‌دهی همیشه از بانک زنده انجام می‌شود (نسخه = snapshot منشأ):
    # raw = ۱+۱+۰ = ۲ و بیشینهٔ فعلی = ۱+۱+۳ = ۵ → استاندارد ۴۰٫۰
    assert att["raw_score"] == 2.0 and att["standard_score"] == 40.0, att


# ---------------------------------------------------------------- TEST-003
def test_attempt_scores_and_specialist_review(client: TestClient, env):
    db = SessionLocal()
    try:
        t = _mk_published_test(db, slug=f"wave3-rev-{_uuid.uuid4().hex[:8]}")
    finally:
        db.close()
    db = SessionLocal()
    try:
        w3u = _mk_w3_user(db, "rev")
    finally:
        db.close()
    h_user = _w3_token(client, w3u)
    r = client.post(f"{API}/public/psych-tests/{t.slug}/attempts", headers=h_user,
                    json={"answers": [1, 1]})
    assert r.status_code == 201, r.text
    att = r.json()["attempt"]
    assert att["raw_score"] == 2.0
    assert att["standard_score"] == 100.0
    assert att["specialist_review_status"] == "pending"

    # صف بازبینی متخصص
    h_sup = bearer(login(client, "t_super"))
    r2 = client.get(f"{API}/psych-attempts/pending-review", headers=h_sup)
    assert r2.status_code == 200, r2.text
    assert any(i["id"] == att["id"] for i in r2.json()["items"])

    # تأیید متخصص با یادداشت
    r3 = client.post(f"{API}/psych-attempts/{att['id']}/specialist-review", headers=h_sup,
                     json={"approve": True, "note": "با کلید فعلی هم‌خوان است"})
    assert r3.status_code == 200, r3.text
    body = r3.json()
    assert body["specialist_review_status"] == "approved"
    assert body["specialist_reviewed_by_name"] is not None
    # بازبینی مجدد (رد با دلیل) — آخرین وضعیت می‌ماند
    r4 = client.post(f"{API}/psych-attempts/{att['id']}/specialist-review", headers=h_sup,
                     json={"approve": False, "note": "نیاز به اجرای مجدد"})
    assert r4.status_code == 200 and r4.json()["specialist_review_status"] == "rejected"

    # متقاضی حق بازبینی ندارد
    h_app = bearer(login(client, "t_appa"))
    r5 = client.post(f"{API}/psych-attempts/{att['id']}/specialist-review", headers=h_app,
                     json={"approve": True})
    assert r5.status_code == 403, r5.text


# ---------------------------------------------------------------- SITE-001
def test_site_seo_cycle_and_sitemap(client: TestClient, env, monkeypatch):
    h = _admin(client)
    seo = {"meta_title": "مرکز مشاوره رز دکتر", "meta_description": "خدمات مشاوره و آزمون روان‌شناسی",
           "keywords": "مشاوره، آزمون، رز دکتر", "robots": "index, follow",
           "og_image": "/api/v1/site-content/images/abc.png"}
    r = client.put(f"{API}/site-content/admin/home", headers=h,
                   json={"content": {"hero": "سلام"}, "seo": seo})
    assert r.status_code == 200, r.text
    assert r.json()["draft_seo"]["meta_title"] == "مرکز مشاوره رز دکتر"

    # طول بیش از سقف ۴۲۲
    r2 = client.put(f"{API}/site-content/admin/home", headers=h,
                    json={"content": {"hero": "سلام"}, "seo": {"meta_title": "x" * 80}})
    assert r2.status_code == 422, r2.text

    # تا پیش از انتشار، عمومی SEO ندارد
    r3 = client.get(f"{API}/site-content/public/seo")
    assert r3.status_code == 200
    before = r3.json()
    r4 = client.post(f"{API}/site-content/admin/home/publish", headers=h)
    assert r4.status_code == 200, r4.text
    assert r4.json()["published_seo"]["meta_title"] == "مرکز مشاوره رز دکتر"
    r5 = client.get(f"{API}/site-content/public/seo")
    after = r5.json()
    assert "home" in after and after["home"]["meta_title"] == "مرکز مشاوره رز دکتر"
    assert after != before

    # sitemap و robots (با پایهٔ عمومی واقعی)
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "public_base_url", "https://rosedoctor.ir")
    r6 = client.get(f"{API}/public/sitemap.xml")
    assert r6.status_code == 200
    assert "urlset" in r6.text and "https://rosedoctor.ir/" in r6.text
    r7 = client.get(f"{API}/public/robots.txt")
    assert r7.status_code == 200
    assert "Disallow: /panel" in r7.text and "Sitemap: https://rosedoctor.ir/api/v1/public/sitemap.xml" in r7.text


# ---------------------------------------------------------------- SITE-002
def _mk_farakhan_submission(db) -> FarakhanSubmission:
    nc = next_national_code()
    row = FarakhanSubmission(
        tracking_code=f"FRK-W3-{_uuid.uuid4().hex[:10].upper()}",
        first_name="همکار", last_name="فراخوان", national_code=nc,
        gender="female", birth_date_jalali="1370/01/01",
        education_degree="master", education_field="روان‌شناسی بالینی",
        license_status="valid", license_number="L-12345",
        center_ownership="rented", province_name="تهران", county_name="تهران",
        phone="02112345678", mobile_number="09123334455",
        individual_rooms=2, group_rooms=1, child_rooms=0, counselors_count=3,
        terms_accepted_at=datetime.now(timezone.utc),
        status="new",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def test_farakhan_accept_creates_counselor(client: TestClient, env):
    h = _admin(client)
    db = SessionLocal()
    try:
        sub = _mk_farakhan_submission(db)
        nc = sub.national_code
    finally:
        db.close()

    r = client.put(f"{API}/farakhan/admin/submissions/{sub.id}/status", headers=h,
                   json={"status": "accepted", "note": "صلاحیت کامل"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "accepted" and body["counselor_created"] is True
    assert body["counselor_id"] is not None

    db = SessionLocal()
    try:
        c = db.query(Counselor).filter(Counselor.national_id == nc).one()
        assert c.first_name == "همکار" and c.specialty == "روان‌شناسی بالینی"
        assert c.license_verified is True
        sub2 = db.get(FarakhanSubmission, sub.id)
        assert str(sub2.counselor_id) == body["counselor_id"]
        # ثبت‌نامِ دوم با کد ملی دیگر → مشاور جدا
    finally:
        db.close()

    # idempotent: ثبت‌نامِ دیگر با همان کد ملی در وضعیت accepted، پروندهٔ تکراری نمی‌سازد
    r2 = client.put(f"{API}/farakhan/admin/submissions/{sub.id}/status", headers=h,
                    json={"status": "accepted"})
    assert r2.status_code == 200 and r2.json()["counselor_created"] is False
    assert r2.json()["counselor_id"] == body["counselor_id"]

    # رد درخواست → هیچ مشاوری ساخته نمی‌شود
    db = SessionLocal()
    try:
        sub3 = _mk_farakhan_submission(db)
        nc3 = sub3.national_code
    finally:
        db.close()
    r3 = client.put(f"{API}/farakhan/admin/submissions/{sub3.id}/status", headers=h,
                    json={"status": "rejected", "note": "ناقص"})
    assert r3.status_code == 200 and r3.json()["counselor_id"] is None
    db = SessionLocal()
    try:
        assert db.query(Counselor).filter(Counselor.national_id == nc3).count() == 0
    finally:
        db.close()


# ---------------------------------------------------------------- INT-001
def test_sso_outbound_launch_verify_once(client: TestClient, env, monkeypatch):
    from app.core.config import get_settings

    s = get_settings()
    monkeypatch.setattr(s, "sso_outbound_teknurz_base_url", "https://teknurz.example.com/sso")
    monkeypatch.setattr(s, "sso_outbound_teknurz_secret", "test-secret-teknurz-123")

    db = SessionLocal()
    try:
        w3u = _mk_w3_user(db, "sso")
    finally:
        db.close()
    h = _w3_token(client, w3u)
    r = client.post(f"{API}/integrations/sso/launch", headers=h, json={"system": "teknurz"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["redirect_url"].startswith("https://teknurz.example.com/sso?sso_token=")
    assert body["system"] == "teknurz"

    token = body["redirect_url"].split("sso_token=", 1)[1]
    # سامانهٔ مقصد توکن را وارسی می‌کند
    r2 = client.post(f"{API}/integrations/sso/verify", json={"token": token})
    assert r2.status_code == 200, r2.text
    claims = r2.json()
    assert claims["system"] == "teknurz"
    # مصرف دوم → ۴۰۱ (یک‌بارمصرف)
    r3 = client.post(f"{API}/integrations/sso/verify", json={"token": token})
    assert r3.status_code == 401, r3.text
    # توکن جعلی → ۴۰۱
    r4 = client.post(f"{API}/integrations/sso/verify", json={"token": "x" * 40})
    assert r4.status_code == 401, r4.text

    # سامانهٔ پیکربندی‌نشده → ۴۰۹
    r5 = client.post(f"{API}/integrations/sso/launch", headers=h, json={"system": "accounting"})
    assert r5.status_code == 409, r5.text
    # نام ناشناخته → ۴۲۲
    r6 = client.post(f"{API}/integrations/sso/launch", headers=h, json={"system": "unknown-sys"})
    assert r6.status_code == 422, r6.text

    # وضعیت مدیر: بدون هیچ secret
    r7 = client.get(f"{API}/integrations/sso/status", headers=_admin(client))
    assert r7.status_code == 200, r7.text
    sysrow = r7.json()["systems"]["teknurz"]
    assert sysrow["configured"] is True and sysrow["issued"] >= 1 and sysrow["consumed"] >= 1
    assert "secret" not in r7.text.lower().replace("secrets", "")

    # config کلی هم بلوک sso دارد (بدون secret)
    r8 = client.get(f"{API}/integrations/config", headers=_admin(client))
    assert r8.status_code == 200 and "sso_outbound" in r8.json()["integrations"]
