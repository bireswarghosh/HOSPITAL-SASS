-- ============================================================
-- Review-social analytics: visitor context columns
--
-- Stores what the request itself reveals (no cookies, no external
-- lookups): client IP, parsed device / browser / OS from the
-- User-Agent, referrer and language. Powers the device breakdown,
-- referrer list and approx-visitor (distinct IP) KPI on
-- /review-social/analytics.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'review_social_event' AND column_name = 'ip') THEN
    ALTER TABLE review_social_event ADD COLUMN ip VARCHAR(64);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'review_social_event' AND column_name = 'device') THEN
    ALTER TABLE review_social_event ADD COLUMN device VARCHAR(20);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'review_social_event' AND column_name = 'browser') THEN
    ALTER TABLE review_social_event ADD COLUMN browser VARCHAR(40);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'review_social_event' AND column_name = 'os') THEN
    ALTER TABLE review_social_event ADD COLUMN os VARCHAR(40);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'review_social_event' AND column_name = 'referrer') THEN
    ALTER TABLE review_social_event ADD COLUMN referrer VARCHAR(500);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'review_social_event' AND column_name = 'language') THEN
    ALTER TABLE review_social_event ADD COLUMN language VARCHAR(20);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_review_social_event_ip') THEN
    CREATE INDEX idx_review_social_event_ip ON review_social_event(hospital_id, ip);
  END IF;
END
$$;
