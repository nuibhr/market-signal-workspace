CREATE TABLE IF NOT EXISTS plaza_broadcasts (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  receipt_id TEXT NOT NULL UNIQUE,
  alias TEXT NOT NULL,
  body TEXT NOT NULL,
  cost INTEGER NOT NULL CHECK(cost IN (0,2)),
  created_at INTEGER NOT NULL,
  UNIQUE(member_id,request_id)
);
CREATE INDEX IF NOT EXISTS plaza_broadcasts_time ON plaza_broadcasts(created_at);
