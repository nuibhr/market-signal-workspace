import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = mkdtempSync(join(tmpdir(), 'nugaom-candle-sync-'));
process.env.DATABASE_PATH = join(tempDir, 'fixture.sqlite');

const { sharedDatabase } = await import('../storage/sqlite.mjs');
const { storage } = await import('../storage/database.mjs');
const { archiveCandles, historicalCandles } = await import('../auto-pick/history-store.mjs');
const { syncProviderCacheToScannerCandles } = await import('./candle-archive-sync.mjs');

test.after(() => {
  sharedDatabase().close();
  rmSync(tempDir, { recursive: true, force: true });
});

test('archiveCandles accepts both positional and object signatures without throwing', async () => {
  const n1 = await archiveCandles('PTT', '1d', {
    source: 'Settrade Market API',
    bars: [{ time: '2026-11-20', open: 34, high: 35, low: 33.5, close: 34.5, volume: 1000000 }],
  });
  assert.equal(n1, 1);

  const n2 = await archiveCandles({
    symbol: 'PTT',
    timeframe: '1d',
    source: 'Yahoo Finance · Historical',
    bars: [{ time: '2026-11-21', open: 34.5, high: 35.5, low: 34.25, close: 35.25, volume: 1200000 }],
  });
  assert.equal(n2, 1);

  const rows = await historicalCandles('PTT', '1d');
  assert.equal(rows.length, 2);
  assert.equal(rows.at(-1).time, '2026-11-21');
});

test('syncProviderCacheToScannerCandles appends newer daily bars automatically into SQLite', async () => {
  const payload = {
    dataAsOfMs: Date.parse('2026-12-01T10:00:00Z'),
    series: {
      symbol: 'PTT',
      timeframe: '1d',
      source: 'Settrade Market API · Delayed snapshot',
      bars: [
        { time: '2026-11-20', open: 34, high: 35, low: 33.5, close: 34.5, volume: 1000000 },
        { time: '2026-11-21', open: 34.5, high: 35.5, low: 34.25, close: 35.25, volume: 1200000 },
        { time: '2026-12-01', open: 35.25, high: 36, low: 35, close: 35.75, volume: 1500000 },
      ],
    },
  };
  await storage.run(
    'INSERT OR REPLACE INTO provider_cache VALUES(?, ?, ?)',
    'chart-snapshot-v1:thai:SET100:PTT:1d',
    JSON.stringify(payload),
    Date.now() + 86400_000,
  );

  const first = await syncProviderCacheToScannerCandles();
  assert.equal(first.updatedSymbols, 1);
  assert.ok(first.upsertedBars >= 1);
  assert.equal(first.latestDay, '2026-12-01');

  const bars = await historicalCandles('PTT', '1d');
  assert.equal(bars.at(-1).time, '2026-12-01');
  assert.equal(bars.at(-1).close, 35.75);

  // Second run is a no-op when already up to date
  const second = await syncProviderCacheToScannerCandles();
  assert.equal(second.updatedSymbols, 0);
  assert.equal(second.upsertedBars, 0);
});
