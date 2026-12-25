"""B12/B38 سند جامع - API مرکز اعلان.

GET  /api/v1/notifications              لیست اعلان‌های من (فیلتر خوانده‌نشده + صفحه‌بندی)
GET  /api/v1/notifications/unread-count شمارنده زنگ اعلان
POST /api/v1/notifications/{id}/read    علامت‌گذاری خوانده‌شدن
POST /api/v1/notifications/read-all     خواندن همه
"""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.notification import Notification
from app.services.audit import record_audit

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _out(n: Notification) -> dict:
    return {
        "id": str(n.id),
        "category": n.category,
        "event_code": n.event_code,
        "title": n.title,
        "body": n.body,
        "severity": n.severity,
        "entity_type": n.entity_type,
        "entity_id": n.entity_id,
        "read_at": n.read_at.isoformat() if n.read_at else None,
        "created_at": n.created_at.isoformat() if n.created_at else None,
    }


@router.get("")
def list_notifications(
    unread_only: bool = False,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0, le=1_000_000),
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """فقط اعلان‌های خود کاربر - بند B38: کاربر غیرعضو اعلان دیگران را نمی‌بیند."""
    q = select(Notification).where(Notification.recipient_user_id == actor.id)
    if unread_only:
        q = q.where(Notification.read_at.is_(None))
    rows = db.scalars(
        q.order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    unread = db.scalar(
        select(func.count(Notification.id)).where(
            Notification.recipient_user_id == actor.id,
            Notification.read_at.is_(None),
        )
    )
    return {"items": [_out(n) for n in rows], "unread": int(unread or 0)}


@router.get("/unread-count")
def unread_count(db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    cnt = db.scalar(
        select(func.count(Notification.id)).where(
            Notification.recipient_user_id == actor.id,
            Notification.read_at.is_(None),
        )
    )
    return {"count": int(cnt or 0)}


@router.post("/{notification_id}/read")
def mark_read(
    notification_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    n = db.get(Notification, notification_id)
    # 404 به‌جای 403 برای جلوگیری از افشای وجود اعلان متعلق به دیگری (IDOR)
    if n is None or n.recipient_user_id != actor.id:
        raise HTTPException(status_code=404, detail="اعلان یافت نشد")
    if n.read_at is None:
        n.read_at = datetime.now(timezone.utc)
        record_audit(
            db,
            action="notification.read",
            actor_user_id=actor.id,
            entity_type="notification",
            entity_id=str(n.id),
        )
    return _out(n)


@router.post("/read-all")
def mark_all_read(db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    now = datetime.now(timezone.utc)
    res = db.execute(
        update(Notification)
        .where(Notification.recipient_user_id == actor.id, Notification.read_at.is_(None))
        .values(read_at=now)
    )
    db.commit()
    return {"updated": res.rowcount or 0}


# ═══ فاز ۱۳۸ — بخش ۹ سند: صندوق پیام برای مدیر — وضعیت ارسال، خطاها و تلاش مجدد ═══
# معیار تحویل سند: «مدیر بتواند وضعیت ارسال پیام‌ها را مشاهده و خطاهای ارسال را
# پیگیری کند». صف‌ها (SmsOutbox/EmailOutbox) با attempts/last_error ثبت می‌شوند و
# pump_outboxes در job هر ۱۵ دقیقه تلاش مجدد خودکار دارد؛ retry دستی برای موارد
# گیرکرده در همین‌جا است (failed → pending با حفظ تاریخچه).
from app.models.email_outbox import EmailOutbox  # noqa: E402
from app.models.integration import SmsOutbox  # noqa: E402
from app.models.user import User  # noqa: E402

_ADMIN_ROLES = ("ORG_MANAGER", "SYSTEM_ADMIN")


def _admin_ok(actor) -> None:
    if not ({r.code for r in actor.roles} & set(_ADMIN_ROLES)):
        raise HTTPException(status_code=403, detail="مشاهدهٔ صندوق پیام فقط برای مدیر سامانه مجاز است")


@router.get("/admin/outbox")
def admin_outbox(
    channel: str = Query(default="sms", pattern="^(sms|email)$"),
    status: str | None = Query(default=None, pattern="^(pending|sent|failed|disabled)$"),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    _admin_ok(actor)
    items: list[dict] = []
    if channel == "sms":
        q = select(SmsOutbox).order_by(SmsOutbox.created_at.desc()).limit(limit)
        if status:
            q = q.where(SmsOutbox.status == status)
        for row in db.scalars(q).all():
            items.append({
                "id": str(row.id),
                "channel": "sms",
                "recipient": row.recipient_mobile,
                "subject": None,
                "body": row.body[:300],
                "provider": row.provider,
                "status": row.status,
                "attempts": row.attempts,
                "last_error": row.last_error,
                "created_at": row.created_at.isoformat() if row.created_at else None,
                "sent_at": row.sent_at.isoformat() if row.sent_at else None,
            })
    else:
        q = select(EmailOutbox).order_by(EmailOutbox.created_at.desc()).limit(limit)
        if status:
            q = q.where(EmailOutbox.status == status)
        for row in db.scalars(q).all():
            items.append({
                "id": str(row.id),
                "channel": "email",
                "recipient": row.recipient_email,
                "subject": row.subject,
                "body": (row.body_text or "")[:300],
                "provider": "smtp",
                "status": row.status,
                "attempts": row.attempts,
                "last_error": row.last_error,
                "created_at": row.created_at.isoformat() if row.created_at else None,
                "sent_at": row.sent_at.isoformat() if row.sent_at else None,
            })
    summary = {
        "sms": {s: int(db.scalar(select(func.count()).select_from(SmsOutbox).where(SmsOutbox.status == s)) or 0) for s in ("pending", "sent", "failed", "disabled")},
        "email": {s: int(db.scalar(select(func.count()).select_from(EmailOutbox).where(EmailOutbox.status == s)) or 0) for s in ("pending", "sent", "failed", "disabled")},
    }
    record_audit(
        db, action="outbox.viewed", actor_user_id=actor.id,
        entity_type="outbox", entity_id=channel, detail={"status": status},
    )
    return {"items": items, "summary": summary}


@router.post("/admin/outbox/{channel}/{row_id}/retry")
def admin_outbox_retry(
    channel: str,
    row_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """تلاش مجدد دستی: failed/pending → pending با صفرکردن شمارندهٔ تلاش جاری."""
    _admin_ok(actor)
    if channel not in ("sms", "email"):
        raise HTTPException(status_code=422, detail="کانال باید sms یا email باشد")
    model = SmsOutbox if channel == "sms" else EmailOutbox
    row = db.get(model, row_id)
    if row is None:
        raise HTTPException(status_code=404, detail="پیام یافت نشد")
    if row.status == "sent":
        raise HTTPException(status_code=409, detail="این پیام قبلاً با موفقیت ارسال شده است")
    if row.status == "disabled":
        raise HTTPException(status_code=409, detail="کانال ارسال این پیام غیرفعال است — ابتدا پیامک/ایمیل را فعال کنید")
    row.status = "pending"
    row.last_error = None
    db.commit()
    record_audit(
        db, action="outbox.retry_requested", actor_user_id=actor.id,
        entity_type="outbox", entity_id=str(row.id), detail={"channel": channel},
    )
    return {"id": str(row.id), "status": row.status, "attempts": row.attempts}
