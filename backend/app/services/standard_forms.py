"""فاز ۱۰۰ - FORM-002: کتابخانهٔ ۱۳ فرم استاندارد مرکز مشاوره رز (ماژول ۵ سند).

- ۱۳ فرم استاندارد سند اجرایی (بند ۵-۲) با فرم‌ساز پویا تعریف می‌شوند؛
  یعنی بدون تغییر کد، از پنل «فرم‌ها» قابل مشاهده و تکمیل/کپی/ویرایش‌اند.
- انواع فیلد فقط از FIELD_TYPES فرم‌ساز انتخاب شده‌اند تا FormRenderer
  بدون تغییر رندرشان کند (text/textarea/number/date/select/radio/checkbox/
  rating/yesno/heading).
- idempotent: بر اساس code یکتا؛ اجرای مجدد فقط همگام‌سازی می‌کند و
  پاسخ‌های ثبت‌شدهٔ قبلی دست‌نخورده می‌مانند.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.forms import FormTemplate


def _f(fid: str, ftype: str, label: str, *, required: bool = False, options: list[str] | None = None,
       help: str | None = None) -> dict:
    field = {"id": fid, "type": ftype, "label": label, "required": required}
    if options:
        field["options"] = options
    if help:
        field["help"] = help
    return field


def _h(text: str) -> dict:
    return {"id": f"hdr-{abs(hash(text)) % 100000}", "type": "heading", "label": text}


STANDARD_FORMS: list[dict] = [
    {
        "code": "std-intake-primary",
        "title": "فرم پذیرش اولیه",
        "description": "فرم استاندارد رز — پذیرش اولیه مراجعه‌کننده (ماژول ۵ سند اجرایی)",
        "kind": "intake",
        "fields": [
            _h("بخش ۱ — مشخصات مراجعه‌کننده"),
            _f("full_name", "text", "نام و نام خانوادگی", required=True),
            _f("national_id", "text", "کد ملی", required=True),
            _f("birth_date", "date", "تاریخ تولد"),
            _f("gender", "radio", "جنسیت", options=["زن", "مرد", "ترجیح می‌دهم نگویم"]),
            _f("mobile", "text", "شماره تماس", required=True),
            _f("address", "textarea", "نشانی"),
            _h("بخش ۲ — آشنایی و ارجاع"),
            _f("referral_source", "select", "منبع آشنایی با مرکز",
               options=["جست‌وجوی اینترنتی", "معرفی آشنایان", "سازمان/نهاد", "شبکه‌های اجتماعی", "سایر"]),
            _f("referring_org", "text", "سازمان یا نهاد ارجاع‌دهنده (در صورت وجود)"),
            _h("بخش ۳ — رضایت"),
            _f("consent_service", "yesno", "رضایت به دریافت خدمات", required=True),
            _f("consent_data", "yesno", "رضایت به پردازش اطلاعات", required=True),
        ],
    },
    {
        "code": "std-personal-info",
        "title": "فرم اطلاعات فردی",
        "description": "فرم استاندارد رز — اطلاعات فردی و خانوادگی",
        "kind": "intake",
        "fields": [
            _f("education", "select", "تحصیلات",
               options=["دیپلم", "کاردانی", "کارشناسی", "کارشناسی ارشد", "دکتری", "سایر"]),
            _f("occupation", "text", "شغل"),
            _f("marital_status", "select", "وضعیت تأهل",
               options=["مجرد", "متأهل", "جدا شده", "همسر از دست داده"]),
            _f("family_members", "number", "تعداد اعضای خانواده"),
            _f("family_notes", "textarea", "خلاصه وضعیت خانوادگی (در صورت نیاز)"),
            _f("emergency_contact", "text", "تماس اضطراری (نام و شماره)"),
        ],
    },
    {
        "code": "std-problem-description",
        "title": "فرم شرح مشکل",
        "description": "فرم استاندارد رز — شرح مشکل به بیان مراجعه‌کننده",
        "kind": "custom",
        "fields": [
            _f("main_problem", "textarea", "مشکل اصلی را در چند جمله شرح دهید", required=True),
            _f("problem_start", "date", "از چه زمانی؟"),
            _f("severity", "rating", "شدت مشکل از نظر شما (۱ تا ۵)", required=True),
            _f("previous_help", "yesno", "پیش‌تر خدمات مشاوره/درمان دریافت کرده‌اید؟"),
            _f("previous_help_notes", "textarea", "توضیح خدمات قبلی (در صورت وجود)"),
            _f("current_medications", "textarea", "داروهای مصرفی فعلی (در صورت وجود)"),
        ],
    },
    {
        "code": "std-psych-assessment",
        "title": "فرم ارزیابی روان‌شناختی",
        "description": "فرم استاندارد رز — ارزیابی اولیهٔ روان‌شناختی توسط مشاور",
        "kind": "custom",
        "fields": [
            _h("مشاهدهٔ بالینی"),
            _f("appearance", "textarea", "ظاهر و رفتار مشاهده‌شده"),
            _f("speech_thought", "textarea", "تکلم و جریان فکری"),
            _f("mood_affect", "textarea", "خلق و عاطفه"),
            _h("سنجش ریسک"),
            _f("self_harm_risk", "radio", "ریسک آسیب به خود", required=True,
               options=["خالی", "خفیف", "متوسط", "شدید"]),
            _f("other_harm_risk", "radio", "ریسک آسیب به دیگران",
               options=["خالی", "خفیف", "متوسط", "شدید"]),
            _h("جمع‌بندی"),
            _f("assessment_summary", "textarea", "جمع‌بندی ارزیابی", required=True),
            _f("recommendation", "textarea", "توصیهٔ مشاور"),
        ],
    },
    {
        "code": "std-family-assessment",
        "title": "فرم ارزیابی خانوادگی",
        "description": "فرم استاندارد رز — ارزیابی ساختار و پویایی خانواده",
        "kind": "custom",
        "fields": [
            _f("family_structure", "textarea", "ترکیب خانواده و نقش اعضا", required=True),
            _f("communication", "rating", "کیفیت ارتباط اعضا (۱ تا ۵)", required=True),
            _f("conflicts", "textarea", "تعارض‌های اصلی"),
            _f("support_level", "select", "میزان حمایت خانواده",
               options=["ضعیف", "متوسط", "خوب", "عالی"]),
            _f("family_history", "textarea", "سابقهٔ مهم خانوادگی (بیماری، طلاق، فوت و…)"),
        ],
    },
    {
        "code": "std-referral",
        "title": "فرم ارجاع",
        "description": "فرم استاندارد رز — ارجاع از سازمان/مرکز دیگر یا به متخصص دیگر",
        "kind": "custom",
        "fields": [
            _f("referring_entity", "text", "مرجع ارجاع‌کننده", required=True),
            _f("referral_reason", "textarea", "علت ارجاع", required=True),
            _f("referral_type", "select", "نوع ارجاع",
               options=["از سازمان به مرکز", "از مرکز به متخصص", "بین دو مشاور", "سایر"]),
            _f("urgency", "radio", "فوریت", options=["عادی", "اولویت‌دار", "فوری"]),
            _f("attached_docs", "textarea", "مستندات پیوست"),
        ],
    },
    {
        "code": "std-session-record",
        "title": "فرم ثبت جلسه",
        "description": "فرم استاندارد رز — ثبت خلاصهٔ جلسهٔ برگزارشده",
        "kind": "custom",
        "fields": [
            _f("session_date", "date", "تاریخ جلسه", required=True),
            _f("session_type", "select", "نوع جلسه", required=True,
               options=["حضوری", "تلفنی", "آنلاین"]),
            _f("duration_minutes", "number", "مدت جلسه (دقیقه)"),
            _f("session_summary", "textarea", "خلاصهٔ جلسه", required=True),
            _f("homework", "textarea", "تمرین/تکلیف داده‌شده"),
            _f("next_followup", "date", "پیگیری بعدی"),
        ],
    },
    {
        "code": "std-intervention-plan",
        "title": "فرم برنامه مداخله",
        "description": "فرم استاندارد رز — برنامهٔ مداخله/درمان مصوب مشاور",
        "kind": "custom",
        "fields": [
            _f("goals", "textarea", "اهداف مداخله", required=True),
            _f("interventions", "checkbox", "روش‌های مداخله",
               options=["روان‌درمانی فردی", "زوج‌درمانی", "خانواده‌درمانی", "گروه‌درمانی", "جامعه‌پژوهی/ارجاع", "سایر"]),
            _f("sessions_planned", "number", "تعداد جلسات پیش‌بینی‌شده"),
            _f("review_date", "date", "تاریخ بازنگری برنامه"),
            _f("plan_notes", "textarea", "ملاحظات"),
        ],
    },
    {
        "code": "std-follow-up",
        "title": "فرم پیگیری",
        "description": "فرم استاندارد رز — پیگیری وضعیت مراجعه‌کننده پس از جلسات",
        "kind": "custom",
        "fields": [
            _f("followup_date", "date", "تاریخ پیگیری", required=True),
            _f("contact_method", "select", "روش پیگیری",
               options=["تماس تلفنی", "پیامک", "جلسهٔ حضوری", "آنلاین"]),
            _f("status_now", "select", "وضعیت فعلی",
               options=["بهبود", "بدون تغییر", "بدتر", "عدم پاسخگویی"]),
            _f("notes", "textarea", "خلاصهٔ پیگیری", required=True),
            _f("needs_session", "yesno", "نیاز به جلسهٔ مجدد؟"),
        ],
    },
    {
        "code": "std-consent",
        "title": "فرم رضایت‌نامه",
        "description": "فرم استاندارد رز — رضایت‌نامهٔ آگاهانهٔ دریافت خدمت و پردازش داده",
        "kind": "custom",
        "fields": [
            _f("client_name", "text", "نام و نام خانوادگی", required=True),
            _f("service_desc", "textarea", "شرح خدمت دریافتی", required=True),
            _f("confidentiality_ack", "yesno", "آگاهی از اصول محرمانگی", required=True),
            _f("data_processing_consent", "yesno", "رضایت به پردازش اطلاعات", required=True),
            _f("recording_consent", "radio", "رضایت به ضبط جلسه (در صورت نیاز)",
               options=["موافقم", "موافقم فقط صوت", "مخالفم"]),
            _f("signature_note", "textarea", "امضا/تأیید متناظر (نام + تاریخ)"),
        ],
    },
    {
        "code": "std-satisfaction-survey",
        "title": "فرم ارزیابی رضایت مراجعه‌کننده",
        "description": "فرم استاندارد رز — نظرسنجی رضایت پس از خدمت",
        "kind": "survey",
        "fields": [
            _f("service_satisfaction", "rating", "رضایت کلی از خدمت", required=True),
            _f("counselor_satisfaction", "rating", "رضایت از مشاور", required=True),
            _f("staff_satisfaction", "rating", "رضایت از برخورد کارکنان پذیرش"),
            _f("wait_time_ok", "yesno", "آیا زمان انتظار مناسب بود؟"),
            _f("recommend", "rating", "احتمال توصیهٔ مرکز به دیگران (۱ تا ۵)"),
            _f("comments", "textarea", "نظرات و پیشنهادها"),
        ],
    },
    {
        "code": "std-crisis-assessment",
        "title": "فرم ارزیابی وضعیت بحرانی",
        "description": "فرم استاندارد رز — ارزیابی و مداخلهٔ وضعیت بحران",
        "kind": "custom",
        "fields": [
            _h("توصیف بحران"),
            _f("crisis_type", "select", "نوع بحران", required=True,
               options=["فکری به خودکشی", "خودآسیبی", "خشونت خانگی", "سوگ شدید", "حادثهٔ ناگوار", "سایر"]),
            _f("crisis_description", "textarea", "توصیف وضعیت", required=True),
            _f("immediate_risk", "radio", "ریسک فوری", required=True,
               options=["پایین", "متوسط", "بالا"]),
            _h("مداخلهٔ انجام‌شده"),
            _f("intervention_taken", "textarea", "اقدامات فوری", required=True),
            _f("guardian_informed", "yesno", "اطلاع به سرپرست قانونی (در صورت نیاز)"),
            _f("referral_needed", "yesno", "نیاز به ارجاع فوری (اورژانس/روان‌پزشک)"),
            _f("safety_plan", "textarea", "برنامهٔ ایمنی"),
        ],
    },
    {
        "code": "std-service-termination",
        "title": "فرم خاتمه خدمات",
        "description": "فرم استاندارد رز — خاتمهٔ خدمات و بستن پرونده",
        "kind": "custom",
        "fields": [
            _f("termination_date", "date", "تاریخ خاتمه", required=True),
            _f("termination_reason", "select", "علت خاتمه", required=True,
               options=["اتمام درمان", "درخواست مراجعه‌کننده", "عدم ادامهٔ مراجعه", "ارجاع به جای دیگر", "سایر"]),
            _f("outcome_summary", "textarea", "جمع‌بندی نتیجهٔ خدمات", required=True),
            _f("followup_plan", "textarea", "برنامهٔ پیگیری پس از خاتمه"),
            _f("archive_ok", "yesno", "تأیید آماده‌سازی پرونده برای بایگانی", required=True),
        ],
    },
]

STANDARD_FORM_CODES = tuple(f["code"] for f in STANDARD_FORMS)


def validate_standard_forms() -> None:
    """اعتبارسنجی ساختاری: انواع فیلد فقط از FIELD_TYPES فرم‌ساز باشند."""
    from app.models.forms import FIELD_TYPES

    for spec in STANDARD_FORMS:
        for field in spec["fields"]:
            if field["type"] not in FIELD_TYPES:
                raise ValueError(f"نوع فیلد نامعتبر در {spec['code']}: {field['type']}")


def seed_standard_forms(db: Session, actor_user_id=None) -> dict:
    """درج/همگام‌سازی ۱۳ فرم استاندارد بر اساس code یکتا (idempotent)."""
    validate_standard_forms()
    created, updated = 0, 0
    for spec in STANDARD_FORMS:
        obj = db.scalar(select(FormTemplate).where(FormTemplate.code == spec["code"]))
        if obj is None:
            db.add(FormTemplate(**spec, created_by_id=actor_user_id))
            created += 1
        else:
            for key in ("title", "description", "kind", "fields"):
                setattr(obj, key, spec[key])
            updated += 1
    db.commit()
    return {"created": created, "updated": updated, "total": len(STANDARD_FORMS)}
