"""Add private session materials, instructors and course certificate templates."""

from alembic import op
import sqlalchemy as sa

revision = "0056_academy_materials"
down_revision = "0055_farakhan_unique_national_code"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("payments", sa.Column("gateway_amount", sa.Numeric(16, 0), nullable=True))
    op.add_column("courses", sa.Column("instructor_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_courses_instructor", "courses", "users", ["instructor_id"], ["id"], ondelete="SET NULL"
    )
    op.add_column("courses", sa.Column("certificate_template", sa.Text(), nullable=True))
    op.add_column("certificates", sa.Column("template_body", sa.Text(), nullable=True))
    op.create_table(
        "course_materials",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("session_id", sa.Uuid(), sa.ForeignKey("course_sessions.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("filename", sa.String(200), nullable=False),
        sa.Column("media_type", sa.String(100), nullable=False),
        sa.Column("download_access", sa.String(12), nullable=False),
        sa.CheckConstraint("download_access IN ('staff','enrolled','viewers')", name="ck_course_material_access"),
    )
    op.create_index("ix_course_materials_session_id", "course_materials", ["session_id"])


def downgrade() -> None:
    op.drop_column("payments", "gateway_amount")
    op.drop_table("course_materials")
    op.drop_column("certificates", "template_body")
    op.drop_column("courses", "certificate_template")
    op.drop_constraint("fk_courses_instructor", "courses", type_="foreignkey")
    op.drop_column("courses", "instructor_id")
