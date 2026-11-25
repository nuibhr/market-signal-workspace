import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCatalogOrDynamicAsset, resolveDrSpec, overlayLiveQuoteOnRawRow } from './stock-doctor.mjs';
import { enrichThaiRow, enrichUsRow } from './contracts/v1/adapters.mjs';
import { buildStockSupportResistanceSpeech } from '../auto-pick/speech.mjs';

test('resolveCatalogOrDynamicAsset and resolveDrSpec resolve SET100, DR80, and US symbols', () => {
  const delta = resolveCatalogOrDynamicAsset('delta.bk', 'thai');
  assert.ok(delta);
  assert.equal(delta.symbol, 'DELTA');

  const custom = resolveCatalogOrDynamicAsset('WARRIX', 'thai');
  assert.ok(custom);
  assert.equal(custom.symbol, 'WARRIX');

  const nvdaDr = resolveDrSpec('NVDA80');
  assert.equal(nvdaDr.underlying, 'NVDA');
  assert.equal(nvdaDr.ratio, 200);

  const googDr = resolveDrSpec('GOOG80');
  assert.equal(googDr.underlying, 'GOOGL');
  assert.equal(googDr.ratio, 2000);
});

test('overlayLiveQuoteOnRawRow overlays live Yahoo price, changePercent, PE, dividend, and appends live candle for SET tick-aligned plan', () => {
  const baseBars = Array.from({ length: 45 }, (_, i) => {
    const day = new Date(Date.parse('2026-09-01T00:00:00Z') + i * 86400_000).toISOString().slice(0, 10);
    const p = 165 + i * 0.35;
    return {
      time: day,
      open: Number((p - 0.5).toFixed(2)),
      high: Number((p + 1.5).toFixed(2)),
      low: Number((p - 1.5).toFixed(2)),
      close: Number(p.toFixed(2)),
      volume: 1_000_000,
    };
  });

  const rawRow = {
    symbol: 'DELTA',
    name: 'DELTA ELECTRONICS (THAILAND)',
    instrumentId: 'TH:DELTA',
    market: 'thai',
    section: 'SET100',
    status: 'available',
    price: 173.5,
    changePercent: -1.2,
    bars: baseBars,
  };

  const liveQuote = {
    symbol: 'DELTA',
    name: 'DELTA ELECTRONICS (THAILAND)',
    price: 184.0,
    prevClose: 176.0,
    changePercent: 4.55,
    open: 177.0,
    high: 185.0,
    low: 176.5,
    volume: 12_500_000,
    pe: 75.1,
    dividendPercent: 0.35,
    priceDay: '2026-11-24',
    marketTimeIso: '2026-11-24T04:20:00.000Z',
  };

  const overlaid = overlayLiveQuoteOnRawRow(rawRow, liveQuote);
  const enriched = enrichThaiRow(overlaid);

  assert.equal(enriched.price, 184.0);
  assert.equal(enriched.changePercent, 4.55);
  assert.equal(enriched.priceDay, '2026-11-24');
  assert.equal(enriched.pe, 75.1);
  assert.equal(enriched.dividendPercent, 0.35);
  assert.ok(enriched.plan);
  // In the 100-199.50 THB band, SET tick size is 0.50 THB
  assert.equal((enriched.plan.entry * 2) % 1, 0, 'entry must be rounded to 0.50 THB SET tick');
  assert.equal((enriched.plan.stopLoss * 2) % 1, 0, 'stopLoss must be rounded to 0.50 THB SET tick');
  assert.equal((enriched.plan.minimumTarget * 2) % 1, 0, 'minimumTarget must be rounded to 0.50 THB SET tick');

  const speech = buildStockSupportResistanceSpeech({
    ...enriched,
    support: enriched.plan.entry,
    stop: enriched.plan.stopLoss,
    target1: enriched.plan.minimumTarget,
    target2: enriched.plan.target2,
  });
  assert.ok(speech.includes('184'));
  assert.ok(!speech.includes('191'));
});
