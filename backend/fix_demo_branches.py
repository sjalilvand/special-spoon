from sqlalchemy import exists, select
from app.db.session import SessionLocal
from app.models.branch import Branch, BranchStatus, Clinic
from app.models.people import Counselor

db = SessionLocal()
try:
    rose = db.scalars(select(Clinic).where(Clinic.slug == "rose")).first()
    demo = db.scalars(select(Clinic).where(Clinic.slug == "rosepsy-main")).first()
    rose_provs = {b.province for b in db.scalars(
        select(Branch).where(Branch.clinic_id == rose.id)).all() if b.province}
    has_active = exists(select(1).select_from(Counselor).where(
        Counselor.branch_id == Branch.id, Counselor.status == "active"))
    rows = db.scalars(select(Branch).where(
        Branch.status == BranchStatus.PUBLISHED,
        Branch.clinic_id == demo.id,
        Branch.province.in_(rose_provs),
        ~has_active,
    )).all()
    for b in rows:
        b.status = BranchStatus.DRAFT
    db.commit()
    print("[OK] demo branches demoted to draft:", len(rows))
finally:
    db.close()
