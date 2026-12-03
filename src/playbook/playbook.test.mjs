import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALL_ASSETS } from '../markets/catalog.mjs';
import { lineReturnPath } from '../membership/return-path.mjs';
import { playbookHref } from './links.mjs';
import { playbookReferencePrices } from './prices.mjs';
import { evaluatePlaybookPlan, trackPublishedPlaybooks } from './monitor.mjs';
import { playbookFeed, publishPlaybook } from './store.mjs';
import { broadcastMarketScanPlaybook } from '../notifications/scan-playbook.mjs';
import { telegramHistory } from '../notifications/history.mjs';
import { sharedDatabase } from '../storage/sqlite.mjs';

const dir = mkdtempSync(join(tmpdir(), 'playbook-test-'));
process.env.DATABASE_PATH = join(dir, 'fixture.sqlite');
test.after(() => {
  sharedDatabase().close();
  rmSync(dir, { recursive: true, force: true });
});

const date = time => Date.parse('2026-12-01T' + time + ':00+07:00');
const asset = ALL_ASSETS.find(a => a.id === 'thai' && a.symbol === 'PTT');
const waiting = { status: 'WAITING', published_ms: date('09:30'), expires_ms: date('09:30') + 7 * 86400_000,
  entry: 10, tp1: 12, sl: 9, tracking_json: '{}' };
const bar = (time, open, high, low, close) => ({ time: date(time) / 1000, open, high, low, close, volume: 20 });
const entryBar = bar('09:45', 10.4, 10.6, 9.95, 10.2);
const targetBar = bar('10:00', 10.2, 12.4, 10, 12.1);
const stopBar = bar('10:00', 10.2, 11, 8.8, 9);

test('only bars opened after publication and closed at least 15 minutes ago can enter or settle', () => {
  const beforePost = bar('09:15', 10, 12.2, 8, 12);
  assert.equal(evaluatePlaybookPlan(waiting, [beforePost, entryBar], asset, date('10:14')).status, 'WAITING');
  const entered = evaluatePlaybookPlan(waiting, [beforePost, entryBar], asset, date('10:15'));
  assert.equal(entered.status, 'ENTERED');
  assert.equal(entered.progress.enteredAt, date('10:00'));
  const resumed = { ...waiting, status: 'ENTERED', tracking_json: JSON.stringify(entered.progress) };
  assert.equal(evaluatePlaybookPlan(resumed, [targetBar], asset, date('10:29')).status, 'ENTERED');
  const reached = evaluatePlaybookPlan(resumed, [targetBar], asset, date('10:30'));
  assert.equal(reached.status, 'TARGET');
  assert.equal(reached.progress.latestPrice, 12.1);
  assert.equal(reached.progress.outcomeAt, date('10:15'));
  assert.equal(evaluatePlaybookPlan(resumed, [stopBar], asset, date('10:30')).status, 'STOP');
});

test('gaps block outcomes, and overlapping barriers in one bar require review', () => {
  const gap = evaluatePlaybookPlan(waiting, [targetBar], asset, date('10:30'));
  assert.equal(gap.status, 'WAITING');
  assert.equal(gap.progress.latestPrice, 12.1);
  assert.equal(gap.progress.dataState, 'GAP');
  assert.equal(gap.progress.cursor, undefined);
  const ambiguous = evaluatePlaybookPlan(waiting, [entryBar, bar('10:00', 10.2, 12.4, 8.5, 9.4)], asset, date('10:30'));
  assert.equal(ambiguous.status, 'REVIEW');
  const orderUnknown = evaluatePlaybookPlan(waiting, [bar('09:45', 10.4, 12.4, 9.8, 12)], asset, date('10:15'));
  assert.equal(orderUnknown.status, 'REVIEW');
});

const env = { TELEGRAM_BOT_TOKEN: 'fixture', TELEGRAM_CHAT_ID: '-100001', APP_ORIGIN: 'http://localhost:3000',
  SETTRADE_DISPLAY_RIGHTS_CONFIRMED: 'true' };
const evidence = { settrade: { status: 'CONFIRMED', markets: ['thai'], evidenceId: 'fixture',
  verifiedAt: '2026-11-30T00:00:00Z', validUntil: '2026-12-31T00:00:00Z' } };
const payload = (referencePrice = 9.5, tp1 = 12) => ({ rows: [{
  symbol: 'PTT', price: referencePrice, dataAsOf: '2026-11-30T09:40:00.000Z', source: 'settrade',
  plan: { entry: 10, minimumTarget: tp1, stopLoss: 9 },
}] });

test('the post prefers a newer eligible close and retains the original reference when price is unavailable', async () => {
  const [first, second] = await playbookReferencePrices('thai', [
    { ...payload().rows[0], instrumentId: asset.instrumentId, referencePrice: 9.5, referenceAt: '2026-11-30T09:40:00.000Z' },
    { symbol: 'AAV', instrumentId: ALL_ASSETS.find(a => a.symbol === 'AAV' && a.id === 'thai').instrumentId,
      referencePrice: 1.32, referenceAt: '2026-11-30T09:40:00.000Z' },
  ], { now: date('10:30'), evidence, env, read: async instrument => ({
    dataAsOf: new Date(date(instrument.symbol === 'PTT' ? '10:15' : '10:30')).toISOString(),
    source: 'settrade',
    bars: [{ close: instrument.symbol === 'PTT' ? 12.1 : 1.3 }],
  }) });
  assert.equal(first.referencePrice, 12.1);
  assert.equal(first.referenceFrame, '15m');
  assert.equal(second.referencePrice, 1.32);
  assert.equal(second.referenceFrame, undefined);
});

test('sent, carried and revised posts store their own reference and share exactly the original plan outcome', async () => {
  const morning = 'playbook:thai:morning_0930:2026-12-01';
  await telegramHistory.start({ id: 'playbook:thai:morning_0930:2026-11-30', actor: 'test', summary: 'Old delivery' });
  await telegramHistory.finish('playbook:thai:morning_0930:2026-11-30', 'SENT', 18);
  const sent = await broadcastMarketScanPlaybook('thai', {
    now: date('09:30'), compatPayload: payload(), env,
    send: async ({ text }) => {
      assert.match(text, /แผนใหม่/);
      assert.match(text, /อ้างอิง 9\.5/);
      assert.match(text, /ติดตามผลโพยรอบนี้/);
      const match = text.match(/href="([^"]+)"/);
      const href = new URL(match[1].replaceAll('&amp;', '&'));
      assert.equal(href.searchParams.get('post'), morning);
      assert.equal(lineReturnPath(playbookHref('thai', morning)), href.pathname + href.search);
      assert.deepEqual(await playbookFeed({ market: 'thai', limit: 5 }), []);
      return { messageId: 200, messageDate: date('09:30') / 1000 };
    },
  });
  assert.equal(sent.sent, true);
  await publishPlaybook(morning, 200, date('09:31'));
  const confirmed = await playbookFeed({ market: 'thai', post: morning, limit: 5 });
  assert.equal(confirmed[0].publishedAt, date('09:30'));
  assert.equal(confirmed[0].picks[0].referencePrice, 9.5);
  assert.equal(confirmed[0].picks[0].referenceAt, '2026-11-30T09:40:00.000Z');

  const carried = await broadcastMarketScanPlaybook('thai', {
    now: date('09:40'), round: 'afternoon_1330', compatPayload: payload(9.8), env,
    send: async ({ text }) => {
      assert.match(text, /เฝ้าต่อ/);
      return { messageId: 201, messageDate: date('09:40') / 1000 };
    },
  });
  assert.equal(carried.sent, true);
  const changed = await broadcastMarketScanPlaybook('thai', {
    now: date('09:41'), round: 'evening_1730', compatPayload: payload(9.8, 13), env,
    send: async ({ text }) => {
      assert.match(text, /แผนใหม่/);
      return { messageId: 202, messageDate: date('09:41') / 1000 };
    },
  });
  assert.equal(changed.sent, true);
  let reads = 0;
  const read = async () => { reads++; return { bars: [entryBar, targetBar] }; };
  await trackPublishedPlaybooks({ now: date('09:50'), env, evidence, read });
  assert.equal(reads, 0);
  await trackPublishedPlaybooks({ now: date('10:30'), env, evidence, read });
  assert.equal(reads, 1);
  const after = await playbookFeed({ market: 'thai', limit: 5 });
  assert.equal(after.length, 3);
  assert.deepEqual(after.map(p => [p.picks[0].kind, p.picks[0].status]), [['new','ENTERED'],['continued','TARGET'],['new','TARGET']]);
  assert.equal(after[1].picks[0].startedAt, date('09:30'));
  assert.equal(after[1].picks[0].referencePrice, 9.8);
  assert.equal(after[2].picks[0].referencePrice, 9.5);
  assert.ok(Math.abs(after[1].picks[0].changePct - (12.1 / 9.8 - 1) * 100) < 1e-10);
  assert.deepEqual(await playbookFeed({ market: 'dr', post: morning, limit: 5 }), []);
});

test('a failed send stays out of the tracking feed and leaves no new plan', async () => {
  const now = date('13:00') + 86400_000;
  const result = await broadcastMarketScanPlaybook('thai', {
    now, compatPayload: payload(9.6), env,
    send: async () => { throw Object.assign(Error('Rejected'), { details: { ok: false } }); },
  });
  const id = 'playbook:thai:morning_0930:2026-12-02';
  assert.equal(result.sent, false);
  assert.deepEqual(await playbookFeed({ market: 'thai', post: id, limit: 5 }), []);
  assert.equal(sharedDatabase().prepare('SELECT status FROM telegram_delivery_log WHERE id=?').get(id).status, 'FAILED');
  assert.equal(sharedDatabase().prepare('SELECT COUNT(*) AS count FROM market_playbook_plans WHERE post_id=?').get(id).count, 0);
});

test('share-proof summarizes real playbook outcomes, voice brief, and LINE copy without banned slogans', async () => {
  const { summarizePlaybookProof, formatPlaybookProofForLine, buildSentPlaybookSpeech } = await import('./share-proof.mjs');
  const samplePosts = [
    {
      id: 'playbook:thai:morning_0930:2026-12-03',
      round: 'morning_0930',
      publishedAt: date('09:30'),
      picks: [
        { symbol: 'SCCC', entry: 150, tp1: 162, sl: 145, referencePrice: 151, latestPrice: 162.5, changePct: 7.62, status: 'TARGET' },
        { symbol: 'BAY', entry: 24, tp1: 26, sl: 23, referencePrice: 24.2, latestPrice: 24.8, changePct: 2.48, status: 'ENTERED' },
      ],
    },
  ];
  const proof = summarizePlaybookProof(samplePosts);
  assert.equal(proof.targetCount, 1);
  assert.equal(proof.enteredCount, 1);
  assert.equal(proof.bestPick.symbol, 'SCCC');
  const lineMsg = formatPlaybookProofForLine({ market: 'thai', posts: samplePosts, mode: 'proof' });
  assert.ok(lineMsg.includes('SCCC'));
  assert.ok(lineMsg.includes('https://nugaom.io/playbook?market=thai'));
  assert.ok(lineMsg.includes('@noomnugaom'));
  assert.ok(!lineMsg.includes('พากันไปเทรด'));
  const speech = buildSentPlaybookSpeech({ market: 'thai', post: samplePosts[0] });
  assert.ok(speech.includes('SCCC') && speech.includes('BAY'));
});
