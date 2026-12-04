CREATE TABLE IF NOT EXISTS quay_profiles (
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
