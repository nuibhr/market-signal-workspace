CREATE TABLE IF NOT EXISTS quay_rise_quiz_rounds (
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
);
