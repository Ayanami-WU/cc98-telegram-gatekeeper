ALTER TABLE pending_verifications ADD COLUMN group_key TEXT;

CREATE INDEX IF NOT EXISTS idx_pending_group_key_status_expires
    ON pending_verifications (group_key, status, expires_at);
