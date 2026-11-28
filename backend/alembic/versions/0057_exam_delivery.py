"""Configure academy exams and persist question snapshots."""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0057_exam_delivery"
down_revision = "0056_academy_materials"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("course_sessions", sa.Column("is_required", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("exams", sa.Column("questions_per_attempt", sa.Integer()))
    op.add_column("exams", sa.Column("cooldown_minutes", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("exam_questions", sa.Column("kind", sa.String(8), nullable=False, server_default="mcq"))
    op.add_column("exam_questions", sa.Column("explanation", sa.Text()))
    op.add_column("exam_questions", sa.Column("category", sa.String(120)))
    op.add_column("exam_attempts", sa.Column("delivery", JSONB()))
    op.alter_column("exams", "duration_minutes", existing_type=sa.Integer(), nullable=True)
    op.alter_column("exams", "max_attempts", existing_type=sa.Integer(), nullable=True)


def downgrade():
    op.drop_column("course_sessions", "is_required")
    op.execute("UPDATE exams SET duration_minutes = 30 WHERE duration_minutes IS NULL")
    op.execute("UPDATE exams SET max_attempts = 3 WHERE max_attempts IS NULL")
    op.alter_column("exams", "duration_minutes", existing_type=sa.Integer(), nullable=False)
    op.alter_column("exams", "max_attempts", existing_type=sa.Integer(), nullable=False)
    op.drop_column("exam_attempts", "delivery")
    if op.get_bind().scalar(sa.text("SELECT 1 FROM exam_questions WHERE kind = 'essay' LIMIT 1")):
        raise RuntimeError("Downgrade would remove the type of existing practice questions")
    op.drop_column("exam_questions", "kind")
    op.drop_column("exam_questions", "category")
    op.drop_column("exam_questions", "explanation")
    op.drop_column("exams", "cooldown_minutes")
    op.drop_column("exams", "questions_per_attempt")
