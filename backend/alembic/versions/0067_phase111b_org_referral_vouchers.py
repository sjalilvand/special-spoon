"""فاز ۱۱۱ — مدیریت معرفی‌نامه‌های سازمانی (بانک مسکن)، جدول ۱۰ جلسه و تخصیص آزمون در اتاق مشاوره."""

from alembic import op

revision = "0067_phase111b_org_referral_vouchers"
down_revision = "0066_phase119_consult_status"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    CREATE TABLE IF NOT EXISTS org_referral_vouchers (
        id UUID PRIMARY KEY,
        organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
        contract_id UUID NULL REFERENCES contracts(id) ON DELETE SET NULL,
        voucher_number VARCHAR(80) NOT NULL UNIQUE,
        issue_date DATE NOT NULL,
        expiry_date DATE NULL,
        employee_national_id VARCHAR(20) NOT NULL,
        employee_personnel_code VARCHAR(50) NULL,
        employee_full_name VARCHAR(200) NOT NULL,
        patient_full_name VARCHAR(200) NOT NULL,
        patient_relation VARCHAR(30) NOT NULL DEFAULT 'self',
        patient_mobile VARCHAR(20) NOT NULL,
        applicant_id UUID NULL REFERENCES applicants(id) ON DELETE SET NULL,
        case_id UUID NULL REFERENCES cases(id) ON DELETE SET NULL,
        max_sessions INTEGER NOT NULL DEFAULT 10,
        used_sessions INTEGER NOT NULL DEFAULT 0,
        max_tests INTEGER NOT NULL DEFAULT 2,
        used_tests INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(30) NOT NULL DEFAULT 'registered',
        sms_sent_at TIMESTAMPTZ NULL,
        reception_verified_at TIMESTAMPTZ NULL,
        reception_verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
        settlement_statement_id UUID NULL REFERENCES org_statements(id) ON DELETE SET NULL,
        note TEXT NULL,
        created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT ck_org_voucher_status CHECK (
            status IN ('registered','contacted','active','completed','settled','expired','cancelled')
        ),
        CONSTRAINT ck_org_voucher_relation CHECK (
            patient_relation IN ('self','spouse','child','parent','other')
        )
    );
    """)
    op.execute("CREATE INDEX IF NOT EXISTS ix_org_vouchers_org ON org_referral_vouchers(organization_id);")
    op.execute("CREATE INDEX IF NOT EXISTS ix_org_vouchers_emp_nid ON org_referral_vouchers(employee_national_id);")
    op.execute("CREATE INDEX IF NOT EXISTS ix_org_vouchers_mobile ON org_referral_vouchers(patient_mobile);")
    op.execute("CREATE INDEX IF NOT EXISTS ix_org_vouchers_case ON org_referral_vouchers(case_id);")

    op.execute("""
    CREATE TABLE IF NOT EXISTS org_referral_voucher_rows (
        id UUID PRIMARY KEY,
        voucher_id UUID NOT NULL REFERENCES org_referral_vouchers(id) ON DELETE CASCADE,
        row_number INTEGER NOT NULL,
        service_kind VARCHAR(30) NOT NULL DEFAULT 'counseling',
        service_date DATE NOT NULL,
        appointment_id UUID NULL REFERENCES appointments(id) ON DELETE SET NULL,
        session_id UUID NULL REFERENCES sessions(id) ON DELETE SET NULL,
        psych_attempt_id UUID NULL REFERENCES psych_attempts(id) ON DELETE SET NULL,
        counselor_id UUID NULL REFERENCES counselors(id) ON DELETE SET NULL,
        counselor_confirmed_at TIMESTAMPTZ NULL,
        client_confirmed_at TIMESTAMPTZ NULL,
        gross_amount NUMERIC(16, 2) NOT NULL DEFAULT 0,
        org_share_amount NUMERIC(16, 2) NOT NULL DEFAULT 0,
        applicant_share_amount NUMERIC(16, 2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'confirmed',
        note VARCHAR(500) NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT uq_voucher_row_num UNIQUE (voucher_id, row_number),
        CONSTRAINT ck_voucher_row_kind CHECK (service_kind IN ('counseling','psych_test')),
        CONSTRAINT ck_voucher_row_status CHECK (status IN ('pending','confirmed','voided'))
    );
    """)
    op.execute("CREATE INDEX IF NOT EXISTS ix_voucher_rows_voucher ON org_referral_voucher_rows(voucher_id);")

    op.execute("""
    CREATE TABLE IF NOT EXISTS case_test_assignments (
        id UUID PRIMARY KEY,
        case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        test_id UUID NOT NULL REFERENCES psych_tests(id) ON DELETE RESTRICT,
        voucher_id UUID NULL REFERENCES org_referral_vouchers(id) ON DELETE SET NULL,
        assigned_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
        execution_mode VARCHAR(20) NOT NULL DEFAULT 'in_clinic',
        status VARCHAR(20) NOT NULL DEFAULT 'assigned',
        attempt_id UUID NULL REFERENCES psych_attempts(id) ON DELETE SET NULL,
        counselor_note VARCHAR(1000) NULL,
        assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        completed_at TIMESTAMPTZ NULL,
        CONSTRAINT ck_case_test_mode CHECK (execution_mode IN ('in_clinic','online_link')),
        CONSTRAINT ck_case_test_status CHECK (status IN ('assigned','in_progress','completed','cancelled'))
    );
    """)
    op.execute("CREATE INDEX IF NOT EXISTS ix_case_test_assign_case ON case_test_assignments(case_id);")

    op.execute("ALTER TABLE appointments ADD COLUMN IF NOT EXISTS org_voucher_id UUID NULL REFERENCES org_referral_vouchers(id) ON DELETE SET NULL;")
    op.execute("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS org_voucher_id UUID NULL REFERENCES org_referral_vouchers(id) ON DELETE SET NULL;")
    op.execute("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS room_arrived_at TIMESTAMPTZ NULL;")
    op.execute("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS room_ended_at TIMESTAMPTZ NULL;")

    # فاز ۱۱۲ — منشأٔ ثبت متقاضی از معرفی‌نامهٔ سازمانی (گسترش CHECK فعلی manual/excel)
    op.execute("ALTER TABLE applicants DROP CONSTRAINT IF EXISTS ck_applicants_source;")
    op.execute(
        "ALTER TABLE applicants ADD CONSTRAINT ck_applicants_source "
        "CHECK (record_source IN ('manual','excel','org_voucher'));"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE applicants DROP CONSTRAINT IF EXISTS ck_applicants_source;")
    op.execute(
        "ALTER TABLE applicants ADD CONSTRAINT ck_applicants_source "
        "CHECK (record_source IN ('manual','excel'));"
    )
    op.execute("ALTER TABLE sessions DROP COLUMN IF EXISTS room_ended_at;")
    op.execute("ALTER TABLE sessions DROP COLUMN IF EXISTS room_arrived_at;")
    op.execute("ALTER TABLE sessions DROP COLUMN IF EXISTS org_voucher_id;")
    op.execute("ALTER TABLE appointments DROP COLUMN IF EXISTS org_voucher_id;")
    op.execute("DROP TABLE IF EXISTS case_test_assignments;")
    op.execute("DROP TABLE IF EXISTS org_referral_voucher_rows;")
    op.execute("DROP TABLE IF EXISTS org_referral_vouchers;")
