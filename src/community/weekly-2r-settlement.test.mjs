import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const temporary = mkdtempSync(join(tmpdir(), 'nugaom-2r-'));
process.env.DATABASE_PATH = join(temporary, 'fixture.sqlite');
process.env.STORAGE_PROVIDER = 'sqlite';
process.env.SESSION_SECRET = '2r-fixture-session-signing-secret';
const { storage } = await import('../storage/database.mjs');
const { sqliteDatabase } = await import('../storage/sqlite.mjs');
const { evaluateWeekly2R, settleWeekly2R } = await import('./weekly-2r-settlement.mjs');
const { claimPlazaReward, submitWeekly2RPlan, getWeekly2RAccuracy, getWeekly2RLeaderboard } = await import('./economy.mjs');
const { weekly2RSlots } = await import('./weekly-2r-calendar.mjs');
const { mutateTradeIdeas } = await import('./ideas.mjs');
const { createSession } = await import('../membership/store.mjs');
const { GET } = await import('../app/api/community/weekly-2r/route.js');

test.after(() => { sqliteDatabase().close(); rmSync(temporary, { recursive: true, force: true }); });

const started = Date.parse('2026-11-25T03:05:00Z');
const now = Date.parse('2026-11-25T05:00:00Z');
const bar = (minutes, open, high, low, volume = 100) => ({
  time: Date.parse('2026-11-25T03:00:00Z') / 1000 + minutes * 60,
  open, high, low, close: open, volume,
});
const before = bar(0, 100, 120, 80);
const neutral = bar(75, 103, 104, 102);
const plan = { created_at: new Date(started).toISOString(), direction: 'LONG', entry_price: 100, stop_loss: 95, target_price: 110 };
const asset = { id: 'thai', symbol: 'PTT' };
const series = bars => ({ source: 'fixture', bars });
const decide = (order, bars, clock = now) => evaluateWeekly2R(order, series(bars), clock, asset);

test('2R requires a post-submission entry and a closed, delayed, traded candle', () => {
  const candles = [before, bar(15, 105, 111, 104), bar(30, 100, 101, 99), bar(45, 108, 111, 107, 0)];
  assert.deepEqual(decide(plan, candles, Date.parse('2026-11-25T04:15:00Z')), { state: null });
  const at = Date.parse('2026-11-25T04:15:00Z');
  const later = [...candles, bar(60, 108, 111, 107)];
  assert.equal(decide(plan, later, at + 14 * 60_000).status, undefined);
  const result = decide(plan, later);
  assert.equal(result.status, 'hit_tp');
  assert.equal(result.at, at);
  assert.equal(result.evidence.entryTime, candles[2].time);
  assert.equal(result.evidence.decisionTime, later.at(-1).time);
  assert.deepEqual(result.evidence.bars, later.slice(1));
});

test('2R handles shorts and resolves same-candle target and stop at the stop', () => {
  const short = { ...plan, direction: 'SHORT', stop_loss: 105, target_price: 90 };
  const entry = bar(15, 100, 102, 98);
  const both = bar(30, 100, 106, 88);
  assert.equal(decide(plan, [entry, bar(30, 100, 111, 93)]).status, 'hit_sl');
  assert.equal(decide(short, [entry, both]).status, 'hit_sl');
  assert.equal(decide(short, [entry, bar(30, 92, 93, 89)]).status, 'hit_tp');
  assert.deepEqual(decide(plan, [bar(15, 105, 111, 100)], Date.parse('2026-11-25T03:45:00Z')), { state: null });
});

test('a missing, invalid or duplicate stop candle blocks a later target until the data is repaired', () => {
  const entry = bar(15, 100, 102, 98);
  const stop = bar(30, 100, 101, 94);
  const target = bar(45, 107, 111, 106);
  assert.deepEqual(decide(plan, [before, entry, target, neutral]), { state: 'missing' });
  assert.deepEqual(decide(plan, [entry, stop, stop, target]), { state: 'missing' });
  assert.deepEqual(decide(plan, [entry, { ...stop, volume: -1 }, target]), { state: 'missing' });
  assert.equal(decide(plan, [before, entry, stop, target]).status, 'hit_sl');
  assert.deepEqual(decide(plan, [bar(30, 100, 101, 98), target]), { state: 'missing' });
});

test('calendar uses SET lunch, a TFEX Friday night session, and US holidays and early close', () => {
  const slots = (market, symbol, from, through) =>
    Array.from(weekly2RSlots({ id: market, symbol }, Date.parse(from), Date.parse(through)), time => new Date(time).toISOString());
  assert.deepEqual(slots('thai', 'PTT', '2026-11-27T12:15:00+07:00', '2026-11-27T14:00:00+07:00'),
    ['2026-11-27T05:15:00.000Z', '2026-11-27T06:45:00.000Z']);
  assert.deepEqual(slots('tfex', 'GOZ26', '2026-11-28T02:30:00+07:00', '2026-11-28T08:30:00+07:00'),
    ['2026-11-27T19:30:00.000Z', '2026-11-27T19:45:00.000Z']);
  assert.deepEqual(slots('us', 'AAPL', '2026-11-26T00:00:00-05:00', '2026-11-27T13:30:00-05:00').length, 14);
  assert.deepEqual(slots('us', 'AAPL', '2027-07-06T09:30:00-04:00', '2027-07-06T10:00:00-04:00'),
    ['2027-07-06T13:30:00.000Z', '2027-07-06T13:45:00.000Z']);
});

test('2R resolves registered plans only, saves evidence and gives one reward across concurrent jobs', async () => {
  const member = { id: '2r-fixture', line_id: 'U2rFixture', display_name: '2R Fixture' };
  const timestamp = new Date(started).toISOString();
  await storage.run(`INSERT INTO members(id,line_id,display_name,trial_ends_at,created_at,updated_at)
    VALUES(?,?,?,?,?,?)`, member.id, member.line_id, member.display_name, new Date(Date.now() + 86_400_000).toISOString(), timestamp, timestamp);
  const order = { market: 'thai', symbol: 'PTT', direction: 'LONG', entryPrice: 100, stopLoss: 95, targetPrice: 110 };
  await assert.rejects(submitWeekly2RPlan(member, { ...order, targetPrice: 109.99 }), /RR_BELOW_2R/);
  const first = await submitWeekly2RPlan(member, order);
  const second = await submitWeekly2RPlan(member, order);
  const rejected = await submitWeekly2RPlan(member, { ...order, stopLoss: 96, targetPrice: 110 });
  const ordinary = await mutateTradeIdeas(member, { ...order, action: 'create-idea',
    operationId: '4d5554ca-10b9-470a-9a67-0163913033b2', roomId: 'thai', title: 'Ordinary idea', thesis: 'Ordinary fixture' });
  for (const [index, id] of [first.ideaId, second.ideaId, rejected.ideaId, ordinary.ideaId].entries()) {
    await storage.run('UPDATE community_trade_ideas SET created_at=? WHERE id=?', new Date(started + index).toISOString(), id);
  }
  await assert.rejects(mutateTradeIdeas(member, {
    action: 'update-idea-status', ideaId: first.ideaId, status: 'hit_tp',
  }), /WEEKLY_2R_STATUS_AUTOMATIC/);

  const outage = await settleWeekly2R({ now: now - 1, daily: false, readSeries: async () => { throw Error('fixture outage'); } });
  assert.equal(outage.unavailable, 1);
  assert.equal(outage.settled, 0);
  assert.equal((await storage.first('SELECT data_state FROM community_weekly_2r_plans WHERE idea_id=?', first.ideaId)).data_state, 'missing');

  const candles = [bar(15, 100, 102, 97), bar(30, 100, 102, 95.5), bar(45, 105, 110, 101)];
  const readSeries = async instrument => {
    assert.equal(instrument.symbol, 'PTT');
    return series(candles);
  };
  await Promise.all([settleWeekly2R({ now, daily: false, readSeries }), settleWeekly2R({ now, daily: false, readSeries })]);
  const status = async id => (await storage.first('SELECT status FROM community_trade_ideas WHERE id=?', id)).status;
  assert.equal(await status(first.ideaId), 'hit_tp');
  assert.equal(await status(second.ideaId), 'hit_tp');
  assert.equal(await status(rejected.ideaId), 'hit_sl');
  assert.equal(await status(ordinary.ideaId), 'active');
  const evidence = JSON.parse((await storage.first('SELECT evidence_json FROM community_weekly_2r_plans WHERE idea_id=?', first.ideaId)).evidence_json);
  assert.deepEqual(evidence.bars, candles);
  const proofUrl = `http://localhost/api/community/weekly-2r?idea=${first.ideaId}`;
  assert.equal((await GET(new Request(proofUrl))).status, 401);
  const { value } = await createSession(member.id);
  const proof = () => GET(new Request(proofUrl, { headers: { Cookie: `nugaom_session=${value}` } }));
  const response = await proof();
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).bars, candles);
  await storage.run('UPDATE community_trade_ideas SET hidden=1 WHERE id=?', first.ideaId);
  assert.equal((await proof()).status, 404);
  await storage.run('UPDATE community_trade_ideas SET hidden=0 WHERE id=?', first.ideaId);
  assert.equal((await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?', member.id)).balance, 100);
  assert.equal((await storage.first('SELECT balance FROM ai_credit_accounts WHERE member_id=?', member.id)).balance, 2);
  assert.equal((await storage.first('SELECT COUNT(*) AS n FROM ai_credit_events WHERE member_id=?', member.id)).n, 1);
  assert.deepEqual((await getWeekly2RAccuracy(now)).rows, []);
  await assert.rejects(claimPlazaReward(member, 'weekly_tp_bonus', now), /INVALID_REWARD/);
});

test('weekly accuracy uses verified results, one result per symbol, and a three-symbol minimum', async () => {
  const memberId = '2r-fixture';
  const onMonday = Date.parse('2026-11-22T17:00:00Z'); // 00:00 in Bangkok.
  const evidence = JSON.stringify({ source: 'fixture', bars: [bar(15, 100, 110, 99)] });
  const fixtures = [
    ['scored-loss', 'KBANK', 'hit_sl', onMonday, evidence],
    ['later-duplicate-win', 'KBANK', 'hit_tp', onMonday + 60_000, evidence],
    ['scored-win', 'AOT', 'hit_tp', onMonday, evidence],
    ['legacy-unverified', 'CPALL', 'hit_tp', onMonday, null],
    ['before-this-week', 'DELTA', 'hit_tp', onMonday - 1, evidence],
    ['expired', 'BDMS', 'closed', onMonday, evidence],
  ];
  for (const [id, symbol, status, at, proof] of fixtures) {
    const submitted = new Date(at - 86_400_000 + (id === 'later-duplicate-win' ? 1000 : 0)).toISOString();
    await storage.batch([
      {
        sql: `INSERT INTO community_trade_ideas
          (id,room_id,author_id,market,symbol,direction,timeframe,entry_price,stop_loss,target_price,title,thesis,status,created_at,updated_at)
          VALUES(?,'thai',?,'thai',?,'LONG','1d',100,95,110,'2R fixture','2R fixture',?,?,?)`,
        params: [id, memberId, symbol, status, submitted, submitted],
      },
      {
        sql: 'INSERT INTO community_weekly_2r_plans(idea_id,result,result_ms,evidence_json) VALUES(?,?,?,?)',
        params: [id, status, at, proof],
      },
    ]);
  }
  assert.deepEqual((await getWeekly2RAccuracy(now)).rows, [{ name: '2R Fixture', wins: 2, decided: 3 }]);
});

test('daily mode waits for the next Bangkok data round and expiry without coverage stays unverified', async () => {
  const order = { market: 'thai', symbol: 'PTTEP', direction: 'LONG', entryPrice: 100, stopLoss: 95, targetPrice: 110 };
  const { ideaId } = await submitWeekly2RPlan({ id: '2r-fixture' }, order);
  await storage.run('UPDATE community_trade_ideas SET created_at=? WHERE id=?', new Date(started).toISOString(), ideaId);
  let requests = 0;
  const readSeries = async () => { requests++; return series([]); };
  const afternoon = Date.parse('2026-11-25T10:00:00Z');
  await settleWeekly2R({ now: afternoon, daily: true, readSeries });
  assert.equal(requests, 0);
  const nextMorning = Date.parse('2026-11-26T00:05:00Z');
  await settleWeekly2R({ now: nextMorning, daily: true, readSeries });
  await settleWeekly2R({ now: nextMorning + 300_000, daily: true, readSeries });
  assert.equal(requests, 1);
  const afterBackfill = Date.parse('2026-12-10T00:05:00Z');
  await settleWeekly2R({ now: afterBackfill, daily: true, readSeries });
  const row = await storage.first('SELECT result,data_state,evidence_json FROM community_weekly_2r_plans WHERE idea_id=?', ideaId);
  assert.deepEqual({ ...row }, { result: 'closed', data_state: 'unverified', evidence_json: null });
  const plans = await getWeekly2RLeaderboard(afterBackfill, { authorId: '2r-fixture' });
  assert.equal(plans.find(item => item.id === ideaId)?.dataState, 'unverified');
});
