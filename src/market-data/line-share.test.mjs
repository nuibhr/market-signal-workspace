import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPlaybookLineSummary, formatProLineTradePlan, formatPersonalTradePlan } from './line-share.mjs';
import { computeLotAwareSizing, readSizingProfile, saveSizingProfile } from './sizing-profile.mjs';

test('formatProLineTradePlan formats clean LINE group output without exposing private budget', () => {
  const out = formatProLineTradePlan({
    market: 'thai',
    symbol: 'PTT',
    name: 'PTT Public Co.',
    section: 'SET100',
    price: 37.9,
    changePct: 1.2,
    entry: 37.5,
    stopLoss: 35.25,
    tp1: 42.0,
    tp2: 44.25,
    stage: 2,
    score: 7,
    rvol: 1.8,
    smcTags: ['BOS ขาขึ้น', 'ย่อรับ Bullish OB'],
    criteriaPassed: ['ราคา > EMA50/150/200', 'RS ชนะ SET'],
  });
  assert.match(out, /PTT · SET/);
  assert.match(out, /BOS ขาขึ้น/);
  assert.match(out, /-6\.0%/);
  assert.match(out, /\+12\.0%/);
  assert.match(out, /https:\/\/nugaom\.io\/thai\?symbol=PTT#chart-panel/);
  assert.ok(!out.includes('งบลงทุน'));
});

test('formatPersonalTradePlan and formatPlaybookLineSummary format readable summaries', () => {
  const personal = formatPersonalTradePlan({
    market: 'thai',
    symbol: 'CPALL',
    price: 62,
    entry: 61.5,
    stopLoss: 58.5,
    tp1: 67.5,
    units: 300,
    capitalThb: 18450,
    riskThb: 900,
    tp1Thb: 1800,
  });
  assert.match(personal, /300 หุ้น/);
  assert.match(personal, /18,450/);

  const pb = formatPlaybookLineSummary({
    market: 'thai',
    roundLabel: 'รอบเช้า 09:30 น.',
    picks: [{ symbol: 'PTT', status: 'TARGET', changePct: 4.5, entry: 36, tp1: 40, sl: 34 }],
    postId: 'post-1',
  });
  assert.match(pb, /#PTT \[ถึงเป้า 🎯\]/);
  assert.match(pb, /https:\/\/nugaom\.io\/playbook\?market=thai&post=post-1/);
});

test('sizing profile persists preferences and lot-aware sizing warns cleanly when Thai board lot yields 0', () => {
  const map = new Map();
  const storage = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  saveSizingProfile({ mode: 'risk', portfolioThb: 50000, riskPct: 1 }, storage);
  assert.equal(readSizingProfile(storage).portfolioThb, 50000);

  const smallPortHighPrice = computeLotAwareSizing({
    market: 'thai',
    entry: 250,
    stopLoss: 235,
    mode: 'risk',
    portfolioThb: 50000,
    riskPct: 1,
  });
  assert.equal(smallPortHighPrice.units, 0);
  assert.ok(smallPortHighPrice.lotWarning && smallPortHighPrice.lotWarning.includes('100 หุ้นใช้เงินขั้นต่ำ'));

  const valid = computeLotAwareSizing({
    market: 'thai',
    entry: 30,
    stopLoss: 28.5,
    mode: 'risk',
    portfolioThb: 100000,
    riskPct: 1.5,
  });
  assert.equal(valid.units, 1000);
  assert.ok(valid.splitPlan && valid.splitPlan.tranche1Units === 500);
});
