import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { closeStorage } from '../storage/database.mjs';
import {
  createTfexPriceAlert,
  deleteTfexPriceAlert,
  detectTfexZoneAlerts,
  escHtml,
  formatTfexDailyPlaybookForTelegram,
  getTfexTelegramPrefs,
  listTfexAlertEvents,
  listTfexPriceAlerts,
  resetTfexTelegramAlertsSchemaCache,
  runTfexTelegramMonitorTick,
  saveTfexTelegramPrefs,
  sendTfexPlaybookToTelegramNow,
  validateTfexTelegramPrefs,
} from './telegram-alerts.mjs';

const temp = mkdtempSync(path.join(os.tmpdir(), 'tfex-tg-alerts-'));
process.env.STORAGE_PROVIDER = 'sqlite';
process.env.DATABASE_PATH = path.join(temp, 'db.sqlite');
after(async () => {
  resetTfexTelegramAlertsSchemaCache();
  await closeStorage();
  rmSync(temp, { recursive: true, force: true });
});

function makeMockSnapshot(root, price) {
  const symbol = `${root}Z26`;
  const decimals = ['SVF', 'USD'].includes(root) ? 2 : 1;
  return {
    contract: { root, symbol, name: `${root} Futures`, decimals, tickSize: decimals === 2 ? 0.01 : 0.1, priceUnit: 'จุด' },
    quote: { price, change: 4.5, changePercent: 0.45 },
    source: 'Live Test Feed',
    dailyPlaybook: {
      root,
      symbol,
      dateLabel: '4 ธ.ค. 69',
      source: 'Live Test Feed',
      price,
      change: 4.5,
      changePct: 0.45,
      decimals,
      unit: 'จุด',
      regime: 'BULL',
      headline: `${symbol} ยืนเหนือโซนรับได้`,
      subheadline: 'เน้นย่อรับ ไม่ไล่ใกล้ต้าน',
      keyLevels: {
        support1: [994, 996],
        support2: [990, 992],
        pullback: [998, 1001],
        resistance: [1010, 1013],
        r2Target: 1018,
        longCut: 993.5,
        shortCut: 1013.5,
      },
      tactical: {
        mainPlan: 'เน้นย่อรับโซน 998–1001',
        waitAndSee: 'ไม่ไล่ Long ใกล้แนวต้าน 1010–1013',
        bullishPlan: 'Long แถว 998–1001 | เป้า 1010 / 1013 | Cut < 993.5',
        bearishPlan: 'Short เมื่อเด้งไม่ผ่าน 1010–1013 | Cut > 1013.5',
      },
      shortSummary: 'ฝั่งขึ้นได้เปรียบตราบที่ยืนเหนือ 998',
    },
  };
}

test('TFEX Telegram preferences validate all 4 products with zero LINE field', async () => {
  assert.equal(validateTfexTelegramPrefs({ web: true, telegram: true, roots: ['S50', 'GO', 'SVF', 'USD'], events: ['DAILY_BRIEF'] }) !== null, true);
  assert.equal(validateTfexTelegramPrefs({ web: true, telegram: true, roots: ['BAD'], events: ['DAILY_BRIEF'] }), null);

  const memberId = 'member-tg-1';
  const saved = await saveTfexTelegramPrefs(memberId, {
    web: true,
    telegram: true,
    roots: ['S50', 'SVF', 'USD'],
    events: ['DAILY_BRIEF', 'PULLBACK_ZONE', 'CUSTOM_PRICE'],
  }, 1700000000);
  assert.deepEqual(saved.preferences.roots, ['S50', 'SVF', 'USD']);
  const loaded = await getTfexTelegramPrefs(memberId);
  assert.deepEqual(loaded.preferences.roots, ['S50', 'SVF', 'USD']);
  assert.equal(loaded.preferences.telegram, true);
});

test('Telegram HTML formatter escapes < and > safely (no broken HTML on Cut < price)', () => {
  assert.equal(escHtml('Cut < 993.5 & > 1013.5'), 'Cut &lt; 993.5 &amp; &gt; 1013.5');
  const html = formatTfexDailyPlaybookForTelegram(makeMockSnapshot('S50', 1000).dailyPlaybook);
  assert.match(html, /Cut &lt; 993\.5/);
  assert.match(html, /Cut &gt; 1013\.5/);
  assert.doesNotMatch(html, /LINE/);
});

test('detectTfexZoneAlerts identifies pullback, resistance, breakout and breakdown accurately', () => {
  assert.equal(detectTfexZoneAlerts(makeMockSnapshot('S50', 999.5).dailyPlaybook)[0]?.kind, 'PULLBACK_ZONE');
  assert.equal(detectTfexZoneAlerts(makeMockSnapshot('S50', 1011.5).dailyPlaybook)[0]?.kind, 'RESISTANCE_TEST');
  assert.equal(detectTfexZoneAlerts(makeMockSnapshot('S50', 1015.0).dailyPlaybook)[0]?.kind, 'BREAKOUT_UP');
  assert.equal(detectTfexZoneAlerts(makeMockSnapshot('S50', 993.0).dailyPlaybook)[0]?.kind, 'BREAKDOWN_CUT');
  assert.equal(detectTfexZoneAlerts(makeMockSnapshot('S50', 1005.0).dailyPlaybook).length, 0);
});

test('monitor tick sends scheduled daily brief, zone alert, and custom price alert with strict dedupe', async () => {
  const memberId = 'member-tg-2';
  const created = await createTfexPriceAlert(memberId, {
    root: 'S50',
    direction: 'ABOVE',
    targetPrice: 999.0,
    note: 'ลุ้นเบรก',
  }, 1700000000);
  assert.equal(created.status, 'ACTIVE');

  // Create + delete one extra alert to verify delete
  const toDelete = await createTfexPriceAlert(memberId, { root: 'GO', direction: 'BELOW', targetPrice: 3600 }, 1700000001);
  assert.equal(await deleteTfexPriceAlert(memberId, toDelete.id), true);

  // Pick a Friday 09:45 BKK (02:45 UTC) -> inside BOTH morning_0930 brief window (09:25-09:50) AND active morning session!
  const friMorningMs = Date.parse('2026-12-04T02:45:00Z');
  const sentMessages = [];
  const env = { TELEGRAM_BOT_TOKEN: 'test-token', TELEGRAM_CHAT_ID: '-100123456', APP_ORIGIN: 'https://nugaom.io' };

  const first = await runTfexTelegramMonitorTick({
    env,
    nowMs: friMorningMs,
    loadSnapshot: async (root) => makeMockSnapshot(root, root === 'S50' ? 999.5 : 1005.0),
    sendTelegram: async (msg) => {
      sentMessages.push(msg);
      return { success: true, messageId: sentMessages.length };
    },
  });

  // S50 + GO morning briefs = 2, S50 PULLBACK_ZONE = 1, S50 custom alert >= 999.0 = 1 -> 4 total!
  assert.equal(first.briefsSent, 2);
  assert.equal(first.zoneAlerts, 1);
  assert.equal(first.customAlerts, 1);
  assert.equal(first.telegramSent, 4);
  assert.equal(sentMessages.length, 4);

  // Running the exact same tick again must NOT double-send anything!
  const second = await runTfexTelegramMonitorTick({
    env,
    nowMs: friMorningMs + 30_000,
    loadSnapshot: async (root) => makeMockSnapshot(root, root === 'S50' ? 999.5 : 1005.0),
    sendTelegram: async () => {
      throw new Error('Must not send duplicate Telegram message');
    },
  });
  assert.equal(second.briefsSent, 0);
  assert.equal(second.zoneAlerts, 0);
  assert.equal(second.customAlerts, 0);

  const alertsAfter = await listTfexPriceAlerts(memberId, Math.floor(friMorningMs / 1000));
  assert.equal(alertsAfter.find((a) => a.id === created.id)?.status, 'TRIGGERED');

  const events = await listTfexAlertEvents({ memberId, nowSec: Math.floor(friMorningMs / 1000) });
  assert.equal(events.length, 4);
  assert.equal(events.every((e) => e.telegramSent === true), true);

  // Manual send now + anti-double-click throttle
  const manual1 = await sendTfexPlaybookToTelegramNow({
    root: 'USD',
    env,
    nowMs: friMorningMs + 60_000,
    loadSnapshot: async (root) => makeMockSnapshot(root, 34.1),
    sendTelegram: async (msg) => {
      sentMessages.push(msg);
      return { success: true, messageId: sentMessages.length };
    },
  });
  assert.equal(manual1.sent, true);
  assert.equal(manual1.throttled, false);

  const manual2 = await sendTfexPlaybookToTelegramNow({
    root: 'USD',
    env,
    nowMs: friMorningMs + 65_000,
    loadSnapshot: async (root) => makeMockSnapshot(root, 34.1),
    sendTelegram: async () => {
      throw new Error('Should be throttled');
    },
  });
  assert.equal(manual2.throttled, true);
});
