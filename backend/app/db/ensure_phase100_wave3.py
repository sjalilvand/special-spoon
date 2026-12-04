"""فاز ۱۰۰ موج ۳ — همگام‌سازی ماتریس منو برای «تأیید متخصص نتیجهٔ آزمون».

TEST-003 سند: مشاور/ناظر علمی باید بتوانند نتیجهٔ آزمون را تأیید یا رد کنند
(POST /psych-attempts/{id}/specialist-review). این عملیات در گیت ماتریس
«ویرایش» می‌خواهد؛ seed پیش‌فرض قبلی برای این دو نقش «خواندن» بود.

قاعدهٔ همگام‌سازی (محافظه‌کارانه):
- فقط ردیف‌های سطح پایین‌تر (read/view) این دو نقش روی همین منو به «edit»
  ارتقا می‌یابند — تنظیم دستی مدیرِ «بدون هیچ ردیفی» (نیاز کامل) دست‌نخورده
  می‌ماند و مدیر می‌تواند بعداً در ماتریس گرافیکی سطوح را عوض کند؛
- idempotent و هیچ‌وقت fatal نیست (همان الگوی ensure_phase71/74).
"""
from __future__ import annotations

import logging

from sqlalchemy import text
from sqlalchemy.engine import Engine

logger = logging.getLogger("rosepsy.schema")

_TARGETS = (
    ("TECHNICAL_SUPERVISOR", "psych-attempts"),
    ("COUNSELOR", "psych-attempts"),
)


def ensure_phase100_wave3_schema(engine: Engine) -> list[str]:
    """ارتقای سطح ماتریس برای تأیید متخصص نتیجه — بازگشت فهرست تغییرات."""
    repaired: list[str] = []
    try:
        with engine.connect() as conn:
            exists = conn.execute(
                text(
                    "SELECT 1 FROM information_schema.tables "
                    "WHERE table_schema = 'public' AND table_name = 'role_menu_permissions'"
                )
            ).first()
            if exists is None:
                return []  # هنوز ماتریس ساخته نشده؛ ensure_phase71 خودش seed می‌کند
            for role_code, menu_key in _TARGETS:
                res = conn.execute(
                    text(
                        "UPDATE role_menu_permissions SET level = 'edit' "
                        "WHERE role_code = :r AND menu_key = :m AND level IN ('read','view')"
                    ),
                    {"r": role_code, "m": menu_key},
                )
                if res.rowcount:
                    repaired.append(f"{role_code}:{menu_key}->edit")
            conn.commit()
    except Exception:  # noqa: BLE001
        logger.exception("phase100-wave3 matrix sync failed (non-fatal)")
        return repaired
    return repaired
