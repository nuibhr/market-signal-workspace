ALTER TABLE quay_profiles ADD COLUMN equipped TEXT;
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
