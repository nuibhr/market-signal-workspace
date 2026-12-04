import { buildTfexContracts, TFEX_PRODUCTS } from '../markets/tfex-contracts.mjs';
import { createTfexClient } from '../market-data/settrade.mjs';
import { rightsEvidence } from '../market-data/contracts/v1/runtime.mjs';
import { displayRights } from '../market-data/contracts/v1/pipeline.mjs';
import { ENGINE_VERSION, scanSetup } from './engine.mjs';
import { atr, ema, pivots, vwap } from './indicators.mjs';
import { buildDailyTfexPlaybook } from './daily-playbook.mjs';

const QUOTE_TTL_MS = 45_000;
const SNAPSHOT_TTL_MS = 75_000;
const CARDS_TTL_MS = 60_000;
const MACRO_TTL_MS = 120_000;

export const ALL_TFEX_ROOTS = Object.freeze(['S50', 'GO', 'SVF', 'USD']);

const YAHOO_PROXY_MAP = Object.freeze({
  S50: { yf: '^SET50.BK', label: 'SET50 Index สด (อ้างอิง S50)' },
  GO: { yf: 'GC=F', label: 'COMEX Gold สด (อ้างอิง GO)' },
  SVF: { yf: 'SI=F', label: 'COMEX Silver สด (อ้างอิง SVF)' },
  USD: { yf: 'THB=X', label: 'USD/THB สด (อ้างอิง USD)' },
});

const cache = {
  quotes: { data: null, expiresAt: 0, inflight: null },
  cards: { data: null, expiresAt: 0, inflight: null },
  macro: { data: null, expiresAt: 0, inflight: null },
  snapshots: new Map(), // root -> { data, expiresAt, inflight }
  settradeBackoffUntil: 0,
};

function withTimeout(promise, ms = 4500) {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), ms);
      timer.unref?.();
    }),
  ]).finally(() => clearTimeout(timer));
}

async function fetchYahooChart(symbol, range = '5d', interval = '15m') {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NugaomResearch/2.0)' },
    cache: 'no-store',
    signal: AbortSignal.timeout(7500),
  });
  if (!res.ok) return null;
  const json = await res.json().catch(() => null);
  const result = json?.chart?.result?.[0];
  if (!result) return null;
  const meta = result.meta || {};
  const ts = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};
  const bars = [];
  for (let i = 0; i < ts.length; i++) {
    const o = Number(q.open?.[i]);
    const h = Number(q.high?.[i]);
    const l = Number(q.low?.[i]);
    const c = Number(q.close?.[i]);
    if (![o, h, l, c].every((v) => Number.isFinite(v) && v > 0)) continue;
    bars.push({
      time: Number(ts[i]),
      open: o,
      high: Math.max(h, o, c),
      low: Math.min(l, o, c),
      close: c,
      volume: Number.isFinite(Number(q.volume?.[i])) ? Number(q.volume[i]) : 0,
    });
  }
  const price = Number.isFinite(Number(meta.regularMarketPrice)) && Number(meta.regularMarketPrice) > 0
    ? Number(meta.regularMarketPrice)
    : bars.at(-1)?.close ?? null;
  const prevClose = Number.isFinite(Number(meta.chartPreviousClose)) && Number(meta.chartPreviousClose) > 0
    ? Number(meta.chartPreviousClose)
    : Number.isFinite(Number(meta.previousClose)) && Number(meta.previousClose) > 0
      ? Number(meta.previousClose)
      : bars.length >= 2 ? bars[0].open : null;
  const change = price != null && prevClose > 0 ? Number((price - prevClose).toFixed(2)) : null;
  const changePercent = change != null && prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : null;
  const marketStatus = /REGULAR|OPEN/i.test(String(meta.marketState || '')) ? 'Open' : 'Close';
  return { price, prevClose, change, changePercent, volume: Number(meta.regularMarketVolume || bars.at(-1)?.volume || 0), marketStatus, bars };
}

async function loadTfexMacroContext() {
  const now = Date.now();
  if (cache.macro.data && cache.macro.expiresAt > now) return cache.macro.data;
  if (cache.macro.inflight) return cache.macro.inflight;
  cache.macro.inflight = (async () => {
    try {
      const [setRes, deltaRes, fxRes] = await Promise.all([
        fetchYahooChart('^SET.BK', '5d', '1d').catch(() => null),
        fetchYahooChart('DELTA.BK', '5d', '1d').catch(() => null),
        fetchYahooChart('THB=X', '5d', '1d').catch(() => null),
      ]);
      const data = {
        setIndex: setRes?.price ? { price: setRes.price, change: setRes.change, changePercent: setRes.changePercent } : null,
        delta: deltaRes?.price ? { price: deltaRes.price, change: deltaRes.change, changePercent: deltaRes.changePercent } : null,
        usdThb: fxRes?.price ? { price: fxRes.price, change: fxRes.change, changePercent: fxRes.changePercent } : null,
      };
      cache.macro.data = data;
      cache.macro.expiresAt = Date.now() + MACRO_TTL_MS;
      return data;
    } finally {
      cache.macro.inflight = null;
    }
  })();
  return cache.macro.inflight;
}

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
  if (!force && cache.quotes.data && cache.quotes.expiresAt > nowMs) {
    return cache.quotes.data;
  }
  if (cache.quotes.inflight) return cache.quotes.inflight;

  cache.quotes.inflight = (async () => {
    try {
      const canSettrade = liveTfexDisplayAllowed(env, nowMs) && Date.now() >= cache.settradeBackoffUntil;
      const client = canSettrade ? createTfexClient({ env, marketDataJob: true }) : null;
      const front = resolveFrontContracts(nowMs);
      const quotes = [];
      let usedProxy = false;

      for (const root of ALL_TFEX_ROOTS) {
        const contract = front[root];
        if (!contract) continue;
        let gotQuote = false;
        if (client && Date.now() >= cache.settradeBackoffUntil) {
          try {
            const q = await withTimeout(client.getQuote(contract.symbol).catch(() => null), 4500);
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
              gotQuote = true;
            } else {
              const c1d = await withTimeout(client.getCandles(contract.symbol, '1d', 5).catch(() => null), 4500);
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
                gotQuote = true;
              } else {
                // Fast circuit-breaker: back off Settrade for 5 min when unreachable/blocked
                cache.settradeBackoffUntil = Date.now() + 5 * 60_000;
              }
            }
          } catch {
            cache.settradeBackoffUntil = Date.now() + 5 * 60_000;
          }
        }

        // Reliable live underlying fallback via Yahoo Finance (works cleanly on overseas VPS too)
        if (!gotQuote && YAHOO_PROXY_MAP[root]) {
          try {
            const proxy = YAHOO_PROXY_MAP[root];
            const yf = await fetchYahooChart(proxy.yf, '5d', '1d');
            if (yf && Number.isFinite(yf.price) && yf.price > 0) {
              usedProxy = true;
              quotes.push({
                root,
                symbol: contract.symbol,
                name: contract.name,
                price: Number(yf.price.toFixed(PRODUCT_META[root]?.decimals ?? 1)),
                change: yf.change,
                changePercent: yf.changePercent,
                bid: null,
                ask: null,
                volume: yf.volume || null,
                openInterest: null,
                marketStatus: yf.marketStatus,
                observedAt: null,
                source: proxy.label,
                isProxy: true,
              });
            }
          } catch {}
        }
      }

      if (quotes.length) {
        const result = {
          available: true,
          source: usedProxy ? 'Live Market Feed (Settrade / Underlying Proxy)' : 'Settrade TFEX Open API',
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

  let slot = cache.snapshots.get(normalizedRoot);
  if (!slot) {
    slot = { data: null, expiresAt: 0, inflight: null };
    cache.snapshots.set(normalizedRoot, slot);
  }
  if (!force && slot.data && slot.expiresAt > nowMs) return slot.data;
  if (slot.inflight) return slot.inflight;

  slot.inflight = (async () => {
    try {
      const canSettrade = liveTfexDisplayAllowed(env, nowMs) && Date.now() >= cache.settradeBackoffUntil;
      const client = canSettrade ? createTfexClient({ env, marketDataJob: true }) : null;
      const front = resolveFrontContracts(nowMs);
      const baseContract = front[normalizedRoot];
      const spec = TFEX_PRODUCTS.find((p) => p.root === normalizedRoot);
      const meta = PRODUCT_META[normalizedRoot];
      if (!baseContract || !spec || !meta) return slot.data;

      const symbol = baseContract.symbol;
      let quoteRaw = null;
      let bars5 = [];
      let bars15 = [];
      let bars60 = [];
      let bars1d = [];
      let feedSource = null;

      if (client) {
        quoteRaw = await withTimeout(client.getQuote(symbol).catch(() => null), 4500);
        const c15Raw = await withTimeout(client.getCandles(symbol, '15m', 220).catch(() => null), 4500);
        bars15 = normalizeBarList(c15Raw?.bars);
        if (bars15.length) {
          const [c5Raw, c60Raw, c1dRaw] = await Promise.all([
            withTimeout(client.getCandles(symbol, '5m', 220).catch(() => null), 4500),
            withTimeout(client.getCandles(symbol, '1h', 220).catch(() => null), 4500),
            withTimeout(client.getCandles(symbol, '1d', 15).catch(() => null), 4500),
          ]);
          bars5 = normalizeBarList(c5Raw?.bars);
          bars60 = normalizeBarList(c60Raw?.bars);
          bars1d = normalizeBarList(c1dRaw?.bars);
        } else {
          cache.settradeBackoffUntil = Date.now() + 5 * 60_000;
        }
      }

      // Automatic Yahoo Finance Underlying Live Proxy Fallback (works on Hostinger VPS!)
      if (!bars15.length && !bars5.length && !bars60.length && YAHOO_PROXY_MAP[normalizedRoot]) {
        const proxy = YAHOO_PROXY_MAP[normalizedRoot];
        const [yf15, yf60, yf1d] = await Promise.all([
          fetchYahooChart(proxy.yf, '5d', '15m').catch(() => null),
          fetchYahooChart(proxy.yf, '1mo', '60m').catch(() => null),
          fetchYahooChart(proxy.yf, '1mo', '1d').catch(() => null),
        ]);
        bars15 = normalizeBarList(yf15?.bars);
        bars60 = normalizeBarList(yf60?.bars);
        bars1d = normalizeBarList(yf1d?.bars);
        bars5 = bars15;
        if (yf15?.price || yf1d?.price) {
          quoteRaw = {
            price: Number((yf15?.price ?? yf1d?.price).toFixed(meta.decimals)),
            change: yf1d?.change ?? yf15?.change ?? null,
            changePercent: yf1d?.changePercent ?? yf15?.changePercent ?? null,
            volume: yf15?.volume ?? yf1d?.volume ?? null,
            marketStatus: yf15?.marketStatus || 'Open',
          };
          feedSource = proxy.label;
        }
      }

      if (!bars15.length && !bars5.length && !bars60.length) {
        return slot.data;
      }

      const macroContext = await loadTfexMacroContext().catch(() => null);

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

      const resolvedSource =
        feedSource ||
        (isMarketOpen ? 'Settrade TFEX Open API · ข้อมูลสดจริง' : 'Settrade TFEX Open API · ราคาปิดล่าสุด');

      const quoteObj = {
        price: latestPrice,
        change: quoteRaw?.change ?? null,
        changePercent: quoteRaw?.changePercent ?? null,
        bid: quoteRaw?.bid ?? null,
        ask: quoteRaw?.ask ?? null,
        volume: quoteRaw?.volume ?? lastBar?.volume ?? null,
        marketStatus: quoteRaw?.marketStatus ?? (isMarketOpen ? 'Open' : 'Close'),
      };

      const dailyPlaybook = buildDailyTfexPlaybook({
        contract,
        quote: quoteObj,
        frames,
        overlays,
        bias,
        source: resolvedSource,
        marketContext: macroContext,
        nowMs,
      });

      const snapshot = {
        schema: 1,
        mode: 'market',
        quality,
        source: resolvedSource,
        asOf: nowSec,
        expiresAt: nowSec + 300,
        observedAt,
        contract,
        quote: quoteObj,
        frames,
        scan,
        dailyPlaybook,
        marketContext: macroContext,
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
  if (!force && cache.cards.data && cache.cards.expiresAt > nowMs) return cache.cards.data;
  if (cache.cards.inflight) return cache.cards.inflight;

  cache.cards.inflight = (async () => {
    try {
      const quotesPayload = await loadLiveTfexQuotes({ env, force });
      const front = resolveFrontContracts(nowMs);
      const canSettrade = liveTfexDisplayAllowed(env, nowMs);
      const client = canSettrade ? createTfexClient({ env, marketDataJob: true }) : null;
      const cards = [];

      for (const root of ALL_TFEX_ROOTS) {
        const quote = quotesPayload.quotes?.find((q) => q.root === root) || null;
        const cachedSlot = cache.snapshots.get(root);
        let snap = cachedSlot?.data && cachedSlot.expiresAt > nowMs ? cachedSlot.data : null;

        if (!snap && quote) {
          try {
            let bars15 = [];
            let bars1d = [];
            if (client && !quote.isProxy) {
              const c15Raw = await client.getCandles(quote.symbol, '15m', 80).catch(() => null);
              await wait(120);
              const c1dRaw = await client.getCandles(quote.symbol, '1d', 5).catch(() => null);
              await wait(120);
              bars15 = normalizeBarList(c15Raw?.bars);
              bars1d = normalizeBarList(c1dRaw?.bars);
            }
            if (!bars15.length && YAHOO_PROXY_MAP[root]) {
              const yf15 = await fetchYahooChart(YAHOO_PROXY_MAP[root].yf, '5d', '15m').catch(() => null);
              bars15 = normalizeBarList(yf15?.bars);
            }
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
