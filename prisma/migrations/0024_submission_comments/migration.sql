-- ============================================================
-- Admin comments on review submissions (review_submission_comment)
--
-- A running thread per visitor review: an admin can add as many
-- notes/replies as needed. Shown in /review-social/analytics under
-- Review submissions. Deleting a submission removes its comments.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'review_submission_comment') THEN
    CREATE TABLE review_submission_comment (
      id              BIGSERIAL PRIMARY KEY,
      submission_id   BIGINT NOT NULL REFERENCES review_submission(id) ON DELETE CASCADE,
      author          VARCHAR(200) NOT NULL,
      comment         TEXT NOT NULL,
      created_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_review_submission_comment_submission') THEN
    CREATE INDEX idx_review_submission_comment_submission ON review_submission_comment(submission_id);
  END IF;
END
$$;
