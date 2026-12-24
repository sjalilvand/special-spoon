# -*- coding: utf-8 -*-
"""فاز ۱۳۷ — سرویس ضبط جلسات: دروازهٔ رضایت، چرخهٔ ضبط، ذخیرهٔ امن و نگهداری.

- دروازه (۴-۱): شروع ضبط فقط با «granted» آخرین تصمیم هر دو طرف تماس.
- فایل نهایی با آداپتور ADR-04 (local | S3/MinIO با فالبک fail-soft) ذخیره
  و به‌صورت StoredFile با sensitivity=confidential ثبت می‌شود؛ دانلود فقط
  از مسیر بلیت HMAC کوتاه‌مدت موجود (files.py) و با audit انجام می‌شود.
- chunks در پوشهٔ موقت داخل volume ضمیمه می‌شوند؛ قطع اینترنت → وضعیت
  interrupted (بدون فایل تکراری) و finalize فقط یک‌بار ممکن است.
- نگهداری: purge_expired فایلِ گذشته از retention را حذف و expired می‌زند.
"""
import hashlib
import os
import uuid as uuid_mod
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.appointment import Appointment
from app.models.case import Case
from app.models.consent import ConsentVersion
from app.models.file import FileScan, StoredFile
from app.models.forms import CallSession
from app.models.people import Counselor
from app.models.recording import CONSENT_PARTY_ROLES, RecordingConsent, SessionRecording, SessionTranscript
from app.services import av_scan, file_storage as fs
from app.services import object_storage as objstore
from app.services.audit import record_audit

STAGING_PREFIX = "__recording_tmp"


def _now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------- رضایت‌نامه
def active_consent_version(db: Session) -> ConsentVersion | None:
    return db.scalars(
        select(ConsentVersion)
        .where(ConsentVersion.kind == "recording", ConsentVersion.is_active.is_(True))
        .order_by(ConsentVersion.version.desc())
    ).first()


def consent_text(db: Session) -> dict:
    cv = active_consent_version(db)
    if cv is None:
        return {"version_id": None, "version": None, "title": None, "body": None}
    return {"version_id": str(cv.id), "version": cv.version, "title": cv.title, "body": cv.body}


def party_role(db: Session, call: CallSession, user_id) -> str:
    """نقش طرف ضبط بر اساس تخصیص جاری پرونده؛ خارج از آن client."""
    appt = db.scalars(
        select(Appointment).where(Appointment.chat_conversation_id == call.conversation_id)
        .order_by(Appointment.scheduled_at.desc())
    ).first()
    if appt is not None:
        c = db.get(Counselor, appt.counselor_id)
        if c is not None and c.user_id == user_id:
            return "counselor"
    return "client"


def latest_decisions(db: Session, call: CallSession) -> dict:
    """آخرین تصمیم هر طرف تماس — ملاک دروازهٔ ضبط."""
    rows = db.scalars(
        select(RecordingConsent)
        .where(RecordingConsent.call_id == call.id)
        .order_by(RecordingConsent.decided_at.desc(), RecordingConsent.created_at.desc())
    ).all()
    out: dict = {}
    for row in rows:
        if row.party_user_id not in out:
            out[row.party_user_id] = row
    return out


def record_decision(
    db: Session, call: CallSession, party_user_id, decision: str, ip: str | None = None
) -> RecordingConsent:
    """ثبت append-only تصمیم رضایت با اسنپ‌شات متن نسخهٔ فعال."""
    if decision not in ("granted", "refused", "revoked"):
        raise ValueError("decision نامعتبر است")
    cv = active_consent_version(db)
    role = party_role(db, call, party_user_id)
    if role not in CONSENT_PARTY_ROLES:
        role = "client"
    rec = RecordingConsent(
        call_id=call.id,
        conversation_id=call.conversation_id,
        appointment_id=_appointment_of(db, call).id if _appointment_of(db, call) else None,
        case_id=_case_of(db, call).id if _case_of(db, call) else None,
        party_user_id=party_user_id,
        party_role=role,
        decision=decision,
        consent_version_id=cv.id if cv is not None else None,
        text_snapshot=cv.body if cv is not None else None,
        decided_at=_now(),
        ip=ip,
    )
    db.add(rec)
    db.commit()
    return rec


def consent_status(db: Session, call: CallSession) -> dict:
    """وضعیت رضایت طرفین + مجاز بودن شروع ضبط (به همراه بلاک‌کننده‌ها)."""
    decisions = latest_decisions(db, call)
    parties = sorted({call.caller_id, call.callee_id})
    rows, blockers = [], []
    for pid in parties:
        row = decisions.get(pid)
        decision = row.decision if row is not None else "pending"
        rows.append(
            {
                "user_id": str(pid),
                "party_role": row.party_role if row is not None else party_role(db, call, pid),
                "decision": decision,
                "decided_at": row.decided_at.isoformat() if row is not None else None,
            }
        )
        if decision != "granted":
            label = "بدون پاسخ" if decision == "pending" else "رد/لغو رضایت"
            blockers.append(f"{label}: {pid}")
    return {"parties": rows, "can_record": not blockers, "blockers": blockers}


# ---------------------------------------------------------------- مشتقات پرونده
def _appointment_of(db: Session, call: CallSession) -> Appointment | None:
    if call.conversation_id is None:
        return None
    return db.scalars(
        select(Appointment)
        .where(Appointment.chat_conversation_id == call.conversation_id)
        .order_by(Appointment.scheduled_at.desc())
    ).first()


def _case_of(db: Session, call: CallSession) -> Case | None:
    appt = _appointment_of(db, call)
    if appt is not None and appt.case_id:
        return db.get(Case, appt.case_id)
    return None


# ---------------------------------------------------------------- چرخهٔ ضبط
def start_recording(db: Session, call: CallSession, media: str, actor, ip: str | None = None) -> SessionRecording:
    settings = get_settings()
    if not settings.recording_enabled:
        raise PermissionError("ضبط جلسه در پیکربندی سامانه غیرفعال است")
    if media not in ("audio", "video"):
        raise ValueError("نوع ضبط نامعتبر است")
    if call.status != "ongoing":
        raise ValueError("ضبط فقط در تماس در جریان مجاز است")
    case = _case_of(db, call)
    if case is None:
        raise ValueError("ضبط فقط برای جلسات متصل به پروندهٔ مشاوره مجاز است")
    status = consent_status(db, call)
    if not status["can_record"]:
        raise PermissionError("رضایت معتبر همهٔ طرفین برای ضبط وجود ندارد")
    existing = db.scalars(
        select(SessionRecording).where(
            SessionRecording.call_id == call.id,
            SessionRecording.status.in_(("recording",)),
        )
    ).first()
    if existing is not None:
        raise ValueError("یک ضبط فعال برای این تماس وجود دارد")
    appt = _appointment_of(db, call)
    rec = SessionRecording(
        case_id=case.id,
        appointment_id=appt.id if appt is not None else None,
        call_id=call.id,
        conversation_id=call.conversation_id,
        media=media,
        status="recording",
        started_by=actor.id,
        started_at=_now(),
        retention_until=_now() + timedelta(days=settings.recording_retention_days),
    )
    db.add(rec)
    db.commit()
    record_audit(
        db, action="recording.started", actor_user_id=actor.id,
        entity_type="session_recording", entity_id=str(rec.id),
        detail={"call": str(call.id), "case": str(case.id), "media": media}, ip=ip,
    )
    return rec


def _staging_path(rec: SessionRecording) -> str:
    settings = get_settings()
    return os.path.join(
        fs.ensure_upload_dir(settings.upload_dir), STAGING_PREFIX, f"{rec.id}.webm"
    )


def append_chunk(db: Session, rec: SessionRecording, data: bytes, actor) -> dict:
    settings = get_settings()
    if actor.id not in _party_ids(db, rec):
        raise PermissionError("فقط طرفین تماس می‌توانند بخش ضبط بفرستند")
    if rec.status != "recording":
        raise ValueError("این ضبط در جریان نیست")
    if len(data) == 0:
        raise ValueError("بخش خالی است")
    if len(data) > settings.recording_chunk_mb * 1024 * 1024:
        raise ValueError(f"حجم بخش بیش از سقف {settings.recording_chunk_mb} مگابایت است")
    elapsed = (_now() - rec.started_at.replace(tzinfo=timezone.utc)).total_seconds() if rec.started_at.tzinfo else (_now() - rec.started_at).total_seconds()
    if elapsed > settings.recording_max_minutes * 60:
        raise ValueError("مدت ضبط از سقف مجاز گذشته است")
    path = _staging_path(rec)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "ab") as fh:
        fh.write(data)
    rec.chunk_count = (rec.chunk_count or 0) + 1
    rec.size_bytes = (rec.size_bytes or 0) + len(data)
    db.commit()
    return {"chunk_count": rec.chunk_count, "size_bytes": rec.size_bytes}


def stop_recording(db: Session, rec: SessionRecording, actor, reason: str, *, status: str = "completed") -> None:
    if rec.status != "recording":
        raise ValueError("این ضبط در جریان نیست")
    rec.stopped_at = _now()
    if rec.started_at.tzinfo:
        started = rec.started_at
    else:
        started = rec.started_at.replace(tzinfo=timezone.utc)
    rec.duration_sec = max(0, int((rec.stopped_at - started).total_seconds()))
    rec.status = status
    rec.stop_reason = reason[:200]
    db.commit()
    record_audit(
        db, action="recording.stopped", actor_user_id=actor.id,
        entity_type="session_recording", entity_id=str(rec.id),
        detail={"status": status, "reason": reason},
    )


def discard_recording(db: Session, rec: SessionRecording, actor) -> None:
    """دورانداختن ضبط در جریان یا کامل‌نشده — پاک‌سازی staging."""
    path = _staging_path(rec)
    if os.path.exists(path):
        os.remove(path)
    rec.status = "discarded"
    rec.stopped_at = _now()
    db.commit()
    record_audit(
        db, action="recording.discarded", actor_user_id=actor.id,
        entity_type="session_recording", entity_id=str(rec.id), detail={},
    )


def finalize_recording(db: Session, rec: SessionRecording, actor) -> dict:
    """تبدیل staging به StoredFile امن (بلیت‌خور) + ثبت اسکن و audit."""
    settings = get_settings()
    if rec.status != "recording":
        raise ValueError("این ضبط در وضعیت نهایی‌سازی نیست")
    if rec.file_id is not None:
        raise ValueError("این ضبط قبلاً نهایی شده است")
    path = _staging_path(rec)
    if not os.path.exists(path):
        raise ValueError("فایل موقت ضبط یافت نشد (قطع ارتباط پیش از آپلود؟)")
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) == 0:
        raise ValueError("محتوای ضبط خالی است")
    final_key = f"{_now():%Y/%m}/{uuid_mod.uuid4().hex}"
    provider, _fallback = objstore.store_at_key(data, final_key, settings)
    sha = hashlib.sha256(data).hexdigest()
    mime = rec.mime or "audio/webm"
    scan = av_scan.scan_bytes(f"session-{rec.id}.webm", mime, data, ["audio/webm", "audio/ogg", "video/webm"])
    sf = StoredFile(
        case_id=rec.case_id,
        uploaded_by=actor.id,
        context="session_recording",
        original_name=f"session-{rec.id}.webm",
        mime=mime,
        size_bytes=len(data),
        sha256=sha,
        storage_key=final_key,
        storage=provider,
        sensitivity="confidential",
        scan_status=scan.status,
    )
    db.add(sf)
    db.flush()
    db.add(FileScan(file_id=sf.id, status=scan.status, detail=scan.detail, scanner=scan.scanner))
    rec.file_id = sf.id
    rec.storage_key = final_key
    rec.storage = provider
    rec.sha256 = sha
    rec.status = "completed"
    rec.stopped_at = rec.stopped_at or _now()
    if not rec.duration_sec and rec.started_at:
        started = rec.started_at if rec.started_at.tzinfo else rec.started_at.replace(tzinfo=timezone.utc)
        rec.duration_sec = max(0, int((_now() - started).total_seconds()))
    db.commit()
    try:
        os.remove(path)
    except OSError:
        pass
    record_audit(
        db, action="recording.finalized", actor_user_id=actor.id,
        entity_type="session_recording", entity_id=str(rec.id),
        detail={"file": str(sf.id), "provider": provider, "size": len(data)},
    )
    return {"file_id": str(sf.id), "provider": provider, "size_bytes": len(data), "sha256": sha}


def _party_ids(db: Session, rec: SessionRecording) -> set:
    call = db.get(CallSession, rec.call_id)
    return {call.caller_id, call.callee_id} if call else set()


def revoke_during_recording(db: Session, call: CallSession, party_user_id, ip: str | None = None) -> RecordingConsent | None:
    """لغو رضایت در حین جلسه — ضبط فعال بلافاصله متوقف و علامت می‌خورد."""
    consent = record_decision(db, call, party_user_id, "revoked", ip=ip)
    rec = db.scalars(
        select(SessionRecording).where(
            SessionRecording.call_id == call.id, SessionRecording.status == "recording"
        )
    ).first()
    if rec is not None:
        stop_recording(db, rec, type("A", (), {"id": party_user_id})(), "لغو رضایت یکی از طرفین", status="interrupted")
        return consent
    return consent


def purge_expired(db: Session) -> int:
    """حذف امن فایل‌های گذشته از دورهٔ نگهداری (بخش ۴-۳ — سیاست نگهداری)."""
    settings = get_settings()
    now = _now()
    rows = db.scalars(
        select(SessionRecording).where(
            SessionRecording.status.in_(("completed", "interrupted")),
            SessionRecording.retention_until.isnot(None),
            SessionRecording.retention_until <= now,
        )
    ).all()
    count = 0
    for rec in rows:
        if rec.storage_key:
            try:
                objstore.remove(settings.upload_dir, rec.storage or "local", rec.storage_key)
            except Exception:  # noqa: BLE001 — حذف نباید job را بشکند
                pass
        rec.status = "expired"
        rec.stop_reason = (rec.stop_reason or "") + " | حذف خودکار پس از دورهٔ نگهداری"
        count += 1
    if count:
        db.commit()
        for rec in rows:
            record_audit(
                db, action="recording.expired_purged", actor_user_id=None,
                entity_type="session_recording", entity_id=str(rec.id),
                detail={"retention_days": settings.recording_retention_days},
            )
    return count


def recording_out(db: Session, rec: SessionRecording) -> dict:
    tr = db.scalars(
        select(SessionTranscript).where(SessionTranscript.recording_id == rec.id)
    ).first()
    return {
        "id": str(rec.id),
        "case_id": str(rec.case_id),
        "appointment_id": str(rec.appointment_id) if rec.appointment_id else None,
        "call_id": str(rec.call_id),
        "conversation_id": str(rec.conversation_id) if rec.conversation_id else None,
        "media": rec.media,
        "status": rec.status,
        "started_at": rec.started_at.isoformat() if rec.started_at else None,
        "stopped_at": rec.stopped_at.isoformat() if rec.stopped_at else None,
        "duration_sec": rec.duration_sec,
        "size_bytes": rec.size_bytes,
        "chunk_count": rec.chunk_count,
        "mime": rec.mime,
        "file_id": str(rec.file_id) if rec.file_id else None,
        "retention_until": rec.retention_until.isoformat() if rec.retention_until else None,
        "stop_reason": rec.stop_reason,
        "transcript_id": str(tr.id) if tr is not None else None,
        "transcript_status": tr.status if tr is not None else None,
    }
