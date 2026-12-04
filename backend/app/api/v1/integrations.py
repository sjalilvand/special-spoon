"""فاز ۳۶ - B28 سند جامع: یکپارچه‌سازی‌های بیرونی.

GET  /api/v1/integrations/config   وضعیت همه یکپارچه‌سازی‌های بیرونی — بدون هیچ کلیدی
GET  /api/v1/sms-outbox            فهرست ردیف‌های صف پیامک (فیلتر وضعیت + صفحه‌بندی)
POST /api/v1/sms-outbox/process    اجرای ارسال ردیف‌های pending (محدود)

فاز ۱۰۰ موج ۳ - INT-001: SSO خروجی رز (ورود یکتا به سامانه‌های خواهر):
POST /api/v1/integrations/sso/launch           صدور توکن یک‌بارمصرف + ریدایرکت
POST /api/v1/integrations/sso/verify           اعتبارسنجی توکن (فراخوانی سامانهٔ مقصد)
GET  /api/v1/integrations/sso/status           وضعیت پیکربندی/مصرف (مدیر)

دسترسی: SYSTEM_ADMIN / ORG_MANAGER — کلید هرگز در خروجی نمی‌آید و عملیات
در audit ثبت می‌شود.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models.integration import SmsOutbox, SsoLaunchToken
from app.services import sso_outbound
from app.services.audit import record_audit
from app.services.integrations import integrations_config_out, process_sms_outbox, sms_outbox_summary

router = APIRouter(tags=["integrations"])

ADMIN_ROLES = ("SYSTEM_ADMIN", "ORG_MANAGER")

_STATUS_META = ("pending", "sent", "failed", "disabled")


def _out(row: SmsOutbox) -> dict:
    return {
        "id": str(row.id),
        "notification_id": str(row.notification_id) if row.notification_id else None,
        "recipient_mobile": row.recipient_mobile,
        "purpose": row.purpose,
        "body": row.body,
        "provider": row.provider,
        "status": row.status,
        "attempts": row.attempts,
        "last_error": row.last_error,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "sent_at": row.sent_at.isoformat() if row.sent_at else None,
    }


@router.get("/integrations/config")
def integrations_config(
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*ADMIN_ROLES)),
) -> dict:
    """شفافیت B28 — وضعیت همه یکپارچه‌سازی‌های بیرونی بدون هیچ کلیدی.

    فاز ۴۱ (ADR-04 گام ۴): بخش storage شمارش ردیف‌های local (``local_rows``)
    و پرچم ``settlement_ready`` هم می‌آید (دید عملیاتی تسویه volume محلی).
    """
    return {"integrations": integrations_config_out(db)}


@router.get("/sms-outbox")
def list_sms_outbox(
    status: str | None = Query(default=None),
    purpose: str | None = Query(default=None),
    page: int = Query(default=1, ge=1, le=1_000_000),
    page_size: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*ADMIN_ROLES)),
) -> dict:
    q = select(SmsOutbox)
    if status:
        if status not in _STATUS_META:
            raise HTTPException(status_code=422, detail="وضعیت نامعتبر است")
        q = q.where(SmsOutbox.status == status)
    if purpose:
        q = q.where(SmsOutbox.purpose == purpose.strip()[:30])
    total = int(db.scalar(select(func.count()).select_from(q.subquery())) or 0)
    rows = db.scalars(
        q.order_by(SmsOutbox.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {
        "items": [_out(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "summary": sms_outbox_summary(db),
    }


@router.post("/sms-outbox/process")
def process_queue(
    limit: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*ADMIN_ROLES)),
) -> dict:
    """ارسال ردیف‌های صف پیامک؛ در حالت بدون سرویس، ردیف‌ها disabled می‌شوند."""
    result = process_sms_outbox(db, limit=limit)
    record_audit(
        db,
        action="integrations.sms_outbox_processed",
        actor_user_id=actor.id,
        entity_type="sms_outbox",
        detail={k: v for k, v in result.items()},
    )
    db.commit()
    return result


@router.post("/sms-outbox/{row_id}/retry")
def retry_row(
    row_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*ADMIN_ROLES)),
) -> dict:
    """بازگذاری ردیف failed در صف — retry دستی توسط مدیر."""
    row = db.get(SmsOutbox, row_id)
    if row is None:
        raise HTTPException(status_code=404, detail="ردیف یافت نشد")
    if row.status != "failed":
        raise HTTPException(status_code=409, detail="فقط ردیف failed قابل تلاش مجدد است")
    row.status = "pending"
    row.attempts = 0
    row.last_error = None
    record_audit(
        db,
        action="integrations.sms_outbox_retried",
        actor_user_id=actor.id,
        entity_type="sms_outbox",
        entity_id=str(row.id),
    )
    db.commit()
    return _out(row)


# ============================================================================
# فاز ۱۰۰ موج ۳ - INT-001: SSO خروجی رز (تکنورز / رز سنتر / حضور و غیاب / حسابداری)
# ============================================================================


class SsoLaunchIn(BaseModel):
    system: str = Field(min_length=1, max_length=30)


class SsoVerifyIn(BaseModel):
    token: str = Field(min_length=10, max_length=8192)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@router.post("/integrations/sso/launch")
def sso_launch(
    payload: SsoLaunchIn,
    request: Request,
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """صدور توکن ورود یکتا به سامانهٔ خواهر + آدرس ریدایرکت.

    هر کاربر واردشده‌ای مجاز است (SSO فقط هویت را منتقل می‌کند، نه دادهٔ پرونده)؛
    سامانهٔ پیکربندی‌نشده ۴۰۹ می‌دهد؛ توکن ۵ دقیقه و یک‌بارمصرف است.
    """
    system = (payload.system or "").strip().lower()
    try:
        result = sso_outbound.issue_launch_token(db, actor, system, ip=_client_ip(request))
    except ValueError:
        raise HTTPException(status_code=422, detail="سامانهٔ مقصد ناشناخته است")
    except LookupError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    record_audit(
        db,
        action="integrations.sso_launch",
        actor_user_id=actor.id,
        entity_type="sso_launch_token",
        entity_id=system,
        detail={"system": system, "ttl": result["ttl_seconds"]},
    )
    db.commit()
    return result


@router.post("/integrations/sso/verify")
def sso_verify(
    payload: SsoVerifyIn,
    db: Session = Depends(get_db),
) -> dict:
    """اعتبارسنجی توکن SSO رز توسط سامانهٔ مقصد — یک‌بارمصرف؛ شناسه برمی‌گردد.

    بدون احراز هویت: خود توکن اعتبارنامه است (امضاشده، ۵ دقیقه، یک‌بارمصرف)؛
    فقط شناسهٔ کاربر (id/email/name/roles) برمی‌گردد — هیچ دادهٔ بالینی نیست.
    """
    try:
        claims = sso_outbound.verify_launch_token(db, payload.token)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc))
    except LookupError as exc:
        raise HTTPException(status_code=401, detail=str(exc))
    try:
        actor_uid = uuid.UUID(str(claims.get("sub"))) if claims.get("sub") else None
    except ValueError:
        actor_uid = None
    record_audit(
        db,
        action="integrations.sso_verify",
        actor_user_id=actor_uid,
        entity_type="sso_launch_token",
        entity_id=claims.get("system"),
        result="success",
    )
    db.commit()
    return claims


@router.get("/integrations/sso/status")
def sso_status(
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*ADMIN_ROLES)),
) -> dict:
    """وضعیت SSO خروجی: پیکربندی هر سامانه + شمار صدور/مصرف — بدون هیچ secret."""
    return sso_outbound.sso_status_out(db)


@router.get("/integrations/sso/launches")
def sso_launches(
    system: str | None = Query(default=None, max_length=30),
    page: int = Query(default=1, ge=1, le=1_000_000),
    page_size: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*ADMIN_ROLES)),
) -> dict:
    """آخرین توکن‌های صادرشده (ممیزی) — شناسه کاربر و زمان مصرف."""
    q = select(SsoLaunchToken)
    if system:
        q = q.where(SsoLaunchToken.system == system.strip().lower())
    total = int(db.scalar(select(func.count()).select_from(q.subquery())) or 0)
    rows = db.scalars(
        q.order_by(SsoLaunchToken.issued_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {
        "items": [
            {
                "id": str(r.id),
                "system": r.system,
                "user_id": str(r.user_id) if r.user_id else None,
                "issued_at": r.issued_at.isoformat() if r.issued_at else None,
                "expires_at": r.expires_at.isoformat() if r.expires_at else None,
                "consumed_at": r.consumed_at.isoformat() if r.consumed_at else None,
                "ip": r.ip,
            }
            for r in rows
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }
