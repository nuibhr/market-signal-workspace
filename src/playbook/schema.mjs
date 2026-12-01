export const MARKET_PLAYBOOK_SCHEMA = `
CREATE TABLE IF NOT EXISTS telegram_delivery_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL,
  message_id TEXT
);
CREATE TABLE market_playbook_posts (
  id TEXT PRIMARY KEY REFERENCES telegram_delivery_log(id),
  market TEXT NOT NULL,
  round TEXT NOT NULL,
  reserved_ms INTEGER NOT NULL,
  published_ms INTEGER,
  picks_json TEXT NOT NULL
);
CREATE INDEX market_playbook_posts_market ON market_playbook_posts(market,published_ms DESC,reserved_ms);
CREATE TABLE market_playbook_plans (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES market_playbook_posts(id),
  market TEXT NOT NULL,
  symbol TEXT NOT NULL,
  instrument_id TEXT,
  entry REAL NOT NULL,
  tp1 REAL NOT NULL,
  sl REAL NOT NULL,
  expires_ms INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'WAITING',
  tracking_json TEXT NOT NULL DEFAULT '{}',
  checked_ms INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX market_playbook_plan_match ON market_playbook_plans(market,symbol,entry,tp1,sl,expires_ms);
CREATE INDEX market_playbook_plan_due ON market_playbook_plans(status,checked_ms,expires_ms);
`;
