-- ============================================================
-- Review submissions from public profile cards (review_submission)
--
-- Visitors rate 1-5 on the /v/[slug] review popup. Ratings 1-3 stay
-- internal (thank-you only); 4-5 additionally open the real Google
-- review page. Listed in /review-social/analytics as Review Submissions.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'review_submission') THEN
    CREATE TABLE review_submission (
      id              BIGSERIAL PRIMARY KEY,
      hospital_id     INTEGER NOT NULL REFERENCES hospital(hospital_id) ON DELETE CASCADE,
      slug            VARCHAR(100) NOT NULL,
      rating          SMALLINT NOT NULL,
      name            VARCHAR(200) NOT NULL,
      email           VARCHAR(255),
      phone           VARCHAR(60),
      review          TEXT,
      created_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_review_submission_hospital_time') THEN
    CREATE INDEX idx_review_submission_hospital_time ON review_submission(hospital_id, created_at);
  END IF;
END
$$;
