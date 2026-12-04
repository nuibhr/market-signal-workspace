import { storage } from '../storage/database.mjs';
import { ALL_ASSETS } from '../markets/catalog.mjs';
import { computeHistorical2RStats } from '../market-data/contracts/v1/adapters.mjs';
import { COST_MODES, STRATEGY_VARIANTS, RR_VARIANTS } from './calibrated-2r.mjs';

export const BACKTEST_MARKETS = ['thai', 'dr', 'us'];
const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map();

function normalizeMarket(market) {
  const m = String(market || '').trim().toLowerCase();
  return BACKTEST_MARKETS.includes(m) ? m : null;
}

function normalizeStrategy(strategy) {
  const s = String(strategy || 'swing').trim().toLowerCase();
  return STRATEGY_VARIANTS[s] ? s : 'swing';
}

function normalizeRrMode(rrMode) {
  const r = String(rrMode || 'standard').trim().toLowerCase();
  return RR_VARIANTS[r] ? r : 'standard';
}

function normalizeCostMode(costMode) {
  const c = String(costMode || 'real').trim().toLowerCase();
  return COST_MODES[c] ? c : 'real';
}

function buildAssetLookup(market) {
  const list = [];
  const seen = new Set();
  for (const asset of ALL_ASSETS) {
    if (asset.id !== market || !asset.symbol || seen.has(asset.symbol)) continue;
    seen.add(asset.symbol);
    list.push({
      symbol: asset.symbol,
      keys: [asset.symbol, `${asset.symbol}.BK`, asset.instrumentId].filter(Boolean),
    });
  }
  return list;
}

export function clearUniverseBacktestCache() {
  cache.clear();
}

export async function loadUniverseBacktest(market, { refresh = false, strategy = 'swing', rrMode = 'standard', costMode = 'real', db = storage } = {}) {
  const normalized = normalizeMarket(market);
  if (!normalized) throw new Error('INVALID_MARKET');
  const strategyId = normalizeStrategy(strategy);
  const rrId = normalizeRrMode(rrMode);
  const costId = normalizeCostMode(costMode);
  const cacheKey = `${normalized}:${strategyId}:${rrId}:${costId}`;

  const now = Date.now();
  const cached = cache.get(cacheKey);
  if (!refresh && cached && now - cached.ts < CACHE_TTL_MS) {
    return cached.payload;
  }

  const assets = buildAssetLookup(normalized);
  const symbolKeys = new Set();
  for (const a of assets) {
    for (const k of a.keys) symbolKeys.add(k);
  }

  const rowsRaw = await db.all(
    `SELECT symbol, time, bar_json FROM scanner_candles WHERE timeframe = ? ORDER BY symbol, time`,
    '1d'
  );

  const barsBySymbol = new Map();
  for (const r of rowsRaw || []) {
    if (!symbolKeys.has(r.symbol)) continue;
    let bar;
    try {
      bar = typeof r.bar_json === 'string' ? JSON.parse(r.bar_json) : r.bar_json;
    } catch {
      continue;
    }
    if (!bar || !(Number(bar.close) > 0) || !(Number(bar.open) > 0)) continue;
    let arr = barsBySymbol.get(r.symbol);
    if (!arr) {
      arr = [];
      barsBySymbol.set(r.symbol, arr);
    }
    arr.push({
      time: r.time,
      open: Number(bar.open),
      high: Number(bar.high),
      low: Number(bar.low),
      close: Number(bar.close),
      volume: Number(bar.volume || 0),
    });
  }

  const universeRows = [];
  for (const a of assets) {
    let bars = null;
    for (const k of a.keys) {
      if (barsBySymbol.has(k)) {
        bars = barsBySymbol.get(k);
        break;
      }
    }
    if (bars && bars.length >= 40) {
      universeRows.push({ symbol: a.symbol, bars });
    }
  }

  const trackRecord = computeHistorical2RStats(universeRows, normalized, { strategy: strategyId, rrMode: rrId, costMode: costId });
  const payload = {
    status: trackRecord?.closed ? 'available' : 'empty',
    market: normalized,
    strategy: strategyId,
    rrMode: rrId,
    costMode: costId,
    universeSize: universeRows.length,
    catalogSize: assets.length,
    cachedAt: new Date(now).toISOString(),
    trackRecord,
  };

  cache.set(cacheKey, { ts: now, payload });
  return payload;
}
