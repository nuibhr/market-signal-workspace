import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMoverAnalysisNote,
  buildGuidanceAnalysisNote,
  enrichWeeklyReport,
  isFreshForMarketWindow,
} from './weekly-enrichment.mjs';
import { buildWeeklyReview, clearWeeklyReviewCacheForTests } from './weekly-review.mjs';

test('weekly-enrichment filters stale tickers and builds Thai causal analysis notes', () => {
  assert.equal(isFreshForMarketWindow('2026-11-20', '2026-11-20', 10), true);
  assert.equal(isFreshForMarketWindow('2026-08-11', '2026-11-20', 10), false);

  const report = enrichWeeklyReport({
    markets: [
      {
        market: 'thai',
        label: '🇹🇭 หุ้นไทย',
        currency: '฿',
        summary: {
          advancers: 25,
          decliners: 191,
          avgReturn5dPct: -4.18,
          backtestWinRate: 50.0,
          profitFactor: 1.26,
          dateRange: { from: '2026-11-13', to: '2026-11-20' },
        },
        missedMovers: [
          {
            symbol: 'STALE',
            endDay: '2026-08-11',
            return5dPct: 21.0,
            peak5dPct: 27.0,
            rvol5d: 5.0,
            uptrend: true,
            endPrice: 14,
            resistance: 15,
            entry: 13,
            stopLoss: 12.2,
            tp1: 14.6,
          },
          {
            symbol: 'PPS',
            endDay: '2026-11-20',
            return5dPct: 12.5,
            peak5dPct: 15.0,
            rvol5d: 1.8,
            uptrend: true,
            endPrice: 1.1,
            resistance: 1.2,
            entry: 1.05,
            stopLoss: 0.99,
            tp1: 1.17,
          },
        ],
        nextWeekGuidance: [
          {
            symbol: 'SCGD',
            endDay: '2026-11-20',
            return5dPct: -1.36,
            rvol5d: 4.44,
            uptrend: true,
            nearSupport: true,
            endPrice: 5.82,
            entry: 5.77,
            stopLoss: 5.42,
            tp1: 6.47,
          },
        ],
        dipPullbacks: [],
        triggeredWinners: [
          { symbol: 'PTTEP', entry: 150, exit: 158, netR: 1.4, returnPct: 5.1 },
        ],
        protectedStops: [],
      },
    ],
  });

  const thai = report.markets[0];
  assert.deepEqual(
    thai.missedMovers.map(m => m.symbol),
    ['PPS']
  );
  assert.ok(thai.summary.regimeLabel.includes('Risk-Off'));
  assert.ok(thai.summary.winRateContext.includes('50.0%'));
  assert.ok(thai.missedMovers[0].analysisNote.includes('ยืนทรงขาขึ้น'));
  assert.ok(thai.nextWeekGuidance[0].guidanceNote.includes('R:R'));
  assert.ok(thai.nextWeekGuidance[0].riskPct > 0);
  assert.ok(thai.nextWeekGuidance[0].rrRatio >= 1.9);
  assert.ok(thai.triggeredWinners[0].outcomeNote.includes('+1.40R'));
  assert.ok(buildMoverAnalysisNote(thai.missedMovers[0]).length > 10);
  assert.ok(buildGuidanceAnalysisNote(thai.nextWeekGuidance[0]).length > 10);
});

test('buildWeeklyReview exposes clean market labels with zero Webull strings', async () => {
  clearWeeklyReviewCacheForTests();
  const report = await buildWeeklyReview({ markets: ['thai', 'dr', 'us'], refresh: true });
  const rawJson = JSON.stringify(report).toLowerCase();
  assert.equal(rawJson.includes('webull'), false, 'Customer weekly review must not expose Webull branding');
  const us = report.markets.find(m => m.market === 'us');
  assert.ok(us?.label && !us.label.toLowerCase().includes('webull'));
  const thai = report.markets.find(m => m.market === 'thai');
  assert.ok(thai, 'Expected Thai weekly report');
  // Stale tickers (e.g., BANPU last bar 2026-08-11) must not pollute active Movers or Sector Leaders
  assert.equal(thai.missedMovers.some(m => m.symbol === 'BANPU'), false);
  assert.equal(thai.sectorLeadership.some(s => s.leader?.symbol === 'BANPU'), false);
  assert.ok(isFreshForMarketWindow(thai.summary.dateRange.from, thai.summary.dateRange.to, 14));
});
