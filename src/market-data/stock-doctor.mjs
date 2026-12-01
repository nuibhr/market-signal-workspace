import YahooFinance from 'yahoo-finance2';
import { ALL_ASSETS } from '../markets/catalog.mjs';
import { storage } from '../storage/database.mjs';
import { archiveCandles } from '../auto-pick/history-store.mjs';
import { enrichThaiRow, enrichUsRow } from './contracts/v1/adapters.mjs';
import { calcIndicativePrice, scoreDRCandidate, TOP_THAI_DIVIDEND_STOCKS } from '../dr/strategy-tracker.mjs';
import { DR_SPECS } from '../dr/strategy-feed.mjs';
import { drTradingHoursInfo } from '../markets/dr-sessions.mjs';
import { fetchUsLiveQuotes } from './us-live-quotes.mjs';

const createYahoo = () =>
  new YahooFinance({
    suppressNotices: ['yahooSurvey'],
    versionCheck: false,
    fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(5000) }),
    queue: { concurrency: 2 },
  });

const yahoo = createYahoo();
const quoteCache = new Map();
const pendingQuoteBatches = new Map();
const QUOTE_TTL_MS = 45_000;

const EXTRA_DR_SPECS = [
  { symbol: 'GOOG80', name: 'Alphabet Inc. DR', underlying: 'GOOGL', ratio: 2000, currency: 'USD' },
  { symbol: 'META80', name: 'Meta Platforms DR', underlying: 'META', ratio: 8000, currency: 'USD' },
  { symbol: 'AMZN80', name: 'Amazon.com DR', underlying: 'AMZN', ratio: 4000, currency: 'USD' },
  { symbol: 'AMD80', name: 'Advanced Micro Devices DR', underlying: 'AMD', ratio: 5000, currency: 'USD' },
  { symbol: 'NFLX80', name: 'Netflix Inc. DR', underlying: 'NFLX', ratio: 1000, currency: 'USD' },
  { symbol: 'AVGO80', name: 'Broadcom Inc. DR', underlying: 'AVGO', ratio: 5000, currency: 'USD' },
  { symbol: 'BKNG80', name: 'Booking Holdings DR', underlying: 'BKNG', ratio: 2000, currency: 'USD' },
  { symbol: 'KO80', name: 'Coca-Cola Co. DR', underlying: 'KO', ratio: 1000, currency: 'USD' },
  { symbol: 'PEP80', name: 'PepsiCo Inc. DR', underlying: 'PEP', ratio: 5000, currency: 'USD' },
  { symbol: 'SBUX80', name: 'Starbucks Corp. DR', underlying: 'SBUX', ratio: 2000, currency: 'USD' },
  { symbol: 'NKE80', name: 'NIKE Inc. DR', underlying: 'NKE', ratio: 2000, currency: 'USD' },
  { symbol: 'SONY80', name: 'Sony Group DR', underlying: '6758.T', ratio: 200, currency: 'JPY' },
  { symbol: 'UNIQLO80', name: 'Fast Retailing DR', underlying: '9983.T', ratio: 1000, currency: 'JPY' },
  { symbol: 'TOYOTA80', name: 'Toyota Motor DR', underlying: '7203.T', ratio: 200, currency: 'JPY' },
  { symbol: 'BYDCOM80', name: 'BYD Company DR', underlying: '1211.HK', ratio: 100, currency: 'HKD' },
  { symbol: 'XIAOMI80', name: 'Xiaomi Corp. DR', underlying: '1810.HK', ratio: 10, currency: 'HKD' },
  { symbol: 'MEITUAN80', name: 'Meituan DR', underlying: '3690.HK', ratio: 100, currency: 'HKD' },
  { symbol: 'PINGAN80', name: 'Ping An Insurance DR', underlying: '2318.HK', ratio: 50, currency: 'HKD' },
  { symbol: 'NETEASE80', name: 'NetEase Inc. DR', underlying: '9999.HK', ratio: 100, currency: 'HKD' },
  { symbol: 'TRIPCOM80', name: 'Trip.com Group DR', underlying: '9961.HK', ratio: 100, currency: 'HKD' },
  { symbol: 'BIDU80', name: 'Baidu Inc. DR', underlying: '9888.HK', ratio: 100, currency: 'HKD' },
  { symbol: 'JD80', name: 'JD.com Inc. DR', underlying: '9618.HK', ratio: 100, currency: 'HKD' },
  { symbol: 'ASML01', name: 'ASML Holding DR', underlying: 'ASML.AS', ratio: 1200, currency: 'EUR' },
  { symbol: 'LVMH01', name: 'LVMH Moet Hennessy DR', underlying: 'MC.PA', ratio: 1000, currency: 'EUR' },
  { symbol: 'NDX01', name: 'ChinaAMC NASDAQ 100 DR', underlying: '3086.HK', ratio: 10, currency: 'HKD' },
];

export function resolveDrSpec(symbol) {
  const clean = String(symbol || '').trim().toUpperCase().replace(/\.BK$/i, '');
  const allSpecs = [...(DR_SPECS || []), ...EXTRA_DR_SPECS];
  const found = allSpecs.find(s => s.symbol === clean);
  if (found) return found;
  const asset = ALL_ASSETS.find(a => a.symbol === clean);
  return {
    symbol: clean,
    name: asset?.name || `${clean} Depositary Receipt`,
    underlying: null,
    ratio: null,
    currency: 'THB',
  };
}

function dayInZone(ms, zone = 'Asia/Bangkok') {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

export function tickerForAsset(asset) {
  const m = asset?.id || asset?.market || 'thai';
  if (m === 'thai' || m === 'dr') return { ticker: `${asset.symbol}.BK`, zone: 'Asia/Bangkok', currency: 'THB' };
  if (m === 'us') return { ticker: asset.symbol, zone: 'America/New_York', currency: 'USD' };
  if (m === 'forex') {
    const up = String(asset.symbol || '').trim().toUpperCase();
    if (up === 'XAU/USD' || up === 'XAUUSD') return { ticker: 'GC=F', zone: 'UTC', currency: 'USD' };
    if (up === 'XAG/USD' || up === 'XAGUSD') return { ticker: 'SI=F', zone: 'UTC', currency: 'USD' };
    if (/^[A-Z]{3}\/[A-Z]{3}$/.test(up)) return { ticker: `${up.replace('/', '')}=X`, zone: 'UTC', currency: up.split('/')[1] };
    if (/^[A-Z]{6}$/.test(up)) return { ticker: `${up}=X`, zone: 'UTC', currency: up.slice(3) };
  }
  return { ticker: `${asset.symbol}.BK`, zone: 'Asia/Bangkok', currency: 'THB' };
}

export function resolveCatalogOrDynamicAsset(rawSymbol, preferredMarket = 'thai') {
  const clean = String(rawSymbol || '').trim().toUpperCase().replace(/\.BK$/i, '');
  if (!clean || !/^[A-Z0-9._-]{1,16}$/.test(clean)) return null;

  const exactPreferred = ALL_ASSETS.find(a => (a.id === preferredMarket || a.market === preferredMarket) && a.symbol.toUpperCase() === clean);
  if (exactPreferred) return exactPreferred;

  const exactAny = ALL_ASSETS.find(a => a.symbol.toUpperCase() === clean);
  if (exactAny) return exactAny;

  const isDr = preferredMarket === 'dr' || /(?:80|01|19|13|23)$/.test(clean);
  const resolvedMarket = preferredMarket === 'us' ? 'us' : isDr ? 'dr' : 'thai';
  return {
    id: resolvedMarket,
    market: resolvedMarket,
    symbol: clean,
    name: clean,
    instrumentId: `${resolvedMarket === 'us' ? 'US' : resolvedMarket === 'dr' ? 'DR' : 'TH'}:${clean}`,
    sectionId: resolvedMarket === 'dr' ? 'DR80' : resolvedMarket === 'us' ? 'US_STOCKS' : 'SET',
    sector: null,
  };
}

export async function fetchRawYahooQuotes(tickers = []) {
  const result = new Map();
  const now = Date.now();
  const missing = [];

  for (const raw of tickers) {
    const t = String(raw || '').trim().toUpperCase();
    if (!t) continue;
    const hit = quoteCache.get(`RAW:${t}`);
    if (hit && hit.expiresAt > now) {
      result.set(t, hit.value);
    } else {
      missing.push(t);
    }
  }

  if (missing.length > 0) {
    try {
      const client = process.env.STORAGE_PROVIDER === 'd1' ? createYahoo() : yahoo;
      const unique = [...new Set(missing)];
      const rawQuotes = await client.quote(unique);
      const arr = Array.isArray(rawQuotes) ? rawQuotes : rawQuotes ? [rawQuotes] : [];
      for (const q of arr) {
        if (!q || !q.symbol || !Number.isFinite(q.regularMarketPrice) || q.regularMarketPrice <= 0) continue;
        const key = String(q.symbol).toUpperCase();
        quoteCache.set(`RAW:${key}`, { value: q, expiresAt: now + QUOTE_TTL_MS });
        result.set(key, q);
      }
    } catch {
      // Non-fatal
    }
  }

  return result;
}

export async function fetchLiveQuotesBySymbol(assets = []) {
  const result = new Map();
  const now = Date.now();
  const toFetch = [];

  for (const asset of assets) {
    if (!asset?.symbol) continue;
    const info = tickerForAsset(asset);
    const cached = quoteCache.get(info.ticker);
    if (cached && cached.expiresAt > now) {
      result.set(asset.symbol, cached.value);
    } else {
      toFetch.push({ asset, ...info });
    }
  }

  if (!toFetch.length) return result;

  const usItems = toFetch.filter(item => item.zone === 'America/New_York');
  const remainingFetch = [];
  if (usItems.length) {
    try {
      const usQuotes = await fetchUsLiveQuotes(usItems);
      for (const item of toFetch) {
        const hit = usQuotes.get(item.asset.symbol);
        if (hit) {
          quoteCache.set(item.ticker, { value: hit, expiresAt: now + QUOTE_TTL_MS });
          result.set(item.asset.symbol, hit);
        } else {
          remainingFetch.push(item);
        }
      }
    } catch {
      remainingFetch.push(...toFetch);
    }
  } else {
    remainingFetch.push(...toFetch);
  }

  if (!remainingFetch.length) return result;

  const tickers = [...new Set(remainingFetch.map(item => item.ticker))].sort();
  const batchKey = tickers.join(',');
  if (!pendingQuoteBatches.has(batchKey)) {
    const req = (async () => {
      try {
        const client = process.env.STORAGE_PROVIDER === 'd1' ? createYahoo() : yahoo;
        const rawQuotes = await client.quote(tickers);
        const quotesArray = Array.isArray(rawQuotes) ? rawQuotes : rawQuotes ? [rawQuotes] : [];
        return new Map(quotesArray.filter(Boolean).map(q => [String(q.symbol || '').toUpperCase(), q]));
      } catch {
        return new Map();
      } finally {
        pendingQuoteBatches.delete(batchKey);
      }
    })();
    pendingQuoteBatches.set(batchKey, req);
  }

  try {
    const byTicker = await pendingQuoteBatches.get(batchKey);

    for (const item of remainingFetch) {
      const q = byTicker.get(item.ticker.toUpperCase());
      if (!q || !Number.isFinite(q.regularMarketPrice) || q.regularMarketPrice <= 0) continue;

      const decimals = item.zone === 'UTC' && q.regularMarketPrice < 20 ? 4 : 2;
      const price = Number(q.regularMarketPrice.toFixed(decimals));
      const prevClose = Number.isFinite(q.regularMarketPreviousClose) && q.regularMarketPreviousClose > 0
        ? Number(q.regularMarketPreviousClose.toFixed(decimals))
        : null;
      const changePercent = Number.isFinite(q.regularMarketChangePercent)
        ? Number(q.regularMarketChangePercent.toFixed(2))
        : prevClose
          ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
          : 0;
      const marketMs = q.regularMarketTime ? new Date(q.regularMarketTime).getTime() : now;
      const priceDay = dayInZone(Number.isFinite(marketMs) ? marketMs : now, item.zone);
      const rawDiv = Number.isFinite(q.dividendYield)
        ? q.dividendYield
        : Number.isFinite(q.trailingAnnualDividendYield)
          ? q.trailingAnnualDividendYield * 100
          : null;

      const normalized = {
        symbol: item.asset.symbol,
        ticker: item.ticker,
        name: q.longName || q.shortName || item.asset.name || item.asset.symbol,
        price,
        prevClose,
        changePercent,
        open: Number.isFinite(q.regularMarketOpen) && q.regularMarketOpen > 0 ? Number(q.regularMarketOpen.toFixed(decimals)) : price,
        high: Number.isFinite(q.regularMarketDayHigh) && q.regularMarketDayHigh > 0 ? Number(Math.max(q.regularMarketDayHigh, price).toFixed(decimals)) : price,
        low: Number.isFinite(q.regularMarketDayLow) && q.regularMarketDayLow > 0 ? Number(Math.min(q.regularMarketDayLow, price).toFixed(decimals)) : price,
        volume: Number.isFinite(q.regularMarketVolume) && q.regularMarketVolume >= 0 ? q.regularMarketVolume : 0,
        pe: Number.isFinite(q.trailingPE) && q.trailingPE > 0 ? Number(q.trailingPE.toFixed(2)) : null,
        dividendPercent: Number.isFinite(rawDiv) && rawDiv >= 0 ? Number(rawDiv.toFixed(2)) : null,
        fiftyTwoWeekHigh: Number.isFinite(q.fiftyTwoWeekHigh) ? Number(q.fiftyTwoWeekHigh.toFixed(decimals)) : null,
        fiftyTwoWeekLow: Number.isFinite(q.fiftyTwoWeekLow) ? Number(q.fiftyTwoWeekLow.toFixed(decimals)) : null,
        priceDay,
        marketTimeIso: new Date(Number.isFinite(marketMs) ? marketMs : now).toISOString(),
      };

      quoteCache.set(item.ticker, { value: normalized, expiresAt: now + QUOTE_TTL_MS });
      quoteCache.set(`RAW:${item.ticker.toUpperCase()}`, { value: q, expiresAt: now + QUOTE_TTL_MS });
      result.set(item.asset.symbol, normalized);
    }
  } catch {
    // Non-fatal: caller falls back to stored EOD candles
  }

  return result;
}

export function overlayLiveQuoteOnRawRow(rawRow, quote) {
  if (!rawRow || !quote || !Number.isFinite(quote.price)) return rawRow;
  const bars = Array.isArray(rawRow.bars) ? [...rawRow.bars] : [];

  const liveBar = {
    time: quote.priceDay,
    open: quote.open ?? quote.price,
    high: Math.max(quote.high ?? quote.price, quote.open ?? quote.price, quote.price),
    low: Math.min(quote.low ?? quote.price, quote.open ?? quote.price, quote.price),
    close: quote.price,
    volume: quote.volume ?? 0,
  };

  if (bars.length > 0) {
    const lastIdx = bars.length - 1;
    if (bars[lastIdx].time === quote.priceDay) {
      bars[lastIdx] = liveBar;
    } else if (bars[lastIdx].time < quote.priceDay) {
      bars.push(liveBar);
    }
  } else {
    bars.push(liveBar);
  }

  const sourceLabel = quote.provider === 'webull'
    ? 'Webull OpenAPI · Live Market'
    : quote.provider === 'fmp'
      ? 'FMP · Live Market'
      : 'Yahoo Finance · Live Market';

  return {
    ...rawRow,
    name: rawRow.name && rawRow.name !== rawRow.symbol ? rawRow.name : quote.name,
    price: quote.price,
    changePercent: quote.changePercent,
    changePct: quote.changePercent,
    livePriceDay: quote.priceDay,
    dataAsOf: quote.marketTimeIso,
    provider: quote.provider ?? 'yahoo',
    source: sourceLabel,
    bid: quote.bid ?? rawRow.bid ?? null,
    ask: quote.ask ?? rawRow.ask ?? null,
    bidSize: quote.bidSize ?? rawRow.bidSize ?? null,
    askSize: quote.askSize ?? rawRow.askSize ?? null,
    spreadPercent: quote.spreadPercent ?? rawRow.spreadPercent ?? null,
    pe: quote.pe ?? rawRow.pe ?? null,
    pb: quote.pb ?? rawRow.pb ?? null,
    dividendPercent: quote.dividendPercent ?? rawRow.dividendPercent ?? null,
    epsTtm: quote.epsTtm ?? rawRow.epsTtm ?? null,
    fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh ?? rawRow.fiftyTwoWeekHigh ?? null,
    fiftyTwoWeekLow: quote.fiftyTwoWeekLow ?? rawRow.fiftyTwoWeekLow ?? null,
    turnover: quote.turnover ?? rawRow.turnover ?? null,
    tradeStatus: quote.tradeStatus ?? rawRow.tradeStatus ?? null,
    bars,
  };
}

async function fetchRecentDailyBars(asset, days = 420) {
  const info = tickerForAsset(asset);
  const now = Date.now();
  const client = process.env.STORAGE_PROVIDER === 'd1' ? createYahoo() : yahoo;
  const chart = await client.chart(info.ticker, {
    period1: new Date(now - days * 86400_000),
    period2: new Date(now),
    interval: '1d',
    includePrePost: false,
  });

  const byTime = new Map();
  for (const q of chart?.quotes ?? []) {
    const ms = new Date(q.date).getTime();
    if (!Number.isFinite(ms)) continue;
    const day = dayInZone(ms, info.zone);
    if (![q.open, q.high, q.low, q.close].every(v => typeof v === 'number' && Number.isFinite(v) && v > 0)) continue;
    const open = Number(q.open.toFixed(2));
    const close = Number(q.close.toFixed(2));
    const high = Number(Math.max(q.high, open, close).toFixed(2));
    const low = Number(Math.min(q.low, open, close).toFixed(2));
    const volume = Number.isFinite(q.volume) && q.volume >= 0 ? q.volume : 0;
    byTime.set(day, { time: day, open, high, low, close, volume });
  }
  return [...byTime.values()].sort((a, b) => a.time.localeCompare(b.time));
}

function fxSymbolForCurrency(currency) {
  if (currency === 'HKD') return 'HKDTHB=X';
  if (currency === 'JPY') return 'JPYTHB=X';
  if (currency === 'EUR') return 'EURTHB=X';
  return 'USDTHB=X';
}

export async function diagnoseStock(inputSymbol, { market = 'thai' } = {}) {
  const asset = resolveCatalogOrDynamicAsset(inputSymbol, market);
  if (!asset) {
    return { status: 'invalid', symbol: String(inputSymbol || '').trim().toUpperCase(), row: null };
  }

  const effectiveMarket = asset.id || asset.market || market || 'thai';
  const info = tickerForAsset(asset);
  const today = dayInZone(Date.now(), info.zone);
  let bars = [];
  try {
    const rows = await storage.all(
      "SELECT time, bar_json FROM scanner_candles WHERE symbol = ? AND timeframe = '1d' ORDER BY time ASC",
      asset.symbol
    );
    bars = (rows || [])
      .map(r => {
        try {
          const p = JSON.parse(r.bar_json);
          return { time: r.time, open: p.open, high: p.high, low: p.low, close: p.close, volume: p.volume ?? 0 };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    bars = [];
  }

  const lastStoredDay = bars.at(-1)?.time ?? '';
  const ageDays = lastStoredDay ? (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastStoredDay}T00:00:00Z`)) / 86400_000 : 999;

  if (bars.length < 220 || ageDays >= 1) {
    try {
      const fetchDays = bars.length < 220 ? 450 : 20;
      const freshBars = await fetchRecentDailyBars(asset, fetchDays);
      if (freshBars.length > 0) {
        const merged = new Map(bars.map(b => [b.time, b]));
        const closedToSave = [];
        for (const b of freshBars) {
          merged.set(b.time, b);
          if (b.time < today) closedToSave.push(b);
        }
        bars = [...merged.values()].sort((a, b) => a.time.localeCompare(b.time));
        if (closedToSave.length > 0) {
          try {
            await archiveCandles({ symbol: asset.symbol, timeframe: '1d', bars: closedToSave, source: 'Yahoo Finance · Historical' });
          } catch {
            // Ignore write errors in read path
          }
        }
      }
    } catch {
      // Fallback to stored bars
    }
  }

  const quotes = await fetchLiveQuotesBySymbol([asset]);
  const liveQuote = quotes.get(asset.symbol) || null;

  if (!bars.length && !liveQuote) {
    return { status: 'not_found', symbol: asset.symbol, row: null };
  }

  const lastBar = bars.at(-1);
  const prevBar = bars.length > 1 ? bars.at(-2) : lastBar;
  const fallbackPrice = lastBar?.close ?? null;
  const fallbackChangePct = lastBar && prevBar && prevBar.close > 0
    ? Number((((lastBar.close - prevBar.close) / prevBar.close) * 100).toFixed(2))
    : 0;

  let rawRow = {
    symbol: asset.symbol,
    name: asset.name ?? asset.symbol,
    instrumentId: asset.instrumentId,
    market: effectiveMarket,
    section: asset.sectionId ?? (effectiveMarket === 'dr' ? 'DR80' : effectiveMarket === 'us' ? 'US_STOCKS' : 'SET100'),
    sector: asset.sector ?? null,
    status: 'available',
    source: 'Yahoo Finance · Historical EOD',
    dataAsOf: lastBar ? `${lastBar.time}T17:00:00+07:00` : new Date().toISOString(),
    price: fallbackPrice,
    changePercent: fallbackChangePct,
    changePct: fallbackChangePct,
    closedBars: bars.length,
    bars,
  };

  if (liveQuote) {
    rawRow = overlayLiveQuoteOnRawRow(rawRow, liveQuote);
  }

  if (effectiveMarket === 'us') {
    const enrichedUs = enrichUsRow(rawRow);
    const { bars: _omitBars, ...cleanUs } = enrichedUs;
    return {
      status: 'available',
      symbol: asset.symbol,
      row: cleanUs,
    };
  }

  const enriched = enrichThaiRow(rawRow);
  const closes = rawRow.bars.map(b => b.close);
  const highs = rawRow.bars.map(b => b.high);
  const lows = rawRow.bars.map(b => b.low);

  if (effectiveMarket === 'dr') {
    const spec = resolveDrSpec(asset.symbol);
    const scored = scoreDRCandidate({
      symbol: asset.symbol,
      currentPrice: enriched.price,
      changePct: enriched.changePercent ?? 0,
      closes,
      highs,
      lows,
      underlying: spec.underlying,
    });
    let underlyingUsd = null;
    let underlyingProvider = 'yahoo';
    let fxRate = null;
    let bridge = null;
    if (spec.underlying && spec.ratio > 0) {
      const fxTicker = fxSymbolForCurrency(spec.currency);
      const [usLiveMap, rawMap] = await Promise.all([
        spec.currency === 'USD'
          ? fetchUsLiveQuotes([{ asset: { symbol: spec.underlying }, ticker: spec.underlying, zone: 'America/New_York' }]).catch(() => new Map())
          : Promise.resolve(new Map()),
        fetchRawYahooQuotes([spec.currency === 'USD' ? fxTicker : spec.underlying, fxTicker]),
      ]);
      const uLive = usLiveMap.get(spec.underlying.toUpperCase());
      const uQuote = rawMap.get(spec.underlying.toUpperCase());
      const fQuote = rawMap.get(fxTicker.toUpperCase());
      if (Number.isFinite(uLive?.price) && uLive.price > 0) {
        underlyingUsd = Number(uLive.price.toFixed(2));
        underlyingProvider = uLive.provider || 'webull';
      } else if (Number.isFinite(uQuote?.regularMarketPrice) && uQuote.regularMarketPrice > 0) {
        underlyingUsd = Number(uQuote.regularMarketPrice.toFixed(2));
      }
      if (Number.isFinite(fQuote?.regularMarketPrice) && fQuote.regularMarketPrice > 0) {
        fxRate = Number(fQuote.regularMarketPrice.toFixed(4));
      }
      if (underlyingUsd && fxRate && Number.isFinite(enriched.price)) {
        bridge = calcIndicativePrice({
          underlyingUsd,
          usdThbRate: fxRate,
          conversionRatio: spec.ratio,
          currentDrPrice: enriched.price,
        });
        if (bridge) {
          bridge = { ...bridge, currency: spec.currency, underlyingProvider };
        }
      }
    }

    const entry = enriched.plan?.entry ?? scored?.entry ?? enriched.price;
    const sl = enriched.plan?.stopLoss ?? scored?.sl ?? Number((entry * 0.94).toFixed(2));
    const tp1 = enriched.plan?.minimumTarget ?? scored?.tp1 ?? Number((entry * 1.08).toFixed(2));
    const tp2 = enriched.plan?.target2 ?? scored?.tp2 ?? Number((entry * 1.14).toFixed(2));
    const fairPrice = bridge?.fairPriceThb ?? enriched.price;
    const diffPct = bridge?.diffPct ?? 0;
    const spreadStatus = bridge
      ? bridge.diffPct < -0.5
        ? '🟢 DISCOUNT (ถูกกว่าหุ้นแม่ มีแต้มต่อ Arbitrage)'
        : bridge.diffPct > 2.0
          ? '⚠️ HIGH PREMIUM (แพงกว่าหุ้นแม่ ระวังไล่ราคา)'
          : '⚖️ FAIR (สอดคล้องราคาหุ้นแม่ตามจริง)'
      : `⚖️ ราคาตลาดจริง (${enriched.priceDay || 'ล่าสุด'})`;

    const { bars: _omitBars, ...cleanDr } = enriched;
    const tradingHours = drTradingHoursInfo(asset.symbol);
    return {
      status: 'available',
      symbol: asset.symbol,
      row: {
        ...cleanDr,
        name: spec.name && spec.name !== asset.symbol ? spec.name : cleanDr.name,
        currentDrPrice: enriched.price,
        currentPrice: enriched.price,
        drPrice: enriched.price,
        underlying: spec.underlying,
        underlyingUsd,
        currency: spec.currency,
        fxRate,
        conversionRatio: spec.ratio,
        bridge,
        scored,
        tradingHours,
        fairPrice,
        diffPct,
        buyZone: `${Number((entry * 0.985).toFixed(2)).toFixed(2)} - ${Number(entry).toFixed(2)} ฿`,
        sl: Number(sl).toFixed(2),
        tp1: Number(tp1).toFixed(2),
        tp2: Number(tp2).toFixed(2),
        riskReward: scored?.riskReward ? `1 : ${scored.riskReward}` : '1 : 2.0',
        spreadStatus,
        diagnosis:
          scored?.reason ||
          `ราคาตลาดจริง ${enriched.price?.toFixed(2)} ฿ (${enriched.priceDay || 'ล่าสุด'})${bridge ? ` · Fair Value ${bridge.fairPriceThb.toFixed(2)} ฿ (${bridge.diffPct >= 0 ? '+' : ''}${bridge.diffPct.toFixed(2)}%)` : ''}`,
      },
    };
  }

  const { bars: _omitBars, ...cleanRow } = enriched;
  return {
    status: 'available',
    symbol: asset.symbol,
    row: cleanRow,
  };
}

export async function enrichRowsWithLiveQuotes(rows = [], market = 'thai') {
  if (!Array.isArray(rows) || !rows.length) return rows;
  const assets = rows
    .filter(r => r && r.symbol && r.status !== 'unavailable')
    .map(r => resolveCatalogOrDynamicAsset(r.symbol, r.market || market))
    .filter(Boolean);
  if (!assets.length) return rows;

  const quotes = await fetchLiveQuotesBySymbol(assets);
  if (!quotes.size) return rows;

  const symbols = assets.map(a => a.symbol);
  const barsBySymbol = new Map();
  try {
    const dbRows = await storage.all(
      "SELECT symbol, time, bar_json FROM scanner_candles WHERE timeframe = '1d' AND symbol IN (SELECT value FROM json_each(?)) ORDER BY symbol ASC, time ASC",
      JSON.stringify(symbols)
    );
    for (const r of dbRows || []) {
      try {
        const p = JSON.parse(r.bar_json);
        const list = barsBySymbol.get(r.symbol) || [];
        list.push({ time: r.time, open: p.open, high: p.high, low: p.low, close: p.close, volume: p.volume ?? 0 });
        barsBySymbol.set(r.symbol, list);
      } catch {
        // skip invalid bar
      }
    }
  } catch {
    // non-fatal
  }

  return rows.map(row => {
    const q = quotes.get(row.symbol);
    if (!q) return row;
    const bars = barsBySymbol.get(row.symbol) || [];
    const overlaid = overlayLiveQuoteOnRawRow({ ...row, bars }, q);
    const enriched = market === 'us' ? enrichUsRow(overlaid) : enrichThaiRow(overlaid);
    const { bars: _omitBars, ...clean } = enriched;
    return clean;
  });
}

export async function enrichRadarFeedWithLiveQuotes(body, market = 'dr') {
  if (!body || typeof body !== 'object') return body;
  const rawFxAndUnderlyings = ['USDTHB=X', 'HKDTHB=X', 'JPYTHB=X', 'EURTHB=X'];
  const listKey = market === 'thai' ? 'scoredThaiStocks' : 'scoredDRs';
  const items = Array.isArray(body[listKey]) ? body[listKey] : [];

  const assets = items.map(item => resolveCatalogOrDynamicAsset(item.symbol, market)).filter(Boolean);
  if (market === 'dr') {
    for (const item of items) {
      const spec = resolveDrSpec(item.symbol);
      if (spec?.underlying) rawFxAndUnderlyings.push(spec.underlying);
    }
  }

  const [liveQuotes, rawQuotes] = await Promise.all([
    fetchLiveQuotesBySymbol(assets),
    fetchRawYahooQuotes(rawFxAndUnderlyings),
  ]);

  const liveUsdThb = Number.isFinite(rawQuotes.get('USDTHB=X')?.regularMarketPrice)
    ? Number(rawQuotes.get('USDTHB=X').regularMarketPrice.toFixed(4))
    : body.liveUsdThb ?? null;
  const liveHkdThb = Number.isFinite(rawQuotes.get('HKDTHB=X')?.regularMarketPrice)
    ? Number(rawQuotes.get('HKDTHB=X').regularMarketPrice.toFixed(4))
    : body.liveHkdThb ?? null;

  const symbols = items.map(i => i.symbol);
  const barsBySymbol = new Map();
  if (symbols.length > 0) {
    try {
      const dbRows = await storage.all(
        "SELECT symbol, time, bar_json FROM scanner_candles WHERE timeframe = '1d' AND symbol IN (SELECT value FROM json_each(?)) ORDER BY symbol ASC, time ASC",
        JSON.stringify(symbols)
      );
      for (const r of dbRows || []) {
        try {
          const p = JSON.parse(r.bar_json);
          const list = barsBySymbol.get(r.symbol) || [];
          list.push({ time: r.time, open: p.open, high: p.high, low: p.low, close: p.close, volume: p.volume ?? 0 });
          barsBySymbol.set(r.symbol, list);
        } catch {}
      }
    } catch {}
  }

  const updatedItems = items.map(item => {
    const q = liveQuotes.get(item.symbol);
    const bars = barsBySymbol.get(item.symbol) || [];
    const baseRaw = q ? overlayLiveQuoteOnRawRow({ ...item, price: item.currentDrPrice ?? item.currentPrice ?? item.price, bars }, q) : { ...item, bars };
    const price = q?.price ?? item.currentDrPrice ?? item.currentPrice ?? item.price;
    const changePct = q?.changePercent ?? item.changePct ?? item.changePercent ?? 0;
    const closes = baseRaw.bars.map(b => b.close);
    const highs = baseRaw.bars.map(b => b.high);
    const lows = baseRaw.bars.map(b => b.low);
    const spec = market === 'dr' ? resolveDrSpec(item.symbol) : null;
    const scored = closes.length >= 20 && Number.isFinite(price)
      ? scoreDRCandidate({
          symbol: item.symbol,
          currentPrice: price,
          changePct,
          closes,
          highs,
          lows,
          underlying: spec?.underlying ?? item.underlying ?? null,
        })
      : item.scored;

    let bridge = item.bridge ?? null;
    let underlyingUsd = item.underlyingUsd ?? null;
    if (market === 'dr' && spec?.underlying && spec?.ratio > 0) {
      const uQuote = rawQuotes.get(spec.underlying.toUpperCase());
      const fxTicker = fxSymbolForCurrency(spec.currency);
      const fQuote = rawQuotes.get(fxTicker.toUpperCase());
      if (Number.isFinite(uQuote?.regularMarketPrice) && uQuote.regularMarketPrice > 0) {
        underlyingUsd = Number(uQuote.regularMarketPrice.toFixed(2));
      }
      const fxRate = Number.isFinite(fQuote?.regularMarketPrice) ? fQuote.regularMarketPrice : null;
      if (underlyingUsd && fxRate && Number.isFinite(price)) {
        const calc = calcIndicativePrice({
          underlyingUsd,
          usdThbRate: fxRate,
          conversionRatio: spec.ratio,
          currentDrPrice: price,
        });
        if (calc) bridge = { ...calc, currency: spec.currency };
      }
    }

    const { bars: _omit, ...rest } = baseRaw;
    return {
      ...rest,
      name: spec?.name && spec.name !== item.symbol ? spec.name : rest.name,
      currentDrPrice: price,
      currentPrice: price,
      price,
      changePct,
      changePercent: changePct,
      dataAsOf: q?.marketTimeIso ?? item.dataAsOf,
      underlying: spec?.underlying ?? item.underlying ?? null,
      underlyingUsd,
      currency: spec?.currency ?? item.currency ?? 'THB',
      conversionRatio: spec?.ratio ?? item.conversionRatio ?? null,
      scored: scored ?? item.scored,
      bridge,
    };
  });

  const morning = list =>
    [...list]
      .filter(i => (i.scored?.totalScore ?? 0) >= 8)
      .sort((a, b) => (b.scored?.totalScore ?? 0) - (a.scored?.totalScore ?? 0))
      .slice(0, 2)
      .map(i => ({
        symbol: i.symbol,
        name: i.name,
        market: i.market,
        currentPrice: i.currentDrPrice,
        entry: i.scored.entry,
        tp1: i.scored.tp1,
        tp2: i.scored.tp2,
        sl: i.scored.sl,
        riskReward: i.scored.riskReward,
        changePct: i.changePct,
        status: i.currentDrPrice <= i.scored.entry * 1.01 ? 'In Buy Zone' : 'Waiting',
        statusThai: i.currentDrPrice <= i.scored.entry * 1.01 ? 'อยู่ในโซนซื้อ S2-S3' : 'รอรับย่อตัว',
        source: i.source,
        dataAsOf: i.dataAsOf,
      }));

  // Populate Thai High-Dividend stocks with live Yahoo prices & dividend yields when market === 'thai'
  let liveDividendStocks = body.liveDividendStocks ?? [];
  let avgDivYield = body.avgDivYield ?? '—';
  let dividendStatus = body.dividendStatus ?? 'unavailable';

  if (market === 'thai') {
    const divAssets = TOP_THAI_DIVIDEND_STOCKS.map(d => resolveCatalogOrDynamicAsset(d.symbol, 'thai')).filter(Boolean);
    const divQuotes = await fetchLiveQuotesBySymbol(divAssets);
    const builtDiv = [];
    for (const d of TOP_THAI_DIVIDEND_STOCKS) {
      const q = divQuotes.get(d.symbol);
      if (!q || !Number.isFinite(q.price) || !Number.isFinite(q.dividendPercent) || q.dividendPercent <= 0) continue;
      const asset = ALL_ASSETS.find(a => a.symbol === d.symbol);
      const annualDividend = Number(((q.price * q.dividendPercent) / 100).toFixed(2));
      const safetyScore = Math.min(96, Math.max(72, Math.round(80 + (q.pe && q.pe < 15 ? 10 : 4) - (q.dividendPercent > 9 ? 5 : 0))));
      builtDiv.push({
        symbol: d.symbol,
        name: asset?.name || q.name || d.symbol,
        sector: asset?.sector || d.bucket,
        price: q.price,
        annualDividend,
        yieldPct: q.dividendPercent,
        frequency: ['DIF', 'CPNREIT'].includes(d.symbol) ? 'รายไตรมาส (4 ครั้ง/ปี)' : 'ปีละ 2 ครั้ง (Interim + Final)',
        lastXdDate: `ข้อมูลจริง Yahoo (${q.priceDay})`,
        nextXdDate: q.pe ? `P/E ${q.pe.toFixed(1)}×` : 'ติดตามประกาศ SET',
        safetyScore,
      });
    }
    if (builtDiv.length > 0) {
      liveDividendStocks = builtDiv;
      avgDivYield = (builtDiv.reduce((s, i) => s + i.yieldPct, 0) / builtDiv.length).toFixed(2);
      dividendStatus = 'available';
    }
  }

  return {
    ...body,
    liveUsdThb,
    liveHkdThb,
    [listKey]: updatedItems,
    ...(market === 'thai'
      ? {
          topMorningThai: morning(updatedItems),
          allMorningSignals: morning(updatedItems),
          liveDividendStocks,
          avgDivYield,
          dividendStatus,
        }
      : {
          topMorningDr: morning(updatedItems),
          allMorningSignals: morning(updatedItems),
        }),
  };
}

export async function fetchWatchlistQuotes(symbols = [], market = 'thai') {
  const assets = symbols.map(s => resolveCatalogOrDynamicAsset(s, market)).filter(Boolean);
  if (!assets.length) return [];

  const liveMap = await fetchLiveQuotesBySymbol(assets);
  const symbolList = assets.map(a => a.symbol);
  const storedBySymbol = new Map();

  try {
    const rows = await storage.all(
      "SELECT symbol, time, bar_json, source FROM scanner_candles WHERE timeframe = '1d' AND symbol IN (SELECT value FROM json_each(?)) ORDER BY symbol ASC, time ASC",
      JSON.stringify(symbolList)
    );
    for (const r of rows || []) {
      try {
        const p = JSON.parse(r.bar_json);
        const list = storedBySymbol.get(r.symbol) || [];
        list.push({ time: r.time, open: p.open, high: p.high, low: p.low, close: p.close, volume: p.volume ?? 0 });
        storedBySymbol.set(r.symbol, list);
      } catch {}
    }
  } catch {}

  return assets.map(asset => {
    const q = liveMap.get(asset.symbol);
    const bars = storedBySymbol.get(asset.symbol) || [];
    const lastBar = bars.at(-1);
    const prevBar = bars.length > 1 ? bars.at(-2) : lastBar;
    const price = q?.price ?? lastBar?.close ?? null;
    const changePercent = q?.changePercent ?? (lastBar && prevBar && prevBar.close > 0 ? Number((((lastBar.close - prevBar.close) / prevBar.close) * 100).toFixed(2)) : null);
    const observedAt = q?.marketTimeIso ?? (lastBar ? `${lastBar.time}T17:00:00+07:00` : null);

    if (!Number.isFinite(price) || price <= 0) {
      return {
        symbol: asset.symbol,
        instrumentId: asset.instrumentId,
        market: asset.id || market,
        status: 'unavailable',
        price: null,
        changePercent: null,
      };
    }

    let trend = null;
    let score = null;
    let label = null;
    if ((asset.id || market) === 'us' && bars.length >= 20) {
      const overlaid = q ? overlayLiveQuoteOnRawRow({ symbol: asset.symbol, instrumentId: asset.instrumentId, price, changePercent, bars }, q) : { symbol: asset.symbol, instrumentId: asset.instrumentId, price, changePercent, bars };
      const usEnriched = enrichUsRow(overlaid);
      trend = usEnriched.stage === 2 ? 'up' : usEnriched.stage === 4 ? 'down' : 'sideways';
      score = usEnriched.healthScore ?? null;
      label = usEnriched.stageLabel ?? null;
    }

    const sourceLabel = q?.provider === 'webull'
      ? 'Webull OpenAPI · Live Market'
      : q?.provider === 'fmp'
        ? 'FMP · Live Market'
        : q
          ? 'Yahoo Finance · Live Market'
          : 'Yahoo Finance · Historical EOD';

    return {
      symbol: asset.symbol,
      instrumentId: asset.instrumentId,
      market: asset.id || market,
      status: 'available',
      price,
      changePercent,
      change: Number.isFinite(price) && Number.isFinite(changePercent) ? Number((price - price / (1 + changePercent / 100)).toFixed(2)) : null,
      observedAt,
      dataAsOf: observedAt,
      provider: q?.provider ?? (q ? 'yahoo' : null),
      source: sourceLabel,
      bid: q?.bid ?? null,
      ask: q?.ask ?? null,
      bidSize: q?.bidSize ?? null,
      askSize: q?.askSize ?? null,
      spreadPercent: q?.spreadPercent ?? null,
      pe: q?.pe ?? null,
      pb: q?.pb ?? null,
      dividendPercent: q?.dividendPercent ?? null,
      epsTtm: q?.epsTtm ?? null,
      fiftyTwoWeekHigh: q?.fiftyTwoWeekHigh ?? null,
      fiftyTwoWeekLow: q?.fiftyTwoWeekLow ?? null,
      tradeStatus: q?.tradeStatus ?? null,
      trend,
      score,
      label,
    };
  });
}

const US_DR_BRIDGE_MAP = new Map(
  [...(DR_SPECS || []), ...EXTRA_DR_SPECS]
    .filter(s => s.currency === 'USD' && s.underlying && s.ratio > 0)
    .map(s => [s.underlying.toUpperCase(), s])
);

export async function attachThaiDrSpread(usRows = [], { fxRate = null } = {}) {
  if (!Array.isArray(usRows) || !usRows.length) return usRows;
  const matched = usRows
    .map(row => ({ row, spec: US_DR_BRIDGE_MAP.get(String(row?.symbol || '').toUpperCase()) }))
    .filter(item => item.spec);
  if (!matched.length) return usRows;

  const drSymbols = [...new Set(matched.map(m => m.spec.symbol))];
  const [drQuotes, fxMap] = await Promise.all([
    fetchWatchlistQuotes(drSymbols, 'dr').catch(() => []),
    fxRate && fxRate > 0 ? Promise.resolve(new Map()) : fetchRawYahooQuotes(['USDTHB=X']),
  ]);
  const drMap = new Map(drQuotes.filter(q => q?.status === 'available' && Number.isFinite(q.price)).map(q => [q.symbol, q]));
  const liveFx = Number.isFinite(fxRate) && fxRate > 0
    ? fxRate
    : Number(fxMap.get('USDTHB=X')?.regularMarketPrice) || null;

  return usRows.map(row => {
    const spec = US_DR_BRIDGE_MAP.get(String(row?.symbol || '').toUpperCase());
    if (!spec || !Number.isFinite(row.price)) return row;
    const drQ = drMap.get(spec.symbol);
    if (!drQ || !liveFx) return row;
    const calc = calcIndicativePrice({
      underlyingUsd: row.price,
      usdThbRate: liveFx,
      conversionRatio: spec.ratio,
      currentDrPrice: drQ.price,
    });
    if (!calc) return row;
    return {
      ...row,
      drBridge: {
        drSymbol: spec.symbol,
        ratio: spec.ratio,
        fxRate: Number(liveFx.toFixed(2)),
        drPriceThb: drQ.price,
        drChangePct: drQ.changePercent ?? null,
        fairValueThb: calc.fairPriceThb,
        diffThb: calc.diffThb,
        diffPct: calc.diffPct,
        spreadStatus: calc.diffPct < -0.5
          ? '🟢 ถูกกว่าหุ้นแม่ (Discount)'
          : calc.diffPct > 2.0
            ? '⚠️ แพงกว่าหุ้นแม่ (Premium)'
            : '⚖️ ใกล้เคียงมูลค่าหุ้นแม่',
      },
    };
  });
}
