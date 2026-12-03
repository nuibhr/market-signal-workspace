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

export const MARKET_QUEST_SCHEMA = `ALTER TABLE quay_profiles ADD COLUMN district TEXT NOT NULL DEFAULT 'quay' CHECK(district IN ('quay','market'));
ALTER TABLE quay_items ADD COLUMN district TEXT NOT NULL DEFAULT 'quay' CHECK(district IN ('quay','market'));
CREATE INDEX IF NOT EXISTS quay_district_ground ON quay_items(room,district,owner,expires);
CREATE TABLE IF NOT EXISTS quay_market_boards (
  id TEXT PRIMARY KEY, day TEXT NOT NULL, tier TEXT NOT NULL, rows_json TEXT NOT NULL, created INTEGER NOT NULL, mode TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS quay_live_board_day ON quay_market_boards(day,tier,mode);
CREATE TABLE IF NOT EXISTS quay_market_journal (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  day TEXT NOT NULL, board_id TEXT NOT NULL REFERENCES quay_market_boards(id),
  plan_json TEXT NOT NULL, points INTEGER NOT NULL CHECK(points IN (0,100)), submitted INTEGER NOT NULL, source_at TEXT NOT NULL,
  PRIMARY KEY(profile,day)
);
CREATE UNIQUE INDEX IF NOT EXISTS quay_market_one_award ON quay_market_journal(profile,source_at) WHERE points>0;
`;

export const CITY_CAREER_SCHEMA = `CREATE TABLE IF NOT EXISTS quay_careers (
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
`;

export const CITY_RPG_SCHEMA = `
CREATE TABLE IF NOT EXISTS quay_rpg_profiles (
  profile TEXT PRIMARY KEY REFERENCES quay_profiles(id) ON DELETE CASCADE,
  coins INTEGER NOT NULL DEFAULT 100 CHECK(coins>=0),
  exp INTEGER NOT NULL DEFAULT 0 CHECK(exp>=0),
  user_class TEXT NOT NULL DEFAULT 'NOVICE' CHECK(user_class IN ('NOVICE','DAY_TRADER','VALUE_INVESTOR','CONTRARIAN')),
  refine_level INTEGER NOT NULL DEFAULT 0 CHECK(refine_level BETWEEN 0 AND 10),
  equipped_weapon TEXT, equipped_pet TEXT, last_pet_claim INTEGER, heartbeat_ms INTEGER,
  active_ms INTEGER NOT NULL DEFAULT 0 CHECK(active_ms BETWEEN 0 AND 3600000),
  protection_scrolls INTEGER NOT NULL DEFAULT 0 CHECK(protection_scrolls>=0),
  share_scans INTEGER NOT NULL DEFAULT 0 CHECK(share_scans IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 0, last_operation TEXT
);
CREATE TABLE IF NOT EXISTS quay_rpg_items (
  profile TEXT NOT NULL REFERENCES quay_rpg_profiles(profile) ON DELETE CASCADE,
  item TEXT NOT NULL, acquired INTEGER NOT NULL, PRIMARY KEY(profile,item)
);
CREATE TABLE IF NOT EXISTS quay_rpg_operations (
  profile TEXT NOT NULL REFERENCES quay_rpg_profiles(profile) ON DELETE CASCADE,
  operation TEXT NOT NULL, fingerprint TEXT NOT NULL, outcome TEXT NOT NULL, created INTEGER NOT NULL,
  PRIMARY KEY(profile,operation)
);
CREATE TABLE IF NOT EXISTS quay_rpg_statements (
  profile TEXT NOT NULL REFERENCES quay_rpg_profiles(profile) ON DELETE CASCADE,
  symbol TEXT NOT NULL, opened INTEGER NOT NULL, PRIMARY KEY(profile,symbol)
);
CREATE TABLE IF NOT EXISTS quay_rpg_arena (
  mode TEXT NOT NULL CHECK(mode IN ('market','demo')),
  day TEXT NOT NULL, settled INTEGER NOT NULL, settlement TEXT NOT NULL,
  result TEXT CHECK(result IN ('RED','GREEN','FLAT')), green_share REAL,
  PRIMARY KEY(mode,day)
);
CREATE TABLE IF NOT EXISTS quay_rpg_picks (
  profile TEXT NOT NULL REFERENCES quay_rpg_profiles(profile) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK(mode IN ('market','demo')),
  day TEXT NOT NULL, symbol TEXT NOT NULL, thesis TEXT NOT NULL, alias TEXT NOT NULL,
  submitted INTEGER NOT NULL, open REAL, close REAL, gain_bps INTEGER, place INTEGER, provider TEXT,
  PRIMARY KEY(profile,mode,day)
);
CREATE INDEX IF NOT EXISTS quay_rpg_daily_picks ON quay_rpg_picks(mode,day,place);
CREATE TABLE IF NOT EXISTS quay_rpg_votes (
  profile TEXT NOT NULL REFERENCES quay_rpg_profiles(profile) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK(mode IN ('market','demo')),
  day TEXT NOT NULL, direction TEXT NOT NULL CHECK(direction IN ('RED','GREEN')),
  PRIMARY KEY(profile,mode,day)
);
CREATE INDEX IF NOT EXISTS quay_rpg_daily_votes ON quay_rpg_votes(mode,day,direction);
CREATE TABLE IF NOT EXISTS quay_rpg_scans (
  profile TEXT NOT NULL REFERENCES quay_rpg_profiles(profile) ON DELETE CASCADE,
  operation TEXT NOT NULL, day TEXT NOT NULL, item TEXT NOT NULL,
  symbol TEXT, provider TEXT, shared INTEGER,
  PRIMARY KEY(profile,operation)
);
CREATE INDEX IF NOT EXISTS quay_rpg_scan_quota ON quay_rpg_scans(profile,day,item);
CREATE INDEX IF NOT EXISTS quay_rpg_scan_feed ON quay_rpg_scans(shared DESC);
ALTER TABLE community_trade_ideas ADD COLUMN rpg_review TEXT CHECK(rpg_review='fundamental');
`;

export const CITY_SOCIAL_SCHEMA = `CREATE TABLE IF NOT EXISTS quay_stalls (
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
`;
