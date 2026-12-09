"""فاز ۱۲۰ — ساخت خودکار حساب متقاضی پس از پرداخت موفق رزرو آنلاین.

- بازگشت از درگاه (GET callback) با پرداخت موفق → حساب کاربری با نقش
  APPLICANT و نام کاربری = موبایل متقاضی ساخته می‌شود؛ رمز اولیه فقط یک بار
  در پارامتر p همان ریدایرکت به خود متقاضی می‌رسد.
- ورود با همان رمز → ۲۰۰؛ تکمیل پروفایل با PATCH /users/me (نام نمایشی +
  معرفی + ایمیل) → ۲۰۰ و پایدار.
- callback تکراری (idempotent) → حساب تکراری/رمز دوباره صادر نمی‌شود.
- پرداخت دوباره با همان موبایل → همان حساب (بدون رمز جدید).
- اشغال نام کاربری توسط کارمند → حساب متقاضی با پسوند .app ساخته می‌شود.
"""
import pytest

from conftest import login

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.user import Role, User, UserStatus


@pytest.fixture()
def _no_rate_limit():
    """پاک‌سازی محدودساز نرخ درون‌حافظه‌ای endpoints عمومی."""
    from app.api.v1 import public as public_mod

    public_mod._req_ip.clear()
    public_mod._hold_ip.clear()
    yield
    public_mod._req_ip.clear()
    public_mod._hold_ip.clear()


def _mk_service(client) -> dict:
    import uuid as _uuid

    m = {"Authorization": f"Bearer {login(client, 't_manager')}"}
    r = client.post("/api/v1/specialties", headers=m, json={"name": f"فاز۱۲۰-{_uuid.uuid4().hex[:8]}"})
    sp = r.json()
    r = client.post("/api/v1/services", headers=m, json={
        "specialty_id": sp["id"], "title": "خدمت فاز۱۲۰", "duration_minutes": 45,
    })
    assert r.status_code == 201, r.text
    svc = r.json()
    from datetime import date, timedelta

    on = date.today() - timedelta(days=1)
    r = client.post("/api/v1/tariffs", headers=m, json={
        "service_id": svc["id"], "amount": 900000,
        "valid_from": str(on), "valid_to": str(on + timedelta(days=101)),
    })
    assert r.status_code == 201, r.text
    return svc


def _free_slot(client, env) -> str:
    r = client.get(f"/api/v1/public/booking/slots?counselor_id={str(env['counselor_b'].id)}")
    assert r.status_code == 200, r.text
    days = r.json()["days"]
    assert days, "هیچ اسلات آزادی یافت نشد"
    return days[0]["slots"][0]["start_at"]


def _book_paid(client, env, svc, mobile):
    start = _free_slot(client, env)
    r = client.post("/api/v1/public/booking-holds", json={
        "counselor_id": str(env["counselor_b"].id), "start_at": start,
    })
    assert r.status_code == 201, r.text
    hold = r.json()
    r = client.post("/api/v1/public/consultation-requests", json={
        "full_name": "متقاضی آزمون فاز۱۲۰",
        "mobile": mobile,
        "topic": "مشاوره فردی",
        "counselor_id": str(env["counselor_b"].id),
        "start_at": start,
        "hold_token": hold["hold_token"],
        "service_id": svc["id"],
        "pay_online": True,
    })
    assert r.status_code == 201, r.text
    return r.json()


def _callback(client, authority, status="OK"):
    return client.get(
        f"/api/v1/payments/callback/sandbox?authority={authority}&status={status}",
        follow_redirects=False,
    )


def _param(loc: str, key: str) -> str | None:
    """استخراج یک پارامتر از location ریدایرکت (بدون decode کامل)."""
    for part in loc.split("?")[-1].split("&"):
        k, _, v = part.partition("=")
        if k == key:
            return v
    return None


def _user_by_username(username: str) -> User | None:
    from sqlalchemy import select

    db = SessionLocal()
    try:
        return db.scalar(select(User).where(User.username == username))
    finally:
        db.close()


def test_paid_booking_creates_applicant_account_and_login_works(client, env, _no_rate_limit):
    svc = _mk_service(client)
    resp = _book_paid(client, env, svc, "09121234120")
    authority = resp["payment"]["authority"]

    r = _callback(client, authority)
    assert r.status_code == 303, r.text
    loc = r.headers["location"]
    assert "state=success" in loc
    assert _param(loc, "u") == "09121234120"
    initial_pw = _param(loc, "p")
    assert initial_pw, "رمز اولیه باید در بازگشت اول فقط یک بار صادر شود"

    # حساب با نقش متقاضی، فعال و مجبور به تغییر رمز ساخته شده است
    db = SessionLocal()
    try:
        from sqlalchemy import select

        u = db.scalar(select(User).where(User.username == "09121234120"))
        assert u is not None
        assert any(role.code == "APPLICANT" for role in u.roles)
        assert u.status == UserStatus.ACTIVE
        assert u.must_change_password is True
        assert u.mobile == "09121234120"
        applicant_id = u.id
    finally:
        db.close()

    # ورود متقاضی با رمز اولیه + تکمیل پروفایل
    t = login(client, "09121234120", initial_pw)
    h = {"Authorization": f"Bearer {t}"}
    r = client.patch("/api/v1/users/me", headers=h, json={
        "display_name": "متقاضی فاز۱۲۰", "bio": "معرفی کوتاه من",
        "email": "applicant120@example.com",
    })
    assert r.status_code == 200, r.text
    assert r.json()["email"] == "applicant120@example.com"
    r = client.get("/api/v1/users/me", headers=h)
    assert r.status_code == 200 and r.json()["bio"] == "معرفی کوتاه من"

    # اتصال رکورد متقاضی (people.Applicant) به حساب
    from app.models.people import Applicant

    db = SessionLocal()
    try:
        from sqlalchemy import select

        a = db.scalar(select(Applicant).where(Applicant.mobile == "09121234120"))
        assert a is not None and a.user_id == applicant_id
    finally:
        db.close()


def test_repeated_callback_is_idempotent_and_never_reissues_password(client, env, _no_rate_limit):
    svc = _mk_service(client)
    resp = _book_paid(client, env, svc, "09121234121")
    authority = resp["payment"]["authority"]

    r1 = _callback(client, authority)
    assert r1.status_code == 303 and _param(r1.headers["location"], "p")

    # callback تکراری: باز هم success، ولی رمز دوباره صادر نمی‌شود
    r2 = _callback(client, authority)
    assert r2.status_code == 303 and "state=success" in r2.headers["location"]
    assert _param(r2.headers["location"], "p") is None

    from sqlalchemy import func, select

    db = SessionLocal()
    try:
        n = db.scalar(select(func.count()).select_from(User).where(User.username == "09121234121"))
        assert n == 1
    finally:
        db.close()


def test_repeat_payment_with_same_mobile_reuses_account(client, env, _no_rate_limit):
    svc = _mk_service(client)
    resp1 = _book_paid(client, env, svc, "09121234122")
    r1 = _callback(client, resp1["payment"]["authority"])
    loc1 = r1.headers["location"]
    assert _param(loc1, "u") == "09121234122" and _param(loc1, "p")

    # پرداخت دوباره توسط همان متقاضی (رزرو بعدی)
    resp2 = _book_paid(client, env, svc, "09121234122")
    r2 = _callback(client, resp2["payment"]["authority"])
    loc2 = r2.headers["location"]
    assert _param(loc2, "u") == "09121234122"
    assert _param(loc2, "p") is None  # حساب فعال موجود → رمز جدید صادر نمی‌شود

    from sqlalchemy import func, select

    db = SessionLocal()
    try:
        n = db.scalar(select(func.count()).select_from(User).where(User.username == "09121234122"))
        assert n == 1
    finally:
        db.close()


def test_username_taken_by_staff_applicant_gets_variant(client, env, _no_rate_limit):
    # یک کارمند با نام کاربری = موبایل متقاضی وجود دارد
    db = SessionLocal()
    try:
        staff = User(username="09121234123", display_name="کارمند آزمون", status=UserStatus.ACTIVE)
        staff.password_hash = hash_password("StaffPass!1234")
        staff.roles.append(db.get(Role, "RECEPTION"))
        db.add(staff)
        db.commit()
    finally:
        db.close()

    svc = _mk_service(client)
    resp = _book_paid(client, env, svc, "09121234123")
    r = _callback(client, resp["payment"]["authority"])
    loc = r.headers["location"]
    u = _param(loc, "u")  # نام کاربری پسونددار
    assert u and u != "09121234123" and u.startswith("09121234123")
    assert _param(loc, "p"), "حساب تازه → رمز اولیه صادر می‌شود"

    # ورود با حساب پسونددار و داشتن نقش متقاضی
    t = login(client, u, _param(loc, "p"))
    h = {"Authorization": f"Bearer {t}"}
    me = client.get("/api/v1/users/me", headers=h).json()
    assert "APPLICANT" in me["roles"]
