"""فاز ۱۲۴c — رگرسیون یافته‌های E2E:

1) جست‌وجوی پذیرش با کد پیگیری (کد داده‌شده به مراجع)
2) نوبت آنلاین معرفی‌نامهٔ سازمانی → session_type=online + گفتگوی چت متصل
3) کارمند بازگشتی با همان کد ملی → reuse به‌جای 500
4) اجرای آزمون توسط متقاضی → وضعیت تخصیص «completed» + attempt_id
"""
import uuid
from datetime import datetime, timedelta, timezone

import sqlalchemy as sa

from app.models.case import Case

API = "/api/v1"
PASSWORD = "TestPass!1234"


def login(client, username, password=PASSWORD):
    r = client.post(f"{API}/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, f"login {username}: {r.status_code} {r.text[:150]}"
    return r.json()["access_token"]


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_reception_can_search_by_tracking_code(client, env):
    r = client.post(f"{API}/public/consultation-requests", json={
        "full_name": "مراجع کد پیگیری", "mobile": "09123000001", "topic": "فردی",
    })
    assert r.status_code == 201, r.text
    track = r.json()["tracking_code"]
    h = bearer(login(client, "t_reception"))
    r = client.get(f"{API}/consultation-requests", params={"search": track}, headers=h)
    assert r.status_code == 200, r.text
    hit = next((x for x in r.json()["items"] if x["mobile"] == "09123000001"), None)
    assert hit is not None, "جست‌وجو با کد پیگیری باید درخواست را بیابد (فاز ۱۲۴c)"


def test_org_voucher_online_session_creates_chat(client, env):
    """نوبت آنلاین معرفی‌نامه باید session_type=online + گفتگوی متصل بگیرد."""
    from app.models.people import Applicant
    from app.models.appointment import Appointment
    from app.models.user import Role, User, UserStatus
    from app.core.security import hash_password

    db = env["db"]
    mobile = "09124000001"
    u = User(username=mobile, display_name="کارمند سازمانی", mobile=mobile,
             password_hash=hash_password("x-Nopass-1"), status=UserStatus.ACTIVE)
    u.roles.append(db.get(Role, "APPLICANT"))
    db.add(u)
    db.flush()
    ap = Applicant(first_name="کارمند", last_name="سازمانی", mobile=mobile,
                   national_id="0079000123", status="active", record_source="manual")
    ap.user_id = u.id
    db.add(ap)
    db.commit()

    h_admin = bearer(login(client, "t_admin"))
    r = client.post(f"{API}/organizations", headers=h_admin, json={
        "name": "سازمان تست ۱۲۴c", "slug": f"org-{uuid.uuid4().hex[:8]}"})
    assert r.status_code == 201, r.text
    org_id = r.json()["id"]
    r = client.post(f"{API}/org-vouchers", headers=h_admin, json={
        "organization_id": org_id, "voucher_number": f"V124C-{uuid.uuid4().hex[:6].upper()}",
        "issue_date": datetime.now().date().isoformat(),
        "employee_national_id": "0079000123", "employee_full_name": "کارمند سازمانی",
        "patient_full_name": "کارمند سازمانی", "patient_relation": "self",
        "patient_mobile": mobile, "send_welcome_sms": False})
    assert r.status_code == 201, r.text
    vid = r.json()["id"]

    start = (datetime.now(timezone.utc) + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M")
    r = client.post(f"{API}/org-vouchers/{vid}/verify-and-book", headers=h_admin, json={
        "counselor_id": str(env["counselor_a"].id), "scheduled_at": start,
        "duration_minutes": 45, "session_type": "online"})
    assert r.status_code == 200, r.text

    appt = db.scalar(
        sa.select(Appointment)
        .join(Case, Appointment.case_id == Case.id)
        .where(Case.applicant_id == ap.id)
        .order_by(Appointment.created_at.desc()).limit(1)
    )
    assert appt is not None, "نوبت معرفی‌نامه باید ساخته شود"
    assert appt.session_type == "online", "فاز ۱۲۴c — session_type باید از پیلود اعمال شود"
    assert appt.chat_conversation_id is not None, "گفتگوی چت نوبت آنلاین سازمانی باید ساخته شود"


def test_org_voucher_returning_employee_reuses_applicant(client, env):
    """کد ملی تکراری → reuse رکورد متقاضی (نه 500)؛ موبایل معرفی‌نامهٔ جدید اعمال می‌شود."""
    from app.models.people import Applicant
    from app.models.user import Role, User, UserStatus
    from app.core.security import hash_password
    import sqlalchemy as sa

    db = env["db"]
    mobile1 = "09124000002"
    u = User(username=mobile1, display_name="کارمند بازگشتی", mobile=mobile1,
             password_hash=hash_password("x-Nopass-2"), status=UserStatus.ACTIVE)
    u.roles.append(db.get(Role, "APPLICANT"))
    db.add(u)
    db.flush()
    ap = Applicant(first_name="کارمند", last_name="بازگشتی", mobile=mobile1,
                   national_id="0079000456", status="active", record_source="manual")
    ap.user_id = u.id
    db.add(ap)
    db.commit()

    h_admin = bearer(login(client, "t_admin"))
    r = client.post(f"{API}/organizations", headers=h_admin, json={
        "name": "سازمان بازگشتی", "slug": f"orgb-{uuid.uuid4().hex[:8]}"})
    org_id = r.json()["id"]
    mobile2 = "09124000003"
    r = client.post(f"{API}/org-vouchers", headers=h_admin, json={
        "organization_id": org_id, "voucher_number": f"V124R-{uuid.uuid4().hex[:6].upper()}",
        "issue_date": datetime.now().date().isoformat(),
        "employee_national_id": "0079000456", "employee_full_name": "کارمند بازگشتی",
        "patient_full_name": "کارمند بازگشتی", "patient_relation": "self",
        "patient_mobile": mobile2, "send_welcome_sms": False})
    assert r.status_code == 201, r.text
    vid = r.json()["id"]

    start = (datetime.now(timezone.utc) + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M")
    r = client.post(f"{API}/org-vouchers/{vid}/verify-and-book", headers=h_admin, json={
        "counselor_id": str(env["counselor_a"].id), "scheduled_at": start})
    assert r.status_code == 200, f"بازگشت کارمند با کد ملی تکراری نباید 500 بدهد: {r.text}"

    db.expire_all()
    ap2 = db.scalar(sa.select(Applicant).where(Applicant.national_id == "0079000456"))
    assert ap2 is not None and str(ap2.id) == str(ap.id), "همان رکورد متقاضی باید reuse شود"
    assert ap2.mobile == mobile2, "موبایل معرفی‌نامهٔ جدید باید اعمال شود"


def test_attempt_completes_case_test_assignment(client, env):
    """اجرای آزمون توسط متقاضی → تخصیص «completed» + attempt_id (فاز ۱۲۴c)."""
    from app.models.org_referral import CaseTestAssignment
    from app.models.psych_test import PsychInterpretation, PsychQuestion, PsychTest
    import sqlalchemy as sa

    db = env["db"]
    test = PsychTest(slug=f"p124c-{uuid.uuid4().hex[:6]}", title="آزمون اتمام تخصیص", status="published")
    db.add(test)
    db.flush()
    for i in range(5):
        db.add(PsychQuestion(test_id=test.id, prompt=f"سؤال {i+1}", sort_order=i,
                             options=[{"label": "الف", "score": 0}, {"label": "ب", "score": 1},
                                      {"label": "ج", "score": 2}, {"label": "د", "score": 3}]))
    db.add(PsychInterpretation(test_id=test.id, score_min=0, score_max=15,
                               label="در حد طبیعی", guidance="نیاز به مداخله ندارد"))
    cta = CaseTestAssignment(case_id=env["case"].id, test_id=test.id,
                             execution_mode="online_link", status="assigned")
    db.add(cta)
    db.commit()

    h = bearer(login(client, "t_appa"))
    r = client.post(f"{API}/public/psych-tests/{test.slug}/attempts", headers=h,
                    json={"answers": [1, 2, 3, 1, 0]})
    assert r.status_code == 201, r.text
    attempt_id = r.json()["attempt"]["id"]
    assert r.json()["attempt"]["score"] == 7, "نمرهٔ سرور باید 1+2+3+1+0 باشد"

    db.expire_all()
    db.refresh(cta)
    assert cta.status == "completed", "فاز ۱۲۴c — تخصیص باید پس از اجرا completed شود"
    assert str(cta.attempt_id) == str(attempt_id)

    # دید مشاور: وضعیت تکمیل + پاسخ‌ها
    hc = bearer(login(client, "t_counsa"))
    r = client.get(f"{API}/cases/{env['case'].id}/test-assignments", headers=hc)
    assert r.status_code == 200, r.text
    rows = r.json()["items"] if isinstance(r.json(), dict) else r.json()
    row = next((x for x in rows if x.get("test_id") == str(test.id) or x.get("test_title") == test.title), None)
    assert row is not None, "مشاور باید تخصیص را ببیند"
