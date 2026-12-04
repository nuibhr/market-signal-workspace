import { QUAY_SCHEMA, FIELD_REWARDS_SCHEMA, MARKET_QUEST_SCHEMA, CITY_CAREER_SCHEMA, CITY_RPG_SCHEMA, CITY_SOCIAL_SCHEMA } from '../community/quay/schema.mjs';
import { RISE_SCHEMA, RISE_PHASE2_SCHEMA, RISE_GACHA_RANKS_SCHEMA, RISE_GACHA_LADDER_SCHEMA, RISE_GAME_CORE_SCHEMA } from '../community/quay/rise-schema.mjs';
import { TFEX_INTELLIGENCE_SCHEMA } from '../tfex-intelligence/schema.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { BILLING_SCHEMA, AI_PLAN_CAPS_SCHEMA } from '../billing/schema.mjs';
import { SIGNAL_DESK_SCHEMA } from '../signals/schema.mjs';
import { SCANNER_BRIDGE_SCHEMA } from '../scanner/schema.mjs';
import { MARKET_PLAYBOOK_SCHEMA } from '../playbook/schema.mjs';
import { DEMO_SCHEMA } from '../membership/demo-policy.mjs';
import { BASE_SCHEMA, D1_SAFETY_SCHEMA, D1_IMPORT_SAFETY, ADMIN_OPERATIONS_SCHEMA, CLOUD_SCANNER_SCHEMA, CLOUD_SCANNER_PRIORITY_SCHEMA, COACH_PORTFOLIO_SCHEMA, COMMUNITY_SCHEMA, SCAN_PROGRESS_SCHEMA, PARTNER_LEADS_SCHEMA, TELEGRAM_VIP_SCHEMA, BROKER_ACTIVITY_SCHEMA, BROKER_VOLUME_MONITOR_SCHEMA, BROKER_COMMISSION_TARGET_SCHEMA, AFFILIATE_PROGRAM_SCHEMA, TFEX_COMMUNITY_FULLSTACK_SCHEMA, STRIPE_PAYMENT_LEDGER_SCHEMA, ASL_SUBTEAMS_SCHEMA, RESEARCH_CONSENSUS_SCHEMA } from './schema.mjs';
import { PLAZA_BROADCAST_SCHEMA, PLAZA_GEAR_SCHEMA, PLAZA_PET_CARE_SCHEMA, PLAZA_SCHEMA, COINS_RANKS_SCHEMA, WEEKLY_2R_SETTLEMENT_SCHEMA, WEEKLY_2R_EVIDENCE_SCHEMA } from '../community/scan-level.mjs';

let database;

function db() {
  if (database) return database;
  const path = resolve(/* turbopackIgnore: true */ process.cwd(), process.env.DATABASE_PATH || './data/nugaom.sqlite');
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  database = new DatabaseSync(path);
  try {
  database.exec(`PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      line_id TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      picture_url TEXT,
      broker TEXT,
      portfolio_hash TEXT UNIQUE,
      portfolio_last4 TEXT,
      portfolio_status TEXT NOT NULL DEFAULT 'missing',
      portfolio_submitted_at TEXT,
      portfolio_verified_at TEXT,
      trial_started_at TEXT,
      trial_ends_at TEXT,
      subscription_ends_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS line_oauth_flows (
      token_hash TEXT PRIMARY KEY, state TEXT NOT NULL, nonce TEXT NOT NULL, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS monthly_codes (
      code_hash TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id),
      created_by TEXT NOT NULL REFERENCES members(id),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      redeemed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS renewal_requests (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id),
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      resolved_at TEXT,
      resolved_by TEXT REFERENCES members(id)
    );
    CREATE TABLE IF NOT EXISTS membership_events (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id),
      actor_id TEXT REFERENCES members(id),
      event_type TEXT NOT NULL,
      created_at TEXT NOT NULL,
      details TEXT
    );
    CREATE TABLE IF NOT EXISTS ai_credit_accounts (
      member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
      balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0)
    );
    CREATE TABLE IF NOT EXISTS ai_credit_events (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      actor_id TEXT REFERENCES members(id),
      amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ai_questions (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      conversation_id TEXT,
      question_text TEXT,
      day_key TEXT NOT NULL,
      charge_type TEXT NOT NULL CHECK(charge_type IN ('free','credit')),
      status TEXT NOT NULL CHECK(status IN ('pending','completed')),
      created_at TEXT NOT NULL,
      response_json TEXT
    );
    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      chat_id TEXT NOT NULL,
      checkpoint_id TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ai_questions_member_day ON ai_questions(member_id,day_key,status);`);
  const questionColumns = new Set(database.prepare('PRAGMA table_info(ai_questions)').all().map(column => column.name));
  if (!questionColumns.has('conversation_id')) database.exec('ALTER TABLE ai_questions ADD COLUMN conversation_id TEXT');
  if (!questionColumns.has('question_text')) database.exec('ALTER TABLE ai_questions ADD COLUMN question_text TEXT');
  database.exec('CREATE INDEX IF NOT EXISTS ai_questions_conversation ON ai_questions(member_id,conversation_id,created_at)');
  database.exec(BASE_SCHEMA);
  database.exec('CREATE TABLE IF NOT EXISTS storage_migrations(version INTEGER PRIMARY KEY,applied_at TEXT NOT NULL)');
  const hasD1Migrations = database.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='d1_migrations'").get();
  if (hasD1Migrations) {
    const appliedD1 = database.prepare('SELECT COUNT(*) AS n FROM d1_migrations').get()?.n ?? 0;
    if (appliedD1 >= 24 && !database.prepare('SELECT 1 FROM storage_migrations WHERE version=24').get()) {
      const importedAt = new Date().toISOString();
      const mark = database.prepare('INSERT OR IGNORE INTO storage_migrations VALUES(?,?)');
      for (let v = 2; v <= 24; v++) mark.run(v, importedAt);
    }
  }
  const migrationApplied = database.prepare('SELECT version FROM storage_migrations WHERE version=?');
  for (const [version,sql] of [[2,D1_SAFETY_SCHEMA],[3,D1_IMPORT_SAFETY],[4,ADMIN_OPERATIONS_SCHEMA],[5,CLOUD_SCANNER_SCHEMA],[6,CLOUD_SCANNER_PRIORITY_SCHEMA],[7,COACH_PORTFOLIO_SCHEMA],[8,COMMUNITY_SCHEMA],[9,SCAN_PROGRESS_SCHEMA],[10,SIGNAL_DESK_SCHEMA],[11,BILLING_SCHEMA],[12,AI_PLAN_CAPS_SCHEMA],[13,DEMO_SCHEMA],[14,SCANNER_BRIDGE_SCHEMA],[15,PARTNER_LEADS_SCHEMA],[16,TELEGRAM_VIP_SCHEMA],[17,BROKER_ACTIVITY_SCHEMA],[18,BROKER_VOLUME_MONITOR_SCHEMA],[19,BROKER_COMMISSION_TARGET_SCHEMA],[20,AFFILIATE_PROGRAM_SCHEMA],[21,TFEX_COMMUNITY_FULLSTACK_SCHEMA],[22,STRIPE_PAYMENT_LEDGER_SCHEMA],[23,ASL_SUBTEAMS_SCHEMA],[24,RESEARCH_CONSENSUS_SCHEMA],[25,PLAZA_SCHEMA],[26,COINS_RANKS_SCHEMA],[27,WEEKLY_2R_SETTLEMENT_SCHEMA],[28,WEEKLY_2R_EVIDENCE_SCHEMA],[29,PLAZA_GEAR_SCHEMA],[30,PLAZA_BROADCAST_SCHEMA],[31,MARKET_PLAYBOOK_SCHEMA],[32,PLAZA_PET_CARE_SCHEMA],[33,TFEX_INTELLIGENCE_SCHEMA],[34,QUAY_SCHEMA],[35,FIELD_REWARDS_SCHEMA],[36,MARKET_QUEST_SCHEMA],[37,CITY_CAREER_SCHEMA],[38,CITY_RPG_SCHEMA],[39,CITY_SOCIAL_SCHEMA],[40,RISE_SCHEMA],[41,RISE_PHASE2_SCHEMA],[42,RISE_GACHA_RANKS_SCHEMA],[43,RISE_GACHA_LADDER_SCHEMA],[44,RISE_GAME_CORE_SCHEMA]]) {
    if (migrationApplied.get(version)) continue;
    database.exec('BEGIN IMMEDIATE');
    try {
      // A separate connection may have migrated while this connection waited for the lock.
      if (!migrationApplied.get(version)) {
        database.exec(sql);
        database.prepare('INSERT INTO storage_migrations VALUES(?,?)').run(version, new Date().toISOString());
      }
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }
  const leadCols = new Set(database.prepare('PRAGMA table_info(partner_account_leads)').all().map(c => c.name));
  if (!leadCols.has('lead_type')) database.exec("ALTER TABLE partner_account_leads ADD COLUMN lead_type TEXT NOT NULL DEFAULT 'new_account'");
  if (!leadCols.has('account_no')) database.exec("ALTER TABLE partner_account_leads ADD COLUMN account_no TEXT");
  database.exec("CREATE INDEX IF NOT EXISTS partner_leads_type ON partner_account_leads(lead_type, created_at DESC)");
  database.exec(`CREATE TABLE IF NOT EXISTS community_daily_polls (day_key TEXT NOT NULL, member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE, vote TEXT NOT NULL CHECK(vote IN ('bull','bear','sideway')), created_at TEXT NOT NULL, PRIMARY KEY(day_key, member_id))`);
  database.exec(`CREATE TABLE IF NOT EXISTS community_plaza_rooms (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE, title TEXT NOT NULL, tag TEXT NOT NULL DEFAULT 'general', status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','claimed','answered','closed')), claimed_by TEXT REFERENCES members(id) ON DELETE SET NULL, claimed_by_label TEXT, is_private INTEGER NOT NULL DEFAULT 0, priority INTEGER NOT NULL DEFAULT 0, x REAL NOT NULL DEFAULT 50, y REAL NOT NULL DEFAULT 66, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS community_plaza_rooms_status ON community_plaza_rooms(status, updated_at DESC);
  CREATE TABLE IF NOT EXISTS community_plaza_room_messages (id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES community_plaza_rooms(id) ON DELETE CASCADE, sender_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE, sender_role TEXT NOT NULL CHECK(sender_role IN ('member','gm','system')), sender_badge TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS community_plaza_room_messages_room ON community_plaza_room_messages(room_id, created_at ASC);`);
  const roRoomCols = new Set(database.prepare('PRAGMA table_info(community_plaza_rooms)').all().map(c => c.name));
  if (!roRoomCols.has('priority')) database.exec('ALTER TABLE community_plaza_rooms ADD COLUMN priority INTEGER NOT NULL DEFAULT 0');
  for (const file of [path, `${path}-wal`, `${path}-shm`]) { try { chmodSync(file, 0o600); } catch { /* SQLite sidecars may not exist yet. */ } }
  return database;
  } catch(error) {
    try{database?.close();}catch{/* Initialization may already have closed the connection. */}
    database=undefined;
    throw error;
  }
}

// Shared persistent connection for membership and the signal/event ledger.
export function sqliteDatabase() { return db(); }


export function sharedDatabase() {
  if ((process.env.STORAGE_PROVIDER || 'sqlite') !== 'sqlite') throw new Error('SQLITE_MAINTENANCE_ONLY');
  return sqliteDatabase();
}

/** Wraps synchronous node:sqlite DatabaseSync into the async D1 binding interface used by scannerBridge. */
export function createSqliteD1Compat(connection = sqliteDatabase()) {
  const execOne = (sql, params) => {
    const stmt = connection.prepare(sql);
    const returnsRows = /^\s*(?:SELECT|PRAGMA)\b|\bRETURNING\b/i.test(sql);
    if (returnsRows) {
      const results = stmt.all(...params);
      const changes = /^\s*(?:SELECT|PRAGMA)\b/i.test(sql) ? 0 : (connection.prepare('SELECT changes() AS n').get()?.n ?? 0);
      return { success: true, results, meta: { changes } };
    }
    const info = stmt.run(...params);
    return { success: true, results: [], meta: { changes: Number(info?.changes ?? 0) } };
  };
  return {
    prepare(sql) {
      return {
        bind(...params) {
          return {
            _sql: sql,
            _params: params,
            async first() {
              return connection.prepare(sql).get(...params) ?? null;
            },
            async all() {
              const out = execOne(sql, params);
              return { success: true, results: out.results, meta: out.meta };
            },
            async run() {
              const out = execOne(sql, params);
              return { success: true, results: [], meta: out.meta };
            },
          };
        },
      };
    },
    async batch(statements) {
      if (!statements?.length) return [];
      connection.exec('BEGIN IMMEDIATE');
      try {
        const out = statements.map((s) => execOne(s._sql, s._params));
        connection.exec('COMMIT');
        return out;
      } catch (err) {
        try { connection.exec('ROLLBACK'); } catch {}
        throw err;
      }
    },
  };
}
