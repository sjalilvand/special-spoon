"""فاز ۳۵ - B25 سند جامع: لاگ تعامل دستیار هوشمند (تصمیم D07).

- هر گفتگو با دستیار (پیام/پاسخ/سرویس‌دهنده) برای ردیابی و ممیزی
  ذخیره می‌شود؛ «کلید سرویس AI هرگز در لاگ یا پاسخ نمی‌رود»؛
- محتوای حساس پرونده/بالینی به دستیار ارسال یا در لاگ ذخیره نمی‌شود
  (دستیار فقط دامنه عمومی سامانه را پاسخ می‌دهد).

فاز ۱۰۰ موج ۳ - AI-002: جدول مصرف ai_usage_logs — توکن/هزینهٔ تخمینی هر
تعامل (chat/agent) برای سقف ماهانه و گزارش مصرف مدیر (بدون کلید).
"""
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric,
    String, Text, UniqueConstraint, func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AiChatLog(Base):
    """B25 - لاگ تعامل دستیار؛ بدون کلید سرویس و بدون محتوای بالینی."""

    __tablename__ = "ai_chat_logs"
    __table_args__ = (
        Index("ix_ai_chat_logs_user", "user_id"),
        Index("ix_ai_chat_logs_created", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    provider: Mapped[str] = mapped_column(String(30))  # rule / llm (پیش‌فرض rule — D07)
    message: Mapped[str] = mapped_column(Text)
    response: Mapped[str] = mapped_column(Text)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AiUsageLog(Base):
    """فاز ۱۰۰ موج ۳ - AI-002: مصرف هر تعامل دستیار (توکن/هزینهٔ تخمینی).

    - feature: chat (دستیار ساده) | agent (حلقهٔ عامل)؛
    - tokenها سمت سرور تخمین زده می‌شود (chars/3)؛ خروجی usage واقعی مدل
      در صورت موجود بودن جایگزین تخمین می‌شود؛
    - cost_irr = total_tokens ÷ ۱۰۰۰ × ai_cost_per_1k_tokens_irr؛
    - هیچ کلید و هیچ دادهٔ بالینی در این جدول ذخیره نمی‌شود؛
    - فاز ۱۰۰ موج ۵: prompt_version_id نسخهٔ Prompt فعالِ زمان تعامل را ثبت می‌کند.
    """

    __tablename__ = "ai_usage_logs"
    __table_args__ = (
        Index("ix_ai_usage_logs_user_time", "user_id", "created_at"),
        Index("ix_ai_usage_logs_created", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    feature: Mapped[str] = mapped_column(String(20), default="chat")  # chat | agent
    provider: Mapped[str] = mapped_column(String(30), default="rule")
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0)
    completion_tokens: Mapped[int] = mapped_column(Integer, default=0)
    total_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_irr: Mapped[float] = mapped_column(Numeric(16, 2), default=0)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    prompt_version_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("ai_prompt_versions.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AiPromptVersion(Base):
    """فاز ۱۰۰ موج ۵ - AI-003: نسخه‌های متن Prompt دستیار (per key).

    - کلید رایج: ``assistant.system``؛
    - نسخهٔ فعال برای تولید پاسخ استفاده می‌شود؛ تغییر Prompt بدون بازنویسی
      کد و با امکان بازگشت (activate نسخهٔ دیگر)؛
    - متن Prompt دادهٔ پیکربندی است، نه کلید سرویس — در خروجی مدیر نمایش
      داده می‌شود اما هیچ کلید سرویسی در این جدول ذخیره/افشا نمی‌شود.
    """

    __tablename__ = "ai_prompt_versions"
    __table_args__ = (
        UniqueConstraint("key", "version", name="uq_ai_prompt_versions_key_version"),
        Index("ix_ai_prompt_versions_key", "key"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    key: Mapped[str] = mapped_column(String(100))
    version: Mapped[int] = mapped_column(Integer, default=1)
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    prompt_text: Mapped[str] = mapped_column(Text)
    params: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AiResponseFeedback(Base):
    """فاز ۱۰۰ موج ۵ - AI-003: ارزیابی پاسخ دستیار توسط کاربر/مدیر.

    - rating ۱..۵ بر هر تعامل ثبت‌شده در ai_usage_logs؛
    - ارزیاب: صاحب تعامل یا مدیر سامانه؛ هر ارزیابی در Audit ثبت می‌شود؛
    - یادداشت اختیاری؛ هیچ دادهٔ بالینی در یادداشت نباید وارد شود
      (مسئولیت کاربر؛ پاسخ‌ها از قبل ماسک دادهٔ حساس شده‌اند).
    """

    __tablename__ = "ai_response_feedback"
    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="ck_ai_response_feedback_rating"),
        Index("ix_ai_response_feedback_usage", "usage_log_id"),
        Index("ix_ai_response_feedback_created", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    usage_log_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("ai_usage_logs.id", ondelete="CASCADE"), nullable=True
    )
    rating: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    evaluator_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
