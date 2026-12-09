"""فاز ۹ - بند ۱۷ سند: پایگاه داده ایزوله rosepsy_test + داده آزمایشی"""
import os
import time
from datetime import date, datetime, timedelta, timezone

_original_url = os.environ.get(
    "DATABASE_URL",
    "postgresql+psycopg://rosepsy:change_me@db:5432/rosepsy",
)
TEST_DB = "rosepsy_test"
TEST_URL = _original_url.rsplit("/", 1)[0] + "/" + TEST_DB

from sqlalchemy import create_engine, text  # noqa: E402

_admin = create_engine(_original_url, isolation_level="AUTOCOMMIT", pool_pre_ping=True)
for _i in range(60):
    try:
        with _admin.connect() as _c:
            _c.execute(text("SELECT 1"))
        break
    except Exception:
        time.sleep(1)

with _admin.connect() as _c:
    _c.execute(text(f"DROP DATABASE IF EXISTS {TEST_DB} WITH (FORCE)"))
    _c.execute(text(f"CREATE DATABASE {TEST_DB}"))

os.environ["DATABASE_URL"] = TEST_URL
# فاز ۳۹: محیط آزمون = test تا کوکی refresh پرچم secure نگیرد و TestClient
# (http) بتواند آن را در جریان refresh ارسال کند (رفتار production دست‌نخورده).
# فاز ۱۲۰: override قطعی (نه setdefault) — روی سرور تولید env/.env مقدار
# production دارد و نباید به نشست آزمون نشت کند.
os.environ["ENVIRONMENT"] = "test"
# فاز ۱۲۰ — بستن شکاف تست سرور: سقف‌نرخ سراسری (ADR-05) روی سرور واقعی به
# Redis وصل است و هزاران لاگینِ آزمون را با ۴۲۹ بلاک می‌کرد؛ محیط آزمون
# همیشه بدون سقف‌نرخ سراسری است (متغیر env بر فایل .env غلبه می‌کند).
os.environ["RATE_LIMIT_ENABLED"] = "false"
# فاز ۱۲۱ — شمارندهٔ Redis ویژگی‌های عمومی (public.py: ۵ درخواست/۱۲ نگهداشت در
# ساعت بر پایهٔ IP) روی سرور واقعی بین اجراهای pytest باقی می‌ماند (TTL یک
# ساعته) و اجرای دوبارهٔ suite را با ۴۲۹ می‌شکند؛ در آزمون Redis این شمارنده
# خاموش می‌شود تا مسیر درون‌حافظه‌ای با فیکسچر سراسریِ زیر کنترل شود.
os.environ["RATE_LIMIT_REDIS_URL"] = ""
# فاز ۱۲۱ — تست فاز ۳۷ مقدار پیش‌فرض ADR-04 (s3) را می‌سنجد؛ روی سرور .env
# مقدار local دارد و نباید به نشست آزمون نشت کند.
os.environ["STORAGE_BACKEND"] = "s3"
# فاز ۱۲۰ — همهٔ تست‌ها با یک IP مشترک (testclient) کار می‌کنند و نگهداشت‌های
# آزادنشدهٔ تست‌های پیشین در DB می‌ماند؛ سقف نگهداشت هر IP در آزمون بالا می‌رود.
os.environ["BOOKING_HOLD_MAX_PER_IP"] = "100"

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402

_cfg = Config(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "alembic.ini"))
_cfg.set_main_option("sqlalchemy.url", TEST_URL)
command.upgrade(_cfg, "head")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models.appointment import Appointment  # noqa: E402
from app.models.case import Case, CaseAssignment  # noqa: E402
from app.models.people import Applicant, Counselor  # noqa: E402
from app.models.user import Role, User, UserStatus  # noqa: E402

PASSWORD = "TestPass!1234"


def _mk_user(db, username, roles, status=UserStatus.ACTIVE, password=PASSWORD):
    u = User(username=username, display_name=username, status=status, must_change_password=False)
    if password:
        u.password_hash = hash_password(password)
    for r in roles:
        u.roles.append(db.get(Role, r))
    db.add(u)
    db.flush()
    return u


@pytest.fixture(scope="session")
def env():
    db = SessionLocal()
    data = {}
    data["admin"] = _mk_user(db, "t_admin", ["SYSTEM_ADMIN"])
    data["manager"] = _mk_user(db, "t_manager", ["ORG_MANAGER"])
    data["reception"] = _mk_user(db, "t_reception", ["RECEPTION"])
    ua = _mk_user(db, "t_counsa", ["COUNSELOR"])
    ub = _mk_user(db, "t_counsb", ["COUNSELOR"])
    data["supervisor"] = _mk_user(db, "t_super", ["TECHNICAL_SUPERVISOR"])
    app_user = _mk_user(db, "t_appa", ["APPLICANT"])
    dis = _mk_user(db, "t_disabled", ["RECEPTION"])
    dis.status = UserStatus.DISABLED
    data["pending_user"] = _mk_user(db, "t_pending", ["RECEPTION"], status=UserStatus.PENDING, password=None)

    # فاز ۲۸ - B05: مشاوران آزمون صلاحیت معتبر دارند (مجوز تأییدشده بدون انقضا)
    cA = Counselor(counselor_code="TC-A", first_name="آزمون", last_name="مشاورالف",
                   status="active", user_id=ua.id, license_verified=True)
    cB = Counselor(counselor_code="TC-B", first_name="آزمون", last_name="مشاوریب",
                   status="active", user_id=ub.id, license_verified=True)
    db.add_all([cA, cB])
    db.flush()

    aA = Applicant(external_id="T-EXT-A", employee_code="9001", national_id="0012345678",
                   first_name="متقاضی", last_name="آزمونالف", status="active",
                   record_source="manual", user_id=app_user.id)
    db.add(aA)
    db.flush()

    case = Case(case_number="RS-TEST-000001", applicant_id=aA.id, acceptance_date=date.today(),
                primary_counselor_id=cA.id, status="active", version=1)
    db.add(case)
    db.flush()
    db.add(CaseAssignment(case_id=case.id, counselor_id=cA.id, reason="تخصیص آزمون"))
    db.add(Appointment(case_id=case.id, counselor_id=cA.id,
                       scheduled_at=datetime.now(timezone.utc) + timedelta(days=1),
                       status="scheduled"))
    data["counselor_a"] = cA
    data["counselor_b"] = cB
    data["applicant_a"] = aA
    data["case"] = case
    data["db"] = db
    db.commit()
    yield data
    db.close()


@pytest.fixture(autouse=True)
def _reset_public_in_memory_rate_limits():
    """فاز ۱۲۱ — پاک‌سازی/خنثی‌سازی محدودسازهای درون‌حافظهٔ endpoints عمومی.

    همهٔ تست‌ها از یک IP مشترک (testclient) می‌آیند و سقف‌های ۵ درخواست/۱۲
    نگهداشت در ساعت بین فایل‌های آزمون انباشته می‌شد (روی سرور: فایل‌هایی که
    fixture پاک‌سازی نداشتند با ۴۲۹ می‌شکستند). پیش از هر آزمون، شمارنده‌ها
    پاک و سقف‌ها تا پایان همان آزمون عملاً برداشته می‌شوند.
    """
    from app.api.v1 import public as public_mod

    public_mod._req_ip.clear()
    public_mod._hold_ip.clear()
    saved = (public_mod._RATE, public_mod._HOLD_RATE)
    public_mod._RATE = 10**9
    public_mod._HOLD_RATE = 10**9
    yield
    public_mod._RATE, public_mod._HOLD_RATE = saved
    public_mod._req_ip.clear()
    public_mod._hold_ip.clear()


@pytest.fixture(scope="session")
def client():
    from app.main import app

    with TestClient(app) as c:
        yield c


def login(client, username, password=PASSWORD):
    r = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


# فاز ۹۳ — ثبت‌نام تکراری با یک کد ملی دیگر ۴۲۲ می‌گیرد؛ هر ثبت آزمونی باید
# کد ملی «یکتا و معتبر» داشته باشد (رقم کنترل الگوریتم کد ملی حساب می‌شود).
import itertools  # noqa: E402

_nc_seq = itertools.count(300000001)


def next_national_code() -> str:
    base = str(next(_nc_seq))
    weighted = sum(int(d) * (10 - i) for i, d in enumerate(base))
    remainder = weighted % 11
    check = remainder if remainder < 2 else 11 - remainder
    return base + str(check)
