"""فاز ۱۱۲ — پذیرش سازمانی بر پایهٔ سند فرایند پذیرش/رزرو/خدمات مشاوره.

پوشش معیارهای پذیرش سند (بند ۱۶):
- سناریو ۱: ثبت درخواست/معرفی‌نامهٔ سازمانی با نوع پذیرش «سازمانی» و سازمان؛
- سناریو ۴/۵: ثبت نتیجهٔ کنترل کارت ملی/پیامک با کاربر و زمان؛
- سناریو ۶: مغایرت کد ملی → پذیرش مسدود و وضعیت mismatch؛
- سناریو ۷: فرد دارای پرونده/متقاضی قبلی → بازیابی همان رکورد (بدون تکرار)؛
- سناریو ۸: فرد جدید → متقاضی جدید با ارتباط سازمانی؛
- سناریو ۹: پذیرش تأییدشده → اتصال به درخواست مشاوره؛
- سناریو ۱۳/۱۴: گزارش سازمانی بدون محتوای بالینی؛
- بند ۱۴: تکرار شمارهٔ معرفی‌نامه → هشدار (۴۰۹)؛ ایزولاسیون سازمانی.
"""
from datetime import date, timedelta

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.consultation import ConsultationRequest
from app.models.org_contract import Organization
from app.models.org_intake import OrganizationIntakePolicy, OrganizationReferral
from app.models.people import Applicant

from conftest import PASSWORD, bearer, login

API = "/api/v1"
ORG_NAME = "سازمان آزمون فاز ۱۱۲"


def _mk_org() -> str:
    db = SessionLocal()
    try:
        org = db.scalar(select(Organization).where(Organization.slug == "test-org-112"))
        if org is None:
            org = Organization(name=ORG_NAME, slug="test-org-112", is_active=True)
            db.add(org)
        db.commit()
        db.refresh(org)
        return str(org.id)
    finally:
        db.close()


def test_bank_maskan_seed_from_migration():
    """بند ۱۰ـ۱ سند — قالب اولیهٔ بانک مسکن در مایگریشن ساخته شده باشد."""
    db = SessionLocal()
    try:
        org = db.scalar(select(Organization).where(Organization.slug == "bank-maskan"))
        assert org is not None, "سازمان بانک مسکن seed نشده است"
        policy = db.scalar(
            select(OrganizationIntakePolicy).where(OrganizationIntakePolicy.organization_id == org.id)
        )
        assert policy is not None
        assert policy.referral_method == "paper"
        assert policy.booking_required is True
        assert policy.require_id_card is True
        assert policy.require_sms_match is True
    finally:
        db.close()


def test_policy_get_put_and_role_gate(client, env):
    org_id = _mk_org()
    admin = login(client, "t_admin")
    # دیدن قواعد پیش‌فرض
    r = client.get(f"{API}/organizations/{org_id}/intake-policy", headers=bearer(admin))
    assert r.status_code == 200, r.text
    assert r.json()["referral_method"] == "paper"
    # به‌روزرسانی قواعد (بند ۱۰)
    r = client.put(
        f"{API}/organizations/{org_id}/intake-policy",
        headers=bearer(admin),
        json={
            "referral_method": "paper",
            "booking_required": True,
            "require_id_card": True,
            "require_sms_match": True,
            "referral_validity_days": 30,
            "session_cap": 8,
            "note": "قالب بانک مسکن برای سازمان آزمون",
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["session_cap"] == 8
    # نقش فاقد دسترسی → ۴۰۳
    counsa = login(client, "t_counsa")
    r = client.get(f"{API}/organizations/{org_id}/intake-policy", headers=bearer(counsa))
    assert r.status_code == 403


def test_referral_create_reuses_applicant_by_national_id(client, env):
    """سناریو ۷ — متقاضی با کد ملی موجود بازیابی می‌شود، نه ساختن تکراری."""
    org_id = _mk_org()
    admin = login(client, "t_admin")
    r = client.post(
        f"{API}/organizations/{org_id}/referrals",
        headers=bearer(admin),
        json={
            "referral_no": "BM-1404-001",
            "referral_date": date.today().isoformat(),
            "valid_until": (date.today() + timedelta(days=30)).isoformat(),
            "national_id": "0012345678",  # متقاضی موجود conftest
            "first_name": "متقاضی",
            "last_name": "آزمونالف",
            "mobile": "09121110000",
        },
    )
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["status"] == "pending"
    assert body["applicant_national_id"] == "0012345678"
    # متقاضی تکراری ساخته نشده باشد
    db = SessionLocal()
    try:
        rows = db.scalars(select(Applicant).where(Applicant.national_id == "0012345678")).all()
        assert len(rows) == 1
        # اتصال سازمان به متقاضیِ خالی
        assert rows[0].organization_id is not None
    finally:
        db.close()


def test_referral_create_new_applicant_and_duplicate_no(client, env):
    """سناریو ۸ + بند ۱۴ — متقاضی جدید با ارتباط سازمانی؛ شمارهٔ تکراری ۴۰۹."""
    org_id = _mk_org()
    admin = login(client, "t_admin")
    r = client.post(
        f"{API}/organizations/{org_id}/referrals",
        headers=bearer(admin),
        json={
            "referral_no": "BM-1404-002",
            "national_id": "1122334455",
            "first_name": "کارمند",
            "last_name": "جدید",
            "mobile": "09122220000",
        },
    )
    assert r.status_code == 201, r.text
    # ثبت دوبارهٔ همان شمارهٔ معرفی‌نامه → هشدار/مسدود (بند ۱۴)
    r2 = client.post(
        f"{API}/organizations/{org_id}/referrals",
        headers=bearer(admin),
        json={
            "referral_no": "BM-1404-002",
            "national_id": "1122334455",
            "first_name": "کارمند",
            "last_name": "جدید",
        },
    )
    assert r2.status_code == 409


def test_verify_mismatch_blocks_accept(client, env):
    """سناریو ۶ — مغایرت کد ملی: پذیرش مسدود و وضعیت mismatch."""
    org_id = _mk_org()
    admin = login(client, "t_admin")
    r = client.post(
        f"{API}/organizations/{org_id}/referrals",
        headers=bearer(admin),
        json={
            "referral_no": "BM-1404-003",
            "national_id": "5566778899",
            "first_name": "کارمند",
            "last_name": "مغایرتی",
        },
    )
    ref_id = r.json()["id"]
    r = client.post(
        f"{API}/organization-referrals/{ref_id}/verify",
        headers=bearer(admin),
        json={"method": "id_card", "result": "mismatch", "note": "کد ملی کارت ملی با معرفی‌نامه مغایرت دارد"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "mismatch"
    # پذیرش روی وضعیت مغایرت مسدود است
    r = client.post(f"{API}/organization-referrals/{ref_id}/accept", headers=bearer(admin))
    assert r.status_code == 409
    # تاریخچهٔ کنترل با کاربر ثبت شده باشد
    r = client.get(f"{API}/organization-referrals/{ref_id}", headers=bearer(admin))
    assert r.json()["verifications"][0]["method"] == "id_card"


def test_full_cycle_verify_accept_creates_org_request(client, env):
    """سناریوهای ۱/۴/۵/۹ + قواعد الزامی — چرخهٔ کامل تا اتصال به درخواست."""
    org_id = _mk_org()
    admin = login(client, "t_admin")
    r = client.post(
        f"{API}/organizations/{org_id}/referrals",
        headers=bearer(admin),
        json={
            "referral_no": "BM-1404-004",
            "national_id": "9988776655",
            "first_name": "کارمند",
            "last_name": "کامل",
            "mobile": "09123330000",
            "referral_date": date.today().isoformat(),
        },
    )
    ref_id = r.json()["id"]
    reception = login(client, "t_reception")
    # قواعد سازمان: کنترل کارت ملی + تطبیق پیامک الزامی است (test_policy… تنظیم شد)
    # پذیرش بدون کنترل → ۴۰۹
    r = client.post(f"{API}/organization-referrals/{ref_id}/accept", headers=bearer(reception))
    assert r.status_code == 409
    # کنترل کارت ملی موفق
    r = client.post(
        f"{API}/organization-referrals/{ref_id}/verify",
        headers=bearer(reception),
        json={"method": "id_card", "result": "match", "note": "نام و کد ملی یکسان"},
    )
    assert r.status_code == 200 and r.json()["status"] == "verified"
    # پذیرش بدون تطبیق پیامک → ۴۰۹ (الزام قواعد سازمان)
    r = client.post(f"{API}/organization-referrals/{ref_id}/accept", headers=bearer(reception))
    assert r.status_code == 409
    # تطبیق پیامک
    r = client.post(
        f"{API}/organization-referrals/{ref_id}/verify",
        headers=bearer(reception),
        json={"method": "sms", "result": "match", "note": "پیامک معرفی بانک مسکن تطبیق شد"},
    )
    assert r.status_code == 200
    # پذیرش نهایی
    r = client.post(f"{API}/organization-referrals/{ref_id}/accept", headers=bearer(reception))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "accepted"
    assert body["consultation_request_id"]
    # درخواست مشاوره با نوع پذیرش سازمانی + سازمان متصل ساخته شده
    db = SessionLocal()
    try:
        cr = db.get(ConsultationRequest, body["consultation_request_id"])
        assert cr is not None
        assert cr.intake_type == "organizational"
        assert str(cr.organization_id) == org_id
    finally:
        db.close()
    # پذیرش دوباره → همان وضعیت (idempotent)
    r = client.post(f"{API}/organization-referrals/{ref_id}/accept", headers=bearer(reception))
    assert r.status_code == 200 and r.json()["status"] == "accepted"


def test_expired_referral_cannot_be_accepted(client, env):
    """بند ۱۰ — اعتبار معرفی‌نامه: منقضی‌شده پذیرش نمی‌شود."""
    org_id = _mk_org()
    admin = login(client, "t_admin")
    r = client.post(
        f"{API}/organizations/{org_id}/referrals",
        headers=bearer(admin),
        json={
            "referral_no": "BM-1404-005",
            "national_id": "4455667788",
            "first_name": "کارمند",
            "last_name": "منقضی",
            "valid_until": (date.today() - timedelta(days=1)).isoformat(),
        },
    )
    ref_id = r.json()["id"]
    client.post(
        f"{API}/organization-referrals/{ref_id}/verify",
        headers=bearer(admin),
        json={"method": "id_card", "result": "match"},
    )
    client.post(
        f"{API}/organization-referrals/{ref_id}/verify",
        headers=bearer(admin),
        json={"method": "sms", "result": "match"},
    )
    r = client.post(f"{API}/organization-referrals/{ref_id}/accept", headers=bearer(admin))
    assert r.status_code == 409
    assert "اعتبار" in r.json()["detail"]


def test_service_records_and_org_report_no_clinical_content(client, env):
    """سناریو ۱۳/۱۴ + بند ۱۵ — رکورد خدمت اداری + گزارش تجمیعی بدون محتوای بالینی."""
    org_id = _mk_org()
    admin = login(client, "t_admin")
    r = client.post(
        f"{API}/organizations/{org_id}/service-records",
        headers=bearer(admin),
        json={
            "service_date": date.today().isoformat(),
            "service_type": "مشاوره اولیه",
            "session_no": 1,
            "duration_min": 45,
            "status": "done",
            "note": "جلسهٔ اول دورهٔ خدمت سازمانی",
        },
    )
    assert r.status_code == 201, r.text
    r = client.post(
        f"{API}/organizations/{org_id}/service-records",
        headers=bearer(admin),
        json={
            "service_date": date.today().isoformat(),
            "service_type": "مشاوره اولیه",
            "session_no": 2,
            "status": "no_show",
        },
    )
    assert r.status_code == 201
    # گزارش تجمیعی
    r = client.get(f"{API}/organizations/{org_id}/service-report", headers=bearer(admin))
    assert r.status_code == 200, r.text
    rep = r.json()
    assert rep["service_records_by_status"]["done"] >= 1
    assert rep["service_records_by_status"]["no_show"] >= 1
    assert rep["completed_sessions"] >= 1
    # بدون محتوای بالینی: کلیدها فقط آماری‌اند
    forbidden = {"notes", "diagnosis", "clinical", "session_notes", "cases"}
    assert not (set(rep.keys()) & forbidden)


def test_org_isolation_for_org_scoped_user(client, env):
    """بند ۱۴ — مدیر سازمانِ سازمان دیگر به معرفی‌نامه‌های این سازمان دسترسی ندارد."""
    db = SessionLocal()
    try:
        org = db.scalar(select(Organization).where(Organization.slug == "test-org-112"))
        other = db.scalar(select(Organization).where(Organization.slug == "other-org-112"))
        if other is None:
            other = Organization(name="سازمان دیگر ۱۱۲", slug="other-org-112", is_active=True)
            db.add(other)
        db.commit()
        db.refresh(other)
        from app.models.user import Role, User

        mgr = db.scalar(select(User).where(User.username == "t_orgmgr112"))
        if mgr is None:
            from app.core.security import hash_password

            mgr = User(
                username="t_orgmgr112",
                display_name="مدیر سازمان دیگر",
                status="active",
                must_change_password=False,
                organization_id=other.id,
            )
            mgr.password_hash = hash_password(PASSWORD)
            mgr.roles.append(db.get(Role, "ORG_MANAGER"))
            db.add(mgr)
            db.commit()
        other_id = str(other.id)
    finally:
        db.close()

    admin = login(client, "t_admin")
    org_id = _mk_org()
    r = client.post(
        f"{API}/organizations/{org_id}/referrals",
        headers=bearer(admin),
        json={"referral_no": "BM-1404-006", "national_id": "1010101010", "first_name": "کارمند", "last_name": "دیگر"},
    )
    ref_id = r.json()["id"]
    mgr = login(client, "t_orgmgr112")
    # دسترسی به سازمان دیگر → ۴۰۳
    r = client.get(f"{API}/organization-referrals/{ref_id}", headers=bearer(mgr))
    assert r.status_code == 403
    # کارتابل خودش فقط سازمان خودش را می‌بیند
    r = client.get(f"{API}/organization-referrals", headers=bearer(mgr))
    assert r.status_code == 200
    assert all(item["organization_id"] == other_id for item in r.json()["items"])
