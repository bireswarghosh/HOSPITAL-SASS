-- ============================================================
-- SaaS Multi-Tenancy Tables (Phase 1)
-- Target: db_flinalords_new (PostgreSQL)
-- These are NEW tables; legacy tables are NOT touched here
-- (legacy tables get hospital_id in a separate migration step)
-- ============================================================

BEGIN;

-- Hospital (replaces/inherits saas_registraction_table)
CREATE TABLE IF NOT EXISTS "hospital" (
    "hospital_id"            SERIAL PRIMARY KEY,
    "slug"                   VARCHAR(100) NOT NULL UNIQUE,
    "hospital_name"          VARCHAR(255) NOT NULL,
    "hospital_logo"          VARCHAR(500),
    "hospital_email"         VARCHAR(255),
    "hospital_type"          VARCHAR(50)  NOT NULL DEFAULT 'private',
    "phone"                  VARCHAR(20),
    "address"                VARCHAR(500),
    "city"                   VARCHAR(100),
    "state"                  VARCHAR(100),
    "pin_code"               VARCHAR(10),
    "no_of_beds"             INTEGER,
    "emergency_available"    BOOLEAN NOT NULL DEFAULT FALSE,
    "ambulance_contact"      VARCHAR(20),
    "status"                 VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending|active|suspended|expired
    "is_verified"            BOOLEAN NOT NULL DEFAULT FALSE,
    "timezone"               VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
    "created_at"             TIMESTAMP NOT NULL DEFAULT NOW(),
    "updated_at"             TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Subscription Plans
CREATE TABLE IF NOT EXISTS "plan" (
    "plan_id"                SERIAL PRIMARY KEY,
    "name"                   VARCHAR(100) NOT NULL,
    "code"                   VARCHAR(50) NOT NULL UNIQUE,
    "description"            TEXT,
    "price_monthly"          NUMERIC(12,2) NOT NULL DEFAULT 0,
    "price_yearly"           NUMERIC(12,2) NOT NULL DEFAULT 0,
    "currency"               VARCHAR(3) NOT NULL DEFAULT 'INR',
    "feature_json"           JSONB NOT NULL DEFAULT '{}',
    "limits_json"            JSONB NOT NULL DEFAULT '{}',
    "is_active"              BOOLEAN NOT NULL DEFAULT TRUE,
    "created_at"             TIMESTAMP NOT NULL DEFAULT NOW(),
    "updated_at"             TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Hospital Subscription (lifecycle)
CREATE TABLE IF NOT EXISTS "subscription" (
    "subscription_id"        SERIAL PRIMARY KEY,
    "hospital_id"            INTEGER NOT NULL REFERENCES "hospital"("hospital_id") ON DELETE CASCADE,
    "plan_id"                INTEGER NOT NULL REFERENCES "plan"("plan_id"),
    "status"                 VARCHAR(20) NOT NULL DEFAULT 'trial', -- trial|active|grace|expired|cancelled|suspended
    "start_at"               TIMESTAMP,
    "trial_end_at"           TIMESTAMP,
    "current_period_start"   TIMESTAMP,
    "current_period_end"     TIMESTAMP,
    "auto_renew"             BOOLEAN NOT NULL DEFAULT TRUE,
    "cancel_at"              TIMESTAMP,
    "razorpay_sub_id"        VARCHAR(100),
    "created_at"             TIMESTAMP NOT NULL DEFAULT NOW(),
    "updated_at"             TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE ("hospital_id", "plan_id")
);
CREATE INDEX IF NOT EXISTS idx_subscription_hospital ON "subscription"("hospital_id");

-- Subscription / Razorpay Payments
CREATE TABLE IF NOT EXISTS "subscription_payment" (
    "payment_id"             SERIAL PRIMARY KEY,
    "subscription_id"        INTEGER NOT NULL REFERENCES "subscription"("subscription_id") ON DELETE CASCADE,
    "hospital_id"            INTEGER NOT NULL REFERENCES "hospital"("hospital_id") ON DELETE CASCADE,
    "amount"                 NUMERIC(12,2) NOT NULL,
    "currency"               VARCHAR(3) NOT NULL DEFAULT 'INR',
    "razorpay_payment_id"    VARCHAR(100),
    "razorpay_order_id"      VARCHAR(100),
    "status"                 VARCHAR(20) NOT NULL DEFAULT 'pending', -- created|authorized|captured|failed|refunded
    "payment_method"         VARCHAR(50),
    "invoice_id"             VARCHAR(100),
    "paid_at"                TIMESTAMP,
    "payload_json"           JSONB,
    "created_at"             TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sp_payment_hospital ON "subscription_payment"("hospital_id");
CREATE INDEX IF NOT EXISTS idx_sp_payment_subscription ON "subscription_payment"("subscription_id");

-- Hospital users (bridge: authentication rows scoped to a hospital)
CREATE TABLE IF NOT EXISTS "hospital_user" (
    "id"                     SERIAL PRIMARY KEY,
    "hospital_id"            INTEGER NOT NULL REFERENCES "hospital"("hospital_id") ON DELETE CASCADE,
    "user_id"                INTEGER,                  -- legacy authentication.UserId (nullable for new users)
    "role"                   VARCHAR(50) NOT NULL DEFAULT 'staff', -- saas_admin|hospital_admin|doctor|receptionist|lab|pathologist|staff
    "is_active"              BOOLEAN NOT NULL DEFAULT TRUE,
    "created_at"             TIMESTAMP NOT NULL DEFAULT NOW(),
    "updated_at"             TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE ("hospital_id", "user_id")
);
CREATE INDEX IF NOT EXISTS idx_hospital_user_hospital ON "hospital_user"("hospital_id");

-- Tenant-scoped key-value settings (superset of legacy hospital_settings)
CREATE TABLE IF NOT EXISTS "tenant_setting" (
    "id"                     SERIAL PRIMARY KEY,
    "hospital_id"            INTEGER NOT NULL REFERENCES "hospital"("hospital_id") ON DELETE CASCADE,
    "key"                    VARCHAR(100) NOT NULL,
    "value"                  TEXT,
    "updated_at"             TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE ("hospital_id", "key")
);
CREATE INDEX IF NOT EXISTS idx_tenant_setting_hospital ON "tenant_setting"("hospital_id");

COMMIT;