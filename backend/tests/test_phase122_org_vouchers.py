"""فاز ۱۲۲ — ادغام پکیج «فاز ۱۱۱/۱۱۲: معرفی‌نامه‌های سازمانی» در خط اصلی مخزن.

پوشش رگرسیون ماژول org_referrals پس از ادغام (با سازگارسازی‌های اعمال‌شده):
- شمارهٔ معرفی‌نامهٔ تکراری → ۴۰۹؛ پیامک خوش‌آمد در sms_outbox؛ وضعیت contacted
- verify-and-book → متقاضی با record_source='org_voucher' (CHECK گسترش‌یافتهٔ 0067)
  + پرونده + نوبت؛ اجرای دوباره (idempotent رفتاری) → ۲۰۰
- consume-row → شمارش سهمیه؛ تکمیل سقف جلسه/آزمون → وضعیت completed؛ تجاوز → ۴۰۹
- تخصیص آزمون به پرونده + فهرست آن؛ GET کارت معرفی‌نامهٔ پرونده
"""
import uuid as _uuid
from datetime import date, timedelta

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.integration import SmsOutbox
from app.models.org_contract import Organization
from app.models.people import Applicant

from conftest import bearer, login

API = "/api/v1"


def _mk_org() -> str:
    db = SessionLocal()
    try:
        org = db.scalar(select(Organization).where(Organization.slug == "test-org-122"))
        if org is None:
            org = Organization(name="سازمان آزمون فاز ۱۲۲", slug="test-org-122", is_active=True)
            db.add(org)
        db.commit()
        db.refresh(org)
        return str(org.id)
    finally:
        db.close()


def _mobile() -> str:
    return "0912" + "".join(str(_uuid.uuid4().int % 10) for _ in range(7))


def _nid() -> str:
    # کد ملی یکتا (applicant national_id فهرست‌نشدهٔ یکتاست و از seed آزمون جدا باشد)
    return str(_uuid.uuid4().int % 10**10).zfill(10)


def _mk_voucher(client, tok, org_id: str, **over):
    payload = {
        "organization_id": org_id,
        "voucher_number": "V122-" + _uuid.uuid4().hex[:8].upper(),
        "issue_date": date.today().isoformat(),
        "expiry_date": (date.today() + timedelta(days=90)).isoformat(),
        "employee_national_id": _nid(),
        "employee_full_name": "کارمند آزمون ۱۲۲",
        "patient_full_name": "بیمار آزمون ۱۲۲",
        "patient_relation": "self",
        "patient_mobile": _mobile(),
        "max_sessions": 2,
        "max_tests": 1,
        "send_welcome_sms": True,
    }
    payload.update(over)
    r = client.post(f"{API}/org-vouchers", headers=tok, json=payload)
    return r


def _book(client, tok, voucher_id: str, counselor_id: str) -> dict:
    r = client.post(f"{API}/org-vouchers/{voucher_id}/verify-and-book", headers=tok, json={
        "counselor_id": counselor_id,
        "scheduled_at": "2026-12-25T09:00:00+00:00",
        "duration_minutes": 45,
    })
    assert r.status_code == 200, r.text
    return r.json()


def test_create_voucher_sms_welcome_and_duplicate_409(client, env):
    tok = bearer(login(client, "t_admin"))
    org_id = _mk_org()
    r = _mk_voucher(client, tok, org_id)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["status"] == "contacted" and body["sms_sent_at"]
    assert body["remaining_sessions"] == 2 and body["remaining_tests"] == 1
    assert body["patient_relation_label"] == "خود همکار"

    # پیامک خوش‌آمد در صندوق خروجی (با فیلد سازگارشدهٔ recipient_mobile)
    db = SessionLocal()
    try:
        sms = db.scalar(
            select(SmsOutbox)
            .where(SmsOutbox.purpose == "org_voucher_welcome")
            .order_by(SmsOutbox.created_at.desc())
            .limit(1)
        )
        assert sms is not None and "معرفی‌نامه" in sms.body
    finally:
        db.close()

    # شمارهٔ معرفی‌نامهٔ تکراری → ۴۰۹
    r2 = _mk_voucher(client, tok, org_id, voucher_number=body["voucher_number"])
    assert r2.status_code == 409, r2.text


def test_verify_and_book_creates_applicant_case_appointment(client, env):
    tok = bearer(login(client, "t_admin"))
    org_id = _mk_org()
    v = _mk_voucher(client, tok, org_id, send_welcome_sms=False).json()
    assert v["status"] == "registered"

    body = _book(client, tok, v["id"], str(env["counselor_a"].id))
    assert body["status"] == "active"
    assert body["case_id"] and body["case_number"]
    assert body["reception_verified_at"]

    # متقاضی با منشأٔ org_voucher ساخته شده (CHECK گسترش‌یافتهٔ مایگریشن 0067) —
    # وارسی مستقیم: کارت معرفی‌نامهٔ پرونده از طریق API
    r = client.get(f"{API}/cases/{body['case_id']}/org-voucher", headers=tok)
    assert r.status_code == 200, r.text
    assert r.json()["voucher"]["voucher_number"] == v["voucher_number"]
    assert r.json()["voucher"]["case_number"] == body["case_number"]

    db = SessionLocal()
    try:
        ap = db.scalar(
            select(Applicant).where(Applicant.id == _uuid.UUID(body["applicant_id"]))
        )
        assert ap is not None and ap.record_source == "org_voucher"
    finally:
        db.close()

    # اجرای دوباره (مثلاً پس از گم‌شدن پاسخ) → همان پرونده، بدون تکرار
    body2 = _book(client, tok, v["id"], str(env["counselor_a"].id))
    assert body2["case_id"] == body["case_id"]


def test_consume_rows_quota_and_completion(client, env):
    tok = bearer(login(client, "t_admin"))
    org_id = _mk_org()
    v = _mk_voucher(client, tok, org_id, send_welcome_sms=False,
                    max_sessions=2, max_tests=0).json()
    booked = _book(client, tok, v["id"], str(env["counselor_a"].id))

    r1 = client.post(f"{API}/org-vouchers/{v['id']}/consume-row", headers=tok,
                     json={"service_kind": "counseling", "gross_amount": 100000,
                           "org_share_amount": 80000, "applicant_share_amount": 20000})
    assert r1.status_code == 200, r1.text
    assert r1.json()["used_sessions"] == 1 and r1.json()["remaining_sessions"] == 1

    r2 = client.post(f"{API}/org-vouchers/{v['id']}/consume-row", headers=tok,
                     json={"service_kind": "counseling"})
    assert r2.status_code == 200, r2.text
    # سقف جلسه (۲) و سقف آزمون (۰) هر دو تکمیل → وضعیت completed
    assert r2.json()["used_sessions"] == 2
    assert r2.json()["status"] == "completed"

    r3 = client.post(f"{API}/org-vouchers/{v['id']}/consume-row", headers=tok,
                     json={"service_kind": "counseling"})
    # سقف تکمیل شده → وضعیت دیگر completed است و مصرف ردیف جدید ۴۰۹ می‌دهد
    assert r3.status_code == 409, r3.text


def _mk_published_test(client) -> str:
    suffix = _uuid.uuid4().hex[:8]
    manager = bearer(login(client, "t_manager"))
    supervisor = bearer(login(client, "t_super"))
    r = client.post(f"{API}/psych-tests", headers=manager, json={
        "slug": f"p122-{suffix}", "title": f"ابزار ف۱۲۲ {suffix}", "description": "تست فاز ۱۲۲",
    })
    assert r.status_code == 201, r.text
    tid = r.json()["id"]
    r = client.post(f"{API}/psych-tests/{tid}/questions", headers=manager, json={
        "prompt": "سؤال ۱",
        "options": [{"label": "هیچ", "score": 0}, {"label": "زیاد", "score": 3}],
        "sort_order": 0,
    })
    assert r.status_code == 201, r.text
    r = client.post(f"{API}/psych-tests/{tid}/interpretations", headers=manager, json={
        "score_min": 0, "score_max": 3, "label": "سطح پایه", "guidance": "توصیه آزمایشی",
    })
    assert r.status_code == 201, r.text
    client.post(f"{API}/psych-tests/{tid}/submit-review", headers=manager)
    r = client.post(f"{API}/psych-tests/{tid}/review", headers=supervisor,
                    json={"approve": True, "note": "تأیید علمی"})
    assert r.status_code == 200, r.text
    return tid


def test_case_test_assignment_flow(client, env):
    tok = bearer(login(client, "t_admin"))
    org_id = _mk_org()
    v = _mk_voucher(client, tok, org_id, send_welcome_sms=False).json()
    booked = _book(client, tok, v["id"], str(env["counselor_a"].id))
    case_id = booked["case_id"]

    tid = _mk_published_test(client)
    r = client.post(f"{API}/cases/{case_id}/test-assignments", headers=tok, json={
        "test_id": tid, "voucher_id": v["id"], "execution_mode": "online_link",
        "counselor_note": "لینک آزمون پیامک شود",
    })
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "assigned"

    r = client.get(f"{API}/cases/{case_id}/test-assignments", headers=tok)
    assert r.status_code == 200, r.text
    items = r.json()["items"]
    assert len(items) == 1
    assert items[0]["test_title"].startswith("ابزار ف۱۲۲")
    assert items[0]["execution_mode"] == "online_link"
    assert items[0]["attempt_score"] is None  # هنوز اجرا نشده

    # آزمون نامعتبر/منتشرنشده → ۴۲۲
    r2 = client.post(f"{API}/cases/{case_id}/test-assignments", headers=tok, json={
        "test_id": str(_uuid.uuid4()),
    })
    assert r2.status_code == 422, r2.text
