-- API error log for the monitoring system (0016).
--
-- One row per failed API response (status >= 400) captured by the global
-- instrumentation hook (all routes, 500s) and the shared api-log helper
-- (opt-in 4xx/route-level context). Error-only logging keeps the volume
-- negligible; reads group by fingerprint (method + path shape + status).
--
-- Privacy: paths are stored SHAPED, never raw — query strings are dropped and
-- id-like segments (numbers, CaseId NNNNNN/YY-YY, phone-like runs) become
-- :param. Messages are truncated to 500 chars with literals redacted.

CREATE TABLE IF NOT EXISTS monitoring_api_log (
  id            SERIAL PRIMARY KEY,
  occurred_at   TIMESTAMP(0)  NOT NULL DEFAULT now(),
  method        VARCHAR(10)   NOT NULL,
  path          VARCHAR(300)  NOT NULL,
  status        INTEGER       NOT NULL,
  kind          VARCHAR(20)   NOT NULL DEFAULT 'server-error',
  message       VARCHAR(500)  NOT NULL DEFAULT '',
  fingerprint   VARCHAR(160)  NOT NULL,
  hospital_id   INTEGER,
  CONSTRAINT monitoring_api_log_hospital_fk
    FOREIGN KEY (hospital_id) REFERENCES hospital (hospital_id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS monitoring_api_log_occurred_idx
  ON monitoring_api_log (occurred_at DESC);
CREATE INDEX IF NOT EXISTS monitoring_api_log_fingerprint_idx
  ON monitoring_api_log (fingerprint, occurred_at DESC);
CREATE INDEX IF NOT EXISTS monitoring_api_log_status_idx
  ON monitoring_api_log (status, occurred_at DESC);
