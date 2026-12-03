CREATE TABLE IF NOT EXISTS quay_stalls (
  id TEXT PRIMARY KEY, item TEXT NOT NULL REFERENCES quay_items(id) ON DELETE CASCADE,
  seller TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  alias TEXT NOT NULL, price INTEGER NOT NULL CHECK(price BETWEEN 1 AND 9999),
  state TEXT NOT NULL CHECK(state IN ('open','sold','cancelled')), buyer TEXT, receipt TEXT,
  created INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS quay_stall_open_item ON quay_stalls(item) WHERE state='open';
CREATE INDEX IF NOT EXISTS quay_stall_directory ON quay_stalls(state,created DESC);
CREATE TABLE IF NOT EXISTS quay_research_notes (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  market TEXT NOT NULL, day TEXT NOT NULL, first_symbol TEXT NOT NULL, second_symbol TEXT NOT NULL,
  thesis TEXT NOT NULL, source_at TEXT NOT NULL, created INTEGER NOT NULL,
  PRIMARY KEY(profile,market,day)
);
ALTER TABLE plaza_broadcasts ADD COLUMN linked_room TEXT;
ALTER TABLE plaza_broadcasts ADD COLUMN owner_broadcast INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS quay_gm_audio (
  seq INTEGER PRIMARY KEY REFERENCES plaza_broadcasts(seq) ON DELETE CASCADE,
  mime TEXT NOT NULL, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quay_room_tasks (
  room TEXT PRIMARY KEY REFERENCES community_plaza_rooms(id) ON DELETE CASCADE,
  day TEXT NOT NULL
);
