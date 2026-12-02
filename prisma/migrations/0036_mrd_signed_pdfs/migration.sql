-- MRD Phase 6: signed PDF output and per-signer placement.
ALTER TABLE mrd_signing_request
  ADD COLUMN IF NOT EXISTS signed_storage_key varchar(500),
  ADD COLUMN IF NOT EXISTS signed_sha256 varchar(64),
  ADD COLUMN IF NOT EXISTS signed_size integer,
  ADD COLUMN IF NOT EXISTS signed_generated_at timestamp(6);

ALTER TABLE mrd_signing_signer
  ADD COLUMN IF NOT EXISTS page_no integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS position_x double precision NOT NULL DEFAULT 0.66,
  ADD COLUMN IF NOT EXISTS position_y double precision NOT NULL DEFAULT 0.08,
  ADD COLUMN IF NOT EXISTS width_pct double precision NOT NULL DEFAULT 0.24;
