import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'universe-scanner-test-'));
process.env.DATABASE_PATH = join(dir, 'fixture.sqlite');

const { sharedDatabase } = await import('../../../storage/sqlite.mjs');
const { storage } = await import('../../../storage/database.mjs');
const { archiveCandles } = await import('../../../auto-pick/history-store.mjs');
const { projectEnvelope } = await import('./pipeline.mjs');
const { validateOutput } = await import('./schema-validator.mjs');
const {
  clearUniverseScannerCaches,
  getActiveDailyRoster,
  loadFullUniverseInputs,
} = await import('./universe-scanner.mjs');

test.after(() => {
  sharedDatabase().close();
  rmSync(dir, { recursive: true, force: true });
});

function buildSyntheticBars(basePrice, trendSlope, endDay = '2026-11-19', count = 65) {
  const endMs = Date.parse(`${endDay}T00:00:00Z`);
  const bars = [];
  for (let i = count - 1; i >= 0; i--) {
    const day = new Date(endMs - i * 86_400_000).toISOString().slice(0, 10);
    const step = count - 1 - i;
    const close = Number((basePrice + step * trendSlope).toFixed(2));
    bars.push({
      time: day,
      open: Number((close * 0.99).toFixed(2)),
      high: Number((close * 1.015).toFixed(2)),
      low: Number((close * 0.985).toFixed(2)),
      close,
      volume: 1_500_000 + step * 10_000,
    });
  }
  return bars;
}

test('full universe scan evaluates every stock, enforces tier quotas, and rotates without repeats across days', async () => {
  clearUniverseScannerCaches();
  const fakeAssets = Array.from({ length: 24 }, (_, idx) => ({
    id: 'thai',
    symbol: `TST${String(idx + 1).padStart(2, '0')}`,
    instrumentId: `SET:TST${String(idx + 1).padStart(2, '0')}`,
    name: `Test Stock ${idx + 1}`,
    sectionId: 'SET100',
  }));

  for (let i = 0; i < fakeAssets.length; i++) {
    const asset = fakeAssets[i];
    await archiveCandles(asset.symbol, '1d', {
      symbol: asset.symbol,
      source: 'SET EOD Historical',
      bars: buildSyntheticBars(20 + i, 0.25 + (24 - i) * 0.02, '2026-11-19', 70),
    });
  }

  const evidence = {
    settrade: {
      status: 'CONFIRMED',
      markets: ['thai'],
      evidenceId: 'FIXTURE_RIGHTS',
      verifiedAt: '2026-10-01T00:00:00Z',
      validUntil: '2026-12-31T00:00:00Z',
    },
  };

  const day1Now = Date.parse('2026-11-20T12:00:00Z');
  const day1Inputs = await loadFullUniverseInputs('thai', {
    now: day1Now,
    evidence,
    db: storage,
    assets: fakeAssets,
    allowBackfill: false,
  });

  assert.equal(day1Inputs.scanSummary.catalogTotal, 24);
  assert.equal(day1Inputs.scanSummary.evaluatedTotal, 24);
  assert.equal(day1Inputs.scanSummary.selectedPoolSize, 8);

  const proEnv1 = projectEnvelope(day1Inputs, { market: 'thai', tier: 'PRO', now: day1Now, evidence });
  const starterEnv1 = projectEnvelope(day1Inputs, { market: 'thai', tier: 'STARTER', now: day1Now, evidence });
  const guestEnv1 = projectEnvelope(day1Inputs, { market: 'thai', tier: 'GUEST', now: day1Now, evidence });

  assert.equal(validateOutput(proEnv1).valid, true);
  assert.equal(proEnv1.records.length, 8);
  assert.equal(starterEnv1.records.length, 3);
  assert.equal(guestEnv1.records.length, 1);

  const day1Symbols = proEnv1.records.map((r) => r.instrument.symbol);
  assert.deepEqual(
    getActiveDailyRoster('thai', 'default').slice(0, 8).map((a) => a.symbol),
    day1Symbols
  );

  // Reloading same day returns the exact same sticky quota selection (prevents bypassing caps on refresh)
  clearUniverseScannerCaches();
  const day1Reload = await loadFullUniverseInputs('thai', {
    now: day1Now + 3600_000,
    evidence,
    db: storage,
    assets: fakeAssets,
    allowBackfill: false,
  });
  const proEnv1Reload = projectEnvelope(day1Reload, { market: 'thai', tier: 'PRO', now: day1Now + 3600_000, evidence });
  assert.deepEqual(
    proEnv1Reload.records.map((r) => r.instrument.symbol),
    day1Symbols
  );

  // Day 2 picks 8 completely new stocks without repeating Day 1
  const day2Now = Date.parse('2026-11-21T12:00:00Z');
  const day2Inputs = await loadFullUniverseInputs('thai', {
    now: day2Now,
    evidence,
    db: storage,
    assets: fakeAssets,
    allowBackfill: false,
  });
  const proEnv2 = projectEnvelope(day2Inputs, { market: 'thai', tier: 'PRO', now: day2Now, evidence });
  const day2Symbols = proEnv2.records.map((r) => r.instrument.symbol);
  assert.equal(day2Symbols.length, 8);
  for (const sym of day2Symbols) {
    assert.equal(day1Symbols.includes(sym), false, `${sym} must not repeat on Day 2`);
  }

  // Day 3 picks the remaining 8 unique stocks across all 24
  const day3Now = Date.parse('2026-11-22T12:00:00Z');
  const day3Inputs = await loadFullUniverseInputs('thai', {
    now: day3Now,
    evidence,
    db: storage,
    assets: fakeAssets,
    allowBackfill: false,
  });
  const proEnv3 = projectEnvelope(day3Inputs, { market: 'thai', tier: 'PRO', now: day3Now, evidence });
  const day3Symbols = proEnv3.records.map((r) => r.instrument.symbol);
  const allThreeDays = new Set([...day1Symbols, ...day2Symbols, ...day3Symbols]);
  assert.equal(allThreeDays.size, 24);
});
