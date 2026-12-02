-- AI Technical Monitoring & Diagnosis System data model.
--
-- Read-only platform for the Super Admin (see docs/monitoring/). These tables
-- are owned by the monitoring system itself; the collector writes ONLY here and
-- never touches hospital/tenant tables.
--
-- Column names are lower snake_case throughout, so no mixed-case identifiers
-- are quoted. Tenant-scoped rows carry hospital_id; database-wide metrics use
-- scope='database' with a NULL hospital_id and are never attributed to a
-- tenant.

-- ---------------------------------------------------------------- settings
DROP TABLE IF EXISTS monitoring_settings;
CREATE TABLE IF NOT EXISTS monitoring_settings (
  id                          SERIAL PRIMARY KEY,
  enabled                     BOOLEAN        NOT NULL DEFAULT TRUE,
  basic_check_interval_sec    INTEGER        NOT NULL DEFAULT 300,
  detailed_check_interval_sec INTEGER        NOT NULL DEFAULT 900,
  slow_query_threshold_ms     INTEGER        NOT NULL DEFAULT 500,
  error_rate_threshold_pct    DOUBLE PRECISION NOT NULL DEFAULT 5,
  db_activity_spike_pct       DOUBLE PRECISION NOT NULL DEFAULT 150,
  connection_threshold        INTEGER        NOT NULL DEFAULT 50,
  api_latency_threshold_ms    INTEGER        NOT NULL DEFAULT 800,
  incident_cooldown_min       INTEGER        NOT NULL DEFAULT 20,
  ai_analysis_enabled         BOOLEAN        NOT NULL DEFAULT TRUE,
  ai_cooldown_min             INTEGER        NOT NULL DEFAULT 30,
  retention_days              INTEGER        NOT NULL DEFAULT 90,
  updated_by                  INTEGER,
  updated_at                  TIMESTAMP(0)   NOT NULL DEFAULT now(),
  CHECK (id = 1)
);
INSERT INTO monitoring_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------- health snapshots / cycle
DROP TABLE IF EXISTS monitoring_health_snapshot;
CREATE TABLE IF NOT EXISTS monitoring_health_snapshot (
  id               SERIAL PRIMARY KEY,
  cycle_id         VARCHAR(32)   NOT NULL,
  hospital_id      INTEGER,                      -- NULL for scope='database'
  scope            VARCHAR(20)   NOT NULL DEFAULT 'tenant', -- tenant | database
  db_status        VARCHAR(20)   NOT NULL DEFAULT 'unknown',  -- healthy|warning|critical|unknown
  app_status       VARCHAR(20)   NOT NULL DEFAULT 'unknown',
  api_status       VARCHAR(20)   NOT NULL DEFAULT 'unknown',
  activity_level   VARCHAR(20)   NOT NULL DEFAULT 'unknown',  -- low|normal|elevated|high
  activity_count   INTEGER       NOT NULL DEFAULT 0,
  error_count      INTEGER       NOT NULL DEFAULT 0,
  error_rate       DOUBLE PRECISION NOT NULL DEFAULT 0,
  connection_count INTEGER       NOT NULL DEFAULT 0,
  response_time_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
  activity_pct     DOUBLE PRECISION NOT NULL DEFAULT 0,   -- % vs baseline
  collected_at     TIMESTAMP(0)  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS monitoring_snapshot_cycle_idx
  ON monitoring_health_snapshot (cycle_id);
CREATE INDEX IF NOT EXISTS monitoring_snapshot_hospital_idx
  ON monitoring_health_snapshot (hospital_id, collected_at DESC);
CREATE INDEX IF NOT EXISTS monitoring_snapshot_collected_idx
  ON monitoring_health_snapshot (collected_at DESC);

-- ----------------------------------------------------------- metric series
DROP TABLE IF EXISTS monitoring_metric;
CREATE TABLE IF NOT EXISTS monitoring_metric (
  id            SERIAL PRIMARY KEY,
  hospital_id   INTEGER,                          -- NULL = db/app-wide metric
  scope         VARCHAR(20)  NOT NULL DEFAULT 'tenant', -- tenant|database|application|monitoring
  metric_name   VARCHAR(80)  NOT NULL,
  metric_value  DOUBLE PRECISION NOT NULL DEFAULT 0,
  baseline      DOUBLE PRECISION NOT NULL DEFAULT 0,
  threshold     DOUBLE PRECISION NOT NULL DEFAULT 0,
  unit          VARCHAR(20)  NOT NULL DEFAULT '',
  recorded_at   TIMESTAMP(0) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS monitoring_metric_hospital_name_idx
  ON monitoring_metric (hospital_id, metric_name, recorded_at DESC);
CREATE INDEX IF NOT EXISTS monitoring_metric_recorded_idx
  ON monitoring_metric (recorded_at DESC);

-- -------------------------------------------------------------- incidents
DROP TABLE IF EXISTS monitoring_incident;
CREATE TABLE IF NOT EXISTS monitoring_incident (
  id               SERIAL PRIMARY KEY,
  hospital_id      INTEGER,
  fingerprint      VARCHAR(160) NOT NULL,
  severity         VARCHAR(12)  NOT NULL DEFAULT 'low', -- info|low|medium|high|critical
  category         VARCHAR(30)  NOT NULL DEFAULT 'database',
  title            VARCHAR(255) NOT NULL,
  description      TEXT         NOT NULL DEFAULT '',
  status           VARCHAR(20)  NOT NULL DEFAULT 'new', -- new|investigating|acknowledged|resolved|ignored
  ai_summary       TEXT,
  ai_confidence    VARCHAR(12),
  ai_payload       JSONB,
  first_seen       TIMESTAMP(0) NOT NULL DEFAULT now(),
  last_seen        TIMESTAMP(0) NOT NULL DEFAULT now(),
  occurrence_count INTEGER      NOT NULL DEFAULT 1,
  resolved_at      TIMESTAMP(0),
  resolved_by      VARCHAR(100),
  resolution_notes TEXT
);
CREATE INDEX IF NOT EXISTS monitoring_incident_status_idx
  ON monitoring_incident (status, last_seen DESC);
CREATE INDEX IF NOT EXISTS monitoring_incident_hospital_idx
  ON monitoring_incident (hospital_id, last_seen DESC);
-- Deduplication: one open incident per fingerprint. Resolved/ignored rows are
-- free to repeat if the same condition returns.
CREATE UNIQUE INDEX IF NOT EXISTS monitoring_incident_open_fingerprint_idx
  ON monitoring_incident (fingerprint) WHERE status NOT IN ('resolved', 'ignored');

-- -------------------------------------------------- query observations
DROP TABLE IF EXISTS monitoring_query_observation;
CREATE TABLE IF NOT EXISTS monitoring_query_observation (
  id           SERIAL PRIMARY KEY,
  cycle_id     VARCHAR(32)  NOT NULL,
  hospital_id  INTEGER,                          -- NULL: shared-db query
  query_hash   VARCHAR(64)  NOT NULL,
  query_summary VARCHAR(500) NOT NULL DEFAULT '',
  calls        INTEGER      NOT NULL DEFAULT 0,
  avg_ms       DOUBLE PRECISION NOT NULL DEFAULT 0,
  max_ms       DOUBLE PRECISION NOT NULL DEFAULT 0,
  p95_ms       DOUBLE PRECISION NOT NULL DEFAULT 0,
  observed_at  TIMESTAMP(0) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS monitoring_query_observed_idx
  ON monitoring_query_observation (observed_at DESC);
CREATE INDEX IF NOT EXISTS monitoring_query_hash_idx
  ON monitoring_query_observation (query_hash, observed_at DESC);

-- ---------------------------------------------------------- execution log
DROP TABLE IF EXISTS monitoring_execution_log;
CREATE TABLE IF NOT EXISTS monitoring_execution_log (
  id               SERIAL PRIMARY KEY,
  cycle_id         VARCHAR(32)  NOT NULL,
  started_at       TIMESTAMP(0) NOT NULL DEFAULT now(),
  finished_at      TIMESTAMP(0),
  trigger          VARCHAR(20)  NOT NULL DEFAULT 'cron', -- cron|manual|api
  result           VARCHAR(20)  NOT NULL DEFAULT 'running', -- running|success|partial|failed
  hospital_count   INTEGER      NOT NULL DEFAULT 0,
  snapshot_count   INTEGER      NOT NULL DEFAULT 0,
  incident_created INTEGER      NOT NULL DEFAULT 0,
  incident_updated INTEGER      NOT NULL DEFAULT 0,
  duration_ms      INTEGER      NOT NULL DEFAULT 0,
  details          TEXT
);
CREATE INDEX IF NOT EXISTS monitoring_execution_started_idx
  ON monitoring_execution_log (started_at DESC);