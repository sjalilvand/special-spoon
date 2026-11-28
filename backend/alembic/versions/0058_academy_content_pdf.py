"""Rich lessons, sequential access, progress, and versioned PDF templates."""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0058_academy_content_pdf"
down_revision = "0057_exam_delivery"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("course_sessions", sa.Column("body_html", sa.Text()))
    op.add_column("course_sessions", sa.Column("sequential", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("academy_watch_progress", sa.Column("percent", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("academy_watch_progress", sa.Column("seconds", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("academy_watch_progress", sa.Column("last_heartbeat_at", sa.DateTime(timezone=True)))
    op.execute("UPDATE academy_watch_progress SET percent = 100 WHERE watched")
    op.create_table(
        "academy_certificate_templates",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("course_id", sa.Uuid(), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("media_type", sa.String(30), nullable=False),
        sa.Column("background", sa.LargeBinary(), nullable=False),
        sa.Column("positions", JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_academy_certificate_templates_course_id", "academy_certificate_templates", ["course_id"])
    op.add_column("certificates", sa.Column("pdf_template_id", sa.Uuid(), sa.ForeignKey("academy_certificate_templates.id", ondelete="RESTRICT")))


def downgrade():
    op.drop_column("certificates", "pdf_template_id")
    op.drop_table("academy_certificate_templates")
    for column in ("last_heartbeat_at", "seconds", "percent"):
        op.drop_column("academy_watch_progress", column)
    op.drop_column("course_sessions", "sequential")
    op.drop_column("course_sessions", "body_html")
