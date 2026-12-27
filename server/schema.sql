CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT UNIQUE COLLATE NOCASE,          -- NULL selama masih tamu
  password_hash TEXT,
  display_name  TEXT,
  daily_goal    INTEGER NOT NULL DEFAULT 4,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS preferences (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS todos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  done       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS focus_sessions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  minutes      INTEGER NOT NULL,
  completed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS scenes (
  id         TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL,
  data       TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tracks (
  id         INTEGER PRIMARY KEY,
  title      TEXT NOT NULL,
  subtitle   TEXT NOT NULL,
  duration   INTEGER NOT NULL,
  tempo      INTEGER NOT NULL,
  chords     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS assets (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  filename     TEXT UNIQUE NOT NULL,
  label        TEXT NOT NULL,
  kind         TEXT NOT NULL,
  codec        TEXT NOT NULL,
  bitrate_kbps INTEGER NOT NULL,
  sample_rate  INTEGER NOT NULL,
  size_bytes   INTEGER NOT NULL,
  sha256       TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS experiments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('benchmark','network','integrity')),
  result     TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
