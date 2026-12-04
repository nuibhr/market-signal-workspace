import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COST_MODES,
  QUANT_STYLES,
  getMarketStrategySpec,
  normalizeQuantStyle,
  runQuantBacktest,
} from './quant-strategies.mjs';
import { formatQuantBacktestForLine } from './quant-share.mjs';

function makeSyntheticUptrendBars(count = 240, basePrice = 20, seed = 1) {
  const bars = [];
  let price = basePrice;
  const startMs = Date.UTC(2025, 4, 21);
  for (let i = 0; i < count; i++) {
    const dayStr = new Date(startMs + i * 86400 * 1000).toISOString().slice(0, 10);
    // Steady Stage-2 uptrend with periodic 10D pullback sweeps that rebound cleanly
    const cycle = i % 22;
    let pctMove = 0.0045;
    if (cycle >= 11 && cycle <= 14) pctMove = -0.011;
    else if (cycle === 15) pctMove = 0.014;
    else if (cycle === 16) pctMove = 0.022;
    else if (cycle === 17) pctMove = 0.018;
    const jitter = (((i * 17 + seed * 31) % 7) - 3) * 0.0005;
    const open = price;
    const close = Number((open * (1 + pctMove + jitter)).toFixed(3));
    const low = Number((Math.min(open, close) * (cycle === 15 ? 0.968 : 0.991)).toFixed(3));
    const high = Number((Math.max(open, close) * 1.012).toFixed(3));
    const volume = cycle === 15 || cycle === 16 ? 1800000 : 950000;
    bars.push({ date: dayStr, open, high, low, close, volume });
    price = close;
  }
  return bars;
}

test('normalizeQuantStyle maps modern and legacy aliases cleanly', () => {
  assert.equal(normalizeQuantStyle('swing'), 'swing');
  assert.equal(normalizeQuantStyle('holder'), 'holder');
  assert.equal(normalizeQuantStyle('smc_sweep'), 'smc_sweep');
  assert.equal(normalizeQuantStyle('balanced'), 'swing');
  assert.equal(normalizeQuantStyle('pullback'), 'swing');
  assert.equal(normalizeQuantStyle('momentum'), 'holder');
  assert.equal(normalizeQuantStyle('smc'), 'smc_sweep');
  assert.equal(normalizeQuantStyle('unknown'), 'swing');
  assert.equal(COST_MODES.real.roundTrip, 0.001);
  assert.equal(COST_MODES.stress.roundTrip, 0.0025);
  assert.ok(QUANT_STYLES.swing && QUANT_STYLES.holder && QUANT_STYLES.smc_sweep);
});

test('getMarketStrategySpec exposes tailored Thai, DR, and US formulas across styles', () => {
  for (const market of ['thai', 'dr', 'us']) {
    for (const style of ['swing', 'holder', 'smc_sweep']) {
      const spec = getMarketStrategySpec(market, style);
      assert.ok(spec.strategy && spec.strategyNote && spec.styleTag, `missing spec fields for ${market}/${style}`);
      assert.equal(typeof spec.entry, 'function');
    }
  }
});

test('runQuantBacktest computes full 9-metric institutional scorecard with strict cost stress comparison', () => {
  const rows = Array.from({ length: 12 }, (_, idx) => ({
    symbol: `SYN${idx + 1}`,
    bars: makeSyntheticUptrendBars(240, 20 + idx * 2, idx + 1),
  }));

  const realRes = runQuantBacktest(rows, 'thai', { strategy: 'swing', costMode: 'real' });
  const stressRes = runQuantBacktest(rows, 'thai', { strategy: 'swing', costMode: 'stress' });

  assert.equal(realRes.basis, 'quant-causal-portfolio');
  assert.equal(realRes.costMode, 'real');
  assert.equal(realRes.costPct, 0.1);
  assert.equal(stressRes.costMode, 'stress');
  assert.equal(stressRes.costPct, 0.25);

  assert.ok(realRes.closed > 0, 'expected synthetic trades to trigger');
  assert.ok(Number.isFinite(realRes.winRate));
  assert.ok(Number.isFinite(realRes.cagrPct));
  assert.ok(Number.isFinite(realRes.netReturnPct));
  assert.ok(Number.isFinite(realRes.profitFactor));
  assert.ok(realRes.losses === 0 ? realRes.payoffRatio === null : Number.isFinite(realRes.payoffRatio));
  assert.ok(Number.isFinite(realRes.maxDrawdownPct));
  assert.ok(realRes.maxDrawdownPct === 0 ? realRes.calmarRatio === null : Number.isFinite(realRes.calmarRatio));
  assert.ok(Number.isFinite(realRes.maxConsecLosses));
  assert.ok(Number.isFinite(realRes.avgHoldDays));
  assert.ok(Array.isArray(realRes.portfolioCurve) && realRes.portfolioCurve.length >= 2);
  assert.ok(realRes.oos && Number.isFinite(realRes.oos.closed));

  // Stress test cost (0.25%) must strictly yield <= netReturnPct compared to real cost (0.10%)
  assert.ok(
    stressRes.netReturnPct <= realRes.netReturnPct,
    `expected stress return (${stressRes.netReturnPct}) <= real return (${realRes.netReturnPct})`,
  );
});

test('formatQuantBacktestForLine produces verifiable Thai LINE summary without banned slogans', () => {
  const text = formatQuantBacktestForLine({
    market: 'thai',
    appOrigin: 'https://nugaom.io',
    trackRecord: {
      strategyName: 'Leader Pullback + SMC Sweep',
      styleTag: '🔥 หุ้นซิ่ง · ทำรอบไว',
      closed: 65,
      wins: 45,
      losses: 20,
      winRate: 69.2,
      cagrPct: 23.3,
      profitFactor: 1.62,
      payoffRatio: 1.15,
      maxDrawdownPct: 8.1,
      calmarRatio: 2.86,
      maxConsecLosses: 4,
      avgHoldDays: 7.4,
      costPct: 0.1,
      symbols: 224,
      from: '2025-05-21',
      to: '2026-12-02',
      oos: { from: '2026-05-01', closed: 37, winRate: 73.0, profitFactor: 2.21, cagrPct: 38.5 },
    },
  });

  for (const snippet of ['69.2%', '+23.3%', '1.62', '8.1%', '2.86', '73.0%', '@noomnugaom', 'https://nugaom.io/backtest?market=thai']) {
    assert.ok(text.includes(snippet), `Missing expected snippet: ${snippet}`);
  }
  assert.ok(!/พากันไปเทรด|พากันไปTrade|ragnarok/i.test(text), 'Banned slogan leaked into LINE text');
});
