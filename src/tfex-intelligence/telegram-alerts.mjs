import { randomUUID } from 'node:crypto';
import { storage } from '../storage/database.mjs';
import {
  resolveTelegramCategoryDestination,
  sendTelegramMessage,
} from '../notifications/broadcaster.mjs';
import { ALL_TFEX_ROOTS, loadLiveTfexSnapshot, normalizeTfexRoot, resolveFrontContracts } from './live-feed.mjs';
import { buildDailyTfexPlaybook } from './daily-playbook.mjs';
import { syncTfexPlansWithLivePrices } from '../tfex/store.mjs';

export const TFEX_ALERT_ROOTS = Object.freeze([...ALL_TFEX_ROOTS]);

export const TFEX_ALERT_EVENT_KINDS = Object.freeze([
  'DAILY_BRIEF',
  'PULLBACK_ZONE',
  'RESISTANCE_TEST',
  'BREAKOUT_UP',
  'BREAKDOWN_CUT',
  'CUSTOM_PRICE',
]);

export const TFEX_ALERT_KIND_LABELS = Object.freeze({
  DAILY_BRIEF: 'แผนเทรดประจำรอบ',
  PULLBACK_ZONE: 'ราคาเข้าโซนย่อรับ',
  RESISTANCE_TEST: 'ราคาชนแนวต้านสำคัญ',
  BREAKOUT_UP: 'ทะลุแนวต้าน (Breakout)',
  BREAKDOWN_CUT: 'หลุดแนวรับ / จุด Cut',
  CUSTOM_PRICE: 'ราคาถึงเป้าที่ตั้งเอง',
});

export const TFEX_TELEGRAM_SCHEDULE = Object.freeze([
  { id: 'morning_0930', label: 'รอบเช้า 09:30 น.', startMin: 9 * 60 + 25, endMin: 9 * 60 + 50, roots: ['S50', 'GO'] },
  { id: 'afternoon_1405', label: 'รอบบ่าย 14:05 น.', startMin: 14 * 60, endMin: 14 * 60 + 25, roots: ['S50', 'USD'] },
  { id: 'night_1845', label: 'รอบค่ำ 18:45 น.', startMin: 18 * 60 + 40, endMin: 19 * 60 + 5, roots: ['GO', 'SVF'] },
]);

export const DEFAULT_TFEX_ALERT_PREFS = Object.freeze({
  web: true,
  telegram: true,
  roots: [...TFEX_ALERT_ROOTS],
  events: [...TFEX_ALERT_EVENT_KINDS],
});

let schemaReadyPromise = null;

export function resetTfexTelegramAlertsSchemaCache() {
  schemaReadyPromise = null;
}

export async function ensureTfexTelegramAlertTables() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await storage.run(`CREATE TABLE IF NOT EXISTS tfex_live_alert_prefs (
        member_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`);
      await storage.run(`CREATE TABLE IF NOT EXISTS tfex_live_price_alerts (
        id TEXT PRIMARY KEY,
        member_id TEXT NOT NULL,
        root TEXT NOT NULL,
        symbol TEXT NOT NULL,
        direction TEXT NOT NULL CHECK(direction IN ('ABOVE','BELOW')),
        target_price REAL NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','TRIGGERED','DELETED')),
        created_at INTEGER NOT NULL,
        triggered_at INTEGER,
        triggered_price REAL
      )`);
      await storage.run(`CREATE INDEX IF NOT EXISTS tfex_live_price_alerts_active
        ON tfex_live_price_alerts(status, root, member_id)`);
      await storage.run(`CREATE TABLE IF NOT EXISTS tfex_live_alert_events (
        id TEXT PRIMARY KEY,
        dedupe_key TEXT NOT NULL UNIQUE,
        root TEXT NOT NULL,
        symbol TEXT NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        detail TEXT NOT NULL,
        price REAL,
        zone_text TEXT,
        telegram_sent INTEGER NOT NULL DEFAULT 0,
        member_id TEXT,
        occurred_at INTEGER NOT NULL
      )`);
      await storage.run(`CREATE INDEX IF NOT EXISTS tfex_live_alert_events_recent
        ON tfex_live_alert_events(occurred_at DESC, id DESC)`);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

export function escHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function fmtPrice(v, decimals = 1) {
  if (!Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function fmtSigned(v, decimals = 2) {
  if (!Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  return `${n >= 0 ? '+' : ''}${n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

export function getBangkokClock(nowMs = Date.now()) {
  const bkk = new Date(nowMs + 7 * 3600 * 1000);
  const year = bkk.getUTCFullYear();
  const month = String(bkk.getUTCMonth() + 1).padStart(2, '0');
  const day = String(bkk.getUTCDate()).padStart(2, '0');
  const hour = bkk.getUTCHours();
  const minute = bkk.getUTCMinutes();
  const dayOfWeek = bkk.getUTCDay(); // 0=Sun .. 6=Sat
  return {
    dateKey: `${year}-${month}-${day}`,
    dayOfWeek,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
    timeLabel: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

export function isTfexRootInActiveSession(root, clock = getBangkokClock()) {
  const { dayOfWeek, minutesOfDay } = clock;
  const nightCapable = root === 'GO' || root === 'SVF';
  // Saturday early morning (00:00-03:00 BKK) is Friday's night session for Gold/Silver
  if (dayOfWeek === 6) return nightCapable && minutesOfDay < 3 * 60;
  if (dayOfWeek === 0) return false;
  const morning = minutesOfDay >= 9 * 60 + 40 && minutesOfDay <= 12 * 60 + 35;
  const afternoon = minutesOfDay >= 14 * 60 + 10 && minutesOfDay <= 17 * 60;
  const night = nightCapable && (minutesOfDay >= 18 * 60 + 45 || minutesOfDay < 3 * 60);
  return morning || afternoon || night;
}

export function isTfexTelegramConfigured(env = process.env) {
  const dest = resolveTelegramCategoryDestination('tfex', env);
  return Boolean(env?.TELEGRAM_BOT_TOKEN && dest?.chatId);
}

export function getTfexTelegramDestination(env = process.env) {
  const dest = resolveTelegramCategoryDestination('tfex', env);
  return {
    configured: Boolean(env?.TELEGRAM_BOT_TOKEN && dest?.chatId),
    token: env?.TELEGRAM_BOT_TOKEN || '',
    chatId: dest?.chatId || null,
    messageThreadId: dest?.messageThreadId ?? null,
    dedicatedChannel: Boolean(env?.TELEGRAM_CHAT_ID_TFEX),
  };
}

export function validateTfexTelegramPrefs(input) {
  if (!input || typeof input !== 'object') return null;
  if (typeof input.web !== 'boolean' || typeof input.telegram !== 'boolean') return null;
  if (!Array.isArray(input.roots) || input.roots.length > TFEX_ALERT_ROOTS.length) return null;
  if (input.roots.some((r) => !TFEX_ALERT_ROOTS.includes(r))) return null;
  if (!Array.isArray(input.events) || input.events.length > TFEX_ALERT_EVENT_KINDS.length) return null;
  if (input.events.some((e) => !TFEX_ALERT_EVENT_KINDS.includes(e))) return null;
  return {
    web: input.web,
    telegram: input.telegram,
    roots: [...new Set(input.roots)],
    events: [...new Set(input.events)],
  };
}

export async function getTfexTelegramPrefs(memberId) {
  await ensureTfexTelegramAlertTables();
  if (!memberId) return { preferences: { ...DEFAULT_TFEX_ALERT_PREFS }, updatedAt: null };
  const row = await storage.first('SELECT payload, updated_at FROM tfex_live_alert_prefs WHERE member_id=?', memberId);
  if (!row) return { preferences: { ...DEFAULT_TFEX_ALERT_PREFS }, updatedAt: null };
  try {
    const parsed = validateTfexTelegramPrefs(JSON.parse(row.payload));
    return { preferences: parsed ?? { ...DEFAULT_TFEX_ALERT_PREFS }, updatedAt: row.updated_at };
  } catch {
    return { preferences: { ...DEFAULT_TFEX_ALERT_PREFS }, updatedAt: row.updated_at };
  }
}

export async function saveTfexTelegramPrefs(memberId, prefs, nowSec = Math.floor(Date.now() / 1000)) {
  const valid = validateTfexTelegramPrefs(prefs);
  if (!valid) throw Object.assign(new Error('INVALID_PREFERENCES'), { status: 400 });
  await ensureTfexTelegramAlertTables();
  await storage.run(
    `INSERT INTO tfex_live_alert_prefs(member_id, payload, updated_at) VALUES(?,?,?)
     ON CONFLICT(member_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at`,
    memberId,
    JSON.stringify(valid),
    nowSec,
  );
  return { preferences: valid, updatedAt: nowSec };
}

export async function listTfexPriceAlerts(memberId, nowSec = Math.floor(Date.now() / 1000)) {
  await ensureTfexTelegramAlertTables();
  if (!memberId) return [];
  const rows = await storage.all(
    `SELECT id, root, symbol, direction, target_price AS targetPrice, note, status,
            created_at AS createdAt, triggered_at AS triggeredAt, triggered_price AS triggeredPrice
     FROM tfex_live_price_alerts
     WHERE member_id=? AND (status='ACTIVE' OR (status='TRIGGERED' AND triggered_at>=?))
     ORDER BY CASE WHEN status='ACTIVE' THEN 0 ELSE 1 END, created_at DESC LIMIT 20`,
    memberId,
    nowSec - 86400,
  );
  return rows;
}

export async function createTfexPriceAlert(memberId, input, nowSec = Math.floor(Date.now() / 1000)) {
  await ensureTfexTelegramAlertTables();
  const root = normalizeTfexRoot(input?.root);
  if (!TFEX_ALERT_ROOTS.includes(root)) throw Object.assign(new Error('INVALID_PRODUCT'), { status: 400 });
  const direction = input?.direction === 'BELOW' ? 'BELOW' : input?.direction === 'ABOVE' ? 'ABOVE' : null;
  if (!direction) throw Object.assign(new Error('INVALID_DIRECTION'), { status: 400 });
  const targetPrice = Number(input?.targetPrice);
  if (!Number.isFinite(targetPrice) || targetPrice <= 0 || targetPrice > 1_000_000) {
    throw Object.assign(new Error('INVALID_TARGET_PRICE'), { status: 400 });
  }
  const activeCountRow = await storage.first(
    `SELECT COUNT(*) AS c FROM tfex_live_price_alerts WHERE member_id=? AND status='ACTIVE'`,
    memberId,
  );
  if (Number(activeCountRow?.c || 0) >= 12) {
    throw Object.assign(new Error('ALERT_LIMIT_REACHED'), { status: 409 });
  }
  const front = resolveFrontContracts(nowSec * 1000);
  const symbol = front[root]?.symbol || `${root}Z26`;
  const note = String(input?.note || '').trim().slice(0, 80);
  const id = randomUUID();
  await storage.run(
    `INSERT INTO tfex_live_price_alerts(id, member_id, root, symbol, direction, target_price, note, status, created_at)
     VALUES(?,?,?,?,?,?,?,'ACTIVE',?)`,
    id,
    memberId,
    root,
    symbol,
    direction,
    targetPrice,
    note,
    nowSec,
  );
  return { id, root, symbol, direction, targetPrice, note, status: 'ACTIVE', createdAt: nowSec };
}

export async function deleteTfexPriceAlert(memberId, alertId) {
  await ensureTfexTelegramAlertTables();
  if (!memberId || !alertId) return false;
  const res = await storage.run(
    `UPDATE tfex_live_price_alerts SET status='DELETED' WHERE id=? AND member_id=? AND status<>'DELETED'`,
    String(alertId),
    memberId,
  );
  return Number(res?.changes || 0) > 0;
}

export async function listTfexAlertEvents({ memberId = null, prefs = DEFAULT_TFEX_ALERT_PREFS, limit = 25, nowSec = Math.floor(Date.now() / 1000) } = {}) {
  await ensureTfexTelegramAlertTables();
  const roots = Array.isArray(prefs?.roots) && prefs.roots.length ? prefs.roots : TFEX_ALERT_ROOTS;
  const events = Array.isArray(prefs?.events) && prefs.events.length ? prefs.events : TFEX_ALERT_EVENT_KINDS;
  const since = nowSec - 7 * 86400;
  const rows = await storage.all(
    `SELECT id, root, symbol, kind, title, detail, price, zone_text AS zoneText,
            telegram_sent AS telegramSent, occurred_at AS at
     FROM tfex_live_alert_events
     WHERE occurred_at>=?
       AND (member_id IS NULL OR member_id=?)
       AND root IN (SELECT value FROM json_each(?))
       AND kind IN (SELECT value FROM json_each(?))
     ORDER BY occurred_at DESC, id DESC LIMIT ?`,
    since,
    memberId || '',
    JSON.stringify(roots),
    JSON.stringify(events),
    Math.min(50, Math.max(1, Number(limit) || 25)),
  );
  return rows.map((r) => ({ ...r, telegramSent: Boolean(r.telegramSent) }));
}

export function formatTfexDailyPlaybookForTelegram(pb, { slotLabel = 'แผนเทรดระหว่างวัน', appOrigin = 'https://nugaom.io' } = {}) {
  if (!pb) return '';
  const d = pb.decimals ?? 1;
  const kl = pb.keyLevels;
  const supStr = `${fmtPrice(kl.support1[0], d)}–${fmtPrice(kl.support1[1], d)}`;
  const pbStr = `${fmtPrice(kl.pullback[0], d)}–${fmtPrice(kl.pullback[1], d)}`;
  const resStr = `${fmtPrice(kl.resistance[0], d)}–${fmtPrice(kl.resistance[1], d)}`;
  const moveStr = pb.changePct != null ? ` (${fmtSigned(pb.changePct, 2)}%)` : '';

  return [
    `⚡ <b>NUGAOM TFEX · ${escHtml(slotLabel)}</b>`,
    `📌 <b>${escHtml(pb.headline)}</b>`,
    `<i>${escHtml(pb.subheadline)}</i>`,
    `────────────────────────`,
    `💰 <b>${escHtml(pb.symbol)}</b>: <code>${fmtPrice(pb.price, d)}</code> ${escHtml(pb.unit)}${escHtml(moveStr)}`,
    `🟢 <b>โซนย่อรับ:</b> <code>${pbStr}</code> · แนวรับ <code>${supStr}</code>`,
    `🟠 <b>แนวต้าน:</b> <code>${resStr}</code>`,
    ``,
    `🎯 <b>Tactical Plan วันนี้</b>`,
    `• <b>Main:</b> ${escHtml(pb.tactical.mainPlan)}`,
    `• <b>Wait:</b> ${escHtml(pb.tactical.waitAndSee)}`,
    `• <b>Long:</b> ${escHtml(pb.tactical.bullishPlan)}`,
    `• <b>Short:</b> ${escHtml(pb.tactical.bearishPlan)}`,
    ``,
    `📋 <b>สรุปสั้นๆ:</b> ${escHtml(pb.shortSummary)}`,
    `────────────────────────`,
    `🔗 <a href="${escHtml(appOrigin)}/tfex">เปิดดูกราฟสด &amp; ตั้งเตือนราคา TFEX ↗</a>`,
    `⚠️ <i>เพื่อการศึกษาและวางแผนส่วนบุคคล ไม่ใช่คำแนะนำการซื้อขาย</i>`,
  ].join('\n');
}

export function formatTfexZoneAlertForTelegram({
  symbol,
  kind,
  title,
  detail,
  price,
  decimals = 1,
  unit = 'จุด',
  zoneText = '',
  mainPlan = '',
  appOrigin = 'https://nugaom.io',
}) {
  const icon =
    kind === 'PULLBACK_ZONE' ? '🟢'
      : kind === 'RESISTANCE_TEST' ? '🟠'
        : kind === 'BREAKOUT_UP' ? '🚀'
          : kind === 'BREAKDOWN_CUT' ? '🔻'
            : kind === 'CUSTOM_PRICE' ? '🔔'
              : '⚡';
  return [
    `${icon} <b>NUGAOM TFEX ALERT · ${escHtml(symbol)}</b>`,
    `<b>${escHtml(title)}</b>`,
    `────────────────────────`,
    `💰 <b>ราคาล่าสุด:</b> <code>${fmtPrice(price, decimals)}</code> ${escHtml(unit)}`,
    zoneText ? `🎯 <b>โซนอ้างอิง:</b> <code>${escHtml(zoneText)}</code>` : null,
    `📝 <b>รายละเอียด:</b> ${escHtml(detail)}`,
    mainPlan ? `🧭 <b>แผนหลักวันนี้:</b> ${escHtml(mainPlan)}` : null,
    `────────────────────────`,
    `🔗 <a href="${escHtml(appOrigin)}/tfex">เปิดกราฟสด TFEX ↗</a>`,
  ].filter(Boolean).join('\n');
}

export function detectTfexZoneAlerts(playbook) {
  if (!playbook || !Number.isFinite(playbook.price) || !playbook.keyLevels) return [];
  const { price, decimals = 1, unit = 'จุด', symbol, root, keyLevels: kl, tactical } = playbook;
  const triggers = [];
  const pbStr = `${fmtPrice(kl.pullback[0], decimals)}–${fmtPrice(kl.pullback[1], decimals)}`;
  const resStr = `${fmtPrice(kl.resistance[0], decimals)}–${fmtPrice(kl.resistance[1], decimals)}`;
  const supStr = `${fmtPrice(kl.support1[0], decimals)}–${fmtPrice(kl.support1[1], decimals)}`;

  if (price > kl.resistance[1]) {
    triggers.push({
      root,
      symbol,
      kind: 'BREAKOUT_UP',
      title: `${symbol} ทะลุแนวต้าน ${fmtPrice(kl.resistance[1], decimals)}`,
      detail: `ราคาขึ้นมาที่ ${fmtPrice(price, decimals)} ${unit} เหนือกรอบต้าน ${resStr} เป้าถัดไป ${fmtPrice(kl.r2Target, decimals)}`,
      price,
      zoneText: resStr,
      mainPlan: tactical?.bullishPlan || tactical?.mainPlan || '',
    });
  } else if (price >= kl.resistance[0] && price <= kl.resistance[1]) {
    triggers.push({
      root,
      symbol,
      kind: 'RESISTANCE_TEST',
      title: `${symbol} ชนโซนแนวต้าน ${resStr}`,
      detail: `ราคาอยู่ที่ ${fmtPrice(price, decimals)} ${unit} ใกล้กรอบต้านสำคัญ ไม่ควรไล่ Long รอดูแรงขายหรือเบรกยืน`,
      price,
      zoneText: resStr,
      mainPlan: tactical?.waitAndSee || tactical?.bearishPlan || '',
    });
  } else if (price <= kl.longCut) {
    triggers.push({
      root,
      symbol,
      kind: 'BREAKDOWN_CUT',
      title: `${symbol} หลุดจุด Cut ${fmtPrice(kl.longCut, decimals)}`,
      detail: `ราคาอ่อนตัวที่ ${fmtPrice(price, decimals)} ${unit} ต่ำกว่าแนวรับหลัก ${supStr} ระวังแรงขายต่อเนื่อง`,
      price,
      zoneText: supStr,
      mainPlan: tactical?.bearishPlan || tactical?.mainPlan || '',
    });
  } else if (price >= kl.pullback[0] && price <= kl.pullback[1]) {
    triggers.push({
      root,
      symbol,
      kind: 'PULLBACK_ZONE',
      title: `${symbol} เข้าโซนย่อรับ ${pbStr}`,
      detail: `ราคาย่อแตะ ${fmtPrice(price, decimals)} ${unit} ในโซนได้เปรียบฝั่งซื้อ เป้า ${resStr} · Cut < ${fmtPrice(kl.longCut, decimals)}`,
      price,
      zoneText: pbStr,
      mainPlan: tactical?.bullishPlan || tactical?.mainPlan || '',
    });
  }

  return triggers;
}

async function recordAndDispatchEvent({
  dedupeKey,
  root,
  symbol,
  kind,
  title,
  detail,
  price = null,
  zoneText = '',
  memberId = null,
  telegramHtml = '',
  nowSec = Math.floor(Date.now() / 1000),
  env = process.env,
  sendTelegram = sendTelegramMessage,
}) {
  await ensureTfexTelegramAlertTables();
  const id = randomUUID();
  const inserted = await storage.run(
    `INSERT OR IGNORE INTO tfex_live_alert_events
     (id, dedupe_key, root, symbol, kind, title, detail, price, zone_text, telegram_sent, member_id, occurred_at)
     VALUES(?,?,?,?,?,?,?,?,?,0,?,?)`,
    id,
    dedupeKey,
    root,
    symbol,
    kind,
    title,
    detail,
    Number.isFinite(Number(price)) ? Number(price) : null,
    zoneText || '',
    memberId,
    nowSec,
  );
  if (!inserted?.changes) {
    return { created: false, telegramSent: false, id: null };
  }

  let telegramSent = false;
  const dest = getTfexTelegramDestination(env);
  if (dest.configured && telegramHtml) {
    try {
      await sendTelegram({
        token: dest.token,
        chatId: dest.chatId,
        messageThreadId: dest.messageThreadId,
        text: telegramHtml,
      });
      telegramSent = true;
      await storage.run('UPDATE tfex_live_alert_events SET telegram_sent=1 WHERE id=?', id);
    } catch {
      // Non-fatal: event still appears in Web Alert Center
    }
  }
  return { created: true, telegramSent, id };
}

export async function sendTfexPlaybookToTelegramNow({
  root = 'S50',
  env = process.env,
  nowMs = Date.now(),
  loadSnapshot = loadLiveTfexSnapshot,
  sendTelegram = sendTelegramMessage,
  slotLabel = 'อัปเดตแผนเทรดสด',
} = {}) {
  const normRoot = normalizeTfexRoot(root);
  const dest = getTfexTelegramDestination(env);
  if (!dest.configured) {
    throw Object.assign(new Error('TELEGRAM_NOT_CONFIGURED'), { status: 503 });
  }
  const snapshot = await loadSnapshot(normRoot, { env, force: false });
  if (!snapshot) {
    throw Object.assign(new Error('TFEX_SNAPSHOT_UNAVAILABLE'), { status: 503 });
  }
  const playbook = snapshot.dailyPlaybook || buildDailyTfexPlaybook({
    contract: snapshot.contract,
    quote: snapshot.quote,
    frames: snapshot.frames,
    overlays: snapshot.scan?.overlays,
    bias: snapshot.scan?.bias ?? 'WAIT',
    source: snapshot.source,
    nowMs,
  });
  if (!playbook) {
    throw Object.assign(new Error('TFEX_PLAYBOOK_UNAVAILABLE'), { status: 503 });
  }

  const nowSec = Math.floor(nowMs / 1000);
  const appOrigin = env?.APP_ORIGIN || 'https://nugaom.io';
  const html = formatTfexDailyPlaybookForTelegram(playbook, { slotLabel, appOrigin });
  const dedupeKey = `manual:${normRoot}:${Math.floor(nowSec / 45)}`;
  const d = playbook.decimals ?? 1;
  const res = await recordAndDispatchEvent({
    dedupeKey,
    root: normRoot,
    symbol: playbook.symbol,
    kind: 'DAILY_BRIEF',
    title: `${playbook.symbol} · ${slotLabel}`,
    detail: `${playbook.headline} — ${playbook.tactical.mainPlan}`,
    price: playbook.price,
    zoneText: `รับ ${fmtPrice(playbook.keyLevels.support1[0], d)}–${fmtPrice(playbook.keyLevels.support1[1], d)} / ต้าน ${fmtPrice(playbook.keyLevels.resistance[0], d)}–${fmtPrice(playbook.keyLevels.resistance[1], d)}`,
    telegramHtml: html,
    nowSec,
    env,
    sendTelegram,
  });

  if (!res.created) {
    return { sent: false, throttled: true, symbol: playbook.symbol };
  }
  if (!res.telegramSent) {
    throw Object.assign(new Error('TELEGRAM_SEND_FAILED'), { status: 502 });
  }
  return { sent: true, throttled: false, symbol: playbook.symbol, eventId: res.id };
}

export async function runTfexTelegramMonitorTick({
  env = process.env,
  nowMs = Date.now(),
  loadSnapshot = loadLiveTfexSnapshot,
  sendTelegram = sendTelegramMessage,
} = {}) {
  await ensureTfexTelegramAlertTables();
  const clock = getBangkokClock(nowMs);
  const nowSec = Math.floor(nowMs / 1000);
  const appOrigin = env?.APP_ORIGIN || 'https://nugaom.io';
  const summary = { checked: 0, briefsSent: 0, zoneAlerts: 0, customAlerts: 0, telegramSent: 0, journalTransitions: 0 };
  const livePriceMap = {};

  const isWeekday = clock.dayOfWeek >= 1 && clock.dayOfWeek <= 5;
  const activeBriefSlot = isWeekday
    ? TFEX_TELEGRAM_SCHEDULE.find((s) => clock.minutesOfDay >= s.startMin && clock.minutesOfDay <= s.endMin) || null
    : null;

  // Load any active custom price alerts upfront
  const activeCustom = await storage.all(
    `SELECT id, member_id AS memberId, root, symbol, direction, target_price AS targetPrice, note
     FROM tfex_live_price_alerts WHERE status='ACTIVE'`,
  );
  const customByRoot = new Map();
  for (const item of activeCustom) {
    if (!customByRoot.has(item.root)) customByRoot.set(item.root, []);
    customByRoot.get(item.root).push(item);
  }

  for (const root of TFEX_ALERT_ROOTS) {
    const inSession = isTfexRootInActiveSession(root, clock);
    const needsBrief = Boolean(activeBriefSlot?.roots?.includes(root));
    const hasCustom = (customByRoot.get(root)?.length || 0) > 0;
    if (!inSession && !needsBrief && !hasCustom) continue;

    let snapshot = null;
    try {
      snapshot = await loadSnapshot(root, { env, force: false });
    } catch {
      continue;
    }
    if (!snapshot?.quote?.price) continue;
    summary.checked++;

    const playbook = snapshot.dailyPlaybook || buildDailyTfexPlaybook({
      contract: snapshot.contract,
      quote: snapshot.quote,
      frames: snapshot.frames,
      overlays: snapshot.scan?.overlays,
      bias: snapshot.scan?.bias ?? 'WAIT',
      source: snapshot.source,
      nowMs,
    });
    const price = Number(snapshot.quote.price);
    const decimals = snapshot.contract?.decimals ?? (['SVF', 'USD'].includes(root) ? 2 : 1);
    const unit = snapshot.contract?.priceUnit || 'จุด';
    const symbol = snapshot.contract?.symbol || `${root}Z26`;
    livePriceMap[symbol] = price;
    livePriceMap[root] = price;

    // 1. Scheduled Daily Playbook Briefing (Mon-Fri)
    if (needsBrief && playbook) {
      const dedupeKey = `brief:${clock.dateKey}:${activeBriefSlot.id}:${root}`;
      const html = formatTfexDailyPlaybookForTelegram(playbook, { slotLabel: activeBriefSlot.label, appOrigin });
      const res = await recordAndDispatchEvent({
        dedupeKey,
        root,
        symbol: playbook.symbol,
        kind: 'DAILY_BRIEF',
        title: `${playbook.symbol} · ${activeBriefSlot.label}`,
        detail: `${playbook.headline} — ${playbook.tactical.mainPlan}`,
        price,
        zoneText: `รับ ${fmtPrice(playbook.keyLevels.support1[0], decimals)}–${fmtPrice(playbook.keyLevels.support1[1], decimals)} / ต้าน ${fmtPrice(playbook.keyLevels.resistance[0], decimals)}–${fmtPrice(playbook.keyLevels.resistance[1], decimals)}`,
        telegramHtml: html,
        nowSec,
        env,
        sendTelegram,
      });
      if (res.created) summary.briefsSent++;
      if (res.telegramSent) summary.telegramSent++;
    }

    // 2. Intraday Zone & Breakout Alerts (active session only, 2-hour dedupe window)
    if (inSession && playbook) {
      const zoneHits = detectTfexZoneAlerts(playbook);
      const twoHourBucket = Math.floor(clock.hour / 2);
      for (const hit of zoneHits) {
        const dedupeKey = `zone:${clock.dateKey}:${twoHourBucket}:${root}:${hit.kind}`;
        const html = formatTfexZoneAlertForTelegram({
          ...hit,
          decimals,
          unit,
          appOrigin,
        });
        const res = await recordAndDispatchEvent({
          dedupeKey,
          root,
          symbol: hit.symbol,
          kind: hit.kind,
          title: hit.title,
          detail: hit.detail,
          price: hit.price,
          zoneText: hit.zoneText,
          telegramHtml: html,
          nowSec,
          env,
          sendTelegram,
        });
        if (res.created) summary.zoneAlerts++;
        if (res.telegramSent) summary.telegramSent++;
      }
    }

    // 3. Custom Member Price Alerts
    const memberAlerts = customByRoot.get(root) || [];
    for (const alert of memberAlerts) {
      const hit =
        (alert.direction === 'ABOVE' && price >= alert.targetPrice) ||
        (alert.direction === 'BELOW' && price <= alert.targetPrice);
      if (!hit) continue;
      const updated = await storage.run(
        `UPDATE tfex_live_price_alerts SET status='TRIGGERED', triggered_at=?, triggered_price=? WHERE id=? AND status='ACTIVE'`,
        nowSec,
        price,
        alert.id,
      );
      if (!updated?.changes) continue;

      const dirLabel = alert.direction === 'ABOVE' ? 'ขึ้นแตะ/ทะลุ ≥' : 'ลงแตะ/หลุด ≤';
      const title = `${symbol} ${dirLabel} ${fmtPrice(alert.targetPrice, decimals)}`;
      const detail = `ราคาล่าสุด ${fmtPrice(price, decimals)} ${unit}${alert.note ? ` · โน้ต: ${alert.note}` : ''}`;
      const html = formatTfexZoneAlertForTelegram({
        symbol,
        kind: 'CUSTOM_PRICE',
        title,
        detail,
        price,
        decimals,
        unit,
        zoneText: `${dirLabel} ${fmtPrice(alert.targetPrice, decimals)}`,
        mainPlan: playbook?.tactical?.mainPlan || '',
        appOrigin,
      });
      const res = await recordAndDispatchEvent({
        dedupeKey: `custom:${alert.id}`,
        root,
        symbol,
        kind: 'CUSTOM_PRICE',
        title,
        detail,
        price,
        zoneText: `${dirLabel} ${fmtPrice(alert.targetPrice, decimals)}`,
        memberId: alert.memberId,
        telegramHtml: html,
        nowSec,
        env,
        sendTelegram,
      });
      if (res.created) summary.customAlerts++;
      if (res.telegramSent) summary.telegramSent++;
    }
  }

  // 4. Sync member TFEX Trade Journal plans automatically against live prices
  if (Object.keys(livePriceMap).length) {
    try {
      const synced = await syncTfexPlansWithLivePrices(livePriceMap, { nowIso: new Date(nowMs).toISOString() });
      summary.journalTransitions = synced.transitions.length;
    } catch {}
  }

  return summary;
}

export function startTfexTelegramMonitor({
  env = process.env,
  intervalMs = 90_000,
  onResult = () => {},
  onError = () => {},
} = {}) {
  let stopped = false;
  let timer = null;
  async function tick() {
    if (stopped) return;
    try {
      const result = await runTfexTelegramMonitorTick({ env });
      onResult(result);
    } catch (err) {
      onError(err);
    }
    if (!stopped) {
      timer = setTimeout(tick, intervalMs).unref();
    }
  }
  timer = setTimeout(tick, 12_000).unref();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
