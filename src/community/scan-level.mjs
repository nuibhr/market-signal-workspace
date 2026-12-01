export const PLAZA_SCHEMA = `CREATE TABLE IF NOT EXISTS community_scan_days (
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
  priority INTEGER NOT NULL DEFAULT 0,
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
`;

export const COINS_RANKS_SCHEMA = `CREATE TABLE IF NOT EXISTS community_coin_wallets (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
  lifetime_earned INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS community_coin_ledger (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS community_coin_ledger_member ON community_coin_ledger(member_id, created_at DESC);
CREATE TABLE IF NOT EXISTS community_owned_items (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK(item_type IN ('costume','pet','title','badge')),
  item_id TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'unlock',
  acquired_at TEXT NOT NULL,
  PRIMARY KEY(member_id, item_type, item_id)
);
CREATE TABLE IF NOT EXISTS community_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'event',
  starts_at TEXT,
  ends_at TEXT,
  badge_reward TEXT,
  coin_reward INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
`;

export function bangkokDayKey(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(now));
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function levelFromDays(days) {
  const safe = Math.max(0, Math.floor(Number(days) || 0));
  return {
    days: safe,
    level: 1 + Math.floor(safe / 3),
    progress: safe % 3,
    remaining: 3 - (safe % 3),
  };
}

export function scanDayCredit(memberId, day = bangkokDayKey(), results = null) {
  if (Array.isArray(results) && !results.some(row => row?.status === 'available' && row?.signalEligible)) {
    return [];
  }
  return [{
    sql: 'INSERT OR IGNORE INTO community_scan_days(member_id, scan_day) VALUES (?, ?)',
    params: [memberId, day],
  }];
}

export const WEEKLY_2R_SETTLEMENT_SCHEMA = `CREATE TABLE IF NOT EXISTS community_weekly_2r_plans (
  idea_id TEXT PRIMARY KEY REFERENCES community_trade_ideas(id) ON DELETE CASCADE,
  last_checked_ms INTEGER NOT NULL DEFAULT 0,
  result TEXT CHECK(result IN ('hit_tp', 'hit_sl', 'closed')),
  result_ms INTEGER,
  rewarded_ms INTEGER
);
CREATE INDEX IF NOT EXISTS community_weekly_2r_due ON community_weekly_2r_plans(last_checked_ms) WHERE result IS NULL;
CREATE INDEX IF NOT EXISTS community_weekly_2r_rewards_due ON community_weekly_2r_plans(result_ms) WHERE result='hit_tp' AND rewarded_ms IS NULL;`;

export const WEEKLY_2R_EVIDENCE_SCHEMA = `ALTER TABLE community_weekly_2r_plans ADD COLUMN evidence_json TEXT;
ALTER TABLE community_weekly_2r_plans ADD COLUMN data_state TEXT CHECK(data_state IN ('missing', 'unverified'));
CREATE INDEX IF NOT EXISTS community_weekly_2r_ranked ON community_weekly_2r_plans(result_ms)
  WHERE result IN ('hit_tp', 'hit_sl') AND evidence_json IS NOT NULL;`;

export const PLAZA_GEAR_SCHEMA = `CREATE TABLE IF NOT EXISTS community_gear_unlocks (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK(item_type IN ('hat','hand')),
  item_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('direct','box')),
  request_id TEXT NOT NULL,
  grant_id TEXT NOT NULL UNIQUE,
  PRIMARY KEY(member_id,item_type,item_id),
  UNIQUE(member_id,request_id)
);`;

export const PLAZA_BROADCAST_SCHEMA = `CREATE TABLE IF NOT EXISTS plaza_broadcasts (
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
CREATE INDEX IF NOT EXISTS plaza_broadcasts_time ON plaza_broadcasts(created_at);`;

export const PLAZA_PET_CARE_SCHEMA = `CREATE TABLE IF NOT EXISTS community_pet_companions (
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
CREATE INDEX IF NOT EXISTS community_pet_companions_rank ON community_pet_companions(level DESC, exp DESC, updated_at DESC);`;
