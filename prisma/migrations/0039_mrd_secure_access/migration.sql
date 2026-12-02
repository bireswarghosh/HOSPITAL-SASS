-- MRD secure preview/download: one-time codes and access tokens. Only hashes
-- are stored; a database leak cannot reproduce a working download link.
CREATE TABLE IF NOT EXISTS mrd_secure_access (
  id          SERIAL PRIMARY KEY,
  hospital_id integer NOT NULL,
  document_id integer NOT NULL,
  file_id     integer NOT NULL,
  user_id     integer NOT NULL,
  purpose     varchar(20) NOT NULL,
  code_hash   varchar(64),
  token_hash  varchar(64),
  attempts    integer NOT NULL DEFAULT 0,
  expires_at  timestamp(6) NOT NULL,
  used_at     timestamp(6),
  created_at  timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS mrd_secure_access_scope_idx
  ON mrd_secure_access (hospital_id, document_id, file_id, user_id);
CREATE INDEX IF NOT EXISTS mrd_secure_access_token_idx
  ON mrd_secure_access (token_hash);
CREATE INDEX IF NOT EXISTS mrd_secure_access_expiry_idx
  ON mrd_secure_access (expires_at);
