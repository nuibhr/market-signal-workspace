CREATE TABLE IF NOT EXISTS community_scan_days (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  scan_day TEXT NOT NULL,
  PRIMARY KEY(member_id, scan_day)
);
CREATE TABLE IF NOT EXISTS community_avatars (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  appearance TEXT NOT NULL,
  seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS community_avatars_seen ON community_avatars(seen DESC);
CREATE TABLE IF NOT EXISTS community_daily_polls (
  day_key TEXT NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  vote TEXT NOT NULL CHECK(vote IN ('bull','bear','sideway')),
  created_at TEXT NOT NULL,
  PRIMARY KEY(day_key, member_id)
);
CREATE TABLE IF NOT EXISTS community_plaza_rooms (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','claimed','answered','closed')),
  claimed_by TEXT REFERENCES members(id) ON DELETE SET NULL,
  claimed_by_label TEXT,
  is_private INTEGER NOT NULL DEFAULT 0,
  x REAL NOT NULL DEFAULT 50,
  y REAL NOT NULL DEFAULT 66,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS community_plaza_rooms_status ON community_plaza_rooms(status, updated_at DESC);
CREATE TABLE IF NOT EXISTS community_plaza_room_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES community_plaza_rooms(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK(sender_role IN ('member','gm','system')),
  sender_badge TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS community_plaza_room_messages_room ON community_plaza_room_messages(room_id, created_at ASC);
