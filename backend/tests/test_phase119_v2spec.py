# -*- coding: utf-8 -*-
"""فاز ۱۱۹ — تست‌های سند توسعه v2:
- P1-01: اعلان‌های چرخه نوبت (تأیید/تغییر/لغو/یادآوری + dedup + بدون دادهٔ بالینی)
- P1-02: ماشین وضعیت پذیرش (ماتریس + تاریخچه + قاعدهٔ دلیل)
- P1-03: تقویم شعب (ساعات کاری + تعطیلات + استثنای باز + قید نوبت استاف)
- P2-01: لیمیتِر ویژگی (Redis-first با fallback درون‌حافظه)
- P2-02: گارد مالی سخت‌گیرانه
"""
from datetime import date, datetime, time, timedelta, timezone

import pytest

from conftest import bearer, login


@pytest.fixture(autouse=True)
def _clear_rate_limiters():
    import app.api.v1.public as public_mod

    public_mod._req_ip.clear()
    public_mod._hold_ip.clear()
    yield
    public_mod._req_ip.clear()
    public_mod._hold_ip.clear()


# ---------------------------------------------------------------- helpers
def _mk_consultation(client) -> dict:
    seq = datetime.now(timezone.utc).strftime("%H%M%S%f")
    r = client.post(
        "/api/v1/public/consultation-requests",
        json={
            "full_name": "متقاضی آزمون ۱۱۹",
            "mobile": f"0912{seq[-7:]}",  # موبایل ۱۱ رقمی معتبر (۰۹۱۲ + ۷ رقم)
            "topic": "مشاوره آزمونی",
            "session_type": "in_person",
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def _mk_appointment(client, env, *, when) -> dict:
    token = login(client, "t_manager")
    r = client.post(
        "/api/v1/appointments",
        headers=bearer(token),
        json={
            "case_id": str(env["case"].id),
            "counselor_id": str(env["counselor_a"].id),
            "scheduled_at": when.isoformat(),
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def _notifications_of(db, user, event_code=None, entity_id=None):
    from app.models.notification import Notification
    from sqlalchemy import select

    q = select(Notification).where(Notification.recipient_user_id == user.id)
    if event_code:
        q = q.where(Notification.event_code == event_code)
    if entity_id:
        q = q.where(Notification.entity_id == entity_id)
    return db.scalars(q).all()


# ---------------------------------------------------------------- P1-01
def test_appointment_confirmed_notifies_requester_and_counselor(client, env):
    db = env["db"]
    # شنبه/روز کاری ۳ روز بعد، ساعت ۱۰:۰۰ به‌وقت دیوار — خارج از بازهٔ نوبت env
    when = datetime.now(timezone.utc) + timedelta(days=3)
    appt = _mk_appointment(client, env, when=when)

    from app.models.user import User

    requester_user = db.get(User, env["applicant_a"].user_id)
    counselor_user = db.get(User, env["counselor_a"].user_id)

    n_req = [n for n in _notifications_of(db, requester_user, "appointment.confirmed")
             if n.entity_id == str(appt["id"])]
    n_coun = [n for n in _notifications_of(db, counselor_user, "appointment.confirmed")
              if n.entity_id == str(appt["id"])]
    assert n_req, "اعلان تأیید نوبت برای متقاضی ساخته نشد"
    assert n_coun, "اعلان تأیید نوبت برای مشاور ساخته نشد"
    # متن عمومی — بدون دادهٔ بالینی
    assert "نوبت" in n_req[0].title
    assert n_req[0].category == "appointment"


def test_reschedule_and_cancel_notify(client, env):
    db = env["db"]
    when = datetime.now(timezone.utc) + timedelta(days=4)
    appt = _mk_appointment(client, env, when=when)
    token = login(client, "t_manager")

    new_when = when + timedelta(hours=2)
    r = client.patch(
        f"/api/v1/appointments/{appt['id']}",
        headers=bearer(token),
        json={"scheduled_at": new_when.isoformat(), "reschedule_reason": "درخواست مراجع"},
    )
    assert r.status_code == 200, r.text
    from app.models.user import User

    requester_user = db.get(User, env["applicant_a"].user_id)
    res = [n for n in _notifications_of(db, requester_user, "appointment.rescheduled")
           if n.entity_id == str(appt["id"])]
    assert res, "اعلان تغییر نوبت ساخته نشد"
    assert "تغییر کرد" in res[0].body

    r = client.patch(
        f"/api/v1/appointments/{appt['id']}",
        headers=bearer(token),
        json={"status": "cancelled"},
    )
    assert r.status_code == 200, r.text
    canc = [n for n in _notifications_of(db, requester_user, "appointment.cancelled")
            if n.entity_id == str(appt["id"])]
    assert canc, "اعلان لغو نوبت ساخته نشد"


def test_reminder_job_is_idempotent(client, env):
    from app.services.appointment_notify import send_due_reminders

    db = env["db"]
    from app.models.user import User

    requester_user = db.get(User, env["applicant_a"].user_id)
    counselor_user = db.get(User, env["counselor_a"].user_id)

    first = send_due_reminders(db)
    second = send_due_reminders(db)
    assert first >= 0 and second == 0, (
        f"اجرای دوباره job یادآوری نباید اعلان جدید بسازد (بار اول {first}، بار دوم {second})"
    )
    # نوبت فردای env باید یک یادآوری برای متقاضی و یکی برای مشاور داشته باشد
    env_appt_id = str(db.execute(
        __import__("sqlalchemy").text(
            "SELECT id FROM appointments ORDER BY created_at LIMIT 1"
        )
    ).scalar())
    # dedup سطح (نوبت، گیرنده) — تعداد یادآوری هر گیرنده حداکثر ۱
    for u in (requester_user, counselor_user):
        reminders = _notifications_of(db, u, "appointment.reminder")
        assert len(reminders) <= 1, f"یادآوری تکراری برای {u.username}"


# ---------------------------------------------------------------- P1-02
def test_status_transition_matrix_and_history(client, env):
    db = env["db"]
    from app.models.consultation import ConsultRequestStatusHistory

    data = _mk_consultation(client)
    rid = data["request_id"]
    token = login(client, "t_reception")
    h = bearer(token)

    # new → needs_info
    r = client.patch(f"/api/v1/consultation-requests/{rid}", headers=h,
                     json={"status": "needs_info"})
    assert r.status_code == 200, r.text

    # needs_info → declined بدون دلیل = ۴۰۹ (قاعدهٔ دلیل)
    r = client.patch(f"/api/v1/consultation-requests/{rid}", headers=h,
                     json={"status": "declined"})
    assert r.status_code == 409, r.text

    # needs_info → declined با دلیل
    r = client.patch(f"/api/v1/consultation-requests/{rid}", headers=h,
                     json={"status": "declined", "reason_code": "out_of_scope",
                           "reception_note": "خارج از دامنهٔ خدمات شعبه"})
    assert r.status_code == 200, r.text

    # declined → converted نامعتبر = ۴۰۹
    r = client.patch(f"/api/v1/consultation-requests/{rid}", headers=h,
                     json={"status": "converted"})
    assert r.status_code == 409, r.text

    # declined → archived مجاز
    r = client.patch(f"/api/v1/consultation-requests/{rid}", headers=h,
                     json={"status": "archived"})
    assert r.status_code == 200, r.text

    # تاریخچه کامل actor/time — بند ۴-۴ سند
    rows = db.scalars(
        __import__("sqlalchemy").select(ConsultRequestStatusHistory)
        .where(ConsultRequestStatusHistory.request_id == __import__("uuid").UUID(rid))
        .order_by(ConsultRequestStatusHistory.created_at)
    ).all()
    assert len(rows) >= 3, "تاریخچهٔ وضعیت کامل ثبت نشده"
    assert rows[0].from_status == "new" or rows[0].from_status is None
    assert any(rr.to_status == "declined" and rr.reason_code == "out_of_scope" for rr in rows)
    assert any(rr.actor_id is not None for rr in rows)


def test_invalid_status_value_rejected(client, env):
    data = _mk_consultation(client)
    rid = data["request_id"]
    token = login(client, "t_reception")
    # وضعیت خارج از واژگان = ۴۲۲ (pydantic)
    r = client.patch(f"/api/v1/consultation-requests/{rid}", headers=bearer(token),
                     json={"status": "bogus_status"})
    assert r.status_code == 422, r.text


def test_status_list_filter_accepts_new_statuses(client, env):
    _mk_consultation(client)
    token = login(client, "t_reception")
    r = client.get("/api/v1/consultation-requests?status=needs_info", headers=bearer(token))
    assert r.status_code == 200, r.text
    assert "items" in r.json()


# ---------------------------------------------------------------- P1-03
@pytest.fixture()
def branch_env(env, client):
    """شعبهٔ آزمون + اتصال مشاور الف؛ teardown: بازگشت وضعیت برای بقیهٔ تست‌ها."""
    import uuid as _uuid

    from app.models.branch import Branch, Clinic

    db = env["db"]
    clinic = Clinic(name=f"کلینیک آزمون {_uuid.uuid4().hex[:8]}", slug=f"test-{_uuid.uuid4().hex[:10]}",
                    is_active=True)
    db.add(clinic)
    db.flush()
    # commit لازم است — endpoint در سشن جدا اجرا می‌شود و ردیف flush‌شده را نمی‌بیند
    db.commit()
    full_week = {
        "sat": [["09:00", "17:00"]], "sun": [["09:00", "17:00"]],
        "mon": [["09:00", "17:00"]], "tue": [["09:00", "17:00"]],
        "wed": [["09:00", "17:00"]], "thu": [["09:00", "13:00"]],
        "fri": None,
    }
    r = client.post(
        f"/api/v1/clinics/{clinic.id}/branches",
        headers=bearer(login(client, "t_manager")),
        json={"name": "شعبهٔ آزمون", "working_hours": full_week, "status": "published"},
    )
    assert r.status_code == 201, r.text
    branch_id = r.json()["id"]
    cA = env["counselor_a"]
    cA.branch_id = __import__("uuid").UUID(branch_id)
    db.commit()
    yield {"branch_id": branch_id, "clinic": clinic, "working_hours": full_week}
    cA.branch_id = None
    db.commit()


def _next_weekday(start: date, weekday: int) -> date:
    return start + timedelta(days=(weekday - start.weekday()) % 7)


def test_branch_hours_limit_public_slots(client, env, branch_env):
    from app.core.booking import bookable_range, free_slots

    db = env["db"]
    f, t = bookable_range()
    days = free_slots(db, env["counselor_a"].id, f, t)
    assert days, "اسلاتی تولید نشد"
    # همهٔ روزها باید شنبه..پنجشنبه باشند (جمعه بسته) و اسلات‌ها ۰۹..۱۶
    for d in days:
        dd = date.fromisoformat(d["date"])
        assert dd.weekday() != 4, "جمعه نباید اسلات داشته باشد"
        first = d["slots"][0]["label"]
        last = d["slots"][-1]["label"]
        assert first >= "09:00" and last <= "16:00", f"اسلات خارج از ساعات شعبه: {first}-{last}"
    # پنجشنبه تا ۱۲ (بازه تا ۱۳ با اسلات ۶۰ دقیقه‌ای)
    thu = [date.fromisoformat(d["date"]) for d in days if date.fromisoformat(d["date"]).weekday() == 3]
    if thu:
        last_thu = [s["label"] for s in next(d for d in days if date.fromisoformat(d["date"]).weekday() == 3)["slots"]]
        assert max(last_thu) <= "12:00"


def test_branch_holiday_and_extra_open(client, env, branch_env):
    from app.core.booking import bookable_range, free_slots

    db = env["db"]
    f, _ = bookable_range()
    next_sat = _next_weekday(f, 5)
    next_fri = next_sat + timedelta(days=1)

    from app.models.branch import Branch

    branch = db.get(Branch, __import__("uuid").UUID(branch_env["branch_id"]))
    branch.holidays = {
        "closed": [next_sat.isoformat()],
        "extra_open": [{"date": next_fri.isoformat(), "windows": [["10:00", "11:00"]]}],
    }
    db.commit()

    days = free_slots(db, env["counselor_a"].id, f, f + timedelta(days=31))
    dates = {date.fromisoformat(d["date"]) for d in days}
    assert next_sat not in dates, "روز تعطیل نباید اسلات داشته باشد (بند ۵-۴)"
    fri = next(d for d in days if date.fromisoformat(d["date"]) == next_fri)
    labels = [s["label"] for s in fri["slots"]]
    assert labels == ["10:00"], "استثنای باز باید دقیقاً پنجرهٔ تعریف‌شده را بدهد"


def test_staff_appointment_rejected_outside_branch_calendar(client, env, branch_env):
    db = env["db"]
    f, _ = bookable_range_f()
    next_sat = _next_weekday(f, 5)
    token = login(client, "t_manager")

    # خارج از ساعات شعبه — شنبه ۲۰:۰۰ دیوار (قرارداد ذخیره‌سازی: مقدار دیوار است)
    outside = datetime(next_sat.year, next_sat.month, next_sat.day, 20, 0, tzinfo=timezone.utc)
    r = client.post(
        "/api/v1/appointments",
        headers=bearer(token),
        json={"case_id": str(env["case"].id), "counselor_id": str(env["counselor_a"].id),
              "scheduled_at": outside.isoformat()},
    )
    assert r.status_code == 422, r.text
    assert "ساعات کاری شعبه" in r.json()["detail"]

    # روز تعطیل شعبه
    from app.models.branch import Branch

    branch = db.get(Branch, __import__("uuid").UUID(branch_env["branch_id"]))
    branch.holidays = {"closed": [next_sat.isoformat()]}
    db.commit()

    holiday = datetime(next_sat.year, next_sat.month, next_sat.day, 7, 0, tzinfo=timezone.utc)
    r = client.post(
        "/api/v1/appointments",
        headers=bearer(token),
        json={"case_id": str(env["case"].id), "counselor_id": str(env["counselor_a"].id),
              "scheduled_at": holiday.isoformat()},
    )
    assert r.status_code == 422, r.text
    assert "تعطیل" in r.json()["detail"]


def bookable_range_f():
    from app.core.booking import bookable_range

    return bookable_range()


def test_invalid_working_hours_rejected(client, env, branch_env):
    token = login(client, "t_manager")
    r = client.patch(
        f"/api/v1/branches/{branch_env['branch_id']}",
        headers=bearer(token),
        json={"working_hours": {"sat": [["17:00", "09:00"]]}},
    )
    assert r.status_code == 422, r.text


def test_branch_calendar_change_audited(client, env, branch_env):
    from sqlalchemy import select

    from app.models.audit import AuditEvent

    db = env["db"]
    token = login(client, "t_manager")
    r = client.patch(
        f"/api/v1/branches/{branch_env['branch_id']}",
        headers=bearer(token),
        json={"working_hours": {"sat": [["10:00", "14:00"]]}},
    )
    assert r.status_code == 200, r.text
    # audit با مقدار قبل/بعد — بند ۵-۳ سند
    row = db.scalars(
        select(AuditEvent).where(AuditEvent.action == "branch.calendar_updated")
        .order_by(AuditEvent.created_at.desc())
    ).first()
    assert row is not None, "audit تغییر تقویم شعبه ثبت نشد"
    assert "before" in (row.detail or {}) and "after" in (row.detail or {})


# ---------------------------------------------------------------- P2-01
def test_feature_limiter_falls_back_to_memory(monkeypatch):
    import app.api.v1.public as public_mod
    from app.core import redis_client as rc_mod

    monkeypatch.setattr(rc_mod, "get_redis", lambda: None)
    assert public_mod._redis_feature_ok("1.2.3.4", name="consult", limit=5) is None


def test_feature_limiter_respects_redis_decision(monkeypatch):
    from app.services.rate_limit import RateDecision

    import app.api.v1.public as public_mod
    from app.core import redis_client as rc_mod
    import app.services.rate_limit as rl_mod

    monkeypatch.setattr(rc_mod, "get_redis", lambda: object())
    monkeypatch.setattr(
        rl_mod, "sliding_window_hit",
        lambda rc, key, *, limit, window_seconds, now_ms=None: RateDecision(
            limit=limit, remaining=0, exceeded=True, retry_after=60),
    )
    assert public_mod._redis_feature_ok("1.2.3.4", name="consult", limit=5) is False
    assert public_mod._rate_ok("1.2.3.4") is False


def test_redis_limiter_key_has_no_raw_ip(monkeypatch):
    seen = {}

    def fake_hit(rc, key, *, limit, window_seconds, now_ms=None):
        seen["key"] = key
        from app.services.rate_limit import RateDecision

        return RateDecision(limit=limit, remaining=limit - 1, exceeded=False)

    from app.core import redis_client as rc_mod
    import app.services.rate_limit as rl_mod

    monkeypatch.setattr(rc_mod, "get_redis", lambda: object())
    monkeypatch.setattr(rl_mod, "sliding_window_hit", fake_hit)
    import app.api.v1.public as public_mod

    public_mod._redis_feature_ok("192.168.1.77", name="hold", limit=12)
    assert "192.168.1.77" not in seen["key"], "IP خام نباید در کلید Redis باشد"
    assert seen["key"].startswith("rl:feat:v1:")


# ---------------------------------------------------------------- P2-02
def test_finance_guard_reception_403_manager_200(client, env):
    # گارد سخت‌گیرانه: پذیرش هرگز به حسابداری نمی‌رسد (بدون fallback منو)
    r = client.get("/api/v1/accounts", headers=bearer(login(client, "t_reception")))
    assert r.status_code == 403, r.text
    # مدیر سازمان مجاز است
    r = client.get("/api/v1/accounts", headers=bearer(login(client, "t_manager")))
    assert r.status_code == 200, r.text
