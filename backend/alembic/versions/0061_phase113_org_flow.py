"""فاز ۱۱۳ — فرایندپذیری پذیرش سازمانی + شفافیت وضعیت‌ها + لینک آزمون/فرم در گفتگو.

بر پایهٔ بازخورد میدانی (شش اشکال اصلی):

- ``organization_intake_policies.require_file`` — الزام بارگذاری اسکن
  معرفی‌نامه پیش از تأیید پذیرش (کاهش خطای کاربر در فرایند)؛
- سه ستون ``messages.link_kind / link_ref / link_title`` — ارسال لینک
  آزمون/پرسشنامه در گفتگو (بند ۸ سند: در همان گفتگو امکان ارائهٔ لینک
  آزمون و تکمیل فرم پرسشنامه)؛
- گسترش ``ck_messages_kind`` برای نوع پیام «link».
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0061_phase113_org_flow"
down_revision = "0060_phase112_org_intake"
branch_labels = None
depends_on = None


def _has_column(conn, table: str, column: str) -> bool:
    row = conn.execute(
        sa.text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name=:t AND column_name=:c"
        ),
        {"t": table, "c": column},
    ).first()
    return row is not None


def upgrade() -> None:
    conn = op.get_bind()

    # ۱) الزام اسکن معرفی‌نامه در قواعد پذیرش
    if not _has_column(conn, "organization_intake_policies", "require_file"):
        op.add_column(
            "organization_intake_policies",
            sa.Column("require_file", sa.Boolean(), nullable=False, server_default=sa.false()),
        )

    # ۲) لینک آزمون/فرم روی پیام گفتگو
    if not _has_column(conn, "messages", "link_kind"):
        op.add_column("messages", sa.Column("link_kind", sa.String(length=20), nullable=True))
    if not _has_column(conn, "messages", "link_ref"):
        op.add_column("messages", sa.Column("link_ref", sa.String(length=200), nullable=True))
    if not _has_column(conn, "messages", "link_title"):
        op.add_column("messages", sa.Column("link_title", sa.String(length=300), nullable=True))

    # ۳) گسترش نوع پیام با «link» — بازسازی قید کنترلی
    old_kind = conn.execute(
        sa.text(
            "SELECT pg_get_constraintdef(oid) FROM pg_constraint "
            "WHERE conname='ck_messages_kind' AND conrelid='messages'::regclass"
        )
    ).scalar()
    if old_kind and "'link'" not in old_kind:
        op.drop_constraint("ck_messages_kind", "messages", type_="check")
        op.create_check_constraint(
            "ck_messages_kind",
            "messages",
            "kind IN ('text','voice','system','image','video','file','link')",
        )


def downgrade() -> None:
    conn = op.get_bind()
    old_kind = conn.execute(
        sa.text(
            "SELECT pg_get_constraintdef(oid) FROM pg_constraint "
            "WHERE conname='ck_messages_kind' AND conrelid='messages'::regclass"
        )
    ).scalar()
    if old_kind and "'link'" in old_kind:
        op.drop_constraint("ck_messages_kind", "messages", type_="check")
        op.create_check_constraint(
            "ck_messages_kind",
            "messages",
            "kind IN ('text','voice','system','image','video','file')",
        )
    for col in ("link_title", "link_ref", "link_kind"):
        if _has_column(conn, "messages", col):
            op.drop_column("messages", col)
    if _has_column(conn, "organization_intake_policies", "require_file"):
        op.drop_column("organization_intake_policies", "require_file")
