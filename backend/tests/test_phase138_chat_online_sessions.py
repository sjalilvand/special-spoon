"""فاز ۱۳۸ — رگرسیون GET /chat/online-sessions (خطای میدانی نسخهٔ 5c1dd6a).

باگ: کوئری endpoint به ``Case.session_type`` ارجاع می‌داد؛ مدل Case چنین فیلدی
ندارد (نزدیک‌ترین: service_type) → ``AttributeError: type object 'Case' has no
attribute 'session_type'`` → 500 برای هر کاربر با نقش APPLICANT/COUNSELOR
(لاگ سرور: ``unhandled AttributeError on GET /api/v2/chat/online-sessions
[track=776B1E8C]``). انجیم‌شدن فقط برای این نقش‌ها رخ می‌داد چون کوئری فقط وقتی
ساخته می‌شود که counselor/applicant شناسایی شده باشد؛ بدون توکن 401 بود و
سایر نقش‌ها 200 خالی می‌گرفتند — به همین دلیل آزمون‌های قبلی آن را نگرفتند.

اصلاح: «جلسهٔ چت آنلاین» یعنی نوبت با ``Appointment.session_type == 'online'``
(دامنهٔ session_type طبق appointments.py: in_person/phone/online؛ مقدار 'chat'
هرگز ثبت نمی‌شود و Case نیز فیلد session_type ندارد).
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from conftest import _mk_user, bearer, login
from test_phase125_behavior import API

from app.db.session import SessionLocal
from app.models.appointment import Appointment
from app.models.case import Case
from app.models.people import Applicant, Counselor


@pytest.fixture(scope="module")
def osess_env(env):
    """کاربر متقاضی + مشاور + پرونده و سه نوبت (online / in_person / بدون نوع)."""
    db = SessionLocal()
    suffix = uuid.uuid4().hex[:6]
    app_user = _mk_user(db, f"t138_os_app_{suffix}", ["APPLICANT"])
    coun_user = _mk_user(db, f"t138_os_cns_{suffix}", ["COUNSELOR"])
    applicant = Applicant(user_id=app_user.id, first_name="آزمون", last_name="آنلاین")
    counselor = Counselor(
        counselor_code=f"OS-{suffix}", first_name="مشاور", last_name="آزمون",
        user_id=coun_user.id,
    )
    db.add_all([applicant, counselor])
    db.flush()
    case = Case(
        case_number=f"OS-{suffix}", applicant_id=applicant.id,
        acceptance_date=datetime.utcnow().date(),
    )
    db.add(case)
    db.flush()
    now = datetime.now(timezone.utc)
    base = dict(case_id=case.id, counselor_id=counselor.id, created_by=app_user.id)
    appt_online = Appointment(scheduled_at=now + timedelta(hours=3), session_type="online", **base)
    appt_inperson = Appointment(scheduled_at=now + timedelta(hours=4), session_type="in_person", **base)
    appt_untyped = Appointment(scheduled_at=now + timedelta(hours=5), session_type=None, **base)
    db.add_all([appt_online, appt_inperson, appt_untyped])
    db.commit()
    data = {
        "suffix": suffix, "app_user": app_user, "coun_user": coun_user,
        "case": case, "appt_online": appt_online,
    }
    yield data
    db.close()


def test_online_sessions_applicant_ok(client, osess_env):
    """متقاضی: 200 (نه 500) و فقط نوبت online در فهرست."""
    h = bearer(login(client, f"t138_os_app_{osess_env['suffix']}"))
    r = client.get(f"{API}/chat/online-sessions", headers=h)
    assert r.status_code == 200, r.text
    items = r.json()["items"]
    ids = {i["appointment_id"] for i in items}
    assert str(osess_env["appt_online"].id) in ids
    assert len(ids) == 1  # in_person و بدون نوع نباید بیایند
    assert r.json()["window_hours"] == 2


def test_online_sessions_counselor_ok(client, osess_env):
    """مشاور (مسیر دوم کوئری): 200 و همان نوبت online."""
    h = bearer(login(client, f"t138_os_cns_{osess_env['suffix']}"))
    r = client.get(f"{API}/chat/online-sessions", headers=h)
    assert r.status_code == 200, r.text
    ids = {i["appointment_id"] for i in r.json()["items"]}
    assert str(osess_env["appt_online"].id) in ids


def test_online_sessions_requires_token(client, osess_env):
    """بدون توکن: رد می‌شود (401/403) — همان رفتار قبل از اصلاح."""
    r = client.get(f"{API}/chat/online-sessions")
    assert r.status_code in (401, 403)
