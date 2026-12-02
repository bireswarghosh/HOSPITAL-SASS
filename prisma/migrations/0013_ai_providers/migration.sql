-- AI provider configuration for the LLM refinement hook.
--
-- One row per provider the operator configures in the Platform Settings >
-- AI providers screen. All bundled connectors are free-tier, OpenAI-compatible
-- (/v1 + GET /models for connection tests), so a saved provider is enough for
-- the monitoring collector to request a plain-text summary refinement.
--
-- Secrets: API keys are stored encrypted at rest (AES-256-GCM, key derived
-- from the app secret) and are never returned by any API -- the UI only ever
-- sees key_masked (last four characters + a saved flag).

DROP TABLE IF EXISTS ai_provider;

CREATE TABLE IF NOT EXISTS ai_provider (
  id                SERIAL PRIMARY KEY,
  provider_key      VARCHAR(40)   NOT NULL UNIQUE,   -- gemini | groq | mistral | openrouter | ollama | huggingface | cerebras | together
  label             VARCHAR(80)   NOT NULL,
  kind              VARCHAR(20)   NOT NULL DEFAULT 'openai', -- connector shape (openai-compatible)
  base_url          VARCHAR(255)  NOT NULL,
  model             VARCHAR(120)  NOT NULL DEFAULT '',
  api_key_encrypted TEXT,
  key_masked        VARCHAR(16)   NOT NULL DEFAULT '',
  requires_key      BOOLEAN       NOT NULL DEFAULT TRUE,
  enabled           BOOLEAN       NOT NULL DEFAULT FALSE,
  status            VARCHAR(20)   NOT NULL DEFAULT 'unconfigured', -- connected | error | unconfigured
  last_tested_at    TIMESTAMP(0),
  last_error        TEXT,
  updated_by        INTEGER,
  updated_at        TIMESTAMP(0) NOT NULL DEFAULT now()
);