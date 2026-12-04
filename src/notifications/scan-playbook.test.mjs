import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'scan-playbook-test-'));
process.env.DATABASE_PATH = join(dir, 'fixture.sqlite');

const { sharedDatabase } = await import('../storage/sqlite.mjs');
const { formatTelegramStockOrbSignalMessage } = await import('./broadcaster.mjs');
const { broadcastMarketScanPlaybook, extractPlaybookPicks } = await import('./scan-playbook.mjs');
const { telegramHistory } = await import('./history.mjs');

test.after(() => {
  sharedDatabase().close();
  rmSync(dir, { recursive: true, force: true });
});

test('extractPlaybookPicks normalizes plans for thai, dr, and us scan payloads', () => {
  const thaiPicks = extractPlaybookPicks('thai', {
    rows: [{ symbol: 'WHAUP', price: 7.2, stage: 2, score: 7, plan: { entry: 7.2, minimumTarget: 7.96, stopLoss: 6.82 } }],
  });
  assert.deepEqual(thaiPicks, [{ symbol: 'WHAUP', instrumentId: 'SET100:WHAUP', referencePrice: 7.2, referenceAt: null, referenceSource: null, entry: 7.2, tp1: 7.96, sl: 6.82, note: 'Stage 2 · คะแนน 7/8' }]);

  const drPicks = extractPlaybookPicks('dr', {
    scoredDRs: [{ symbol: 'PANW80', currentPrice: 11.95, scored: { entry: 11.95, tp1: 13.04, sl: 10.99, totalScore: 14 } }],
  });
  assert.deepEqual(drPicks, [{ symbol: 'PANW80', instrumentId: 'DR80:PANW80', referencePrice: 11.95, referenceAt: null, referenceSource: null, entry: 11.95, tp1: 13.04, sl: 10.99, note: 'DR Score 14/14' }]);

  const usPicks = extractPlaybookPicks('us', {
    rows: [{ symbol: 'NVDA', price: 145.98, entry: 146, tp1: 162, stopLoss: 138, stage: 2, rsRating: 88 }],
  });
  assert.deepEqual(usPicks, [{ symbol: 'NVDA', instrumentId: 'US_STOCKS:NVDA', referencePrice: 145.98, referenceAt: null, referenceSource: null, entry: 146, tp1: 162, sl: 138, note: 'Stage 2 · RS 88' }]);
});

test('broadcastMarketScanPlaybook sends formatted playbooks for thai, dr, us and deduplicates same round', async () => {
  const dispatches = [];
  const fakeSend = async (payload) => {
    dispatches.push(payload);
    return { messageId: 1000 + dispatches.length };
  };
  const env = { TELEGRAM_BOT_TOKEN: 'bot-fixture', TELEGRAM_CHAT_ID: '-100999', APP_ORIGIN: 'http://localhost:3000' };
  const now = Date.parse('2026-11-22T09:30:00+07:00');

  const rThai = await broadcastMarketScanPlaybook('thai', {
    round: 'morning_0930',
    compatPayload: { rows: [{ symbol: 'WHAUP', price: 7.2, stage: 2, score: 7, plan: { entry: 7.2, minimumTarget: 7.96, stopLoss: 6.82 } }] },
    env,
    send: fakeSend,
    now,
  });
  const rDr = await broadcastMarketScanPlaybook('dr', {
    round: 'morning_0930',
    compatPayload: { scoredDRs: [{ symbol: 'PANW80', currentPrice: 11.95, scored: { entry: 11.95, tp1: 13.04, sl: 10.99, totalScore: 14 } }] },
    env,
    send: fakeSend,
    now,
  });
  const rUs = await broadcastMarketScanPlaybook('us', {
    round: 'evening_1730',
    compatPayload: { rows: [{ symbol: 'COST', price: 1102.15, entry: 1102.15, tp1: 1291.98, stopLoss: 1041.09, stage: 2, rsRating: 91 }] },
    env,
    send: fakeSend,
    now,
  });

  assert.equal(rThai.sent, true);
  assert.equal(rDr.sent, true);
  assert.equal(rUs.sent, true);
  assert.equal(dispatches.length, 3);
  assert.match(dispatches[0].text, /โพยหุ้นไทย/);
  assert.match(dispatches[0].text, /#WHAUP/);
  assert.match(dispatches[0].text, /แผนใหม่/);
  assert.match(dispatches[0].text, /ติดตามผลโพยรอบนี้/);
  assert.match(dispatches[1].text, /โพย DR80 หุ้นโลก/);
  assert.match(dispatches[1].text, /#PANW80/);
  assert.match(dispatches[2].text, /โพยหุ้นอเมริกา/);
  assert.match(dispatches[2].text, /#COST/);
  assert.match(dispatches[2].text, /\$/);

  // Duplicate same day & round is skipped automatically
  const rDup = await broadcastMarketScanPlaybook('thai', {
    round: 'morning_0930',
    compatPayload: { rows: [{ symbol: 'WHAUP', price: 7.2, stage: 2, score: 7, plan: { entry: 7.2, minimumTarget: 7.96, stopLoss: 6.82 } }] },
    env,
    send: fakeSend,
    now,
  });
  assert.equal(rDup.sent, false);
  assert.equal(rDup.skippedDuplicate, true);
  assert.equal(dispatches.length, 3);

  const logs = await telegramHistory.list();
  assert.equal(logs.filter((l) => l.status === 'SENT').length, 3);
});

test('formatTelegramStockOrbSignalMessage formats US market signals with USD and /us path', () => {
  const msg = formatTelegramStockOrbSignalMessage({
    symbol: 'NVDA',
    market: 'us',
    eventType: 'ENTRY',
    price: 146,
    stopLoss: 138,
    targetPrice: 162,
  });
  assert.match(msg, /หุ้นอเมริกา/);
  assert.match(msg, /146\.00 USD/);
  assert.match(msg, /\/us\?symbol=NVDA/);
});

test('extractPlaybookPicks rotates distinct picks across morning, afternoon, and evening rounds', () => {
  const rows = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG', 'HHH'].map((symbol, i) => ({
    symbol,
    price: 10 + i,
    stage: 2,
    score: 8 - (i % 3),
    plan: { entry: 10 + i, minimumTarget: 12 + i, stopLoss: 9 + i },
  }));
  const morning = extractPlaybookPicks('thai', { rows }, 5, 'morning_0930').map((p) => p.symbol);
  const afternoon = extractPlaybookPicks('thai', { rows }, 5, 'afternoon_1330').map((p) => p.symbol);
  const evening = extractPlaybookPicks('thai', { rows }, 5, 'evening_1730').map((p) => p.symbol);
  assert.deepEqual(morning, ['AAA', 'BBB', 'CCC', 'DDD', 'EEE']);
  assert.deepEqual(afternoon, ['DDD', 'EEE', 'FFF', 'GGG', 'HHH']);
  assert.deepEqual(evening, ['FFF', 'GGG', 'HHH', 'AAA', 'BBB']);
});
