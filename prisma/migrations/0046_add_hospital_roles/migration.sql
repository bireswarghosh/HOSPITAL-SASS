-- Named per-hospital roles for /user-management (name-only - capabilities stay on the per-user Permissions JSON)
CREATE TABLE "hospital_role" (
    "id" SERIAL NOT NULL,
    "hospital_id" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hospital_role_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "hospital_role_hospital_id_name_key" ON "hospital_role"("hospital_id", "name");

CREATE INDEX "idx_hospital_role_hospital" ON "hospital_role"("hospital_id");

ALTER TABLE "hospital_role" ADD CONSTRAINT "hospital_role_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("hospital_id") ON DELETE CASCADE ON UPDATE NO ACTION;
