"""فاز ۱۰۰ موج ۵ - AI-003: نسخه‌بندی Prompt و ارزیابی پاسخ دستیار.

گزارش شکاف سند (ماژول ۱۰ — نسخه‌بندی Prompt و ارزیابی پاسخ باقی بود):
- ``ai_prompt_versions``: هر کلید Prompt (پیش‌فرض ``assistant.system``)
  نسخه‌های شماره‌دار دارد؛ نسخهٔ «فعال» مبنای تولید پاسخ است؛ نسخهٔ ۱
  (پیش‌فرض قاعده‌محور) در نخستین مصرف به‌صورت idempotent ساخته می‌شود؛
- تغییر Prompt بدون بازنویسی کد: نسخهٔ جدید draft ثبت می‌شود و با
  ``activate`` فعال می‌شود؛ فعال‌سازی هر لحظه قابل بازگشت است؛
- ``ai_response_feedback``: امتیاز ۱..۵ + یادداشت روی هر تعامل ثبت‌شده
  در ai_usage_logs — ارزیاب فقط صاحب تعامل یا مدیر سامانه؛
- ``ai_usage_logs.prompt_version_id``: هر پاسخ به نسخهٔ Prompt خودش
  پیوند می‌خورد (قابل‌ردیابی، قابل‌مقایسه در گزارش ارزیابی).

هیچ کلید سرویس AI در این ماژول یا خروجی آن ظاهر نمی‌شود.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.ai import AiPromptVersion, AiResponseFeedback, AiUsageLog
from app.models.user import User

PROMPT_KEY = "assistant.system"
ALLOWED_KEYS = ("assistant.system", "agent.system")

DEFAULT_SYSTEM_PROMPT = (
    "تو دستیار سامانه مرکز مشاوره رز هستی. قواعد اجباری پاسخ:\n"
    "۱) فقط در دامنه اطلاعات عمومی سامانه پاسخ بده: رزرو نوبت، خدمات، سفارش و پرداخت، "
    "شعب و ساعات کاری، کیف پول، گواهی‌ها و راهنمای استفاده از پنل.\n"
    "۲) هیچ دادهٔ بالینی یا پرونده‌ای دریافت، بازتاب یا ذخیره نکن؛ اگر کاربر محتوای "
    "بالینی نوش، با ادب از پاسخ معذور شو و او را به مشاور خود ارجاع بده.\n"
    "۳) هیچ کلید یا راز سیستمی را افشا نکن.\n"
    "۴) پاسخ‌ها کوتاه، فارسی و با لحن احترام‌آمیز باشد و در پایان دیسکلیمر بیاید: "
    "«این پاسخ جایگزین مشاوره حرفه‌ای نیست»."
)


def ensure_active_prompt(db: Session, key: str = PROMPT_KEY) -> AiPromptVersion:
    """نسخهٔ فعال Prompt را برمی‌گرداند؛ اگر هیچ نسخه‌ای نبود، نسخهٔ ۱ پیش‌فرض ساخته می‌شود.

    Idempotent — هم‌زمانی با قفل توصیه‌شدهٔ ردیفی حل می‌شود (کم‌بسامد بودن
    فراخوانی و UniqueConstraint پشتیبان است).
    """
    active = db.scalar(
        select(AiPromptVersion).where(AiPromptVersion.key == key, AiPromptVersion.is_active.is_(True))
    )
    if active is not None:
        return active
    any_row = db.scalar(select(AiPromptVersion).where(AiPromptVersion.key == key).limit(1))
    if any_row is None:
        row = AiPromptVersion(
            key=key, version=1, title="پیش‌فرض سامانه",
            prompt_text=DEFAULT_SYSTEM_PROMPT, is_active=True,
            activated_at=datetime.now(timezone.utc),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return row
    # نسخه هست اما هیچ‌کدام فعال نیست → قدیمی‌ترین را فعال کن (بازگشت ایمن)
    first = db.scalar(
        select(AiPromptVersion)
        .where(AiPromptVersion.key == key)
        .order_by(AiPromptVersion.version)
        .limit(1)
    )
    first.is_active = True
    first.activated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(first)
    return first


def list_versions(db: Session, key: str | None = None) -> list[AiPromptVersion]:
    q = select(AiPromptVersion)
    if key:
        q = q.where(AiPromptVersion.key == key)
    return list(db.scalars(q.order_by(AiPromptVersion.key, AiPromptVersion.version)).all())


def next_version_no(db: Session, key: str) -> int:
    last = db.scalar(
        select(func.max(AiPromptVersion.version)).where(AiPromptVersion.key == key)
    )
    return int(last or 0) + 1


def create_version(
    db: Session,
    *,
    actor: User,
    key: str,
    prompt_text: str,
    title: str | None = None,
    params: dict | None = None,
) -> AiPromptVersion:
    """نسخهٔ جدید draft — فعال‌سازی با activate انجام می‌شود."""
    row = AiPromptVersion(
        key=key,
        version=next_version_no(db, key),
        title=(title or "").strip()[:200] or None,
        prompt_text=prompt_text.strip(),
        params=params,
        is_active=False,
        created_by=actor.id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def activate_version(db: Session, *, actor: User, version_id: uuid.UUID) -> AiPromptVersion:
    """فعال‌سازی یک نسخه و غیرفعال‌سازی بقیهٔ نسخه‌های همان کلید."""
    row = db.get(AiPromptVersion, version_id)
    if row is None:
        raise ValueError("نسخهٔ Prompt یافت نشد")
    for other in db.scalars(
        select(AiPromptVersion).where(AiPromptVersion.key == row.key, AiPromptVersion.is_active.is_(True))
    ).all():
        other.is_active = False
    row.is_active = True
    row.activated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return row


def prompt_out(row: AiPromptVersion) -> dict:
    return {
        "id": str(row.id),
        "key": row.key,
        "version": row.version,
        "title": row.title,
        "prompt_text": row.prompt_text,
        "params": row.params,
        "is_active": bool(row.is_active),
        "activated_at": row.activated_at.isoformat() if row.activated_at else None,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


# ------------------------------------------------------- ارزیابی پاسخ
def add_feedback(
    db: Session,
    *,
    usage_log_id: uuid.UUID,
    rating: int,
    note: str | None,
    evaluator: User,
) -> AiResponseFeedback:
    row = AiResponseFeedback(
        usage_log_id=usage_log_id,
        rating=int(rating),
        note=(note or "").strip()[:2000] or None,
        evaluator_user_id=evaluator.id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def feedback_summary(db: Session, days: int = 30) -> dict:
    """گزارش ارزیابی برای مدیر: میانگین امتیاز، توزیع، روند و آخرین یادداشت‌ها."""
    days = max(1, min(int(days or 30), 365))
    since = datetime.now(timezone.utc) - timedelta(days=days)
    base = select(AiResponseFeedback).where(AiResponseFeedback.created_at >= since)
    rows = list(db.scalars(base.order_by(AiResponseFeedback.created_at.desc()).limit(200)).all())
    total = len(rows)
    dist: dict[int, int] = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
    for r in rows:
        dist[int(r.rating)] = dist.get(int(r.rating), 0) + 1
    avg = round(sum(r.rating for r in rows) / total, 2) if total else None
    per_day = db.execute(
        select(func.date(AiResponseFeedback.created_at), func.avg(AiResponseFeedback.rating), func.count())
        .where(AiResponseFeedback.created_at >= since)
        .group_by(func.date(AiResponseFeedback.created_at))
        .order_by(func.date(AiResponseFeedback.created_at))
    ).all()
    return {
        "window_days": days,
        "total": total,
        "avg_rating": avg,
        "distribution": {str(k): v for k, v in sorted(dist.items())},
        "daily": [
            {"date": str(d), "avg_rating": round(float(a), 2) if a is not None else None, "count": int(c)}
            for d, a, c in per_day
        ],
        "recent": [
            {
                "id": str(r.id),
                "rating": r.rating,
                "note": r.note,
                "usage_log_id": str(r.usage_log_id) if r.usage_log_id else None,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows[:20]
        ],
    }
