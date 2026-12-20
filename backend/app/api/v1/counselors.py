import uuid
from datetime import date, time as dtime, timedelta
from io import BytesIO

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models.catalog import (
    CounselorCredential,
    CredentialKind,
    CredentialVerificationStatus,
)
from app.models.branch import Branch
from app.models.location import Province
from app.models.people import Counselor, CounselorAvailability, CounselorContract, ServiceLocation
from app.models.user import Role, User, UserStatus
from app.schemas.people import CounselorCreate, CounselorUpdate
from app.services import counselor_import as ci
from app.services.counselor_accounts import ensure_counselor_account
from app.services.audit import record_audit
from app.services import rosepro_sync
from app.services.qualification import has_valid_credential, is_counselor_bookable

router = APIRouter(prefix="/counselors", tags=["counselors"])

VIEW_ROLES = ("SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR")
MANAGE_ROLES = ("SYSTEM_ADMIN", "ORG_MANAGER")


def _out(c: Counselor, db: Session) -> dict:
    loc_title = None
    if c.service_location_id:
        loc = db.get(ServiceLocation, c.service_location_id)
        loc_title = loc.title if loc else None
    # فاز ۶۴: نام استان از جدول پایه — فاز ۱۲۶: فالبکِ شعبهٔ متصل (همان منطق
    # لیست عمومی). رکوردهای سینک کارتابل بدون province_code هستند و استان‌شان
    # فقط از شعبه درمی‌آید؛ بدون این فالبک ستون استان پنل «—» نشان می‌داد.
    province_code = c.province_code
    if not province_code and c.branch_id:
        br = db.get(Branch, c.branch_id)
        if br is not None and br.province_code:
            province_code = br.province_code
    province_name = None
    if province_code:
        prov = db.scalar(select(Province).where(Province.code == province_code))
        province_name = prov.name if prov else None
    # فاز ۶۵: کلینک محل خدمت (انتقال از رز هاب) + شعبهٔ متناظر (فاز ۶۶)
    branch_title = None
    if c.branch_id:
        branch = db.get(Branch, c.branch_id)
        branch_title = branch.name if branch else None
    # فاز ۲۸ - B05: وضعیت صلاحیت برای فهرست قابل رزرو
    bookable = is_counselor_bookable(db, c)
    approved_count = db.scalar(
        select(func.count()).select_from(CounselorCredential).where(
            CounselorCredential.counselor_id == c.id,
            CounselorCredential.verification_status == CredentialVerificationStatus.APPROVED,
        )
    ) or 0
    pending_count = db.scalar(
        select(func.count()).select_from(CounselorCredential).where(
            CounselorCredential.counselor_id == c.id,
            CounselorCredential.verification_status == CredentialVerificationStatus.PENDING,
        )
    ) or 0
    # فاز ۱۳۱ — شفافیت B05: علت دقیق غیرقابل‌رزرو بودن (قاعدهٔ services/qualification)
    reasons: list[str] = []
    if not bookable:
        if c.status != "active":
            reasons.append("وضعیت مشاور فعال نیست")
        if not has_valid_credential(db, c.id):
            reasons.append(
                "هیچ مدرک تأییدشدهٔ معتبری ندارد"
                + (f" — {pending_count} مدرک در انتظار تأیید" if pending_count else " (مدرکی ثبت یا تأیید نشده است)")
            )
        if not c.license_verified:
            reasons.append("مجوز پایه تأیید نشده است")
        elif c.license_expiry_date and c.license_expiry_date < date.today():
            reasons.append("مجوز پایه منقضی شده است")
    return {
        "id": str(c.id),
        "counselor_code": c.counselor_code,
        "first_name": c.first_name,
        "last_name": c.last_name,
        "national_id": c.national_id,
        "professional_title": c.professional_title,
        "degree": c.degree,
        "specialty": c.specialty,
        "license_number": c.license_number,
        "license_expiry_date": c.license_expiry_date.isoformat() if c.license_expiry_date else None,
        "license_days_left": _days_left(c.license_expiry_date, date.today()),
        "license_verified": c.license_verified,
        "work_mobile": c.work_mobile,
        "email": c.email,
        "capacity": c.capacity,
        "service_location_title": loc_title,
        "province_code": province_code,
        "province_name": province_name,
        "clinic": c.clinic,
        "branch_title": branch_title,
        "professional_rank": c.professional_rank,
        "contract_number": c.contract_number,
        "sheba_number": c.sheba_number,
        "detailed_code": c.detailed_code,
        "status": c.status,
        "has_account": c.user_id is not None,
        "bookable": bookable,
        # فاز ۱۳۱ — شفافیت B05: علت دقیق غیرقابل‌رزرو بودن برای نمایش در پنل
        "bookable_reasons": reasons,
        "approved_credentials": approved_count,
        "pending_credentials": pending_count,
    }


def _province_filter_expr(province_code: str):
    """فاز ۱۳۲ — فیلتر استان روی کد رکورد یا فالبکِ شعبهٔ متصل (همان منطق _out)."""
    return or_(
        Counselor.province_code == province_code,
        Counselor.branch_id.in_(select(Branch.id).where(Branch.province_code == province_code)),
    )


def _apply_column_filters(
    q,
    *,
    name: str,
    national_id: str,
    mobile: str,
    province_code: str,
    rank: str,
    status: str,
):
    """فاز ۱۳۲ — فیلترهای ستونی مشترک لیست و خروجی اکسل (خروجی دقیقاً همان
    ردیف‌های فیلترشدهٔ جدول را می‌دهد)."""
    if name.strip():
        like = f"%{name.strip()}%"
        q = q.where(or_(Counselor.first_name.ilike(like), Counselor.last_name.ilike(like)))
    if national_id.strip():
        q = q.where(Counselor.national_id.ilike(f"%{national_id.strip()}%"))
    if mobile.strip():
        q = q.where(Counselor.work_mobile.ilike(f"%{mobile.strip()}%"))
    if province_code.strip():
        q = q.where(_province_filter_expr(province_code.strip()))
    if rank.strip():
        q = q.where(Counselor.professional_rank.ilike(f"%{rank.strip()}%"))
    if status.strip():
        if status not in ("active", "inactive", "suspended"):
            raise HTTPException(status_code=422, detail="وضعیت نامعتبر است (active/inactive/suspended)")
        q = q.where(Counselor.status == status)
    return q


@router.get("")
def list_counselors(
    search: str = Query(default="", max_length=100),
    # فاز ۱۳۲ — فیلترهای ستونی (خروجی اکسل هم با همین پارامترهاست)
    name: str = Query(default="", max_length=100),
    national_id: str = Query(default="", max_length=20),
    mobile: str = Query(default="", max_length=20),
    province_code: str = Query(default="", max_length=2),
    rank: str = Query(default="", max_length=50),
    status: str = Query(default="", max_length=30),
    page: int = Query(default=1, ge=1, le=1_000_000),
    page_size: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    q = select(Counselor)
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.where(or_(Counselor.counselor_code.ilike(like), Counselor.first_name.ilike(like), Counselor.last_name.ilike(like)))
    q = _apply_column_filters(
        q, name=name, national_id=national_id, mobile=mobile,
        province_code=province_code, rank=rank, status=status,
    )
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    items = db.scalars(q.order_by(Counselor.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [_out(c, db) for c in items], "total": total, "page": page, "page_size": page_size}


def _validate_province(db: Session, code: str | None) -> None:
    """فاز ۶۴: اگر کد استان داده شده باشد باید در جدول پایه باشد."""
    if code and db.scalar(select(Province).where(Province.code == code)) is None:
        raise HTTPException(status_code=422, detail="کد استان معتبر نیست (۰۱ تا ۳۱)")


@router.post("", status_code=201)
def create_counselor(payload: CounselorCreate, db: Session = Depends(get_db), actor=Depends(require_roles(*MANAGE_ROLES))) -> dict:
    code = payload.counselor_code.strip()
    if db.scalar(select(Counselor).where(Counselor.counselor_code == code)):
        raise HTTPException(status_code=409, detail="این کد مشاور قبلاً ثبت شده است")
    if payload.national_id and db.scalar(select(Counselor).where(Counselor.national_id == payload.national_id)):
        raise HTTPException(status_code=409, detail="این کد ملی قبلاً ثبت شده است")
    if payload.service_location_id and db.get(ServiceLocation, payload.service_location_id) is None:
        raise HTTPException(status_code=422, detail="محل خدمت نامعتبر است")
    _validate_province(db, payload.province_code)

    c = Counselor(
        counselor_code=code,
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        national_id=payload.national_id or None,
        professional_title=payload.professional_title,
        degree=payload.degree,
        specialty=payload.specialty,
        license_number=payload.license_number,
        license_expiry_date=payload.license_expiry_date,
        work_mobile=payload.work_mobile,
        email=payload.email,
        service_location_id=payload.service_location_id,
        capacity=payload.capacity,
        province_code=payload.province_code or None,
        professional_rank=payload.professional_rank or None,
        contract_number=payload.contract_number or None,
        sheba_number=payload.sheba_number or None,
        detailed_code=payload.detailed_code or None,
        status="active",
        # فاز ۱۲۴d — رکوردِ ساختهٔ کاربر؛ فهرست‌جایگزینی seed آن را مدیریت نمی‌کند
        record_source="excel",
    )
    db.add(c)
    db.flush()
    # فاز ۱۲۶ — دستور کارفرما: وقتی اطلاعات مشاور وارد می‌شود، حساب کاربری‌اش
    # هم باید در «کاربران» باشد؛ اگر نبود خودکار ساخته شود و نقش مشاور بگیرد.
    # نام کاربری صریحِ فرم (در صورت پر شدن) ملاک است؛ وگرنه به‌ترتیب
    # کد ملی → موبایل → کد مشاور نشانهٔ حساب می‌شود (counselor_accounts).
    if payload.username and payload.username.strip():
        uname = payload.username.strip().lower()
        u0 = db.scalar(select(User).where(User.username == uname))
        if u0 is None:
            u = User(
                username=uname,
                display_name=f"{c.first_name} {c.last_name}",
                status=UserStatus.PENDING,
                must_change_password=True,
            )
            role = db.get(Role, "COUNSELOR")
            if role is not None:
                u.roles.append(role)
            db.add(u)
            db.flush()
            c.user_id = u.id
        else:
            # حساب موجود با همان نام کاربری → اتخاذ: نقش مشاور + اتصال پرونده
            role = db.get(Role, "COUNSELOR")
            if role is not None and all(r.code != role.code for r in u0.roles):
                u0.roles.append(role)
            c.user_id = u0.id
    else:
        ensure_counselor_account(db, c)
    db.commit()
    record_audit(db, action="counselor.created", actor_user_id=actor.id, entity_type="counselor", entity_id=str(c.id))
    return _out(c, db)


# ---------------- فاز ۶۴ - ورود گروهی مشاوران از فایل اکسل شرکت رز ----------------

@router.get("/import-template")
def download_import_template(
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*MANAGE_ROLES)),
):
    """دانلود قالب اکسل ورود مشاوران (همان ستون‌های فایل «اسامی مشاورین»)."""
    data = ci.build_template()
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="rosedoctor-counselors-import-template.xlsx"'},
    )


@router.post("/import")
async def import_counselors(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """بارگذاری فایل اکسل مشاوران؛ کلید یکتایی کد ملی است.

    مشاور جدید: ایجاد + حساب فعال (نام کاربری = کد ملی، رمز اولیه = شماره تماس).
    مشاور موجود: به‌روزرسانی اطلاعات. ردیف‌های خطادار پردازش نمی‌شوند و بقیه
    ردیف‌ها ادامه می‌یابند (خلاصه و خطای هر ردیف در پاسخ برمی‌گردد).
    """
    data = await file.read()
    rows, file_error = ci.parse_file(data)
    if file_error:
        raise HTTPException(status_code=422, detail=file_error)
    if not rows:
        raise HTTPException(status_code=422, detail="ردیف داده‌ای در فایل یافت نشد")
    return ci.validate_and_upsert(db, rows, actor, upload_name=file.filename)


# ---------------------------------------------------------------------------
# فاز ۱۲۶ — دستور کارفرما: «اسم استان‌ها نمی‌آید» + «حساب کاربری مشاور»
# ---------------------------------------------------------------------------

@router.post("/backfill-provinces")
def backfill_provinces(
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """پرکردن استانِ مشاورانِ بدون استان از شعبهٔ متصل.

    رکوردهای سینک کارتابل رزپرو بدون province_code ساخته می‌شوند؛ اگر شعبهٔ
    متناظر داشته باشند، استان از شعبه کپی می‌شود. بقیه از دیالوگ «ویرایش»
    قابل ست‌کردن هستند. idempotent.
    """
    rows = db.scalars(select(Counselor).where(Counselor.province_code.is_(None))).all()
    fixed = 0
    for c in rows:
        if not c.branch_id:
            continue
        br = db.get(Branch, c.branch_id)
        if br is not None and br.province_code:
            c.province_code = br.province_code
            fixed += 1
    db.commit()
    record_audit(
        db, action="counselor.provinces_backfilled", actor_user_id=actor.id,
        detail={"fixed": fixed, "checked": len(rows)},
    )
    return {"fixed": fixed, "checked": len(rows)}


@router.post("/{counselor_id}/ensure-account")
def ensure_account(
    counselor_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """ساخت/اتخاذ حساب کاربری مشاور (نشانه: کد ملی ← موبایل ← کد مشاور) + نقش مشاور."""
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    u = ensure_counselor_account(db, c)
    db.commit()
    record_audit(
        db, action="counselor.account_ensured", actor_user_id=actor.id,
        entity_type="counselor", entity_id=str(c.id),
        detail={"username": u.username},
    )
    return {"ok": True, "username": u.username, "has_account": True}


# ---------------------------------------------------------------------------
# فاز ۱۰۶ - COUN-04: هشدار انقضای مجوز و مدارک (بند ۲-۳ گ۳ سند اجرایی)
# مبنای رخداد: ``license_expiry_date`` مشاور و ``expires_at`` مدارک ثبت‌شده.
# ---------------------------------------------------------------------------

SEVERITY_LABELS = {
    "expired": "منقضی‌شده",
    "critical": "بحرانی (۷ روز یا کمتر)",
    "warning": "نزدیک انقضا",
}


def _days_left(expires: date | None, today: date) -> int | None:
    return (expires - today).days if expires is not None else None


def _severity(days: int | None) -> str | None:
    if days is None:
        return None
    if days < 0:
        return "expired"
    if days <= 7:
        return "critical"
    return "warning"


def _counselor_expiry_report(db: Session, today: date, window: int) -> list[dict]:
    """ساخت گزارش هشدار انقضا (مجوز پایه + مدارک) — مرتب بر اساس نزدیک‌ترین."""
    # مجوز پایهٔ هر مشاور (فیلد مشاور، بدون کوئری مدرک)
    licenses: list[dict] = []
    counselors = db.scalars(select(Counselor)).all()
    branch_titles = {}
    if counselors:
        branch_ids = {c.branch_id for c in counselors if c.branch_id}
        if branch_ids:
            branch_titles = {
                b.id: b.name for b in db.scalars(select(Branch).where(Branch.id.in_(branch_ids))).all()
            }
    for c in counselors:
        days = _days_left(c.license_expiry_date, today)
        if days is None or days > window:
            continue
        licenses.append({
            "counselor_id": str(c.id),
            "counselor_code": c.counselor_code,
            "name": f"{c.first_name} {c.last_name}".strip(),
            "kind": "license",
            "title": "مجوز پایهٔ فعالیت",
            "license_number": c.license_number,
            "branch_title": branch_titles.get(c.branch_id),
            "expires_at": c.license_expiry_date.isoformat(),
            "days_left": days,
            "severity": _severity(days),
        })
    # مدارک ثبت‌شدهٔ هر مشاور (دو کوئری مجموعه‌ای، نه N+1)
    cred_rows = db.execute(
        select(CounselorCredential, Counselor)
        .join(Counselor, Counselor.id == CounselorCredential.counselor_id)
        .where(CounselorCredential.expires_at.isnot(None))
    ).all()
    for cred, c in cred_rows:
        days = _days_left(cred.expires_at, today)
        if days is None or days > window:
            continue
        licenses.append({
            "counselor_id": str(c.id),
            "counselor_code": c.counselor_code,
            "name": f"{c.first_name} {c.last_name}".strip(),
            "kind": "credential",
            "title": cred.title,
            "license_number": cred.license_number,
            "branch_title": branch_titles.get(c.branch_id),
            "expires_at": cred.expires_at.isoformat(),
            "days_left": days,
            "severity": _severity(days),
        })
    licenses.sort(key=lambda x: (x["days_left"], x["name"]))
    return licenses


@router.get("/expiry-alerts")
def expiry_alerts(
    days: int = Query(default=60, ge=1, le=365),
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    """هشدارهای انقضای مجوز/مدارک — پنل مدیریت مشاوران و یادآور کارتابل."""
    today = date.today()
    items = _counselor_expiry_report(db, today, days)
    return {
        "items": items,
        "total": len(items),
        "window_days": days,
        "as_of": today.isoformat(),
    }


# ---------------------------------------------------------------------------
# فاز ۱۰۶ - COUN-05: خروجی Excel فهرست مشاوران با فیلتر تخصص/شعبه/وضعیت
# (بند ۲-۳ گ۱۱ سند: «استخراج فهرست مشاوران بر اساس تخصص، شعبه و وضعیت همکاری»)
# ---------------------------------------------------------------------------

@router.get("/export.xlsx")
def export_counselors_xlsx(
    specialty: str = Query(default="", max_length=100),
    branch_id: uuid.UUID | None = Query(default=None),
    status: str = Query(default="", max_length=30),
    expiring_within_days: int | None = Query(default=None, ge=0, le=3650),
    # فاز ۱۳۲ — همان فیلترهای ستونی جدول؛ خروجی دقیقاً همان ردیف‌های فیلترشده است
    search: str = Query(default="", max_length=100),
    name: str = Query(default="", max_length=100),
    national_id: str = Query(default="", max_length=20),
    mobile: str = Query(default="", max_length=20),
    province_code: str = Query(default="", max_length=2),
    rank: str = Query(default="", max_length=50),
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*VIEW_ROLES)),
):
    """خروجی اکسل فهرست مشاوران + وضعیت مجوز/قرارداد فعال؛ فیلترها اختیاری."""
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from openpyxl.utils import get_column_letter

    today = date.today()
    q = select(Counselor)
    if specialty.strip():
        q = q.where(Counselor.specialty.ilike(f"%{specialty.strip()}%"))
    if branch_id:
        q = q.where(Counselor.branch_id == branch_id)
    if status.strip():
        if status not in ("active", "inactive", "suspended"):
            raise HTTPException(status_code=422, detail="وضعیت نامعتبر است")
        q = q.where(Counselor.status == status)
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.where(or_(Counselor.counselor_code.ilike(like), Counselor.first_name.ilike(like), Counselor.last_name.ilike(like)))
    q = _apply_column_filters(
        q, name=name, national_id=national_id, mobile=mobile,
        province_code=province_code, rank=rank, status="",
    )
    counselors = db.scalars(q.order_by(Counselor.counselor_code)).all()

    # وضعیت انقضا برای فیلتر و ستون گزارش
    expiry_by_counselor = {
        uuid.UUID(x["counselor_id"]): x
        for x in _counselor_expiry_report(db, today, 3650)
    }
    # قرارداد فعال هر مشاور
    contracts: dict = {}
    if counselors:
        crows = db.scalars(
            select(CounselorContract).where(
                CounselorContract.counselor_id.in_([c.id for c in counselors]),
                CounselorContract.is_active.is_(True),
            )
        ).all()
        contracts = {r.counselor_id: r for r in crows}

    if expiring_within_days is not None:
        counselors = [
            c for c in counselors
            if (x := expiry_by_counselor.get(c.id)) is not None and x["days_left"] <= expiring_within_days
        ]

    wb = Workbook()
    ws = wb.active
    ws.title = "مشاوران"
    ws.sheet_view.rightToLeft = True
    headers = [
        "کد مشاور", "نام", "نام خانوادگی", "کد ملی", "تخصص", "مدرک", "عنوان حرفه‌ای",
        "شماره مجوز", "انقضای مجوز", "روز تا انقضا", "وضعیت مجوز",
        "موبایل کاری", "ایمیل", "شعبه", "استان", "وضعیت", "ظرفیت",
        "شماره قرارداد (پروفایل)", "قرارداد فعال", "نسخهٔ قرارداد", "پایان قرارداد فعال",
        "سهم مرکز ٪", "سهم مشاور ٪",
    ]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True)
    for c in counselors:
        branch_title = None
        if c.branch_id:
            b = db.get(Branch, c.branch_id)
            branch_title = b.name if b else None
        # فاز ۱۳۲ — فالبک استان از شعبهٔ متصل (هماهنگ با ستون استان پنل)
        prov_code = c.province_code
        if not prov_code and c.branch_id:
            b2 = db.get(Branch, c.branch_id)
            if b2 is not None and b2.province_code:
                prov_code = b2.province_code
        province_name = None
        if prov_code:
            p = db.scalar(select(Province).where(Province.code == prov_code))
            province_name = p.name if p else None
        exp = expiry_by_counselor.get(c.id)
        days = exp["days_left"] if exp else None
        severity = exp["severity"] if exp else None
        contract = contracts.get(c.id)
        ws.append([
            c.counselor_code, c.first_name, c.last_name, c.national_id or "",
            c.specialty or "", c.degree or "", c.professional_title or "",
            c.license_number or "",
            c.license_expiry_date.isoformat() if c.license_expiry_date else "",
            days if days is not None else "",
            SEVERITY_LABELS.get(severity, "") if severity else ("بدون محدودیت" if c.license_expiry_date is None else ""),
            c.work_mobile or "", c.email or "", branch_title or "", province_name or "",
            c.status, c.capacity or "",
            c.contract_number or "",
            contract.title if contract else "",
            contract.version_no if contract else "",
            contract.end_date.isoformat() if contract and contract.end_date else "",
            contract.share_center_pct if contract and contract.share_center_pct is not None else "",
            contract.share_counselor_pct if contract and contract.share_counselor_pct is not None else "",
        ])
    # عرض ستون‌ها + دکمهٔ فیلتر اکسل روی سرستون‌ها (فاز ۱۳۲)
    for col in ws.columns:
        width = max((len(str(cell.value or "")) for cell in col), default=10)
        ws.column_dimensions[col[0].column_letter].width = min(max(width + 2, 10), 42)
    ws.auto_filter.ref = f"A1:{get_column_letter(ws.max_column)}{ws.max_row}"
    ws.freeze_panes = "A2"

    buf = BytesIO()
    wb.save(buf)
    record_audit(db, action="counselor.exported", actor_user_id=actor.id,
                 entity_type="counselor", entity_id=None,
                 detail={"rows": len(counselors), "filters": {
                     "specialty": specialty, "branch_id": str(branch_id) if branch_id else None,
                     "status": status, "expiring_within_days": expiring_within_days}})
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="rosedoctor-counselors.xlsx"'},
    )


# ---------------------------------------------------------------------------
# فاز ۱۳۲ - مقایسهٔ فهرست مشاوران با فایل اکسل کارفرما
# (خواستهٔ کارفرما: چه کسانی در سیستم هستند اما در فایل اکسل نیستند و برعکس؛
# کلید تطبیق = کد ملی معتبر، بدون هیچ درج/تغییری در داده‌ها)
# ---------------------------------------------------------------------------

def _compare_payload(db: Session, data: bytes) -> dict:
    """فایل را همانند ورود گروهی می‌خواند (بدون درج) و با کد ملی مقایسه می‌کند."""
    rows, err = ci.parse_file(data)
    if err:
        raise HTTPException(status_code=422, detail=err)

    invalid_rows: list[dict] = []
    file_by_nid: dict[str, dict] = {}
    for r in rows:
        v = r["values"]
        name = (v.get("نام و نام خانوادگی") or "").strip()
        nid = (v.get("کد ملی") or "").strip()
        mobile = (v.get("شماره تماس") or "").strip()
        entry = {"row": r["row_number"], "name": name,
                 "national_id": nid or None, "mobile": mobile or None}
        if not nid:
            invalid_rows.append({**entry, "reason": "کد ملی درج نشده است"})
        elif not ci.is_valid_national_id(nid):
            invalid_rows.append({**entry, "reason": "کد ملی معتبر نیست (رقم کنترل)"})
        else:
            file_by_nid.setdefault(nid, entry)

    counselors = db.scalars(select(Counselor)).all()
    provinces = {p.code: p.name for p in db.scalars(select(Province)).all()}
    branch_prov = {b.id: b.province_code for b in db.scalars(select(Branch)).all() if b.province_code}

    def _prov(c: Counselor) -> str | None:
        code = c.province_code or branch_prov.get(c.branch_id)
        return provinces.get(code) if code else None

    db_by_nid = {c.national_id: c for c in counselors if c.national_id}

    only_in_system: list[dict] = []
    for c in counselors:
        if c.national_id and c.national_id in file_by_nid:
            continue
        only_in_system.append({
            "counselor_code": c.counselor_code,
            "name": f"{c.first_name} {c.last_name}".strip(),
            "national_id": c.national_id,
            "mobile": c.work_mobile,
            "province": _prov(c),
            "status": c.status,
            "bookable": is_counselor_bookable(db, c),
        })

    only_in_file = [e for nid, e in file_by_nid.items() if nid not in db_by_nid]
    in_both = sum(1 for nid in file_by_nid if nid in db_by_nid)

    return {
        "file_total": len(rows),
        "file_unique": len(file_by_nid),
        "invalid_rows": invalid_rows,
        "system_total": len(counselors),
        "in_both": in_both,
        "only_in_system": only_in_system,
        "only_in_file": only_in_file,
    }


def _compare_workbook(payload: dict) -> bytes:
    """اکسل چهارشتی: خلاصه، فقط در سیستم، فقط در فایل، ردیف‌های نامعتبر."""
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from openpyxl.utils import get_column_letter

    wb = Workbook()

    ws = wb.active
    ws.title = "خلاصه"
    ws.sheet_view.rightToLeft = True
    ws.append(["مقایسهٔ مشاوران سیستم با فایل اکسل"])
    ws.append([])
    summary = [
        ("تعداد ردیف‌های فایل", payload["file_total"]),
        ("کدملی یکتای معتبر در فایل", payload["file_unique"]),
        ("ردیف‌های فایل با کدملی نامعتبر یا خالی", len(payload["invalid_rows"])),
        ("کل مشاوران سیستم", payload["system_total"]),
        ("در هر دو (بر اساس کد ملی)", payload["in_both"]),
        ("فقط در سیستم (در فایل نیست)", len(payload["only_in_system"])),
        ("فقط در فایل (در سیستم نیست)", len(payload["only_in_file"])),
    ]
    for label, value in summary:
        ws.append([label, value])
    ws["A1"].font = Font(bold=True, size=12)
    for row in ws.iter_rows(min_row=3, max_row=2 + len(summary), max_col=1):
        row[0].font = Font(bold=True)
    ws.column_dimensions["A"].width = 40

    def _sheet(title: str, headers: list[str], rows_: list[list]) -> None:
        s = wb.create_sheet(title)
        s.sheet_view.rightToLeft = True
        s.append(headers)
        for cell in s[1]:
            cell.font = Font(bold=True)
        for r in rows_:
            s.append(r)
        for col in s.columns:
            width = max((len(str(c.value or "")) for c in col), default=10)
            s.column_dimensions[col[0].column_letter].width = min(max(width + 2, 10), 42)
        s.auto_filter.ref = f"A1:{get_column_letter(s.max_column)}{max(s.max_row, 1)}"
        s.freeze_panes = "A2"

    _sheet(
        "فقط در سیستم",
        ["کد مشاور", "نام و نام خانوادگی", "کد ملی", "موبایل", "استان", "وضعیت", "قابل رزرو"],
        [[r["counselor_code"], r["name"], r["national_id"] or "", r["mobile"] or "",
          r["province"] or "", r["status"], "بله" if r["bookable"] else "خیر"]
         for r in payload["only_in_system"]],
    )
    _sheet(
        "فقط در فایل",
        ["ردیف فایل", "نام و نام خانوادگی", "کد ملی", "موبایل"],
        [[r["row"], r["name"], r["national_id"] or "", r["mobile"] or ""]
         for r in payload["only_in_file"]],
    )
    _sheet(
        "ردیف‌های نامعتبر فایل",
        ["ردیف فایل", "نام", "کد ملی", "موبایل", "علت"],
        [[r["row"], r["name"], r["national_id"] or "", r["mobile"] or "", r["reason"]]
         for r in payload["invalid_rows"]],
    )

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


@router.post("/compare-xlsx")
async def compare_counselors_xlsx(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    """فاز ۱۳۲ — مقایسهٔ فایل اکسل کارفرما با فهرست مشاوران (بدون هیچ درجی)."""
    data = await file.read()
    payload = _compare_payload(db, data)
    record_audit(db, action="counselor.compare", actor_user_id=actor.id,
                 entity_type="counselor", entity_id=None,
                 detail={"file": file.filename,
                         "only_in_system": len(payload["only_in_system"]),
                         "only_in_file": len(payload["only_in_file"])})
    return payload


@router.post("/compare-export.xlsx")
async def compare_export_counselors_xlsx(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*VIEW_ROLES)),
):
    """فاز ۱۳۲ — همان مقایسه با خروجی اکسل چندشتی برای گزارش/بایگانی."""
    data = await file.read()
    payload = _compare_payload(db, data)
    content = _compare_workbook(payload)
    record_audit(db, action="counselor.compare_exported", actor_user_id=actor.id,
                 entity_type="counselor", entity_id=None,
                 detail={"file": file.filename, "rows": len(payload["only_in_system"])})
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="rosedoctor-counselors-compare.xlsx"'},
    )


# ---------------------------------------------------------------------------
# فاز ۱۰۶ - COUN-05: قرارداد نسخه‌دار مشاور (append-only؛ بند ۲-۳ گ۸ سند)
# ---------------------------------------------------------------------------

class ContractCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    contract_number: str | None = Field(default=None, max_length=100)
    start_date: date | None = None
    end_date: date | None = None
    share_center_pct: int | None = Field(default=None, ge=0, le=100)
    share_counselor_pct: int | None = Field(default=None, ge=0, le=100)
    file_path: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=1000)


def _contract_out(c: CounselorContract) -> dict:
    return {
        "id": str(c.id),
        "counselor_id": str(c.counselor_id),
        "version_no": c.version_no,
        "title": c.title,
        "contract_number": c.contract_number,
        "start_date": c.start_date.isoformat() if c.start_date else None,
        "end_date": c.end_date.isoformat() if c.end_date else None,
        "share_center_pct": c.share_center_pct,
        "share_counselor_pct": c.share_counselor_pct,
        "file_path": c.file_path,
        "notes": c.notes,
        "is_active": c.is_active,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


@router.get("/{counselor_id}/contracts")
def list_contracts(
    counselor_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor=Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    """نسخه‌های قرارداد مشاور — سوابق کامل حفظ می‌شود؛ آخرین نسخه فعال است."""
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    rows = db.scalars(
        select(CounselorContract)
        .where(CounselorContract.counselor_id == counselor_id)
        .order_by(CounselorContract.version_no.desc())
    ).all()
    return {"items": [_contract_out(r) for r in rows], "total": len(rows)}


@router.post("/{counselor_id}/contracts", status_code=201)
def add_contract_version(
    counselor_id: uuid.UUID,
    payload: ContractCreate,
    db: Session = Depends(get_db),
    actor=Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """ثبت نسخهٔ جدید قرارداد؛ نسخه‌های قبلی غیرفعال (نه حذف) می‌شوند."""
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    if payload.end_date and payload.start_date and payload.end_date < payload.start_date:
        raise HTTPException(status_code=422, detail="پایان قرارداد نمی‌تواند قبل از شروع آن باشد")
    next_no = (db.scalar(
        select(func.max(CounselorContract.version_no))
        .where(CounselorContract.counselor_id == counselor_id)
    ) or 0) + 1
    # append-only: سوابق قبلی حفظ، فقط پرچم فعال می‌چرخد
    for row in db.scalars(
        select(CounselorContract).where(
            CounselorContract.counselor_id == counselor_id,
            CounselorContract.is_active.is_(True),
        )
    ).all():
        row.is_active = False
    row = CounselorContract(
        counselor_id=counselor_id, version_no=next_no, title=payload.title.strip(),
        contract_number=payload.contract_number, start_date=payload.start_date,
        end_date=payload.end_date, share_center_pct=payload.share_center_pct,
        share_counselor_pct=payload.share_counselor_pct, file_path=payload.file_path,
        notes=payload.notes, is_active=True, created_by=actor.id,
    )
    db.add(row)
    db.flush()
    # هم‌ترازی فیلد شمارهٔ قرارداد پروفایل با نسخهٔ فعال (سازگاری گزارش‌های قبلی)
    if payload.contract_number and payload.contract_number != c.contract_number:
        c.contract_number = payload.contract_number
    db.commit()
    record_audit(db, action="counselor.contract_version_added", actor_user_id=actor.id,
                 entity_type="counselor_contract", entity_id=str(row.id),
                 detail={"counselor_id": str(counselor_id), "version_no": next_no,
                         "title": row.title})
    return _contract_out(row)


@router.get("/{counselor_id}")
def get_counselor(counselor_id: uuid.UUID, db: Session = Depends(get_db), _actor=Depends(require_roles(*VIEW_ROLES))) -> dict:
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    return _out(c, db)


@router.patch("/{counselor_id}")
def update_counselor(counselor_id: uuid.UUID, payload: CounselorUpdate, db: Session = Depends(get_db), actor=Depends(require_roles(*MANAGE_ROLES))) -> dict:
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    changed: list[str] = []
    data = payload.model_dump(exclude_unset=True)
    if "status" in data and data["status"] is not None:
        if data["status"] not in ("active", "inactive", "suspended"):
            raise HTTPException(status_code=422, detail="وضعیت نامعتبر است")
        c.status = data["status"]
        changed.append("status")
        # فاز ۱۲۴d — همگامی حساب کاربر با فعال‌سازی: فعال‌سازی مشاور، حسابِ
        # DISABLED‌شده (مثلاً توسط seed پیشین) را دوباره فعال می‌کند تا ورود
        # مشاور ممکن شود؛ تعلیق صریح حساب را غیرفعال می‌کند؛ «غیرفعال» فقط
        # از فهرست عمومی خارج می‌کند و حساب را دست نمی‌زند.
        if c.user_id:
            u = db.get(User, c.user_id)
            if u is not None:
                if data["status"] == "active" and u.status != UserStatus.ACTIVE:
                    u.status = UserStatus.ACTIVE
                    changed.append("user_status=active")
                elif data["status"] == "suspended" and u.status != UserStatus.DISABLED:
                    u.status = UserStatus.DISABLED
                    changed.append("user_status=disabled")
    # فاز ۱۲۴d — تأیید/رد مجوز پایه (B05): ورود به فهرست قابل رزرو عمومی
    if "license_verified" in data and data["license_verified"] is not None:
        c.license_verified = bool(data["license_verified"])
        changed.append("license_verified")
    if data.get("province_code") is not None:
        _validate_province(db, data["province_code"])
    for f in ("professional_title", "degree", "specialty", "license_number", "work_mobile", "email", "capacity", "license_expiry_date", "service_location_id",
              "province_code", "professional_rank", "contract_number", "sheba_number", "detailed_code"):
        if f in data and data[f] is not None:
            setattr(c, f, data[f])
            changed.append(f)
    # فاز ۱۳۱ — تأیید/رد مجوز پایه (B05): اهرم مستقیم فعال‌سازی رزرو در پنل
    if "license_verified" in data and data["license_verified"] is not None:
        c.license_verified = bool(data["license_verified"])
        changed.append("license_verified")
    db.commit()
    record_audit(db, action="counselor.updated", actor_user_id=actor.id, entity_type="counselor", entity_id=str(c.id), detail={"changed": changed})
    return _out(c, db)


# ---------------------------------------------------------------- فاز ۱۲۴d - فعال‌سازی گروهی

class CounselorBulkStatus(BaseModel):
    """فعال‌سازی/غیرفعال‌سازی گروهی مشاوران — ترمیم دسته‌ای بارگذاری اکسل."""
    counselor_ids: list[uuid.UUID] = Field(min_length=1, max_length=5000)
    status: str = Field(pattern="^(active|inactive)$")
    # تأیید مجوز پایه برای ورود به فهرست قابل رزرو عمومی (B05)؛ None = دست‌نخورده
    license_verified: bool | None = None


@router.post("/bulk-status")
def bulk_counselor_status(payload: CounselorBulkStatus, db: Session = Depends(get_db), actor=Depends(require_roles(*MANAGE_ROLES))) -> dict:
    """اعمال وضعیت روی چند مشاور به‌صورت یکجا + همگامی حساب کاربر.

    برای بارگذاری‌های بزرگ (مثلاً ۱۰۰۰ مشاور اکسلی) به‌جای فعال‌سازی تک‌تک
    در پنل؛ با license_verified=true مشاوران بلافاصله در «لیست مشاوره‌ها»ی
    قابل رزرو عمومی ظاهر می‌شوند (B05).
    """
    updated = 0
    users_reenabled = 0
    missing: list[str] = []
    seen: set[uuid.UUID] = set()
    for cid in payload.counselor_ids:
        if cid in seen:
            continue
        seen.add(cid)
        c = db.get(Counselor, cid)
        if c is None:
            missing.append(str(cid))
            continue
        if c.status != payload.status:
            c.status = payload.status
        if payload.license_verified is not None:
            c.license_verified = bool(payload.license_verified)
        if c.user_id:
            u = db.get(User, c.user_id)
            if u is not None and payload.status == "active" and u.status != UserStatus.ACTIVE:
                u.status = UserStatus.ACTIVE
                users_reenabled += 1
        updated += 1
    db.commit()
    record_audit(db, action="counselor.bulk_status", actor_user_id=actor.id,
                 entity_type="counselor",
                 detail={"count": updated, "status": payload.status,
                         "license_verified": payload.license_verified,
                         "users_reenabled": users_reenabled, "missing": len(missing)})
    return {"updated": updated, "users_reenabled": users_reenabled, "missing": missing}


# ---------------- فاز ۲۸ - B05: مدارک و صلاحیت مشاور ----------------

class CredentialCreate(BaseModel):
    kind: str = Field(default=CredentialKind.LICENSE, max_length=50)
    title: str = Field(min_length=2, max_length=200)
    license_number: str | None = Field(default=None, max_length=100)
    issued_at: date | None = None
    expires_at: date | None = None
    file_path: str | None = Field(default=None, max_length=255)


def _cred_out(c: CounselorCredential) -> dict:
    return {
        "id": str(c.id),
        "counselor_id": str(c.counselor_id),
        "kind": c.kind,
        "title": c.title,
        "license_number": c.license_number,
        "issued_at": c.issued_at.isoformat() if c.issued_at else None,
        "expires_at": c.expires_at.isoformat() if c.expires_at else None,
        "file_path": c.file_path,
        "verification_status": c.verification_status,
        "reviewed_at": c.reviewed_at.isoformat() if c.reviewed_at else None,
        "review_note": c.review_note,
    }


@router.get("/{counselor_id}/credentials")
def list_credentials(counselor_id: uuid.UUID, db: Session = Depends(get_db), _actor=Depends(require_roles(*VIEW_ROLES))) -> dict:
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    items = db.scalars(
        select(CounselorCredential)
        .where(CounselorCredential.counselor_id == counselor_id)
        .order_by(CounselorCredential.created_at.desc())
    ).all()
    return {"items": [_cred_out(x) for x in items], "total": len(items)}


@router.post("/{counselor_id}/credentials", status_code=201)
def add_credential(counselor_id: uuid.UUID, payload: CredentialCreate, db: Session = Depends(get_db), actor=Depends(require_roles(*MANAGE_ROLES))) -> dict:
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    if payload.kind not in CredentialKind.ALL:
        raise HTTPException(status_code=422, detail="نوع مدرک نامعتبر است")
    if payload.expires_at and payload.issued_at and payload.expires_at < payload.issued_at:
        raise HTTPException(status_code=422, detail="تاریخ انقضا نمی‌تواند قبل از تاریخ صدور باشد")
    cred = CounselorCredential(
        counselor_id=counselor_id,
        kind=payload.kind,
        title=payload.title.strip(),
        license_number=payload.license_number,
        issued_at=payload.issued_at,
        expires_at=payload.expires_at,
        file_path=payload.file_path,
        verification_status=CredentialVerificationStatus.PENDING,
    )
    db.add(cred)
    db.commit()
    record_audit(db, action="credential.created", actor_user_id=actor.id,
                 entity_type="counselor_credential", entity_id=str(cred.id),
                 detail={"counselor_id": str(counselor_id), "kind": cred.kind})
    # فاز ۱۳۲ — همگام‌سازی خودکار مدرک با کارتابل رزپرو (fail-soft)
    rosepro_sync.fire_credential(c, cred, rosepro_sync.STATUS_PENDING)
    return _cred_out(cred)

# ---------------------------------------------------------------------------
# فاز ۷۴ — روزها و ساعت‌های مشاورهٔ هر مشاور
# مشاور در کارتابل خودش (/worklist) بازه‌های هفتگی‌اش را تعریف می‌کند و
# نوبت‌دهی/رزرو آنلاین فقط در همین بازه‌ها پذیرفته می‌شود.
# ---------------------------------------------------------------------------
PERSIAN_WEEKDAYS: dict[int, str] = {
    5: "شنبه", 6: "یکشنبه", 0: "دوشنبه", 1: "سه‌شنبه",
    2: "چهارشنبه", 3: "پنجشنبه", 4: "جمعه",
}


class AvailabilityWindow(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_time: str = Field(min_length=4, max_length=5)  # "HH:MM"
    end_time: str = Field(min_length=4, max_length=5)  # "HH:MM"
    is_active: bool = True


class AvailabilitySet(BaseModel):
    items: list[AvailabilityWindow] = Field(default_factory=list)


def _parse_hhmm(raw: str, what: str) -> dtime:
    try:
        hh, mm = raw.strip().split(":")
        return dtime(int(hh), int(mm))
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=f"ساعت {what} نامعتبر است (قالب HH:MM)") from exc


def _availability_out(rows: list[CounselorAvailability]) -> dict:
    items = [
        {
            "id": str(r.id),
            "weekday": r.weekday,
            "weekday_name": PERSIAN_WEEKDAYS.get(r.weekday, str(r.weekday)),
            "start_time": r.start_time.strftime("%H:%M"),
            "end_time": r.end_time.strftime("%H:%M"),
            "is_active": bool(r.is_active),
        }
        for r in rows
    ]
    # ترتیب هفتهٔ ایرانی: شنبه … جمعه
    order = {5: 0, 6: 1, 0: 2, 1: 3, 2: 4, 3: 5, 4: 6}
    items.sort(key=lambda x: (order.get(x["weekday"], 9), x["start_time"]))
    return {"items": items}


def _counselor_of_user(db: Session, user) -> Counselor | None:
    return db.scalar(select(Counselor).where(Counselor.user_id == user.id))


@router.get("/me/availability")
def my_availability(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """بازه‌های هفتگی مشاور جاری (کارتابل مشاور)."""
    c = _counselor_of_user(db, actor)
    if c is None:
        return {"items": [], "counselor_id": None, "configured": False}
    rows = db.scalars(
        select(CounselorAvailability)
        .where(CounselorAvailability.counselor_id == c.id)
        .order_by(CounselorAvailability.weekday, CounselorAvailability.start_time)
    ).all()
    return {**_availability_out(rows), "counselor_id": str(c.id), "configured": True}


@router.put("/me/availability")
def set_my_availability(
    payload: AvailabilitySet,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """جایگزینی کامل بازه‌های هفتگی مشاور جاری."""
    c = _counselor_of_user(db, actor)
    if c is None:
        raise HTTPException(status_code=404, detail="پروندهٔ مشاور برای حساب شما یافت نشد")
    windows: list[tuple[int, dtime, dtime, bool]] = []
    seen: set[tuple[int, str]] = set()
    for w in payload.items:
        st = _parse_hhmm(w.start_time, "شروع")
        en = _parse_hhmm(w.end_time, "پایان")
        if en <= st:
            raise HTTPException(status_code=422, detail="ساعت پایان هر بازه باید بعد از ساعت شروع باشد")
        if w.weekday in seen:
            # چند بازه در یک روز مجاز است ولی همان ساعت شروع تکراری نیست
            pass
        key = (w.weekday, st.strftime("%H:%M"))
        if key in seen:
            raise HTTPException(status_code=409, detail="برای یک روز نمی‌توان دو بازه با ساعت شروع یکسان ثبت کرد")
        seen.add(key)
        windows.append((w.weekday, st, en, w.is_active))
    for row in db.scalars(
        select(CounselorAvailability).where(CounselorAvailability.counselor_id == c.id)
    ).all():
        db.delete(row)
    for weekday, st, en, active in windows:
        db.add(
            CounselorAvailability(
                counselor_id=c.id, weekday=weekday, start_time=st, end_time=en, is_active=active
            )
        )
    db.commit()
    record_audit(db, action="counselor.availability_updated", actor_user_id=actor.id,
                 entity_type="counselor", entity_id=str(c.id),
                 detail={"windows": len(windows)})
    rows = db.scalars(
        select(CounselorAvailability)
        .where(CounselorAvailability.counselor_id == c.id)
        .order_by(CounselorAvailability.weekday, CounselorAvailability.start_time)
    ).all()
    return {**_availability_out(rows), "counselor_id": str(c.id), "configured": True}


@router.get("/{counselor_id}/availability")
def counselor_availability(
    counselor_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles("SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "RECEPTION", "COUNSELOR")),
) -> dict:
    """بازه‌های هفتگی یک مشاور — برای پذیرش/مدیر هنگام ثبت نوبت."""
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    rows = db.scalars(
        select(CounselorAvailability)
        .where(CounselorAvailability.counselor_id == c.id)
        .order_by(CounselorAvailability.weekday, CounselorAvailability.start_time)
    ).all()
    return {**_availability_out(rows), "counselor_id": str(c.id), "configured": bool(rows)}
