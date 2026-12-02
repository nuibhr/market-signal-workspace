export const QUAY_SCHEMA = `CREATE TABLE IF NOT EXISTS quay_profiles (
  id TEXT PRIMARY KEY, member_id TEXT UNIQUE REFERENCES members(id) ON DELETE CASCADE,
  guest_look TEXT, x REAL NOT NULL, y REAL NOT NULL, last_visit INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quay_guest_expiry ON quay_profiles(member_id,last_visit);
CREATE TABLE IF NOT EXISTS quay_contracts (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  mission TEXT NOT NULL, accepted INTEGER NOT NULL, completed INTEGER, receipt TEXT,
  PRIMARY KEY(profile,mission)
);
CREATE TABLE IF NOT EXISTS quay_items (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, room TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL,
  owner TEXT REFERENCES quay_profiles(id) ON DELETE CASCADE,
  reserved TEXT REFERENCES quay_profiles(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 0, expires INTEGER
);
CREATE INDEX IF NOT EXISTS quay_ground ON quay_items(room,owner,expires);
CREATE INDEX IF NOT EXISTS quay_bag ON quay_items(owner,kind);
`;

export const FIELD_REWARDS_SCHEMA = `ALTER TABLE quay_profiles ADD COLUMN equipped TEXT;
ALTER TABLE quay_items ADD COLUMN item_level INTEGER NOT NULL DEFAULT 0 CHECK(item_level BETWEEN 0 AND 2);
ALTER TABLE quay_items ADD COLUMN upgrade_receipt TEXT;

CREATE TABLE IF NOT EXISTS quay_boxes (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  mission TEXT NOT NULL,
  kind TEXT NOT NULL,
  opened INTEGER NOT NULL,
  receipt TEXT NOT NULL UNIQUE,
  PRIMARY KEY(profile,mission)
);
CREATE TABLE IF NOT EXISTS quay_guesses (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  round TEXT NOT NULL,
  digit INTEGER NOT NULL CHECK(digit BETWEEN 0 AND 9),
  closing_cents INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(profile,day,round)
);
`;

export const MARKET_QUEST_SCHEMA = `ALTER TABLE quay_profiles ADD COLUMN district TEXT NOT NULL DEFAULT 'quay' CHECK(district IN ('quay','market'));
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
`;

export const CITY_CAREER_SCHEMA = `CREATE TABLE IF NOT EXISTS quay_careers (
  profile TEXT PRIMARY KEY REFERENCES quay_profiles(id) ON DELETE CASCADE,
  state_json TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, last_operation TEXT
);
CREATE TABLE IF NOT EXISTS quay_career_operations (
  profile TEXT NOT NULL REFERENCES quay_careers(profile) ON DELETE CASCADE,
  operation TEXT NOT NULL, fingerprint TEXT NOT NULL, message TEXT NOT NULL,
  created INTEGER NOT NULL, PRIMARY KEY(profile,operation)
);
CREATE INDEX IF NOT EXISTS quay_career_operation_expiry ON quay_career_operations(created);
CREATE TABLE IF NOT EXISTS quay_funds (
  id TEXT PRIMARY KEY, invite TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  founder TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS quay_fund_members (
  profile TEXT PRIMARY KEY REFERENCES quay_profiles(id) ON DELETE CASCADE,
  fund TEXT NOT NULL REFERENCES quay_funds(id) ON DELETE CASCADE,
  joined INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quay_fund_roster ON quay_fund_members(fund);
CREATE TABLE IF NOT EXISTS quay_fund_votes (
  fund TEXT NOT NULL REFERENCES quay_funds(id) ON DELETE CASCADE, day TEXT NOT NULL,
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  deal TEXT NOT NULL, stake INTEGER NOT NULL CHECK(stake=1000), operation TEXT NOT NULL, write_id TEXT NOT NULL,
  PRIMARY KEY(fund,day,profile)
);
CREATE TABLE IF NOT EXISTS quay_fund_deals (
  fund TEXT NOT NULL REFERENCES quay_funds(id) ON DELETE CASCADE,
  day TEXT NOT NULL, deal TEXT NOT NULL, pledged INTEGER NOT NULL, settled INTEGER NOT NULL,
  PRIMARY KEY(fund,day)
);
`;
