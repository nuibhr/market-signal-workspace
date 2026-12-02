import { buildTfexContracts, TFEX_PRODUCTS } from '../markets/tfex-contracts.mjs';
import { createTfexClient } from '../market-data/settrade.mjs';
import { rightsEvidence } from '../market-data/contracts/v1/runtime.mjs';
import { displayRights } from '../market-data/contracts/v1/pipeline.mjs';
import { ENGINE_VERSION, scanSetup } from './engine.mjs';
import { atr, ema, pivots, vwap } from './indicators.mjs';

const QUOTE_TTL_MS = 45_000;
const SNAPSHOT_TTL_MS = 75_000;
const CARDS_TTL_MS = 60_000;

export const ALL_TFEX_ROOTS = Object.freeze(['S50', 'GO', 'SVF', 'USD']);

const cache = {
  quotes: { data: null, expiresAt: 0, inflight: null },
  cards: { data: null, expiresAt: 0, inflight: null },
  snapshots: new Map(), // root -> { data, expiresAt, inflight }
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PRODUCT_META = Object.freeze({
  S50: { short: 'SET50', label: 'SET50 Index Futures', feePerSide: 26, slippageTicks: 1, margin: 14000, maxSpreadTicks: 3, priceUnit: 'จุด', decimals: 1 },
  GO: { short: 'ทองคำ (Gold)', label: 'Gold Online Futures', feePerSide: 47, slippageTicks: 1, margin: 22500, maxSpreadTicks: 5, priceUnit: 'USD/oz', decimals: 1 },
  SVF: { short: 'เงิน (Silver)', label: 'Silver Online Futures', feePerSide: 47, slippageTicks: 1, margin: 12000, maxSpreadTicks: 5, priceUnit: 'USD/oz', decimals: 2 },
  USD: { short: 'ดอลลาร์ (USD)', label: 'USD Futures', feePerSide: 12, slippageTicks: 1, margin: 1400, maxSpreadTicks: 5, priceUnit: 'THB/USD', decimals: 2 },
});

export function normalizeTfexRoot(root) {
  const up = String(root || 'S50').toUpperCase();
  if (ALL_TFEX_ROOTS.includes(up)) return up;
  if (up.startsWith('GO')) return 'GO';
  if (up.startsWith('SVF')) return 'SVF';
  if (up.startsWith('USD')) return 'USD';
  return 'S50';
}

export function liveTfexDisplayAllowed(env = process.env, nowMs = Date.now()) {
  if (env.TFEX_DISPLAY_RIGHTS_CONFIRMED !== 'true') return false;
  if (!env.TFEX_APP_ID || !env.TFEX_API_SECRET) return false;
  return displayRights(rightsEvidence(env), 'tfex', 'settrade', nowMs) === 'CONFIRMED';
}

export function resolveFrontContracts(nowMs = Date.now()) {
  const contracts = buildTfexContracts(nowMs);
  const byRoot = {};
  for (const root of ALL_TFEX_ROOTS) {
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
      for (const root of ALL_TFEX_ROOTS) {
        const contract = front[root];
        if (!contract) continue;
        try {
          const q = await client.getQuote(contract.symbol).catch(() => null);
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
          } else {
            // Pre-Open / auction fallback: derive latest real closed candle price so card never displays blank —
            await wait(140);
            const c1d = await client.getCandles(contract.symbol, '1d', 5).catch(() => null);
            const bars = normalizeBarList(c1d?.bars);
            const last = bars.at(-1);
            const prev = bars.length >= 2 ? bars.at(-2) : null;
            if (last && Number.isFinite(last.close) && last.close > 0) {
              const chg = prev && prev.close > 0 ? Number((last.close - prev.close).toFixed(2)) : null;
              const pct = prev && prev.close > 0 ? Number(((chg / prev.close) * 100).toFixed(2)) : null;
              quotes.push({
                root,
                symbol: contract.symbol,
                name: contract.name,
                price: last.close,
                change: chg,
                changePercent: pct,
                bid: q?.bid ?? null,
                ask: q?.ask ?? null,
                volume: last.volume ?? null,
                openInterest: q?.openInterest ?? null,
                marketStatus: q?.marketStatus || 'Pre-Open',
                observedAt: null,
                source: 'Settrade TFEX Open API (ปิดล่าสุด)',
              });
            }
          }
        } catch {
          // Keep partial success if one symbol is temporarily unavailable
        }
        await wait(140);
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
  const closes60 = (bars60?.length ? bars60 : bars15).map((b) => b.close);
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

function buildHeuristicPlan({ bias, price, overlays, contract }) {
  if (!Number.isFinite(price) || price <= 0) return null;
  const tick = contract.tickSize || 0.1;
  const round = (v) => Number((Math.round(v / tick) * tick).toFixed(tick < 0.1 ? 2 : 1));
  const step = Number.isFinite(overlays?.ATR15) && overlays.ATR15 > 0
    ? Math.max(overlays.ATR15, tick * 4)
    : Math.max(price * 0.0025, tick * 5);

  if (bias === 'LONG') {
    const entry = round(price);
    const stop = round(Math.min(entry - step * 1.1, Number.isFinite(overlays?.S1) && overlays.S1 < entry && entry - overlays.S1 <= step * 2.5 ? overlays.S1 : entry - step * 1.1));
    const risk = Math.max(tick * 2, entry - stop);
    return {
      side: 'LONG',
      entry,
      stop,
      tp1: round(entry + risk * 1.8),
      tp2: round(entry + risk * 2.8),
      rr1: 1.8,
      rr2: 2.8,
      isReference: true,
    };
  }
  if (bias === 'SHORT') {
    const entry = round(price);
    const stop = round(Math.max(entry + step * 1.1, Number.isFinite(overlays?.R1) && overlays.R1 > entry && overlays.R1 - entry <= step * 2.5 ? overlays.R1 : entry + step * 1.1));
    const risk = Math.max(tick * 2, stop - entry);
    return {
      side: 'SHORT',
      entry,
      stop,
      tp1: round(entry - risk * 1.8),
      tp2: round(entry - risk * 2.8),
      rr1: 1.8,
      rr2: 2.8,
      isReference: true,
    };
  }
  return null;
}

export async function loadLiveTfexSnapshot(root = 'S50', { env = process.env, force = false } = {}) {
  const normalizedRoot = normalizeTfexRoot(root);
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
      const meta = PRODUCT_META[normalizedRoot];
      if (!baseContract || !spec || !meta) return slot.data;

      const symbol = baseContract.symbol;
      const quoteRaw = await client.getQuote(symbol).catch(() => null);
      await wait(160);
      const c15Raw = await client.getCandles(symbol, '15m', 220).catch(() => null);
      await wait(160);
      const c5Raw = await client.getCandles(symbol, '5m', 220).catch(() => null);
      await wait(160);
      const c60Raw = await client.getCandles(symbol, '1h', 220).catch(() => null);
      await wait(160);
      const c1dRaw = await client.getCandles(symbol, '1d', 15).catch(() => null);

      const bars5 = normalizeBarList(c5Raw?.bars);
      const bars15 = normalizeBarList(c15Raw?.bars);
      const bars60 = normalizeBarList(c60Raw?.bars);
      const bars1d = normalizeBarList(c1dRaw?.bars);

      if (!bars15.length && !bars5.length && !bars60.length) {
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
      const recentSlice = (bars15.length ? bars15 : bars5).slice(-24);
      const previous = prevDayBar
        ? { high: prevDayBar.high, low: prevDayBar.low, close: prevDayBar.close }
        : {
            high: Math.max(...recentSlice.map((b) => b.high)),
            low: Math.min(...recentSlice.map((b) => b.low)),
            close: recentSlice.at(-1)?.close ?? latestPrice,
          };

      const contract = {
        root: normalizedRoot,
        symbol,
        name: spec.product,
        short: meta.short,
        priceUnit: meta.priceUnit,
        decimals: meta.decimals,
        tickSize: spec.tickSize,
        multiplier: spec.multiplier,
        feePerSide: meta.feePerSide,
        slippageTicks: meta.slippageTicks,
        margin: meta.margin,
        lastTradingAt: Date.parse('2026-12-29T16:30:00+07:00') / 1000,
        costSource: 'Settrade TFEX Standard',
        maxSpreadTicks: meta.maxSpreadTicks,
      };

      const frames = {
        '5m': bars5.length ? bars5 : (bars15.length ? bars15 : bars60),
        '15m': bars15.length ? bars15 : (bars5.length ? bars5 : bars60),
        '60m': bars60.length ? bars60 : (bars15.length ? bars15 : bars5),
      };

      const sessionStart = Math.max(0, (frames['5m'].at(-1)?.time ?? nowSec) - 8 * 3600);
      const session = {
        start: sessionStart,
        end: (frames['5m'].at(-1)?.time ?? nowSec) + 3600,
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
      const overlays = {
        ...calculatedPivots,
        ...(scan?.overlays || {}),
        VWAP: scan?.overlays?.VWAP ?? sessionVwapVal,
        EMA20: ema(frames['15m'].map((b) => b.close), 20),
        EMA50: ema(frames['15m'].map((b) => b.close), 50),
        EMA200: ema(frames['15m'].map((b) => b.close), 200),
        ATR15: atr15,
      };

      const bias = scan?.setup?.side || computeMarketBias(frames['15m'], frames['60m'], latestPrice, overlays);
      const refPlan = !scan?.setup ? buildHeuristicPlan({ bias, price: latestPrice, overlays, contract }) : null;

      if (!scan) {
        scan = {
          side: bias,
          status: 'NO_TRADE',
          reason: isMarketOpen ? 'NO_HIGH_SCORE_SETUP' : 'MARKET_CLOSED',
          overlays,
          setup: null,
          score: null,
          referencePlan: refPlan,
        };
      } else {
        scan = { ...scan, overlays, bias, referencePlan: refPlan };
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

function summarizeCard(root, quote, snap, contractSpec) {
  const meta = PRODUCT_META[root];
  const price = snap?.quote?.price ?? quote?.price ?? null;
  const change = quote?.change ?? snap?.quote?.change ?? null;
  const changePercent = quote?.changePercent ?? snap?.quote?.changePercent ?? null;
  const marketStatus = quote?.marketStatus ?? snap?.quote?.marketStatus ?? null;
  const isLive = /open/i.test(String(marketStatus || ''));
  const overlays = snap?.scan?.overlays || null;
  const setup = snap?.scan?.setup || null;
  const refPlan = snap?.scan?.referencePlan || null;
  const bias = setup?.side || snap?.scan?.bias || snap?.scan?.side || 'WAIT';
  const plan = setup
    ? {
        side: setup.side,
        entry: setup.entry,
        stop: setup.stop,
        tp1: setup.tp1,
        tp2: setup.tp2,
        score: setup.score ?? snap?.scan?.score ?? null,
        rr1: setup.rr?.tp1 ?? null,
        isOfficial: true,
      }
    : refPlan
      ? {
          side: refPlan.side,
          entry: refPlan.entry,
          stop: refPlan.stop,
          tp1: refPlan.tp1,
          tp2: refPlan.tp2,
          score: null,
          rr1: refPlan.rr1,
          isOfficial: false,
        }
      : null;

  return {
    root,
    symbol: snap?.contract?.symbol || quote?.symbol || contractSpec?.symbol || `${root}Z26`,
    short: meta.short,
    name: meta.label,
    priceUnit: meta.priceUnit,
    decimals: meta.decimals,
    price,
    change,
    changePercent,
    volume: quote?.volume ?? snap?.quote?.volume ?? null,
    marketStatus: marketStatus || (isLive ? 'Open' : 'Close'),
    isLive,
    bias,
    plan,
    levels: overlays
      ? {
          r1: overlays.R1 ?? overlays.H4 ?? null,
          s1: overlays.S1 ?? overlays.L4 ?? null,
          pp: overlays.PP ?? null,
          vwap: overlays.VWAP ?? null,
          ema20: overlays.EMA20 ?? null,
          ema50: overlays.EMA50 ?? null,
          atr: overlays.ATR15 ?? null,
        }
      : null,
  };
}

export async function loadAllTfexScanCards({ env = process.env, force = false } = {}) {
  const nowMs = Date.now();
  if (!liveTfexDisplayAllowed(env, nowMs)) return [];
  if (!force && cache.cards.data && cache.cards.expiresAt > nowMs) return cache.cards.data;
  if (cache.cards.inflight) return cache.cards.inflight;

  cache.cards.inflight = (async () => {
    try {
      const quotesPayload = await loadLiveTfexQuotes({ env, force });
      const front = resolveFrontContracts(nowMs);
      const client = createTfexClient({ env, marketDataJob: true });
      const cards = [];

      for (const root of ALL_TFEX_ROOTS) {
        const quote = quotesPayload.quotes?.find((q) => q.root === root) || null;
        const cachedSlot = cache.snapshots.get(root);
        let snap = cachedSlot?.data && cachedSlot.expiresAt > nowMs ? cachedSlot.data : null;

        if (!snap && quote) {
          // Lightweight 15m + 1d fetch to populate real bias, VWAP, Pivots & reference plan without hammering Settrade
          try {
            const c15Raw = await client.getCandles(quote.symbol, '15m', 80).catch(() => null);
            await wait(160);
            const c1dRaw = await client.getCandles(quote.symbol, '1d', 5).catch(() => null);
            await wait(160);
            const bars15 = normalizeBarList(c15Raw?.bars);
            const bars1d = normalizeBarList(c1dRaw?.bars);
            if (bars15.length) {
              const prevDay = bars1d.length >= 2 ? bars1d.at(-2) : bars1d.at(-1);
              const previous = prevDay
                ? { high: prevDay.high, low: prevDay.low, close: prevDay.close }
                : { high: Math.max(...bars15.slice(-24).map((b) => b.high)), low: Math.min(...bars15.slice(-24).map((b) => b.low)), close: quote.price };
              const piv = pivots(previous);
              const overlays = {
                ...piv,
                VWAP: vwap(bars15.slice(-32)),
                EMA20: ema(bars15.map((b) => b.close), 20),
                EMA50: ema(bars15.map((b) => b.close), 50),
                ATR15: atr(bars15),
              };
              const bias = computeMarketBias(bars15, bars15, quote.price, overlays);
              const spec = TFEX_PRODUCTS.find((p) => p.root === root);
              const refPlan = buildHeuristicPlan({ bias, price: quote.price, overlays, contract: { tickSize: spec?.tickSize ?? 0.1 } });
              snap = {
                contract: { symbol: quote.symbol },
                quote,
                scan: { side: bias, bias, overlays, setup: null, referencePlan: refPlan },
              };
            }
          } catch {}
        }

        cards.push(summarizeCard(root, quote, snap, front[root]));
      }

      if (cards.length) {
        cache.cards.data = cards;
        cache.cards.expiresAt = Date.now() + CARDS_TTL_MS;
      }
      return cards;
    } finally {
      cache.cards.inflight = null;
    }
  })();

  return cache.cards.inflight;
}
