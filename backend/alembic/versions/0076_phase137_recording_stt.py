# -*- coding: utf-8 -*-
"""فاز ۱۳۷ — بخش ۴ و ۵ سند اجرایی: ضبط جلسات مشاوره + تبدیل گفتار به متن.

- session_recordings: فرادادهٔ چرخهٔ ضبط (فایل فیزیکی در files با context=session_recording)
- recording_consents: رضایت دوطرفهٔ append-only با اسنپ‌شات متن رضایت‌نامه
- session_transcripts: متن جلسه (پیش‌نویس/در انتظار تأیید/تأییدشده)
- رضایت‌نامهٔ ضبط: kind جدید «recording» در consent_versions + نسخهٔ ۱ پیش‌فرض فارسی
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision = "0076_phase137_recording_stt"
down_revision = "0075_phase133_rosepro_import"
branch_labels = None
depends_on = None

_DEFAULT_CONSENT_BODY = """رضایت‌نامهٔ ضبط جلسهٔ مشاوره

با اطلاع از موارد زیر، ضبط صوتی/تصویری این جلسه را موافقت می‌کنم:
۱. هدف ضبط، تکمیل پروندهٔ الکترونیکی و بهبود کیفیت خدمات مشاوره است؛ فایل ضبط و متن آن محرمانه است و فقط با دسترسی کنترل‌شدهٔ مشاور تخصیص‌یافته و نقش‌های مجاز مرکز در دسترس قرار می‌گیرد.
۲. فایل ضبط با رمز نگهداری و دانلود آن فقط با پیوند محدود و زمان‌دار انجام می‌شود؛ همهٔ دسترسی‌ها در گزارش رخدادها ثبت می‌شود.
۳. فایل و متن ضبط پس از پایان دورهٔ نگهداری مصوب، به‌صورت امن حذف می‌شود.
۴. هیچ‌یک از محتوای جلسه برای آموزش مدل‌های هوش مصنوعی استفاده نمی‌شود.
۵. هر یک از طرفین (مشاور یا مراجعه‌کننده) می‌تواند پیش از شروع ضبط رد بگوید یا در حین جلسه رضایت خود را لغو کند؛ در آن صورت ضبط بلافاصله متوقف می‌شود.
۶. رد یا لغو رضایت هیچ اثر منفی بر ادامهٔ خدمات مشاوره ندارد.
"""

_DEFAULT_CONSENT_TITLE = "رضایت‌نامهٔ ضبط جلسهٔ مشاوره (نسخهٔ ۱)"


def upgrade() -> None:
    op.create_table(
        "session_recordings",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("case_id", UUID(as_uuid=True), sa.ForeignKey("cases.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("appointment_id", UUID(as_uuid=True), sa.ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True),
        sa.Column("call_id", UUID(as_uuid=True), sa.ForeignKey("call_sessions.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("conversation_id", UUID(as_uuid=True), sa.ForeignKey("conversations.id", ondelete="SET NULL"), nullable=True),
        sa.Column("media", sa.String(10), nullable=False, server_default="audio"),
        sa.Column("status", sa.String(20), nullable=False, server_default="recording"),
        sa.Column("started_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("stopped_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("duration_sec", sa.Integer, nullable=False, server_default="0"),
        sa.Column("chunk_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("size_bytes", sa.Integer, nullable=False, server_default="0"),
        sa.Column("sha256", sa.String(64), nullable=True),
        sa.Column("mime", sa.String(100), nullable=False, server_default="audio/webm"),
        sa.Column("storage_key", sa.String(120), nullable=True),
        sa.Column("storage", sa.String(20), nullable=True),
        sa.Column("file_id", UUID(as_uuid=True), sa.ForeignKey("files.id", ondelete="SET NULL"), nullable=True),
        sa.Column("retention_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("stop_reason", sa.String(200), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('recording','completed','interrupted','discarded','expired')", name="ck_session_recordings_status"),
        sa.CheckConstraint("media IN ('audio','video')", name="ck_session_recordings_media"),
    )
    op.create_index("ix_session_recordings_case", "session_recordings", ["case_id"])
    op.create_index("ix_session_recordings_call", "session_recordings", ["call_id"])
    op.create_index("ix_session_recordings_status", "session_recordings", ["status"])

    op.create_table(
        "recording_consents",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("call_id", UUID(as_uuid=True), sa.ForeignKey("call_sessions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("conversation_id", UUID(as_uuid=True), sa.ForeignKey("conversations.id", ondelete="SET NULL"), nullable=True),
        sa.Column("appointment_id", UUID(as_uuid=True), sa.ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True),
        sa.Column("case_id", UUID(as_uuid=True), sa.ForeignKey("cases.id", ondelete="SET NULL"), nullable=True),
        sa.Column("party_user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("party_role", sa.String(20), nullable=False, server_default="client"),
        sa.Column("decision", sa.String(20), nullable=False),
        sa.Column("consent_version_id", UUID(as_uuid=True), sa.ForeignKey("consent_versions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("text_snapshot", sa.Text, nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("ip", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("decision IN ('granted','refused','revoked')", name="ck_recording_consents_decision"),
        sa.CheckConstraint("party_role IN ('counselor','client')", name="ck_recording_consents_party"),
    )
    op.create_index("ix_recording_consents_call_party", "recording_consents", ["call_id", "party_user_id"])

    op.create_table(
        "session_transcripts",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("case_id", UUID(as_uuid=True), sa.ForeignKey("cases.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("appointment_id", UUID(as_uuid=True), sa.ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True),
        sa.Column("recording_id", UUID(as_uuid=True), sa.ForeignKey("session_recordings.id", ondelete="SET NULL"), nullable=True),
        sa.Column("call_id", UUID(as_uuid=True), sa.ForeignKey("call_sessions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("language", sa.String(10), nullable=False, server_default="fa"),
        sa.Column("status", sa.String(20), nullable=False, server_default="draft"),
        sa.Column("full_text", sa.Text, nullable=True),
        sa.Column("segments", JSONB, nullable=True),
        sa.Column("engine", sa.String(40), nullable=True),
        sa.Column("engine_meta", JSONB, nullable=True),
        sa.Column("approved_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("edited_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('draft','pending_review','approved')", name="ck_session_transcripts_status"),
    )
    op.create_index("ix_session_transcripts_case", "session_transcripts", ["case_id"])
    op.create_index("ix_session_transcripts_status", "session_transcripts", ["status"])
    op.create_index("ix_session_transcripts_recording", "session_transcripts", ["recording_id"])

    # kind جدید «recording» در چک constraint نسخه‌های رضایت‌نامه
    op.drop_constraint("ck_consent_versions_kind", "consent_versions", type_="check")
    op.create_check_constraint(
        "ck_consent_versions_kind",
        "consent_versions",
        "kind IN ('treatment','psych_test','data_share','marketing','recording')",
    )

    # نسخهٔ ۱ پیش‌فرض رضایت‌نامهٔ ضبط (idempotent — در نبود هر نسخهٔ recording)
    op.execute(
        sa.text(
            "INSERT INTO consent_versions (id, kind, version, title, body, is_active) "
            "SELECT '7a1a1111-2222-4333-8444-955555555555', 'recording', 1, :title, :body, true "
            "WHERE NOT EXISTS (SELECT 1 FROM consent_versions WHERE kind = 'recording')"
        ).bindparams(title=_DEFAULT_CONSENT_TITLE, body=_DEFAULT_CONSENT_BODY)
    )


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM consent_versions WHERE kind = 'recording'"))
    op.drop_constraint("ck_consent_versions_kind", "consent_versions", type_="check")
    op.create_check_constraint(
        "ck_consent_versions_kind",
        "consent_versions",
        "kind IN ('treatment','psych_test','data_share','marketing')",
    )
    op.drop_index("ix_session_transcripts_recording", table_name="session_transcripts")
    op.drop_index("ix_session_transcripts_status", table_name="session_transcripts")
    op.drop_index("ix_session_transcripts_case", table_name="session_transcripts")
    op.drop_table("session_transcripts")
    op.drop_index("ix_recording_consents_call_party", table_name="recording_consents")
    op.drop_table("recording_consents")
    op.drop_index("ix_session_recordings_status", table_name="session_recordings")
    op.drop_index("ix_session_recordings_call", table_name="session_recordings")
    op.drop_index("ix_session_recordings_case", table_name="session_recordings")
    op.drop_table("session_recordings")
