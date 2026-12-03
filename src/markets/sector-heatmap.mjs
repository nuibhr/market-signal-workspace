import { storage } from '../storage/database.mjs';
import { ALL_ASSETS } from './catalog.mjs';
import { resolveDrTheme, resolveThaiSector } from './thai-dr-sectors.mjs';

const ALLOWED_MARKETS = new Set(['thai', 'dr']);
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();

function round2(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function buildAssetEntries(market) {
  const seen = new Set();
  const list = [];
  for (const asset of ALL_ASSETS) {
    if (asset.id !== market || !asset.symbol) continue;
    const sym = String(asset.symbol).trim().toUpperCase();
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    const keys = [sym, `${sym}.BK`, asset.instrumentId].filter(Boolean);
    list.push({
      symbol: sym,
      name: asset.name || sym,
      sector: asset.sector || null,
      sectorLabel: asset.sectorLabel || null,
      keys,
    });
  }
  return list;
}

export function clearSectorHeatmapCache() {
  cache.clear();
}

export function computeSymbolHeatmapMetrics(bars) {
  if (!Array.isArray(bars) || !bars.length) return null;
  const last = bars[bars.length - 1];
  const price = Number(last?.close);
  if (!Number.isFinite(price) || price <= 0) return null;

  const prev1 = bars.length >= 2 ? Number(bars[bars.length - 2]?.close) : null;
  const prev5 = bars.length >= 6 ? Number(bars[bars.length - 6]?.close) : null;
  const prev20 = bars.length >= 21 ? Number(bars[bars.length - 21]?.close) : null;

  const changePct = prev1 > 0 ? round2(((price - prev1) / prev1) * 100) : null;
  const change5dPct = prev5 > 0 ? round2(((price - prev5) / prev5) * 100) : null;
  const change20dPct = prev20 > 0 ? round2(((price - prev20) / prev20) * 100) : null;

  const lastVol = Number(last?.volume || 0);
  let rvol = null;
  if (bars.length >= 6 && lastVol > 0) {
    const lookback = bars.slice(Math.max(0, bars.length - 21), bars.length - 1);
    const vols = lookback.map((b) => Number(b?.volume || 0)).filter((v) => v > 0);
    if (vols.length >= 5) {
      const avgVol = vols.reduce((a, b) => a + b, 0) / vols.length;
      if (avgVol > 0) rvol = round2(lastVol / avgVol);
    }
  }

  const turnover = lastVol > 0 ? Math.round(price * lastVol) : 0;

  return {
    price: round2(price),
    changePct,
    changePercent: changePct,
    change5dPct,
    change20dPct,
    rvol,
    volume: lastVol,
    turnover,
    asOf: String(last?.time || '').slice(0, 10) || null,
  };
}

export async function loadSectorHeatmap(market = 'thai', { refresh = false, db = storage } = {}) {
  const m = String(market || 'thai').trim().toLowerCase();
  if (!ALLOWED_MARKETS.has(m)) {
    throw new Error('INVALID_MARKET');
  }

  const now = Date.now();
  const hit = cache.get(m);
  if (!refresh && hit && now - hit.ts < CACHE_TTL_MS) {
    return hit.payload;
  }

  const assets = buildAssetEntries(m);
  const keyToAsset = new Map();
  for (const a of assets) {
    for (const k of a.keys) keyToAsset.set(k, a);
  }

  // Pull only recent ~45 calendar days of 1D bars (enough for 20+ trading days, very fast!)
  const maxDayRows = await db.all(`SELECT MAX(time) AS maxTime FROM scanner_candles WHERE timeframe = ?`, '1d');
  const maxDayRow = maxDayRows?.[0];
  const maxTime = String(maxDayRow?.maxTime || '').slice(0, 10);
  let cutoff = '2025-01-01';
  if (/^\d{4}-\d{2}-\d{2}$/.test(maxTime)) {
    const dt = new Date(`${maxTime}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - 50);
    cutoff = dt.toISOString().slice(0, 10);
  }

  const rawRows = await db.all(
    `SELECT symbol, time, bar_json FROM scanner_candles WHERE timeframe = ? AND time >= ? ORDER BY symbol, time`,
    '1d',
    cutoff
  );

  const barsBySymbol = new Map();
  for (const r of rawRows || []) {
    const asset = keyToAsset.get(r.symbol);
    if (!asset) continue;
    let bar;
    try {
      bar = typeof r.bar_json === 'string' ? JSON.parse(r.bar_json) : r.bar_json;
    } catch {
      continue;
    }
    const close = Number(bar?.close);
    if (!Number.isFinite(close) || close <= 0) continue;
    let arr = barsBySymbol.get(asset.symbol);
    if (!arr) {
      arr = [];
      barsBySymbol.set(asset.symbol, arr);
    }
    arr.push({
      time: r.time,
      open: Number(bar.open || close),
      high: Number(bar.high || close),
      low: Number(bar.low || close),
      close,
      volume: Number(bar.volume || 0),
    });
  }

  const rows = [];
  let latestAsOf = null;
  for (const a of assets) {
    const bars = barsBySymbol.get(a.symbol);
    if (!bars?.length) continue;
    const metrics = computeSymbolHeatmapMetrics(bars);
    if (!metrics) continue;
    if (metrics.asOf && (!latestAsOf || metrics.asOf > latestAsOf)) {
      latestAsOf = metrics.asOf;
    }
    const group =
      m === 'dr'
        ? resolveDrTheme(a.symbol, a.name)
        : resolveThaiSector(a.symbol, a.sector, a.sectorLabel);
    rows.push({
      symbol: a.symbol,
      name: a.name,
      market: m,
      sector: a.sector || group.label,
      sectorLabel: group.shortLabel || group.label,
      groupId: group.id,
      groupLabel: group.shortLabel || group.label,
      ...metrics,
    });
  }

  const payload = {
    ok: true,
    status: rows.length ? 'available' : 'empty',
    market: m,
    count: rows.length,
    catalogCount: assets.length,
    asOf: latestAsOf,
    rows,
  };

  cache.set(m, { ts: now, payload });
  return payload;
}
