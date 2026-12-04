export const RISE_SCHEMA = `CREATE TABLE IF NOT EXISTS quay_rise_businesses (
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
);`;

export const RISE_PHASE2_SCHEMA = `CREATE TABLE IF NOT EXISTS quay_rise_quiz_rounds (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  round_slot INTEGER NOT NULL CHECK(round_slot BETWEEN 0 AND 9),
  question_id TEXT NOT NULL,
  choice INTEGER NOT NULL,
  correct INTEGER NOT NULL DEFAULT 0,
  coins_earned INTEGER NOT NULL DEFAULT 0,
  streak_after INTEGER NOT NULL DEFAULT 0,
  answered_at INTEGER NOT NULL,
  PRIMARY KEY (profile, day, round_slot)
);

CREATE TABLE IF NOT EXISTS quay_rise_quiz_streaks (
  profile TEXT PRIMARY KEY REFERENCES quay_profiles(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  total_correct INTEGER NOT NULL DEFAULT 0,
  last_day TEXT,
  last_round INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS quay_rise_gacha_inventory (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK(rarity IN ('S', 'SR', 'SSR', 'NM', 'GOLD')),
  count INTEGER NOT NULL DEFAULT 1,
  equipped INTEGER NOT NULL DEFAULT 0 CHECK(equipped IN (0, 1)),
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (profile, item_id)
);

CREATE TABLE IF NOT EXISTS quay_rise_gacha_state (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  season_id TEXT NOT NULL,
  total_pulls INTEGER NOT NULL DEFAULT 0,
  pity_ssr INTEGER NOT NULL DEFAULT 0,
  star_dust INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (profile, season_id)
);

CREATE TABLE IF NOT EXISTS quay_rise_business_prestige (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  business_id TEXT NOT NULL,
  prestige INTEGER NOT NULL DEFAULT 0 CHECK(prestige >= 0 AND prestige <= 20),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (profile, business_id)
);

CREATE TABLE IF NOT EXISTS quay_rise_titles (
  profile TEXT PRIMARY KEY REFERENCES quay_profiles(id) ON DELETE CASCADE,
  active_title TEXT NOT NULL DEFAULT 'นักเดินทางมือใหม่',
  updated_at INTEGER NOT NULL
);`;

export const RISE_GACHA_RANKS_SCHEMA = `CREATE TABLE IF NOT EXISTS quay_rise_gacha_inventory_v2 (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK(rarity IN ('C', 'R', 'SR', 'SSR', 'NM', 'GOLD')),
  count INTEGER NOT NULL DEFAULT 1,
  equipped INTEGER NOT NULL DEFAULT 0 CHECK(equipped IN (0, 1)),
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (profile, item_id)
);
INSERT OR IGNORE INTO quay_rise_gacha_inventory_v2(profile,item_id,rarity,count,equipped,acquired_at)
SELECT profile,item_id,CASE WHEN rarity='S' THEN 'C' ELSE rarity END,count,equipped,acquired_at
FROM quay_rise_gacha_inventory;
DROP TABLE IF EXISTS quay_rise_gacha_inventory;
ALTER TABLE quay_rise_gacha_inventory_v2 RENAME TO quay_rise_gacha_inventory;`;

export const RISE_GACHA_LADDER_SCHEMA = `CREATE TABLE IF NOT EXISTS quay_rise_gacha_inventory_v3 (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK(rarity IN ('E', 'C', 'B', 'R', 'SR', 'SSR')),
  count INTEGER NOT NULL DEFAULT 1,
  equipped INTEGER NOT NULL DEFAULT 0 CHECK(equipped IN (0, 1)),
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (profile, item_id)
);
INSERT OR IGNORE INTO quay_rise_gacha_inventory_v3(profile,item_id,rarity,count,equipped,acquired_at)
SELECT profile,item_id,
  CASE rarity
    WHEN 'GOLD' THEN 'SSR'
    WHEN 'NM' THEN 'SR'
    WHEN 'SSR' THEN 'R'
    WHEN 'SR' THEN 'B'
    WHEN 'R' THEN 'C'
    ELSE 'E'
  END,
  count,equipped,acquired_at
FROM quay_rise_gacha_inventory;
DROP TABLE IF EXISTS quay_rise_gacha_inventory;
ALTER TABLE quay_rise_gacha_inventory_v3 RENAME TO quay_rise_gacha_inventory;`;

export const RISE_GAME_CORE_SCHEMA = `ALTER TABLE quay_rise_gacha_inventory ADD COLUMN stars INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS quay_rise_broadcasts (
  id TEXT PRIMARY KEY,
  channel INTEGER NOT NULL DEFAULT 1,
  kind TEXT NOT NULL CHECK(kind IN ('gacha_ssr','gacha_sr','refine_high','fusion_high','limit_break_5')),
  actor_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rise_broadcasts_time ON quay_rise_broadcasts(created_at DESC);

CREATE TABLE IF NOT EXISTS quay_rise_cheers (
  from_profile TEXT NOT NULL,
  to_profile TEXT NOT NULL,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (from_profile, to_profile, day)
);
CREATE INDEX IF NOT EXISTS idx_rise_cheers_target ON quay_rise_cheers(to_profile);

CREATE TABLE IF NOT EXISTS quay_rise_season_pass (
  profile TEXT NOT NULL,
  season_month TEXT NOT NULL,
  pass_exp INTEGER NOT NULL DEFAULT 0,
  claimed_free TEXT NOT NULL DEFAULT '[]',
  claimed_vip TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (profile, season_month)
);`;
