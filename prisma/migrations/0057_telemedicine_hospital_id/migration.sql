-- Home hospital on the shared telemedicine roster. NULL (the default for all
-- existing rows) means the doctor is bookable from every hospital; a set value
-- restricts the listing to that hospital. Same NULL-shared convention as the
-- other catalogue tables.
ALTER TABLE "telemedicine_doctors" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;

CREATE INDEX IF NOT EXISTS "idx_telemedicine_doctors_hospital_id" ON "telemedicine_doctors"("hospital_id");
