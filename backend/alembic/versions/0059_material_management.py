"""Extend the existing material table without relocating uploaded bytes."""
from alembic import op
import sqlalchemy as sa

revision = "0059_material_management"
down_revision = "0058_academy_content_pdf"
branch_labels = None
depends_on = None

COLUMNS = [
    sa.Column("course_id", sa.Uuid()),
    sa.Column("title", sa.String(250)),
    sa.Column("description", sa.Text()),
    sa.Column("material_type", sa.String(20), server_default="document", nullable=False),
    sa.Column("source_type", sa.String(20), server_default="uploaded", nullable=False),
    sa.Column("size_bytes", sa.BigInteger()),
    sa.Column("sha256", sa.String(64)),
    sa.Column("storage_key", sa.String(500)),
    sa.Column("storage_provider", sa.String(20)),
    sa.Column("external_url", sa.String(1000)),
    sa.Column("scan_status", sa.String(20), server_default="clean", nullable=False),
    sa.Column("is_preview", sa.Boolean(), server_default=sa.false(), nullable=False),
    sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
    sa.Column("status", sa.String(20), server_default="published", nullable=False),
    sa.Column("uploaded_by", sa.Uuid(), sa.ForeignKey("users.id", name="fk_material_uploader", ondelete="SET NULL")),
    sa.Column("managed", sa.Boolean(), server_default=sa.false(), nullable=False),
    sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
]


def upgrade():
    op.add_column("course_sessions", sa.Column("published", sa.Boolean(), server_default=sa.true(), nullable=False))
    for column in COLUMNS:
        op.add_column("course_materials", column)
    op.execute("""UPDATE course_materials AS m SET course_id = s.course_id, title = m.filename,
        is_preview = s.is_free, storage_provider = 'local',
        storage_key = 'academy-private/' || replace(m.id::text, '-', ''),
        material_type = CASE WHEN m.media_type LIKE 'video/%' THEN 'video'
        WHEN m.media_type LIKE 'audio/%' THEN 'audio' WHEN m.media_type = 'application/pdf' THEN 'pdf'
        ELSE 'document' END FROM course_sessions AS s WHERE s.id = m.session_id""")
    op.alter_column("course_materials", "course_id", nullable=False)
    op.alter_column("course_materials", "title", nullable=False)
    op.create_unique_constraint("uq_course_sessions_id_course", "course_sessions", ["id", "course_id"])
    op.create_foreign_key("fk_material_session_course", "course_materials", "course_sessions",
                          ["session_id", "course_id"], ["id", "course_id"], ondelete="RESTRICT")
    op.create_unique_constraint("uq_material_storage_key", "course_materials", ["storage_key"])
    op.create_check_constraint("ck_material_sort", "course_materials", "sort_order >= 0")
    op.create_check_constraint("ck_material_size", "course_materials", "size_bytes >= 0")
    op.create_check_constraint("ck_material_lifecycle", "course_materials",
        "status IN ('draft','published','archived') AND scan_status IN ('pending','clean','quarantined','failed')")
    op.create_check_constraint("ck_material_locator", "course_materials",
        "(source_type = 'uploaded' AND storage_key IS NOT NULL AND storage_provider IN ('local', 's3') "
        "AND storage_provider IS NOT NULL AND external_url IS NULL) OR "
        "(source_type = 'external_link' AND external_url IS NOT NULL AND storage_key IS NULL "
        "AND storage_provider IS NULL AND size_bytes IS NULL AND sha256 IS NULL)")


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT 1 FROM course_materials WHERE managed OR status != 'published' LIMIT 1")):
        raise RuntimeError("Managed or archived materials exist; restore the pre-upgrade backup to downgrade.")
    for name in ("ck_material_locator", "ck_material_lifecycle", "ck_material_size", "ck_material_sort",
                 "uq_material_storage_key", "fk_material_session_course", "fk_material_uploader"):
        op.drop_constraint(name, "course_materials")
    op.drop_constraint("uq_course_sessions_id_course", "course_sessions")
    op.drop_column("course_sessions", "published")
    for column in reversed(COLUMNS):
        op.drop_column("course_materials", column.name)
