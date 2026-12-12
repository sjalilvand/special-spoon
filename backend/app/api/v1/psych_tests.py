"""فاز ۳۵ - B37 سند جامع: تست روان‌شناسی و تفسیر — تصمیم D08 (ناظر علمی).

قواعد پذیرش:
- ساخت/ویرایش ابزار، سؤال و بازه تفسیر: مدیر (SYSTEM_ADMIN/ORG_MANAGER)؛
- «انتشار ابزار علمی فقط با تأیید ناظر علمی»: draft → pending_review
  (ارسال برای بازبینی توسط مدیر) → published | rejected — فقط نقش
  TECHNICAL_SUPERVISOR می‌تواند review کند (مدیر ۴۰۳)؛ بازرسی با
  یادداشت و هویت ناظر ثبت می‌شود؛
- تأیید ابزار بدون سؤال یا بدون حداقل یک بازه تفسیر ممنوع (۴۲۲)؛
  ویرایش ابزار منتشرشده → بازگشت به draft (نسخه علمی باید دوباره
  تأیید شود)؛
- برگزاری فقط ابزار منتشرشده؛ پاسخ‌ها اندیس گزینه‌اند؛ نمره = جمع
  امتیاز گزینه‌ها؛ تفسیر از بازه‌های ثبت‌شده (اولین بازه شامل نمره)؛
  نتیجه snapshot می‌شود؛ فهرست عمومی فقط منتشرشده‌ها.
"""
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_current_user_optional, get_db, require_roles
from app.models.payment import OrderStatus  # noqa: F401 — در دسترس بودن ثابت
from app.services import payments as pay_service
from app.models.org_contract import Organization
from app.models.org_program import OrgProgram, OrgProgramMember, OrgProgramTest
from app.models.psych_test import (
    PsychAttempt,
    PsychInterpretation,
    PsychQuestion,
    PsychScale,
    PsychStatus,
    PsychTest,
)
from app.models.topics import Topic
from app.models.user import User
from app.services.psych_report import build_report_payload

router = APIRouter(tags=["psych-tests"])

MANAGE_ROLES = ("SYSTEM_ADMIN", "ORG_MANAGER")
VIEW_ROLES = (*MANAGE_ROLES, "TECHNICAL_SUPERVISOR", "RECEPTION", "COUNSELOR")
REVIEWER_ROLES = ("TECHNICAL_SUPERVISOR",)  # D08: ناظر علمی

_SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$")


def _validate_slug(slug: str) -> str:
    s = slug.strip().lower()
    if not _SLUG_RE.match(s):
        raise HTTPException(
            status_code=422, detail="slug فقط حروف کوچک لاتین، عدد و خط تیره است"
        )
    return s


def _test_out(db: Session, t: PsychTest, *, with_counts: bool = True) -> dict:
    topic = db.get(Topic, t.topic_id) if t.topic_id else None
    reviewer = db.get(User, t.reviewed_by) if t.reviewed_by else None
    out = {
        "id": str(t.id),
        "slug": t.slug,
        "title": t.title,
        "description": t.description,
        "topic_id": str(t.topic_id) if t.topic_id else None,
        "topic_name": topic.name if topic else None,
        # فاز ۵۰ - متادیتای کاتالوگ
        "code": t.code,
        "age_range": t.age_range,
        "estimated_minutes": t.estimated_minutes,
        "accent_color": t.accent_color,
        "sort_order": t.sort_order,
        "status": t.status,
        "review_note": t.review_note,
        "reviewed_by": reviewer.display_name if reviewer else None,
        "reviewed_at": t.reviewed_at.isoformat() if t.reviewed_at else None,
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }
    if with_counts:
        out["question_count"] = int(
            db.scalar(select(func.count()).select_from(PsychQuestion).where(PsychQuestion.test_id == t.id)) or 0
        )
        out["interpretation_count"] = int(
            db.scalar(select(func.count()).select_from(PsychInterpretation).where(PsychInterpretation.test_id == t.id)) or 0
        )
        out["attempt_count"] = int(
            db.scalar(select(func.count()).select_from(PsychAttempt).where(PsychAttempt.test_id == t.id)) or 0
        )
    out.update(_pricing_out(t))  # فاز ۱۲۰ — قیمت برای فرم‌ساز
    return out


def _question_out(q: PsychQuestion) -> dict:
    return {
        "id": str(q.id),
        "test_id": str(q.test_id),
        "prompt": q.prompt,
        "options": q.options or [],
        "subscale": q.subscale,
        # فاز ۸۳ - مسیر فایل تصویر هم برمی‌گردد تا فرم‌ساز در ذخیرهٔ بعدی آن را حفظ کند
        "image_path": q.image_path,
        # فاز ۵۰ - عکس پیوست سؤال (URL آماده)
        "image_url": f"/api/v1/public/psych-images/{q.image_path}" if q.image_path else None,
        "sort_order": q.sort_order,
    }


def _interp_out(i: PsychInterpretation) -> dict:
    return {
        "id": str(i.id),
        "test_id": str(i.test_id),
        "score_min": i.score_min,
        "score_max": i.score_max,
        "label": i.label,
        "guidance": i.guidance,
        "sort_order": i.sort_order,
    }


def _subscale_maxes(db: Session, test_id: uuid.UUID) -> dict[str, int]:
    """فاز ۸۳ - بیشینهٔ نمرهٔ هر زیرمقیاس از سؤال‌های ابزار — {نام: بیشینه}.

    کاربرِ آزمون‌دهنده نام زیرمقیاس‌ها را نمی‌بیند (بدون سوگیری)، ولی نمودار
    ریزنمرهٔ نتیجه به «از X» نیاز دارد؛ پس بیشینه‌ها در خروجی نتیجه برگردانده
    می‌شود بدون افشای نگاشت سؤال → زیرمقیاس.
    """
    rows = db.scalars(
        select(PsychQuestion).where(PsychQuestion.test_id == test_id)
    ).all()
    maxes: dict[str, int] = {}
    for q in rows:
        if not q.subscale:
            continue
        qmax = max((int(o.get("score", 0)) for o in (q.options or [])), default=0)
        maxes[q.subscale] = maxes.get(q.subscale, 0) + max(qmax, 0)
    return maxes


def _attempt_out(a: PsychAttempt, db: Session | None = None) -> dict:
    out: dict = {
        "id": str(a.id),
        "test_id": str(a.test_id),
        "user_id": str(a.user_id),
        "score": int(a.score or 0),
        "interpretation_label": a.interpretation_label,
        "interpretation_guidance": a.interpretation_guidance,
        "subscale_scores": a.subscale_scores,
        # فاز ۸۳ - بیشینهٔ هر زیرمقیاس (بدون افشای نگاشت سؤال‌ها)
        "subscale_maxes": _subscale_maxes(db, a.test_id) if db is not None else None,
        "demographics": a.demographics,
        # فاز ۶۳ - گزارش تحلیلی چندلایه (snapshot)
        "result_payload": a.result_payload,
        # فاز ۷۰ - نتیجهٔ دیده‌شده + پروندهٔ متصل
        "viewed_at": a.viewed_at.isoformat() if a.viewed_at else None,
        "case_id": str(a.case_id) if a.case_id else None,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }
    # فاز ۱۲۰ - اسلاگ ابزار برای کارنامهٔ سایت عمومی (دسترسی سریع به ابزار)
    if db is not None:
        try:
            t_row = db.get(PsychTest, a.test_id)
            out["test_slug"] = t_row.slug if t_row else None
            out["test_title"] = t_row.title if t_row else None
        except Exception:  # noqa: BLE001
            pass
    return out


# ---------------------------------------------------------------- schemas
class PsychTestCreate(BaseModel):
    slug: str = Field(min_length=2, max_length=120)
    title: str = Field(min_length=2, max_length=300)
    description: str | None = Field(default=None, max_length=20_000)
    topic_id: uuid.UUID | None = None
    # فاز ۱۲۰ — فروش در سایت عمومی (price_amount=0 یعنی رایگان)
    price_amount: int = Field(default=0, ge=0, le=9_999_999_999)
    discount_percent: int = Field(default=0, ge=0, le=100)


class PsychTestUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=300)
    description: str | None = Field(default=None, max_length=20_000)
    topic_id: uuid.UUID | None = None
    # فاز ۸۳ - متادیتای کاتالوگ هم از فرم‌ساز گرافیکی قابل ویرایش است
    code: str | None = Field(default=None, max_length=60)
    age_range: str | None = Field(default=None, max_length=120)
    estimated_minutes: int | None = Field(default=None, ge=1, le=600)
    accent_color: str | None = Field(default=None, max_length=20)
    # فاز ۱۲۰ — قیمت/تخفیف؛ تغییر قیمت محتوای علمی نیست و منتشرشده را پیش‌نویس نمی‌کند
    price_amount: int | None = Field(default=None, ge=0, le=9_999_999_999)
    discount_percent: int | None = Field(default=None, ge=0, le=100)


class PsychReviewAction(BaseModel):
    approve: bool
    note: str | None = Field(default=None, max_length=1000)


class QuestionCreate(BaseModel):
    prompt: str = Field(min_length=3, max_length=1000)
    options: list[dict] = Field(min_length=2, max_length=10)  # [{"label","score"}]
    subscale: str | None = Field(default=None, max_length=100)
    sort_order: int = Field(default=0, ge=0)


class InterpretationCreate(BaseModel):
    score_min: int = Field(ge=0)
    score_max: int = Field(ge=0)
    label: str = Field(min_length=2, max_length=200)
    guidance: str | None = Field(default=None, max_length=1000)
    sort_order: int = Field(default=0, ge=0)


class AttemptCreate(BaseModel):
    answers: list[int] = Field(min_length=1)
    # فاز ۵۰ - مشخصات اولیه (فرم مرجع): کلیدهای gender/age/education/marital
    demographics: dict | None = None


# ---------------------------------------------------------------- فاز ۸۳ schemas
class QuestionReplaceItem(BaseModel):
    """یک سؤال در جایگزینی کامل — id موجود یعنی ویرایش؛ بدون id یعنی سؤال جدید."""

    id: str | None = None
    prompt: str = Field(min_length=1, max_length=1000)
    options: list[dict] = Field(min_length=2, max_length=10)  # [{"label","score"}]
    subscale: str | None = Field(default=None, max_length=100)
    image_path: str | None = Field(default=None, max_length=300)


class QuestionsReplace(BaseModel):
    items: list[QuestionReplaceItem] = Field(max_length=500)


class InterpretationReplaceItem(BaseModel):
    id: str | None = None
    score_min: int = Field(ge=0)
    score_max: int = Field(ge=0)
    label: str = Field(min_length=1, max_length=200)
    guidance: str | None = Field(default=None, max_length=1000)


class InterpretationsReplace(BaseModel):
    items: list[InterpretationReplaceItem] = Field(max_length=100)


class ScaleLevelItem(BaseModel):
    min: int
    max: int
    label: str = Field(min_length=1, max_length=200)
    text: str = Field(default="", max_length=4000)
    guidance: str | None = Field(default=None, max_length=2000)


class ScaleNode(BaseModel):
    """گره مقیاس — children بازگشتی (domain → وجه‌ها)."""

    key: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    match_names: list[str] | None = Field(default=None, max_length=60)
    levels: list[ScaleLevelItem] | None = Field(default=None, max_length=20)
    direction: str = Field(default="balanced")
    color: str | None = Field(default=None, max_length=20)
    children: list["ScaleNode"] = Field(default_factory=list, max_length=60)


class ScalesReplace(BaseModel):
    items: list[ScaleNode] = Field(max_length=60)


# ---------------------------------------------------------------- فاز ۱۲۰ — قیمت‌گذاری
def _payable(price_amount: int, discount_percent: int | None) -> int:
    """مبلغ قابل پرداخت با احتساب تخفیف درصدی (حداقل صفر)."""
    price = max(0, int(price_amount or 0))
    dp = min(100, max(0, int(discount_percent or 0)))
    return (price * (100 - dp)) // 100


def _pricing_out(t: PsychTest) -> dict:
    price = int(t.price_amount or 0)
    dp = int(t.discount_percent or 0)
    payable = _payable(price, dp)
    return {
        "price_amount": price,
        "discount_percent": dp,
        "payable_amount": payable,
        "is_free": payable == 0,
    }


def _psych_owned(db: Session, test_id, user_id) -> bool:
    """فاز ۱۲۰ — entitlement آزمون: سفارش تکی PAID (psych_test_id) یا
    ردیف سبد چندآزمونی (psych_order_items) متصل به سفارش PAID همان کاربر."""
    from app.models.payment import Order, PsychOrderItem

    if db.scalars(
        select(Order).where(
            Order.psych_test_id == test_id,
            Order.owner_user_id == user_id,
            Order.status == "paid",
        )
    ).first() is not None:
        return True
    return db.scalars(
        select(PsychOrderItem.id)
        .join(Order, Order.id == PsychOrderItem.order_id)
        .where(
            PsychOrderItem.psych_test_id == test_id,
            Order.owner_user_id == user_id,
            Order.status == "paid",
        )
    ).first() is not None


# ---------------------------------------------------------------- admin
@router.get("/psych-tests")
def list_tests(
    include_unpublished: bool = Query(default=True),
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    q = select(PsychTest).order_by(PsychTest.created_at.desc()).limit(200)
    if not include_unpublished:
        q = q.where(PsychTest.status == PsychStatus.PUBLISHED)
    return {"items": [_test_out(db, t) for t in db.scalars(q).all()]}


@router.post("/psych-tests", status_code=201)
def create_test(
    payload: PsychTestCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    slug = _validate_slug(payload.slug)
    if db.scalars(select(PsychTest.id).where(PsychTest.slug == slug)).first() is not None:
        raise HTTPException(status_code=409, detail="این slug قبلاً استفاده شده است")
    if payload.topic_id is not None and db.get(Topic, payload.topic_id) is None:
        raise HTTPException(status_code=404, detail="دسته موضوعی یافت نشد")
    t = PsychTest(
        slug=slug,
        title=payload.title.strip(),
        description=payload.description,
        topic_id=payload.topic_id,
        status=PsychStatus.DRAFT,
        created_by=actor.id,
        price_amount=payload.price_amount,
        discount_percent=payload.discount_percent,
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return _test_out(db, t)


@router.patch("/psych-tests/{test_id}")
def update_test(
    test_id: uuid.UUID,
    payload: PsychTestUpdate,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    if payload.title is not None:
        t.title = payload.title.strip()
    if payload.description is not None:
        t.description = payload.description
    if payload.topic_id is not None:
        if db.get(Topic, payload.topic_id) is None:
            raise HTTPException(status_code=404, detail="دسته موضوعی یافت نشد")
        t.topic_id = payload.topic_id
    # فاز ۸۳ - متادیتای کاتالوگ از فرم‌ساز
    if payload.code is not None:
        t.code = payload.code.strip() or None
    if payload.age_range is not None:
        t.age_range = payload.age_range.strip() or None
    if payload.estimated_minutes is not None:
        t.estimated_minutes = payload.estimated_minutes
    if payload.accent_color is not None:
        t.accent_color = payload.accent_color.strip() or None
    # فاز ۱۲۰ — قیمت/تخفیف: متادیتای فروش است، نه محتوای علمی
    if payload.price_amount is not None:
        t.price_amount = payload.price_amount
    if payload.discount_percent is not None:
        t.discount_percent = payload.discount_percent
    # ویرایش محتوای علمی منتشرشده → بازگشت به پیش‌نویس (D08: دوباره باید تأیید شود)
    # فاز ۱۲۰: تغییر متادیتای فروش (قیمت/تخفیف/کد/رنگ/…) ابزار منتشرشده را
    # به پیش‌نویس نمی‌برد — فقط تغییر عنوان/توضیح/دسته محتوای علمی است.
    content_changed = (
        payload.title is not None or payload.description is not None or payload.topic_id is not None
    )
    if content_changed and t.status == PsychStatus.PUBLISHED:
        t.status = PsychStatus.DRAFT
        t.review_note = None
        t.reviewed_by = None
        t.reviewed_at = None
    db.commit()
    db.refresh(t)
    return _test_out(db, t)


# ---------------------------------------------------------------- فاز ۸۳ - فرم‌ساز گرافیکی
def _clean_options(options: list[dict], where: str) -> list[dict]:
    """اعتبارسنجی گزینه‌ها — همان قواعد add_question (برچسب الزامی، امتیاز ≥ ۰)."""
    clean: list[dict] = []
    for idx, opt in enumerate(options):
        label = str(opt.get("label", "")).strip()
        score = opt.get("score", 0)
        if not label:
            raise HTTPException(status_code=422, detail=f"برچسب گزینه {idx + 1} در {where} الزامی است")
        try:
            score = int(score)
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail=f"امتیاز گزینه {idx + 1} در {where} باید عدد باشد")
        if score < 0:
            raise HTTPException(status_code=422, detail=f"امتیاز گزینه {idx + 1} در {where} نمی‌تواند منفی باشد")
        clean.append({"label": label, "score": score})
    return clean


def _revert_published(db: Session, t: PsychTest) -> None:
    """ویرایش محتوای علمی ابزار منتشرشده → بازگشت به پیش‌نویس (D08)."""
    if t.status == PsychStatus.PUBLISHED:
        t.status = PsychStatus.DRAFT
        t.review_note = None
        t.reviewed_by = None
        t.reviewed_at = None


def _uuid_or_422(raw: str | None, what: str) -> uuid.UUID | None:
    """تبدیل id متنی به UUID — مقدار خراب ۵۰۰ نمی‌شود، ۴۲۲ می‌گیرد."""
    if not raw:
        return None
    try:
        return uuid.UUID(raw)
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(status_code=422, detail=f"شناسهٔ {what} معتبر نیست")


@router.put("/psych-tests/{test_id}/questions")
def replace_questions(
    test_id: uuid.UUID,
    payload: QuestionsReplace,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """جایگزینی کامل سؤال‌های ابزار به ترتیب ارسالی (فرم‌ساز گرافیکی فاز ۸۳).

    - id موجود → ویرایش همان سؤال؛ بدون id → ساخت سؤال جدید؛
    - سؤال‌هایی که در فهرست نیستند حذف می‌شوند؛ sort_order = ترتیب فهرست؛
    - image_path فقط از پاس آپلود مجاز است (ضد Traversal)؛
    - ابزار منتشرشده → draft (بازبینی ناظر علمی دوباره لازم است).
    """
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    current = {q.id: q for q in db.scalars(
        select(PsychQuestion).where(PsychQuestion.test_id == test_id)
    ).all()}
    keep: set[uuid.UUID] = set()
    for pos, item in enumerate(payload.items):
        opts = _clean_options(item.options, f"سؤال {pos + 1}")
        subscale = (item.subscale or "").strip() or None
        image_path = (item.image_path or "").strip() or None
        if image_path is not None:
            base = Path("uploads/psych_images").resolve()
            target = (base / image_path).resolve()
            if base not in target.parents or not target.is_file():
                raise HTTPException(status_code=422, detail=f"تصویر سؤال {pos + 1} معتبر نیست")
        q = current.get(_uuid_or_422(item.id, "سؤال")) if item.id else None
        if q is not None:
            keep.add(q.id)
            q.prompt = item.prompt.strip()
            q.options = opts
            q.subscale = subscale
            q.image_path = image_path
            q.sort_order = pos
        else:
            q = PsychQuestion(
                test_id=test_id, prompt=item.prompt.strip(), options=opts,
                subscale=subscale, image_path=image_path, sort_order=pos,
            )
            db.add(q)
    # حذف سؤال‌های غایب در فهرست جدید
    for qid, q in current.items():
        if qid not in keep:
            db.delete(q)
    _revert_published(db, t)
    db.commit()
    rows = db.scalars(
        select(PsychQuestion).where(PsychQuestion.test_id == test_id).order_by(PsychQuestion.sort_order)
    ).all()
    return {"items": [_question_out(q) for q in rows]}


@router.put("/psych-tests/{test_id}/interpretations")
def replace_interpretations(
    test_id: uuid.UUID,
    payload: InterpretationsReplace,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """جایگزینی کامل بازه‌های تفسیر به ترتیب ارسالی (فرم‌ساز گرافیکی فاز ۸۳)."""
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    for pos, it in enumerate(payload.items):
        if it.score_max < it.score_min:
            raise HTTPException(status_code=422, detail=f"حد بالای بازهٔ {pos + 1} نمی‌تواند کمتر از حد پایین باشد")
    current = {i.id: i for i in db.scalars(
        select(PsychInterpretation).where(PsychInterpretation.test_id == test_id)
    ).all()}
    keep: set[uuid.UUID] = set()
    for pos, item in enumerate(payload.items):
        i = current.get(_uuid_or_422(item.id, "بازهٔ تفسیر")) if item.id else None
        if i is not None:
            keep.add(i.id)
            i.score_min = item.score_min
            i.score_max = item.score_max
            i.label = item.label.strip()
            i.guidance = item.guidance
            i.sort_order = pos
        else:
            i = PsychInterpretation(
                test_id=test_id, score_min=item.score_min, score_max=item.score_max,
                label=item.label.strip(), guidance=item.guidance, sort_order=pos,
            )
            db.add(i)
    for iid, i in current.items():
        if iid not in keep:
            db.delete(i)
    _revert_published(db, t)
    db.commit()
    rows = db.scalars(
        select(PsychInterpretation).where(PsychInterpretation.test_id == test_id)
        .order_by(PsychInterpretation.sort_order, PsychInterpretation.score_min)
    ).all()
    return {"items": [_interp_out(i) for i in rows]}


def _scale_out(s: PsychScale, by_parent: dict[uuid.UUID | None, list[PsychScale]]) -> dict:
    """سریال‌سازی بازگشتی گره مقیاس — فرزندان از نگاشت parent_id → ردیف‌ها."""
    return {
        "id": str(s.id),
        "key": s.key,
        "title": s.title,
        "description": s.description,
        "match_names": s.match_names,
        "levels": s.levels,
        "direction": s.direction,
        "color": s.color,
        "sort_order": s.sort_order,
        "children": [_scale_out(c, by_parent) for c in by_parent.get(s.id, [])],
    }


@router.get("/psych-tests/{test_id}/scales")
def list_scales(
    test_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    """درخت مقیاس‌های ابزار (گزارش تحلیلی سطح‌بندی‌شده — فاز ۶۳/۸۳)."""
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    rows = db.scalars(
        select(PsychScale).where(PsychScale.test_id == test_id).order_by(PsychScale.sort_order)
    ).all()
    by_parent: dict[uuid.UUID | None, list[PsychScale]] = {}
    for r in rows:
        by_parent.setdefault(r.parent_id, []).append(r)
    roots = by_parent.get(None, [])
    return {"items": [_scale_out(s, by_parent) for s in roots]}


def _insert_scale_tree(
    db: Session, test_id: uuid.UUID, nodes: list[ScaleNode], parent_id: uuid.UUID | None, pos0: int
) -> None:
    """درج والد قبل از فرزند؛ اعتبارسنجی direction و بازه‌ها."""
    for pos, n in enumerate(nodes):
        if n.direction not in ("higher_worse", "higher_better", "balanced"):
            raise HTTPException(status_code=422, detail=f"جهت مقیاس «{n.title}» نامعتبر است")
        levels = None
        if n.levels:
            for lv in n.levels:
                if lv.max < lv.min:
                    raise HTTPException(status_code=422, detail=f"بازهٔ سطح «{lv.label}» در مقیاس «{n.title}» نامعتبر است")
            levels = [lv.model_dump() for lv in n.levels]
        s = PsychScale(
            test_id=test_id,
            parent_id=parent_id,
            key=n.key.strip(),
            title=n.title.strip(),
            description=n.description,
            match_names=[m.strip() for m in n.match_names or [] if m.strip()] or None,
            levels=levels,
            direction=n.direction,
            color=(n.color or "").strip() or None,
            sort_order=pos0 + pos,
        )
        db.add(s)
        db.flush()
        _insert_scale_tree(db, test_id, n.children, s.id, 0)


@router.put("/psych-tests/{test_id}/scales")
def replace_scales(
    test_id: uuid.UUID,
    payload: ScalesReplace,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """جایگزینی کامل درخت مقیاس‌ها (گزارش تحلیلی) — حذف همه و درج از نو.

    match_names به «نام» سؤال‌ها وصل است (نه id) پس بازسازی امن است؛
    کلیدها باید در سطح خودِ ابزار یکتا باشند.
    """
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")

    def collect_keys(nodes: list[ScaleNode], seen: set[str], path: str) -> None:
        for n in nodes:
            k = n.key.strip()
            if k in seen:
                raise HTTPException(status_code=422, detail=f"کلید مقیاس تکراری است: {k} ({path})")
            seen.add(k)
            collect_keys(n.children, seen, n.title)

    seen: set[str] = set()
    collect_keys(payload.items, seen, "—")
    db.query(PsychScale).filter(PsychScale.test_id == test_id).delete(synchronize_session=False)
    _insert_scale_tree(db, test_id, payload.items, None, 0)
    _revert_published(db, t)
    db.commit()
    rows = db.scalars(
        select(PsychScale).where(PsychScale.test_id == test_id).order_by(PsychScale.sort_order)
    ).all()
    by_parent: dict[uuid.UUID | None, list[PsychScale]] = {}
    for r in rows:
        by_parent.setdefault(r.parent_id, []).append(r)
    return {"items": [_scale_out(s, by_parent) for s in by_parent.get(None, [])]}


_IMG_MIME_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
}
_IMG_MAX_BYTES = 5 * 1024 * 1024  # ۵ مگابایت


@router.post("/psych-tests/{test_id}/question-image", status_code=201)
async def upload_question_image(
    test_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """آپلود عکس پیوست سؤال (ماتریس ریون و …) → uploads/psych_images.

    فایل جدا از سؤال ذخیره می‌شود؛ مسیر برگشتی را فرم‌ساز در image_path سؤال
    ثبت می‌کند (در PUT questions اعتبارسنجی می‌شود).
    """
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    ext = _IMG_MIME_EXT.get((file.content_type or "").lower())
    if ext is None:
        raise HTTPException(status_code=422, detail="فرمت تصویر باید PNG یا JPG یا WEBP باشد")
    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=422, detail="فایل خالی است")
    if len(data) > _IMG_MAX_BYTES:
        raise HTTPException(status_code=422, detail="حجم تصویر حداکثر ۵ مگابایت است")
    base = Path("uploads/psych_images")
    base.mkdir(parents=True, exist_ok=True)
    fname = f"{uuid.uuid4().hex[:16]}_{int(datetime.now(timezone.utc).timestamp())}{ext}"
    (base / fname).write_bytes(data)
    return {
        "image_path": fname,
        "image_url": f"/api/v1/public/psych-images/{fname}",
    }


@router.post("/psych-tests/{test_id}/submit-review")
def submit_for_review(
    test_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    """ارسال برای بازبینی ناظر علمی (D08) — از draft یا rejected."""
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    if t.status not in (PsychStatus.DRAFT, PsychStatus.REJECTED):
        raise HTTPException(
            status_code=409, detail="فقط ابزار پیش‌نویس یا رد‌شده قابل ارسال برای بازبینی است"
        )
    questions = db.scalar(
        select(func.count()).select_from(PsychQuestion).where(PsychQuestion.test_id == test_id)
    ) or 0
    if int(questions) == 0:
        raise HTTPException(status_code=422, detail="ابزار بدون سؤال قابل ارسال برای بازبینی نیست")
    ranges = db.scalar(
        select(func.count()).select_from(PsychInterpretation).where(PsychInterpretation.test_id == test_id)
    ) or 0
    if int(ranges) == 0:
        raise HTTPException(status_code=422, detail="ابزار بدون بازه تفسیر قابل ارسال برای بازبینی نیست")
    t.status = PsychStatus.PENDING_REVIEW
    db.commit()
    db.refresh(t)
    return _test_out(db, t)


@router.post("/psych-tests/{test_id}/review")
def review_test(
    test_id: uuid.UUID,
    payload: PsychReviewAction,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*REVIEWER_ROLES)),
) -> dict:
    """تصمیم ناظر علمی (D08): تأیید → published؛ رد → rejected با یادداشت."""
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    if t.status != PsychStatus.PENDING_REVIEW:
        raise HTTPException(status_code=409, detail="این ابزار در انتظار بازبینی نیست")
    if payload.approve:
        ranges = db.scalar(
            select(func.count()).select_from(PsychInterpretation).where(PsychInterpretation.test_id == test_id)
        ) or 0
        if int(ranges) == 0:
            raise HTTPException(status_code=422, detail="تأیید ابزار بدون بازه تفسیر ممنوع است")
        t.status = PsychStatus.PUBLISHED
    else:
        if not payload.note:
            raise HTTPException(status_code=422, detail="رد ابزار نیازمند یادداشت ناظر علمی است")
        t.status = PsychStatus.REJECTED
    t.review_note = payload.note
    t.reviewed_by = actor.id
    t.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(t)
    return _test_out(db, t)


@router.post("/psych-tests/{test_id}/questions", status_code=201)
def add_question(
    test_id: uuid.UUID,
    payload: QuestionCreate,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    clean: list[dict] = []
    for idx, opt in enumerate(payload.options):
        label = str(opt.get("label", "")).strip()
        score = opt.get("score", 0)
        if not label:
            raise HTTPException(status_code=422, detail=f"برچسب گزینه {idx + 1} الزامی است")
        try:
            score = int(score)
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail=f"امتیاز گزینه {idx + 1} باید عدد باشد")
        if score < 0:
            raise HTTPException(status_code=422, detail=f"امتیاز گزینه {idx + 1} نمی‌تواند منفی باشد")
        clean.append({"label": label, "score": score})
    q = PsychQuestion(test_id=test_id, prompt=payload.prompt.strip(), options=clean,
                      subscale=(payload.subscale or None) and payload.subscale.strip() or None,
                      sort_order=payload.sort_order)
    db.add(q)
    if t.status == PsychStatus.PUBLISHED:
        t.status = PsychStatus.DRAFT
        t.review_note = None
        t.reviewed_by = None
        t.reviewed_at = None
    db.commit()
    db.refresh(q)
    return _question_out(q)


@router.delete("/psych-tests/{test_id}/questions/{question_id}", status_code=204)
def delete_question(
    test_id: uuid.UUID,
    question_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> None:
    q = db.get(PsychQuestion, question_id)
    if q is None or q.test_id != test_id:
        raise HTTPException(status_code=404, detail="سؤال یافت نشد")
    db.delete(q)
    t = db.get(PsychTest, test_id)
    if t and t.status == PsychStatus.PUBLISHED:
        t.status = PsychStatus.DRAFT
        t.review_note = None
        t.reviewed_by = None
        t.reviewed_at = None
    db.commit()


@router.get("/psych-tests/{test_id}/questions")
def list_questions(
    test_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    rows = db.scalars(
        select(PsychQuestion).where(PsychQuestion.test_id == test_id).order_by(PsychQuestion.sort_order)
    ).all()
    return {"items": [_question_out(q) for q in rows]}


@router.post("/psych-tests/{test_id}/interpretations", status_code=201)
def add_interpretation(
    test_id: uuid.UUID,
    payload: InterpretationCreate,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> dict:
    t = db.get(PsychTest, test_id)
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار یافت نشد")
    if payload.score_max < payload.score_min:
        raise HTTPException(status_code=422, detail="حد بالای بازه نمی‌تواند کمتر از حد پایین باشد")
    i = PsychInterpretation(
        test_id=test_id,
        score_min=payload.score_min,
        score_max=payload.score_max,
        label=payload.label.strip(),
        guidance=payload.guidance,
        sort_order=payload.sort_order,
    )
    db.add(i)
    if t.status == PsychStatus.PUBLISHED:
        t.status = PsychStatus.DRAFT
        t.review_note = None
        t.reviewed_by = None
        t.reviewed_at = None
    db.commit()
    db.refresh(i)
    return _interp_out(i)


@router.delete("/psych-tests/{test_id}/interpretations/{interp_id}", status_code=204)
def delete_interpretation(
    test_id: uuid.UUID,
    interp_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*MANAGE_ROLES)),
) -> None:
    i = db.get(PsychInterpretation, interp_id)
    if i is None or i.test_id != test_id:
        raise HTTPException(status_code=404, detail="بازه تفسیر یافت نشد")
    db.delete(i)
    t = db.get(PsychTest, test_id)
    if t and t.status == PsychStatus.PUBLISHED:
        t.status = PsychStatus.DRAFT
        t.review_note = None
        t.reviewed_by = None
        t.reviewed_at = None
    db.commit()


@router.get("/psych-tests/{test_id}/interpretations")
def list_interpretations(
    test_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    rows = db.scalars(
        select(PsychInterpretation)
        .where(PsychInterpretation.test_id == test_id)
        .order_by(PsychInterpretation.sort_order, PsychInterpretation.score_min)
    ).all()
    return {"items": [_interp_out(i) for i in rows]}


@router.get("/psych-tests/{test_id}/attempts")
def list_attempts(
    test_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    rows = db.scalars(
        select(PsychAttempt)
        .where(PsychAttempt.test_id == test_id)
        .order_by(PsychAttempt.created_at.desc())
        .limit(200)
    ).all()
    return {"items": [_attempt_out(a) for a in rows]}


# ---------------------------------------------------------------- عمومی و اجرا
@router.get("/public/psych-tests")
def public_tests(db: Session = Depends(get_db)) -> dict:
    """فقط ابزارهای منتشرشده (تأیید ناظر علمی — D08)."""
    rows = db.scalars(
        select(PsychTest)
        .where(PsychTest.status == PsychStatus.PUBLISHED)
        .order_by(PsychTest.sort_order, PsychTest.created_at.desc())
    ).all()
    out = []
    for t in rows:
        topic = db.get(Topic, t.topic_id) if t.topic_id else None
        if topic is not None and not topic.is_active:
            continue
        qc = db.scalar(select(func.count()).select_from(PsychQuestion).where(PsychQuestion.test_id == t.id)) or 0
        out.append(
            {
                "id": str(t.id),
                "slug": t.slug,
                "title": t.title,
                "description": t.description,
                "topic_name": topic.name if topic else None,
                # فاز ۵۰ - متادیتای کاتالوگ مرجع
                "code": t.code,
                "age_range": t.age_range,
                "estimated_minutes": t.estimated_minutes,
                "accent_color": t.accent_color,
                "sort_order": t.sort_order,
                "question_count": int(qc),
                **_pricing_out(t),
            }
        )
    return {"items": out}


@router.get("/public/psych-images/{file_path:path}")
def public_psych_image(file_path: str) -> FileResponse:
    """فاز ۵۰ - سرو عکس پیوست سؤال از uploads/psych_images (فقط-خواندنی، ضد Traversal)."""
    base = Path("uploads/psych_images").resolve()
    target = (base / file_path).resolve()
    if base not in target.parents and target != base:
        raise HTTPException(status_code=404, detail="تصویر یافت نشد")
    if not target.is_file():
        raise HTTPException(status_code=404, detail="تصویر یافت نشد")
    mime = "image/png" if target.suffix.lower() == ".png" else "image/jpeg"
    return FileResponse(target, media_type=mime)


@router.get("/public/psych-tests/{slug}/access")
def public_test_access(
    slug: str,
    db: Session = Depends(get_db),
    actor: User | None = Depends(get_current_user_optional),
) -> dict:
    """فاز ۱۲۰ — وضعیت دسترسی کاربر به آزمون (رایگان/خریداری‌شده/مبلغ)."""
    t = db.scalars(
        select(PsychTest).where(PsychTest.slug == slug, PsychTest.status == PsychStatus.PUBLISHED)
    ).first()
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار منتشرنشده است")
    out = _pricing_out(t)
    out["purchased"] = False
    if actor is not None:
        out["purchased"] = _psych_owned(db, t.id, actor.id)
        out["attempt_count"] = int(
            db.scalar(
                select(func.count()).select_from(PsychAttempt).where(
                    PsychAttempt.test_id == t.id, PsychAttempt.user_id == actor.id
                )
            )
            or 0
        )
    return out


@router.get("/public/psych-purchase/{order_id}")
def public_purchase_status(
    order_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """فاز ۱۲۰ — وضعیت سفارش خرید آزمون برای صفحهٔ بازگشت از درگاه (مالک سفارش).
    سبد چندآزمونی: فهرست آزمون‌ها از ردیف‌های psych_order_items."""
    from app.models.payment import Order, PsychOrderItem

    o = db.get(Order, order_id)
    if o is None or o.owner_user_id != actor.id or o.kind != "psych_test":
        raise HTTPException(status_code=404, detail="سفارش یافت نشد")
    slug = None
    items: list[dict] = []
    if o.psych_test_id is not None:
        t = db.get(PsychTest, o.psych_test_id)
        if t is not None:
            slug = t.slug
            items.append({"id": str(t.id), "slug": t.slug, "title": t.title})
    else:
        for it in db.scalars(select(PsychOrderItem).where(PsychOrderItem.order_id == o.id)).all():
            t = db.get(PsychTest, it.psych_test_id)
            if t is not None:
                items.append({"id": str(t.id), "slug": t.slug, "title": t.title})
    return {
        "order_id": str(o.id),
        "order_number": o.order_number,
        "status": o.status,
        "payable_amount": float(o.payable_amount or 0),
        "test_slug": slug,
        "test_title": (items[0]["title"] if items else None),
        "tests": items,
    }


@router.post("/public/psych-tests/{slug}/purchase", status_code=201)
def public_test_purchase(
    slug: str,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """فاز ۱۲۰ — خرید آزمون پولی سایت عمومی (الگوی exam آکادمی).

    - تخفیف درصدی ابزار همان لحظه اعمال و snapshot می‌شود (B07).
    - سفارش تکراریِ pending همان آزمون reuse می‌شود؛ پس از پرداخت موفق،
      entitlement = سفارش PAID و کاربر می‌تواند آزمون را اجرا کند.
    خروجی: redirect_url درگاه (زرین‌پال/سندباکس) برای هدایت مرورگر.
    """
    from app.models.payment import Order
    from app.services.audit import record_audit

    t = db.scalars(
        select(PsychTest).where(PsychTest.slug == slug, PsychTest.status == PsychStatus.PUBLISHED)
    ).first()
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار منتشرنشده است")
    pricing = _pricing_out(t)
    if pricing["is_free"]:
        raise HTTPException(status_code=422, detail="این آزمون رایگان است و نیازی به خرید ندارد")
    if _psych_owned(db, t.id, actor.id):
        raise HTTPException(status_code=409, detail="دسترسی این آزمون قبلاً خریداری شده است")
    pending = db.scalars(
        select(Order).where(
            Order.psych_test_id == t.id,
            Order.owner_user_id == actor.id,
            Order.status == "pending",
        )
    ).first()
    if pending is None:
        order = Order(
            order_number=pay_service.generate_order_number(db),
            owner_user_id=actor.id,
            title=f"خرید آزمون «{t.title}»"[:300],
            amount=pricing["price_amount"],
            currency="IRR",
            discount_amount=pricing["price_amount"] - pricing["payable_amount"],
            payable_amount=pricing["payable_amount"],
            status="pending",
            kind="psych_test",
            psych_test_id=t.id,
            created_by=actor.id,
        )
        db.add(order)
        db.flush()
    else:
        order = pending
    try:
        result = pay_service.initiate_payment(db, order, None)
    except pay_service.GatewayError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    db.commit()
    record_audit(db, action="psych_test.purchase_started", actor_user_id=actor.id,
                 entity_type="psych_test", entity_id=str(t.id),
                 detail={"order_id": str(order.id), "payable": pricing["payable_amount"]})
    return {
        "order": {
            "id": str(order.id),
            "order_number": order.order_number,
            "amount": float(order.amount),
            "discount_amount": float(order.discount_amount or 0),
            "payable_amount": float(order.payable_amount),
            "status": order.status,
            "kind": order.kind,
        },
        "redirect_url": result.redirect_url,
        "gateway": result.payment.gateway,
    }


class PsychCheckoutCreate(BaseModel):
    test_ids: list[uuid.UUID] = Field(default_factory=list)


@router.post("/public/psych-tests/checkout", status_code=201)
def public_tests_checkout(
    payload: PsychCheckoutCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """فاز ۱۲۰ — checkout سبد آزمون‌ها: چند آزمون پولی، یک سفارش، یک پرداخت.

    - آزمون رایگان یا قبلاً خریداری‌شده کنار گذاشته می‌شود (skippable).
    - تک‌آزمونی → سفارش با psych_test_id (سازگار با جریان مستقیم قبلی)؛
      چندآزمونی → سفارش psych_test با psych_test_id خالی + ردیف‌های
      psych_order_items (snapshot قیمت لحظه checkout — B07).
    خروجی: redirect_url درگاه (زرین‌پال/سندباکس) + فهرست کنارگذاشته‌ها.
    """
    from app.models.payment import Order, PsychOrderItem
    from app.services.audit import record_audit

    seen: set = set()
    ids = [i for i in payload.test_ids if not (i in seen or seen.add(i))]
    if not ids:
        raise HTTPException(status_code=422, detail="سبد خالی است")

    payable_tests: list[tuple[PsychTest, dict]] = []
    skippable: list[dict] = []
    for tid in ids:
        t = db.get(PsychTest, tid)
        if t is None or t.status != PsychStatus.PUBLISHED:
            raise HTTPException(status_code=404, detail="یکی از آزمون‌ها یافت نشد یا منتشر نشده است")
        pricing = _pricing_out(t)
        if pricing["is_free"]:
            skippable.append({"id": str(t.id), "slug": t.slug, "title": t.title, "reason": "free"})
            continue
        if _psych_owned(db, t.id, actor.id):
            skippable.append({"id": str(t.id), "slug": t.slug, "title": t.title, "reason": "owned"})
            continue
        payable_tests.append((t, pricing))

    if not payable_tests:
        return {"order": None, "skippable": skippable, "redirect_url": None}

    total_price = sum(pr["price_amount"] for _t, pr in payable_tests)
    total_payable = sum(pr["payable_amount"] for _t, pr in payable_tests)
    if len(payable_tests) == 1:
        # تک‌آزمونی — همان الگوی purchase مستقیم؛ سفارش pending همان آزمون reuse می‌شود
        t, pr = payable_tests[0]
        pending = db.scalars(
            select(Order).where(
                Order.psych_test_id == t.id,
                Order.owner_user_id == actor.id,
                Order.status == "pending",
            )
        ).first()
        if pending is None:
            order = Order(
                order_number=pay_service.generate_order_number(db),
                owner_user_id=actor.id,
                title=f"خرید آزمون «{t.title}»"[:300],
                amount=pr["price_amount"],
                currency="IRR",
                discount_amount=pr["price_amount"] - pr["payable_amount"],
                payable_amount=pr["payable_amount"],
                status="pending",
                kind="psych_test",
                psych_test_id=t.id,
                created_by=actor.id,
            )
            db.add(order)
            db.flush()
        else:
            order = pending
    else:
        order = Order(
            order_number=pay_service.generate_order_number(db),
            owner_user_id=actor.id,
            title=f"خرید {len(payable_tests)} آزمون روان‌شناسی"[:300],
            amount=total_price,
            currency="IRR",
            discount_amount=total_price - total_payable,
            payable_amount=total_payable,
            status="pending",
            kind="psych_test",
            psych_test_id=None,
            created_by=actor.id,
        )
        db.add(order)
        db.flush()
        for t, pr in payable_tests:
            db.add(PsychOrderItem(
                order_id=order.id,
                psych_test_id=t.id,
                title=t.title[:300],
                price_amount=pr["price_amount"],
                discount_amount=pr["price_amount"] - pr["payable_amount"],
                payable_amount=pr["payable_amount"],
                currency="IRR",
            ))
    try:
        result = pay_service.initiate_payment(db, order, None)
    except pay_service.GatewayError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    db.commit()
    record_audit(db, action="psych_test.checkout_started", actor_user_id=actor.id,
                 entity_type="psych_test", entity_id=str(payable_tests[0][0].id),
                 detail={"order_id": str(order.id),
                         "tests": [str(t.id) for t, _ in payable_tests],
                         "payable": total_payable})
    return {
        "order": {
            "id": str(order.id),
            "order_number": order.order_number,
            "amount": float(order.amount),
            "discount_amount": float(order.discount_amount or 0),
            "payable_amount": float(order.payable_amount),
            "status": order.status,
            "kind": order.kind,
        },
        "skippable": skippable,
        "redirect_url": result.redirect_url,
        "gateway": result.payment.gateway,
    }


@router.get("/public/psych-tests/{slug}/paper")
def public_paper(
    slug: str,
    program_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    actor: User | None = Depends(get_current_user_optional),
) -> dict:
    """پرسش‌نامه ابزار منتشرشده — امتیاز گزینه‌ها هرگز به کلاینت نمی‌رود.

    فاز ۷۵ — اگر ``program_id`` داده شود و کاربر جاری به آن برنامهٔ سازمانی
    دسترسی داشته باشد (عضو برنامه / هم‌سازمان / ستاد)، ``effective_title``
    (عنوان نمایشی برنامه) و ``branding`` سازمان (لوگو/عنوان و پیام صفحه
    ورودی) هم برگردانده می‌شود؛ در غیر این صورت هرگز درج نمی‌شود.
    """
    t = db.scalars(
        select(PsychTest).where(PsychTest.slug == slug, PsychTest.status == PsychStatus.PUBLISHED)
    ).first()
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار منتشرنشده است")
    questions = db.scalars(
        select(PsychQuestion).where(PsychQuestion.test_id == t.id).order_by(PsychQuestion.sort_order)
    ).all()

    effective_title: str | None = None
    branding: dict | None = None
    if program_id is not None and actor is not None:
        pt = db.scalars(
            select(OrgProgramTest).where(
                OrgProgramTest.program_id == program_id,
                OrgProgramTest.test_id == t.id,
            )
        ).first()
        if pt is not None:
            program = db.get(OrgProgram, pt.program_id)
            if program is not None:
                roles = {r.code for r in actor.roles}
                staff = bool(roles & {"SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "RECEPTION", "COUNSELOR"})
                same_org = actor.organization_id == program.organization_id
                is_member = (
                    db.scalar(
                        select(func.count())
                        .select_from(OrgProgramMember)
                        .where(
                            OrgProgramMember.program_id == program.id,
                            OrgProgramMember.user_id == actor.id,
                        )
                    )
                    or 0
                ) > 0
                if staff or same_org or is_member:
                    effective_title = pt.display_title or t.title
                    org = db.get(Organization, program.organization_id)
                    if org is not None:
                        branding = {
                            "org_id": str(org.id),
                            "brand_name": org.brand_name,
                            "brand_logo_url": (
                                f"/api/v1/public/org-logos/{org.brand_logo_path}"
                                if org.brand_logo_path
                                else None
                            ),
                            "entry_title": org.entry_title,
                            "entry_note": org.entry_note,
                        }

    return {
        "test": {
            "id": str(t.id),
            "slug": t.slug,
            "title": t.title,
            "description": t.description,
            "code": t.code,
            "age_range": t.age_range,
            "estimated_minutes": t.estimated_minutes,
            "accent_color": t.accent_color,
        },
        "effective_title": effective_title,
        "branding": branding,
        "questions": [
            # فاز ۸۳ - نام زیرمقیاس دیگر به کلاینت آزمون‌دهنده نمی‌رود
            # (پاسخ‌دهی بدون سوگیری؛ نمره‌دهی سمت سرور با نام در DB انجام می‌شود)
            {
                "id": str(q.id),
                "prompt": q.prompt,
                "options": [o.get("label") for o in (q.options or [])],
                "image_url": f"/api/v1/public/psych-images/{q.image_path}" if q.image_path else None,
                "sort_order": q.sort_order,
            }
            for q in questions
        ],
    }


@router.post("/public/psych-tests/{slug}/attempts", status_code=201)
def take_test(
    slug: str,
    payload: AttemptCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """اجرای تست — نمره‌دهی و تفسیر سمت سرور؛ snapshot نتیجه."""
    t = db.scalars(
        select(PsychTest).where(PsychTest.slug == slug, PsychTest.status == PsychStatus.PUBLISHED)
    ).first()
    if t is None:
        raise HTTPException(status_code=404, detail="ابزار منتشرنشده است")
    # فاز ۱۲۰ — گیت فروش: آزمون پولی فقط برای خریدار (سفارش PAID) یا رایگان
    pricing = _pricing_out(t)
    if not pricing["is_free"] and not _psych_owned(db, t.id, actor.id):
        raise HTTPException(
            status_code=403,
            detail="این آزمون پولی است و پرداخت آن ثبت نشده؛ لطفاً ابتدا آزمون را خریداری کنید",
        )
    questions = db.scalars(
        select(PsychQuestion).where(PsychQuestion.test_id == t.id).order_by(PsychQuestion.sort_order)
    ).all()
    if not questions:
        raise HTTPException(status_code=422, detail="ابزار بدون سؤال قابل برگزاری نیست")
    answers = payload.answers
    for a in answers:
        if not isinstance(a, int) or a < 0:
            raise HTTPException(status_code=422, detail="پاسخ‌ها باید اندیس گزینه باشند")
    for idx, q in enumerate(questions):
        if idx < len(answers) and answers[idx] >= len(q.options or []):
            raise HTTPException(status_code=422, detail="اندیس پاسخ خارج از محدوده گزینه‌هاست")
    score = 0
    for idx, q in enumerate(questions):
        if idx < len(answers):
            opts = q.options or []
            try:
                score += int(opts[answers[idx]].get("score", 0))
            except (IndexError, TypeError, ValueError):
                pass
    # فاز ۴۷ - ریزنمره زیرمقیاس‌ها (اختیاری): سؤال‌های با subscale جمع جداگانه می‌شوند
    subscale_scores: dict[str, int] = {}
    for idx, q in enumerate(questions):
        if q.subscale and idx < len(answers):
            opts = q.options or []
            try:
                subscale_scores[q.subscale] = subscale_scores.get(q.subscale, 0) + int(
                    opts[answers[idx]].get("score", 0)
                )
            except (IndexError, TypeError, ValueError):
                pass
    interp = db.scalars(
        select(PsychInterpretation)
        .where(
            PsychInterpretation.test_id == t.id,
            PsychInterpretation.score_min <= score,
            PsychInterpretation.score_max >= score,
        )
        .order_by(PsychInterpretation.sort_order, PsychInterpretation.score_min)
    ).first()
    if interp is None:
        raise HTTPException(
            status_code=422, detail="بازه تفسیر برای این نمره تعریف نشده است؛ با پشتیبانی تماس بگیرید"
        )
    a = PsychAttempt(
        test_id=t.id,
        user_id=actor.id,
        score=score,
        interpretation_label=interp.label,
        interpretation_guidance=interp.guidance,
        answers=answers,
        subscale_scores=subscale_scores or None,
        demographics=payload.demographics or None,
    )
    # فاز ۶۳ - گزارش تحلیلی چندلایه (مقیاس‌ها/سطح‌ها) — snapshot
    a.result_payload = build_report_payload(
        db, t, questions, answers, total_score=score,
        total_max=sum(max(int(o.get("score", 0)) for o in (q.options or [{}])) for q in questions),
        total_label=interp.label, total_guidance=interp.guidance,
    )
    db.add(a)
    # فاز ۷۰ - پروندهٔ مشاورهٔ کاربر خودکار ساخته/به‌روز می‌شود (تاریخچه با زمان)
    from app.services import counseling_file as cf

    cf.ensure_file(db, actor)
    cf.touch_file(db, actor.id)
    # فاز ۱۲۴c — اتصال اجرای آزمون به تخصیصِ بازِ همان ابزار روی پرونده‌های
    # متقاضی: وضعیت تخصیص «completed» و attempt_id ثبت می‌شود تا مشاور در
    # کارتابلش تکمیل‌شدن آزمون را ببیند (سپر داخلی؛ هرگز اجرای آزمون نمی‌شکند)
    try:
        from app.models.case import Case
        from app.models.org_referral import CaseTestAssignment
        from app.models.people import Applicant
        from app.services.audit import record_audit as _ra

        applicant_id = db.scalar(select(Applicant.id).where(Applicant.user_id == actor.id))
        if applicant_id is not None:
            open_ctas = db.scalars(
                select(CaseTestAssignment)
                .join(Case, CaseTestAssignment.case_id == Case.id)
                .where(
                    Case.applicant_id == applicant_id,
                    CaseTestAssignment.test_id == t.id,
                    CaseTestAssignment.status == "assigned",
                )
                .order_by(CaseTestAssignment.assigned_at.desc())
            ).all()
            for cta in open_ctas:
                cta.attempt_id = a.id
                cta.status = "completed"
            if open_ctas:
                _ra(db, action="case.test_assignment_completed", actor_user_id=actor.id,
                    entity_type="case_test_assignment", entity_id=str(open_ctas[0].id),
                    detail={"attempt_id": str(a.id), "test_slug": t.slug, "score": score})
    except Exception:  # noqa: BLE001 — سپر: اجرای آزمون نباید به‌خاطر اتصال تخصیص بشکند
        import logging
        logging.getLogger("rosepsy.psych").exception("attempt→assignment link failed")
    db.commit()
    db.refresh(a)
    return {
        # فاز ۸۳ - db پاس داده می‌شود تا subscale_maxes هم در نتیجه بیاید
        "attempt": _attempt_out(a, db),
        "disclaimer": "این نتیجه ابزار غربالگری است و جایگزین ارزیابی بالینی مشاور نیست",
    }


@router.get("/my/psych-results")
def my_results(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    rows = db.scalars(
        select(PsychAttempt)
        .where(PsychAttempt.user_id == actor.id)
        .order_by(PsychAttempt.created_at.desc())
        .limit(100)
    ).all()
    out = []
    for a in rows:
        t = db.get(PsychTest, a.test_id)
        item = _attempt_out(a, db)  # فاز ۱۲۰ — با db تا test_slug هم بیاید
        item["test_title"] = t.title if t else None
        out.append(item)
    return {"items": out}


# ---------------------------------------------------------------- فاز ۷۰
# لیست آزمون‌های برگزارشده (پرسنل) + پرونده‌سازی از روی آزمون + نتایج دیده‌شده
@router.post("/my/psych-results/{attempt_id}/viewed")
def mark_result_viewed(
    attempt_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """ثبت «دیده‌شدن» نتیجهٔ آزمون توسط خود کاربر — زمان اولین بازدید ثبت می‌ماند."""
    a = db.get(PsychAttempt, attempt_id)
    if a is None or a.user_id != actor.id:
        raise HTTPException(status_code=404, detail="نتیجهٔ آزمون یافت نشد")
    if a.viewed_at is None:
        from datetime import datetime as _dt, timezone as _tz

        a.viewed_at = _dt.now(_tz.utc)
        from app.services import counseling_file as cf

        cf.touch_file(db, actor.id)
        db.commit()
    return {"status": "ok", "viewed_at": a.viewed_at.isoformat()}


@router.get("/psych-attempts")
def list_all_attempts(
    test_id: uuid.UUID | None = Query(default=None),
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=200, ge=1, le=500),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """آزمون‌های برگزارشده — «چه کسی، کدام آزمون، چه زمانی، چه نمره‌ای».

    فاز ۷۱ — جداسازی داده:
    - کارکنان (پذیرش/مدیر/مشاور/مسئول فنی): کل آزمون‌های سامانه با هویت
      آزمون‌دهنده، نمره، تفسیر، وضعیت دیده‌شدن و پروندهٔ متصل؛
    - سایر کاربران (مثلاً متقاضی): «فقط آزمون‌های خودش» — نه بیشتر.
    """
    from app.models.rbac import effective_permissions

    actor_roles = {r.code for r in actor.roles}
    is_staff = bool(actor_roles.intersection(set(VIEW_ROLES))) or "*" in effective_permissions(actor.roles)
    stmt = (
        select(PsychAttempt, PsychTest, User)
        .join(PsychTest, PsychAttempt.test_id == PsychTest.id)
        .join(User, PsychAttempt.user_id == User.id)
    )
    if not is_staff:
        stmt = stmt.where(PsychAttempt.user_id == actor.id)
    if test_id is not None:
        stmt = stmt.where(PsychAttempt.test_id == test_id)
    if (term := (q or "").strip()):
        like = f"%{term}%"
        stmt = stmt.where(or_(
            User.display_name.ilike(like),
            User.username.ilike(like),
            User.mobile.ilike(like),
            PsychTest.title.ilike(like),
        ))
    rows = db.execute(
        stmt.order_by(PsychAttempt.created_at.desc()).limit(limit)
    ).all()
    case_ids = [a.case_id for a, _t, _u in rows if a.case_id]
    case_numbers: dict[uuid.UUID, str] = {}
    if case_ids:
        from app.models.case import Case

        case_numbers = {
            c.id: c.case_number
            for c in db.scalars(select(Case).where(Case.id.in_(case_ids))).all()
        }
    items = []
    for a, t, u in rows:
        item = _attempt_out(a)
        item.update({
            "test_title": t.title,
            "test_slug": t.slug,
            "user_display_name": u.display_name,
            "user_username": u.username,
            "user_mobile": u.mobile,
            "case_number": case_numbers.get(a.case_id) if a.case_id else None,
        })
        items.append(item)
    return {"items": items, "total": len(items)}


class CreateCaseFromAttempt(BaseModel):
    """پارامترهای اختیاری ایجاد پرونده از روی آزمون."""
    first_name: str | None = Field(default=None, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)
    service_location_id: uuid.UUID | None = None


@router.post("/psych-attempts/{attempt_id}/create-case", status_code=201)
def create_case_from_attempt(
    attempt_id: uuid.UUID,
    payload: CreateCaseFromAttempt | None = None,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION")),
) -> dict:
    """ایجاد پرونده برای «کسی که آزمون داده» — هویت او مشخص و پرونده‌سازی می‌شود.

    - متقاضی از حساب آزمون‌دهنده پیدا/ساخته می‌شود (اتصال user_id، وگرنه
      موبایل، وگرنه ساخت از نام نمایشی)؛
    - اگر همین کاربر قبلاً پرونده‌ای از آزمون داشته باشد، همان پرونده استفاده
      می‌شود (idempotent) و آزمون‌های بی‌پروندهٔ او هم به آن متصل می‌شوند؛
    - پروندهٔ جدید با وضعیت awaiting_assignment ثبت می‌شود تا پذیرش مشاور
      تعیین کند.
    """
    from app.models.case import Case, CaseStatus
    from app.models.people import Applicant
    from app.api.v1.cases import generate_case_number
    from app.services.audit import record_audit

    a = db.get(PsychAttempt, attempt_id)
    if a is None:
        raise HTTPException(status_code=404, detail="آزمون یافت نشد")
    owner = db.get(User, a.user_id)
    if owner is None:
        raise HTTPException(status_code=422, detail="حساب آزمون‌دهنده یافت نشد")
    payload = payload or CreateCaseFromAttempt()

    # --- متقاضی: اتصال مستقیم، وگرنه موبایل، وگرنه ساخت جدید
    applicant = db.scalar(select(Applicant).where(Applicant.user_id == owner.id))
    applicant_created = False
    if applicant is None:
        mobile = (owner.mobile or "").strip()
        if mobile and mobile != owner.username:
            applicant = db.scalar(select(Applicant).where(Applicant.mobile == mobile))
        if applicant is None and mobile:
            applicant = db.scalar(select(Applicant).where(Applicant.mobile == mobile))
        if applicant is None:
            disp = (payload.first_name or "").strip() or owner.display_name.strip()
            parts = disp.split(" ", 1)
            first = parts[0] if parts else disp
            last = (payload.last_name or "").strip() or (parts[1] if len(parts) > 1 else "—")
            applicant = Applicant(
                first_name=first[:100], last_name=last[:100],
                mobile=mobile or None,
                status="active", record_source="manual",
                user_id=owner.id,
            )
            db.add(applicant)
            db.flush()
            applicant_created = True

    # --- پروندهٔ موجود همین کاربر یا ساخت پروندهٔ جدید
    linked_existing = False
    case = db.execute(
        select(Case)
        .join(PsychAttempt, PsychAttempt.case_id == Case.id)
        .where(PsychAttempt.user_id == owner.id)
        .order_by(Case.created_at.desc())
        .limit(1)
    ).scalars().first()
    if case is None:
        case = Case(
            case_number=generate_case_number(db),
            applicant_id=applicant.id,
            acceptance_date=datetime.now(timezone.utc).date(),
            service_location_id=payload.service_location_id,
            service_type="ارزیابی و آزمون‌های روان‌شناسی",
            status=CaseStatus.AWAITING_ASSIGNMENT,
            created_by=actor.id,
        )
        db.add(case)
        db.flush()
    else:
        linked_existing = True

    # --- اتصال همهٔ آزمون‌های بی‌پروندهٔ همین کاربر
    unlinked = db.scalars(
        select(PsychAttempt).where(
            PsychAttempt.user_id == owner.id, PsychAttempt.case_id.is_(None)
        )
    ).all()
    for ua in unlinked:
        ua.case_id = case.id

    from app.services import counseling_file as cf

    cf.ensure_file(db, owner)
    cf.touch_file(db, owner.id)
    db.commit()
    record_audit(db, action="psych_attempt.case_created", actor_user_id=actor.id,
                 entity_type="case", entity_id=str(case.id),
                 detail={"attempt_id": str(a.id), "user_id": str(owner.id),
                         "linked_attempts": len(unlinked)})
    return {
        "case_id": str(case.id),
        "case_number": case.case_number,
        "case_created": not linked_existing,
        "applicant_id": str(applicant.id),
        "applicant_created": applicant_created,
        "linked_attempts": len(unlinked),
    }


@router.get("/cases/{case_id}/psych-attempts")
def case_psych_attempts(
    case_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*VIEW_ROLES)),
) -> dict:
    """نتایج آزمون‌های متصل به پرونده — تب «نتایج آزمون» صفحهٔ پرونده."""
    from app.models.case import Case

    if db.get(Case, case_id) is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    rows = db.execute(
        select(PsychAttempt, PsychTest, User)
        .join(PsychTest, PsychAttempt.test_id == PsychTest.id)
        .join(User, PsychAttempt.user_id == User.id)
        .where(PsychAttempt.case_id == case_id)
        .order_by(PsychAttempt.created_at.desc())
        .limit(200)
    ).all()
    items = []
    for a, t, u in rows:
        item = _attempt_out(a)
        item.update({
            "test_title": t.title,
            "test_slug": t.slug,
            "user_display_name": u.display_name,
        })
        items.append(item)
    return {"items": items}
