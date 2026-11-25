// Versioned SQL shared by SQLite maintenance and D1 migrations.
export const BASE_SCHEMA="-- Schema only: generated from existing app. No customer data or secrets.\nCREATE TABLE ai_conversations (\n      id TEXT PRIMARY KEY,\n      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,\n      chat_id TEXT NOT NULL,\n      checkpoint_id TEXT,\n      updated_at TEXT NOT NULL\n    );\n\nCREATE TABLE ai_credit_accounts (\n      member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,\n      balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0)\n    );\n\nCREATE TABLE ai_credit_events (\n      id TEXT PRIMARY KEY,\n      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,\n      actor_id TEXT REFERENCES members(id),\n      amount INTEGER NOT NULL,\n      balance_after INTEGER NOT NULL,\n      reason TEXT NOT NULL,\n      created_at TEXT NOT NULL\n    );\n\nCREATE TABLE ai_questions (\n      id TEXT PRIMARY KEY,\n      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,\n      conversation_id TEXT,\n      question_text TEXT,\n      day_key TEXT NOT NULL,\n      charge_type TEXT NOT NULL CHECK(charge_type IN ('free','credit')),\n      status TEXT NOT NULL CHECK(status IN ('pending','completed')),\n      created_at TEXT NOT NULL,\n      response_json TEXT\n    );\n\nCREATE TABLE auto_pick_decisions (\n      run_id TEXT NOT NULL REFERENCES auto_pick_runs(id), symbol TEXT NOT NULL,\n      decision TEXT NOT NULL, score REAL, reason TEXT, source_time TEXT,\n      PRIMARY KEY (run_id,symbol)\n    );\n\nCREATE TABLE auto_pick_events (\n      id TEXT PRIMARY KEY, pick_id TEXT NOT NULL REFERENCES auto_pick_signals(id),\n      event_type TEXT NOT NULL, bar_time INTEGER, price REAL, detail TEXT,\n      created_at TEXT NOT NULL\n    , bar_day TEXT);\n\nCREATE TABLE auto_pick_runs (\n      id TEXT PRIMARY KEY, market TEXT NOT NULL, slot TEXT NOT NULL, status TEXT NOT NULL,\n      started_at TEXT NOT NULL, finished_at TEXT, scanned INTEGER NOT NULL DEFAULT 0,\n      candidates INTEGER NOT NULL DEFAULT 0, error_code TEXT\n    );\n\nCREATE TABLE auto_pick_scan_progress (\n      market TEXT NOT NULL, session_key TEXT NOT NULL, symbol TEXT NOT NULL,\n      state TEXT NOT NULL, reason TEXT, attempts INTEGER NOT NULL DEFAULT 0,\n      updated_at TEXT NOT NULL, rule_version TEXT, PRIMARY KEY (market,session_key,symbol)\n    );\n\nCREATE TABLE auto_pick_signals (\n      id TEXT PRIMARY KEY, market TEXT NOT NULL, symbol TEXT NOT NULL,\n      session_day TEXT NOT NULL, status TEXT NOT NULL, published_at TEXT NOT NULL,\n      entry_price REAL, entered_at TEXT, exit_price REAL, exited_at TEXT,\n      last_checked_15m INTEGER, source TEXT NOT NULL, plan_json TEXT NOT NULL,\n      updated_at TEXT NOT NULL,\n      UNIQUE(market,symbol,session_day)\n    );\n\nCREATE TABLE auto_pick_worker_heartbeat (\n      id INTEGER PRIMARY KEY CHECK (id=1), last_seen_at TEXT NOT NULL\n    );\n\nCREATE TABLE customer_daily_reports(member_id TEXT PRIMARY KEY, report_json TEXT NOT NULL);\n\nCREATE TABLE customer_holdings(member_id TEXT NOT NULL, market TEXT NOT NULL, symbol TEXT NOT NULL, cost REAL NOT NULL, quantity REAL NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(member_id,market,symbol));\n\nCREATE TABLE historical_replay_summaries(\n    report_day TEXT NOT NULL, market TEXT NOT NULL, symbol TEXT NOT NULL, model TEXT NOT NULL,\n    result_json TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(report_day,market,symbol,model));\n\nCREATE TABLE line_oauth_flows (\n      token_hash TEXT PRIMARY KEY, state TEXT NOT NULL, nonce TEXT NOT NULL, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL\n    );\n\nCREATE TABLE members (\n      id TEXT PRIMARY KEY,\n      line_id TEXT NOT NULL UNIQUE,\n      display_name TEXT NOT NULL,\n      picture_url TEXT,\n      broker TEXT,\n      portfolio_hash TEXT UNIQUE,\n      portfolio_last4 TEXT,\n      portfolio_status TEXT NOT NULL DEFAULT 'missing',\n      portfolio_submitted_at TEXT,\n      portfolio_verified_at TEXT,\n      trial_started_at TEXT,\n      trial_ends_at TEXT,\n      subscription_ends_at TEXT,\n      created_at TEXT NOT NULL,\n      updated_at TEXT NOT NULL\n    );\n\nCREATE TABLE membership_events (\n      id TEXT PRIMARY KEY,\n      member_id TEXT NOT NULL REFERENCES members(id),\n      actor_id TEXT REFERENCES members(id),\n      event_type TEXT NOT NULL,\n      created_at TEXT NOT NULL,\n      details TEXT\n    );\n\nCREATE TABLE monthly_codes (\n      code_hash TEXT PRIMARY KEY,\n      member_id TEXT NOT NULL REFERENCES members(id),\n      created_by TEXT NOT NULL REFERENCES members(id),\n      created_at TEXT NOT NULL,\n      expires_at TEXT NOT NULL,\n      redeemed_at TEXT\n    );\n\nCREATE TABLE renewal_requests (\n      id TEXT PRIMARY KEY,\n      member_id TEXT NOT NULL REFERENCES members(id),\n      status TEXT NOT NULL DEFAULT 'pending',\n      created_at TEXT NOT NULL,\n      resolved_at TEXT,\n      resolved_by TEXT REFERENCES members(id)\n    );\n\nCREATE TABLE request_limits(bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL);\n\nCREATE TABLE scanner_candles(symbol TEXT NOT NULL,timeframe TEXT NOT NULL,time TEXT NOT NULL,bar_json TEXT NOT NULL,source TEXT,PRIMARY KEY(symbol,timeframe,time));\n\nCREATE TABLE sessions (\n      token_hash TEXT PRIMARY KEY,\n      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,\n      expires_at TEXT NOT NULL\n    );\n\nCREATE INDEX ai_questions_conversation ON ai_questions(member_id,conversation_id,created_at);\n\nCREATE INDEX ai_questions_member_day ON ai_questions(member_id,day_key,status);\n\nCREATE INDEX auto_pick_events_recent ON auto_pick_events(created_at DESC);\n\nCREATE INDEX auto_pick_signals_status ON auto_pick_signals(status,market);\n".replace(/CREATE TABLE (?!IF NOT EXISTS )/g,'CREATE TABLE IF NOT EXISTS ').replace(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS )/g,'CREATE $1INDEX IF NOT EXISTS ');
export const D1_SAFETY_SCHEMA="-- Additive migration; no customer records or credentials in this file.\nALTER TABLE members ADD COLUMN version INTEGER NOT NULL DEFAULT 0;\nALTER TABLE members ADD COLUMN mutation_key TEXT;\nALTER TABLE monthly_codes ADD COLUMN redemption_token TEXT;\nALTER TABLE renewal_requests ADD COLUMN resolution_token TEXT;\nALTER TABLE ai_questions ADD COLUMN reservation_token TEXT;\nALTER TABLE auto_pick_signals ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;\nALTER TABLE auto_pick_signals ADD COLUMN mutation_key TEXT;\nCREATE UNIQUE INDEX renewal_one_pending ON renewal_requests(member_id) WHERE status='pending';\nCREATE UNIQUE INDEX ai_one_pending ON ai_questions(member_id) WHERE status='pending';\nCREATE INDEX IF NOT EXISTS auto_pick_signals_closed ON auto_pick_signals(market,exited_at DESC,id DESC) WHERE status IN ('TARGET','STOP','EXIT');\nCREATE TABLE customer_favorites (\n  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,\n  market TEXT NOT NULL, symbol TEXT NOT NULL, created_at TEXT NOT NULL,\n  PRIMARY KEY(member_id,market,symbol)\n);\nCREATE TABLE customer_preferences (\n  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,\n  favorites_imported_at TEXT,\n  favorites_import_token TEXT\n);\nCREATE TRIGGER ai_reservation_guard BEFORE INSERT ON ai_questions BEGIN\n  SELECT RAISE(ABORT,'QUESTION_IN_PROGRESS') WHERE EXISTS(SELECT 1 FROM ai_questions WHERE member_id=NEW.member_id AND status='pending');\n  SELECT RAISE(ABORT,'FREE_QUOTA_EXHAUSTED') WHERE NEW.charge_type='free' AND (SELECT COUNT(*) FROM ai_questions WHERE member_id=NEW.member_id AND day_key=NEW.day_key AND charge_type='free')>=5;\n  SELECT RAISE(ABORT,'INSUFFICIENT_AI_CREDITS') WHERE NEW.charge_type='credit' AND COALESCE((SELECT balance FROM ai_credit_accounts WHERE member_id=NEW.member_id),0)<1;\nEND;\nCREATE TRIGGER ai_reservation_charge AFTER INSERT ON ai_questions WHEN NEW.charge_type='credit' BEGIN\n  UPDATE ai_credit_accounts SET balance=balance-1 WHERE member_id=NEW.member_id;\n  INSERT INTO ai_credit_events(id,member_id,actor_id,amount,balance_after,reason,created_at)\n    SELECT 'ai-charge:'||NEW.id||':'||COALESCE(NEW.reservation_token,NEW.created_at),NEW.member_id,NEW.member_id,-1,balance,'ai-question',NEW.created_at\n    FROM ai_credit_accounts WHERE member_id=NEW.member_id;\nEND;\nCREATE TRIGGER ai_reservation_refund AFTER DELETE ON ai_questions WHEN OLD.status='pending' AND OLD.charge_type='credit' BEGIN\n  UPDATE ai_credit_accounts SET balance=balance+1 WHERE member_id=OLD.member_id;\n  INSERT INTO ai_credit_events(id,member_id,actor_id,amount,balance_after,reason,created_at)\n    SELECT 'ai-refund:'||OLD.id||':'||COALESCE(OLD.reservation_token,OLD.created_at),OLD.member_id,NULL,1,balance,'interrupted-question-refund',strftime('%Y-%m-%dT%H:%M:%fZ','now')\n    FROM ai_credit_accounts WHERE member_id=OLD.member_id;\nEND;\nCREATE TRIGGER signal_event_no_update BEFORE UPDATE ON auto_pick_events BEGIN\n  SELECT RAISE(ABORT,'IMMUTABLE_SIGNAL_EVENT');\nEND;\nCREATE TRIGGER signal_event_no_delete BEFORE DELETE ON auto_pick_events BEGIN\n  SELECT RAISE(ABORT,'IMMUTABLE_SIGNAL_EVENT');\nEND;\n";
export const D1_IMPORT_SAFETY="-- Historical completed answers are records, not new credit reservations.\nDROP TRIGGER ai_reservation_guard;\nDROP TRIGGER ai_reservation_charge;\nCREATE TRIGGER ai_reservation_guard BEFORE INSERT ON ai_questions WHEN NEW.status='pending' BEGIN\n  SELECT RAISE(ABORT,'QUESTION_IN_PROGRESS') WHERE EXISTS(SELECT 1 FROM ai_questions WHERE member_id=NEW.member_id AND status='pending');\n  SELECT RAISE(ABORT,'FREE_QUOTA_EXHAUSTED') WHERE NEW.charge_type='free' AND (SELECT COUNT(*) FROM ai_questions WHERE member_id=NEW.member_id AND day_key=NEW.day_key AND charge_type='free')>=5;\n  SELECT RAISE(ABORT,'INSUFFICIENT_AI_CREDITS') WHERE NEW.charge_type='credit' AND COALESCE((SELECT balance FROM ai_credit_accounts WHERE member_id=NEW.member_id),0)<1;\nEND;\nCREATE TRIGGER ai_reservation_charge AFTER INSERT ON ai_questions WHEN NEW.status='pending' AND NEW.charge_type='credit' BEGIN\n  UPDATE ai_credit_accounts SET balance=balance-1 WHERE member_id=NEW.member_id;\n  INSERT INTO ai_credit_events(id,member_id,actor_id,amount,balance_after,reason,created_at)\n    SELECT 'ai-charge:'||NEW.id||':'||NEW.reservation_token,NEW.member_id,NEW.member_id,-1,balance,'ai-question',NEW.created_at\n    FROM ai_credit_accounts WHERE member_id=NEW.member_id;\nEND;\n";

export const ADMIN_OPERATIONS_SCHEMA="-- Admin operations are additive. Imported completed grants never replay their credit effect.\nALTER TABLE monthly_codes ADD COLUMN revoked_at TEXT;\nALTER TABLE monthly_codes ADD COLUMN revoked_by TEXT REFERENCES members(id);\nCREATE TABLE admin_credit_grants (\n  id TEXT PRIMARY KEY,\n  actor_id TEXT NOT NULL REFERENCES members(id),\n  member_id TEXT NOT NULL REFERENCES members(id),\n  amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 1000),\n  note TEXT NOT NULL DEFAULT '',\n  created_at TEXT NOT NULL,\n  applied INTEGER NOT NULL DEFAULT 0 CHECK(applied IN (0,1))\n);\nCREATE TRIGGER admin_credit_grant_apply AFTER INSERT ON admin_credit_grants WHEN NEW.applied=0 BEGIN\n  INSERT INTO ai_credit_accounts(member_id,balance) VALUES(NEW.member_id,NEW.amount)\n    ON CONFLICT(member_id) DO UPDATE SET balance=balance+excluded.balance;\n  INSERT INTO ai_credit_events(id,member_id,actor_id,amount,balance_after,reason,created_at)\n    SELECT 'admin-grant:'||NEW.id,NEW.member_id,NEW.actor_id,NEW.amount,balance,'admin-grant',NEW.created_at\n    FROM ai_credit_accounts WHERE member_id=NEW.member_id;\n  UPDATE admin_credit_grants SET applied=1 WHERE id=NEW.id;\nEND;\nCREATE INDEX admin_grants_member_recent ON admin_credit_grants(member_id,created_at DESC);\nCREATE INDEX membership_events_member_recent ON membership_events(member_id,created_at DESC,id DESC);\nCREATE INDEX membership_events_recent ON membership_events(created_at DESC,id DESC);\nCREATE INDEX ai_credit_events_member_recent ON ai_credit_events(member_id,created_at DESC,id DESC);\nCREATE INDEX monthly_codes_member_recent ON monthly_codes(member_id,created_at DESC);\nCREATE INDEX renewals_status_recent ON renewal_requests(status,created_at DESC,id DESC);\nCREATE INDEX members_recent ON members(updated_at DESC,id DESC);\n";

export const CLOUD_SCANNER_SCHEMA="CREATE TABLE scanner_jobs (\n  id TEXT PRIMARY KEY,market TEXT NOT NULL,session_key TEXT NOT NULL,slot TEXT NOT NULL,\n  payload_json TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,\n  available_at INTEGER NOT NULL,lease_until INTEGER,lease_token TEXT,last_enqueued_at INTEGER,\n  error_code TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL\n);\nCREATE INDEX scanner_jobs_dispatch ON scanner_jobs(state,available_at,lease_until);\nCREATE INDEX scanner_jobs_market ON scanner_jobs(market,updated_at DESC);\nCREATE TABLE provider_cache (id TEXT PRIMARY KEY,payload_json TEXT NOT NULL,expires_at INTEGER NOT NULL);\nCREATE INDEX provider_cache_expiry ON provider_cache(expires_at);\nCREATE TABLE cloud_scanner_state (id INTEGER PRIMARY KEY CHECK(id=1),last_scheduled_at TEXT,last_consumed_at TEXT,cron TEXT,dispatch_count INTEGER NOT NULL DEFAULT 0);\n";
export const CLOUD_SCANNER_PRIORITY_SCHEMA="ALTER TABLE scanner_jobs ADD COLUMN priority INTEGER NOT NULL DEFAULT 1;\nCREATE INDEX scanner_jobs_priority ON scanner_jobs(priority,created_at,id);\n";

export const COACH_PORTFOLIO_SCHEMA = `
CREATE TABLE coach_portfolios (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES members(id),
  name TEXT NOT NULL,
  currency TEXT NOT NULL CHECK(currency IN ('THB','USD')),
  initial_minor INTEGER NOT NULL CHECK(initial_minor > 0),
  cash_minor INTEGER NOT NULL CHECK(cash_minor >= 0),
  published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  version INTEGER NOT NULL DEFAULT 0,
  last_operation TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(owner_id,currency)
);
CREATE TABLE coach_trades (
  id TEXT PRIMARY KEY,
  portfolio_id TEXT NOT NULL REFERENCES coach_portfolios(id),
  symbol TEXT NOT NULL,
  market TEXT NOT NULL CHECK(market IN ('thai','dr','us')),
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  entry_micro INTEGER NOT NULL CHECK(entry_micro > 0),
  entry_fee_minor INTEGER NOT NULL CHECK(entry_fee_minor >= 0),
  cost_minor INTEGER NOT NULL CHECK(cost_minor > 0),
  entry_note TEXT NOT NULL,
  opened_at TEXT NOT NULL,
  entry_actor TEXT NOT NULL REFERENCES members(id),
  exit_micro INTEGER,
  exit_fee_minor INTEGER,
  proceeds_minor INTEGER,
  pnl_minor INTEGER,
  exit_note TEXT,
  closed_at TEXT,
  exit_actor TEXT REFERENCES members(id),
  CHECK((closed_at IS NULL AND exit_micro IS NULL AND pnl_minor IS NULL) OR
        (closed_at IS NOT NULL AND exit_micro > 0 AND exit_fee_minor >= 0 AND proceeds_minor >= 0 AND pnl_minor IS NOT NULL))
);
CREATE INDEX coach_trades_history ON coach_trades(portfolio_id,opened_at DESC,id);
CREATE INDEX coach_trades_closed ON coach_trades(portfolio_id,closed_at,id);
CREATE INDEX coach_portfolios_public ON coach_portfolios(published,active,created_at DESC);
CREATE TABLE coach_operations (
  id TEXT PRIMARY KEY,
  portfolio_id TEXT NOT NULL REFERENCES coach_portfolios(id),
  actor_id TEXT NOT NULL REFERENCES members(id),
  payload_hash TEXT NOT NULL,
  action TEXT NOT NULL,
  trade_id TEXT,
  created_at TEXT NOT NULL
);
`;

export const COMMUNITY_SCHEMA = "-- Fresh community implementation. Additive; no customer data or credentials.\nCREATE TABLE community_rooms (\n  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,\n  locked INTEGER NOT NULL DEFAULT 0 CHECK(locked IN (0,1))\n);\nINSERT INTO community_rooms(id,name,description) VALUES\n ('lounge','ห้องนักออม','พูดคุยและแลกเปลี่ยนประสบการณ์'),\n ('thai','หุ้นไทย','แลกเปลี่ยนมุมมองหุ้นไทย'),\n ('dr','DR','สินทรัพย์ต่างประเทศในกระดานไทย'),\n ('us','US และ ETF','หุ้นสหรัฐฯ และ ETF'),\n ('tfex','TFEX','กราฟ สัญญา และการจัดการความเสี่ยง'),\n ('forex','Forex','คู่เงินและบริบทเศรษฐกิจ');\nCREATE TABLE community_staff (\n  member_id TEXT NOT NULL REFERENCES members(id),\n  role TEXT NOT NULL CHECK(role IN ('marketing','analyst')),\n  PRIMARY KEY(member_id,role)\n);\nCREATE TABLE support_threads (\n  id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id),\n  team TEXT NOT NULL CHECK(team IN ('marketing','analyst')), subject TEXT NOT NULL,\n  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','review','answered','closed')),\n  version INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL\n);\nCREATE TABLE community_messages (\n  seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,\n  room_id TEXT REFERENCES community_rooms(id), thread_id TEXT REFERENCES support_threads(id),\n  sender_id TEXT NOT NULL REFERENCES members(id), sender_kind TEXT NOT NULL CHECK(sender_kind IN ('member','team')),\n  body TEXT NOT NULL, applied INTEGER NOT NULL DEFAULT 0 CHECK(applied IN (0,1)), hidden INTEGER NOT NULL DEFAULT 0 CHECK(hidden IN (0,1)), created_at TEXT NOT NULL,\n  CHECK((room_id IS NOT NULL AND thread_id IS NULL) OR (room_id IS NULL AND thread_id IS NOT NULL))\n);\nCREATE INDEX community_room_messages ON community_messages(room_id,seq DESC);\nCREATE INDEX community_thread_messages ON community_messages(thread_id,seq DESC);\nCREATE INDEX support_member_threads ON support_threads(member_id,updated_at DESC,id);\nCREATE INDEX support_team_threads ON support_threads(team,updated_at DESC,id);\nCREATE TABLE community_reads (\n  member_id TEXT NOT NULL REFERENCES members(id), channel TEXT NOT NULL, last_seq INTEGER NOT NULL DEFAULT 0,\n  PRIMARY KEY(member_id,channel)\n);\nCREATE TABLE community_reports (\n  id TEXT PRIMARY KEY, message_id TEXT NOT NULL REFERENCES community_messages(id),\n  reporter_id TEXT NOT NULL REFERENCES members(id), reason TEXT NOT NULL,\n  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')), created_at TEXT NOT NULL,\n  UNIQUE(message_id,reporter_id)\n);\nCREATE TABLE community_operations (\n  id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES members(id), action TEXT NOT NULL,\n  payload_hash TEXT NOT NULL, result_json TEXT NOT NULL, details_json TEXT NOT NULL, created_at TEXT NOT NULL\n);\nCREATE TRIGGER support_message_update AFTER INSERT ON community_messages WHEN NEW.thread_id IS NOT NULL AND NEW.applied=0 BEGIN\n  UPDATE support_threads SET updated_at=NEW.created_at,version=version+1,\n    status=CASE WHEN NEW.sender_kind='team' THEN 'answered' ELSE 'pending' END WHERE id=NEW.thread_id;\n  UPDATE community_messages SET applied=1 WHERE id=NEW.id;\nEND;\nCREATE TRIGGER community_message_no_delete BEFORE DELETE ON community_messages BEGIN\n  SELECT RAISE(ABORT,'IMMUTABLE_COMMUNITY_MESSAGE');\nEND;\nCREATE TRIGGER community_message_content_no_update BEFORE UPDATE OF id,seq,room_id,thread_id,sender_id,sender_kind,body,created_at ON community_messages BEGIN\n  SELECT RAISE(ABORT,'IMMUTABLE_COMMUNITY_MESSAGE');\nEND;\n";

export const SCAN_PROGRESS_SCHEMA = "-- Retry counters are per symbol/session; no trading records or prices are changed.\nALTER TABLE auto_pick_scan_progress ADD COLUMN source_failures INTEGER NOT NULL DEFAULT 0;\nALTER TABLE auto_pick_worker_heartbeat ADD COLUMN runtime_version TEXT;\n";

export const PARTNER_LEADS_SCHEMA = `
CREATE TABLE IF NOT EXISTS partner_account_leads (
  id TEXT PRIMARY KEY,
  member_id TEXT,
  broker_id TEXT NOT NULL,
  broker_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  line_id TEXT,
  email TEXT,
  interests TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','in_progress','account_opened','cancelled')),
  notes TEXT,
  lead_type TEXT NOT NULL DEFAULT 'new_account',
  account_no TEXT,
  ip_hash TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS partner_leads_broker ON partner_account_leads(broker_id, created_at DESC);
CREATE INDEX IF NOT EXISTS partner_leads_status ON partner_account_leads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS partner_leads_type ON partner_account_leads(lead_type, created_at DESC);
`;

export const TELEGRAM_VIP_SCHEMA = `
CREATE TABLE IF NOT EXISTS telegram_vip_invites (
  invite_link TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  chat_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined','revoked','expired')),
  telegram_user_id TEXT,
  telegram_username TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS telegram_vip_invites_member ON telegram_vip_invites(member_id, created_at DESC);
CREATE TABLE IF NOT EXISTS telegram_vip_members (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  chat_id TEXT NOT NULL,
  telegram_user_id TEXT NOT NULL UNIQUE,
  telegram_username TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','kicked')),
  joined_at TEXT NOT NULL,
  kicked_at TEXT,
  kick_reason TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS telegram_vip_members_status ON telegram_vip_members(status, chat_id);
`;

export const BROKER_ACTIVITY_SCHEMA = `-- Track verified broker trading activity and VIP revocation for partner-broker auto-kick.
ALTER TABLE members ADD COLUMN broker_trade_checked_at TEXT;
ALTER TABLE members ADD COLUMN broker_last_trade_at TEXT;
ALTER TABLE members ADD COLUMN vip_revoked_reason TEXT;
ALTER TABLE members ADD COLUMN vip_revoked_at TEXT;
`;

export const BROKER_VOLUME_MONITOR_SCHEMA = `-- Track monthly broker trading volume against VIP qualification target (default 1,000,000 THB/month) and promo/partner code metadata.
ALTER TABLE members ADD COLUMN broker_monthly_volume_thb REAL NOT NULL DEFAULT 0;
ALTER TABLE members ADD COLUMN broker_volume_month TEXT;
ALTER TABLE members ADD COLUMN broker_volume_target_thb REAL NOT NULL DEFAULT 1000000;
ALTER TABLE monthly_codes ADD COLUMN grant_type TEXT NOT NULL DEFAULT 'partner_vip';
ALTER TABLE monthly_codes ADD COLUMN duration_days INTEGER NOT NULL DEFAULT 30;
ALTER TABLE monthly_codes ADD COLUMN min_volume_thb REAL NOT NULL DEFAULT 1000000;
ALTER TABLE monthly_codes ADD COLUMN note TEXT;
`;

export const BROKER_COMMISSION_TARGET_SCHEMA = `-- Switch partner broker monthly qualification target from 1,000,000 THB volume to 1,000 THB monthly commission per member.
UPDATE members SET broker_volume_target_thb = 1000 WHERE broker_volume_target_thb = 1000000;
UPDATE monthly_codes SET min_volume_thb = 1000 WHERE grant_type = 'partner_vip' AND min_volume_thb = 1000000;
`;

export const AFFILIATE_PROGRAM_SCHEMA = `-- Partner/Co-Admin 30% Affiliate Program & Referral Attribution
ALTER TABLE members ADD COLUMN referred_by_code TEXT;
ALTER TABLE members ADD COLUMN referred_by_member_id TEXT;
ALTER TABLE members ADD COLUMN referred_at TEXT;

CREATE TABLE IF NOT EXISTS affiliate_partners (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  commission_rate_pct REAL NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused')),
  payout_note TEXT,
  created_by TEXT REFERENCES members(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id TEXT PRIMARY KEY,
  affiliate_member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  referred_member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  interval TEXT NOT NULL DEFAULT 'month',
  invoice_id TEXT NOT NULL UNIQUE,
  stripe_event_id TEXT NOT NULL,
  gross_amount_thb REAL NOT NULL,
  commission_rate_pct REAL NOT NULL DEFAULT 30,
  commission_thb REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','cancelled')),
  payout_note TEXT,
  paid_at TEXT,
  paid_by TEXT REFERENCES members(id),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS members_referred_by_idx ON members(referred_by_member_id);
CREATE INDEX IF NOT EXISTS affiliate_commissions_partner_idx ON affiliate_commissions(affiliate_member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS affiliate_commissions_status_idx ON affiliate_commissions(status, created_at DESC);
`;

export const TFEX_COMMUNITY_FULLSTACK_SCHEMA = `-- TFEX Trade Journal, Risk Profiles & Fullstack Community Trade Ideas / Reactions / Comments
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
`;

export const STRIPE_PAYMENT_LEDGER_SCHEMA = `-- Stripe invoice payment ledger for accurate per-customer totals, revenue reporting, and ordered affiliate tracking.
CREATE TABLE IF NOT EXISTS billing_payments (
  invoice_id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  subscription_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  plan_id TEXT,
  interval TEXT NOT NULL DEFAULT 'month' CHECK(interval IN ('month','year')),
  amount_paid_satang INTEGER NOT NULL CHECK(amount_paid_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'thb',
  status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','refunded','void')),
  period_start TEXT,
  period_end TEXT,
  paid_at TEXT NOT NULL,
  invoice_number TEXT,
  hosted_invoice_url TEXT,
  stripe_event_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS billing_payments_member_idx ON billing_payments(member_id, mode, paid_at DESC);
CREATE INDEX IF NOT EXISTS billing_payments_paid_at_idx ON billing_payments(mode, paid_at DESC);
`;

export const ASL_SUBTEAMS_SCHEMA = `-- Track ASL 050 sub-teams (kaija / mira) across partner leads and verified members.
ALTER TABLE partner_account_leads ADD COLUMN broker_team TEXT;
ALTER TABLE members ADD COLUMN broker_team TEXT;
CREATE INDEX IF NOT EXISTS partner_leads_team_idx ON partner_account_leads(broker_id, broker_team, created_at DESC);
`;

export const RESEARCH_CONSENSUS_SCHEMA = `-- Licensed IAA Consensus records and Broker Research report extractions with provenance and compliance gating.
CREATE TABLE IF NOT EXISTS research_consensus_records (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  market TEXT NOT NULL CHECK(market IN ('thai','dr','us','tfex')),
  source_provider TEXT NOT NULL,
  broker_name TEXT,
  analyst_name TEXT,
  fiscal_period TEXT NOT NULL DEFAULT '12M_FWD',
  target_price REAL,
  target_high REAL,
  target_low REAL,
  target_median REAL,
  currency TEXT NOT NULL DEFAULT 'THB',
  recommendation_raw TEXT,
  recommendation_norm TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK(recommendation_norm IN ('BUY','HOLD','SELL','UNKNOWN')),
  eps REAL,
  dividend_yield_pct REAL,
  pe_ratio REAL,
  analyst_count INTEGER NOT NULL DEFAULT 1,
  buy_count INTEGER NOT NULL DEFAULT 0,
  hold_count INTEGER NOT NULL DEFAULT 0,
  sell_count INTEGER NOT NULL DEFAULT 0,
  source_as_of TEXT,
  retrieved_at TEXT NOT NULL,
  rights_status TEXT NOT NULL DEFAULT 'UNCONFIRMED' CHECK(rights_status IN ('CONFIRMED','LOCAL_DEV_ONLY','UNCONFIRMED','REVOKED')),
  source_url TEXT,
  raw_json TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS research_consensus_symbol_idx ON research_consensus_records(symbol, market, fiscal_period, source_as_of DESC);

CREATE TABLE IF NOT EXISTS broker_research_documents (
  document_id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  market TEXT NOT NULL DEFAULT 'thai' CHECK(market IN ('thai','dr','us','tfex')),
  broker_name TEXT NOT NULL,
  report_title TEXT NOT NULL,
  report_date TEXT,
  fiscal_period TEXT NOT NULL DEFAULT '12M_FWD',
  target_price REAL,
  currency TEXT NOT NULL DEFAULT 'THB',
  recommendation_raw TEXT,
  recommendation_norm TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK(recommendation_norm IN ('BUY','HOLD','SELL','UNKNOWN')),
  summary_bullets_json TEXT,
  evidence_page INTEGER,
  evidence_quote TEXT,
  extraction_method TEXT NOT NULL DEFAULT 'deterministic',
  review_status TEXT NOT NULL DEFAULT 'needs_review' CHECK(review_status IN ('approved','needs_review','rejected')),
  rights_status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK(rights_status IN ('CONFIRMED','PRIVATE_ONLY','UNCONFIRMED','REVOKED')),
  version INTEGER NOT NULL DEFAULT 1,
  supersedes_id TEXT,
  source_url TEXT,
  page_count INTEGER,
  ocr_confidence REAL,
  imported_by TEXT,
  retrieved_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS broker_research_symbol_idx ON broker_research_documents(symbol, market, review_status, report_date DESC);
`;
