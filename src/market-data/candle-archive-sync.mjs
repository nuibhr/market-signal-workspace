import { storage, operation as op } from '../storage/database.mjs';
import { isValidEodBar } from './eod-sync.mjs';

const SYNC_INTERVAL_MS = 4 * 60 * 60_000; // Every 4 hours
const STARTUP_DELAY_MS = 15_000;

/**
 * Continuously syncs daily (1d) candles from live/daily `provider_cache` snapshots
 * into the permanent `scanner_candles` SQLite table so new bars append automatically
 * across Thai, DR, US, TFEX, and Forex without ever needing CSV files.
 */
export async function syncProviderCacheToScannerCandles({ db = storage } = {}) {
  const existingRows = await db.all(
    `SELECT symbol, MAX(time) AS max_day, COUNT(*) AS cnt
     FROM scanner_candles
     WHERE timeframe = '1d'
     GROUP BY symbol`,
  );
  const existingBySymbol = new Map(existingRows.map(r => [String(r.symbol).toUpperCase(), { maxDay: r.max_day || '', cnt: Number(r.cnt || 0) }]));

  const snapshots = await db.all(
    `SELECT id, payload_json
     FROM provider_cache
     WHERE id LIKE 'chart-snapshot-v1:%:1d'`,
  );

  const upsertSql = `INSERT INTO scanner_candles(symbol, timeframe, time, bar_json, source)
    VALUES(?, '1d', ?, ?, ?)
    ON CONFLICT(symbol, timeframe, time) DO UPDATE SET
      bar_json = excluded.bar_json,
      source = excluded.source
    WHERE scanner_candles.bar_json <> excluded.bar_json
       OR scanner_candles.source IS NOT excluded.source`;

  let scanned = 0;
  let updatedSymbols = 0;
  let upsertedBars = 0;
  let latestDay = '';
  const pendingOps = [];

  const flush = async () => {
    if (!pendingOps.length) return;
    const chunk = pendingOps.splice(0, pendingOps.length);
    for (let i = 0; i < chunk.length; i += 100) {
      await db.batch(chunk.slice(i, i + 100));
    }
  };

  for (const row of snapshots) {
    scanned++;
    let parsed;
    try {
      parsed = JSON.parse(row.payload_json);
    } catch {
      continue;
    }
    const series = parsed?.series;
    const symbol = String(series?.symbol ?? '').trim().toUpperCase();
    const bars = Array.isArray(series?.bars) ? series.bars : [];
    if (!symbol || !bars.length) continue;

    const source = typeof series.source === 'string' && series.source.trim()
      ? series.source.trim().replace(/\s*·\s*Delayed snapshot$/i, '')
      : 'Live Auto-Archive';

    const validBars = [];
    for (const raw of bars) {
      const bar = {
        time: String(raw?.time ?? '').trim(),
        open: Number(raw?.open),
        high: Number(raw?.high),
        low: Number(raw?.low),
        close: Number(raw?.close),
        volume: Number.isFinite(Number(raw?.volume)) ? Number(raw.volume) : 0,
      };
      if (isValidEodBar(bar)) validBars.push(bar);
    }
    if (!validBars.length) continue;

    const lastBarDay = validBars[validBars.length - 1].time;
    if (lastBarDay > latestDay) latestDay = lastBarDay;

    const current = existingBySymbol.get(symbol);
    let toWrite;
    if (!current || (validBars.length > current.cnt && current.cnt < 200)) {
      // Brand new or under-filled symbol in archive: persist full validated history (up to 400 recent trading days)
      toWrite = validBars.slice(-400);
    } else if (lastBarDay > current.maxDay) {
      // Incremental top-up: include 2 prior days as overlap + all newer bars
      const cutIdx = validBars.findIndex(b => b.time > current.maxDay);
      const startIdx = Math.max(0, cutIdx - 2);
      toWrite = validBars.slice(startIdx);
    } else {
      continue;
    }

    if (!toWrite.length) continue;
    updatedSymbols++;
    for (const bar of toWrite) {
      pendingOps.push(op(upsertSql, symbol, bar.time, JSON.stringify(bar), source));
      upsertedBars++;
    }
    existingBySymbol.set(symbol, { maxDay: lastBarDay, cnt: (current?.cnt || 0) + toWrite.length });

    if (pendingOps.length >= 400) {
      await flush();
    }
  }

  await flush();
  return { scanned, updatedSymbols, upsertedBars, latestDay };
}

export function startCandleArchiveSync({ onResult = () => {}, onError = () => {} } = {}) {
  let stopped = false;
  let timer;
  async function run() {
    try {
      const result = await syncProviderCacheToScannerCandles();
      onResult(result);
    } catch (error) {
      onError(error);
    }
    if (!stopped) timer = setTimeout(run, SYNC_INTERVAL_MS).unref();
  }
  timer = setTimeout(run, STARTUP_DELAY_MS).unref();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
