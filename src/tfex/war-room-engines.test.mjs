import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { closeStorage, storage } from '../storage/database.mjs';
import { buildTheoreticalSet50OptionsChain } from './options-pricing.mjs';
import { buildOptionsStrategyPayoff, buildPlaybookLegs, summarizeTfexPlans } from './engine.mjs';
import { createTfexPlan, getTfexWorkspace, syncTfexPlansWithLivePrices } from './store.mjs';
import { buildDailyTfexPlaybook } from '../tfex-intelligence/daily-playbook.mjs';

const temp = mkdtempSync(path.join(os.tmpdir(), 'tfex-warroom-tests-'));
process.env.STORAGE_PROVIDER = 'sqlite';
process.env.DATABASE_PATH = path.join(temp, 'db.sqlite');
after(async () => {
  await closeStorage();
  rmSync(temp, { recursive: true, force: true });
});

test('Black-Scholes SET50 Options Chain produces 7 strikes (25-pt grid) and all 7 strategies calculate POP%', () => {
  const chain = buildTheoreticalSet50OptionsChain({
    series: 'S50Z26',
    spotPrice: 998.5,
    bars: Array.from({ length: 40 }, (_, i) => ({
      time: 1700000000 + i * 900,
      open: 995 + Math.sin(i / 4) * 4,
      high: 998 + Math.sin(i / 4) * 4,
      low: 993 + Math.sin(i / 4) * 4,
      close: 996 + Math.sin(i / 4) * 4,
      volume: 1000,
    })),
  });
  assert.equal(chain.rows.length, 7);
  assert.equal(chain.atmStrike, 1000);
  assert.equal(chain.strikeStep, 25);
  assert.equal(chain.rows.every(r => r.callPrice > 0 && r.putPrice > 0 && r.callDelta > 0 && r.putDelta < 0), true);

  for (const id of ['bull-put-credit', 'bear-call-credit', 'iron-condor', 'bull-call', 'bear-put', 'long-straddle', 'protective-put']) {
    const strat = buildPlaybookLegs(id, chain.rows, chain.underlyingPrice);
    assert.ok(strat && strat.legs.length >= 1, `Strategy ${id} should build legs`);
    const payoff = buildOptionsStrategyPayoff({
      spotPrice: chain.underlyingPrice,
      legs: strat.legs,
      sigma: chain.sigma,
      dteDays: chain.dteDays,
    });
    assert.ok(Number.isFinite(payoff.popPct) && payoff.popPct > 1 && payoff.popPct < 99, `Strategy ${id} POP should be valid`);
    if (['bull-put-credit', 'bear-call-credit', 'iron-condor'].includes(id)) {
      assert.ok(payoff.netPremiumThb > 0, `${id} must receive net credit`);
      assert.ok(payoff.popPct >= 55, `${id} should carry high statistical POP (${payoff.popPct}%)`);
    }
  }
});

test('buildDailyTfexPlaybook includes matched 4-regime Futures strategy, TP1 lock-profit, and Options recommendation', () => {
  const bars15 = Array.from({ length: 42 }, (_, i) => ({
    time: 1700000000 + i * 900,
    open: 990 + i * 0.25,
    high: 992 + i * 0.25,
    low: 989 + i * 0.25,
    close: 991 + i * 0.25,
    volume: 1200,
  }));
  const pb = buildDailyTfexPlaybook({
    contract: { root: 'S50', symbol: 'S50Z26', name: 'SET50 Index Futures', decimals: 1, tickSize: 0.1, priceUnit: 'จุด' },
    quote: { price: 1001.5, change: 8.5, changePercent: 0.85 },
    frames: { '15m': bars15 },
    overlays: { EMA20: 998.5, EMA50: 994.0, VWAP: 999.0, ATR15: 2.5, R1: 1011.0, S1: 994.0 },
    bias: 'LONG',
    source: 'Live Test Feed',
  });
  assert.ok(pb.strategy);
  assert.ok(['VWAP_PULLBACK', 'ORB_RETEST', 'LIQUIDITY_SWEEP', 'BB_SQUEEZE'].includes(pb.strategy.id));
  assert.ok(pb.strategy.tp1Lock > pb.strategy.entryPrice);
  assert.ok(pb.strategy.tp2Runner > pb.strategy.tp1Lock);
  assert.ok(pb.strategy.stopLoss < pb.strategy.entryPrice);
  assert.equal(pb.strategy.recommendedOptionsId, 'bull-put-credit');
});

test('Auto Zone-Touch Tracker advances Trade Journal planned -> open -> closed WIN/LOSS and computes Win Rate & Profit Factor', async () => {
  const memberId = 'member-warroom-1';
  const nowIso = new Date().toISOString();
  await storage.run(
    `INSERT OR IGNORE INTO members(id, line_id, display_name, created_at, updated_at) VALUES(?,?,?,?,?)`,
    memberId,
    'U' + 'b'.repeat(32),
    'WarRoom Trader',
    nowIso,
    nowIso,
  );

  // Plan 1: LONG S50Z26 @ 1000, SL 995, TP 1008 -> will fill @ 1000 then WIN @ 1009!
  const winPlan = await createTfexPlan(memberId, {
    symbol: 'S50Z26',
    side: 'LONG',
    contracts: 2,
    entryPrice: 1000,
    stopLoss: 995,
    targetPrice: 1008,
    status: 'planned',
    strategyTag: 'VWAP_PULLBACK',
    notes: 'AI Scan Test WIN',
  });

  // Plan 2: SHORT GOZ26 @ 3700, SL 3710, TP 3685 -> will fill @ 3701 then SL CUT @ 3712!
  const lossPlan = await createTfexPlan(memberId, {
    symbol: 'GOZ26',
    side: 'SHORT',
    contracts: 1,
    entryPrice: 3700,
    stopLoss: 3710,
    targetPrice: 3685,
    status: 'planned',
    strategyTag: 'LIQUIDITY_SWEEP',
    notes: 'AI Scan Test LOSS',
  });

  // Tick 1: Prices touch entries -> both auto-open!
  const tick1 = await syncTfexPlansWithLivePrices({ S50Z26: 1000.2, GOZ26: 3701.0 }, { memberId });
  assert.equal(tick1.activated, 2);
  assert.equal(tick1.closedWin, 0);
  assert.equal(tick1.closedLoss, 0);

  // Tick 2: S50Z26 hits TP (1009 >= 1008) & GOZ26 hits SL (3712 >= 3710)!
  const tick2 = await syncTfexPlansWithLivePrices({ S50Z26: 1009.0, GOZ26: 3712.0 }, { memberId });
  assert.equal(tick2.closedWin, 1);
  assert.equal(tick2.closedLoss, 1);

  const ws = await getTfexWorkspace(memberId);
  const p1 = ws.plans.find(p => p.id === winPlan.id);
  const p2 = ws.plans.find(p => p.id === lossPlan.id);
  assert.equal(p1.status, 'closed');
  assert.ok(p1.realizedPnlThb > 0);
  assert.match(p1.notes, /Auto-TP WIN/);
  assert.equal(p2.status, 'closed');
  assert.ok(p2.realizedPnlThb < 0);
  assert.match(p2.notes, /Auto-SL CUT/);

  const summary = summarizeTfexPlans(ws.plans);
  assert.equal(summary.closedCount, 2);
  assert.equal(summary.winRatePct, 50);
  assert.ok(Number.isFinite(summary.profitFactor) && summary.profitFactor > 0);
  assert.ok(Number.isFinite(summary.expectancyThb));
});
