"""فاز ۱۰۰ — موج دوم سند اجرایی: BOOK-002، FIN-002، CHAT-001/002، REP-001، FORM-003."""
import uuid as _uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from conftest import bearer, login, next_national_code

from app.db.session import SessionLocal
from app.models.appointment import Appointment, AppointmentReminder
from app.models.case import Case
from app.models.chat import Conversation, ConversationMember, Message, MessageKind
from app.models.forms import FormResponse, FormResponseSignature
from app.models.integration import SmsOutbox
from app.models.people import Applicant
from app.models.payment import Order, Payment
from app.models.user import User

API = "/api/v1"


def _admin(client: TestClient) -> dict:
    return bearer(login(client, "t_admin"))


def _manager(client: TestClient) -> dict:
    """ایجاد نوبت در این سامانه با ORG_MANAGER/RECEPTION است (نه SYSTEM_ADMIN)."""
    return bearer(login(client, "t_manager"))


def _user_id(username: str) -> _uuid.UUID:
    db = SessionLocal()
    try:
        return db.query(User).filter(User.username == username).one().id
    finally:
        db.close()


# ---------------------------------------------------------------- BOOK-002

def _mk_case_with_applicant(db, *, mobile: str | None) -> tuple[Applicant, Case]:
    nc = next_national_code()
    ap = Applicant(external_id=f"W2-{_uuid.uuid4().hex[:8]}", national_id=nc,
                   first_name="یادآور", last_name="موج۲", status="active",
                   record_source="manual", mobile=mobile)
    db.add(ap)
    db.flush()
    case = Case(case_number=f"RS-W2-{_uuid.uuid4().hex[:10]}", applicant_id=ap.id,
                acceptance_date=datetime.now().date(), status="active", version=1)
    db.add(case)
    db.commit()
    return ap, case


def test_reminder_queues_sms(client: TestClient, env):
    h = _admin(client)
    db = SessionLocal()
    try:
        _, case = _mk_case_with_applicant(db, mobile="09121112233")
        c = env["counselor_a"]
        at = datetime.now() + timedelta(hours=3)
        r = client.post(f"{API}/appointments", headers=_manager(client), json={
            "case_id": str(case.id), "counselor_id": str(c.id),
            "scheduled_at": at.isoformat(), "location": "اتاق ۱",
        })
        assert r.status_code == 201, r.text

        r1 = client.post(f"{API}/appointments/reminders/process", headers=h, json={})
        assert r1.status_code == 200, r1.text
        body = r1.json()
        assert body["queued"] >= 1, body

        row = db.query(SmsOutbox).filter(SmsOutbox.purpose == "appointment_reminder") \
            .order_by(SmsOutbox.created_at.desc()).first()
        assert row is not None
        assert "09121112233" == row.recipient_mobile
        assert "یادآوری" in row.body and "مرکز مشاوره رز" in row.body
        assert row.status == "pending"  # ارسال نهایی با process_sms_outbox / SMS_ENABLED=true

        rem = db.query(AppointmentReminder) \
            .filter(AppointmentReminder.appointment_id == _uuid.UUID(r.json()["id"])).one()
        assert rem.status == "queued"
        assert rem.sms_outbox_id == row.id

        # اجرای مکرر — پیامک تکراری نمی‌سازد (idempotent)
        r2 = client.post(f"{API}/appointments/reminders/process", headers=h, json={})
        assert r2.status_code == 200
        assert r2.json()["queued"] == 0, r2.json()

        # فهرست وضعیت برای پنل
        r3 = client.get(f"{API}/appointments/reminders?status=queued", headers=h)
        assert r3.status_code == 200, r3.text
        assert any(i["appointment_id"] == r.json()["id"] for i in r3.json()["items"])
    finally:
        db.close()


def test_reminder_skips_without_mobile(client: TestClient, env):
    h = _admin(client)
    db = SessionLocal()
    try:
        _, case = _mk_case_with_applicant(db, mobile=None)
        at = datetime.now() + timedelta(hours=4)
        r = client.post(f"{API}/appointments", headers=_manager(client), json={
            "case_id": str(case.id), "counselor_id": str(env["counselor_b"].id),
            "scheduled_at": at.isoformat(),
        })
        assert r.status_code == 201, r.text
        rp = client.post(f"{API}/appointments/reminders/process", headers=h, json={})
        assert rp.status_code == 200
        assert rp.json()["skipped"] >= 1
        rem = db.query(AppointmentReminder) \
            .filter(AppointmentReminder.appointment_id == _uuid.UUID(r.json()["id"])).one()
        assert rem.status == "skipped"
        assert "موبایل" in (rem.skip_reason or "")
    finally:
        db.close()


def test_reminder_process_forbidden_for_applicant(client: TestClient, env):
    token = login(client, "t_appa")
    r = client.post(f"{API}/appointments/reminders/process", headers=bearer(token), json={})
    assert r.status_code == 403


# ---------------------------------------------------------------- FIN-002

def _mk_paid_payment(db, admin_id, *, amount: int) -> Payment:
    o = Order(order_number=f"ORD-W2-{_uuid.uuid4().hex[:12]}", owner_user_id=admin_id,
              title="سفارش آزمون دورهٔ مالی", amount=amount, payable_amount=amount,
              status="paid")
    db.add(o)
    db.flush()
    p = Payment(order_id=o.id, gateway="sandbox", amount=amount, status="success",
                authority=f"AUTH-{_uuid.uuid4().hex[:20]}",
                paid_at=datetime.now(timezone.utc))
    db.add(p)
    db.commit()
    return p


def test_finance_period_lifecycle_and_reconciliation(client: TestClient, env):
    h = _admin(client)
    today = datetime.now().date().isoformat()
    r = client.post(f"{API}/finance-periods", headers=h, json={
        "period_start": today, "period_end": today, "title": "بستهٔ آزمون موج۲"})
    assert r.status_code == 201, r.text
    period = r.json()
    assert period["status"] == "open"
    assert period["period_no"].startswith("FP-")

    # دورهٔ همپوشان ممنوع
    r2 = client.post(f"{API}/finance-periods", headers=h, json={
        "period_start": today, "period_end": today})
    assert r2.status_code == 409

    db = SessionLocal()
    try:
        admin_id = _user_id("t_admin")
        p_ok = _mk_paid_payment(db, admin_id, amount=500000)
        p_off = _mk_paid_payment(db, admin_id, amount=777000)  # در گزارش درگاه نمی‌آید؟ برعکس:
        # p_ok مچ می‌شود؛ برای p_off ردیف با مبلغ نادرست می‌دهیم (amount_mismatch)
    finally:
        db.close()

    rows = [
        {"authority": p_ok.authority, "amount": 500000, "gateway_ref": "GW-1"},
        {"authority": p_off.authority, "amount": 1, "gateway_ref": "GW-2"},
        {"authority": "AUTH-NOT-EXISTS-000", "amount": 30000},
    ]
    r3 = client.post(f"{API}/finance-periods/{period['id']}/statement", headers=h, json={"rows": rows})
    assert r3.status_code == 200, r3.text
    rec = r3.json()
    assert rec["matched"] == 1 and rec["amount_mismatch"] == 1 and rec["unmatched"] == 1

    detail = client.get(f"{API}/finance-periods/{period['id']}?with_rows=true", headers=h).json()
    assert detail["reconciliation"]["has_mismatch"] is True

    # بستن با مغایرت باز ممنوع
    r4 = client.post(f"{API}/finance-periods/{period['id']}/close", headers=h, json={})
    assert r4.status_code == 409
    # بستن اجباری با ثبت دلیل
    r5 = client.post(f"{API}/finance-periods/{period['id']}/close", headers=h,
                     json={"force": True, "note": "مغایرت ۲ ردیف با تأیید مدیر مالی"})
    assert r5.status_code == 200, r5.text
    assert r5.json()["status"] == "closed"
    # دورهٔ بسته فقط-خواندنی است
    r6 = client.post(f"{API}/finance-periods/{period['id']}/close", headers=h, json={})
    assert r6.status_code == 409
    r7 = client.post(f"{API}/finance-periods/{period['id']}/statement", headers=h, json={"rows": rows[:1]})
    assert r7.status_code == 409


def test_finance_period_forbidden_for_applicant(client: TestClient, env):
    token = login(client, "t_appa")
    r = client.get(f"{API}/finance-periods", headers=bearer(token))
    assert r.status_code == 403


# ---------------------------------------------------------------- CHAT-001

def test_ticket_queue_assign_reopen(client: TestClient, env):
    h = _admin(client)
    appa_id = str(_user_id("t_appa"))
    manager_id = str(_user_id("t_manager"))

    r = client.post(f"{API}/tickets", headers=h, json={
        "subject": "تیکت صف موج دوم", "body": "متن آزمون صف پشتیبانی",
        "priority": "high", "user_id": appa_id})
    assert r.status_code == 201, r.text
    tid = r.json()["id"]

    q = client.get(f"{API}/tickets/queue", headers=h)
    assert q.status_code == 200, q.text
    item = next(i for i in q.json()["items"] if i["id"] == tid)
    assert item["status"] in ("open", "answered")
    assert item["waiting_minutes"] is not None

    ra = client.post(f"{API}/tickets/{tid}/assign", headers=h, json={"assignee_user_id": manager_id})
    assert ra.status_code == 200, ra.text
    assert ra.json()["assignee_user_id"] == manager_id

    rc = client.post(f"{API}/tickets/{tid}/close", headers=h)
    assert rc.status_code == 200 and rc.json()["status"] == "closed"

    rr = client.post(f"{API}/tickets/{tid}/reopen", headers=h)
    assert rr.status_code == 200 and rr.json()["status"] == "open"
    assert rr.json()["closed_at"] is None
    # تیکت باز دوباره بازگشایی نمی‌شود
    rr2 = client.post(f"{API}/tickets/{tid}/reopen", headers=h)
    assert rr2.status_code == 409


def test_ticket_metrics(client: TestClient, env):
    h = _admin(client)
    r = client.get(f"{API}/reports/ticket-metrics", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    for key in ("total", "by_status", "avg_first_response_minutes", "avg_resolution_minutes", "items"):
        assert key in body


def test_ticket_reopen_forbidden_for_others(client: TestClient, env):
    # کاربر عادی (غیر-کارکنان) نمی‌تواند تیکت کاربر دیگر را بازگشایی کند
    from app.core.security import hash_password
    from app.models.user import Role, User as UserModel

    db = SessionLocal()
    try:
        outsider = UserModel(username="w2_outsider", display_name="خارجی موج۲",
                             status="active", must_change_password=False)
        outsider.password_hash = hash_password("TestPass!1234")
        outsider.roles.append(db.get(Role, "APPLICANT"))
        db.add(outsider)
        db.commit()
        outsider_id = outsider.id
    finally:
        db.close()

    appa = bearer(login(client, "t_appa"))
    client.post(f"{API}/tickets", headers=appa, json={
        "subject": "تیکت مالکیت", "body": "متن آزمون مالکیت"})
    # تیکت تازه به‌نام t_appa است؛ بازگشایی توسط کاربر غیر-کارکنانِ دیگر ۴۰۳ می‌گیرد
    other = bearer(login(client, "w2_outsider"))
    r = client.post(f"{API}/tickets", headers=appa, json={
        "subject": "تیکت دوم مالکیت", "body": "متن آزمون مالکیت دوم"})
    assert r.status_code == 201
    tid = r.json()["id"]
    r2 = client.post(f"{API}/tickets/{tid}/close", headers=appa)
    assert r2.status_code == 200
    r3 = client.post(f"{API}/tickets/{tid}/reopen", headers=other)
    assert r3.status_code == 403, r3.text


# ---------------------------------------------------------------- CHAT-002

def _mk_conversation(db) -> _uuid.UUID:
    a = db.query(User).filter(User.username == "t_admin").one()
    b = db.query(User).filter(User.username == "t_counsa").one()
    conv = Conversation(kind="dm", created_by_id=a.id)
    db.add(conv)
    db.flush()
    db.add(ConversationMember(conversation_id=conv.id, user_id=a.id))
    db.add(ConversationMember(conversation_id=conv.id, user_id=b.id))
    db.commit()
    return conv.id


def test_retention_policy_and_delete(client: TestClient, env):
    h = _admin(client)
    rp = client.get(f"{API}/chat/retention/policy", headers=h)
    assert rp.status_code == 200, rp.text
    assert "chat_retention_days" in rp.json()

    db = SessionLocal()
    try:
        conv_id = _mk_conversation(db)
        a = db.query(User).filter(User.username == "t_admin").one()
        old = Message(conversation_id=conv_id, sender_id=a.id, kind=MessageKind.TEXT,
                      body="پیام قدیمی برای حذف", created_at=datetime.now(timezone.utc) - timedelta(days=40))
        old_voice = Message(conversation_id=conv_id, sender_id=a.id, kind=MessageKind.VOICE,
                            media_data=b"\x00\x01", media_mime="audio/ogg", media_bytes=2,
                            created_at=datetime.now(timezone.utc) - timedelta(days=40))
        fresh = Message(conversation_id=conv_id, sender_id=a.id, kind=MessageKind.TEXT,
                        body="پیام تازه ماندنی", created_at=datetime.now(timezone.utc))
        db.add_all([old, old_voice, fresh])
        db.commit()
    finally:
        db.close()

    # فقط شمارش (dry run) — چیزی حذف نمی‌شود
    rd = client.post(f"{API}/chat/retention/process", headers=h,
                     json={"days": 7, "voice_days": 7, "dry_run": True})
    assert rd.status_code == 200, rd.text
    assert rd.json()["dry_run"] is True and rd.json()["total_deleted"] >= 2

    # حذف واقعی
    rr = client.post(f"{API}/chat/retention/process", headers=h,
                     json={"days": 7, "voice_days": 7})
    assert rr.status_code == 200
    assert rr.json()["total_deleted"] >= 2 and rr.json()["deleted_voice"] >= 1

    db2 = SessionLocal()
    try:
        assert db2.get(Message, fresh.id) is not None, "پیام تازه باید باقی می‌ماند"
        assert db2.get(Message, old.id) is None
        assert db2.get(Message, old_voice.id) is None
    finally:
        db2.close()


def test_retention_forbidden_for_non_admin(client: TestClient, env):
    token = login(client, "t_reception")
    r = client.post(f"{API}/chat/retention/process", headers=bearer(token), json={"days": 7})
    assert r.status_code == 403


# ---------------------------------------------------------------- FORM-003

def _mk_form_template(client, headers) -> dict:
    r = client.post(f"{API}/form-templates/admin", headers=headers, json={
        "code": f"W2FORM-{_uuid.uuid4().hex[:8]}",
        "title": "فرم رضایت امضاشدنی",
        "kind": "custom",
        "fields": [
            {"id": "q1", "type": "text", "label": "نام", "required": True},
            {"id": "q2", "type": "rating", "label": "امتیاز", "required": True},
        ],
    })
    assert r.status_code == 201, r.text
    return r.json()


def test_form_response_signature_flow(client: TestClient, env):
    h = _admin(client)
    t = _mk_form_template(client, h)
    appa = bearer(login(client, "t_appa"))

    rs = client.post(f"{API}/form-templates/public/{t['id']}/responses", headers=appa,
                     json={"answers": {"q1": "مراجعهٔ آزمون", "q2": 4}})
    assert rs.status_code == 201, rs.text
    rid = rs.json()["id"]

    v0 = client.get(f"{API}/form-templates/admin/responses/{rid}/verify", headers=h)
    assert v0.status_code == 200 and v0.json()["signed"] is False

    sg = client.post(f"{API}/form-templates/admin/responses/{rid}/sign", headers=h,
                     json={"note": "تأیید سرپرست"})
    assert sg.status_code == 201, sg.text
    sig = sg.json()
    assert len(sig["signature_hash"]) == 64

    vv = client.get(f"{API}/form-templates/admin/responses/{rid}/verify", headers=h)
    assert vv.status_code == 200
    body = vv.json()
    assert body["signed"] is True and body["valid"] is True, body
    assert body["signed_by"] is not None

    # امضای مجدد ممنوع
    sg2 = client.post(f"{API}/form-templates/admin/responses/{rid}/sign", headers=h, json={})
    assert sg2.status_code == 409

    # دستکاری محتوا → امضا نامعتبر می‌شود
    db = SessionLocal()
    try:
        row = db.get(FormResponse, _uuid.UUID(rid))
        row.answers = {"q1": "محتوای تغییر یافته", "q2": 4}
        db.commit()
    finally:
        db.close()
    vt = client.get(f"{API}/form-templates/admin/responses/{rid}/verify", headers=h)
    assert vt.status_code == 200
    body2 = vt.json()
    assert body2["valid"] is False
    assert any("تغییر" in x for x in body2["reasons"])


def test_form_signature_forbidden_without_perm(client: TestClient, env):
    token = login(client, "t_appa")
    r = client.post(f"{API}/form-templates/admin/responses/{_uuid.uuid4()}/sign",
                    headers=bearer(token), json={})
    assert r.status_code == 403


# ---------------------------------------------------------------- REP-001

def test_consistency_detects_unjournaled_payment(client: TestClient, env):
    h = _admin(client)
    db = SessionLocal()
    try:
        admin_id = _user_id("t_admin")
        _mk_paid_payment(db, admin_id, amount=123457)
    finally:
        db.close()

    r = client.get(f"{API}/reports/consistency", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["items"] and "all_ok" in body
    check = next(c for c in body["items"] if c["check"] == "payments_vs_journal")
    # پرداخت بدون سند → مغایرت شناسایی می‌شود
    assert check["status"] == "mismatch", check
    assert check["delta"] > 0


def test_consistency_forbidden_for_reception(client: TestClient, env):
    token = login(client, "t_reception")
    r = client.get(f"{API}/reports/consistency", headers=bearer(token))
    assert r.status_code == 403
