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
from app.services.rosepro_import import fetch_export, import_export  # noqa: E402


def main() -> int:
    payload, msg = fetch_export()
    if payload is None:
        print(json.dumps({"ok": False, "error": msg}, ensure_ascii=False))
        return 1
    db = SessionLocal()
    try:
        summary = import_export(db, payload)
    finally:
        db.close()
    print(json.dumps({"ok": True, "count": payload.get("count"), **summary},
                     ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
