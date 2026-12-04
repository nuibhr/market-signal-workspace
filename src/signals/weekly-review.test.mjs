import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWeeklyReview, clearWeeklyReviewCacheForTests } from './weekly-review.mjs';

function makeDailyBars(symbol, closes, volumes) {
  return closes.map((close, idx) => ({
    symbol,
    time: `2026-11-${String(idx + 1).padStart(2, '0')}`,
    bar_json: JSON.stringify({
      open: Number((close * 0.99).toFixed(2)),
      high: Number((close * 1.03).toFixed(2)),
      low: Number((close * 0.98).toFixed(2)),
      close,
      volume: volumes ? volumes[idx] : 1_000_000,
    }),
  }));
}

test('buildWeeklyReview computes real 5D gainers, sector rotation, and Thai speech from candle history', async () => {
  clearWeeklyReviewCacheForTests();
  const pttBars = makeDailyBars(
    'PTT',
    [30, 30.2, 30.5, 30.4, 30.8, 31, 31.2, 31.4, 31.6, 31.8, 32, 32.1, 32.2, 32.3, 32.4, 32.5, 32.8, 33.1, 33.6, 34.2, 34.8]
  );
  const aotBars = makeDailyBars(
    'AOT',
    [60, 60.5, 60, 59.5, 59.2, 59, 58.8, 59.1, 59.4, 59.2, 59.5, 59.8, 60.1, 60.2, 60, 59.8, 59.2, 58.6, 58.0, 57.6, 57.0]
  );
  const nvda80Bars = makeDailyBars(
    'NVDA80',
    [22, 22.1, 22.3, 22.4, 22.5, 22.6, 22.8, 23, 23.1, 23.2, 23.4, 23.5, 23.6, 23.8, 24.0, 24.1, 24.4, 24.7, 25.0, 25.2, 25.6]
  );
  const nvdaBars = makeDailyBars(
    'NVDA',
    [135, 136, 136.5, 137, 138, 139, 140, 141, 142, 143, 143.5, 144, 145, 146, 147, 148, 150, 152, 154, 156, 158]
  );

  const mockDb = {
    all: async () => [...pttBars, ...aotBars, ...nvda80Bars, ...nvdaBars],
  };

  const report = await buildWeeklyReview({
    markets: ['thai', 'dr', 'us'],
    now: Date.UTC(2026, 10, 26, 16, 0, 0),
    db: mockDb,
    backtestLoader: async (market) => ({
      trackRecord: {
        closed: 4,
        winRate: 75,
        netReturnR: 3.4,
        profitFactor: 2.4,
        trades: [
          { symbol: market === 'us' ? 'NVDA' : market === 'dr' ? 'NVDA80' : 'PTT', status: 'WIN', netR: 1.85, returnPct: 7.4, entry: 100, exit: 107.4, exitedAt: '2026-11-24' },
          { symbol: 'AOT', status: 'LOSS', netR: -1.0, returnPct: -3.2, entry: 60, exit: 58.08, exitedAt: '2026-11-22' },
        ],
      },
    }),
    newsLoader: async () => ({
      markets: [{ id: 'thai', articles: [{ title: 'ตลาดหุ้นไทยรับแรงซื้อกลุ่มพลังงาน', url: 'https://www.kaohoon.com/news/1', source: 'ข่าวหุ้นธุรกิจ', publishedAt: '2026-11-26T08:00:00Z' }] }],
    }),
    usSectorsLoader: async () => [],
  });

  assert.equal(report.status, 'available');
  assert.equal(report.markets.length, 3);
  const thai = report.markets.find(m => m.market === 'thai');
  assert.ok(thai);
  assert.equal(thai.missedMovers[0].symbol, 'PTT');
  assert.ok(thai.missedMovers[0].return5dPct > 5);
  assert.equal(thai.dipPullbacks[0].symbol, 'AOT');
  assert.ok(thai.sectorLeadership.some(s => s.leader?.symbol === 'PTT'));
  assert.ok(report.speechText.startsWith('อัพเดท '), 'speech must start with อัพเดท');
  assert.equal(report.headlines.length, 1);
});

test('buildWeeklyReview returns empty honest state when candle history is unavailable', async () => {
  clearWeeklyReviewCacheForTests();
  const report = await buildWeeklyReview({
    markets: ['thai'],
    now: Date.UTC(2026, 10, 26, 16, 0, 0),
    db: { all: async () => [] },
    backtestLoader: async () => null,
    newsLoader: async () => null,
  });

  assert.equal(report.status, 'empty');
  assert.equal(report.markets[0].summary.universeChecked, 0);
  assert.deepEqual(report.markets[0].missedMovers, []);
});
