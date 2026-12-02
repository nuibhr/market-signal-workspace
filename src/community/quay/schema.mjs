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
