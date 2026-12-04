"""فاز ۱۰۰ موج ۳ - INT-001: SSO خروجی رز — ورود یکتا به سامانه‌های خواهر.

جریان کامل «اتصال SSO رز» دو جهت دارد:
- ورودی (فاز ۶۵/۷۲، موجود): کاربر رز هاب با sso_token به رز دکتر می‌آید
  (api/v1/rose_sso.py)؛
- خروجی (این ماژول): کاربرِ وارد‌شدهٔ رز دکتر با یک کلیک به «تکنورز»،
  «رز سنتر»، «حضور و غیاب» و «حسابداری» می‌رود — رز دکتر یک JWT HS256
  یک‌بارمصرف با ttl کوتاه صادر می‌کند (iss=rose-psy، aud=سیستم مقصد) و
  کاربر را به ``{base_url}?sso_token=...`` هدایت می‌کند؛ سامانهٔ مقصد برای
  اعتبارسنجی، POST /integrations/sso/verify را صدا می‌زند و شناسهٔ کاربر را
  می‌گیرد؛ مصرف توکن در sso_launch_tokens ثبت و تکرار آن ۴۰۱ می‌شود.

قواعد امنیتی:
- هر سامانه فقط با base_url + secret از config فعال می‌شود؛ secret خالی =
  «پیکربندی‌نشده» (۴۰۹)؛ کلید هرگز به کلاینت/لاگ/خروجی config نمی‌رود؛
- توکن ۵ دقیقه اعتبار دارد (پیش‌فرض) و فقط یک‌بار مصرف می‌شود؛
- ادعاهای توکن فقط شناسهٔ کاربر است (id/email/name/roles) — هیچ دادهٔ
  بالینی/پرونده‌ای در توکن SSO منتقل نمی‌شود.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.integration import SSO_OUTBOUND_SYSTEMS, SsoLaunchToken
from app.models.user import User

ISSUER = "rose-psy"

SSO_SYSTEM_TITLES = {
    "teknurz": "تکنورز",
    "rose_center": "رز سنتر",
    "attendance": "حضور و غیاب",
    "accounting": "حسابداری",
}


def system_config(s, system: str) -> tuple[str, str] | None:
    """(base_url, secret) سامانه — اگر پیکربندی نشده باشد None."""
    system = (system or "").strip().lower()
    if system not in SSO_OUTBOUND_SYSTEMS:
        return None
    base = (getattr(s, f"sso_outbound_{system}_base_url", "") or "").strip().rstrip("/")
    secret = (getattr(s, f"sso_outbound_{system}_secret", "") or "").strip()
    if not base or not secret:
        return None
    return base, secret


def sso_status_out(db: Session | None = None, s=None) -> dict:
    """وضعیت SSO خروجی برای پنل مدیر — بدون هیچ secret."""
    s = s or get_settings()
    items: dict[str, dict] = {}
    for name in SSO_OUTBOUND_SYSTEMS:
        cfg = system_config(s, name)
        item: dict = {
            "title": SSO_SYSTEM_TITLES.get(name, name),
            "configured": cfg is not None,
            "base_url": cfg[0] if cfg else None,
        }
        if db is not None:
            item["issued"] = int(
                db.scalar(select(func.count()).select_from(SsoLaunchToken).where(SsoLaunchToken.system == name))
                or 0
            )
            item["consumed"] = int(
                db.scalar(
                    select(func.count())
                    .select_from(SsoLaunchToken)
                    .where(SsoLaunchToken.system == name, SsoLaunchToken.consumed_at.isnot(None))
                )
                or 0
            )
        items[name] = item
    return {"systems": items, "ttl_seconds": int(getattr(s, "sso_outbound_token_ttl_seconds", 300) or 300)}


def issue_launch_token(db: Session, user: User, system: str, ip: str | None = None) -> dict:
    """صدور توکن یک‌بارمصرف + ثبت ردیف مصرف — خروجی: ریدایرکت و انقضا.

    ValueError: سامانه ناشناخته؛ LookupError: سامانه پیکربندی‌نشده.
    """
    s = get_settings()
    cfg = system_config(s, system)
    if (system or "").strip().lower() not in SSO_OUTBOUND_SYSTEMS:
        raise ValueError("سامانهٔ مقصد ناشناخته است")
    if cfg is None:
        raise LookupError("این سامانه هنوز پیکربندی نشده است؛ با مدیر سامانه تماس بگیرید")
    base, secret = cfg
    ttl = max(30, min(int(getattr(s, "sso_outbound_token_ttl_seconds", 300) or 300), 3600))
    now = datetime.now(timezone.utc)
    jti = uuid.uuid4().hex
    claims = {
        "iss": ISSUER,
        "aud": system,
        "sub": str(user.id),
        "email": user.email or None,
        "name": user.display_name or None,
        "username": user.username,
        "roles": sorted({r.code for r in user.roles}),
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl)).timestamp()),
    }
    token = jwt.encode(claims, secret, algorithm="HS256")
    row = SsoLaunchToken(
        jti=jti,
        user_id=user.id,
        system=system,
        expires_at=now + timedelta(seconds=ttl),
        ip=(ip or "")[:64] or None,
    )
    db.add(row)
    db.commit()
    return {
        "system": system,
        "redirect_url": f"{base}?sso_token={token}",
        "expires_at": row.expires_at.isoformat(),
        "ttl_seconds": ttl,
    }


def verify_launch_token(db: Session, raw_token: str) -> dict:
    """اعتبارسنجی توکن صادرشدهٔ رز دکتر — فقط یک‌بار مصرف.

    ValueError: توکن نامعتبر/ناشناخته؛ LookupError: مصرف‌شده یا منقضی.
    خروجی: claims تأییدشده (بدون هیچ دادهٔ پرونده).
    """
    s = get_settings()
    raw_token = (raw_token or "").strip()
    if not raw_token:
        raise ValueError("توکن خالی است")

    last_error: Exception | None = None
    claims: dict | None = None
    for name in SSO_OUTBOUND_SYSTEMS:
        cfg = system_config(s, name)
        if cfg is None:
            continue
        _, secret = cfg
        try:
            claims = jwt.decode(
                raw_token, secret, algorithms=["HS256"], audience=name, issuer=ISSUER
            )
            break
        except jwt.PyJWTError as exc:  # امضا/aud/انقضا — سامانهٔ بعدی
            last_error = exc
    if claims is None:
        raise ValueError("توکن ورود یکتا نامعتبر یا منقضی است") from last_error

    jti_claim = (claims.get("jti") or "").strip()
    row = None
    if jti_claim:
        row = db.scalar(select(SsoLaunchToken).where(SsoLaunchToken.jti == jti_claim))
    if row is None:
        raise ValueError("توکن توسط این سامانه صادر نشده است")
    now = datetime.now(timezone.utc)
    if row.consumed_at is not None:
        raise LookupError("این توکن قبلاً مصرف شده است (یک‌بارمصرف)")
    if row.expires_at and row.expires_at < now:
        raise LookupError("توکن منقضی شده است")
    row.consumed_at = now
    db.commit()
    return {
        "sub": claims.get("sub"),
        "email": claims.get("email"),
        "name": claims.get("name"),
        "username": claims.get("username"),
        "roles": claims.get("roles") or [],
        "system": row.system,
        "issued_at": row.issued_at.isoformat() if row.issued_at else None,
    }
