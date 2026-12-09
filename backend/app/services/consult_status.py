# -*- coding: utf-8 -*-
"""فاز ۱۱۹ — P1-02 سند توسعه: ماشین وضعیت پذیرش درخواست مشاوره.

- انتقال وضعیت فقط از این سرویس انجام می‌شود؛ انتقال نامعتبر با ۴۰۹ رد می‌شود.
- هر انتقال در consult_request_status_history با actor/زمان/دلیل ثبت می‌شود.
- یادداشت داخلی از متن قابل نمایش مراجع جدا است (ConsultationRequest.reception_note).
- تصمیم‌های باز (بند ۱۴ سند) با «پیش‌فرض مستند» بسته شده‌اند و در گزارش فاز ثبت‌اند:
  واژگان و ماتریس = پیشنهاد سند؛ بازگشایی archived → in_review مجاز (با دلیل)؛
  declines/cancelled/referred بدون یادداشت رد می‌شوند.
"""
from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.models.consultation import ConsultRequestStatusHistory, ConsultationRequest
from app.models.user import User

# واژگان وضعیت (بند ۴-۱ سند توسعه v2)
STATUS_NEW = "new"
STATUS_IN_REVIEW = "in_review"
STATUS_NEEDS_INFO = "needs_info"
STATUS_ACCEPTED = "accepted"
STATUS_ASSIGNMENT_PENDING = "assignment_pending"
STATUS_CONVERTED = "converted"
STATUS_REFERRED = "referred"
STATUS_DECLINED = "declined"
STATUS_CANCELLED = "cancelled"
STATUS_ARCHIVED = "archived"

ALL_STATUSES = (
    STATUS_NEW, STATUS_IN_REVIEW, STATUS_NEEDS_INFO, STATUS_ACCEPTED,
    STATUS_ASSIGNMENT_PENDING, STATUS_CONVERTED, STATUS_REFERRED,
    STATUS_DECLINED, STATUS_CANCELLED, STATUS_ARCHIVED,
)

# وضعیت‌هایی که بدون یادداشت/دلیل نمی‌توان به آن‌ها رفت (بند ۴-۲ سند)
REASON_REQUIRED = {STATUS_DECLINED, STATUS_REFERRED, STATUS_CANCELLED}

# ماتریس انتقال مجاز — کلید = وضعیت مبدأ
TRANSITIONS: dict[str, tuple[str, ...]] = {
    STATUS_NEW: (
        STATUS_IN_REVIEW, STATUS_NEEDS_INFO, STATUS_ACCEPTED, STATUS_ASSIGNMENT_PENDING,
        STATUS_CONVERTED, STATUS_REFERRED, STATUS_DECLINED, STATUS_CANCELLED, STATUS_ARCHIVED,
    ),
    STATUS_IN_REVIEW: (
        STATUS_NEW, STATUS_NEEDS_INFO, STATUS_ACCEPTED, STATUS_ASSIGNMENT_PENDING,
        STATUS_CONVERTED, STATUS_REFERRED, STATUS_DECLINED, STATUS_CANCELLED, STATUS_ARCHIVED,
    ),
    STATUS_NEEDS_INFO: (
        STATUS_IN_REVIEW, STATUS_ACCEPTED, STATUS_ASSIGNMENT_PENDING,
        STATUS_CONVERTED, STATUS_REFERRED, STATUS_DECLINED, STATUS_CANCELLED, STATUS_ARCHIVED,
    ),
    STATUS_ACCEPTED: (
        STATUS_ASSIGNMENT_PENDING, STATUS_CONVERTED, STATUS_IN_REVIEW,
        STATUS_DECLINED, STATUS_CANCELLED, STATUS_ARCHIVED,
    ),
    STATUS_ASSIGNMENT_PENDING: (
        STATUS_CONVERTED, STATUS_ACCEPTED, STATUS_IN_REVIEW,
        STATUS_DECLINED, STATUS_CANCELLED, STATUS_ARCHIVED,
    ),
    STATUS_CONVERTED: (STATUS_ARCHIVED,),
    STATUS_REFERRED: (
        STATUS_IN_REVIEW, STATUS_ACCEPTED, STATUS_CONVERTED,
        STATUS_DECLINED, STATUS_CANCELLED, STATUS_ARCHIVED,
    ),
    STATUS_DECLINED: (STATUS_ARCHIVED, STATUS_IN_REVIEW),
    STATUS_CANCELLED: (STATUS_ARCHIVED, STATUS_IN_REVIEW),
    STATUS_ARCHIVED: (STATUS_IN_REVIEW,),  # بازگشایی — پیش‌فرض مستند، در انتظار تصمیم مالک
}

# وضعیت‌های قابل تبدیل به پرونده (guard convert)
CONVERTIBLE = (
    STATUS_NEW, STATUS_IN_REVIEW, STATUS_NEEDS_INFO,
    STATUS_ACCEPTED, STATUS_ASSIGNMENT_PENDING,
)


class InvalidTransition(Exception):
    """انتقال وضعیت نامعتبر — پیام فارسی امن."""


def _actor_role(actor: User | None) -> str | None:
    if actor is None:
        return None
    codes = sorted({r.code for r in (getattr(actor, "roles", None) or []) if getattr(r, "code", None)})
    return codes[0] if codes else None


def transition_consultation(
    db: Session,
    r: ConsultationRequest,
    to_status: str,
    actor: User | None,
    *,
    reason_code: str | None = None,
    note: str | None = None,
) -> ConsultationRequest:
    """انتقال وضعیت با اعتبارسنجی ماتریس + ثبت تاریخچه. commit با فراخوان است."""
    if to_status not in ALL_STATUSES:
        raise InvalidTransition("وضعیت نامعتبر است")
    if to_status == r.status:
        raise InvalidTransition("وضعیت درخواست تکراری است")
    if to_status not in TRANSITIONS.get(r.status, ()):
        raise InvalidTransition(f"انتقال وضعیت از «{r.status}» به «{to_status}» مجاز نیست")
    clean_note = (note or "").strip()
    if to_status in REASON_REQUIRED and not clean_note:
        raise InvalidTransition("برای این وضعیت، ثبت دلیل/یادداشت الزامی است")

    from_status = r.status
    r.status = to_status
    db.add(ConsultRequestStatusHistory(
        request_id=r.id,
        from_status=from_status,
        to_status=to_status,
        actor_id=getattr(actor, "id", None),
        actor_role=_actor_role(actor),
        reason_code=(reason_code or None),
        note_internal=clean_note[:2000] or None,
    ))
    return r
