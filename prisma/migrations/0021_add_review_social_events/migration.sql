-- ============================================================
-- Review-social profile analytics (review_social_event)
--
-- One row per visitor action on a hospital's public profile card
-- (/v/[slug]): card views plus taps on review / social / call / share /
-- save-contact / install buttons. Read by /review-social/analytics.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'review_social_event') THEN
    CREATE TABLE review_social_event (
      id              BIGSERIAL PRIMARY KEY,
      hospital_id     INTEGER NOT NULL REFERENCES hospital(hospital_id) ON DELETE CASCADE,
      slug            VARCHAR(100) NOT NULL,
      event           VARCHAR(30) NOT NULL,
      platform        VARCHAR(60),
      created_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_review_social_event_hospital_time') THEN
    CREATE INDEX idx_review_social_event_hospital_time ON review_social_event(hospital_id, created_at);
  END IF;
END
$$;
