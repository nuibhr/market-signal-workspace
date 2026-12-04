import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDailyTfexPlaybook, formatTfexDailyPlaybookForLine } from './daily-playbook.mjs';

test('buildDailyTfexPlaybook produces always-actionable daily zones, 4 tactical plans, and zero-markdown LINE copy', () => {
  const bars = Array.from({ length: 45 }, (_, i) => ({
    time: 1796200000 + i * 900,
    open: 998 + Math.sin(i / 4) * 3 + i * 0.12,
    high: 1000 + Math.sin(i / 4) * 3 + i * 0.12,
    low: 996.5 + Math.sin(i / 4) * 3 + i * 0.12,
    close: 999.2 + Math.sin(i / 4) * 3 + i * 0.12,
    volume: 1200 + i * 15,
  }));

  const pb = buildDailyTfexPlaybook({
    contract: { root: 'S50', symbol: 'S50Z26', name: 'SET50 Index Futures', decimals: 1, tickSize: 0.1, priceUnit: 'จุด' },
    quote: { price: 1005.9, change: 10.4, changePercent: 1.04 },
    frames: { '15m': bars },
    overlays: { EMA20: 1002.1, EMA50: 1000.4, VWAP: 1003.2, ATR15: 2.2, R1: 1011.5, S1: 997.0 },
    bias: 'LONG',
    source: 'SET50 Index สด (อ้างอิง S50)',
    marketContext: { setIndex: { price: 1477.07, change: 20.03, changePercent: 1.37 }, delta: { price: 158.5, changePercent: 3.1 } },
  });

  assert.ok(pb);
  assert.equal(pb.symbol, 'S50Z26');
  assert.equal(pb.bullets.length, 4);
  assert.ok(pb.keyLevels.support1[0] < pb.keyLevels.support1[1]);
  assert.ok(pb.keyLevels.resistance[0] > pb.price);
  assert.ok(pb.tactical.mainPlan && pb.tactical.waitAndSee && pb.tactical.bullishPlan && pb.tactical.bearishPlan);
  assert.equal(pb.traderNotes.length, 3);

  const line = formatTfexDailyPlaybookForLine(pb);
  assert.ok(line.includes('S50Z26'));
  assert.ok(line.includes('Main Plan'));
  assert.ok(line.includes('Bullish Plan'));
  assert.ok(line.includes('Bearish Plan'));
  assert.ok(line.includes('@noomnugaom'));
  assert.ok(!/\*\*|^\s*#{1,6}\s+/m.test(line), 'LINE copy must contain zero markdown symbols');
  assert.ok(!/พากันไปเทรด|พากันไปTrade/i.test(line), 'must not contain banned slogans');
});
