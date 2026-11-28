import { webullSignedGet } from './us-live-quotes.mjs';

const INTEL_TTL_MS = 5 * 60_000;
const cache = new Map();
const inflight = new Map();

function coalesce(key, loader, disableCache = false) {
  if (disableCache) return loader();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.value);
  if (inflight.has(key)) return inflight.get(key);
  const job = loader()
    .then(value => {
      if (value) cache.set(key, { value, expiresAt: Date.now() + INTEL_TTL_MS });
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeSymbol(symbol) {
  const clean = String(symbol || '').trim().toUpperCase();
  return /^[A-Z][A-Z0-9.-]{0,11}$/.test(clean) ? clean : '';
}

export async function getWebullMarketSectors(options = {}) {
  return coalesce('SECTORS:US', async () => {
    const raw = await webullSignedGet('/openapi/market-data/screener/market-sectors', { category: 'US_STOCK' }, options);
    if (!Array.isArray(raw)) return null;
    const sectors = raw
      .filter(item => item && typeof item === 'object')
      .map(item => {
        const chg = num(item.change_ratio);
        const leader = Array.isArray(item.data) && item.data[0] ? item.data[0] : {};
        return {
          id: String(item.id || ''),
          name: String(item.name || ''),
          changePercent: chg !== null ? Number((chg * 100).toFixed(2)) : null,
          advanced: Math.trunc(num(item.advanced) || 0),
          declined: Math.trunc(num(item.declined) || 0),
          flat: Math.trunc(num(item.flat) || 0),
          volume: Math.trunc(num(item.volume) || 0),
          leaderSymbol: leader?.symbol || null,
          leaderName: leader?.name || null,
        };
      });
    return sectors.length ? sectors : null;
  }, Boolean(options.fetcher));
}

export async function getWebullMostActive(rankType = 'RELATIVE_VOLUME_10D', options = {}) {
  return coalesce(`ACTIVE:${rankType}`, async () => {
    const raw = await webullSignedGet(
      '/openapi/market-data/screener/top-active',
      { category: 'US_STOCK', rank_type: rankType, page_size: '20' },
      { ...options, version: 'v2' }
    );
    const rows = Array.isArray(raw?.data) ? raw.data : [];
    const items = rows
      .filter(r => r && r.symbol && num(r.price) > 0)
      .map(r => {
        const price = Number(num(r.price).toFixed(2));
        const chg = num(r.change);
        const prev = chg !== null ? price - chg : null;
        const changePercent = prev && prev > 0 ? Number(((chg / prev) * 100).toFixed(2)) : null;
        return {
          symbol: String(r.symbol).toUpperCase(),
          name: r.name || r.symbol,
          price,
          changePercent,
          volume: Math.trunc(num(r.volume) || 0),
          relativeVolume10d: num(r.relative_volume_10d),
          turnoverRate: num(r.turnover_rate),
        };
      });
    return items.length ? items : null;
  }, Boolean(options.fetcher));
}

export async function getWebullSymbolIntel(symbol, options = {}) {
  const clean = normalizeSymbol(symbol);
  if (!clean) return null;
  return coalesce(`INTEL:${clean}`, async () => {
    const query = { symbol: clean, category: 'US_STOCK' };
    const [rateRaw, ptRaw, cfRaw, earnRaw, indRaw] = await Promise.all([
      webullSignedGet('/market-data/fundamentals/analysis/ratings/get', query, options),
      webullSignedGet('/market-data/fundamentals/analysis/target-prices/get', query, options),
      webullSignedGet('/market-data/fundamentals/capital-flows/get', query, options),
      webullSignedGet('/market-data/fundamentals/earnings-calendars/list', query, options),
      webullSignedGet('/market-data/fundamentals/industry-comparisons/get', query, options),
    ]);

    if (!rateRaw && !ptRaw && !cfRaw && !earnRaw && !indRaw) return null;

    const out = { ok: true, symbol: clean };
    if (rateRaw && typeof rateRaw === 'object') {
      out.analystRating = {
        total: Math.trunc(num(rateRaw.number) || 0),
        strongBuy: Math.trunc(num(rateRaw.strong_buy) || 0),
        buy: Math.trunc(num(rateRaw.buy) || 0),
        hold: Math.trunc(num(rateRaw.hold) || 0),
        sell: Math.trunc(num(rateRaw.sell) || 0),
        underPerform: Math.trunc(num(rateRaw.under_perform) || 0),
      };
    }
    if (ptRaw && typeof ptRaw === 'object') {
      const mean = num(ptRaw.mean);
      const median = num(ptRaw.median);
      const high = num(ptRaw.high);
      const low = num(ptRaw.low);
      out.targetPrice = {
        mean: mean ? Number(mean.toFixed(2)) : null,
        median: median ? Number(median.toFixed(2)) : null,
        high: high ? Number(high.toFixed(2)) : null,
        low: low ? Number(low.toFixed(2)) : null,
      };
    }
    if (Array.isArray(cfRaw)) {
      const capitalFlow = cfRaw.slice(-5).map(row => {
        const li = num(row.large_in) || 0;
        const lo = num(row.large_out) || 0;
        const mi = num(row.medium_in) || 0;
        const mo = num(row.medium_out) || 0;
        const si = num(row.small_in) || 0;
        const so = num(row.small_out) || 0;
        return {
          date: String(row.date || ''),
          largeIn: Math.round(li),
          largeOut: Math.round(lo),
          largeNet: Math.round(li - lo),
          mediumNet: Math.round(mi - mo),
          smallNet: Math.round(si - so),
        };
      });
      out.capitalFlow = capitalFlow;
      out.largeNet5d = capitalFlow.reduce((sum, d) => sum + d.largeNet, 0);
      out.smallNet5d = capitalFlow.reduce((sum, d) => sum + d.smallNet, 0);
    }
    if (Array.isArray(earnRaw) && earnRaw.length > 0) {
      const latest = earnRaw[0];
      if (latest && typeof latest === 'object') {
        out.earnings = {
          expectedDate: latest.expected_publish_date || null,
          epsActual: num(latest.eps_actual),
          epsEst: num(latest.eps_est),
          revActual: num(latest.rev_actual),
          revEst: num(latest.rev_est),
        };
      }
    }
    if (indRaw && typeof indRaw === 'object') {
      out.industryName = indRaw.industry_name || null;
    }
    return out;
  }, Boolean(options.fetcher));
}

export async function getWebullEtfHoldings(symbol, options = {}) {
  const clean = normalizeSymbol(symbol);
  if (!clean) return null;
  return coalesce(`ETF:${clean}`, async () => {
    const query = { symbol: clean, category: 'US_STOCK' };
    const [holdRaw, allocRaw] = await Promise.all([
      webullSignedGet('/market-data/fundamentals/fund-holdings/get', query, options),
      webullSignedGet('/market-data/fundamentals/fund-allocations/get', query, options),
    ]);

    if (!Array.isArray(holdRaw) && !Array.isArray(allocRaw)) return null;

    const holdings = Array.isArray(holdRaw)
      ? holdRaw
          .filter(h => h && (h.target_symbol || h.stock_name))
          .slice(0, 15)
          .map(h => ({
            symbol: h.target_symbol ? String(h.target_symbol).toUpperCase() : null,
            name: String(h.stock_name || h.target_symbol || ''),
            weightPct: num(h.share_held_pct) !== null ? Number(num(h.share_held_pct).toFixed(2)) : null,
            changePct: num(h.share_held_chg_pct) !== null ? Number(num(h.share_held_chg_pct).toFixed(2)) : null,
          }))
      : [];

    const latestAlloc = Array.isArray(allocRaw) && allocRaw[0] ? allocRaw[0] : null;
    const allocation = latestAlloc
      ? {
          date: latestAlloc.date || null,
          aum: num(latestAlloc.aum),
          stockRatio: num(latestAlloc.stock?.ratio),
          bondRatio: num(latestAlloc.bond?.ratio),
          cashRatio: num(latestAlloc.cash?.ratio),
        }
      : null;

    return { symbol: clean, holdings, allocation };
  }, Boolean(options.fetcher));
}

export async function getWebullSmartMoneyRadar(symbols = [], options = {}) {
  const cleanList = [...new Set(symbols.map(normalizeSymbol).filter(Boolean))].slice(0, 16);
  const results = [];
  for (let i = 0; i < cleanList.length; i += 2) {
    const chunk = cleanList.slice(i, i + 2);
    const settled = await Promise.all(chunk.map(sym => getWebullSymbolIntel(sym, options)));
    for (const item of settled) {
      if (item) results.push(item);
    }
    if (i + 2 < cleanList.length) {
      await new Promise(r => setTimeout(r, 120));
    }
  }
  return results;
}
