CREATE TABLE IF NOT EXISTS quay_careers (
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
