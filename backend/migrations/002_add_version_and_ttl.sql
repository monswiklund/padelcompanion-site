ALTER TABLE tournament_sessions
  ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE tournament_sessions
SET expires_at = updated_at + INTERVAL '90 days'
WHERE expires_at IS NULL;

CREATE INDEX IF NOT EXISTS tournament_sessions_expires_at_idx
ON tournament_sessions (expires_at)
WHERE expires_at IS NOT NULL;
