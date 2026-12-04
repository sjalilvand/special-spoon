"""فاز ۱۰۰ موج ۳ - AI-001/AI-002: حاکمیت ابزارهای هوش مصنوعی.

AI-001 «کنترل دسترسی ابزارهای هوش مصنوعی + جلوگیری از افشای پرونده»:
- سیاست دسترسی config-محور (همان الگوی D07): ``ai_enabled`` کلید خاموش/روشن
  سراسری و ``ai_blocked_roles`` فهرست نقش‌های مسدود — نقش مسدود ۴۰۳ می‌گیرد؛
- لایهٔ دوم دفاع، ماسک‌کردن دادهٔ حساس در «همهٔ متن‌هایی» که از سامانه به
  کاربر/مدل/لاگ می‌رسد: شماره کارت بانکی، شبا، کد ملی برچسب‌دار و ایمیل
  mask می‌شوند؛ ابزارهای عامل هم ساختاراً فقط دادهٔ خود کاربر یا آمار تجمیعی
  برمی‌گردانند (بدون نام مراجع و بدون محتوای بالینی) — مرز پرونده دوبل است.

AI-002 «مدیریت مصرف توکن/هزینه + سقف درخواست»:
- هر تعامل در ai_usage_logs ثبت می‌شود (توکن تخمینی سمت سرور، هزینهٔ
  تخمینی با نرخ config)؛ سقف‌های per-user: پیام روزانه، توکن ماهانه و
  هزینهٔ ماهانه — عبور از سقف = ۴۲۹ با پیام فارسی روشن؛
- گزارش مصرف برای مدیر سامانه: جمع کل، تفکیک feature و برترین کاربران.

هیچ کلید سرویس AI در این ماژول یا خروجی آن ظاهر نمی‌شود.
"""
from __future__ import annotations

import math
import re
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.models.ai import AiUsageLog
from app.models.user import User

FEATURES = ("chat", "agent")

# ---------------------------------------------------------------- AI-001 policy


def blocked_role_codes(s: Settings | None = None) -> set[str]:
    """کدهای نقش مسدود از config (کاما/فاصله جداشده)."""
    s = s or get_settings()
    raw = (getattr(s, "ai_blocked_roles", "") or "").strip()
    return {c.strip().upper() for c in raw.replace("،", ",").split(",") if c.strip()}


def ai_access_allowed(user: User, s: Settings | None = None) -> tuple[bool, str]:
    """(مجاز؟، دلیل) — نقش‌های مسدود و کلید خاموش سراسری را رد می‌کند."""
    s = s or get_settings()
    if not bool(getattr(s, "ai_enabled", True)):
        return False, "ابزارهای هوش مصنوعی در سامانه موقتاً غیرفعال شده‌اند"
    blocked = blocked_role_codes(s)
    if not blocked:
        return True, ""
    user_roles = {r.code for r in user.roles}
    hit = user_roles & blocked
    if hit:
        return False, "دسترسی شما به ابزارهای هوش مصنوعی بر اساس سیاست سامانه مجاز نیست"
    return True, ""


def policy_out(s: Settings | None = None) -> dict:
    """سیاست مؤثر — بدون هیچ کلیدی (شفافیت برای پنل مدیر)."""
    s = s or get_settings()
    return {
        "enabled": bool(getattr(s, "ai_enabled", True)),
        "blocked_roles": sorted(blocked_role_codes(s)),
        "daily_message_limit": int(getattr(s, "ai_daily_message_limit", 0) or 0),
        "monthly_token_limit": int(getattr(s, "ai_monthly_token_limit", 0) or 0),
        "monthly_cost_limit_irr": float(getattr(s, "ai_monthly_cost_limit_irr", 0) or 0),
        "cost_per_1k_tokens_irr": float(getattr(s, "ai_cost_per_1k_tokens_irr", 0) or 0),
    }


# ---------------------------------------------------- AI-001 redaction (مرز پرونده)
_CARD_RE = re.compile(r"\b(?:\d{4}[ -]){3}\d{4}\b")
_IBAN_RE = re.compile(r"\bIR\s?\d{2}(?:[ ]?\d{4}){4,6}\b")
_NAT_ID_RE = re.compile(r"(کد\s*ملی|national\s*id|nationalId)\s*[:=]?\s*(\d{10})\b")
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")

_CARD_MASK = "****-****-****-****"


def redact_sensitive(text: str | None) -> str:
    """ماسک دادهٔ حساس در متن خروجی (کارت بانکی، شبا، کد ملی برچسب‌دار، ایمیل).

    موبایل (09xxxxxxxxx) عمداً ماسک نمی‌شود؛ ابزار ثبت درخواست مشاوره به آن
    نیاز دارد و مرز پرونده با ابزارهای «فقط خودِ کاربر» و آمار تجمیعی تضمین
    شده است.
    """
    if not text:
        return ""
    out = text
    out = _CARD_RE.sub(_CARD_MASK, out)
    out = _IBAN_RE.sub(lambda m: (m.group(0)[:4] + " **** **** **** ****"), out)
    out = _NAT_ID_RE.sub(lambda m: f"{m.group(1)}: **********", out)
    out = _EMAIL_RE.sub("[ایمیل حذف شد]", out)
    return out


# ---------------------------------------------------- AI-002 usage & limits
def estimate_tokens(text: str | None) -> int:
    """تخمین قطعی توکن فارسی/لاتین (~۳ نویسه بر توکن) — حداقل ۱."""
    n = len((text or "").strip())
    return max(1, math.ceil(n / 3)) if n else 0


def _month_start(now: datetime) -> datetime:
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def _day_start(now: datetime) -> datetime:
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


def check_usage_limits(db: Session, user_id: uuid.UUID, s: Settings | None = None) -> tuple[bool, str]:
    """True = مجاز؛ False = سقف پر شده با دلیل فارسی (۴۲۹ در لایهٔ API)."""
    s = s or get_settings()
    now = datetime.now(timezone.utc)

    daily = int(getattr(s, "ai_daily_message_limit", 0) or 0)
    if daily > 0:
        used = int(
            db.scalar(
                select(func.count())
                .select_from(AiUsageLog)
                .where(AiUsageLog.user_id == user_id, AiUsageLog.created_at >= _day_start(now))
            )
            or 0
        )
        if used >= daily:
            return False, "سقف پیام‌های روزانهٔ دستیار هوشمند پر شد؛ فردا دوباره تلاش کنید"

    monthly_tokens = int(getattr(s, "ai_monthly_token_limit", 0) or 0)
    if monthly_tokens > 0:
        tokens = int(
            db.scalar(
                select(func.coalesce(func.sum(AiUsageLog.total_tokens), 0)).where(
                    AiUsageLog.user_id == user_id, AiUsageLog.created_at >= _month_start(now)
                )
            )
            or 0
        )
        if tokens >= monthly_tokens:
            return False, "سقف مصرف توکن ماهانهٔ شما پر شده است؛ با پشتیبانی تماس بگیرید"

    monthly_cost = float(getattr(s, "ai_monthly_cost_limit_irr", 0) or 0)
    if monthly_cost > 0:
        cost = float(
            db.scalar(
                select(func.coalesce(func.sum(AiUsageLog.cost_irr), 0)).where(
                    AiUsageLog.user_id == user_id, AiUsageLog.created_at >= _month_start(now)
                )
            )
            or 0
        )
        if cost >= monthly_cost:
            return False, "سقف هزینهٔ ماهانهٔ ابزارهای هوشمند پر شده است؛ با پشتیبانی تماس بگیرید"

    return True, ""


def record_usage(
    db: Session,
    *,
    user_id: uuid.UUID | None,
    feature: str,
    provider: str,
    prompt_text: str = "",
    response_text: str = "",
    latency_ms: int | None = None,
    usage: dict | None = None,
    prompt_version_id: uuid.UUID | None = None,
) -> AiUsageLog:
    """ثبت مصرف یک تعامل — توکن واقعی مدل (usage) در اولویت، وگرنه تخمین.

    فاز ۱۰۰ موج ۵ (AI-003): ``prompt_version_id`` نسخهٔ Prompt فعالِ زمان
    تعامل را ثبت می‌کند تا پاسخ‌ها به نسخهٔ خودشان قابل‌ردیابی باشند.
    """
    s = get_settings()
    feature = (feature or "chat").lower()
    if feature not in FEATURES:
        feature = "chat"
    if usage and int(usage.get("total_tokens") or 0) > 0:
        prompt_tokens = int(usage.get("prompt_tokens") or 0)
        completion_tokens = int(usage.get("completion_tokens") or 0)
        total_tokens = int(usage.get("total_tokens") or (prompt_tokens + completion_tokens))
    else:
        prompt_tokens = estimate_tokens(prompt_text)
        completion_tokens = estimate_tokens(response_text)
        total_tokens = prompt_tokens + completion_tokens
    rate = float(getattr(s, "ai_cost_per_1k_tokens_irr", 0) or 0)
    cost = round(total_tokens / 1000.0 * rate, 2) if rate > 0 else 0.0
    row = AiUsageLog(
        user_id=user_id,
        feature=feature,
        provider=(provider or "rule")[:30],
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        total_tokens=total_tokens,
        cost_irr=cost,
        latency_ms=latency_ms,
        prompt_version_id=prompt_version_id,
    )
    db.add(row)
    db.commit()
    return row


def usage_summary(db: Session, days: int = 30) -> dict:
    """گزارش مصرف برای مدیر (AI-002) — جمع کل/روز، تفکیک feature، برترین کاربران."""
    days = max(1, min(int(days or 30), 365))
    since = datetime.now(timezone.utc) - timedelta(days=days)
    total = db.scalar(
        select(func.count()).select_from(AiUsageLog).where(AiUsageLog.created_at >= since)
    ) or 0
    tokens = db.scalar(
        select(func.coalesce(func.sum(AiUsageLog.total_tokens), 0)).where(
            AiUsageLog.created_at >= since
        )
    ) or 0
    cost = db.scalar(
        select(func.coalesce(func.sum(AiUsageLog.cost_irr), 0)).where(AiUsageLog.created_at >= since)
    ) or 0
    by_feature = db.execute(
        select(AiUsageLog.feature, func.count())
        .where(AiUsageLog.created_at >= since)
        .group_by(AiUsageLog.feature)
    ).all()
    # برترین کاربران — شناسه و شمار (نام در لایهٔ API کامل می‌شود)
    top = db.execute(
        select(AiUsageLog.user_id, func.count(), func.coalesce(func.sum(AiUsageLog.total_tokens), 0))
        .where(AiUsageLog.created_at >= since, AiUsageLog.user_id.isnot(None))
        .group_by(AiUsageLog.user_id)
        .order_by(func.count().desc())
        .limit(20)
    ).all()
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today_count = db.scalar(
        select(func.count()).select_from(AiUsageLog).where(AiUsageLog.created_at >= today)
    ) or 0
    return {
        "window_days": days,
        "total_interactions": int(total),
        "today_interactions": int(today_count),
        "total_tokens": int(tokens),
        "total_cost_irr": round(float(cost), 2),
        "by_feature": {f: int(c) for f, c in by_feature},
        "top_users": [
            {"user_id": str(u), "interactions": int(c), "tokens": int(t)} for u, c, t in top
        ],
    }
