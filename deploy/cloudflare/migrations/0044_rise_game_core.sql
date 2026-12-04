ALTER TABLE quay_rise_gacha_inventory ADD COLUMN stars INTEGER NOT NULL DEFAULT 0;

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
);