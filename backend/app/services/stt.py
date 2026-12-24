# -*- coding: utf-8 -*-
"""فاز ۱۳۷ — بخش ۵ سند اجرایی: خط‌لولهٔ تبدیل گفتار به متن فارسی.

- پروایدرها: log (پیش‌فرض — بدون موتور بیرونی، متن خالی پیش‌نویس) |
  whisper_api (endpoint سازگار OpenAI با STT_API_KEY، پاسخ verbose_json برای
  زمان‌بندی قطعات) | whisper_local (CLI نصب‌شده whisper روی سرور).
- همهٔ پروایدرها fail-soft هستند: خطای موتور → متن خالی draft با engine_meta
  شامل دلیل؛ هیچ مکالمه‌ای به بیرون نمی‌رود مگر با پیکربندی صریح کارفرما.
- خروجی هرگز «متن قطعی پرونده» نیست: status=draft تا تأیید مشاور (۵-۳).
- idempotent: برای هر ضبط فقط یک ترنسکریپت؛ اجرای مکرر job مضاعف نمی‌سازد.
- تفکیک گوینده (مشاور/مراجع) در حد توان موتور: whisper گوینده نمی‌دهد؛
  segments بدون speaker ثبت و پس از ویرایش مشاور تکمیل می‌شود.
"""
import json
import os
import subprocess
import tempfile
import urllib.error
import urllib.request
import uuid as uuid_mod

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.file import StoredFile
from app.models.recording import SessionRecording, SessionTranscript
from app.services import object_storage as objstore

ENGINES = ("log", "whisper_api", "whisper_local")


def configured_engine(s=None) -> str:
    s = s or get_settings()
    provider = (s.stt_provider or "log").strip().lower()
    return provider if provider in ENGINES else "log"


def engine_status(s=None) -> dict:
    s = s or get_settings()
    provider = configured_engine(s)
    ready = provider == "log" or (provider == "whisper_api" and bool(s.stt_api_key and s.stt_api_base))
    if provider == "whisper_local":
        ready = _which_whisper() is not None
    return {"provider": provider, "ready": ready}


def _which_whisper() -> str | None:
    from shutil import which

    return which("whisper")


# ---------------------------------------------------------------- پروایدرها
def _transcribe_whisper_api(db: Session, sf: StoredFile, s) -> tuple[str, list, dict]:
    """POST multipart به endpoint سازگار OpenAI؛ پاسخ verbose_json با segments."""
    data = objstore.open_bytes(s.upload_dir, sf.storage, sf.storage_key, s)
    boundary = uuid_mod.uuid4().hex
    parts = []
    fields = {
        "model": s.stt_model or "whisper-1",
        "response_format": "verbose_json",
        "language": "fa",
    }
    for name, value in fields.items():
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode()
        )
    parts.append(
        (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"audio.webm\"\r\n"
            "Content-Type: application/octet-stream\r\n\r\n"
        ).encode()
    )
    parts.append(data)
    parts.append(f"\r\n--{boundary}--\r\n".encode())
    body = b"".join(parts)
    req = urllib.request.Request(
        (s.stt_api_base or "").rstrip("/") + "/audio/transcriptions",
        data=body,
        headers={
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "Authorization": f"Bearer {s.stt_api_key}",
        },
    )
    with urllib.request.urlopen(req, timeout=180) as resp:  # noqa: S310 — آدرس از پیکربندی کارفرما
        payload = json.loads(resp.read().decode("utf-8"))
    segments = [
        {
            "start_ms": int((seg.get("start") or 0) * 1000),
            "end_ms": int((seg.get("end") or 0) * 1000),
            "speaker": None,
            "text": (seg.get("text") or "").strip(),
        }
        for seg in (payload.get("segments") or [])
    ]
    return (payload.get("text") or "").strip(), segments, {"model": s.stt_model, "duration": payload.get("duration")}


def _transcribe_whisper_local(db: Session, sf: StoredFile, s) -> tuple[str, list, dict]:
    """CLI رسمی whisper اگر نصب باشد؛ خروجی json در پوشهٔ موقت خوانده می‌شود."""
    exe = _which_whisper()
    if exe is None:
        raise RuntimeError("whisper CLI نصب نیست")
    data = objstore.open_bytes(s.upload_dir, sf.storage, sf.storage_key, s)
    with tempfile.TemporaryDirectory(prefix="rosepsy-stt-") as tmp:
        src = os.path.join(tmp, "audio.webm")
        with open(src, "wb") as fh:
            fh.write(data)
        proc = subprocess.run(  # noqa: S603 — مسیر موتور از پیکربندی سرور
            [exe, src, "--model", s.stt_model or "small", "--language", "fa",
             "--task", "transcribe", "--output_format", "json", "--output_dir", tmp],
            capture_output=True, timeout=600, check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError("whisper CLI خطا داد: " + proc.stderr.decode(errors="ignore")[:200])
        out_path = os.path.join(tmp, "audio.json")
        with open(out_path, encoding="utf-8") as fh:
            payload = json.load(fh)
    segments = [
        {
            "start_ms": int((seg.get("start") or 0) * 1000),
            "end_ms": int((seg.get("end") or 0) * 1000),
            "speaker": None,
            "text": (seg.get("text") or "").strip(),
        }
        for seg in (payload.get("segments") or [])
    ]
    return (payload.get("text") or "").strip(), segments, {"model": s.stt_model}


def _transcribe_log(db: Session, sf: StoredFile, s) -> tuple[str, list, dict]:
    return "", [], {"note": "موتور STT پیکربندی نشده — متن پس از ویرایش دستی مشاور ثبت می‌شود"}


# ---------------------------------------------------------------- نقطهٔ ورود
def transcribe_recording(db: Session, rec: SessionRecording, actor=None) -> SessionTranscript:
    """ساخت/به‌روزرسانی ترنسکریپت یک ضبط — idempotent (یک ردیف برای هر ضبط)."""
    s = get_settings()
    existing = db.scalars(
        select(SessionTranscript).where(SessionTranscript.recording_id == rec.id)
    ).first()
    if existing is not None and existing.engine not in (None, "log"):
        return existing  # قبلاً با موتور واقعی انجام شده
    if rec.file_id is None:
        raise ValueError("فایل ضبط نهایی نشده است")
    sf = db.get(StoredFile, rec.file_id)
    if sf is None:
        raise ValueError("فایل ضبط یافت نشد")
    provider = configured_engine(s)
    try:
        if provider == "whisper_api":
            full_text, segments, meta = _transcribe_whisper_api(db, sf, s)
        elif provider == "whisper_local":
            full_text, segments, meta = _transcribe_whisper_local(db, sf, s)
        else:
            full_text, segments, meta = _transcribe_log(db, sf, s)
        meta["engine_status"] = "ok"
    except Exception as exc:  # noqa: BLE001 — فالبک مطمئن به پیش‌نویس خالی
        full_text, segments = "", []
        meta = {"engine_status": "fallback_log", "error": str(exc)[:300]}
        provider = "log"
    if existing is None:
        tr = SessionTranscript(
            case_id=rec.case_id,
            appointment_id=rec.appointment_id,
            recording_id=rec.id,
            call_id=rec.call_id,
            language="fa",
            status="draft",
            full_text=full_text or None,
            segments=segments or [],
            engine=provider,
            engine_meta=meta,
            created_by=actor.id if actor is not None else None,
        )
        db.add(tr)
    else:
        tr = existing
        tr.full_text = full_text or tr.full_text
        tr.segments = segments or tr.segments
        tr.engine = provider
        tr.engine_meta = meta
    db.commit()
    return tr


def transcribe_pending(db: Session) -> int:
    """Job: ترنسکریپت ضبط‌های نهایی‌شدهٔ بدون ترنسکریپت واقعی."""
    settings = get_settings()
    if configured_engine(settings) == "log":
        return 0  # بدون موتور، job کاری نمی‌کند (شفاف)
    rows = db.scalars(
        select(SessionRecording).where(SessionRecording.status == "completed")
    ).all()
    count = 0
    for rec in rows:
        existing = db.scalars(
            select(SessionTranscript).where(SessionTranscript.recording_id == rec.id)
        ).first()
        if existing is not None and existing.engine not in (None, "log"):
            continue
        try:
            transcribe_recording(db, rec)
            count += 1
        except Exception:  # noqa: BLE001 — ضبط بعدی را نبند
            continue
    return count
