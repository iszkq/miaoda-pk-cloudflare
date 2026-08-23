ALTER TABLE players ADD COLUMN username TEXT;
ALTER TABLE players ADD COLUMN password_hash TEXT;
ALTER TABLE players ADD COLUMN password_salt TEXT;
ALTER TABLE players ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN last_login_at INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS idx_players_username ON players(username) WHERE username IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_players_session_hash ON players(session_hash);
CREATE INDEX IF NOT EXISTS idx_players_last_login ON players(last_login_at DESC);
