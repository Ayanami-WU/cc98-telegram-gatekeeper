ALTER TABLE bindings RENAME COLUMN last_state TO last_claim_id;

ALTER TABLE audit_logs RENAME COLUMN state TO claim_id;

CREATE TABLE IF NOT EXISTS cc98_claims (
    id TEXT PRIMARY KEY,
    group_key TEXT NOT NULL,
    telegram_username_hint TEXT,
    telegram_user_id INTEGER,
    nmbot_reference TEXT,
    cc98_user_id TEXT,
    cc98_user_name TEXT,
    status TEXT NOT NULL,
    enforcement_status TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    verified_at TEXT,
    matched_at TEXT,
    closed_at TEXT,
    expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cc98_claims_group_status
    ON cc98_claims (group_key, status, enforcement_status);

CREATE INDEX IF NOT EXISTS idx_cc98_claims_cc98_user_id
    ON cc98_claims (cc98_user_id);

CREATE INDEX IF NOT EXISTS idx_cc98_claims_telegram_user_id
    ON cc98_claims (telegram_user_id);

CREATE INDEX IF NOT EXISTS idx_cc98_claims_submitted_at
    ON cc98_claims (submitted_at);
