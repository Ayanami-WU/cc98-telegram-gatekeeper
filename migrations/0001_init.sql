CREATE TABLE IF NOT EXISTS pending_verifications (
    state TEXT PRIMARY KEY,
    chat_id INTEGER NOT NULL,
    telegram_user_id INTEGER NOT NULL,
    user_chat_id INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    requested_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    telegram_confirmed_at TEXT,
    cc98_user_id TEXT,
    cc98_user_name TEXT,
    approved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_pending_telegram_user_id
    ON pending_verifications (telegram_user_id);

CREATE INDEX IF NOT EXISTS idx_pending_chat_id_status
    ON pending_verifications (chat_id, status);

CREATE TABLE IF NOT EXISTS bindings (
    telegram_user_id INTEGER PRIMARY KEY,
    cc98_user_id TEXT NOT NULL,
    cc98_user_name TEXT NOT NULL,
    verified_at TEXT NOT NULL,
    last_state TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    state TEXT,
    payload TEXT NOT NULL,
    created_at TEXT NOT NULL
);
