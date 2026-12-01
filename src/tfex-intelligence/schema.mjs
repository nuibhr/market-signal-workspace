export const TFEX_INTELLIGENCE_SCHEMA = `
CREATE TABLE IF NOT EXISTS tfex_intel_candles (
  symbol TEXT NOT NULL, frame TEXT NOT NULL, opened_at INTEGER NOT NULL, closed_at INTEGER NOT NULL,
  open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL, volume REAL,
  PRIMARY KEY(symbol,frame,opened_at)
);
CREATE TABLE IF NOT EXISTS tfex_intel_snapshots (
  root TEXT PRIMARY KEY, scanned_at INTEGER NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tfex_intel_leases (
  name TEXT PRIMARY KEY, owner TEXT NOT NULL, until_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tfex_intel_signals (
  id TEXT PRIMARY KEY, root TEXT NOT NULL, symbol TEXT NOT NULL, created_at INTEGER NOT NULL,
  snapshot TEXT NOT NULL, status TEXT NOT NULL, progress TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS tfex_intel_signal_lookup ON tfex_intel_signals(root,symbol,status,created_at);
CREATE TABLE IF NOT EXISTS tfex_intel_events (
  id TEXT PRIMARY KEY, signal_id TEXT NOT NULL REFERENCES tfex_intel_signals(id),
  ordinal INTEGER NOT NULL, status TEXT NOT NULL, occurred_at INTEGER NOT NULL, evidence TEXT NOT NULL,
  UNIQUE(signal_id,ordinal)
);
CREATE INDEX IF NOT EXISTS tfex_intel_event_time ON tfex_intel_events(occurred_at DESC,ordinal DESC);
CREATE TABLE IF NOT EXISTS tfex_intel_preferences (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  payload TEXT NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tfex_intel_alerts (
  event_id TEXT NOT NULL REFERENCES tfex_intel_events(id),
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  root TEXT NOT NULL, kind TEXT NOT NULL, retry_key TEXT NOT NULL,
  status TEXT NOT NULL, claimed_at INTEGER NOT NULL,
  PRIMARY KEY(event_id,member_id)
);
CREATE INDEX IF NOT EXISTS tfex_intel_alert_cooldown ON tfex_intel_alerts(member_id,root,kind,claimed_at DESC);
`;
