# -*- coding: utf-8 -*-
r"""فاز ۱۱۹ — P1-01: job زمان‌بندی‌شدهٔ نوبت‌ها (یادآوری + پمپ صندوق).

روی سرور با Task Scheduler اجرا می‌شود:
  C:\rosepsy\runtime\venv\Scripts\python.exe C:\rosepsy\app\backend\run_appointment_jobs.py
اجرای تکراری idempotent است (یادآوری با dedup؛ پمپ صندوق فقط صف‌های pending را می‌کشد).
(docstring خام: مسیرهای ویندوز در متن، از ارور escape در آغاز جلوگیری می‌کند)
"""
import sys

sys.path.insert(0, __file__.rsplit("\\", 1)[0] if "\\" in __file__ else ".")

from app.db.session import SessionLocal  # noqa: E402
from app.services.appointment_notify import pump_outboxes, send_due_reminders  # noqa: E402


def main() -> int:
    db = SessionLocal()
    try:
        sent = send_due_reminders(db)
        pumped = pump_outboxes(db)
        # فاز ۱۳۷ — بخش ۴/۵: نگهداری ضبط‌ها + ترنسکریپت ضبط‌های نهایی‌شده
        from app.services.recording_service import purge_expired  # noqa: E402
        from app.services.stt import transcribe_pending  # noqa: E402

        purged = purge_expired(db)
        transcribed = transcribe_pending(db)
        print(
            f"[appointment-jobs] reminders_sent={sent} outbox={pumped} "
            f"recordings_purged={purged} transcripts_made={transcribed}"
        )
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
