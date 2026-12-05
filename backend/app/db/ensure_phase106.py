"""فاز ۱۰۶ — خودترمیم نقش‌های ماتریس ۱۳ نقش در لحظهٔ راه‌اندازی (دفاع برابر
«کدِ جدید / بانکِ قدیم»): اگر مایگریشن ۰۰۵۷ به هر دلیل روی بانک اعمال نشده
باشد، نقش‌های تازهٔ ``ROLE_CODES`` این‌جا idempotent ساخته می‌شوند.

قاعدهٔ seed (مثل فاز ۷۱): ردیف‌های ماتریس منو فقط برای نقش‌هایی درج می‌شود
که «همین الان» ساخته شده‌اند — تنظیم‌های قبلی مدیر در ماتریس گرافیکی هرگز
با ری‌استارت بازنویسی نمی‌شود. هیچ‌وقت fatal نیست.
"""
from __future__ import annotations

import logging

from sqlalchemy import text
from sqlalchemy.engine import Engine

logger = logging.getLogger("rosepsy.schema")

from app.core.menu_registry import MENU_SEED
from app.models.user import ROLE_CODES

# نقش‌های افزوده‌شدهٔ فاز ۱۰۶ — فقط همین‌ها seed ماتریس می‌شوند
NEW_ROLES_106 = (
    "BRANCH_MANAGER",
    "SOCIAL_WORKER",
    "FINANCE_OFFICER",
    "EDUCATION_OFFICER",
    "SUPPORT_OFFICER",
    "ORG_OFFICER",
    "COURSE_INSTRUCTOR",
)


def missing_phase106_roles(conn) -> list[str]:
    """نقش‌های سیستمی که در جدول roles نیستند — خالی یعنی بانک همگام است."""
    existing = {r for (r,) in conn.execute(text("SELECT code FROM roles")).all()}
    return [c for c in ROLE_CODES if c not in existing]


def ensure_phase106_roles(engine: Engine) -> list[str]:
    """ساخت idempotent نقش‌های جاافتاده + ماتریس منوی نقش‌های تازه."""
    with engine.connect() as conn:
        missing = missing_phase106_roles(conn)
        if not missing:
            return []
        inserted: list[str] = []
        for code in missing:
            conn.execute(
                text(
                    "INSERT INTO roles (code, title, data_scope) "
                    "VALUES (:r, :t, 'all') ON CONFLICT (code) DO NOTHING"
                ),
                {"r": code, "t": ROLE_CODES[code]},
            )
            if code in NEW_ROLES_106:
                inserted.append(code)
        for role_code, menu_key, level in MENU_SEED:
            if role_code not in inserted:
                continue
            conn.execute(
                text(
                    "INSERT INTO role_menu_permissions (role_code, menu_key, level) "
                    "VALUES (:r, :m, :l) ON CONFLICT (role_code, menu_key) DO NOTHING"
                ),
                {"r": role_code, "m": menu_key, "l": level},
            )
        conn.commit()
        repaired = [f"roles:{','.join(missing)}"]
        if inserted:
            repaired.append(f"menu-seed:{','.join(inserted)}")
        logger.warning("phase106 self-heal repaired: %s", ", ".join(repaired))
        return repaired
