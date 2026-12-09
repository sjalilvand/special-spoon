"""فاز ۵۲ - چت آنلاین داخلی + فاز ۱۰۷ - ماژول پیام‌رسان رز (الگوی rosemassge).

طراحی:
- ``conversations`` اتاق گفتگو است؛ kind=dm گفتگوی دو نفره، kind=group گروه
  (دعوت نفر سوم+) و kind=channel کانال اطلاع‌رسانی (فقط مدیران پیام می‌گذارند).
- ``conversation_members`` عضویت در اتاق + نقش (owner/admin/member) + نشانگر
  آخرین پیام خوانده‌شده برای محاسبهٔ شمارندهٔ نخوانده‌ها و تیک خواندن.
- ``messages`` پیام‌ها؛ kind=text متن، kind=voice پیام صوتی (بایت‌های
  ogg/webm صوتی در ``media_data`` از نوع LargeBinary نگهداری می‌شود تا
  «نگهداری و ذخیرهٔ پیام و صوت‌ها» مطابق نیازمندی ماندگار باشد؛ سقف ۵ مگابایت
  در لایهٔ API کنترل می‌شود)، kind=system رخدادهای داخلی اتاق
  (دعوت/ترک/پین/تماس) و kind=image/video/file فایل ضمیمه (ویدئو/تصویر/سند؛
  محتوا در ذخیره‌ساز پلاگین‌پذیر ADR-04 با ``file_key`` و متادیتا در ردیف).
- ویژگی‌های پیام‌رسان (فاز ۱۰۷): پاسخ به پیام (reply_to_id)، فوروارد
  (forwarded_from)، ویرایش (edited_at)، حذف نرم (is_deleted)، سنجاق
  (pinned_at).
"""
import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, LargeBinary,
    String, Text, func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

# سقف حجم فایل صوتی هر پیام (۵ مگابایت)
VOICE_MAX_BYTES = 5 * 1024 * 1024
# سقف حجم فایل ضمیمهٔ پیام (تصویر/ویدئو/سند) — هم‌راستا با پیام‌رسان رز (۱۰۰MB)
FILE_MAX_BYTES = 100 * 1024 * 1024
# سقف طول متن پیام
TEXT_MAX_LEN = 5000


class ConversationKind:
    DM = "dm"
    GROUP = "group"
    CHANNEL = "channel"
    ALL = (DM, GROUP, CHANNEL)


class MemberRole:
    OWNER = "owner"
    ADMIN = "admin"
    MEMBER = "member"
    ALL = (OWNER, ADMIN, MEMBER)
    MANAGE = (OWNER, ADMIN)  # کسانی که در کانال/گروه مدیریت می‌کنند (پیام گذاشتن در کانال)


class MessageKind:
    TEXT = "text"
    VOICE = "voice"
    SYSTEM = "system"
    IMAGE = "image"
    VIDEO = "video"
    FILE = "file"
    # فاز ۱۱۳ — لینک آزمون/پرسشنامه در گفتگو (بند ۸ سند پذیرش سازمانی)
    LINK = "link"
    ALL = (TEXT, VOICE, SYSTEM, IMAGE, VIDEO, FILE, LINK)


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (
        CheckConstraint("kind IN ('dm','group','channel')", name="ck_conversations_kind"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(10), default=ConversationKind.DM)
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # فاز ۱۰۷ — توضیح گروه/کانال (سرفصل اطلاع‌رسانی)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_message_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )

    members: Mapped[list["ConversationMember"]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan", lazy="selectin"
    )


class ConversationMember(Base):
    __tablename__ = "conversation_members"

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    invited_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # فاز ۱۰۷ — نقش عضو: owner (سازنده)، admin (مدیر ارتقایافته)، member
    role: Mapped[str] = mapped_column(String(10), default=MemberRole.MEMBER, server_default="member")
    # آخرین پیامی که این عضو خوانده است - مبنای شمارندهٔ نخوانده + تیک خواندن
    last_read_message_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )

    conversation: Mapped[Conversation] = relationship(back_populates="members")
    # نام نمایشی اعضا بدون relationship به User (جلوگیری از مپ دوبارهٔ جدول)
    # در لایهٔ API با یک کوئری دسته‌ای (IN) پر می‌شود.


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('text','voice','system','image','video','file','link')",
            name="ck_messages_kind",
        ),
        Index("ix_messages_conv_created", "conversation_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="CASCADE"), index=True
    )
    sender_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    kind: Mapped[str] = mapped_column(String(10), default=MessageKind.TEXT)
    body: Mapped[str | None] = mapped_column(Text, nullable=True)
    # پیام صوتی: بایت‌های فایل + نوع mime + مدت (میلی‌ثانیه)
    media_data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    media_mime: Mapped[str | None] = mapped_column(String(80), nullable=True)
    media_bytes: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    media_duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # فاز ۱۰۷ — فایل ضمیمه (تصویر/ویدئو/سند) در ذخیره‌ساز ADR-04
    file_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    file_provider: Mapped[str | None] = mapped_column(String(20), nullable=True)
    file_name: Mapped[str | None] = mapped_column(String(300), nullable=True)
    file_mime: Mapped[str | None] = mapped_column(String(120), nullable=True)
    file_bytes: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    # فاز ۱۱۳ — لینک آزمون/پرسشنامه (kind="link"): هدف + عنوان نمایشی
    link_kind: Mapped[str | None] = mapped_column(String(20), nullable=True)
    link_ref: Mapped[str | None] = mapped_column(String(200), nullable=True)
    link_title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # فاز ۱۰۷ — پاسخ به پیام (self-reference) + ویژگی‌های پیام‌رسان
    reply_to_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("messages.id", ondelete="SET NULL"), nullable=True
    )
    reply_to: Mapped["Message | None"] = relationship(
        "Message", remote_side=[id], foreign_keys=[reply_to_id], lazy="selectin"
    )
    forwarded_from: Mapped[str | None] = mapped_column(String(200), nullable=True)
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    pinned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
