import { storage, operation as op } from '../storage/database.mjs';

function normalizeArchiveInput(symbolOrObj, timeframeArg, seriesArg) {
  if (symbolOrObj && typeof symbolOrObj === 'object' && !Array.isArray(symbolOrObj)) {
    return {
      symbol: String(symbolOrObj.symbol ?? '').trim().toUpperCase(),
      timeframe: String(symbolOrObj.timeframe ?? '1d'),
      bars: Array.isArray(symbolOrObj.bars) ? symbolOrObj.bars : [],
      source: symbolOrObj.source ?? null,
    };
  }
  return {
    symbol: String(symbolOrObj ?? '').trim().toUpperCase(),
    timeframe: String(timeframeArg ?? '1d'),
    bars: Array.isArray(seriesArg?.bars) ? seriesArg.bars : [],
    source: seriesArg?.source ?? null,
  };
}

export async function archiveCandles(symbolOrObj, timeframeArg, seriesArg) {
  const { symbol, timeframe, bars, source } = normalizeArchiveInput(symbolOrObj, timeframeArg, seriesArg);
  if (!symbol || !bars.length) return 0;
  const incoming = bars
    .filter(bar => bar && bar.time != null && Number.isFinite(Number(bar.open)) && Number.isFinite(Number(bar.high)) && Number.isFinite(Number(bar.low)) && Number.isFinite(Number(bar.close)))
    .map(bar => ({
      time: String(bar.time),
      json: JSON.stringify({
        time: bar.time,
        open: Number(bar.open),
        high: Number(bar.high),
        low: Number(bar.low),
        close: Number(bar.close),
        volume: Number.isFinite(Number(bar.volume)) ? Number(bar.volume) : 0,
      }),
    }));
  if (!incoming.length) return 0;

  // Match the requested timestamps through the composite primary key so incremental
  // appends only write changed/new bars and never rewrite unchanged history.
  const previous = new Map((await storage.all(
    `SELECT time,bar_json,source FROM scanner_candles
     WHERE symbol=? AND timeframe=? AND time IN (SELECT value FROM json_each(?))`,
    symbol,
    timeframe,
    JSON.stringify(incoming.map(bar => bar.time)),
  )).map(row => [row.time, row]));

  const changed = incoming.filter(bar => {
    const old = previous.get(bar.time);
    return !old || old.bar_json !== bar.json || old.source !== source;
  });
  if (!changed.length) return 0;

  const sql = `INSERT INTO scanner_candles VALUES(?,?,?,?,?) ON CONFLICT(symbol,timeframe,time) DO UPDATE SET bar_json=excluded.bar_json,source=excluded.source
    WHERE scanner_candles.bar_json<>excluded.bar_json OR scanner_candles.source IS NOT excluded.source`;
  for (let index = 0; index < changed.length; index += 50) {
    await storage.batch(changed.slice(index, index + 50).map(bar => op(sql, symbol, timeframe, bar.time, bar.json, source)));
  }
  return changed.length;
}

export async function historicalCandles(symbol, timeframe) {
  const rows = await storage.all('SELECT bar_json FROM scanner_candles WHERE symbol=? AND timeframe=?', symbol, timeframe);
  return rows.map(row => JSON.parse(row.bar_json)).sort((a, b) => (typeof a.time === 'number' ? a.time - b.time : a.time.localeCompare(b.time)));
}
