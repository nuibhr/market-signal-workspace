import { storage } from '../../../storage/database.mjs';
import { ALL_ASSETS } from '../../../markets/catalog.mjs';
import { evaluateMinerviniStage2 } from '../../../analysis/minervini-stage2.mjs';
import { scoreDRCandidate } from '../../../dr/strategy-tracker.mjs';
import { candleClosedAt } from '../../delayed-candles.mjs';
import { closedThaiChartBars } from '../../thai-feed-meta.mjs';
import { US_FOCUS_SYMBOLS, US_ROTATION_SYMBOLS } from '../../desk-feed.mjs';
import { archiveCandles } from '../../../auto-pick/history-store.mjs';
import { displayRights } from './pipeline.mjs';
import { providerFor } from './adapters.mjs';
import { emptyNativeInput } from './native-source.mjs';

const QUOTA_ROSTER_SIZE = 8;
const SYNC_BATCH_SIZE = 10;
const MEMORY_CACHE_TTL_MS = 180_000;

const memorySeriesCache = new Map();
const activeRosterStore = new Map();

const THAI_PRIORITY = ['CPALL', 'PTT', 'BDMS', 'ADVANC', 'GULF', 'DELTA', 'KBANK', 'SCB'];
const DR_PRIORITY = ['AAPL80', 'NVDA80', 'TSLA80', 'MSFT80', 'BABA80', 'TENCENT80'];

export function fallbackPreferredSymbols(market, universe = 'default') {
  if (market === 'thai') return THAI_PRIORITY;
  if (market === 'dr') return DR_PRIORITY;
  if (market === 'us') return universe === 'etf' ? US_ROTATION_SYMBOLS : US_FOCUS_SYMBOLS;
  return [];
}

export function universeAssetsFor(market, universe = 'default', assets = ALL_ASSETS) {
  if (market === 'us') {
    const isEtf = universe === 'etf';
    return assets.filter((a) => a.id === 'us' && (isEtf ? a.sectionId === 'US_ETFS' : a.sectionId !== 'US_ETFS'));
  }
  return assets.filter((a) => a.id === market);
}

export function dayKeyForMarket(market, now = Date.now()) {
  const zone = market === 'us' ? 'America/New_York' : 'Asia/Bangkok';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(now));
}

export function getActiveDailyRoster(market, universe = 'default') {
  return activeRosterStore.get(`${market}:${universe}`) ?? null;
}

export function setActiveDailyRoster(market, universe = 'default', assets = []) {
  activeRosterStore.set(`${market}:${universe}`, assets);
}

export function clearUniverseScannerCaches() {
  memorySeriesCache.clear();
  activeRosterStore.clear();
}

function isValidDailyBar(b) {
  return (
    typeof b?.time === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(b.time) &&
    Number.isFinite(Date.parse(b.time)) &&
    [b.open, b.high, b.low, b.close].every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0) &&
    typeof b.volume === 'number' &&
    Number.isFinite(b.volume) &&
    b.volume >= 0 &&
    b.high >= Math.max(b.open, b.close, b.low) &&
    b.low <= Math.min(b.open, b.close)
  );
}

function normalizeClosedBars(rawBars, market, now) {
  if (!Array.isArray(rawBars) || !rawBars.length) return [];
  const baseBars =
    market === 'us'
      ? rawBars.filter((b) => candleClosedAt(b, '1d', 'us') <= now)
      : closedThaiChartBars(rawBars, '1d', now, market);

  const dedup = new Map();
  for (const b of baseBars) {
    if (!isValidDailyBar(b)) continue;
    dedup.set(b.time, {
      time: b.time,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volume,
    });
  }
  return [...dedup.values()].sort((a, b) => a.time.localeCompare(b.time)).slice(-300);
}

function dataKindFor(market, asset) {
  if (market === 'us') return asset?.sectionId === 'US_ETFS' ? 'ETF_EOD' : 'EQUITY_EOD';
  if (market === 'dr') return 'DR_DAILY_BAR';
  if (market === 'tfex') return 'FUTURES_QUOTE';
  return 'DAILY_BAR';
}

export function scoreEvaluatedCandidate(asset, bars, now = Date.now()) {
  if (!Array.isArray(bars) || bars.length < 20) return null;
  const last = bars.at(-1);
  const prev = bars.at(-2);
  const b20 = bars.at(-21);
  const price = last?.close;
  if (!(typeof price === 'number' && Number.isFinite(price) && price > 0)) return null;

  const changePct = prev?.close > 0 ? ((price / prev.close - 1) * 100) : 0;
  const ret20d = b20?.close > 0 ? ((price / b20.close - 1) * 100) : 0;

  let s2 = null;
  try {
    s2 = evaluateMinerviniStage2(bars);
  } catch {}
  let dr = null;
  try {
    dr = scoreDRCandidate({
      symbol: asset.symbol,
      currentPrice: price,
      changePct,
      closes: bars.map((b) => b.close),
      highs: bars.map((b) => b.high),
      lows: bars.map((b) => b.low),
    });
  } catch {}

  const closedMs = candleClosedAt(last, '1d', asset.id);
  const ageDays = Number.isFinite(closedMs) ? Math.max(0, (now - closedMs) / 86_400_000) : 999;

  const rvol = Number.isFinite(s2?.rvol) ? s2.rvol : 1;
  const rankScore =
    (s2?.templatePass ? 40 : 0) +
    (s2?.stage === 2 ? 20 : s2?.stage === 1 ? 8 : 0) +
    (Number.isFinite(s2?.score) ? s2.score * 5 : 0) +
    (Number.isFinite(dr?.totalScore) ? dr.totalScore * 2 : 0) +
    (rvol >= 1.3 ? 10 : 0) +
    (ret20d > 0 ? Math.min(10, ret20d) : Math.max(-6, ret20d * 0.25)) +
    (ageDays <= 10 ? 12 : 0);

  return {
    asset,
    symbol: asset.symbol,
    bars,
    price,
    changePct,
    closedMs,
    rankScore: Number(rankScore.toFixed(4)),
    templatePass: Boolean(s2?.templatePass),
    stage: s2?.stage ?? null,
    score: s2?.score ?? null,
  };
}

async function readJsonCache(db, key, now) {
  try {
    const row = await db.first('SELECT payload_json, expires_at FROM provider_cache WHERE id = ? AND expires_at > ?', key, now);
    return row ? JSON.parse(row.payload_json) : null;
  } catch {
    return null;
  }
}

async function writeJsonCache(db, key, payload, expiresAt) {
  try {
    await db.run(
      'INSERT INTO provider_cache VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, expires_at = excluded.expires_at',
      key,
      JSON.stringify(payload),
      expiresAt
    );
  } catch {}
}

export async function loadStoredSeriesMap(market, catalog, { db = storage, now = Date.now(), evidence = {} } = {}) {
  const cacheKey = `${market}:${catalog.map((a) => a.symbol).slice(0, 5).join(',')}:${catalog.length}`;
  const mem = memorySeriesCache.get(cacheKey);
  if (mem && now - mem.at < MEMORY_CACHE_TTL_MS) return mem.map;

  const bySymbol = new Map();
  const symbols = catalog.map((a) => a.symbol);
  if (!symbols.length) return bySymbol;

  // 1. Bulk-read all archived 1d candles in bounded symbol chunks so D1 never exceeds response/row caps
  try {
    const grouped = new Map();
    for (let i = 0; i < symbols.length; i += 50) {
      const chunk = symbols.slice(i, i + 50);
      const rows = await db.all(
        "SELECT symbol, time, bar_json, source FROM scanner_candles WHERE timeframe = '1d' AND symbol IN (SELECT value FROM json_each(?)) ORDER BY symbol ASC, time ASC",
        JSON.stringify(chunk)
      );
      for (const row of rows || []) {
        const providerId = providerFor(row.source);
        if (providerId === 'unknown' || displayRights(evidence, market, providerId, now) !== 'CONFIRMED') continue;
        let parsed;
        try {
          parsed = JSON.parse(row.bar_json);
        } catch {
          continue;
        }
        const key = row.symbol+'|'+providerId;
        const entry = grouped.get(key) ?? { symbol: row.symbol, source: row.source, providerId, bars: [] };
        entry.bars.push({
          time: row.time,
          open: parsed.open,
          high: parsed.high,
          low: parsed.low,
          close: parsed.close,
          volume: parsed.volume ?? 0,
        });
        grouped.set(key, entry);
      }
    }
    for (const entry of grouped.values()) {
      const bars = normalizeClosedBars(entry.bars, market, now);
      const existing = bySymbol.get(entry.symbol);
      const last = bars.at(-1)?.time;
      if (!last || (existing && (last < existing.bars.at(-1).time || (last === existing.bars.at(-1).time && bars.length <= existing.bars.length)))) continue;
      bySymbol.set(entry.symbol, {
        symbol: entry.symbol,
        source: entry.source,
        providerId: entry.providerId,
        receivedAt: new Date(candleClosedAt(bars.at(-1), '1d', market)).toISOString(),
        bars,
        fallback: true,
      });
    }
  } catch {}

  // 2. Merge newer provider_cache 1d chart-snapshot-v1 entries in bounded chunks (skips 4h & avoids Worker memory caps)
  try {
    const keyRows = await db.all(
      'SELECT id FROM provider_cache WHERE id LIKE ? AND id LIKE ? AND expires_at > ?',
      `chart-snapshot-v1:${market}:%`,
      '%:1d',
      now
    );
    const ids = (keyRows || []).map((r) => r.id).filter(Boolean);
    for (let i = 0; i < ids.length; i += 35) {
      const chunkIds = ids.slice(i, i + 35);
      const snaps = await db.all(
        'SELECT payload_json FROM provider_cache WHERE id IN (SELECT value FROM json_each(?))',
        JSON.stringify(chunkIds)
      );
      for (const row of snaps || []) {
        let wrapper;
        try {
          wrapper = JSON.parse(row.payload_json);
        } catch {
          continue;
        }
        const series = wrapper?.series;
        if (!series?.symbol || !Array.isArray(series.bars)) continue;
        const providerId = providerFor(series.source);
        if (providerId === 'unknown' || displayRights(evidence, market, providerId, now) !== 'CONFIRMED') continue;
        const bars = normalizeClosedBars(series.bars, market, now);
        if (!bars.length) continue;
        const existing = bySymbol.get(series.symbol);
        if (!existing || bars.at(-1).time >= existing.bars.at(-1).time) {
          bySymbol.set(series.symbol, {
            symbol: series.symbol,
            source: series.source,
            providerId,
            receivedAt: series.receivedAt ?? new Date(now).toISOString(),
            bars,
            fallback: true,
          });
        }
      }
    }
  } catch {}

  memorySeriesCache.set(cacheKey, { at: now, map: bySymbol });
  return bySymbol;
}

async function backfillBatch(market, universe, catalog, bySymbol, { db = storage, now = Date.now(), evidence = {}, fetchSeries = null } = {}) {
  if (typeof fetchSeries !== 'function') return;
  const cursorKey = `universe-sync-cursor-v1:${market}:${universe}`;
  const cursorState = (await readJsonCache(db, cursorKey, now)) ?? { nextIndex: 0 };

  const missing = catalog.filter((a) => !bySymbol.has(a.symbol));
  if (!missing.length) return;

  const start = cursorState.nextIndex % missing.length;
  const priority = new Set(fallbackPreferredSymbols(market, universe));
  const prioritized = bySymbol.size === 0 ? missing.filter((a) => priority.has(a.symbol)) : [];
  const rotated = [...missing.slice(start), ...missing.slice(0, start)].filter((a) => !prioritized.includes(a));
  const batch = [...prioritized, ...rotated].slice(0, SYNC_BATCH_SIZE);

  for (let i = 0; i < batch.length; i += 4) {
    const chunk = batch.slice(i, i + 4);
    await Promise.allSettled(
      chunk.map(async (asset) => {
        const series = await fetchSeries(asset, market, now);
        if (!series?.bars?.length) return;
        const providerId = providerFor(series.source);
        if (providerId === 'unknown' || displayRights(evidence, market, providerId, now) !== 'CONFIRMED') return;
        const bars = normalizeClosedBars(series.bars, market, now);
        if (!bars.length) return;
        bySymbol.set(asset.symbol, {
          symbol: asset.symbol,
          source: series.source,
          providerId,
          receivedAt: series.receivedAt ?? new Date(now).toISOString(),
          bars,
          fallback: true,
        });
        await archiveCandles(asset.symbol, '1d', { ...series, bars }).catch(() => {});
      })
    );
  }

  await writeJsonCache(db, cursorKey, { nextIndex: (start + batch.length) % Math.max(1, missing.length) }, now + 30 * 86_400_000);
  memorySeriesCache.clear();
}

export async function loadFullUniverseInputs(
  market,
  {
    universe = 'default',
    now = Date.now(),
    evidence = {},
    db = storage,
    assets = ALL_ASSETS,
    fetchSeries = null,
    quotaSize = QUOTA_ROSTER_SIZE,
    allowBackfill = process.env.STORAGE_PROVIDER !== 'd1',
  } = {}
) {
  const catalog = universeAssetsFor(market, universe, assets);
  if (!catalog.length) return [];

  const dayKey = dayKeyForMarket(market, now);
  const dailyRosterKey = `universe-daily-roster-v2:${market}:${universe}:${dayKey}`;
  const historyKey = `universe-recent-picks-v2:${market}:${universe}`;

  // Fast path: if today's full non-repeating roster is already persisted, load bars ONLY for those <=8 symbols.
  const existingDaily = await readJsonCache(db, dailyRosterKey, now);
  const existingEnough = !existingDaily || (existingDaily.evaluatedTotal ?? 0) >= Math.min(catalog.length, 20);
  if (existingDaily && existingEnough && Array.isArray(existingDaily.pickedSymbols) && existingDaily.pickedSymbols.length > 0) {
    const pickedAssetList = existingDaily.pickedSymbols
      .map((s) => catalog.find((a) => a.symbol === s))
      .filter(Boolean)
      .slice(0, quotaSize);
    if (pickedAssetList.length) {
      const fastSeries = await loadStoredSeriesMap(market, pickedAssetList, { db, now, evidence });
      const fastScored = [];
      for (const asset of pickedAssetList) {
        const entry = fastSeries.get(asset.symbol);
        if (!entry) continue;
        const result = scoreEvaluatedCandidate(asset, entry.bars, now);
        if (result) fastScored.push({ ...result, entry });
      }
      if (fastScored.length >= Math.min(quotaSize, pickedAssetList.length)) {
        const pickedSet = new Set(fastScored.map((s) => s.symbol));
        setActiveDailyRoster(market, universe, [...fastScored.map((s) => s.asset), ...catalog.filter((a) => !pickedSet.has(a.symbol))]);
        const fastInputs = fastScored.map(({ asset, symbol, bars, price, changePct, closedMs, entry }) => ({
          market,
          symbol,
          instrumentId: asset.instrumentId,
          assetType: market === 'us' && asset.sectionId === 'US_ETFS' ? 'ETF' : undefined,
          providerId: entry.providerId,
          providerState: 'READY',
          dataMode: 'EOD',
          dataKind: dataKindFor(market, asset),
          available: true,
          attempted: true,
          qualityVerified: false,
          closed: true,
          fallback: entry.fallback !== false,
          failureCode: null,
          dataAsOf: Number.isFinite(closedMs) ? new Date(closedMs).toISOString() : null,
          observedAt: null,
          receivedAt: entry.receivedAt,
          data: { price, changePct, bars, timeframe: '1d' },
        }));
        for (const asset of catalog) {
          if (pickedSet.has(asset.symbol)) continue;
          fastInputs.push(emptyNativeInput(asset, market));
        }
        Object.defineProperty(fastInputs, 'scanSummary', {
          value: {
            catalogTotal: existingDaily.catalogTotal ?? catalog.length,
            evaluatedTotal: existingDaily.evaluatedTotal ?? fastScored.length,
            selectedPoolSize: fastScored.length,
            excludedRecentCount: existingDaily.excludedCount ?? 0,
            dayKey,
            nonRepeatingCycle: true,
          },
          enumerable: false,
        });
        return fastInputs;
      }
    }
  }

  const bySymbol = await loadStoredSeriesMap(market, catalog, { db, now, evidence });

  if (allowBackfill && bySymbol.size < Math.min(catalog.length, 24) && typeof fetchSeries === 'function') {
    await backfillBatch(market, universe, catalog, bySymbol, { db, now, evidence, fetchSeries });
  }

  const scored = [];
  for (const asset of catalog) {
    const entry = bySymbol.get(asset.symbol);
    if (!entry) continue;
    const result = scoreEvaluatedCandidate(asset, entry.bars, now);
    if (result) scored.push({ ...result, entry });
  }

  // Fallback to default ordered assets if zero symbols have archived data yet
  if (!scored.length) {
    const fallbackSyms = fallbackPreferredSymbols(market, universe);
    const ordered = fallbackSyms.length
      ? fallbackSyms.map((s) => catalog.find((a) => a.symbol === s) ?? { id: market, symbol: s, instrumentId: `${market.toUpperCase()}:${s}` })
      : catalog.slice(0, quotaSize);
    setActiveDailyRoster(market, universe, ordered);
    return ordered.map((a) => emptyNativeInput(a, market));
  }

  scored.sort((a, b) => b.rankScore - a.rankScore || a.symbol.localeCompare(b.symbol));

  const scoredBySymbol = new Map(scored.map((s) => [s.symbol, s]));
  let pickedSymbols = null;
  let excludedCount = 0;

  if (existingDaily && Array.isArray(existingDaily.pickedSymbols)) {
    const valid = existingDaily.pickedSymbols.filter((s) => scoredBySymbol.has(s));
    if (valid.length >= Math.min(quotaSize, scored.length)) {
      pickedSymbols = valid.slice(0, quotaSize);
      excludedCount = existingDaily.excludedCount ?? 0;
    }
  }

  if (!pickedSymbols) {
    const history = (await readJsonCache(db, historyKey, now)) ?? { recent: [], lastDay: null };
    const prevRecent = Array.isArray(history.recent) ? history.recent : [];
    const maxHistoryWindow = Math.max(0, Math.min(scored.length - Math.min(quotaSize, scored.length), 80));
    const exclusionPool = prevRecent.slice(-maxHistoryWindow);
    let excludedSet = new Set(exclusionPool);

    let fresh = scored.filter((s) => !excludedSet.has(s.symbol));
    let nextRecentBase = prevRecent;
    if (fresh.length < Math.min(quotaSize, scored.length)) {
      // Completed a full non-repeating cycle across the universe: keep only most recent day's picks excluded so consecutive days never repeat.
      const lastDayPicks = prevRecent.slice(-quotaSize);
      excludedSet = new Set(lastDayPicks);
      fresh = scored.filter((s) => !excludedSet.has(s.symbol));
      nextRecentBase = lastDayPicks;
    }

    const remaining = scored.filter((s) => !fresh.includes(s));
    const chosen = [...fresh, ...remaining].slice(0, quotaSize);
    pickedSymbols = chosen.map((c) => c.symbol);
    excludedCount = excludedSet.size;

    const updatedRecent = [...nextRecentBase, ...pickedSymbols].slice(-Math.max(quotaSize * 12, 96));
    await writeJsonCache(db, historyKey, { recent: updatedRecent, lastDay: dayKey }, now + 90 * 86_400_000);
    await writeJsonCache(
      db,
      dailyRosterKey,
      { pickedSymbols, excludedCount, evaluatedTotal: scored.length, catalogTotal: catalog.length, dayKey },
      now + 36 * 3600_000
    );
  }

  const pickedAssets = pickedSymbols.map((s) => scoredBySymbol.get(s).asset);
  const pickedSet = new Set(pickedSymbols);
  const orderedCatalog = [...pickedAssets, ...catalog.filter((a) => !pickedSet.has(a.symbol))];
  setActiveDailyRoster(market, universe, orderedCatalog);

  const inputs = pickedSymbols.map((sym) => {
    const item = scoredBySymbol.get(sym);
    const { asset, bars, price, changePct, closedMs, entry } = item;
    return {
      market,
      symbol: sym,
      instrumentId: asset.instrumentId,
      assetType: market === 'us' && asset.sectionId === 'US_ETFS' ? 'ETF' : undefined,
      providerId: entry.providerId,
      providerState: 'READY',
      dataMode: 'EOD',
      dataKind: dataKindFor(market, asset),
      available: true,
      attempted: true,
      qualityVerified: false,
      closed: true,
      fallback: entry.fallback !== false,
      failureCode: null,
      dataAsOf: Number.isFinite(closedMs) ? new Date(closedMs).toISOString() : null,
      observedAt: null,
      receivedAt: entry.receivedAt,
      data: {
        price,
        changePct,
        bars,
        timeframe: '1d',
      },
    };
  });

  // Append remaining catalog entries as unprojected placeholders AFTER index `quotaSize-1`
  // so handlers' symbol validation recognizes the full catalog while projectEnvelope still slices strictly to ENTITLEMENT_CAPS.
  for (const asset of catalog) {
    if (pickedSet.has(asset.symbol)) continue;
    inputs.push(emptyNativeInput(asset, market));
  }

  // Attach non-schema metadata on array for compatibility views only (projectEnvelope ignores it)
  Object.defineProperty(inputs, 'scanSummary', {
    value: {
      catalogTotal: catalog.length,
      evaluatedTotal: scored.length,
      selectedPoolSize: pickedSymbols.length,
      excludedRecentCount: excludedCount,
      dayKey,
      nonRepeatingCycle: true,
    },
    enumerable: false,
  });

  return inputs;
}
