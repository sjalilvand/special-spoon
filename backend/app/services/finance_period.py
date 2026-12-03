"""فاز ۱۰۰ - FIN-002: بستن دورهٔ مالی + تطبیق با گزارش درگاه — ماژول ۸ سند.

قواعد (ادامهٔ رویهٔ B22):
- دورهٔ مالی بازهٔ تاریخ ``paid_at`` پرداخت‌های موفق است (بازهٔ بسته
  شامل خودِ پایان دوره)؛ ساخت دورهٔ همپوشان با دورهٔ موجود ممنوع است.
- جمع‌های پولی همیشه «همین لحظه» از دادهٔ اصلی (payments/refunds)
  محاسبه و در رکورد دوره snapshot می‌شود — هم در ساخت، هم در بستن.
- تطبیق با گزارش درگاه: ردیف‌های رسید درگاه (authority/مبلغ) با
  پرداخت‌های دوره بر اساس ``payments.authority`` یکتا مچ می‌شوند؛
  نتیجهٔ هر ردیف: matched | amount_mismatch | unmatched.
- بستن دوره در صورت وجود مغایرت فقط با ``force=true`` و ثبت دلیل ممکن
  است؛ پس از بستن، دوره و snapshot آن فقط-خواندنی است.
- شمارهٔ دوره: FP-<سال شمسی>-<ترتیب> — همان الگوی SET/JE.
"""
from __future__ import annotations

import uuid
from datetime import date, datetime, time, timezone
from decimal import Decimal

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.dates import gregorian_to_jalali
from app.models.accounting import FinancePeriod, FinancePeriodStatus, FinanceStatementRow
from app.models.payment import Payment, PaymentStatus
from app.models.refund import Refund


class FinancePeriodError(Exception):
    """خطای قابل نمایش کاربر."""


def _day_bounds(d: date) -> tuple[datetime, datetime]:
    start = datetime.combine(d, time.min).replace(tzinfo=timezone.utc)
    end = datetime.combine(d, time.max).replace(tzinfo=timezone.utc)
    return start, end


def _totals(db: Session, period: FinancePeriod) -> dict:
    """جمع‌های دادهٔ اصلی برای بازهٔ دوره (پرداخت موفق، استرداد، خالص)."""
    start = _day_bounds(period.period_start)[0]
    end = _day_bounds(period.period_end)[1]
    pays = db.scalars(
        select(Payment).where(
            Payment.status == PaymentStatus.SUCCESS,
            Payment.paid_at >= start,
            Payment.paid_at <= end,
        )
    ).all()
    gross = sum(int(Decimal(p.amount)) for p in pays)
    refunds = db.scalars(
        select(Refund).where(
            Refund.executed_at >= start,
            Refund.executed_at <= end,
        )
    ).all()
    refund_total = sum(int(Decimal(r.amount)) for r in refunds)
    by_gateway: dict[str, dict] = {}
    for p in pays:
        g = (p.gateway or "?")[:30]
        row = by_gateway.setdefault(g, {"count": 0, "amount": 0})
        row["count"] += 1
        row["amount"] += int(Decimal(p.amount))
    return {
        "payments_count": len(pays),
        "gross_amount": gross,
        "refund_amount": refund_total,
        "net_amount": gross - refund_total,
        "gateway_breakdown": by_gateway,
    }


def next_period_number(db: Session) -> str:
    now = datetime.now(timezone.utc)
    jy, _, _ = gregorian_to_jalali(now.year, now.month, now.day)
    for _ in range(30):
        rows = db.execute(
            text("SELECT COUNT(*) FROM finance_periods WHERE period_no LIKE :pfx"),
            {"pfx": f"FP-{jy:04d}-%"},
        ).scalar() or 0
        candidate = f"FP-{jy:04d}-{rows + 1:06d}"
        if db.scalars(
            select(FinancePeriod.id).where(FinancePeriod.period_no == candidate)
        ).first() is None:
            return candidate
    raise FinancePeriodError("تولید شمارهٔ دورهٔ مالی ناموفق بود")


def create_period(
    db: Session, *, period_start: date, period_end: date, actor=None, title: str | None = None,
) -> FinancePeriod:
    if period_end < period_start:
        raise FinancePeriodError("بازهٔ دوره نامعتبر است (پایان قبل از شروع)")
    overlap = db.scalars(
        select(FinancePeriod).where(
            FinancePeriod.period_start <= period_end,
            FinancePeriod.period_end >= period_start,
        )
    ).first()
    if overlap is not None:
        raise FinancePeriodError(
            f"این بازه با دورهٔ {overlap.period_no} همپوشانی دارد؛ دوره‌های مالی نباید همپوشان باشند"
        )
    p = FinancePeriod(
        period_no=next_period_number(db),
        title=(title or None),
        period_start=period_start,
        period_end=period_end,
        opened_by=getattr(actor, "id", None),
    )
    db.add(p)
    db.flush()
    t = _totals(db, p)
    for k, v in t.items():
        setattr(p, k, v)
    db.commit()
    db.refresh(p)
    return p


def import_statement(
    db: Session, period: FinancePeriod, rows: list[dict], *, actor=None, replace: bool = True,
) -> dict:
    """ورود ردیف‌های «گزارش درگاه» و تطبیق با پرداخت‌های دوره.

    هر ردیف: {authority: str, amount: int, gateway_ref?: str, paid_at?: str}
    - authority مچ بر اساس payments.authority (یکتهای تراکنش سمت سامانه)
    - اگر replace و پیش‌تر ردیفی باشد، ردیف‌های قبلیِ دورهٔ باز حذف می‌شوند.
    """
    if period.status != FinancePeriodStatus.OPEN:
        raise FinancePeriodError("دورهٔ بسته‌شده قابل تطبیق مجدد نیست")
    clean: list[dict] = []
    for i, r in enumerate(rows):
        authority = str(r.get("authority") or "").strip()
        if not authority:
            raise FinancePeriodError(f"ردیف {i + 1}: شناسهٔ تراکنش (authority) الزامی است")
        try:
            amount = int(Decimal(str(r.get("amount"))))
        except Exception:
            raise FinancePeriodError(f"ردیف {i + 1}: مبلغ نامعتبر است")
        if amount < 0:
            raise FinancePeriodError(f"ردیف {i + 1}: مبلغ نمی‌تواند منفی باشد")
        clean.append({
            "authority": authority[:120],
            "amount": amount,
            "gateway_ref": (str(r.get("gateway_ref"))[:120] if r.get("gateway_ref") else None),
            "paid_at_text": (str(r.get("paid_at"))[:30] if r.get("paid_at") else None),
        })
    if not clean:
        raise FinancePeriodError("فهرست ردیف‌های گزارش درگاه خالی است")

    if replace:
        for old in db.scalars(
            select(FinanceStatementRow).where(FinanceStatementRow.period_id == period.id)
        ).all():
            db.delete(old)
        db.flush()

    start = _day_bounds(period.period_start)[0]
    end = _day_bounds(period.period_end)[1]
    period_payments = db.scalars(
        select(Payment).where(
            Payment.status == PaymentStatus.SUCCESS,
            Payment.paid_at >= start,
            Payment.paid_at <= end,
        )
    ).all()
    by_authority = {p.authority: p for p in period_payments}

    matched = amount_mismatch = unmatched = 0
    statement_total = 0
    for r in clean:
        statement_total += r["amount"]
        p = by_authority.get(r["authority"])
        row = FinanceStatementRow(
            period_id=period.id,
            authority=r["authority"],
            gateway_ref=r["gateway_ref"],
            amount=r["amount"],
            paid_at_text=r["paid_at_text"],
        )
        if p is None:
            row.match_status = "unmatched"
            unmatched += 1
        else:
            row.matched_payment_id = p.id
            row.matched_amount = int(Decimal(p.amount))
            if row.matched_amount == r["amount"]:
                row.match_status = "matched"
                matched += 1
            else:
                row.match_status = "amount_mismatch"
                amount_mismatch += 1
        db.add(row)

    db.commit()
    record_audit_period(db, period, actor=actor, action="finance.period.statement_imported",
                        detail={"rows": len(clean), "matched": matched,
                                "amount_mismatch": amount_mismatch, "unmatched": unmatched})
    return {
        "rows": len(clean),
        "matched": matched,
        "amount_mismatch": amount_mismatch,
        "unmatched": unmatched,
        "statement_total": statement_total,
    }


def reconciliation(db: Session, period: FinancePeriod) -> dict:
    """گزارش تطبیق دوره: جمع‌های دادهٔ اصلی در برابر گزارش درگاه."""
    t = _totals(db, period)
    rows = db.scalars(
        select(FinanceStatementRow).where(FinanceStatementRow.period_id == period.id)
    ).all()
    matched = sum(1 for r in rows if r.match_status == "matched")
    amount_mismatch = sum(1 for r in rows if r.match_status == "amount_mismatch")
    unmatched = sum(1 for r in rows if r.match_status == "unmatched")
    statement_total = sum(int(Decimal(r.amount)) for r in rows)
    matched_total = sum(int(Decimal(r.amount)) for r in rows if r.match_status == "matched")
    return {
        "payments_count": t["payments_count"],
        "gross_amount": t["gross_amount"],
        "refund_amount": t["refund_amount"],
        "net_amount": t["net_amount"],
        "gateway_breakdown": t["gateway_breakdown"],
        "statement_rows": len(rows),
        "statement_total": statement_total,
        "matched": matched,
        "matched_total": matched_total,
        "amount_mismatch": amount_mismatch,
        "unmatched": unmatched,
        "covered_by_statement": t["gross_amount"] == matched_total and amount_mismatch == 0,
        "has_mismatch": (unmatched + amount_mismatch) > 0,
    }


def close_period(
    db: Session, period: FinancePeriod, *, actor=None, force: bool = False, note: str | None = None,
) -> FinancePeriod:
    if period.status == FinancePeriodStatus.CLOSED:
        raise FinancePeriodError("این دوره قبلاً بسته شده است")
    rec = reconciliation(db, period)
    if rec["has_mismatch"] and not force:
        raise FinancePeriodError(
            "بستن دوره با مغایرت باز ممنوع است؛ ابتدا مغایرت‌ها را حل کنید یا با force=true و ثبت دلیل ببندید"
        )
    t = _totals(db, period)
    for k, v in t.items():
        setattr(period, k, v)
    period.status = FinancePeriodStatus.CLOSED
    period.closed_at = datetime.now(timezone.utc)
    period.closed_by = getattr(actor, "id", None)
    period.close_note = note
    db.commit()
    db.refresh(period)
    record_audit_period(db, period, actor=actor, action="finance.period.closed",
                        detail={"force": force, "reconciliation": rec})
    return period


def record_audit_period(db: Session, period: FinancePeriod, *, actor=None, action: str, detail: dict) -> None:
    from app.services.audit import record_audit

    record_audit(
        db, action=action, actor_user_id=getattr(actor, "id", None),
        entity_type="finance_period", entity_id=str(period.id), detail=detail,
    )


def period_out(db: Session, period: FinancePeriod, *, with_rows: bool = False) -> dict:
    out = {
        "id": str(period.id),
        "period_no": period.period_no,
        "title": period.title,
        "period_start": period.period_start.isoformat(),
        "period_end": period.period_end.isoformat(),
        "status": period.status,
        "payments_count": int(period.payments_count or 0),
        "gross_amount": int(period.gross_amount or 0),
        "refund_amount": int(period.refund_amount or 0),
        "net_amount": int(period.net_amount or 0),
        "gateway_breakdown": period.gateway_breakdown or {},
        "close_note": period.close_note,
        "closed_at": period.closed_at.isoformat() if period.closed_at else None,
        "created_at": period.created_at.isoformat(),
        "reconciliation": reconciliation(db, period),
    }
    if with_rows:
        rows = db.scalars(
            select(FinanceStatementRow)
            .where(FinanceStatementRow.period_id == period.id)
            .order_by(FinanceStatementRow.created_at)
        ).all()
        out["statement_rows"] = [{
            "id": str(r.id),
            "authority": r.authority,
            "gateway_ref": r.gateway_ref,
            "amount": int(Decimal(r.amount)),
            "paid_at_text": r.paid_at_text,
            "match_status": r.match_status,
            "matched_amount": int(Decimal(r.matched_amount)) if r.matched_amount is not None else None,
        } for r in rows]
    return out
