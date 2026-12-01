import { randomUUID } from 'node:crypto';
import { withBilling } from '../billing/store.mjs';
import { sendLinePushMessage } from '../notifications/broadcaster.mjs';
import { storage } from '../storage/database.mjs';
import { tfexEntitlements } from './entitlements.mjs';

export const ALERT_KINDS = ['ENTRY_TOUCHED', 'CONFIRMED', 'TP1', 'TP2', 'STOP_LOSS'];
const ROOTS = ['S50', 'GO'];
const DEFAULT = { web: true, line: false, roots: ROOTS, events: ALERT_KINDS };
export const ALERT_NAMES = {
  ENTRY_TOUCHED: 'ราคาแตะโซนเข้า', CONFIRMED: 'แท่งยืนยันเงื่อนไข',
  TP1: 'ราคาแตะเป้าแรก', TP2: 'ราคาแตะเป้าที่สอง', STOP_LOSS: 'ราคาแตะจุดตัดขาดทุน',
};
const included = (row, prefs) => prefs.roots.includes(row.root) && prefs.events.includes(row.kind);

export function lineDeliveryEnabled(env) {
  return env.TFEX_INTELLIGENCE_LINE_ENABLED === 'true' &&
    env.TFEX_INTELLIGENCE_LINE_PROVIDER_VERIFIED === 'true' && !!env.LINE_CHANNEL_ACCESS_TOKEN;
}

export function validatePreferences(input) {
  if (!input || typeof input.web !== 'boolean' || typeof input.line !== 'boolean' ||
      !Array.isArray(input.roots) || input.roots.length > ROOTS.length || input.roots.some(root => !ROOTS.includes(root)) ||
      !Array.isArray(input.events) || input.events.length > ALERT_KINDS.length || input.events.some(event => !ALERT_KINDS.includes(event))) return null;
  return { web: input.web, line: input.line, roots: [...new Set(input.roots)], events: [...new Set(input.events)] };
}

export async function getPreferences(memberId) {
  const row = await storage.first('SELECT payload,updated_at FROM tfex_intel_preferences WHERE member_id=?', memberId);
  return { preferences: row ? validatePreferences(JSON.parse(row.payload)) ?? DEFAULT : DEFAULT, updatedAt: row?.updated_at ?? null };
}

export async function savePreferences(memberId, value, now) {
  await storage.run(`INSERT INTO tfex_intel_preferences VALUES(?,?,?)
    ON CONFLICT(member_id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at`, memberId, JSON.stringify(value), now);
}

export async function webAlerts(memberId, now) {
  const settings = await getPreferences(memberId);
  if (!settings.preferences.web || !settings.preferences.roots.length || !settings.preferences.events.length) return { ...settings, events: [] };
  const events = await storage.all(`SELECT e.id,e.status AS kind,e.occurred_at AS at,s.root,s.symbol
    FROM tfex_intel_events e JOIN tfex_intel_signals s ON s.id=e.signal_id
    WHERE e.occurred_at>? AND e.status IN (SELECT value FROM json_each(?))
      AND s.root IN (SELECT value FROM json_each(?)) ORDER BY e.occurred_at DESC,e.ordinal DESC LIMIT 30`,
  now - 7 * 86400, JSON.stringify(settings.preferences.events), JSON.stringify(settings.preferences.roots));
  return { ...settings, events };
}

export async function deliverTfexAlerts({ env = process.env, now, send = sendLinePushMessage,
  hydrate = withBilling, entitlement = tfexEntitlements }) {
  if (!lineDeliveryEnabled(env)) return 0;
  // A read-only web event is the outbox source. New opt-ins never receive old events.
  const items = await storage.all(`SELECT m.*,p.payload,p.updated_at AS prefRevision,e.id AS eventId,e.status AS kind,s.root,s.symbol,a.retry_key
    FROM tfex_intel_events e JOIN tfex_intel_signals s ON s.id=e.signal_id
    JOIN tfex_intel_preferences p ON p.updated_at<=e.occurred_at AND json_extract(p.payload,'$.line')=1
    JOIN members m ON m.id=p.member_id
    LEFT JOIN tfex_intel_alerts a ON a.event_id=e.id AND a.member_id=m.id
    WHERE e.occurred_at>? AND e.occurred_at<=? AND e.status IN (SELECT value FROM json_each(?))
      AND e.status IN (SELECT value FROM json_each(p.payload,'$.events'))
      AND s.root IN (SELECT value FROM json_each(p.payload,'$.roots'))
      AND (a.status IS NULL OR (a.status IN ('RETRY','SENDING') AND a.claimed_at<=?))
      AND NOT EXISTS (SELECT 1 FROM tfex_intel_alerts previous WHERE previous.member_id=m.id AND previous.root=s.root
        AND previous.kind=e.status AND previous.event_id<>e.id AND previous.claimed_at>?)
    ORDER BY e.occurred_at,e.ordinal,m.id LIMIT 12`, now - 120, now, JSON.stringify(ALERT_KINDS), now - 45, now - 75);
  let sent = 0;
  await Promise.allSettled(items.map(async row => {
    if (!included(row, validatePreferences(JSON.parse(row.payload)) ?? DEFAULT) ||
        !/^U[a-f0-9]{32}$/i.test(row.line_id) || !entitlement(await hydrate(row)).alerts) return;
    const retryKey = row.retry_key ?? randomUUID();
    const claimed = await storage.run(`INSERT INTO tfex_intel_alerts
      SELECT ?,?,?,?,?,'SENDING',? WHERE EXISTS(
        SELECT 1 FROM tfex_intel_preferences WHERE member_id=? AND payload=? AND updated_at=?
      ) AND NOT EXISTS(
        SELECT 1 FROM tfex_intel_alerts WHERE member_id=? AND root=? AND kind=? AND event_id<>? AND claimed_at>?
      ) ON CONFLICT(event_id,member_id) DO UPDATE SET status='SENDING',claimed_at=excluded.claimed_at
        WHERE tfex_intel_alerts.status IN ('RETRY','SENDING') AND tfex_intel_alerts.retry_key=? AND tfex_intel_alerts.claimed_at<=?`,
    row.eventId, row.id, row.root, row.kind, retryKey, now, row.id, row.payload, row.prefRevision, row.id, row.root, row.kind, row.eventId, now - 75, retryKey, now - 45);
    if (!claimed.changes) return;
    let status = 'RETRY';
    try {
      const reply = await send({ channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN, to: row.line_id, retryKey,
        text: `NUGAOM TFEX · ${row.symbol}\n${ALERT_NAMES[row.kind]} ตามข้อมูลตลาด\nดูแผนและเวลาอ้างอิงที่ https://nugaom.io/tfex?view=intelligence&mode=market&product=${row.root}` });
      if (reply?.sent) { status = 'SENT'; sent++; }
    } catch (error) {
      if (error?.status >= 400 && error.status < 500 && error.status !== 429) status = 'REJECTED';
    }
    await storage.run('UPDATE tfex_intel_alerts SET status=? WHERE event_id=? AND member_id=? AND claimed_at=?', status, row.eventId, row.id, now);
  }));
  return sent;
}
