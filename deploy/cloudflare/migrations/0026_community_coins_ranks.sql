CREATE TABLE IF NOT EXISTS community_coin_wallets (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
  lifetime_earned INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS community_coin_ledger (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS community_coin_ledger_member ON community_coin_ledger(member_id, created_at DESC);
CREATE TABLE IF NOT EXISTS community_owned_items (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK(item_type IN ('costume','pet','title','badge')),
  item_id TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'unlock',
  acquired_at TEXT NOT NULL,
  PRIMARY KEY(member_id, item_type, item_id)
);
CREATE TABLE IF NOT EXISTS community_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'event',
  starts_at TEXT,
  ends_at TEXT,
  badge_reward TEXT,
  coin_reward INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
