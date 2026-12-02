-- Leads live in their own table; submitting /hospital-registration must never
-- mint a tenant. Also flags the shared demo hospital used for trial logins.
ALTER TABLE "hospital" ADD COLUMN IF NOT EXISTS "is_demo" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "hospital_lead" (
    "id" SERIAL NOT NULL,
    "hospital_name" VARCHAR(255) NOT NULL,
    "business_type" VARCHAR(100),
    "speciality" VARCHAR(100),
    "hospital_email" VARCHAR(255),
    "phone" VARCHAR(20),
    "address" VARCHAR(500),
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "pin_code" VARCHAR(10),
    "no_of_beds" INTEGER,
    "contact_name" VARCHAR(255),
    "contact_email" VARCHAR(255),
    "contact_phone" VARCHAR(30),
    "notes" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'new',
    "demo_hospital_id" INTEGER,
    "demo_username" VARCHAR(20),
    "demo_issued_at" TIMESTAMP(6),
    "converted_hospital_id" INTEGER,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hospital_lead_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_hospital_lead_status" ON "hospital_lead"("status");
CREATE INDEX IF NOT EXISTS "idx_hospital_lead_created" ON "hospital_lead"("created_at");
