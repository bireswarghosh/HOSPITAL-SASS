-- Registration Type (New Registration / Existing Patient) on OPD visits.
-- The visit_entry form has always carried this field, but it was never
-- persisted, so edit mode could not show the saved value.
ALTER TABLE "patientvisit" ADD COLUMN "OPD" VARCHAR(1);
