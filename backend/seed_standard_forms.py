"""فاز ۱۰۰ - FORM-002: درج کتابخانهٔ ۱۳ فرم استاندارد مرکز رز (idempotent).

اجرا (در محیط backend): python seed_standard_forms.py
پس از آن، فرم‌ها در پنل «فرم‌ها» با پیشوند کد std- قابل مشاهده‌اند و
مثل هر فرم دیگری می‌توانند تکمیل، کپی یا ویرایش شوند.
"""
import sys

from app.db.session import SessionLocal
from app.services.standard_forms import seed_standard_forms


def main() -> int:
    db = SessionLocal()
    try:
        result = seed_standard_forms(db)
        print(
            f"[OK] فرم‌های استاندارد رز — جدید: {result['created']} | "
            f"همگام‌شده: {result['updated']} | کل: {result['total']}"
        )
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
