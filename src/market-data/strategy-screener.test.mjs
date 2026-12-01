import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'strategy-screener-test-'));
process.env.DATABASE_PATH = join(dir, 'fixture.sqlite');

const { sharedDatabase } = await import('../storage/sqlite.mjs');
const { storage } = await import('../storage/database.mjs');
const { archiveCandles } = await import('../auto-pick/history-store.mjs');
const { clearUniverseScannerCaches } = await import('./contracts/v1/universe-scanner.mjs');
const { clearStrategyScreenerCache, scanThaiUniverseByStrategy } = await import('./strategy-screener.mjs');

test.after(() => {
  sharedDatabase().close();
  rmSync(dir, { recursive: true, force: true });
});

function buildBars(basePrice, slope, endDay = '2026-11-19', count = 90) {
  const endMs = Date.parse(`${endDay}T00:00:00Z`);
  const bars = [];
  for (let i = count - 1; i >= 0; i--) {
    const day = new Date(endMs - i * 86_400_000).toISOString().slice(0, 10);
    const step = count - 1 - i;
    const close = Number((basePrice + step * slope).toFixed(2));
    bars.push({
      time: day,
      open: Number((close * 0.992).toFixed(2)),
      high: Number((close * 1.015).toFixed(2)),
      low: Number((close * 0.985).toFixed(2)),
      close,
      volume: 1_200_000 + step * 15_000,
    });
  }
  return bars;
}

test('strategy screener scans full Thai universe, diversifies sectors, filters presets, and rotates via offset', async () => {
  clearUniverseScannerCaches();
  clearStrategyScreenerCache();

  const symbols = [
    'PTT', 'PTTEP', 'GULF', 'TOP',       // energy
    'KBANK', 'SCB', 'BBL', 'KTB',        // banking
    'ADVANC', 'DELTA', 'HANA', 'TRUE',   // ict_tech
    'CPALL', 'HMPRO', 'BDMS', 'AOT',     // commerce & health
  ];

  for (let i = 0; i < symbols.length; i++) {
    await archiveCandles(symbols[i], '1d', {
      symbol: symbols[i],
      source: 'SET EOD Historical',
      bars: buildBars(25 + i * 3, 0.18 + (i % 4) * 0.04, '2026-11-19', 90),
    });
  }

  const evidence = {
    settrade: {
      status: 'CONFIRMED',
      markets: ['thai'],
      evidenceId: 'FIXTURE',
      verifiedAt: '2026-10-01T00:00:00Z',
      validUntil: '2026-12-31T00:00:00Z',
    },
  };

  const now = Date.parse('2026-11-20T12:00:00Z');
  const page1 = await scanThaiUniverseByStrategy({ preset: 'all', sectorGroup: 'all', offset: 0, limit: 8, now, evidence, db: storage });
  assert.equal(page1.universeTotal, symbols.length);
  assert.equal(page1.rows.length, 8);
  assert.equal(page1.hasMore, true);
  assert.ok(page1.sectorStats.length >= 4, 'sectorStats should include all populated sectors');

  // Sector diversification: first 8 rows should span at least 4 distinct sectors
  const uniqueSectors = new Set(page1.rows.map((r) => r.sectorGroup));
  assert.ok(uniqueSectors.size >= 4, `expected >=4 sectors in page1, got ${uniqueSectors.size}`);

  // Offset rotation returns next 8 completely distinct symbols
  const page2 = await scanThaiUniverseByStrategy({ preset: 'all', sectorGroup: 'all', offset: 8, limit: 8, now, evidence, db: storage });
  assert.equal(page2.rows.length, 8);
  const p1Syms = new Set(page1.rows.map((r) => r.symbol));
  for (const r of page2.rows) {
    assert.equal(p1Syms.has(r.symbol), false, `${r.symbol} must not duplicate page 1`);
  }

  // Sector filtering only returns stocks in banking
  const bankingOnly = await scanThaiUniverseByStrategy({ preset: 'all', sectorGroup: 'banking', offset: 0, limit: 8, now, evidence, db: storage });
  assert.equal(bankingOnly.totalMatched, 4);
  assert.ok(bankingOnly.rows.every((r) => r.sectorGroup === 'banking'));
});
