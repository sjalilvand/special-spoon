"""فاز ۱۰۰ موج ۳ - TEST-002/003: نسخهٔ ابزار + تفکیک نمرهٔ خام/استاندارد + تأیید متخصص."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0067_psych_test_versions"
down_revision = "0066_ai_usage_logs"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "psych_test_versions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("test_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("psych_tests.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("source_name", sa.String(300), nullable=True),
        sa.Column("source_detail", sa.Text, nullable=True),
        sa.Column("snapshot", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="{}"),
        sa.Column("question_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("max_score", sa.Integer, nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("note", sa.String(1000), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("test_id", "version", name="uq_psych_version_test_no"),
    )
    op.create_index("ix_psych_versions_test", "psych_test_versions", ["test_id"])
    op.create_index("ix_psych_versions_active", "psych_test_versions", ["test_id", "is_active"])

    op.add_column("psych_attempts",
                  sa.Column("test_version_id", postgresql.UUID(as_uuid=True),
                            sa.ForeignKey("psych_test_versions.id", ondelete="SET NULL"), nullable=True))
    op.add_column("psych_attempts",
                  sa.Column("raw_score", sa.Numeric(16, 2), nullable=True))
    op.add_column("psych_attempts",
                  sa.Column("standard_score", sa.Numeric(8, 2), nullable=True))
    op.add_column("psych_attempts",
                  sa.Column("specialist_review_status", sa.String(20), nullable=False, server_default="pending"))
    op.add_column("psych_attempts",
                  sa.Column("specialist_note", sa.String(1000), nullable=True))
    op.add_column("psych_attempts",
                  sa.Column("specialist_reviewed_by", postgresql.UUID(as_uuid=True),
                            sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True))
    op.add_column("psych_attempts",
                  sa.Column("specialist_reviewed_at", sa.DateTime(timezone=True), nullable=True))
    # ترمیم دادهٔ موجود: نمرهٔ خام = score فعلی؛ نمرهٔ استاندارد هنوز خالی (بازمحاسبهٔ دستی)
    op.execute("UPDATE psych_attempts SET raw_score = score WHERE raw_score IS NULL")
    op.create_check_constraint(
        "ck_psych_attempts_review_status", "psych_attempts",
        "specialist_review_status IN ('pending','approved','rejected')",
    )


def downgrade():
    op.drop_constraint("ck_psych_attempts_review_status", "psych_attempts", type_="check")
    op.drop_column("psych_attempts", "specialist_reviewed_at")
    op.drop_column("psych_attempts", "specialist_reviewed_by")
    op.drop_column("psych_attempts", "specialist_note")
    op.drop_column("psych_attempts", "specialist_review_status")
    op.drop_column("psych_attempts", "standard_score")
    op.drop_column("psych_attempts", "raw_score")
    op.drop_column("psych_attempts", "test_version_id")
    op.drop_index("ix_psych_versions_active", table_name="psych_test_versions")
    op.drop_index("ix_psych_versions_test", table_name="psych_test_versions")
    op.drop_table("psych_test_versions")
