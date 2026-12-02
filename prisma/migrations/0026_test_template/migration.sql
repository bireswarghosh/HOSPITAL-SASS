-- ============================================================
-- Default test catalogue template + per-tenant seeding marker
--
-- Adds a controlled template that is cloned into a hospital when it is
-- activated. The template lives in its own tables so a live tenant can
-- never accidentally become the template and template updates are an
-- explicit snapshot, not "whatever hospital N looks like today".
--
-- Also closes a tenancy gap: `test`, `testproperty`, `testgroup`,
-- `testgroupdtl`, `testparameter`, `profile`, `profiletest`,
-- `department`, `subdepartment` and `sampletype` got `hospital_id` in
-- migration 0002, which did not add the fail-closed CHECK that 0010 added
-- to the remaining tables. A buggy insert could therefore create an
-- unowned master row that no tenant ever sees. The checks below are
-- NOT VALID so existing rows are not scanned, but every new row is
-- enforced from now on.
--
-- Idempotent (every object checks existence first).
-- ============================================================

-- ------------------------------------------------------------------
-- 1) Per-tenant provisioning marker.
-- ------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'hospital' AND column_name = 'defaults_seeded_at'
  ) THEN
    ALTER TABLE hospital ADD COLUMN defaults_seeded_at TIMESTAMP(6);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'hospital' AND column_name = 'defaults_template_version'
  ) THEN
    ALTER TABLE hospital ADD COLUMN defaults_template_version INTEGER;
  END IF;
END
$$;

-- ------------------------------------------------------------------
-- 2) Template tables.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS test_template (
  template_test_id          SERIAL PRIMARY KEY,
  source_test_id            INTEGER UNIQUE,
  "Test"                    VARCHAR(50),
  "ReportingName"           VARCHAR(50),
  "SubDepartmentId"         INTEGER,
  "Method"                  VARCHAR(50),
  "Rate"                    DOUBLE PRECISION,
  "DescFormat"              SMALLINT,
  "DeliveryAfter"           SMALLINT,
  "Introduction"            TEXT,
  "Delivery"                VARCHAR(4),
  "Interpretation"          TEXT,
  "ARate"                   DOUBLE PRECISION,
  "BRate"                   DOUBLE PRECISION,
  "RSlNo"                   INTEGER,
  "TestCode"                VARCHAR(10),
  "NotReq"                  INTEGER,
  "RateEdit"                INTEGER,
  "FForm"                   INTEGER,
  "SMType"                  VARCHAR(20),
  "OutSource"               INTEGER,
  "IsFormulative"           INTEGER,
  "FormulaText"             VARCHAR(200),
  "FormulaValue"            VARCHAR(200),
  "NABLTag"                 INTEGER,
  "IsDisc"                  INTEGER,
  "NSBilling"               INTEGER,
  "ICURate"                 DOUBLE PRECISION,
  "CABRate"                 DOUBLE PRECISION,
  "SUITRate"                DOUBLE PRECISION,
  "SampleTypeId"            INTEGER,
  "ActualColName"           VARCHAR(100),
  "IsProfile"               INTEGER,
  agent                     INTEGER,
  "cNotReq"                 INTEGER,
  cost                      DOUBLE PRECISION,
  "Active"                  SMALLINT DEFAULT 1,
  file_name                 VARCHAR(100),
  html_content              TEXT,
  google_doc_id             VARCHAR(255),
  google_doc_version        VARCHAR(64),
  template_subdepartment_id INTEGER,
  template_sample_type_id   INTEGER,
  created_at                TIMESTAMP(6) NOT NULL DEFAULT now(),
  updated_at                TIMESTAMP(6) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS test_template_test_idx       ON test_template ("Test");
CREATE INDEX IF NOT EXISTS test_template_code_idx       ON test_template ("TestCode");
CREATE INDEX IF NOT EXISTS test_template_subdept_idx    ON test_template (template_subdepartment_id);
CREATE INDEX IF NOT EXISTS test_template_sampletype_idx ON test_template (template_sample_type_id);

CREATE TABLE IF NOT EXISTS testproperty_template (
  template_property_id SERIAL PRIMARY KEY,
  source_property_id   INTEGER,
  template_test_id     INTEGER NOT NULL,
  "TestProperty"       VARCHAR(200),
  "Uom"                VARCHAR(20),
  "PropertyType"       SMALLINT,
  "ComMin"             VARCHAR(40),
  "ComMax"             VARCHAR(50),
  "MaleMin"            VARCHAR(40),
  "MaleMax"            VARCHAR(50),
  "FemaleMin"          VARCHAR(40),
  "FemaleMax"          VARCHAR(50),
  "ChildMin"           VARCHAR(40),
  "ChildMax"           VARCHAR(50),
  "Others"             TEXT
);
CREATE INDEX IF NOT EXISTS testproperty_template_test_idx ON testproperty_template (template_test_id);

CREATE TABLE IF NOT EXISTS testgroup_template (
  template_group_id SERIAL PRIMARY KEY,
  source_group_id   INTEGER,
  "GroupName"       VARCHAR(50),
  template_test_id  INTEGER
);
CREATE INDEX IF NOT EXISTS testgroup_template_name_idx ON testgroup_template ("GroupName");
CREATE INDEX IF NOT EXISTS testgroup_template_test_idx ON testgroup_template (template_test_id);

-- Idempotent upgrade for an environment that ran an earlier draft of this file.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'testgroup_template' AND column_name = 'template_test_id'
  ) THEN
    ALTER TABLE testgroup_template ADD COLUMN template_test_id INTEGER;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'testgroup_template_test_idx') THEN
    CREATE INDEX testgroup_template_test_idx ON testgroup_template (template_test_id);
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS testgroupdtl_template (
  id                   SERIAL PRIMARY KEY,
  template_group_id    INTEGER NOT NULL,
  template_test_id     INTEGER,
  template_property_id INTEGER
);
CREATE INDEX IF NOT EXISTS testgroupdtl_template_group_idx ON testgroupdtl_template (template_group_id);
CREATE INDEX IF NOT EXISTS testgroupdtl_template_test_idx  ON testgroupdtl_template (template_test_id);

CREATE TABLE IF NOT EXISTS profile_template (
  template_profile_id       SERIAL PRIMARY KEY,
  source_profile_id         INTEGER UNIQUE,
  "Profile"                 VARCHAR(50),
  "Rate"                    DOUBLE PRECISION,
  "DeliveryAfter"           INTEGER,
  "NotReq"                  INTEGER,
  "Interpretation"          TEXT,
  cost                      DOUBLE PRECISION,
  template_subdepartment_id INTEGER
);
CREATE INDEX IF NOT EXISTS profile_template_profile_idx ON profile_template ("Profile");

CREATE TABLE IF NOT EXISTS profiletest_template (
  id                  SERIAL PRIMARY KEY,
  template_profile_id INTEGER NOT NULL,
  template_test_id    INTEGER,
  "SlNo"              INTEGER
);
CREATE INDEX IF NOT EXISTS profiletest_template_profile_idx ON profiletest_template (template_profile_id);
CREATE INDEX IF NOT EXISTS profiletest_template_test_idx    ON profiletest_template (template_test_id);

CREATE TABLE IF NOT EXISTS testparameter_template (
  template_parameter_id SERIAL PRIMARY KEY,
  source_parameter_id   INTEGER,
  template_test_id      INTEGER,
  "PARAMETER"           VARCHAR(50),
  "Rate"                DOUBLE PRECISION
);
CREATE INDEX IF NOT EXISTS testparameter_template_test_idx ON testparameter_template (template_test_id);

CREATE TABLE IF NOT EXISTS department_template (
  template_department_id SERIAL PRIMARY KEY,
  source_department_id   INTEGER,
  "Department"           VARCHAR(50),
  "DepShName"            VARCHAR(5),
  "BP"                   DOUBLE PRECISION
);
CREATE INDEX IF NOT EXISTS department_template_name_idx ON department_template ("Department");

CREATE TABLE IF NOT EXISTS subdepartment_template (
  template_subdepartment_id SERIAL PRIMARY KEY,
  source_subdepartment_id   INTEGER,
  "SubDepartment"           VARCHAR(50),
  "SpRemTag"                INTEGER,
  template_department_id    INTEGER
);
CREATE INDEX IF NOT EXISTS subdepartment_template_name_idx ON subdepartment_template ("SubDepartment");
CREATE INDEX IF NOT EXISTS subdepartment_template_dept_idx ON subdepartment_template (template_department_id);

CREATE TABLE IF NOT EXISTS sampletype_template (
  template_sample_type_id SERIAL PRIMARY KEY,
  source_sample_type_id   INTEGER,
  "SampleType"            VARCHAR(50),
  "Colour"                VARCHAR(20)
);
CREATE INDEX IF NOT EXISTS sampletype_template_name_idx ON sampletype_template ("SampleType");

CREATE TABLE IF NOT EXISTS test_template_meta (
  id                   INTEGER PRIMARY KEY DEFAULT 1,
  version              INTEGER NOT NULL DEFAULT 0,
  source_hospital_id   INTEGER,
  source_hospital_name VARCHAR(255),
  test_count           INTEGER NOT NULL DEFAULT 0,
  property_count       INTEGER NOT NULL DEFAULT 0,
  profile_count        INTEGER NOT NULL DEFAULT 0,
  group_count          INTEGER NOT NULL DEFAULT 0,
  snapshot_at          TIMESTAMP(6)
);

INSERT INTO test_template_meta (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------
-- 3) Hand the new objects to the application role.
--
-- On this database `hospital` is owned by postgres while `test` (the table the
-- app actually writes) is owned by the login role. A migration is applied as a
-- superuser, so without this the app role would get "permission denied" on the
-- template tables. Mirror the owner of `test` rather than hardcoding a role:
-- that is correct in every environment, and a serial sequence follows its
-- table's owner automatically.
-- ------------------------------------------------------------------
DO $$
DECLARE
  v_owner name;
  t       text;
BEGIN
  SELECT tableowner INTO v_owner
    FROM pg_tables
   WHERE schemaname = 'public' AND tablename = 'test';

  IF v_owner IS NOT NULL AND v_owner <> current_user THEN
    FOREACH t IN ARRAY ARRAY[
      'test_template', 'testproperty_template', 'testgroup_template',
      'testgroupdtl_template', 'profile_template', 'profiletest_template',
      'testparameter_template', 'department_template', 'subdepartment_template',
      'sampletype_template', 'test_template_meta'
    ] LOOP
      EXECUTE format('ALTER TABLE %I OWNER TO %I', t, v_owner);
    END LOOP;
  END IF;
END
$$;

-- ------------------------------------------------------------------
-- 4) Fail-closed tenant checks for the tables that 0002 created without
--    the 0010 CHECK. NOT VALID keeps this metadata-only.
-- ------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'test', 'testproperty', 'testgroup', 'testgroupdtl', 'testparameter',
    'profile', 'profiletest', 'department', 'subdepartment', 'sampletype'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = t AND column_name = 'hospital_id'
    ) AND NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = t || '_hospital_id_notnull'
    ) THEN
      EXECUTE format(
        'ALTER TABLE %I ADD CONSTRAINT %I CHECK (hospital_id IS NOT NULL) NOT VALID',
        t, t || '_hospital_id_notnull'
      );
    END IF;
  END LOOP;
END
$$;
