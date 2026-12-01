CREATE TABLE IF NOT EXISTS community_pet_companions (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  pet_type TEXT NOT NULL DEFAULT 'cat',
  pet_name TEXT NOT NULL DEFAULT 'น้องเหมียวปันผล',
  level INTEGER NOT NULL DEFAULT 1,
  exp INTEGER NOT NULL DEFAULT 0,
  hunger INTEGER NOT NULL DEFAULT 80,
  mood INTEGER NOT NULL DEFAULT 80,
  care_streak INTEGER NOT NULL DEFAULT 0,
  last_petted_at INTEGER NOT NULL DEFAULT 0,
  last_fed_at INTEGER NOT NULL DEFAULT 0,
  last_trained_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS community_pet_companions_rank ON community_pet_companions(level DESC, exp DESC, updated_at DESC);
