"""فاز ۱۲۵ — اندپوینت‌های تحلیلی: داشبورد رفتار متقاضیان، پروفایل رفتاری،
ارزیابی مشاوره‌ها. فقط-خواندنی روی داده‌های عملیاتی؛ دسترسی کارکنان مجاز."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.services import behavior_analytics as ba

router = APIRouter(prefix="/analytics", tags=["analytics"])

# تحلیل رفتار دادهٔ حساس پذیرش است؛ فقط کارکنان مجاز
STAFF_ROLES = ("SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "RECEPTION")


@router.get("/behavior-dashboard")
def behavior_dashboard(
    days: int = Query(default=90, ge=7, le=365),
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*STAFF_ROLES)),
) -> dict:
    """داشبورد توصیفی/تحلیلی متقاضیان: قیف پذیرش، روند، الگوی زمانی، بخش‌بندی رفتاری."""
    return ba.behavior_dashboard(db, days=days)


@router.get("/applicants-behavior")
def applicants_behavior(
    search: str | None = Query(default=None, max_length=100),
    segment: str | None = Query(default=None, max_length=20),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*STAFF_ROLES)),
) -> dict:
    """لیست متقاضیان با امتیاز تعاملی و بخش رفتاری — ریسکی‌ترین اول."""
    return ba.applicant_behavior_rows(db, search=search, segment=segment,
                                      page=page, page_size=page_size)


@router.get("/applicants/{applicant_id}/behavior")
def applicant_behavior(
    applicant_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*STAFF_ROLES)),
) -> dict:
    """پروفایل رفتاری کامل یک متقاضی: خط زمانی، الگوی ساعتی/هفتگی، حضور."""
    profile = ba.applicant_behavior_profile(db, applicant_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="متقاضی یافت نشد")
    return profile


@router.get("/counseling-evaluation")
def counseling_evaluation(
    days: int = Query(default=90, ge=7, le=365),
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*STAFF_ROLES)),
) -> dict:
    """ارزیابی مشاوره‌ها: عملکرد هر مشاور، رضایت، نگه‌داشت مراجع."""
    return ba.counseling_evaluation(db, days=days)
