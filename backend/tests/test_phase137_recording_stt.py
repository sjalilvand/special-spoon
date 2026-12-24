# -*- coding: utf-8 -*-
"""فاز ۱۳۷ — بخش ۴/۵/۶ سند اجرایی: ضبط جلسات، رضایت دوطرفه، متن مکالمه و پروندهٔ یکپارچه.

پوشش معیارهای تحویل سند:
- شروع ضبط بدون رضایت معتبر همهٔ طرفین ممنوع (۴-۱) — رد هر طرف بلاک می‌کند.
- چرخهٔ کامل: رضایت → شروع → chunk → توقف → ذخیرهٔ امن StoredFile (۴-۲/۴-۳).
- لغو رضایت در حین ضبط → توقف فوری و وضعیت interrupted (۴-۱).
- متن: پیش‌نویس → در انتظار تأیید → تأییدشده + قفل ویرایش + گارد بالینی (۵-۳/۵-۴).
- پروندهٔ یکپارچه: dossier با جلسات/ضبط/متن/آزمون/یادداشت/تاریخچه (بخش ششم).
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from conftest import PASSWORD, bearer, login

API = "/api/v1"


@pytest.fixture()
def rec_call(env):
    """گفتگوی دو نفره (مشاور الف + متقاضی) + تماس ongoing متصل به پرونده."""
    from app.models.appointment import Appointment
    from app.models.chat import Conversation, ConversationMember
    from app.models.forms import CallSession
    from app.db.session import SessionLocal

    db = SessionLocal()
    case = env["case"]
    counselor_user = env["counselor_a"].user_id
    client_user = env["applicant_a"].user_id
    conv = Conversation(kind="dm", created_by_id=counselor_user)
    db.add(conv)
    db.flush()
    db.add_all([
        ConversationMember(conversation_id=conv.id, user_id=counselor_user),
        ConversationMember(conversation_id=conv.id, user_id=client_user),
    ])
    now = datetime.now(timezone.utc)
    call = CallSession(
        conversation_id=conv.id, caller_id=counselor_user, callee_id=client_user,
        status="ongoing", started_at=now, answered_at=now,
    )
    appt = Appointment(
        case_id=case.id, counselor_id=env["counselor_a"].id,
        scheduled_at=now + timedelta(days=1), status="scheduled",
        chat_conversation_id=conv.id,
    )
    db.add_all([call, appt])
    db.commit()
    out = {"call_id": str(call.id), "counselor_user": counselor_user, "client_user": client_user}
    db.close()
    return out


def _grant(client, g, who):
    token = login(client, who)
    r = client.post(f"{API}/recordings/consent", headers=bearer(token), json={
        "call_id": g["call_id"], "decision": "granted",
    })
    assert r.status_code == 200, r.text
    return token, r.json()


def test_consent_text_seeded(client, env, rec_call):
    token = login(client, "t_counsa")
    r = client.get(f"{API}/recordings/consent-text", headers=bearer(token))
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["body"] and "رضایت" in data["body"]
    assert data["version"] == 1


def test_start_blocked_without_consent(client, env, rec_call):
    token = login(client, "t_counsa")
    r = client.post(f"{API}/recordings/start", headers=bearer(token), json={
        "call_id": rec_call["call_id"], "media": "audio",
    })
    assert r.status_code == 403, r.text
    assert "رضایت" in r.json()["detail"]


def test_refusal_by_client_blocks_start(client, env, rec_call):
    tok_a, _ = _grant(client, rec_call, "t_counsa")
    token = login(client, "t_appa")
    r = client.post(f"{API}/recordings/consent", headers=bearer(token), json={
        "call_id": rec_call["call_id"], "decision": "refused",
    })
    assert r.status_code == 200, r.text
    st = r.json()["status"]
    assert st["can_record"] is False and st["blockers"]
    r = client.post(f"{API}/recordings/start", headers=bearer(tok_a), json={
        "call_id": rec_call["call_id"], "media": "audio",
    })
    assert r.status_code == 403, r.text


def test_full_flow_grant_start_chunk_finalize(client, env, rec_call):
    tok_a, _ = _grant(client, rec_call, "t_counsa")
    _grant(client, rec_call, "t_appa")
    r = client.post(f"{API}/recordings/start", headers=bearer(tok_a), json={
        "call_id": rec_call["call_id"], "media": "audio",
    })
    assert r.status_code == 201, r.text
    rec = r.json()
    assert rec["status"] == "recording" and rec["case_id"] == str(env["case"].id)

    r = client.post(
        f"{API}/recordings/{rec['id']}/chunk", headers=bearer(tok_a),
        files={"chunk": ("c1.webm", b"\x1aE\xdf\xa3chunk-payload-1", "audio/webm")},
    )
    assert r.status_code == 200, r.text
    assert r.json()["chunk_count"] == 1

    r = client.post(f"{API}/recordings/{rec['id']}/stop", headers=bearer(tok_a))
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["status"] == "completed", out
    assert out["file_id"] and out["stop_reason"] is None

    # جزئیات + فهرست پرونده‌ای برای مشاور
    r = client.get(f"{API}/recordings/{rec['id']}", headers=bearer(tok_a))
    assert r.status_code == 200 and r.json()["consent"]["can_record"] is True
    r = client.get(f"{API}/recordings/case/{env['case'].id}", headers=bearer(tok_a))
    assert r.status_code == 200 and any(x["id"] == rec["id"] for x in r.json())

    # ترنسکریپت پیش‌نویس (پروایدر log) ساخته شده باشد؟ — فقط با job/endpoint؛ دستی بسازیم
    from app.db.session import SessionLocal
    from app.services.stt import transcribe_recording
    from app.models.recording import SessionRecording

    db = SessionLocal()
    rec_row = db.get(SessionRecording, uuid.UUID(rec["id"]))
    tr = transcribe_recording(db, rec_row)
    tr_id = str(tr.id)
    status = tr.status
    db.close()
    assert status == "draft"


def test_transcript_edit_approve_and_clinical_gate(client, env, rec_call):
    tok_a, _ = _grant(client, rec_call, "t_counsa")
    _grant(client, rec_call, "t_appa")
    r = client.post(f"{API}/recordings/start", headers=bearer(tok_a), json={
        "call_id": rec_call["call_id"], "media": "audio",
    })
    rec = r.json()
    client.post(
        f"{API}/recordings/{rec['id']}/chunk", headers=bearer(tok_a),
        files={"chunk": ("c.webm", b"payload", "audio/webm")},
    )
    r = client.post(f"{API}/recordings/{rec['id']}/stop", headers=bearer(tok_a))
    assert r.json()["status"] == "completed"

    from app.db.session import SessionLocal
    from app.services.stt import transcribe_recording
    from app.models.recording import SessionRecording

    db = SessionLocal()
    tr = transcribe_recording(db, db.get(SessionRecording, uuid.UUID(rec["id"])))
    tr_id = str(tr.id)
    db.close()

    # ویرایش مشاور + ارسال برای تأیید
    r = client.put(f"{API}/recordings/transcripts/{tr_id}", headers=bearer(tok_a), json={
        "full_text": "متن اصلاح‌شدهٔ جلسه توسط مشاور",
        "submit": True,
    })
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "pending_review"

    # تأیید → ثبت تأییدکننده؛ ویرایش پس از تأیید مسدود
    r = client.post(f"{API}/recordings/transcripts/{tr_id}/approve", headers=bearer(tok_a))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "approved" and body["approved_by"] == str(rec_call["counselor_user"])
    r = client.put(f"{API}/recordings/transcripts/{tr_id}", headers=bearer(tok_a), json={
        "full_text": "دستکاری پس از تأیید",
    })
    assert r.status_code == 409, r.text

    # گارد بالینی: مدیر سازمان ۴۰۴ می‌بیند، مسئول فنی دسترسی دارد
    r = client.get(f"{API}/recordings/transcripts/{tr_id}", headers=bearer(login(client, "t_manager")))
    assert r.status_code == 404, r.text
    r = client.get(f"{API}/recordings/transcripts/{tr_id}", headers=bearer(login(client, "t_super")))
    assert r.status_code == 200 and r.json()["status"] == "approved"


def test_revoke_consent_stops_active_recording(client, env, rec_call):
    tok_a, _ = _grant(client, rec_call, "t_counsa")
    tok_b, _ = _grant(client, rec_call, "t_appa")
    r = client.post(f"{API}/recordings/start", headers=bearer(tok_a), json={
        "call_id": rec_call["call_id"], "media": "audio",
    })
    rec = r.json()
    # لغو رضایت توسط مراجع در حین ضبط
    r = client.post(f"{API}/recordings/calls/{rec_call['call_id']}/revoke", headers=bearer(tok_b))
    assert r.status_code == 200, r.text
    st = r.json()["status"]
    assert st["can_record"] is False
    r = client.get(f"{API}/recordings/{rec['id']}", headers=bearer(tok_a))
    assert r.json()["status"] == "interrupted"
    # شروع مجدد با رضایت لغوشده ممنوع
    r = client.post(f"{API}/recordings/start", headers=bearer(tok_a), json={
        "call_id": rec_call["call_id"], "media": "audio",
    })
    assert r.status_code == 403, r.text


def test_dossier_integrated_view_and_gate(client, env, rec_call):
    tok_a, _ = _grant(client, rec_call, "t_counsa")
    _grant(client, rec_call, "t_appa")
    r = client.post(f"{API}/recordings/start", headers=bearer(tok_a), json={
        "call_id": rec_call["call_id"], "media": "audio",
    })
    rec = r.json()
    client.post(
        f"{API}/recordings/{rec['id']}/chunk", headers=bearer(tok_a),
        files={"chunk": ("c.webm", b"payload", "audio/webm")},
    )
    client.post(f"{API}/recordings/{rec['id']}/stop", headers=bearer(tok_a))

    # گارد: نقش غیربالینی ۴۰۴
    r = client.get(f"{API}/recordings/case/{env['case'].id}/dossier", headers=bearer(login(client, "t_manager")))
    assert r.status_code == 404, r.text

    r = client.get(f"{API}/recordings/case/{env['case'].id}/dossier", headers=bearer(login(client, "t_super")))
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["case"]["id"] == str(env["case"].id)
    assert data["case"]["primary_counselor"]
    assert any(x["recording"] and x["recording"]["id"] == rec["id"] for x in data["sessions"]) or any(
        x["id"] == rec["id"] for x in data["recordings"]
    )
    assert isinstance(data["psych_attempts"], list)
    assert isinstance(data["change_history"], list) and data["change_history"]


def test_access_log_recorded(client, env, rec_call):
    tok_a, _ = _grant(client, rec_call, "t_counsa")
    _grant(client, rec_call, "t_appa")
    r = client.post(f"{API}/recordings/start", headers=bearer(tok_a), json={
        "call_id": rec_call["call_id"], "media": "audio",
    })
    rec = r.json()
    client.get(f"{API}/recordings/{rec['id']}", headers=bearer(tok_a))
    r = client.get(f"{API}/recordings/{rec['id']}/access-log", headers=bearer(tok_a))
    assert r.status_code == 200, r.text
    actions = [x["action"] for x in r.json()]
    assert "recording.started" in actions and "recording.viewed" in actions


def test_non_party_cannot_touch_recording(client, env, rec_call):
    other = login(client, "t_counsb")
    r = client.get(f"{API}/recordings/calls/{rec_call['call_id']}/consent-status", headers=bearer(other))
    assert r.status_code == 403, r.text
    r = client.post(f"{API}/recordings/consent", headers=bearer(other), json={
        "call_id": rec_call["call_id"], "decision": "granted",
    })
    assert r.status_code == 403, r.text


def test_stt_engine_status_fail_soft(client, env):
    from app.services.stt import configured_engine, engine_status

    assert configured_engine() in ("log", "whisper_api", "whisper_local")
    st = engine_status()
    assert st["provider"] in ("log", "whisper_api", "whisper_local")
    # پروایدر log همیشه آماده است (پیش‌نویس خالی) — fail-soft
    if st["provider"] == "log":
        assert st["ready"] is True
