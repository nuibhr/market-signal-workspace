CREATE TABLE IF NOT EXISTS quay_rise_businesses (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  business_id TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1 CHECK(level >= 1 AND level <= 25),
  has_manager INTEGER NOT NULL DEFAULT 0 CHECK(has_manager IN (0, 1)),
  collected_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (profile, business_id)
);

CREATE TABLE IF NOT EXISTS quay_rise_quests (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 3),
  quest_id TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  target INTEGER NOT NULL DEFAULT 1,
  claimed_at INTEGER,
  rerolled INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (profile, day, slot)
);

CREATE TABLE IF NOT EXISTS quay_rise_combos (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  tier INTEGER NOT NULL CHECK(tier IN (2, 4)),
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (profile, day, tier)
);

CREATE TABLE IF NOT EXISTS quay_rise_flash_events (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  reward_coins INTEGER NOT NULL DEFAULT 25,
  symbol TEXT,
  explain TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS quay_rise_flash_answers (
  event_id TEXT NOT NULL,
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  choice INTEGER NOT NULL,
  correct INTEGER NOT NULL DEFAULT 0,
  answered_at INTEGER NOT NULL,
  PRIMARY KEY (event_id, profile)
);

CREATE TABLE IF NOT EXISTS quay_rise_member_claims (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  plan_tier TEXT NOT NULL,
  coins_granted INTEGER NOT NULL DEFAULT 0,
  scrolls_granted INTEGER NOT NULL DEFAULT 0,
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (member_id, month_key)
);

CREATE TABLE IF NOT EXISTS quay_rise_portfolio (
  id TEXT PRIMARY KEY,
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  market TEXT NOT NULL DEFAULT 'thai' CHECK(market IN ('thai', 'dr', 'us', 'tfex')),
  avg_cost REAL NOT NULL CHECK(avg_cost > 0),
  shares REAL NOT NULL DEFAULT 100 CHECK(shares > 0),
  stop_loss REAL,
  take_profit REAL,
  plan_source TEXT NOT NULL DEFAULT 'manual',
  notes TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quay_rise_portfolio_profile ON quay_rise_portfolio(profile, updated_at DESC);

CREATE TABLE IF NOT EXISTS quay_rise_pet_state (
  profile TEXT PRIMARY KEY REFERENCES quay_profiles(id) ON DELETE CASCADE,
  level INTEGER NOT NULL DEFAULT 1 CHECK(level >= 1 AND level <= 30),
  exp INTEGER NOT NULL DEFAULT 0 CHECK(exp >= 0),
  mount_unlocked INTEGER NOT NULL DEFAULT 0 CHECK(mount_unlocked IN (0, 1)),
  mount_active INTEGER NOT NULL DEFAULT 0 CHECK(mount_active IN (0, 1)),
  mood_tip_index INTEGER NOT NULL DEFAULT 0,
  last_talk_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
