"""فاز ۱۰۰ - CHAT-002: سیاست نگهداری و حذف پیام‌های چت — ماژول ۹ سند.

قواعد:
- حذف فقط با اجرای صریح (endpoint کارکنان) یا فراخوانی این سرویس
  انجام می‌شود؛ هیچ چیز «خودسرانه» پاک نمی‌کند.
- پیش‌فرض پیکربندی 0 = نگهداری همیشگی (نگهداری دائمی پیام‌ها مطابق
  نیازمندی فاز ۵۲). مقدار مثبت days = حذف پیام‌های قدیمی‌تر از N روز.
- صوت‌ها (media_data بایت‌های سنگین) می‌توانند سیاست مستقل کوتاه‌تر
  داشته باشند (chat_voice_retention_days) بدون حذف متن پیام‌ها.
- حذف در تراکنش با سقف limit انجام می‌شود و شمارنده‌ها در Audit Log
  می‌رود — هرگز محتوای پیام در لاگ نمی‌آید (بند ۱۴ سند).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.chat import Message, MessageKind
from app.services.audit import record_audit

MAX_LIMIT = 5000


def effective_policy() -> dict:
    s = get_settings()
    return {
        "chat_retention_days": int(s.chat_retention_days or 0),
        "chat_voice_retention_days": int(s.chat_voice_retention_days or 0),
        "keep_forever": int(s.chat_retention_days or 0) <= 0,
        "note": (
            "۰ یعنی نگهداری همیشگی؛ حذف فقط با اجرای صریح "
            "POST /chat/retention/process انجام می‌شود"
        ),
    }


def _cutoff(days: int) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=max(0, int(days)))


def apply_retention(
    db: Session,
    *,
    days: int | None = None,
    voice_days: int | None = None,
    dry_run: bool = False,
    limit: int = 1000,
    actor=None,
) -> dict:
    """حذف پیام‌های قدیمی‌تر از سیاست (یا پارامتر صریح override).

    - days=0/None → از پیکربندی خوانده می‌شود؛ صفر در پیکربندی یعنی
      بدون فراخوانی صریح با پارامتر، هیچ حذفی انجام نمی‌شود.
    - voice_days مستقل از days عمل می‌کند: صوت‌های قدیمی حذف می‌شوند
      حتی اگر متن‌ها نگه داشته شوند.
    """
    s = get_settings()
    limit = max(1, min(int(limit), MAX_LIMIT))
    txt_days = int(days) if days is not None else int(s.chat_retention_days or 0)
    voc_days = int(voice_days) if voice_days is not None else int(s.chat_voice_retention_days or 0)
    if txt_days < 0 or voc_days < 0:
        raise ValueError("عدد روز نمی‌تواند منفی باشد")

    result = {
        "dry_run": bool(dry_run),
        "text_days": txt_days,
        "voice_days": voc_days,
        "deleted_text": 0,
        "deleted_voice": 0,
        "deleted_system": 0,
        "total_deleted": 0,
        "truncated": False,
    }
    if txt_days <= 0 and voc_days <= 0:
        result["note"] = "سیاست نگهداری فعال نیست (۰ = نگهداری همیشگی)؛ برای حذف صریح days یا voice_days بدهید"
        return result

    # صوت‌ها: سیاست مستقل (اولویت با کوتاه‌تر)
    if voc_days > 0:
        cutoff = _cutoff(min(voc_days, txt_days) if txt_days > 0 else voc_days)
        rows = db.scalars(
            select(Message.id)
            .where(Message.kind == MessageKind.VOICE, Message.created_at < cutoff)
            .order_by(Message.created_at)
            .limit(limit)
        ).all()
        result["truncated"] = result["truncated"] or len(rows) >= limit
        result["deleted_voice"] = len(rows)
        if rows and not dry_run:
            db.execute(delete(Message).where(Message.id.in_(rows)))

    # متن/سیستم: سیاست عمومی
    if txt_days > 0:
        cutoff = _cutoff(txt_days)
        rows = db.scalars(
            select(Message.id)
            .where(Message.kind.in_((MessageKind.TEXT, MessageKind.SYSTEM)), Message.created_at < cutoff)
            .order_by(Message.created_at)
            .limit(limit)
        ).all()
        result["truncated"] = result["truncated"] or len(rows) >= limit
        n_text = n_sys = 0
        if rows:
            n_text = int(db.scalar(
                select(func.count()).select_from(Message).where(
                    Message.id.in_(rows), Message.kind == MessageKind.TEXT)
            ) or 0)
            n_sys = int(db.scalar(
                select(func.count()).select_from(Message).where(
                    Message.id.in_(rows), Message.kind == MessageKind.SYSTEM)
            ) or 0)
            if not dry_run:
                db.execute(delete(Message).where(Message.id.in_(rows)))
        result["deleted_text"] = n_text
        result["deleted_system"] = n_sys

    result["total_deleted"] = result["deleted_voice"] + result["deleted_text"] + result["deleted_system"]
    if not dry_run:
        db.commit()
        record_audit(
            db, action="chat.retention.processed", entity_type="chat_message",
            actor_user_id=getattr(actor, "id", None),
            detail={k: v for k, v in result.items() if k != "dry_run"},
        )
    return result
