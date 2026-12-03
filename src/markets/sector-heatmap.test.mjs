import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSymbolHeatmapMetrics, loadSectorHeatmap } from './sector-heatmap.mjs';

test('computeSymbolHeatmapMetrics computes 1D, 5D, 20D returns, RVOL, and turnover accurately', () => {
  const bars = Array.from({ length: 22 }, (_, i) => ({
    time: `2026-11-${String(i + 1).padStart(2, '0')}`,
    open: 100 + i,
    high: 101 + i,
    low: 99 + i,
    close: i === 21 ? 126 : 100 + i, // prev1 = 120 (+5%), prev5 = 116 (+8.62%), prev20 = 101 (+24.75%)
    volume: i === 21 ? 2000000 : 1000000, // rvol = 2.0x
  }));

  const m = computeSymbolHeatmapMetrics(bars);
  assert.equal(m.price, 126);
  assert.equal(m.changePct, 5);
  assert.equal(m.change5dPct, 8.62);
  assert.equal(m.change20dPct, 24.75);
  assert.equal(m.rvol, 2);
  assert.equal(m.turnover, 252000000);
  assert.equal(m.asOf, '2026-11-22');
});

test('loadSectorHeatmap loads full Thai and DR universes from storage', async () => {
  const thai = await loadSectorHeatmap('thai', { refresh: true });
  const dr = await loadSectorHeatmap('dr', { refresh: true });

  assert.equal(thai.ok, true);
  assert.ok(thai.count >= 100, `expected >= 100 Thai stocks in heatmap, got ${thai.count}`);
  assert.ok(thai.rows.some((r) => r.change5dPct != null && r.change20dPct != null && r.rvol != null));

  assert.equal(dr.ok, true);
  assert.ok(dr.count >= 50, `expected >= 50 DR stocks in heatmap, got ${dr.count}`);
  assert.ok(dr.rows.some((r) => r.change5dPct != null && r.change20dPct != null));
});
