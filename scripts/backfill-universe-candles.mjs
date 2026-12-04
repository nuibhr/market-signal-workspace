import YahooFinance from 'yahoo-finance2';
import { storage } from '../src/storage/database.mjs';
import { ALL_ASSETS } from '../src/markets/catalog.mjs';
import { archiveCandles } from '../src/auto-pick/history-store.mjs';
import { candleClosedAt } from '../src/market-data/delayed-candles.mjs';
import { newYorkParts } from '../src/market-data/fmp-us.mjs';

const MARKET_ARG = (process.argv[2] || 'all').toLowerCase();
const LIMIT_FLAG = process.argv.find((a) => a.startsWith('--limit='));
const MAX_PER_MARKET = LIMIT_FLAG ? Number(LIMIT_FLAG.split('=')[1]) : Infinity;

const yf = new YahooFinance({
  suppressNotices: ['yahooSurvey'],
  versionCheck: false,
  fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(12000) }),
  queue: { concurrency: 4 },
});

const dayIn = (ms, zone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

function instrumentForAsset(asset) {
  if (asset.id === 'thai' || asset.id === 'dr') {
    return { ticker: `${asset.symbol}.BK`, currency: 'THB', zone: 'Asia/Bangkok', exchange: 'SET', source: 'Yahoo Finance · Historical' };
  }
  if (asset.id === 'us') {
    return {
      ticker: asset.symbol,
      currency: 'USD',
      zone: 'America/New_York',
      expectedInstrumentType: asset.sectionId === 'US_ETFS' ? 'ETF' : 'EQUITY',
      source: 'Yahoo Finance · EOD historical',
    };
  }
  return null;
}

function validPositiveBar(q, zone) {
  const ms = new Date(q?.date).getTime();
  if (!Number.isFinite(ms)) return null;
  if (![q.open, q.high, q.low, q.close].every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)) return null;
  if (q.high < Math.max(q.open, q.close, q.low) || q.low > Math.min(q.open, q.close)) return null;
  const volume = Number.isFinite(q.volume) && q.volume >= 0 ? q.volume : 0;
  return {
    time: dayIn(ms, zone),
    ms,
    open: Number(q.open.toFixed(2)),
    high: Number(q.high.toFixed(2)),
    low: Number(q.low.toFixed(2)),
    close: Number(q.close.toFixed(2)),
    volume,
  };
}

async function fetchYahooDaily(asset, now = Date.now()) {
  const inst = instrumentForAsset(asset);
  if (!inst) return { ok: false, reason: 'UNSUPPORTED' };

  let result;
  try {
    result = await yf.chart(inst.ticker, {
      period1: new Date(now - 550 * 86_400_000),
      period2: new Date(now),
      interval: '1d',
      includePrePost: false,
    });
  } catch (err) {
    return { ok: false, reason: err?.code || err?.message || 'FETCH_ERROR' };
  }

  if (!result?.meta || result.meta.symbol !== inst.ticker) return { ok: false, reason: 'TICKER_MISMATCH' };
  if (inst.currency && result.meta.currency !== inst.currency) return { ok: false, reason: 'CURRENCY_MISMATCH' };
  if (inst.exchange && result.meta.exchangeName !== inst.exchange) return { ok: false, reason: 'EXCHANGE_MISMATCH' };
  if (
    asset.id === 'us' &&
    (!['NMS', 'NGM', 'NCM', 'NYQ', 'ASE', 'PCX', 'BTS'].includes(result.meta.exchangeName) ||
      result.meta.instrumentType !== inst.expectedInstrumentType)
  ) {
    return { ok: false, reason: 'US_INSTRUMENT_MISMATCH' };
  }

  const cutoffMs = now - 15 * 60_000;
  const usClock = newYorkParts(now);
  const usClosedToday = asset.id === 'us' && !['Sat', 'Sun'].includes(usClock.weekday) && usClock.minutes >= 990;
  const todayInZone = dayIn(now, inst.zone);

  const byTime = new Map();
  const duplicates = new Set();
  for (const q of result.quotes ?? []) {
    const bar = validPositiveBar(q, inst.zone);
    if (!bar) continue;
    if (bar.time > todayInZone) continue;
    if (asset.id === 'us' && bar.time === todayInZone && !usClosedToday) continue;
    const closedMs = candleClosedAt({ time: bar.time }, '1d', asset.id);
    if (!Number.isFinite(closedMs) || closedMs > cutoffMs) continue;
    if (byTime.has(bar.time)) {
      byTime.delete(bar.time);
      duplicates.add(bar.time);
      continue;
    }
    if (duplicates.has(bar.time)) continue;
    byTime.set(bar.time, {
      time: bar.time,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume: bar.volume,
    });
  }

  const bars = [...byTime.values()].sort((a, b) => a.time.localeCompare(b.time)).slice(-320);
  if (!bars.length) return { ok: false, reason: 'EMPTY_BARS' };
  return { ok: true, source: inst.source, bars };
}

function latestExpectedClosedWeekday(now = Date.now(), market = 'thai') {
  const zone = market === 'us' ? 'America/New_York' : 'Asia/Bangkok';
  const curDay = dayIn(now, zone);
  let dt = new Date(`${curDay}T12:00:00Z`);
  if ([0, 6].includes(dt.getUTCDay())) {
    while ([0, 6].includes(dt.getUTCDay())) dt = new Date(dt.getTime() - 86_400_000);
  }
  return dt.toISOString().slice(0, 10);
}

async function backfillMarket(market) {
  const catalog = ALL_ASSETS.filter((a) => a.id === market);
  const existing = await storage.all(
    "SELECT symbol, MAX(time) AS maxDay, COUNT(*) AS cnt FROM scanner_candles WHERE timeframe = '1d' AND symbol IN (SELECT value FROM json_each(?)) GROUP BY symbol",
    JSON.stringify(catalog.map((a) => a.symbol))
  );
  const existingMap = new Map(existing.map((r) => [r.symbol, r]));
  const targetDay = latestExpectedClosedWeekday(Date.now(), market);

  const todo = catalog
    .filter((a) => {
      const row = existingMap.get(a.symbol);
      if (!row || row.cnt < 20) return true;
      return row.maxDay < targetDay;
    })
    .slice(0, MAX_PER_MARKET);

  console.log(`[Backfill] Market=${market} catalog=${catalog.length} alreadyInDb=${existing.length} targetClosedDay>=${targetDay} todo=${todo.length}`);

  let updated = 0;
  let failed = 0;
  let ge20 = 0;
  const failureReasons = new Map();

  for (let i = 0; i < todo.length; i += 4) {
    const chunk = todo.slice(i, i + 4);
    await Promise.all(
      chunk.map(async (asset) => {
        const res = await fetchYahooDaily(asset);
        if (!res.ok) {
          failed++;
          failureReasons.set(res.reason, (failureReasons.get(res.reason) || 0) + 1);
          return;
        }
        await archiveCandles(asset.symbol, '1d', { source: res.source, bars: res.bars });
        updated++;
        if (res.bars.length >= 20) ge20++;
      })
    );
    if ((i + 4) % 40 === 0 || i + 4 >= todo.length) {
      console.log(`  ...progress ${Math.min(i + 4, todo.length)}/${todo.length} | updated=${updated} (bars>=20: ${ge20}) | skipped/unavailable=${failed}`);
    }
  }

  const finalStats = await storage.all(
    "SELECT symbol, COUNT(*) AS cnt, MAX(time) AS maxDay FROM scanner_candles WHERE timeframe = '1d' AND symbol IN (SELECT value FROM json_each(?)) GROUP BY symbol",
    JSON.stringify(catalog.map((a) => a.symbol))
  );

  return {
    market,
    catalogTotal: catalog.length,
    todoAttempted: todo.length,
    updated,
    failed,
    failureSummary: Object.fromEntries(failureReasons),
    dbSymbolsTotal: finalStats.length,
    dbSymbolsEligible20Plus: finalStats.filter((r) => r.cnt >= 20).length,
    maxDayInDb: finalStats.map((r) => r.maxDay).sort().at(-1) ?? null,
  };
}

async function main() {
  const markets = MARKET_ARG === 'all' ? ['dr', 'thai', 'us'] : [MARKET_ARG];
  const reports = [];
  for (const m of markets) {
    if (!['thai', 'dr', 'us'].includes(m)) continue;
    reports.push(await backfillMarket(m));
  }
  // Clear daily roster cache so next /api scan evaluates the newly backfilled full universe immediately
  await storage.run("DELETE FROM provider_cache WHERE id LIKE 'universe-daily-roster-v2:%' OR id LIKE 'universe-sync-cursor-v1:%'").catch(() => {});
  console.log('\n=== BACKFILL SUMMARY ===');
  console.log(JSON.stringify(reports, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
