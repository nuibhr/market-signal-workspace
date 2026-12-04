-- TFEX Trade Journal, Risk Profiles & Fullstack Community Trade Ideas / Reactions / Comments

CREATE TABLE IF NOT EXISTS tfex_trade_plans (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  product TEXT NOT NULL CHECK(product IN ('S50','GO','SVF','USD','OPT')),
  side TEXT NOT NULL CHECK(side IN ('LONG','SHORT')),
  contracts INTEGER NOT NULL CHECK(contracts >= 1 AND contracts <= 1000),
  entry_price REAL NOT NULL CHECK(entry_price > 0),
  stop_loss REAL,
  target_price REAL,
  exit_price REAL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','open','closed','cancelled')),
  strategy_tag TEXT NOT NULL DEFAULT '2R_PLAN',
  notes TEXT NOT NULL DEFAULT '',
  realized_pnl_thb REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE INDEX IF NOT EXISTS tfex_trade_plans_member_idx ON tfex_trade_plans(member_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS tfex_risk_profiles (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  equity_thb REAL NOT NULL DEFAULT 300000 CHECK(equity_thb >= 0),
  risk_pct REAL NOT NULL DEFAULT 2 CHECK(risk_pct > 0 AND risk_pct <= 20),
  default_product TEXT NOT NULL DEFAULT 'S50' CHECK(default_product IN ('S50','GO','SVF','USD')),
  sl_points REAL NOT NULL DEFAULT 5 CHECK(sl_points > 0),
  whatif_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS community_trade_ideas (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES community_rooms(id),
  author_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  market TEXT NOT NULL CHECK(market IN ('thai','dr','us','tfex','forex','general')),
  symbol TEXT NOT NULL,
  direction TEXT NOT NULL CHECK(direction IN ('LONG','SHORT','NEUTRAL')),
  timeframe TEXT NOT NULL DEFAULT '1d',
  entry_price REAL,
  stop_loss REAL,
  target_price REAL,
  title TEXT NOT NULL,
  thesis TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','hit_tp','hit_sl','closed','archived')),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
  hidden INTEGER NOT NULL DEFAULT 0 CHECK(hidden IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS community_ideas_room_idx ON community_trade_ideas(room_id, pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS community_ideas_symbol_idx ON community_trade_ideas(market, symbol, created_at DESC);
CREATE INDEX IF NOT EXISTS community_ideas_author_idx ON community_trade_ideas(author_id, created_at DESC);

CREATE TABLE IF NOT EXISTS community_idea_comments (
  id TEXT PRIMARY KEY,
  idea_id TEXT NOT NULL REFERENCES community_trade_ideas(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0 CHECK(hidden IN (0,1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS community_idea_comments_idx ON community_idea_comments(idea_id, created_at ASC);

CREATE TABLE IF NOT EXISTS community_idea_reactions (
  idea_id TEXT NOT NULL REFERENCES community_trade_ideas(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL CHECK(reaction IN ('like','bullish','bearish','helpful')),
  created_at TEXT NOT NULL,
  PRIMARY KEY(idea_id, member_id, reaction)
);

CREATE TABLE IF NOT EXISTS community_idea_bookmarks (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  idea_id TEXT NOT NULL REFERENCES community_trade_ideas(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY(member_id, idea_id)
);

CREATE TABLE IF NOT EXISTS community_message_reactions (
  message_id TEXT NOT NULL REFERENCES community_messages(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL DEFAULT 'like' CHECK(reaction IN ('like','helpful')),
  created_at TEXT NOT NULL,
  PRIMARY KEY(message_id, member_id)
);
