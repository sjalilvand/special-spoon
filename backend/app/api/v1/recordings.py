# -*- coding: utf-8 -*-
"""فاز ۱۳۷ — API ضبط جلسات، رضایت دوطرفه، متن مکالمه و پروندهٔ یکپارچه.

مقررات دسترسی:
- تصمیم‌های رضایت و کنترل ضبط: فقط طرفین همان تماس.
- مشاهدهٔ فهرست/پخش/متن/تاریخچهٔ دسترسی: مشاور تخصیص‌یافتهٔ پرونده یا
  مسئول فنی (الگوی بند ۳.۲ — سایر نقش‌ها ۴۰۴ می‌بینند).
- متن مکالمه محتوای بالینی است؛ حتی خود مراجع از این endpoint متن نمی‌بیند.
- همهٔ دسترسی‌های حساس با record_audit ثبت می‌شوند (۴-۳ و ۵-۴).
"""
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.v1.chat import _member_ids
from app.db.session import get_db
from app.models.appointment import Session as CaseSession
from app.models.appointment import SessionNoteRevision
from app.models.audit import AuditEvent
from app.models.case import Case
from app.models.forms import CallSession
from app.models.people import Applicant, Counselor
from app.models.psych_test import PsychAttempt, PsychTest
from app.models.recording import RecordingConsent, SessionRecording, SessionTranscript
from app.models.user import User
from app.services.audit import record_audit
from app.services import recording_service as recsvc
from app.services import stt as sttsvc
from app.services.case_access import counselor_can_access

router = APIRouter(prefix="/recordings", tags=["recordings"])

NOTE_FIELDS = ("goal", "status_summary", "intervention", "client_response", "homework", "follow_up", "note")


def _roles(actor) -> set[str]:
    return {r.code for r in actor.roles}


def _clinical_case(db: Session, actor, case: Case) -> None:
    """محتوای بالینی فقط برای مشاور تخصیص‌یافته یا مسئول فنی (۴۰۴ در غیر این صورت)."""
    if "TECHNICAL_SUPERVISOR" in _roles(actor):
        return
    if "COUNSELOR" in _roles(actor):
        c = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
        if c is not None and counselor_can_access(db, c.id, case):
            return
    raise HTTPException(status_code=404, detail="پرونده یافت نشد")


def _party_call(db: Session, call_id, actor) -> CallSession:
    call = db.get(CallSession, call_id)
    if call is None:
        raise HTTPException(status_code=404, detail="تماس یافت نشد")
    if actor.id not in (call.caller_id, call.callee_id):
        raise HTTPException(status_code=403, detail="فقط طرفین تماس به این عملیات دسترسی دارند")
    return call


async def _push_call(db: Session, call: CallSession, payload: dict) -> None:
    from app.api.v1.chat import manager

    try:
        await manager.push_to_users(_member_ids(db, call.conversation_id), payload) if call.conversation_id else None
    except Exception:  # noqa: BLE001 — WS نباید عملیات را بشکند
        pass


# ============================================================ رضایت‌نامه (۴-۱)
@router.get("/consent-text")
def get_consent_text(
    call_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    out = recsvc.consent_text(db)
    if call_id is not None:
        call = db.get(CallSession, call_id)
        if call is not None and actor.id in (call.caller_id, call.callee_id):
            out["status"] = recsvc.consent_status(db, call)
    return out


@router.post("/consent")
async def submit_consent(
    payload: dict,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
):
    call_id = payload.get("call_id")
    decision = (payload.get("decision") or "").strip()
    if decision not in ("granted", "refused"):
        raise HTTPException(status_code=422, detail="تصمیم باید granted یا refused باشد")
    call = _party_call(db, uuid.UUID(str(call_id)), actor)
    row = recsvc.record_decision(db, call, actor.id, decision)
    uinfo = {actor.id: actor}
    await _push_call(db, call, {
        "type": "recording",
        "event": "consent",
        "decision": decision,
        "user_id": str(actor.id),
        "status": recsvc.consent_status(db, call),
    })
    record_audit(
        db, action=f"recording.consent_{decision}", actor_user_id=actor.id,
        entity_type="recording_consent", entity_id=str(row.id),
        detail={"call": str(call.id)}, ip=None,
    )
    return {"decision": decision, "status": recsvc.consent_status(db, call)}


@router.post("/calls/{call_id}/revoke")
async def revoke_consent(
    call_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    call = _party_call(db, call_id, actor)
    recsvc.revoke_during_recording(db, call, actor.id)
    await _push_call(db, call, {
        "type": "recording",
        "event": "revoked",
        "user_id": str(actor.id),
        "status": recsvc.consent_status(db, call),
    })
    return {"decision": "revoked", "status": recsvc.consent_status(db, call)}


@router.get("/calls/{call_id}/consent-status")
def consent_status(
    call_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    call = _party_call(db, call_id, actor)
    return recsvc.consent_status(db, call)


# ============================================================ چرخهٔ ضبط (۴-۲)
@router.post("/start", status_code=201)
async def start_recording(
    payload: dict,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    try:
        call = _party_call(db, uuid.UUID(str(payload.get("call_id"))), actor)
        rec = recsvc.start_recording(db, call, (payload.get("media") or "audio").strip(), actor)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    await _push_call(db, call, {
        "type": "recording", "event": "started", "recording": recsvc.recording_out(db, rec),
    })
    return recsvc.recording_out(db, rec)


@router.post("/{recording_id}/chunk")
def upload_chunk(
    recording_id: uuid.UUID,
    chunk: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    rec = db.get(SessionRecording, recording_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="ضبط یافت نشد")
    data = chunk.file.read()
    try:
        return recsvc.append_chunk(db, rec, data, actor)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/{recording_id}/stop")
async def stop_recording(
    recording_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    rec = db.get(SessionRecording, recording_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="ضبط یافت نشد")
    call = db.get(CallSession, rec.call_id)
    if call is None or actor.id not in (call.caller_id, call.callee_id):
        raise HTTPException(status_code=403, detail="فقط طرفین تماس می‌توانند ضبط را متوقف کنند")
    if rec.status != "recording":
        raise HTTPException(status_code=409, detail="این ضبط در جریان نیست")
    finalize_error = None
    try:
        recsvc.finalize_recording(db, rec, actor)
    except (ValueError, OSError) as exc:
        # قطع اینترنت/خالی‌بودن staging → فایل ناقص با علامت روشن (نه تکراری)
        rec.stopped_at = None
        recsvc.stop_recording(db, rec, actor, "قطع ارتباط هنگام ضبط", status="interrupted")
        finalize_error = str(exc)
    await _push_call(db, call, {
        "type": "recording", "event": "stopped", "recording": recsvc.recording_out(db, rec),
        "finalize_error": finalize_error,
    })
    out = recsvc.recording_out(db, rec)
    out["finalize_error"] = finalize_error
    return out


@router.post("/{recording_id}/discard")
def discard_recording(
    recording_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    rec = db.get(SessionRecording, recording_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="ضبط یافت نشد")
    call = db.get(CallSession, rec.call_id)
    if call is None or actor.id not in (call.caller_id, call.callee_id):
        raise HTTPException(status_code=403, detail="فقط طرفین تماس به این عملیات دسترسی دارند")
    recsvc.discard_recording(db, rec, actor)
    return recsvc.recording_out(db, rec)


# ============================================================ مشاهده (۴-۴)
@router.get("/mine")
def my_recordings(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> list[dict]:
    calls = db.scalars(
        select(CallSession).where(
            (CallSession.caller_id == actor.id) | (CallSession.callee_id == actor.id)
        )
    ).all()
    call_ids = [c.id for c in calls]
    if not call_ids:
        return []
    rows = db.scalars(
        select(SessionRecording).where(
            SessionRecording.call_id.in_(call_ids),
            SessionRecording.status.in_(("recording", "completed", "interrupted")),
        ).order_by(SessionRecording.started_at.desc())
    ).all()
    return [recsvc.recording_out(db, r) for r in rows]


@router.get("/case/{case_id}")
def case_recordings(
    case_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> list[dict]:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    _clinical_case(db, actor, case)
    rows = db.scalars(
        select(SessionRecording)
        .where(SessionRecording.case_id == case.id)
        .order_by(SessionRecording.started_at.desc())
    ).all()
    record_audit(
        db, action="recording.list_viewed", actor_user_id=actor.id,
        entity_type="case", entity_id=str(case.id), detail={"count": len(rows)},
    )
    return [recsvc.recording_out(db, r) for r in rows]


@router.get("/{recording_id}")
def recording_detail(
    recording_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    rec = db.get(SessionRecording, recording_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="ضبط یافت نشد")
    call = db.get(CallSession, rec.call_id)
    is_party = call is not None and actor.id in (call.caller_id, call.callee_id)
    if not is_party:
        case = db.get(Case, rec.case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="پرونده یافت نشد")
        _clinical_case(db, actor, case)
    out = recsvc.recording_out(db, rec)
    if call is not None:
        out["consent"] = recsvc.consent_status(db, call)
    record_audit(
        db, action="recording.viewed", actor_user_id=actor.id,
        entity_type="session_recording", entity_id=str(rec.id), detail={},
    )
    return out


@router.get("/{recording_id}/access-log")
def access_log(
    recording_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> list[dict]:
    rec = db.get(SessionRecording, recording_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="ضبط یافت نشد")
    call = db.get(CallSession, rec.call_id)
    is_party = call is not None and actor.id in (call.caller_id, call.callee_id)
    if not is_party:
        case = db.get(Case, rec.case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="پرونده یافت نشد")
        _clinical_case(db, actor, case)
    rows = db.scalars(
        select(AuditEvent)
        .where(AuditEvent.entity_type == "session_recording", AuditEvent.entity_id == str(rec.id))
        .order_by(AuditEvent.created_at.desc())
        .limit(50)
    ).all()
    return [
        {
            "action": e.action,
            "actor_user_id": str(e.actor_user_id) if e.actor_user_id else None,
            "result": e.result,
            "ip": e.ip,
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in rows
    ]


# ============================================================ متن جلسه (۵-۳/۵-۴)
def _clinical_transcript(db: Session, transcript_id, actor) -> SessionTranscript:
    tr = db.get(SessionTranscript, transcript_id)
    if tr is None:
        raise HTTPException(status_code=404, detail="متن جلسه یافت نشد")
    case = db.get(Case, tr.case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    _clinical_case(db, actor, case)
    return tr


def _transcript_out(tr: SessionTranscript) -> dict:
    return {
        "id": str(tr.id),
        "case_id": str(tr.case_id),
        "recording_id": str(tr.recording_id) if tr.recording_id else None,
        "status": tr.status,
        "language": tr.language,
        "full_text": tr.full_text,
        "segments": tr.segments or [],
        "engine": tr.engine,
        "engine_meta": tr.engine_meta,
        "approved_by": str(tr.approved_by) if tr.approved_by else None,
        "approved_at": tr.approved_at.isoformat() if tr.approved_at else None,
        "edited_at": tr.edited_at.isoformat() if tr.edited_at else None,
        "created_at": tr.created_at.isoformat() if tr.created_at else None,
    }


@router.get("/transcripts/{transcript_id}")
def get_transcript(
    transcript_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    tr = _clinical_transcript(db, transcript_id, actor)
    record_audit(
        db, action="transcript.viewed", actor_user_id=actor.id,
        entity_type="session_transcript", entity_id=str(tr.id), detail={"status": tr.status},
    )
    return _transcript_out(tr)


@router.put("/transcripts/{transcript_id}")
def edit_transcript(
    transcript_id: uuid.UUID,
    payload: dict,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    tr = _clinical_transcript(db, transcript_id, actor)
    if tr.status == "approved":
        raise HTTPException(status_code=409, detail="متن تأییدشده قابل ویرایش نیست")
    if "full_text" in payload:
        tr.full_text = (payload.get("full_text") or "").strip() or None
    if "segments" in payload and isinstance(payload.get("segments"), list):
        segs = []
        for seg in payload["segments"][:500]:
            if not isinstance(seg, dict):
                continue
            segs.append({
                "start_ms": int(seg.get("start_ms") or 0),
                "end_ms": int(seg.get("end_ms") or 0),
                "speaker": seg.get("speaker"),
                "text": str(seg.get("text") or "")[:2000],
            })
        tr.segments = segs
    tr.edited_at = tr.updated_at
    if payload.get("submit"):
        tr.status = "pending_review"
    db.commit()
    record_audit(
        db, action="transcript.edited", actor_user_id=actor.id,
        entity_type="session_transcript", entity_id=str(tr.id),
        detail={"submit": bool(payload.get("submit"))},
    )
    return _transcript_out(tr)


@router.post("/transcripts/{transcript_id}/approve")
def approve_transcript(
    transcript_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    tr = _clinical_transcript(db, transcript_id, actor)
    if tr.status == "approved":
        raise HTTPException(status_code=409, detail="این متن قبلاً تأیید شده است")
    if not (tr.full_text or tr.segments):
        raise HTTPException(status_code=422, detail="متن خالی قابل تأیید نیست")
    tr.status = "approved"
    tr.approved_by = actor.id
    from datetime import datetime, timezone

    tr.approved_at = datetime.now(timezone.utc)
    db.commit()
    record_audit(
        db, action="transcript.approved", actor_user_id=actor.id,
        entity_type="session_transcript", entity_id=str(tr.id), detail={},
    )
    return _transcript_out(tr)


# ============================================================ پروندهٔ یکپارچه (بخش ششم)
@router.get("/case/{case_id}/dossier")
def case_dossier(
    case_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    _clinical_case(db, actor, case)

    applicant = db.get(Applicant, case.applicant_id) if case.applicant_id else None
    counselor = db.get(Counselor, case.primary_counselor_id) if case.primary_counselor_id else None

    sessions_rows = db.scalars(
        select(CaseSession).where(CaseSession.case_id == case.id).order_by(CaseSession.occurred_at.desc())
    ).all()
    notes = {
        n.session_id: n
        for n in db.scalars(
            select(SessionNoteRevision).where(SessionNoteRevision.session_id.in_([s.id for s in sessions_rows] or [uuid.uuid4()]))
            .order_by(SessionNoteRevision.version.desc())
        ).all()
    }
    recordings = db.scalars(
        select(SessionRecording).where(SessionRecording.case_id == case.id).order_by(SessionRecording.started_at.desc())
    ).all()
    transcripts = db.scalars(
        select(SessionTranscript).where(SessionTranscript.case_id == case.id)
    ).all()
    tr_by_recording = {t.recording_id: t for t in transcripts if t.recording_id}
    attempts = db.scalars(
        select(PsychAttempt, PsychTest)
        .join(PsychTest, PsychTest.id == PsychAttempt.test_id)
        .where(PsychAttempt.case_id == case.id)
        .order_by(PsychAttempt.created_at.desc())
    ).all()

    rec_by_appt: dict = {}
    for r in recordings:
        if r.appointment_id and r.appointment_id not in rec_by_appt:
            rec_by_appt[r.appointment_id] = r

    def appt_of_session(s: CaseSession):
        return s.appointment_id

    session_items = []
    for s in sessions_rows:
        note = notes.get(s.id)
        content = (note.content or {}) if note is not None else {}
        rec = rec_by_appt.get(appt_of_session(s))
        tr = tr_by_recording.get(rec.id) if rec is not None else None
        session_items.append({
            "session_id": str(s.id),
            "session_number": s.session_number,
            "occurred_at": s.occurred_at.isoformat() if s.occurred_at else None,
            "appointment_id": str(s.appointment_id) if s.appointment_id else None,
            "note_status": note.status if note is not None else None,
            "note": {k: content.get(k) for k in NOTE_FIELDS},
            "recording": recsvc.recording_out(db, rec) if rec is not None else None,
            "transcript": {
                "id": str(tr.id), "status": tr.status, "engine": tr.engine,
            } if tr is not None else None,
        })

    history = db.scalars(
        select(AuditEvent)
        .where(AuditEvent.entity_type == "case", AuditEvent.entity_id == str(case.id))
        .order_by(AuditEvent.created_at.desc())
        .limit(30)
    ).all()

    record_audit(
        db, action="case.dossier_viewed", actor_user_id=actor.id,
        entity_type="case", entity_id=str(case.id),
        detail={"sessions": len(session_items), "recordings": len(recordings)},
    )
    return {
        "case": {
            "id": str(case.id),
            "case_number": getattr(case, "case_number", None),
            "status": case.status,
            "applicant_name": (f"{applicant.first_name} {applicant.last_name}".strip() if applicant else None),
            "primary_counselor": (
                f"{counselor.first_name} {counselor.last_name}".strip() if counselor else None
            ),
        },
        "sessions": session_items,
        "recordings": [recsvc.recording_out(db, r) for r in recordings],
        "psych_attempts": [
            {
                "attempt_id": str(a.id),
                "test_title": t.title,
                "score": float(a.score or 0),
                "interpretation_label": a.interpretation_label,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a, t in attempts
        ],
        "change_history": [
            {
                "action": e.action,
                "actor_user_id": str(e.actor_user_id) if e.actor_user_id else None,
                "created_at": e.created_at.isoformat() if e.created_at else None,
                "detail": e.detail,
            }
            for e in history
        ],
    }
