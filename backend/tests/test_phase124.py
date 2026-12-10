"""فاز ۱۲۴ — چهار درخواست کارفرما:

۱) اسلات‌های «پر» مشاور در فرم رزرو: booking-slots علاوه بر آزادها، فهرست پرها
   (busy_days) را می‌دهد؛ آزاد و پر هم‌پوشان نیستند و validate_slot زمانِ پر را رد می‌کند.
۲) ورود: نقش‌های مشتریِ رز هاب → نقش محلی APPLICANT و کاربرِ فقط-متقاضی از SSO
   ارتقای نقش نمی‌گیرد؛ «گفتگوی جدید» برای متقاضیِ تنها ۴۰۳ است.
۳) گفتگوی چت متصل به نوبت آنلاین: پیام فقط در بازهٔ [شروع، شروع+مدت] مجاز است؛
   پیش و پس از بازه ۴۲۲ می‌گیرد؛ سریالایز گفتگو chat_window دارد.
۴) کارتابل متقاضی: تخصیص آزمون در اتاق مشاوره (case_test_assignments) در
   /me/task-assignments هم دیده می‌شود.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from conftest import PASSWORD, bearer, login
from app.core.security import hash_password

API = "/api/v1"


# ---------------- ۱) اسلات‌های پر ----------------

def test_busy_slots_reported_and_validate_rejects(client, env):
    from app.core.booking import validate_slot
    from app.models.appointment import Appointment

    db = env["db"]
    cA = env["counselor_a"]

    # نوبت seeded را روی یک روز کاری قطعی می‌بریم (فردا ممکن است تعطیل رسمی باشد)
    from datetime import date, timedelta as td
    work_day = date.today() + td(days=2)
    appt = db.scalars(select(Appointment).where(
        Appointment.counselor_id == cA.id, Appointment.status == "scheduled"
    )).first()
    assert appt is not None
    appt.scheduled_at = datetime(work_day.year, work_day.month, work_day.day, 12, 0, tzinfo=timezone.utc)
    db.commit()

    r = client.get(
        f"{API}/public/booking/slots?counselor_id={cA.id}"
        f"&from_date={work_day.isoformat()}&to_date={work_day.isoformat()}"
    )
    assert r.status_code == 200, r.text
    body = r.json()
    days = body["days"]
    busy_days = body.get("busy_days")
    assert isinstance(busy_days, list)

    # آزاد و پر نباید هم‌پوشان باشند
    free_starts = {s["start_at"] for d in days for s in d["slots"]}
    busy_starts = {s["start_at"] for d in busy_days for s in d["slots"]}
    assert not (free_starts & busy_starts)

    # نوبت ۱۲:۰۰ باید اسلات ۱۲:۰۰ همان روز را پر کند
    expected = appt.scheduled_at.isoformat()
    assert expected in busy_starts, "نوبت ۱۲:۰۰ باید در فهرست پرها باشد"
    assert expected not in free_starts

    # اعتبارسنجی: اسلات پر باید رد شود (None)
    assert validate_slot(db, cA.id, appt.scheduled_at) is None


def test_free_and_busy_cover_whole_grid(client, env):
    from app.core.booking import _slot_starts, busy_slots, free_slots, day_plan, combined_windows

    db = env["db"]
    cA = env["counselor_a"]
    from datetime import date, timedelta as td
    day = date.today() + td(days=2)
    free = {s["start_at"] for d in free_slots(db, cA.id, day, day) for s in d["slots"]}
    busy = {s["start_at"] for d in busy_slots(db, cA.id, day, day) for s in d["slots"]}
    windows, _branch = combined_windows(db, cA.id)
    grid = {s.isoformat() for s in _slot_starts(day, day_plan(day, windows=windows, closed=None, extra_open=None))}
    assert free | busy == grid
    assert not (free & busy)


# ---------------- ۲) نقش و گفتگوی جدید متقاضی ----------------

def test_hub_customer_role_maps_to_applicant_and_no_escalation(client, env):
    from app.api.v1.rose_sso import ROSE_HUB_ROLE_MAP, _ensure_sso_roles
    from app.models.user import User

    db = env["db"]
    assert ROSE_HUB_ROLE_MAP["CUSTOMER"] == ["APPLICANT"]
    assert ROSE_HUB_ROLE_MAP["APPLICANT"] == ["APPLICANT"]

    u = db.scalars(select(User).where(User.username == "t_appa")).first()
    before = {r.code for r in u.roles}
    assert before == {"APPLICANT"}
    # نقش ناشناختهٔ هاب (پیش‌فرض COUNSELOR) نباید متقاضی را ارتقا دهد
    _ensure_sso_roles(db, u, {"role": "SOMETHING_UNKNOWN"})
    db.refresh(u)
    assert {r.code for r in u.roles} == {"APPLICANT"}
    # نقش مشتری هاب هم فقط همان APPLICANT می‌ماند
    _ensure_sso_roles(db, u, {"role": "CUSTOMER"})
    db.refresh(u)
    assert {r.code for r in u.roles} == {"APPLICANT"}


def test_applicant_cannot_start_new_conversation(client, env):
    from app.models.user import User
    db = env["db"]
    u = db.scalars(select(User).where(User.username == "t_counsa")).first()
    h = bearer(login(client, "t_appa"))
    r = client.post(f"{API}/chat/conversations", headers=h, json={"peer_id": str(u.id)})
    assert r.status_code == 403, r.text
    assert "نوبت" in r.json()["detail"]


# ---------------- ۳) گفتگوی متصل به نوبت آنلاین ----------------

def test_chat_created_for_paid_request_adopted_by_appointment(client, env):
    """فاز ۱۲۴b — گفتگو بلافاصله از رزرو ساخته می‌شود (غیرفعال) و هنگام نوبت adopt می‌شود."""
    from app.models.consultation import ConsultationRequest
    from app.services.chat_session import (
        ensure_chat_for_appointment, ensure_chat_for_request, window_for_conversation,
    )
    from app.models.appointment import Appointment

    db = env["db"]
    start = datetime.now(timezone.utc) + timedelta(days=1)
    cr = ConsultationRequest(
        full_name="متقاضی چت فاز ۱۲۴", mobile="09120000000", topic="زوج‌درمانی",
        status="new", request_type="online", session_type="online",
        preferred_counselor_id=env["counselor_a"].id,
        preferred_start_at=start, preferred_slot=start.strftime("%H:%M"),
        payment_status="paid",
        applicant_id=env["applicant_a"].id,
    )
    db.add(cr)
    db.commit()
    ensure_chat_for_request(db, cr)
    db.commit()
    db.refresh(cr)
    assert cr.chat_conversation_id is not None, "گفتگو باید بلافاصله پس از رزرو ساخته شود"

    win = window_for_conversation(db, cr.chat_conversation_id)
    assert win is not None and win["source"] == "request"
    assert win["start_at"] == start.isoformat()

    # پیش از بازه: ارسال پیام ۴۲۲ (گفتگو دیده می‌شود اما غیرفعال است)
    app_h = bearer(login(client, "t_appa"))
    r = client.post(f"{API}/chat/conversations/{cr.chat_conversation_id}/messages",
                    headers=app_h, json={"body": "سلام"})
    assert r.status_code == 422, r.text

    # /me/chat-session: گفتگوی متصل به درخواست را برمی‌گرداند
    r = client.get(f"{API}/me/chat-session", headers=app_h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["ok"] is True
    assert body["conversation_id"] == str(cr.chat_conversation_id)
    assert body["window"]["source"] == "request"

    # تبدیل پذیرش → نوبت آنلاین همان پرونده: گفتگوی درخواست adopt می‌شود
    appt = Appointment(
        case_id=env["case"].id, counselor_id=env["counselor_a"].id,
        scheduled_at=start, duration_minutes=45, status="scheduled", session_type="online",
    )
    db.add(appt)
    db.commit()
    ensure_chat_for_appointment(db, appt)
    db.commit()
    db.refresh(appt)
    assert appt.chat_conversation_id == cr.chat_conversation_id, "همان گفتگوی درخواست باید adopt شود"
    assert window_for_conversation(db, appt.chat_conversation_id)["source"] == "appointment"

    # پس از adopt هم /me/chat-session همان گفتگو را می‌دهد
    r = client.get(f"{API}/me/chat-session", headers=app_h)
    assert r.json()["conversation_id"] == str(cr.chat_conversation_id)


def _bound_online_appointment(env):
    """نوبت آنلاین فردا برای پروندهٔ seeded + گفتگوی DM متقاضی↔مشاورالف."""
    db = env["db"]
    from app.models.appointment import Appointment
    from app.models.chat import Conversation, ConversationKind, ConversationMember, Message, MessageKind

    case = env["case"]
    counselor_user_id = env["counselor_a"].user_id
    applicant_user_id = env["applicant_a"].user_id

    conv = Conversation(kind=ConversationKind.DM, created_by_id=counselor_user_id)
    db.add(conv)
    db.flush()
    db.add(ConversationMember(conversation_id=conv.id, user_id=counselor_user_id))
    db.add(ConversationMember(conversation_id=conv.id, user_id=applicant_user_id))
    db.add(Message(conversation_id=conv.id, kind=MessageKind.SYSTEM, body="گفتگو آغاز شد."))

    appt = Appointment(
        case_id=case.id, counselor_id=env["counselor_a"].id,
        scheduled_at=datetime.now(timezone.utc) + timedelta(days=1),
        duration_minutes=45, status="scheduled", session_type="online",
    )
    db.add(appt)
    db.flush()
    appt.chat_conversation_id = conv.id
    db.commit()
    return conv, appt


def test_chat_window_serialized_and_enforced(client, env):
    db = env["db"]
    conv, appt = _bound_online_appointment(env)
    cou_h = bearer(login(client, "t_counsa"))
    app_h = bearer(login(client, "t_appa"))

    # سریالایز: chat_window در فهرست گفتگوها هست
    r = client.get(f"{API}/chat/conversations", headers=app_h)
    assert r.status_code == 200
    me_conv = next(c for c in r.json()["items"] if c["id"] == str(conv.id))
    assert me_conv["chat_window"] is not None
    assert me_conv["chat_window"]["appointment_id"] == str(appt.id)

    # ۳-الف) پیش از بازه → ۴۲۲
    r = client.post(f"{API}/chat/conversations/{conv.id}/messages", headers=app_h,
                    json={"body": "سلام، نوبتم فرداست"})
    assert r.status_code == 422, r.text
    assert "فعال" in r.json()["detail"]

    # ۳-ب) داخل بازه → مجاز
    appt.scheduled_at = datetime.now(timezone.utc) - timedelta(minutes=10)
    appt.duration_minutes = 45
    db.commit()
    r = client.post(f"{API}/chat/conversations/{conv.id}/messages", headers=app_h,
                    json={"body": "سلام، در جلسه هستم"})
    assert r.status_code in (200, 201), r.text

    # ۳-ج) پس از پایان بازه → ۴۲۲ و بسته برای همیشه
    appt.scheduled_at = datetime.now(timezone.utc) - timedelta(minutes=120)
    db.commit()
    r = client.post(f"{API}/chat/conversations/{conv.id}/messages", headers=cou_h,
                    json={"body": "پاسخ پس از پایان بازه"})
    assert r.status_code == 422, r.text
    assert "پایان" in r.json()["detail"]


# ---------------- ۴) کارتابل متقاضی: تخصیص آزمون اتاق مشاوره ----------------

def test_org_test_assignment_visible_in_my_worklist(client, env):
    from app.models.org_referral import CaseTestAssignment
    from app.models.psych_test import PsychTest

    db = env["db"]
    test = PsychTest(slug="p124-cabin-test", title="آزمون کابین فاز ۱۲۴", status="published")
    db.add(test)
    db.flush()
    db.add(CaseTestAssignment(
        case_id=env["case"].id, test_id=test.id,
        execution_mode="online_link", status="assigned",
    ))
    db.commit()

    h = bearer(login(client, "t_appa"))
    r = client.get(f"{API}/me/task-assignments", headers=h)
    assert r.status_code == 200, r.text
    items = r.json()["items"]
    row = next((i for i in items if i["title"] == "آزمون کابین فاز ۱۲۴"), None)
    assert row is not None, "تخصیص آزمون باید در کارتابل متقاضی دیده شود"
    assert row["kind"] == "psych_test"
    assert row["status"] == "pending"
    assert row["path"] and "/run" in row["path"]
    assert row["case_number"] == "RS-TEST-000001"
