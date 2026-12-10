"""Rosepsy phase66b hotfix: link orphan national-ID user accounts to
counselor profiles so seed_rose_data.py no longer hits
"duplicate key ix_users_username". Idempotent + non-destructive."""
from sqlalchemy import text

from app.db.session import SessionLocal

SQL_CANONICALIZE = """
UPDATE counselors SET national_id = u.username, updated_at = now()
FROM users u
WHERE counselors.user_id = u.id
  AND u.username ~ '^[0-9]{10}$'
  AND counselors.national_id IS DISTINCT FROM u.username
  AND NOT EXISTS (SELECT 1 FROM counselors c3
                  WHERE c3.national_id = u.username AND c3.id <> counselors.id);
"""

SQL_LINK_ORPHANS = """
INSERT INTO counselors (id, counselor_code, first_name, last_name, national_id, status, user_id)
SELECT gen_random_uuid(),
       'C-' || u.username,
       split_part(u.display_name, ' ', 1),
       CASE WHEN position(' ' in u.display_name) > 0
            THEN substring(u.display_name from position(' ' in u.display_name) + 1)
            ELSE u.display_name END,
       u.username,
       'active',
       u.id
FROM users u
WHERE u.username ~ '^[0-9]{10}$'
  AND NOT EXISTS (SELECT 1 FROM counselors c WHERE c.user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM counselors c2 WHERE c2.national_id = u.username);
"""

db = SessionLocal()
r1 = db.execute(text(SQL_CANONICALIZE)); db.commit()
print("[OK] drifted national-IDs canonicalized:", r1.rowcount)
r2 = db.execute(text(SQL_LINK_ORPHANS)); db.commit()
print("[OK] orphan accounts linked to counselor profiles:", r2.rowcount)
db.close()
