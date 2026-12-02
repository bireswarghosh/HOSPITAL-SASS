-- India generic medicine reference master imported from the supplied Excel
-- workbook. Platform-wide reference data (no hospital_id).
CREATE TABLE IF NOT EXISTS "Generic_Medicine_Master" (
  medicine_id           integer PRIMARY KEY,
  record_type           varchar(100),
  generic_name          varchar(255) NOT NULL,
  brand_name            varchar(255),
  composition           text,
  strength              varchar(100),
  form                  varchar(100),
  route                 varchar(100),
  category              varchar(150),
  subcategory           varchar(150),
  indication            text,
  how_to_use            text,
  adult_dose            text,
  frequency             text,
  duration              text,
  precautions           text,
  side_effects          text,
  prescription_required varchar(100),
  manufacturer          varchar(255),
  pack_size             varchar(150),
  market                varchar(100),
  reference_source      text,
  verification_status   varchar(150),
  last_verified_date    varchar(100),
  notes                 text,
  created_at            timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "Generic_Medicine_Master_generic_name_idx"
  ON "Generic_Medicine_Master" (generic_name);
CREATE INDEX IF NOT EXISTS "Generic_Medicine_Master_brand_name_idx"
  ON "Generic_Medicine_Master" (brand_name);
CREATE INDEX IF NOT EXISTS "Generic_Medicine_Master_form_idx"
  ON "Generic_Medicine_Master" (form);
CREATE INDEX IF NOT EXISTS "Generic_Medicine_Master_category_idx"
  ON "Generic_Medicine_Master" (category);
