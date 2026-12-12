# -*- coding: utf-8 -*-
r"""فاز ۱۳۲ — پُرکردن اولیهٔ کارتابل رزپرو از دادهٔ موجود رز دکتر (idempotent).

اجرا روی سرور:
  cd C:\rosepsy\app\backend
  C:\rosepsy\runtime\venv\Scripts\python.exe scripts\sync_rosepro_backfill.py

پیش‌نیاز: سرویس کارتابل رزپرو فعال باشد (پورت 8086) و ROSEPRO_SYNC_TOKEN
در دو سامانه یکسان باشد. اجرای مکرر امن است — مدارک تکراری بروزرسانی می‌شوند.
"""
import os
import sys
from pathlib import Path

# قابل اجرا از هر مسیری: import پکیج app + مبنای .env و پوشهٔ uploads همیشه backend/
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))
os.chdir(BACKEND_DIR)

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.catalog import CounselorCredential, CredentialVerificationStatus
from app.models.people import Counselor
from app.services import rosepro_sync


def main() -> int:
    with SessionLocal() as db:
        counselors = db.scalars(select(Counselor).order_by(Counselor.id)).all()
        print(f"مشاوران: {len(counselors)}")
        p_ok = p_err = c_ok = c_err = 0
        skipped = 0
        for c in counselors:
            if not (c.national_id or "").strip():
                skipped += 1
                print(f"[بدون کد ملی] {c.first_name or ''} {c.last_name or ''}: "
                      "رد شد — تا وقتی کد ملی در پروندهٔ مشاور ثبت نشود همگام‌سازی ممکن نیست")
                continue
            if c.photo_path:
                ok, msg = rosepro_sync.sync_photo(c)
                p_ok += 1 if ok else 0
                p_err += 0 if ok else 1
                print(f"[عکس] {c.national_id} {c.first_name or ''} {c.last_name or ''}: "
                      f"{'OK' if ok else 'خطا — ' + msg}")
            creds = db.scalars(
                select(CounselorCredential).where(CounselorCredential.counselor_id == c.id)
            ).all()
            for cred in creds:
                if cred.verification_status == CredentialVerificationStatus.APPROVED:
                    status = rosepro_sync.STATUS_APPROVED
                elif cred.verification_status == CredentialVerificationStatus.REJECTED:
                    status = rosepro_sync.STATUS_REJECTED
                else:
                    status = rosepro_sync.STATUS_PENDING
                ok, msg = rosepro_sync.sync_credential(c, cred, status)
                c_ok += 1 if ok else 0
                c_err += 0 if ok else 1
                print(f"[مدرک] {c.national_id} {cred.kind} ({status}): "
                      f"{'OK' if ok else 'خطا — ' + msg}")
        print("-" * 40)
        print(f"عکس: {p_ok} موفق، {p_err} خطا | مدارک: {c_ok} موفق، {c_err} خطا"
              + (f" | بدون کد ملی: {skipped} رد" if skipped else ""))
        print("مدرک بدون فایل ثبت‌شده به‌عنوان خطا شمرده نمی‌شود مگر فایل یافت نشود.")
        return 0


if __name__ == "__main__":
    sys.exit(main())
