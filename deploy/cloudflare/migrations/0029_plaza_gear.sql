CREATE TABLE IF NOT EXISTS community_gear_unlocks (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK(item_type IN ('hat','hand')),
  item_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('direct','box')),
  request_id TEXT NOT NULL,
  grant_id TEXT NOT NULL UNIQUE,
  PRIMARY KEY(member_id,item_type,item_id),
  UNIQUE(member_id,request_id)
);
