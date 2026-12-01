import { buildTfexContracts, TFEX_PRODUCTS } from '../markets/tfex-contracts.mjs';
import { createTfexClient } from '../market-data/settrade.mjs';
import { rightsEvidence } from '../market-data/contracts/v1/runtime.mjs';
import { displayRights } from '../market-data/contracts/v1/pipeline.mjs';
import { ENGINE_VERSION, scanSetup } from './engine.mjs';
import { atr, ema, pivots, vwap } from './indicators.mjs';

const QUOTE_TTL_MS = 45_000;
const SNAPSHOT_TTL_MS = 60_000;

const cache = {
  quotes: { data: null, expiresAt: 0, inflight: null },
  snapshots: new Map(), // root -> { data, expiresAt, inflight }
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PRODUCT_COSTS = Object.freeze({
  S50: { feePerSide: 26, slippageTicks: 1, margin: 14000, maxSpreadTicks: 3, priceUnit: 'จุด' },
  GO: { feePerSide: 47, slippageTicks: 1, margin: 22500, maxSpreadTicks: 5, priceUnit: 'USD/oz' },
  SVF: { feePerSide: 47, slippageTicks: 1, margin: 12000, maxSpreadTicks: 5, priceUnit: 'USD/oz' },
  USD: { feePerSide: 12, slippageTicks: 1, margin: 1400, maxSpreadTicks: 5, priceUnit: 'THB/USD' },
});

export function liveTfexDisplayAllowed(env = process.env, nowMs = Date.now()) {
  if (env.TFEX_DISPLAY_RIGHTS_CONFIRMED !== 'true') return false;
  if (!env.TFEX_APP_ID || !env.TFEX_API_SECRET) return false;
  return displayRights(rightsEvidence(env), 'tfex', 'settrade', nowMs) === 'CONFIRMED';
}

export function resolveFrontContracts(nowMs = Date.now()) {
  const contracts = buildTfexContracts(nowMs);
  const byRoot = {};
  for (const root of ['S50', 'GO', 'SVF', 'USD']) {
    const match = contracts.find((c) => c.root === root);
    if (match) byRoot[root] = match;
  }
  return byRoot;
}

export async function loadLiveTfexQuotes({ env = process.env, force = false } = {}) {
  const nowMs = Date.now();
  if (!liveTfexDisplayAllowed(env, nowMs)) {
    return { available: false, reason: 'DISPLAY_RIGHTS_NOT_CONFIRMED', quotes: [], fetchedAt: new Date(nowMs).toISOString() };
  }
  if (!force && cache.quotes.data && cache.quotes.expiresAt > nowMs) {
    return cache.quotes.data;
  }
  if (cache.quotes.inflight) return cache.quotes.inflight;

  cache.quotes.inflight = (async () => {
    try {
      const client = createTfexClient({ env, marketDataJob: true });
      const front = resolveFrontContracts(nowMs);
      const quotes = [];
      for (const root of ['S50', 'GO', 'SVF', 'USD']) {
        const contract = front[root];
        if (!contract) continue;
        try {
          const q = await client.getQuote(contract.symbol);
          if (q && Number.isFinite(q.price) && q.price > 0) {
            quotes.push({
              root,
              symbol: contract.symbol,
              name: contract.name,
              price: q.price,
              change: q.change ?? null,
              changePercent: q.changePercent ?? null,
              bid: q.bid ?? null,
              ask: q.ask ?? null,
              volume: q.volume ?? null,
              openInterest: q.openInterest ?? null,
              marketStatus: q.marketStatus ?? null,
              observedAt: q.observedAt ?? null,
              source: q.source || 'Settrade TFEX Open API',
            });
          }
        } catch {
          // Keep partial success if one symbol is temporarily unavailable
        }
        await wait(120);
      }

      if (quotes.length) {
        const result = {
          available: true,
          source: 'Settrade TFEX Open API',
          quotes,
          fetchedAt: new Date().toISOString(),
        };
        cache.quotes.data = result;
        cache.quotes.expiresAt = Date.now() + QUOTE_TTL_MS;
        return result;
      }
      if (cache.quotes.data) return cache.quotes.data;
      return { available: false, reason: 'QUOTES_UNAVAILABLE', quotes: [], fetchedAt: new Date().toISOString() };
    } finally {
      cache.quotes.inflight = null;
    }
  })();

  return cache.quotes.inflight;
}

function normalizeBarList(rawBars) {
  if (!Array.isArray(rawBars)) return [];
  const seen = new Map();
  for (const b of rawBars) {
    if (!b) continue;
    const t = typeof b.time === 'number'
      ? (b.time > 1e12 ? Math.floor(b.time / 1000) : b.time)
      : (typeof b.time === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.time) ? b.time : Math.floor(Date.parse(b.time) / 1000));
    if (typeof t === 'number' && !Number.isFinite(t)) continue;
    const o = Number(b.open);
    const h = Number(b.high);
    const l = Number(b.low);
    const c = Number(b.close);
    if (![o, h, l, c].every((v) => Number.isFinite(v) && v > 0)) continue;
    seen.set(t, {
      time: t,
      open: o,
      high: Math.max(h, o, c),
      low: Math.min(l, o, c),
      close: c,
      volume: Number.isFinite(Number(b.volume)) ? Number(b.volume) : 0,
    });
  }
  return [...seen.values()].sort((a, b) => (a.time > b.time ? 1 : a.time < b.time ? -1 : 0));
}

function computeMarketBias(bars15, bars60, currentPrice, overlays) {
  const closes15 = bars15.map((b) => b.close);
  const closes60 = bars60.map((b) => b.close);
  const ema20_15 = ema(closes15, 20);
  const ema50_15 = ema(closes15, 50);
  const ema20_60 = ema(closes60, 20);
  const ema50_60 = ema(closes60, 50);
  let bull = 0;
  let bear = 0;
  if (Number.isFinite(ema20_15) && Number.isFinite(ema50_15)) {
    if (ema20_15 > ema50_15) bull += 1;
    else if (ema20_15 < ema50_15) bear += 1;
  }
  if (Number.isFinite(ema20_60) && Number.isFinite(ema50_60)) {
    if (ema20_60 > ema50_60) bull += 1;
    else if (ema20_60 < ema50_60) bear += 1;
  }
  if (Number.isFinite(overlays?.VWAP) && Number.isFinite(currentPrice)) {
    if (currentPrice > overlays.VWAP) bull += 1;
    else if (currentPrice < overlays.VWAP) bear += 1;
  }
  if (bull >= 2 && bull > bear) return 'LONG';
  if (bear >= 2 && bear > bull) return 'SHORT';
  return 'WAIT';
}

export async function loadLiveTfexSnapshot(root = 'S50', { env = process.env, force = false } = {}) {
  const normalizedRoot = root === 'GO' ? 'GO' : 'S50';
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  if (!liveTfexDisplayAllowed(env, nowMs)) return null;

  let slot = cache.snapshots.get(normalizedRoot);
  if (!slot) {
    slot = { data: null, expiresAt: 0, inflight: null };
    cache.snapshots.set(normalizedRoot, slot);
  }
  if (!force && slot.data && slot.expiresAt > nowMs) return slot.data;
  if (slot.inflight) return slot.inflight;

  slot.inflight = (async () => {
    try {
      const client = createTfexClient({ env, marketDataJob: true });
      const front = resolveFrontContracts(nowMs);
      const baseContract = front[normalizedRoot];
      const spec = TFEX_PRODUCTS.find((p) => p.root === normalizedRoot);
      const cost = PRODUCT_COSTS[normalizedRoot];
      if (!baseContract || !spec || !cost) return slot.data;

      const symbol = baseContract.symbol;
      const quoteRaw = await client.getQuote(symbol).catch(() => null);
      await wait(120);
      const c15Raw = await client.getCandles(symbol, '15m', 220).catch(() => null);
      await wait(120);
      const c5Raw = await client.getCandles(symbol, '5m', 220).catch(() => null);
      await wait(120);
      const c60Raw = await client.getCandles(symbol, '1h', 220).catch(() => null);
      await wait(120);
      const c1dRaw = await client.getCandles(symbol, '1d', 15).catch(() => null);

      const bars5 = normalizeBarList(c5Raw?.bars);
      const bars15 = normalizeBarList(c15Raw?.bars);
      const bars60 = normalizeBarList(c60Raw?.bars);
      const bars1d = normalizeBarList(c1dRaw?.bars);

      if (!bars15.length && !bars5.length) {
        return slot.data;
      }

      const lastBar = bars5.at(-1) || bars15.at(-1) || bars60.at(-1);
      const latestPrice = Number.isFinite(quoteRaw?.price) && quoteRaw.price > 0
        ? quoteRaw.price
        : lastBar?.close;
      const observedAt = typeof lastBar?.time === 'number' ? lastBar.time : nowSec;
      const isMarketOpen = /open/i.test(String(quoteRaw?.marketStatus || ''));
      const quality = isMarketOpen ? 'LIVE' : 'DELAYED';

      const prevDayBar = bars1d.length >= 2 ? bars1d.at(-2) : bars1d.at(-1);
      const previous = prevDayBar
        ? { high: prevDayBar.high, low: prevDayBar.low, close: prevDayBar.close }
        : {
            high: Math.max(...bars15.slice(-24).map((b) => b.high)),
            low: Math.min(...bars15.slice(-24).map((b) => b.low)),
            close: bars15.at(-1)?.close ?? latestPrice,
          };

      const contract = {
        root: normalizedRoot,
        symbol,
        name: spec.product,
        priceUnit: cost.priceUnit,
        tickSize: spec.tickSize,
        multiplier: spec.multiplier,
        feePerSide: cost.feePerSide,
        slippageTicks: cost.slippageTicks,
        margin: cost.margin,
        lastTradingAt: Date.parse('2026-12-29T16:30:00+07:00') / 1000,
        costSource: 'Settrade TFEX Standard',
        maxSpreadTicks: cost.maxSpreadTicks,
      };

      const frames = {
        '5m': bars5.length ? bars5 : bars15,
        '15m': bars15.length ? bars15 : bars5,
        '60m': bars60.length ? bars60 : bars15,
      };

      const sessionStart = Math.max(0, (bars5.at(-1)?.time ?? nowSec) - 8 * 3600);
      const session = {
        start: sessionStart,
        end: (bars5.at(-1)?.time ?? nowSec) + 3600,
        tradeDay: new Date(nowMs + 7 * 3600 * 1000).toISOString().slice(0, 10),
      };

      let scan = null;
      if (frames['5m'].length >= 210 && frames['15m'].length >= 210 && frames['60m'].length >= 210) {
        try {
          scan = scanSetup({
            asOf: observedAt + 300,
            contract,
            previous,
            session,
            frames,
            quality,
          });
        } catch {}
      }

      const calculatedPivots = pivots(previous);
      const sessionVwapVal = vwap(frames['5m'].slice(-48));
      const atr15 = atr(frames['15m']);
      const overlays = scan?.overlays ?? {
        ...calculatedPivots,
        VWAP: sessionVwapVal,
        EMA20: ema(frames['15m'].map((b) => b.close), 20),
        EMA50: ema(frames['15m'].map((b) => b.close), 50),
        EMA200: ema(frames['15m'].map((b) => b.close), 200),
        ATR15: atr15,
      };

      if (!scan) {
        const bias = computeMarketBias(frames['15m'], frames['60m'], latestPrice, overlays);
        scan = {
          side: bias,
          status: 'NO_TRADE',
          reason: isMarketOpen ? 'NO_HIGH_SCORE_SETUP' : 'MARKET_CLOSED',
          overlays,
          setup: null,
          score: null,
        };
      }

      const snapshot = {
        schema: 1,
        mode: 'market',
        quality,
        source: isMarketOpen
          ? 'Settrade TFEX Open API · ข้อมูลสดจริง'
          : 'Settrade TFEX Open API · ราคาปิดล่าสุด',
        asOf: nowSec,
        expiresAt: nowSec + 300,
        observedAt,
        contract,
        quote: {
          price: latestPrice,
          change: quoteRaw?.change ?? null,
          changePercent: quoteRaw?.changePercent ?? null,
          bid: quoteRaw?.bid ?? null,
          ask: quoteRaw?.ask ?? null,
          volume: quoteRaw?.volume ?? lastBar?.volume ?? null,
          marketStatus: quoteRaw?.marketStatus ?? (isMarketOpen ? 'Open' : 'Close'),
        },
        frames,
        scan,
        engineVersion: ENGINE_VERSION,
        signal: null,
      };

      slot.data = snapshot;
      slot.expiresAt = Date.now() + SNAPSHOT_TTL_MS;
      return snapshot;
    } finally {
      slot.inflight = null;
    }
  })();

  return slot.inflight;
}
