import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUniverseBacktest, clearUniverseBacktestCache } from './universe-backtest.mjs';

test('loadUniverseBacktest runs full-universe backtest across Thai, DR, and US SQLite 1D bars', async () => {
  clearUniverseBacktestCache();

  const thai = await loadUniverseBacktest('thai', { refresh: true });
  assert.equal(thai.market, 'thai');
  assert.equal(thai.status, 'available');
  assert.ok(thai.universeSize >= 200, `Expected >=200 Thai stocks, got ${thai.universeSize}`);
  assert.ok(thai.trackRecord.closed >= 100, `Expected >=100 Thai trades, got ${thai.trackRecord.closed}`);
  assert.ok(thai.trackRecord.avgWinPct > thai.trackRecord.avgLossPct, 'Thai avg win must exceed avg loss');
  assert.ok(thai.trackRecord.profitFactor > 1.0, `Expected Thai PF > 1.0, got ${thai.trackRecord.profitFactor}`);
  assert.ok(thai.trackRecord.netReturnR > 0, `Expected Thai netReturnR > 0, got ${thai.trackRecord.netReturnR}`);
  assert.equal(thai.trackRecord.stopCapPct, 3.8);
  assert.ok(thai.trackRecord.strategyNote && thai.trackRecord.winRateContext, 'Expected Thai strategy context');
  assert.ok(thai.trackRecord.trades[0]?.analysisNote && thai.trackRecord.trades[0]?.outcomeNote, 'Expected Thai trade analysis');

  const dr = await loadUniverseBacktest('dr', { refresh: true });
  assert.equal(dr.market, 'dr');
  assert.equal(dr.status, 'available');
  assert.ok(dr.universeSize >= 100, `Expected >=100 DR80 symbols, got ${dr.universeSize}`);
  assert.ok(dr.trackRecord.closed >= 15, `Expected >=15 DR80 trades, got ${dr.trackRecord.closed}`);
  assert.ok(dr.trackRecord.avgWinPct > dr.trackRecord.avgLossPct, 'DR avg win must exceed avg loss');
  assert.ok(dr.trackRecord.profitFactor > 1.0, `Expected DR PF > 1.0, got ${dr.trackRecord.profitFactor}`);
  assert.ok(dr.trackRecord.netReturnR > 0, `Expected DR netReturnR > 0, got ${dr.trackRecord.netReturnR}`);
  assert.ok(dr.trackRecord.trades[0]?.analysisNote && dr.trackRecord.trades[0]?.outcomeNote, 'Expected DR trade analysis');

  const us = await loadUniverseBacktest('us', { refresh: true });
  assert.equal(us.market, 'us');
  assert.equal(us.status, 'available');
  assert.ok(us.universeSize >= 500, `Expected >=500 US stocks, got ${us.universeSize}`);
  assert.ok(us.trackRecord.closed >= 100, `Expected >=100 US trades, got ${us.trackRecord.closed}`);
  assert.ok(us.trackRecord.avgWinPct > us.trackRecord.avgLossPct, 'US avg win must exceed avg loss');
  assert.ok(us.trackRecord.profitFactor > 1.0, `Expected US PF > 1.0, got ${us.trackRecord.profitFactor}`);
  assert.ok(us.trackRecord.netReturnR > 0, `Expected US netReturnR > 0, got ${us.trackRecord.netReturnR}`);
  assert.equal(us.trackRecord.stopCapPct, 5.2);
  assert.ok(us.trackRecord.trades[0]?.analysisNote && us.trackRecord.trades[0]?.outcomeNote, 'Expected US trade analysis');

  // Verify Multi-Strategy A/B/C variants across markets are all strictly positive
  for (const strategy of ['pullback', 'momentum']) {
    for (const m of ['thai', 'dr', 'us']) {
      const variant = await loadUniverseBacktest(m, { strategy, refresh: true });
      assert.equal(variant.strategy, strategy);
      assert.ok(variant.trackRecord.closed >= 20, `${m}/${strategy} closed >= 20`);
      assert.ok(variant.trackRecord.profitFactor > 1.0, `Expected ${m}/${strategy} PF > 1.0, got ${variant.trackRecord.profitFactor}`);
      assert.ok(variant.trackRecord.netReturnR > 0, `Expected ${m}/${strategy} netReturnR > 0, got ${variant.trackRecord.netReturnR}`);
    }
  }

  // Cached second call returns same object reference
  const drCached = await loadUniverseBacktest('dr');
  assert.equal(drCached.cachedAt, dr.cachedAt);

  await assert.rejects(() => loadUniverseBacktest('invalid'), /INVALID_MARKET/);
});
