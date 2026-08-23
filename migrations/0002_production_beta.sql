CREATE TABLE IF NOT EXISTS players (
  player_id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '🦊',
  rating INTEGER NOT NULL DEFAULT 1000,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_players_rating ON players(rating DESC, wins DESC);

CREATE TABLE IF NOT EXISTS matches (
  match_id TEXT PRIMARY KEY,
  player_a TEXT NOT NULL,
  player_b TEXT NOT NULL,
  winner_id TEXT,
  status TEXT NOT NULL,
  finish_reason TEXT,
  rounds INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  finished_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_matches_player_a ON matches(player_a, finished_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_player_b ON matches(player_b, finished_at DESC);

CREATE TABLE IF NOT EXISTS question_bank_versions (
  version_id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL,
  question_count INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  note TEXT
);

CREATE INDEX IF NOT EXISTS idx_question_bank_active ON question_bank_versions(active, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  audit_id TEXT PRIMARY KEY,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT,
  detail_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log(created_at DESC);
