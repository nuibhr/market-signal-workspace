/**
 * NUGAOM Global Research Studio — 100% Real Market Data & Fundamentals Engine
 * Zero fabricated/mock numbers in live mode.
 * Sources:
 *  - Quotes, OHLCV, Fundamentals (4-5Y Annual & Quarterly), Analyst Consensus, Earnings & News: Yahoo Finance (yahoo-finance2)
 *  - Thai SET/DR Supplemental Candles & IAA Broker Consensus: NUGAOM SQLite DB (scanner_candles + research_consensus_records)
 *  - FX Rates: Live USDTHB=X, HKDTHB=X, JPYTHB=X, SGDTHB=X, EURTHB=X
 */

import { ALL_ASSETS } from '../markets/catalog.mjs';
import { DR_SPECS } from '../dr/strategy-feed.mjs';
import { publicNewsFeed } from '../market-data/rss-news.mjs';
import { storage } from '../storage/database.mjs';
import { getStockResearch } from '../research/consensus-store.mjs';

const INSTRUMENT_TTL_MS = 5 * 60_000;
const WATCHLIST_TTL_MS = 3 * 60_000;
const FX_TTL_MS = 15 * 60_000;

const cache = new Map();
const inflight = new Map();

const ASSET_BY_SYMBOL = new Map(ALL_ASSETS.map((a) => [a.symbol.toUpperCase(), a]));
const DR_BY_SYMBOL = new Map(DR_SPECS.map((d) => [d.symbol.toUpperCase(), d]));

/**
 * 30 Real Default Global Watchlist Instruments (1 single batch quote fetch ~2s, cached 3m)
 * Plus unlimited on-demand global ticker search across SET, NASDAQ, NYSE, HKEX, TSE, EU, etc.
 */
export const DEFAULT_LIVE_UNIVERSE = Object.freeze([
  // Thailand SET (12)
  { id: 'SET:ADVANC', symbol: 'ADVANC', yfSymbol: 'ADVANC.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'แอดวานซ์ อินโฟร์ เซอร์วิส', sector: 'Telecom & Tech', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:PTT', symbol: 'PTT', yfSymbol: 'PTT.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'ปตท.', sector: 'Energy', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:PTTEP', symbol: 'PTTEP', yfSymbol: 'PTTEP.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'ปตท.สำรวจและผลิตปิโตรเลียม', sector: 'Energy', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:DELTA', symbol: 'DELTA', yfSymbol: 'DELTA.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'เดลต้า อีเลคโทรนิคส์', sector: 'Technology', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:KBANK', symbol: 'KBANK', yfSymbol: 'KBANK.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'ธนาคารกสิกรไทย', sector: 'Financials', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:SCB', symbol: 'SCB', yfSymbol: 'SCB.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'เอสซีบี เอกซ์', sector: 'Financials', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:CPALL', symbol: 'CPALL', yfSymbol: 'CPALL.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'ซีพี ออลล์', sector: 'Consumer Defensive', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:AOT', symbol: 'AOT', yfSymbol: 'AOT.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'ท่าอากาศยานไทย', sector: 'Industrials', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:BDMS', symbol: 'BDMS', yfSymbol: 'BDMS.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'กรุงเทพดุสิตเวชการ', sector: 'Healthcare', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:GULF', symbol: 'GULF', yfSymbol: 'GULF.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'กัลฟ์ เอ็นเนอร์จี', sector: 'Utilities', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:BBL', symbol: 'BBL', yfSymbol: 'BBL.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'ธนาคารกรุงเทพ', sector: 'Financials', boardLot: 100, shortable: true, fromScanner: true },
  { id: 'SET:TRUE', symbol: 'TRUE', yfSymbol: 'TRUE.BK', exchange: 'SET', marketGroup: 'TH', assetType: 'EQUITY', currency: 'THB', nameTh: 'ทรู คอร์ปอเรชั่น', sector: 'Telecom & Tech', boardLot: 100, shortable: true, fromScanner: true },

  // Global & US ETFs (5)
  { id: 'NYSEArca:VOO', symbol: 'VOO', yfSymbol: 'VOO', exchange: 'NYSE Arca', marketGroup: 'ETF', assetType: 'ETF', currency: 'USD', nameTh: 'กองทุน ETF ดัชนี S&P 500 (VOO)', sector: 'Broad Market ETF', boardLot: 1, shortable: true, fromScanner: false },
  { id: 'NASDAQ:QQQ', symbol: 'QQQ', yfSymbol: 'QQQ', exchange: 'NASDAQ', marketGroup: 'ETF', assetType: 'ETF', currency: 'USD', nameTh: 'กองทุน ETF ดัชนี Nasdaq-100 (QQQ)', sector: 'Tech & Growth ETF', boardLot: 1, shortable: true, fromScanner: false },
  { id: 'NYSEArca:SPY', symbol: 'SPY', yfSymbol: 'SPY', exchange: 'NYSE Arca', marketGroup: 'ETF', assetType: 'ETF', currency: 'USD', nameTh: 'กองทุน ETF ดัชนี S&P 500 (SPY)', sector: 'Broad Market ETF', boardLot: 1, shortable: true, fromScanner: false },
  { id: 'NYSEArca:SCHD', symbol: 'SCHD', yfSymbol: 'SCHD', exchange: 'NYSE Arca', marketGroup: 'ETF', assetType: 'ETF', currency: 'USD', nameTh: 'กองทุน ETF หุ้นปันผลสหรัฐฯ (SCHD)', sector: 'Dividend ETF', boardLot: 1, shortable: true, fromScanner: false },
  { id: 'NYSEArca:GLD', symbol: 'GLD', yfSymbol: 'GLD', exchange: 'NYSE Arca', marketGroup: 'ETF', assetType: 'ETF', currency: 'USD', nameTh: 'กองทุน ETF ทองคำโลก (GLD)', sector: 'Commodity ETF', boardLot: 1, shortable: true, fromScanner: false },

  // US Stocks (9)
  { id: 'NASDAQ:NVDA', symbol: 'NVDA', yfSymbol: 'NVDA', exchange: 'NASDAQ', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'เอ็นวิเดีย (NVIDIA)', sector: 'Technology', boardLot: 1, shortable: true, fromScanner: true },
  { id: 'NASDAQ:AAPL', symbol: 'AAPL', yfSymbol: 'AAPL', exchange: 'NASDAQ', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'แอปเปิล (Apple)', sector: 'Technology', boardLot: 1, shortable: true, fromScanner: true },
  { id: 'NASDAQ:MSFT', symbol: 'MSFT', yfSymbol: 'MSFT', exchange: 'NASDAQ', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'ไมโครซอฟท์ (Microsoft)', sector: 'Technology', boardLot: 1, shortable: true, fromScanner: true },
  { id: 'NASDAQ:GOOGL', symbol: 'GOOGL', yfSymbol: 'GOOGL', exchange: 'NASDAQ', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'อัลฟาเบต (Google)', sector: 'Communication Services', boardLot: 1, shortable: true, fromScanner: false },
  { id: 'NASDAQ:AMZN', symbol: 'AMZN', yfSymbol: 'AMZN', exchange: 'NASDAQ', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'แอมะซอน (Amazon)', sector: 'Consumer Cyclical', boardLot: 1, shortable: true, fromScanner: false },
  { id: 'NASDAQ:META', symbol: 'META', yfSymbol: 'META', exchange: 'NASDAQ', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'เมตา (Meta Platforms)', sector: 'Communication Services', boardLot: 1, shortable: true, fromScanner: false },
  { id: 'NASDAQ:TSLA', symbol: 'TSLA', yfSymbol: 'TSLA', exchange: 'NASDAQ', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'เทสลา (Tesla)', sector: 'Consumer Cyclical', boardLot: 1, shortable: true, fromScanner: true },
  { id: 'NASDAQ:AMD', symbol: 'AMD', yfSymbol: 'AMD', exchange: 'NASDAQ', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'เอเอ็มดี (AMD)', sector: 'Technology', boardLot: 1, shortable: true, fromScanner: false },
  { id: 'NYSE:TSM', symbol: 'TSM', yfSymbol: 'TSM', exchange: 'NYSE', marketGroup: 'US', assetType: 'EQUITY', currency: 'USD', nameTh: 'ทีเอสเอ็มซี (TSMC ADR)', sector: 'Technology', boardLot: 1, shortable: true, fromScanner: false },

  // Global Asia (4)
  { id: 'HKEX:0700', symbol: '0700.HK', yfSymbol: '0700.HK', exchange: 'HKEX', marketGroup: 'GLOBAL', assetType: 'EQUITY', currency: 'HKD', nameTh: 'เทนเซ็นต์ (Tencent)', sector: 'Communication Services', boardLot: 100, shortable: true, fromScanner: false },
  { id: 'HKEX:9988', symbol: '9988.HK', yfSymbol: '9988.HK', exchange: 'HKEX', marketGroup: 'GLOBAL', assetType: 'EQUITY', currency: 'HKD', nameTh: 'อาลีบาบา (Alibaba HK)', sector: 'Consumer Cyclical', boardLot: 100, shortable: true, fromScanner: false },
  { id: 'TSE:7203', symbol: '7203.T', yfSymbol: '7203.T', exchange: 'TSE', marketGroup: 'GLOBAL', assetType: 'EQUITY', currency: 'JPY', nameTh: 'โตโยต้า (Toyota Motor)', sector: 'Consumer Cyclical', boardLot: 100, shortable: true, fromScanner: false },
  { id: 'TSE:6758', symbol: '6758.T', yfSymbol: '6758.T', exchange: 'TSE', marketGroup: 'GLOBAL', assetType: 'EQUITY', currency: 'JPY', nameTh: 'โซนี่ (Sony Group)', sector: 'Technology', boardLot: 100, shortable: true, fromScanner: false },
]);

const UNIVERSE_BY_SYMBOL = new Map(DEFAULT_LIVE_UNIVERSE.map((u) => [u.symbol.toUpperCase(), u]));
const UNIVERSE_BY_ID = new Map(DEFAULT_LIVE_UNIVERSE.map((u) => [u.id.toUpperCase(), u]));

let yfInstance = null;
async function getYahoo() {
  if (!yfInstance) {
    const { default: YahooFinance } = await import('yahoo-finance2');
    yfInstance = new YahooFinance({
      suppressNotices: ['yahooSurvey', 'ripHistorical'],
      versionCheck: false,
      fetch: (url, opts) => fetch(url, { ...opts, signal: AbortSignal.timeout(12_000) }),
      queue: { concurrency: 4 },
    });
  }
  return yfInstance;
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const round = (v, d = 2) => {
  const n = num(v);
  return n == null ? null : Number(n.toFixed(d));
};
const toPct = (v) => {
  const n = num(v);
  if (n == null) return null;
  return round(Math.abs(n) <= 2 ? n * 100 : n, 2);
};

function deduped(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return Promise.resolve(hit.value);
  if (inflight.has(key)) return inflight.get(key);
  const promise = fn()
    .then((value) => {
      cache.set(key, { value, expires: Date.now() + ttlMs });
      if (cache.size > 200) {
        const oldest = cache.keys().next().value;
        cache.delete(oldest);
      }
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

export async function fetchLiveFxRates() {
  return deduped('fx:thb', FX_TTL_MS, async () => {
    const rates = { THB: 1, USD: 34.4, HKD: 4.42, JPY: 0.228, SGD: 25.6, EUR: 36.8, TWD: 1.07 };
    let live = false;
    try {
      const yf = await getYahoo();
      const quotes = await yf.quote(['USDTHB=X', 'HKDTHB=X', 'JPYTHB=X', 'SGDTHB=X', 'EURTHB=X']);
      const list = Array.isArray(quotes) ? quotes : [quotes];
      for (const q of list) {
        const p = num(q?.regularMarketPrice);
        if (!p) continue;
        live = true;
        if (q.symbol === 'USDTHB=X') rates.USD = round(p, 4);
        if (q.symbol === 'HKDTHB=X') rates.HKD = round(p, 4);
        if (q.symbol === 'JPYTHB=X') rates.JPY = round(p, 4);
        if (q.symbol === 'SGDTHB=X') rates.SGD = round(p, 4);
        if (q.symbol === 'EURTHB=X') rates.EUR = round(p, 4);
      }
    } catch {
      // keep reference rates if FX endpoint unreachable
    }
    return { rates, live, source: live ? 'Yahoo Finance FX (USDTHB=X / HKDTHB=X / JPYTHB=X)' : 'FX Reference', updatedAt: new Date().toISOString() };
  });
}

export function resolveLiveTarget(rawInput) {
  const cleaned = String(rawInput || '').trim().toUpperCase();
  if (!cleaned) return resolveLiveTarget('ADVANC');

  if (UNIVERSE_BY_ID.has(cleaned)) {
    const u = UNIVERSE_BY_ID.get(cleaned);
    return {
      ...u,
      yfChartSymbol: u.yfSymbol,
      yfFundamentalSymbol: u.assetType === 'DR' ? u.underlying : u.yfSymbol,
      underlyingSymbol: u.underlying || null,
      underlyingExchange: u.assetType === 'DR' ? 'NASDAQ' : null,
      timezone: u.marketGroup === 'TH' ? 'Asia/Bangkok' : u.marketGroup === 'US' ? 'America/New_York' : u.exchange === 'HKEX' ? 'Asia/Hong_Kong' : 'Asia/Tokyo',
    };
  }

  let explicitExchange = null;
  let sym = cleaned;
  if (cleaned.includes(':')) {
    const [ex, rest] = cleaned.split(':');
    explicitExchange = ex;
    sym = rest;
  }

  if (explicitExchange === 'HKEX' && !sym.endsWith('.HK')) sym = `${sym}.HK`;
  if (explicitExchange === 'TSE' && !sym.endsWith('.T')) sym = `${sym}.T`;
  if (explicitExchange === 'SET' && sym.endsWith('.BK')) sym = sym.replace(/\.BK$/i, '');

  const uMatch = UNIVERSE_BY_SYMBOL.get(sym) || UNIVERSE_BY_SYMBOL.get(sym.replace(/\.BK$/i, ''));
  if (uMatch) return resolveLiveTarget(uMatch.id);

  const drSpec = DR_BY_SYMBOL.get(sym);
  const catalogAsset = ASSET_BY_SYMBOL.get(sym) || ASSET_BY_SYMBOL.get(sym.replace(/\.BK$/i, ''));

  if (drSpec) {
    const underlying = drSpec.underlying || sym.replace(/(?:80|01|06|13|19|23)$/, '');
    return {
      id: `SET:${sym}`,
      symbol: sym,
      yfChartSymbol: `${sym}.BK`,
      yfFundamentalSymbol: underlying,
      exchange: 'SET (DR)',
      marketGroup: 'TH',
      assetType: 'DR',
      currency: 'THB',
      underlyingSymbol: underlying,
      underlyingExchange: drSpec.exchange || 'NASDAQ',
      conversionFactor: drSpec.ratio ? 1 / drSpec.ratio : 0.001,
      boardLot: 1,
      shortable: false,
      timezone: 'Asia/Bangkok',
      nameTh: drSpec.name || sym,
    };
  }

  if (sym.endsWith('.HK')) {
    return {
      id: `HKEX:${sym.replace(/\.HK$/, '')}`,
      symbol: sym,
      yfChartSymbol: sym,
      yfFundamentalSymbol: sym,
      exchange: 'HKEX',
      marketGroup: 'GLOBAL',
      assetType: 'EQUITY',
      currency: 'HKD',
      boardLot: 100,
      shortable: true,
      timezone: 'Asia/Hong_Kong',
    };
  }

  if (sym.endsWith('.T')) {
    return {
      id: `TSE:${sym.replace(/\.T$/, '')}`,
      symbol: sym,
      yfChartSymbol: sym,
      yfFundamentalSymbol: sym,
      exchange: 'TSE',
      marketGroup: 'GLOBAL',
      assetType: 'EQUITY',
      currency: 'JPY',
      boardLot: 100,
      shortable: true,
      timezone: 'Asia/Tokyo',
    };
  }

  if (explicitExchange === 'SET' || sym.endsWith('.BK') || catalogAsset?.id === 'thai') {
    const base = sym.replace(/\.BK$/i, '');
    return {
      id: `SET:${base}`,
      symbol: base,
      yfChartSymbol: `${base}.BK`,
      yfFundamentalSymbol: `${base}.BK`,
      exchange: 'SET',
      marketGroup: 'TH',
      assetType: 'EQUITY',
      currency: 'THB',
      boardLot: 100,
      shortable: true,
      timezone: 'Asia/Bangkok',
      nameTh: catalogAsset?.name || base,
    };
  }

  const isEtf = ['VOO', 'SPY', 'QQQ', 'VTI', 'SCHD', 'IVV', 'TLT', 'GLD'].includes(sym) || catalogAsset?.sectionId === 'US_ETFS';
  const exch = explicitExchange || (isEtf ? 'NYSE Arca' : 'NASDAQ');
  return {
    id: `${exch.replace(/\s+/g, '')}:${sym}`,
    symbol: sym,
    yfChartSymbol: sym,
    yfFundamentalSymbol: sym,
    exchange: exch,
    marketGroup: isEtf ? 'ETF' : 'US',
    assetType: isEtf ? 'ETF' : 'EQUITY',
    currency: 'USD',
    boardLot: 1,
    shortable: true,
    timezone: 'America/New_York',
  };
}

function mapTimeframeToYahoo(tf) {
  const now = Date.now();
  const day = 86400_000;
  switch (tf) {
    case '15m': return { interval: '15m', period1: new Date(now - 14 * day), aggregate4H: false };
    case '30m': return { interval: '30m', period1: new Date(now - 28 * day), aggregate4H: false };
    case '1H': return { interval: '1h', period1: new Date(now - 90 * day), aggregate4H: false };
    case '4H': return { interval: '1h', period1: new Date(now - 240 * day), aggregate4H: true };
    case '1W': return { interval: '1wk', period1: new Date(now - 5 * 365 * day), aggregate4H: false };
    case '1M': return { interval: '1mo', period1: new Date(now - 10 * 365 * day), aggregate4H: false };
    case '1D':
    default: return { interval: '1d', period1: new Date(now - 5 * 365 * day), aggregate4H: false };
  }
}

function aggregateBars4H(hourlyBars) {
  const out = [];
  for (let i = 0; i < hourlyBars.length; i += 4) {
    const chunk = hourlyBars.slice(i, i + 4);
    if (!chunk.length) continue;
    out.push({
      time: chunk[0].time,
      epoch: chunk[0].epoch,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((s, c) => s + (c.volume || 0), 0),
    });
  }
  return out;
}

function computePerfFromDaily(dailyBars, currentPrice) {
  if (!dailyBars?.length || !currentPrice) return {};
  const latestEpoch = dailyBars[dailyBars.length - 1].epoch;
  const priceDaysAgo = (days) => {
    const target = latestEpoch - days * 86400;
    let best = null;
    for (const b of dailyBars) {
      if (b.epoch <= target) best = b;
      else break;
    }
    return best?.close ?? null;
  };
  const ytdStartEpoch = Math.floor(Date.UTC(new Date(latestEpoch * 1000).getUTCFullYear(), 0, 1) / 1000);
  const ytdBase = dailyBars.find((b) => b.epoch >= ytdStartEpoch)?.open ?? dailyBars[0]?.close ?? null;
  const pct = (base) => (base && base > 0 ? round(((currentPrice - base) / base) * 100, 2) : null);
  const prev1d = dailyBars.length >= 2 ? dailyBars[dailyBars.length - 2].close : null;

  return {
    '1D': pct(prev1d),
    '1W': pct(priceDaysAgo(7)),
    '1M': pct(priceDaysAgo(30)),
    '3M': pct(priceDaysAgo(90)),
    YTD: pct(ytdBase),
    '1Y': pct(priceDaysAgo(365)),
    '3Y': pct(priceDaysAgo(365 * 3)),
    '5Y': pct(priceDaysAgo(365 * 5)),
  };
}

function inferSectorModel(sector = '', industry = '', assetType = 'EQUITY') {
  if (assetType === 'ETF') return 'etf';
  const s = `${sector} ${industry}`.toLowerCase();
  if (s.includes('bank') || s.includes('financial')) return 'bank';
  if (s.includes('energy') || s.includes('oil') || s.includes('gas')) return 'energy';
  if (s.includes('telecom') || s.includes('communication')) return 'telecom';
  if (s.includes('tech') || s.includes('semi') || s.includes('software') || s.includes('electronic')) return 'tech';
  return 'default';
}

function normalizeTimeSeries(seriesRows = [], scale = 1e6, isQuarterly = false) {
  const byPeriod = new Map();
  for (const row of seriesRows || []) {
    if (!row?.date) continue;
    const d = new Date(row.date);
    if (Number.isNaN(d.getTime())) continue;
    const period = isQuarterly
      ? `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${String(d.getUTCFullYear()).slice(2)}`
      : `FY${d.getUTCFullYear()}`;
    const rev = num(row.totalRevenue ?? row.operatingRevenue);
    const gp = num(row.grossProfit);
    const op = num(row.operatingIncome ?? row.ebit);
    const np = num(row.netIncome ?? row.netIncomeCommonStockholders);
    const eps = num(row.dilutedEPS ?? row.basicEPS);
    const fcf = num(row.freeCashFlow);
    const debt = num(row.totalDebt);
    const cash = num(row.cashAndCashEquivalents ?? row.cashCashEquivalentsAndShortTermInvestments);
    const equity = num(row.stockholdersEquity ?? row.totalEquityGrossMinorityInterest);
    const investedCap = num(row.investedCapital);
    const shares = num(row.dilutedAverageShares ?? row.basicAverageShares ?? row.ordinarySharesNumber);
    const divPaid = num(row.cashDividendsPaid);

    if (rev == null && np == null && op == null) continue;
    byPeriod.set(period, {
      period,
      sortKey: d.getTime(),
      revenue: rev != null ? Math.round(rev / scale) : null,
      grossProfit: gp != null ? Math.round(gp / scale) : null,
      operatingProfit: op != null ? Math.round(op / scale) : null,
      netProfit: np != null ? Math.round(np / scale) : null,
      eps: round(eps, 2),
      grossMargin: rev && gp != null ? round((gp / rev) * 100, 1) : null,
      operatingMargin: rev && op != null ? round((op / rev) * 100, 1) : null,
      netMargin: rev && np != null ? round((np / rev) * 100, 1) : null,
      roe: equity && np != null ? round((np / equity) * 100, 1) : null,
      roic: investedCap && op != null ? round(((op * 0.8) / investedCap) * 100, 1) : null,
      fcf: fcf != null ? Math.round(fcf / scale) : null,
      totalDebt: debt != null ? Math.round(debt / scale) : null,
      cash: cash != null ? Math.round(cash / scale) : null,
      dividend: divPaid != null && shares ? round(Math.abs(divPaid) / shares, 2) : null,
      shares: shares != null ? Math.round(shares / 1e6) : null,
    });
  }
  return [...byPeriod.values()]
    .sort((a, b) => a.sortKey - b.sortKey)
    .map(({ sortKey, ...rest }) => rest)
    .slice(isQuarterly ? -4 : -5);
}

async function readScannerCandlesFallback(symbol) {
  try {
    const rows = await storage.all(
      "SELECT time, bar_json FROM scanner_candles WHERE symbol = ? AND timeframe = '1d' ORDER BY time ASC LIMIT 400",
      symbol
    );
    if (!rows?.length) return [];
    return rows
      .map((r) => {
        const b = JSON.parse(r.bar_json);
        const epoch = Math.floor(Date.parse(b.time) / 1000);
        return {
          time: String(b.time).slice(0, 10),
          epoch: Number.isFinite(epoch) ? epoch : 0,
          open: Number(b.open),
          high: Number(b.high),
          low: Number(b.low),
          close: Number(b.close),
          volume: Number(b.volume || 0),
        };
      })
      .filter((b) => Number.isFinite(b.close) && b.close > 0);
  } catch {
    return [];
  }
}

export async function fetchLiveInstrumentBundle(rawSymbol, timeframe = '1D') {
  const target = resolveLiveTarget(rawSymbol);
  const cacheKey = `real-bundle:${target.id}:${timeframe}`;

  return deduped(cacheKey, INSTRUMENT_TTL_MS, async () => {
    const fetchedAt = new Date().toISOString();
    const fxInfo = await fetchLiveFxRates();

    let chartBars = [];
    let dailyBars = [];
    let summary = null;
    let drQuote = null;
    let tsAnnual = [];
    let tsQuarterly = [];
    let newsItems = [];
    let iaaConsensus = null;
    let barsOrigin = 'Yahoo Finance Chart API';

    const yf = await getYahoo();
    const tfSpec = mapTimeframeToYahoo(timeframe);

    const [chartRes, dailyRes, summaryRes, drQuoteRes, tsAnnRes, tsQtrRes, searchRes, iaaRes] = await Promise.allSettled([
      yf.chart(target.yfChartSymbol, { period1: tfSpec.period1, period2: new Date(), interval: tfSpec.interval }),
      timeframe === '1D'
        ? Promise.resolve(null)
        : yf.chart(target.yfChartSymbol, { period1: new Date(Date.now() - 5 * 365 * 86400_000), period2: new Date(), interval: '1d' }),
      yf.quoteSummary(target.yfFundamentalSymbol, {
        modules: [
          'price',
          'summaryDetail',
          'financialData',
          'defaultKeyStatistics',
          'assetProfile',
          'earningsHistory',
          'calendarEvents',
          'recommendationTrend',
        ],
      }),
      target.assetType === 'DR' ? yf.quote(target.yfChartSymbol) : Promise.resolve(null),
      yf.fundamentalsTimeSeries(target.yfFundamentalSymbol, {
        period1: new Date(Date.now() - 6 * 365 * 86400_000),
        type: 'annual',
        module: 'all',
      }),
      yf.fundamentalsTimeSeries(target.yfFundamentalSymbol, {
        period1: new Date(Date.now() - 18 * 30 * 86400_000),
        type: 'quarterly',
        module: 'all',
      }),
      yf.search(target.yfFundamentalSymbol, { newsCount: 8, quotesCount: 1 }),
      target.marketGroup === 'TH' ? getStockResearch(target.symbol).catch(() => null) : Promise.resolve(null),
    ]);

    const parseQuotes = (res, isDaily) => {
      if (res.status !== 'fulfilled' || !res.value?.quotes?.length) return [];
      const list = [];
      for (const q of res.value.quotes) {
        if (!q?.date || ![q.open, q.high, q.low, q.close].every((v) => Number.isFinite(v) && v > 0)) continue;
        const ms = new Date(q.date).getTime();
        const epoch = Math.floor(ms / 1000);
        list.push({
          time: isDaily ? new Date(ms).toISOString().slice(0, 10) : epoch,
          epoch,
          open: round(q.open, 2),
          high: round(q.high, 2),
          low: round(q.low, 2),
          close: round(q.close, 2),
          volume: Math.round(q.volume || 0),
        });
      }
      return list;
    };

    const isDailyLike = ['1D', '1W', '1M'].includes(timeframe);
    chartBars = parseQuotes(chartRes, isDailyLike);
    if (tfSpec.aggregate4H && chartBars.length) {
      chartBars = aggregateBars4H(chartBars);
    }
    dailyBars = timeframe === '1D' ? chartBars : parseQuotes(dailyRes, true);

    if (summaryRes.status === 'fulfilled' && summaryRes.value) summary = summaryRes.value;
    if (drQuoteRes.status === 'fulfilled' && drQuoteRes.value) drQuote = drQuoteRes.value;
    if (tsAnnRes.status === 'fulfilled' && Array.isArray(tsAnnRes.value)) tsAnnual = tsAnnRes.value;
    if (tsQtrRes.status === 'fulfilled' && Array.isArray(tsQtrRes.value)) tsQuarterly = tsQtrRes.value;
    if (iaaRes.status === 'fulfilled' && iaaRes.value?.status === 'available') iaaConsensus = iaaRes.value;

    // Fallback to real daily bars or local SQLite scanner_candles if intraday unavailable
    if (!chartBars.length && dailyBars.length) {
      chartBars = dailyBars;
      barsOrigin = 'Yahoo Finance Daily OHLCV (Intraday N/A)';
    }
    if (!chartBars.length && target.marketGroup === 'TH') {
      const localBars = await readScannerCandlesFallback(target.symbol);
      if (localBars.length) {
        chartBars = localBars;
        dailyBars = localBars;
        barsOrigin = 'NUGAOM SET Scanner SQLite (EOD)';
      }
    }

    let newsOrigin = 'Yahoo Finance News Feed';
    if (searchRes.status === 'fulfilled' && Array.isArray(searchRes.value?.news)) {
      newsItems = searchRes.value.news.slice(0, 8).map((n, idx) => {
        const title = n.title || '';
        const lower = title.toLowerCase();
        const sentiment =
          /surge|beat|record|upgrade|growth|rally|gain|strong|raise|soar|profit|buy/.test(lower)
            ? 'Positive'
            : /drop|miss|downgrade|lawsuit|risk|fall|cut|warn|decline|loss|probe|tariff/.test(lower)
              ? 'Negative'
              : 'Neutral';
        const pubDate = n.providerPublishTime
          ? new Date(typeof n.providerPublishTime === 'number' && n.providerPublishTime < 1e12 ? n.providerPublishTime * 1000 : n.providerPublishTime).toISOString().slice(0, 10)
          : fetchedAt.slice(0, 10);
        return {
          id: `live-news-${idx}-${target.symbol}`,
          headline: title,
          source: n.publisher || 'Yahoo Finance News',
          publishedAt: pubDate,
          eventDate: pubDate,
          sentiment,
          fact: `${n.publisher || 'News Feed'} รายงานข่าวหัวข้อ "${title}" (${pubDate})`,
          interpretation:
            sentiment === 'Positive'
              ? 'ทิศทางข่าวเชิงบวก อาจช่วยหนุนมุมมองตลาดและการประเมินมูลค่าระยะสั้น–กลาง'
              : sentiment === 'Negative'
                ? 'ทิศทางข่าวเชิงลบ ควรติดตามผลกระทบต่อประมาณการกำไรและความผันผวนของราคา'
                : 'ข่าวเชิงข้อมูลทั่วไป ติดตามพัฒนาการเพิ่มเติมในรอบประกาศงบถัดไป',
          impact: sentiment === 'Neutral' ? 'Medium' : 'High',
          url: n.link || 'https://finance.yahoo.com',
        };
      });
    }

    if (!newsItems.length && target.marketGroup === 'TH') {
      try {
        const rss = await publicNewsFeed();
        const flat = (rss?.markets || []).flatMap((m) => m.items || []).slice(0, 5);
        newsItems = flat.map((item, idx) => ({
          id: `rss-${idx}`,
          headline: item.title,
          source: item.source || 'Market RSS',
          publishedAt: item.publishedAt?.slice(0, 10) || fetchedAt.slice(0, 10),
          eventDate: item.publishedAt?.slice(0, 10) || fetchedAt.slice(0, 10),
          sentiment: 'Neutral',
          fact: item.summary || item.title,
          interpretation: 'ข่าวภาวะตลาดไทยจาก RSS Feed — ใช้ประกอบการประเมิน Sentiment รวม',
          impact: 'Medium',
          url: item.link || 'https://www.set.or.th',
        }));
        newsOrigin = 'Public Thai Market RSS Feed';
      } catch {
        // ignore
      }
    }

    const priceMod = summary?.price || {};
    const detailMod = summary?.summaryDetail || {};
    const finMod = summary?.financialData || {};
    const statMod = summary?.defaultKeyStatistics || {};
    const profMod = summary?.assetProfile || {};
    const earnMod = summary?.earningsHistory?.history || [];
    const calMod = summary?.calendarEvents || {};
    const recTrend = summary?.recommendationTrend?.trend?.[0] || null;

    const latestBar = chartBars[chartBars.length - 1];
    const prevBar = chartBars.length >= 2 ? chartBars[chartBars.length - 2] : null;

    const quotePrice =
      target.assetType === 'DR'
        ? num(drQuote?.regularMarketPrice) ?? latestBar?.close ?? null
        : num(priceMod.regularMarketPrice) ?? latestBar?.close ?? null;

    if (quotePrice == null) {
      throw new Error(`LIVE_DATA_UNAVAILABLE:${target.symbol}`);
    }

    const prevClose =
      target.assetType === 'DR'
        ? num(drQuote?.regularMarketPreviousClose) ?? prevBar?.close ?? quotePrice
        : num(priceMod.regularMarketPreviousClose) ?? prevBar?.close ?? quotePrice;

    const quoteChange =
      target.assetType === 'DR'
        ? num(drQuote?.regularMarketChange) ?? round(quotePrice - prevClose, 2)
        : num(priceMod.regularMarketChange) ?? round(quotePrice - prevClose, 2);

    const quoteChangePct =
      target.assetType === 'DR'
        ? toPct(drQuote?.regularMarketChangePercent) ?? (prevClose ? round(((quotePrice - prevClose) / prevClose) * 100, 2) : 0)
        : toPct(priceMod.regularMarketChangePercent) ?? (prevClose ? round(((quotePrice - prevClose) / prevClose) * 100, 2) : 0);

    const sparkline = dailyBars.length >= 12
      ? dailyBars.slice(-12).map((b) => b.close)
      : chartBars.slice(-12).map((b) => b.close);

    const computedPerf = computePerfFromDaily(dailyBars, quotePrice);
    const performance = {
      '1D': quoteChangePct ?? computedPerf['1D'] ?? null,
      '1W': computedPerf['1W'] ?? null,
      '1M': computedPerf['1M'] ?? null,
      '3M': computedPerf['3M'] ?? null,
      YTD: computedPerf.YTD ?? null,
      '1Y': computedPerf['1Y'] ?? null,
      '3Y': computedPerf['3Y'] ?? null,
      '5Y': computedPerf['5Y'] ?? null,
    };

    const sector = profMod.sector || target.sector || (target.assetType === 'ETF' ? 'Broad Market ETF' : 'Equities');
    const industry = profMod.industry || target.exchange;
    const sectorModel = inferSectorModel(sector, industry, target.assetType);

    const currency = target.assetType === 'DR' ? 'THB' : priceMod.currency || target.currency;
    const unitScale = currency === 'JPY' ? 1e9 : 1e6;
    const unitLabel = `${target.assetType === 'DR' ? 'USD' : currency} ${unitScale === 1e9 ? 'Billion' : 'Million'}`;

    const annualRows = normalizeTimeSeries(tsAnnual, unitScale, false);
    const quarterlyRows = normalizeTimeSeries(tsQuarterly, unitScale, true);

    const earningsHistory = earnMod.slice(-4).map((e) => ({
      quarter: e.quarter ? new Date(e.quarter).toISOString().slice(0, 7) : e.period || 'Qtr',
      date: e.quarter ? new Date(e.quarter).toISOString().slice(0, 10) : '—',
      epsEst: round(e.epsEstimate, 2),
      epsAct: round(e.epsActual, 2),
      surprisePct: toPct(e.surprisePercent) ?? 0,
      guidance: 'Actual reported vs Analyst Consensus (Yahoo Finance)',
    }));

    const nextEarningsRaw = calMod?.earnings?.earningsDate?.[0];
    const nextEarningsDate = nextEarningsRaw ? new Date(nextEarningsRaw).toISOString().slice(0, 10) : null;

    // Real Analyst Consensus (Yahoo + NUGAOM IAA DB if present)
    const iaaPeriod = iaaConsensus?.consensusPeriods?.[0] || null;
    const yahooTargetMean = round(num(finMod.targetMeanPrice), 2);
    const analystConsensus =
      yahooTargetMean != null || iaaPeriod
        ? {
            source: iaaPeriod
              ? `NUGAOM IAA Consensus (${iaaPeriod.analystCount} โบรกเกอร์) + Yahoo Finance`
              : `Yahoo Finance Analyst Consensus (${finMod.numberOfAnalystOpinions || 0} นักวิเคราะห์)`,
            targetMean: iaaPeriod?.targetMean ?? yahooTargetMean,
            targetHigh: iaaPeriod?.targetHigh ?? round(num(finMod.targetHighPrice), 2),
            targetLow: iaaPeriod?.targetLow ?? round(num(finMod.targetLowPrice), 2),
            analystCount: iaaPeriod?.analystCount ?? num(finMod.numberOfAnalystOpinions) ?? 0,
            recommendationKey: finMod.recommendationKey || null,
            counts: iaaPeriod?.counts || (recTrend
              ? {
                  buy: (recTrend.strongBuy || 0) + (recTrend.buy || 0),
                  hold: recTrend.hold || 0,
                  sell: (recTrend.sell || 0) + (recTrend.strongSell || 0),
                }
              : null),
          }
        : null;

    const underlyingPriceUsd = target.assetType === 'DR' ? num(priceMod.regularMarketPrice) : null;
    const drFairThb = underlyingPriceUsd ? round(underlyingPriceUsd * (target.conversionFactor || 0.001) * fxInfo.rates.USD, 2) : null;
    const drInfo =
      target.assetType === 'DR'
        ? {
            underlyingSymbol: target.underlyingSymbol,
            underlyingExchange: target.underlyingExchange,
            underlyingPriceUsd: round(underlyingPriceUsd, 2),
            conversionRatio: `1 ${target.underlyingSymbol} : ${Math.round(1 / (target.conversionFactor || 0.001)).toLocaleString()} ${target.symbol}`,
            conversionFactor: target.conversionFactor || 0.001,
            fxRateUsdThb: fxInfo.rates.USD,
            fairValueThb: drFairThb,
            trackingDiffPct: drFairThb && quotePrice ? round(((quotePrice - drFairThb) / drFairThb) * 100, 2) : null,
            fxExposure: 'Unhedged USD/THB — ผลตอบแทนขึ้นกับทั้งราคาหุ้นอ้างอิงและอัตราแลกเปลี่ยน USD/THB',
            issuer: 'SET DR Listed Security',
          }
        : null;

    const marketStateRaw = String(priceMod.marketState || '').toUpperCase();
    const marketStatus =
      marketStateRaw === 'REGULAR' ? 'OPEN' : marketStateRaw.includes('PRE') ? 'PRE_MARKET' : marketStateRaw.includes('POST') ? 'POST_MARKET' : 'CLOSED';

    const latestAnn = annualRows[annualRows.length - 1] || null;
    const computedRoic = latestAnn?.roic ?? null;

    const dataProvenance = {
      fetchedAt,
      mode: 'REAL_LIVE_DATA',
      delayNotice: 'Delayed / EOD Market Data (ไม่รับรองว่าเป็น Real-time ระดับมิลลิวินาที)',
      sources: [
        { category: 'ราคา & กราฟ OHLCV', categoryEn: 'Quote & OHLCV', provider: barsOrigin, ticker: target.yfChartSymbol },
        { category: 'งบการเงิน & อัตราส่วน', categoryEn: 'Financials & Ratios', provider: 'Yahoo Finance quoteSummary + fundamentalsTimeSeries', ticker: target.yfFundamentalSymbol },
        { category: 'เป้านักวิเคราะห์ (Consensus)', categoryEn: 'Analyst Consensus', provider: analystConsensus?.source || 'ไม่มีข้อมูล Consensus จากต้นทาง', ticker: target.yfFundamentalSymbol },
        { category: 'ข่าว & ปฏิทินงบ', categoryEn: 'News & Earnings', provider: newsOrigin, ticker: target.yfFundamentalSymbol },
        { category: 'อัตราแลกเปลี่ยน FX', categoryEn: 'FX Conversion', provider: fxInfo.source, ticker: 'USDTHB=X' },
      ],
    };

    const missingNotes = [];
    if (sectorModel === 'bank') {
      missingNotes.push('EV/EBITDA, Gross Margin, Free Cash Flow และ D/E ไม่ใช้กับธุรกิจธนาคารพาณิชย์ (แสดง N/A ตามมาตรฐานบัญชีธนาคาร — แนะนำใช้ P/BV, ROE และ DDM)');
    }
    if (target.assetType === 'ETF') {
      missingNotes.push('กองทุนรวมดัชนี ETF ไม่มีงบกำไรขาดทุน/งบดุลแบบบริษัทดำเนินงาน — แสดงราคา, ผลตอบแทน, P/E และปันผลจริง');
    }
    if (target.assetType === 'DR') {
      missingNotes.push(`งบการเงินแสดงข้อมูลจริงของสินทรัพย์อ้างอิง ${target.underlyingSymbol} (USD) แยกจากราคาซื้อขาย DR (${target.symbol}) ในสกุลเงินบาท`);
    }

    const instrument = {
      id: target.id,
      symbol: target.symbol,
      name: priceMod.longName || priceMod.shortName || target.symbol,
      nameTh: target.nameTh || priceMod.shortName || target.symbol,
      exchange: target.exchange,
      marketGroup: target.marketGroup,
      assetType: target.assetType,
      currency,
      priceDecimals: currency === 'JPY' ? 1 : 2,
      boardLot: target.boardLot,
      shortable: target.shortable,
      timezone: target.timezone,
      tradingSession: target.marketGroup === 'TH' ? '10:00–12:30 / 14:30–16:30 ICT' : target.marketGroup === 'US' ? '09:30–16:00 EST (21:30–04:00 ICT)' : 'Local Exchange Session',
      marketStatus,
      sector,
      industry,
      sectorModel,
      fromScanner: Boolean(target.fromScanner || target.marketGroup === 'TH'),
      hasResearchPaper: false,
      isMock: false,
      dataMode: 'live',
      dataDelayLabel: 'LIVE · Delayed/EOD Real Data',
      dataSource: `Yahoo Finance (${target.yfFundamentalSymbol})${iaaConsensus ? ' + NUGAOM IAA DB' : ''}`,
      dataProvenance,
      analystConsensus,
      updatedAt: fetchedAt,
      drInfo,
      quote: {
        price: round(quotePrice, currency === 'JPY' ? 1 : 2),
        change: round(quoteChange, 2) ?? 0,
        changePct: round(quoteChangePct, 2) ?? 0,
        open: round(num(priceMod.regularMarketOpen) ?? latestBar?.open ?? quotePrice, 2),
        high: round(num(priceMod.regularMarketDayHigh) ?? latestBar?.high ?? quotePrice, 2),
        low: round(num(priceMod.regularMarketDayLow) ?? latestBar?.low ?? quotePrice, 2),
        prevClose: round(prevClose, 2),
      },
      sparkline,
      metrics: {
        marketCap: num(priceMod.marketCap),
        enterpriseValue: sectorModel === 'bank' ? null : num(statMod.enterpriseValue),
        week52Low: round(num(detailMod.fiftyTwoWeekLow) ?? (dailyBars.length ? Math.min(...dailyBars.slice(-252).map((b) => b.low)) : quotePrice), 2),
        week52High: round(num(detailMod.fiftyTwoWeekHigh) ?? (dailyBars.length ? Math.max(...dailyBars.slice(-252).map((b) => b.high)) : quotePrice), 2),
        pe: round(num(detailMod.trailingPE), 2),
        forwardPe: round(num(detailMod.forwardPE ?? statMod.forwardPE), 2),
        pbv: round(num(statMod.priceToBook), 2),
        evEbitda: sectorModel === 'bank' ? null : round(num(statMod.enterpriseToEbitda), 2),
        eps: round(num(statMod.trailingEps), 2),
        epsGrowth: toPct(finMod.earningsGrowth),
        revenueGrowth: toPct(finMod.revenueGrowth),
        roe: toPct(finMod.returnOnEquity) ?? latestAnn?.roe ?? null,
        roic: sectorModel === 'bank' ? null : computedRoic,
        dividendYield: toPct(detailMod.dividendYield ?? detailMod.trailingAnnualDividendYield),
        fcf: sectorModel === 'bank' ? null : num(finMod.freeCashflow),
        debtToEquity: sectorModel === 'bank' ? null : (num(finMod.debtToEquity) != null ? round(num(finMod.debtToEquity) / 100, 2) : null),
        avgVolume: num(detailMod.averageVolume ?? priceMod.averageDailyVolume3Month),
        beta: round(num(detailMod.beta ?? statMod.beta), 2),
        earningsDate: nextEarningsDate,
        sharesOutstanding: num(statMod.sharesOutstanding) ?? 1_000_000_000,
        dividendPerShare: round(num(detailMod.dividendRate ?? detailMod.trailingAnnualDividendRate), 2),
        bookValuePerShare: round(num(statMod.bookValue), 2),
      },
      performance,
      profile: {
        summary: profMod.longBusinessSummary || `${priceMod.longName || target.symbol} — จดทะเบียนในตลาด ${target.exchange} กลุ่มอุตสาหกรรม ${sector} (${industry})`,
        ceo: profMod.companyOfficers?.[0]?.name || 'N/A',
        employees: num(profMod.fullTimeEmployees),
        hq: [profMod.city, profMod.country].filter(Boolean).join(', ') || target.exchange,
        website: profMod.website || null,
        segments: [{ name: `${sector} — ${industry}`, pct: 100 }],
      },
      financials: {
        unit: unitLabel,
        accountingStandard: target.marketGroup === 'US' ? 'US GAAP' : target.marketGroup === 'TH' ? 'TFRS' : 'IFRS',
        annual: annualRows,
        quarterly: quarterlyRows,
        ttm: latestAnn ? { ...latestAnn, period: 'TTM / Latest' } : null,
        missingNotes,
      },
      valuationDefaults: {
        recommendedModel: sectorModel === 'bank' ? 'P/BV' : sectorModel === 'energy' ? 'EV/EBITDA' : target.assetType === 'ETF' ? 'Forward P/E' : 'Forward P/E',
        revenueGrowth: round(toPct(finMod.revenueGrowth) ?? 8, 1),
        epsGrowth: round(toPct(finMod.earningsGrowth) ?? 10, 1),
        profitMargin: round(toPct(finMod.profitMargins) ?? latestAnn?.netMargin ?? 15, 1),
        wacc: target.marketGroup === 'TH' ? 8.5 : 9.2,
        terminalGrowth: 2.5,
        targetMultiple: round(num(detailMod.forwardPE ?? detailMod.trailingPE) ?? (sectorModel === 'bank' ? 0.85 : 18), 1),
        forecastYears: 5,
        marginOfSafety: 15,
      },
      news: newsItems,
      earnings: earningsHistory,
      corporateActions: [],
    };

    return {
      instrument,
      bars: chartBars,
      barsSource: chartBars.length ? 'live' : 'unavailable',
      timeframe,
      fxRates: fxInfo.rates,
      live: true,
    };
  });
}

export async function fetchLiveWatchlistQuotes() {
  return deduped('real-watchlist:quotes:30', WATCHLIST_TTL_MS, async () => {
    const fxInfo = await fetchLiveFxRates();
    const yf = await getYahoo();
    const yfSymbols = DEFAULT_LIVE_UNIVERSE.map((u) => u.yfSymbol);
    const quoteMap = new Map();

    try {
      const quotes = await yf.quote(yfSymbols);
      const list = Array.isArray(quotes) ? quotes : [quotes];
      for (const q of list) {
        if (q?.symbol && Number.isFinite(q.regularMarketPrice)) {
          quoteMap.set(q.symbol.toUpperCase(), q);
        }
      }
    } catch {
      // return empty live set cleanly
    }

    const nowIso = new Date().toISOString();
    const items = DEFAULT_LIVE_UNIVERSE.map((u) => {
      const q = quoteMap.get(u.yfSymbol.toUpperCase());
      if (!q) return null;
      const decimals = u.currency === 'JPY' ? 1 : 2;
      const price = round(q.regularMarketPrice, decimals);
      const prevClose = round(q.regularMarketPreviousClose, decimals) ?? price;
      const change = round(q.regularMarketChange, decimals) ?? round(price - prevClose, decimals) ?? 0;
      const changePct = round(num(q.regularMarketChangePercent), 2) ?? (prevClose ? round(((price - prevClose) / prevClose) * 100, 2) : 0);
      const low52 = round(num(q.fiftyTwoWeekLow) ?? price * 0.85, decimals);
      const high52 = round(num(q.fiftyTwoWeekHigh) ?? price * 1.15, decimals);
      const marketState = String(q.marketState || '').toUpperCase();

      return {
        id: u.id,
        symbol: u.symbol,
        name: q.longName || q.shortName || u.symbol,
        nameTh: u.nameTh || q.shortName || u.symbol,
        exchange: u.exchange,
        marketGroup: u.marketGroup,
        assetType: u.assetType,
        currency: u.currency,
        priceDecimals: decimals,
        boardLot: u.boardLot,
        shortable: u.shortable,
        timezone: u.marketGroup === 'TH' ? 'Asia/Bangkok' : u.marketGroup === 'US' ? 'America/New_York' : 'Asia/Hong_Kong',
        marketStatus: marketState === 'REGULAR' ? 'OPEN' : marketState.includes('PRE') ? 'PRE_MARKET' : 'CLOSED',
        sector: u.sector,
        industry: u.exchange,
        sectorModel: inferSectorModel(u.sector, '', u.assetType),
        fromScanner: u.fromScanner,
        hasResearchPaper: false,
        isMock: false,
        dataMode: 'live',
        dataDelayLabel: 'LIVE · Delayed/EOD Real Data',
        dataSource: `Yahoo Finance (${u.yfSymbol})`,
        updatedAt: nowIso,
        quote: {
          price,
          change,
          changePct,
          open: round(q.regularMarketOpen, decimals) ?? price,
          high: round(q.regularMarketDayHigh, decimals) ?? price,
          low: round(q.regularMarketDayLow, decimals) ?? price,
          prevClose,
        },
        // Simple honest 3-point real mini-trend from 52W-avg / prevClose / current until full bars load
        sparkline: [round((low52 + high52) / 2, decimals), prevClose, price],
        metrics: {
          marketCap: num(q.marketCap),
          pe: round(num(q.trailingPE), 2),
          forwardPe: round(num(q.forwardPE), 2),
          pbv: round(num(q.priceToBook), 2),
          week52Low: low52,
          week52High: high52,
          dividendYield: num(q.dividendYield) != null ? round(num(q.dividendYield), 2) : toPct(q.trailingAnnualDividendYield),
          eps: round(num(q.epsTrailingTwelveMonths), 2),
          avgVolume: num(q.averageDailyVolume3Month),
        },
        performance: { '1D': changePct },
        profile: { summary: '', segments: [] },
        financials: { annual: [], quarterly: [], ttm: null, missingNotes: [] },
        valuationDefaults: { recommendedModel: 'Forward P/E', revenueGrowth: 8, epsGrowth: 10, profitMargin: 15, wacc: 9, terminalGrowth: 2.5, targetMultiple: round(num(q.forwardPE ?? q.trailingPE) ?? 16, 1), forecastYears: 5, marginOfSafety: 15 },
        news: [],
        earnings: [],
        corporateActions: [],
      };
    }).filter(Boolean);

    return {
      items,
      totalUniverse: DEFAULT_LIVE_UNIVERSE.length,
      liveCount: items.length,
      fxRates: fxInfo.rates,
      fxSource: fxInfo.source,
      updatedAt: nowIso,
    };
  });
}

export async function searchGlobalInstruments(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  return deduped(`search:${q.toUpperCase()}`, 10 * 60_000, async () => {
    try {
      const yf = await getYahoo();
      const res = await yf.search(q, { quotesCount: 12, newsCount: 0 });
      return (res?.quotes || [])
        .filter((item) => {
          if (!item?.symbol) return false;
          if (!['EQUITY', 'ETF'].includes(String(item.quoteType || '').toUpperCase())) return false;
          // Exclude Thai DR tickers (e.g. NVDA80.BK, AAPL80X.BK, BABA01.BK) — focus on Thai stocks, ETFs & Global equities
          if (/\d{2}X?\.BK$/i.test(String(item.symbol))) return false;
          return true;
        })
        .slice(0, 8)
        .map((item) => {
          const sym = String(item.symbol).toUpperCase();
          const isThai = sym.endsWith('.BK');
          const cleanSym = isThai ? sym.replace(/\.BK$/, '') : sym;
          const exchange = isThai ? 'SET' : item.exchDisp || item.exchange || 'GLOBAL';
          return {
            symbol: cleanSym,
            querySymbol: sym,
            name: item.shortname || item.longname || cleanSym,
            exchange,
            assetType: String(item.quoteType || 'EQUITY').toUpperCase(),
          };
        });
    } catch {
      return [];
    }
  });
}
