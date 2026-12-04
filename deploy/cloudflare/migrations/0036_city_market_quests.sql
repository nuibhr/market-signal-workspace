ALTER TABLE quay_profiles ADD COLUMN district TEXT NOT NULL DEFAULT 'quay' CHECK(district IN ('quay','market'));
ALTER TABLE quay_items ADD COLUMN district TEXT NOT NULL DEFAULT 'quay' CHECK(district IN ('quay','market'));
CREATE INDEX IF NOT EXISTS quay_district_ground ON quay_items(room,district,owner,expires);
CREATE TABLE IF NOT EXISTS quay_market_boards (
  id TEXT PRIMARY KEY, day TEXT NOT NULL, tier TEXT NOT NULL, rows_json TEXT NOT NULL, created INTEGER NOT NULL, mode TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS quay_live_board_day ON quay_market_boards(day,tier,mode);
CREATE TABLE IF NOT EXISTS quay_market_journal (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  day TEXT NOT NULL, board_id TEXT NOT NULL REFERENCES quay_market_boards(id),
  plan_json TEXT NOT NULL, points INTEGER NOT NULL CHECK(points IN (0,100)), submitted INTEGER NOT NULL, source_at TEXT NOT NULL,
  PRIMARY KEY(profile,day)
);
CREATE UNIQUE INDEX IF NOT EXISTS quay_market_one_award ON quay_market_journal(profile,source_at) WHERE points>0;
