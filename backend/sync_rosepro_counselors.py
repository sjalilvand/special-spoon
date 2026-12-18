# -*- coding: utf-8 -*-
r"""فاز ۱۳۳ — job زمان‌بندی‌شدهٔ ورود مشاوران/مدارک از کارتابل رزپرو.

روی سرور با Task Scheduler (هر ۵ دقیقه) اجرا می‌شود:
  C:\rosepsy\runtime\venv\Scripts\python.exe C:\rosepsy\app\backend\sync_rosepro_counselors.py
کارتابل روی همان سرور است (http://127.0.0.1:8086/api/sync/counselors-export) و
توکن مشترک از .env خوانده می‌شود (ROSEPRO_SYNC_TOKEN، همان تنظیم پل قبلی).
اجرای تکراری idempotent است؛ خروجی: یک خط JSON خلاصه.
"""
import json
import os
import sys

# مبنای اجرا همیشه backend/ باشد (تسک زمان‌بندی با CWD=System32 اجرا می‌شود
# و قبلاً .env نسبی خوانده نمی‌شد → توکن پیش‌فرض → http 401 در run.log)
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
os.chdir(BACKEND_DIR)
sys.path.insert(0, BACKEND_DIR)

from app.db.session import SessionLocal  # noqa: E402
from app.services.rosepro_import import (  # noqa: E402
    acquire_lock, release_lock, run_import,
)


def main() -> int:
    fd = acquire_lock()
    if fd is None:
        # اجرای قبلی هنوز در جریان است (گذر اول ممکن است چند دقیقه طول بکشد)
        print(json.dumps({"ok": False, "error": "lock: previous import still running"},
                         ensure_ascii=False))
        return 0
    db = SessionLocal()
    try:
        ok, info = run_import(db)
    except Exception as e:  # noqa: BLE001 — خلاصهٔ خطا در run.log می‌ماند
        ok, info = False, {"error": str(e)[:160]}
    finally:
        db.close()
        release_lock(fd)
    print(json.dumps({"ok": ok, **info}, ensure_ascii=False))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
