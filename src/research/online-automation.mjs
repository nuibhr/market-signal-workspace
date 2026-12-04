import { ALL_ASSETS } from '../markets/catalog.mjs';
import { publicNewsFeed } from '../market-data/rss-news.mjs';
import { DR_SPECS } from '../dr/strategy-feed.mjs';
import { normalizeRecommendation, normalizeSymbolAndMarket } from './consensus-store.mjs';

const CACHE_TTL_MS = 30 * 60_000;
const symbolCache = new Map();
const pendingSymbol = new Map();

export const AUTOMATED_RESEARCH_UNIVERSE = [
  // Top Thai SET blue-chips & high-interest leaders
  { symbol: 'PTT', market: 'thai' },
  { symbol: 'ADVANC', market: 'thai' },
  { symbol: 'KBANK', market: 'thai' },
  { symbol: 'SCB', market: 'thai' },
  { symbol: 'CPALL', market: 'thai' },
  { symbol: 'BDMS', market: 'thai' },
  { symbol: 'AOT', market: 'thai' },
  { symbol: 'DELTA', market: 'thai' },
  { symbol: 'GULF', market: 'thai' },
  { symbol: 'PTTEP', market: 'thai' },
  { symbol: 'BBL', market: 'thai' },
  { symbol: 'KTB', market: 'thai' },
  { symbol: 'TRUE', market: 'thai' },
  { symbol: 'MINT', market: 'thai' },
  { symbol: 'CPN', market: 'thai' },
  { symbol: 'CRC', market: 'thai' },
  // Top DR80 (pulls live Wall Street consensus from underlying!)
  { symbol: 'NVDA80', market: 'dr' },
  { symbol: 'AAPL80', market: 'dr' },
  { symbol: 'MSFT80', market: 'dr' },
  { symbol: 'TSLA80', market: 'dr' },
  { symbol: 'AMZN80', market: 'dr' },
  { symbol: 'GOOGL80', market: 'dr' },
  { symbol: 'META80', market: 'dr' },
  { symbol: 'TSM80', market: 'dr' },
  // Direct US leaders
  { symbol: 'NVDA', market: 'us' },
  { symbol: 'AAPL', market: 'us' },
  { symbol: 'MSFT', market: 'us' },
  { symbol: 'TSLA', market: 'us' },
  { symbol: 'AMZN', market: 'us' },
  { symbol: 'GOOGL', market: 'us' },
];

const ASSET_BY_SYMBOL = new Map(ALL_ASSETS.map((a) => [a.symbol.toUpperCase(), a]));
const DR_BY_SYMBOL = new Map(DR_SPECS.map((d) => [d.symbol.toUpperCase(), d]));

let yfSingleton = null;
async function getYahooClient() {
  if (!yfSingleton) {
    const { default: YahooFinance } = await import('yahoo-finance2');
    yfSingleton = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
  }
  return yfSingleton;
}

function roundNum(value, decimals = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function pctNum(value, decimals = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  // Yahoo returns ratios like 0.075 for 7.5% or occasionally already scaled > 1.5 for dividendYield
  const scaled = Math.abs(n) <= 1.5 ? n * 100 : n;
  return roundNum(scaled, decimals);
}

export function resolveOnlineQueryTarget(rawSymbol) {
  const symInfo = normalizeSymbolAndMarket(rawSymbol);
  if (!symInfo) return null;
  const asset = ASSET_BY_SYMBOL.get(symInfo.symbol);
  const drSpec = DR_BY_SYMBOL.get(symInfo.symbol);

  if (symInfo.market === 'dr' || drSpec) {
    const underlying = drSpec?.underlying || symInfo.symbol.replace(/(?:80|01|06|13|19|23)$/, '');
    return {
      symbol: symInfo.symbol,
      name: asset?.name || drSpec?.name || symInfo.symbol,
      market: 'dr',
      yfSymbol: underlying || `${symInfo.symbol}.BK`,
      drUnderlying: underlying || null,
      currency: drSpec?.currency || 'USD',
    };
  }

  if (symInfo.market === 'us') {
    return {
      symbol: symInfo.symbol,
      name: asset?.name || symInfo.symbol,
      market: 'us',
      yfSymbol: symInfo.symbol,
      drUnderlying: null,
      currency: 'USD',
    };
  }

  return {
    symbol: symInfo.symbol,
    name: asset?.name || symInfo.symbol,
    market: symInfo.market || 'thai',
    yfSymbol: `${symInfo.symbol}.BK`,
    drUnderlying: null,
    currency: 'THB',
  };
}

async function fetchSymbolNews(target, yf, newsFetcher) {
  const articles = [];
  const seen = new Set();

  const pushArticle = (item) => {
    if (!item?.title || !item?.url || seen.has(item.url)) return;
    seen.add(item.url);
    articles.push(item);
  };

  // 1. Yahoo Finance symbol-specific online news (great for US & DR underlyings)
  try {
    const queryTerm = target.drUnderlying || target.symbol;
    const searchRes = await Promise.race([
      yf.search(queryTerm, { newsCount: 6 }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 4500)),
    ]);
    for (const n of searchRes?.news || []) {
      const link = typeof n?.link === 'string' && n.link.startsWith('https://') ? n.link : null;
      const title = typeof n?.title === 'string' ? n.title.trim() : '';
      if (!link || !title) continue;
      const publishedAt = n.providerPublishTime
        ? new Date(n.providerPublishTime instanceof Date ? n.providerPublishTime.getTime() : Number(n.providerPublishTime) * 1000).toISOString()
        : null;
      pushArticle({
        title,
        url: link,
        source: n.publisher || 'Yahoo Finance',
        publishedAt,
        scope: 'symbol',
      });
    }
  } catch {
    // Non-blocking
  }

  // 2. Public RSS news (Kaohoon Thai RSS for Thai stocks, CNBC for US/DR)
  try {
    const feedFn = typeof newsFetcher === 'function' ? newsFetcher : publicNewsFeed;
    const rss = await Promise.race([
      feedFn(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 4500)),
    ]);
    const wantMarket = target.market === 'thai' ? 'thai' : 'us';
    const marketFeed = (rss?.markets || []).find((m) => m.id === wantMarket);
    const list = marketFeed?.articles || [];
    const symNeedle = (target.drUnderlying || target.symbol).toUpperCase();
    const matched = list.filter((a) => String(a.title || '').toUpperCase().includes(symNeedle));
    for (const a of matched.slice(0, 4)) {
      pushArticle({
        title: a.title,
        url: a.url,
        source: a.source || 'ข่าวออนไลน์',
        publishedAt: a.publishedAt || null,
        scope: 'symbol',
      });
    }
    if (articles.length < 3) {
      for (const a of list.slice(0, 4)) {
        pushArticle({
          title: a.title,
          url: a.url,
          source: a.source || 'ข่าวตลาดล่าสุด',
          publishedAt: a.publishedAt || null,
          scope: 'market',
        });
      }
    }
  } catch {
    // Non-blocking
  }

  return articles.slice(0, 6);
}

export async function fetchOnlineStockResearch(
  rawSymbol,
  { force = false, includeNews = true, now = Date.now(), yfClient = null, newsFetcher = null } = {}
) {
  const target = resolveOnlineQueryTarget(rawSymbol);
  if (!target) return null;

  const cacheKey = `${target.symbol}:${includeNews ? 'full' : 'lite'}`;
  const cached = symbolCache.get(cacheKey);
  if (!force && cached && cached.expiresAt > now) {
    return cached.data;
  }
  if (!force && pendingSymbol.has(cacheKey)) {
    return pendingSymbol.get(cacheKey);
  }

  const job = (async () => {
    try {
      const yf = yfClient || (await getYahooClient());
      const modules = includeNews
        ? ['price', 'financialData', 'recommendationTrend', 'summaryDetail', 'defaultKeyStatistics', 'upgradeDowngradeHistory']
        : ['price', 'financialData', 'recommendationTrend', 'summaryDetail'];

      const q = await Promise.race([
        yf.quoteSummary(target.yfSymbol, { modules }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('YAHOO_TIMEOUT')), 7000)),
      ]);

      const priceObj = q?.price || {};
      const fd = q?.financialData || {};
      const sd = q?.summaryDetail || {};
      const ks = q?.defaultKeyStatistics || {};
      const trend = q?.recommendationTrend?.trend?.[0] || {};

      const currentPrice = roundNum(priceObj.regularMarketPrice ?? fd.currentPrice, 2);
      const changePercent = pctNum(priceObj.regularMarketChangePercent, 2);
      const targetMean = roundNum(fd.targetMeanPrice, 2);
      const targetHigh = roundNum(fd.targetHighPrice, 2);
      const targetLow = roundNum(fd.targetLowPrice, 2);
      const upsidePct =
        targetMean && currentPrice && currentPrice > 0
          ? roundNum(((targetMean - currentPrice) / currentPrice) * 100, 1)
          : null;

      const buyCount = Number(trend.strongBuy || 0) + Number(trend.buy || 0);
      const holdCount = Number(trend.hold || 0);
      const sellCount = Number(trend.sell || 0) + Number(trend.strongSell || 0);
      const analystCount = Number(fd.numberOfAnalystOpinions) || buyCount + holdCount + sellCount || 0;
      const rec = normalizeRecommendation(fd.recommendationKey);

      const recentActions = (q?.upgradeDowngradeHistory?.history || [])
        .slice(0, 5)
        .map((item) => ({
          firm: item.firm || 'Analyst',
          toGrade: item.toGrade || '',
          fromGrade: item.fromGrade || '',
          action: item.action || '',
          date: item.epochGradeDate
            ? new Date(item.epochGradeDate instanceof Date ? item.epochGradeDate.getTime() : Number(item.epochGradeDate) * 1000)
                .toISOString()
                .slice(0, 10)
            : null,
        }))
        .filter((item) => item.firm && item.toGrade);

      const news = includeNews ? await fetchSymbolNews(target, yf, newsFetcher) : [];

      const fetchedAt = new Date(now).toISOString();
      const data = {
        status: 'available',
        automated: true,
        symbol: target.symbol,
        name: target.name || priceObj.shortName || target.symbol,
        market: target.market,
        yfSymbol: target.yfSymbol,
        drUnderlying: target.drUnderlying,
        currency: priceObj.currency || target.currency,
        currentPrice,
        changePercent,
        targetMean,
        targetHigh,
        targetLow,
        upsidePct,
        analystCount,
        recommendationRaw: rec.raw || fd.recommendationKey || null,
        recommendationNorm: rec.norm,
        counts: { buy: buyCount, hold: holdCount, sell: sellCount },
        fundamentals: {
          trailingPE: roundNum(sd.trailingPE, 2),
          forwardPE: roundNum(sd.forwardPE ?? ks.forwardPE, 2),
          priceToBook: roundNum(ks.priceToBook, 2),
          dividendYieldPct: pctNum(sd.dividendYield ?? sd.trailingAnnualDividendYield, 2),
          roePct: pctNum(fd.returnOnEquity, 1),
          revenueGrowthPct: pctNum(fd.revenueGrowth, 1),
          profitMarginPct: pctNum(fd.profitMargins, 1),
          fiftyTwoWeekLow: roundNum(sd.fiftyTwoWeekLow, 2),
          fiftyTwoWeekHigh: roundNum(sd.fiftyTwoWeekHigh, 2),
          marketCap: Number.isFinite(Number(priceObj.marketCap)) ? Number(priceObj.marketCap) : null,
        },
        recentActions,
        news,
        sourceLabel: target.drUnderlying
          ? `Yahoo Finance Online (อ้างอิงหุ้นแม่ ${target.drUnderlying})`
          : 'Yahoo Finance & RSS ออนไลน์อัตโนมัติ',
        fetchedAt,
      };

      symbolCache.set(cacheKey, { data, expiresAt: now + CACHE_TTL_MS });
      return data;
    } catch (err) {
      return {
        status: 'unavailable',
        automated: true,
        symbol: target.symbol,
        name: target.name,
        market: target.market,
        error: err?.message || 'ONLINE_FETCH_FAILED',
      };
    }
  })().finally(() => {
    pendingSymbol.delete(cacheKey);
  });

  pendingSymbol.set(cacheKey, job);
  return job;
}

export async function listAutomatedOnlineResearch({
  market = 'all',
  q = '',
  force = false,
  limit = 24,
  yfClient = null,
} = {}) {
  const mFilter = String(market || 'all').toLowerCase();
  const query = String(q || '').trim().toUpperCase();

  let candidates = AUTOMATED_RESEARCH_UNIVERSE.filter((entry) => {
    if (mFilter !== 'all' && entry.market !== mFilter) return false;
    if (!query) return true;
    const asset = ASSET_BY_SYMBOL.get(entry.symbol);
    const name = String(asset?.name || '').toUpperCase();
    return entry.symbol.includes(query) || name.includes(query);
  });

  // If user searched a specific symbol not in the default curated universe, query it on-demand too!
  if (query && candidates.length === 0 && /^[A-Z0-9._-]{1,14}$/.test(query)) {
    const resolved = resolveOnlineQueryTarget(query);
    if (resolved) candidates = [{ symbol: resolved.symbol, market: resolved.market }];
  }

  candidates = candidates.slice(0, Math.max(1, Math.min(30, limit)));

  const results = [];
  const concurrency = 6;
  for (let i = 0; i < candidates.length; i += concurrency) {
    const chunk = candidates.slice(i, i + concurrency);
    const settled = await Promise.all(
      chunk.map((item) =>
        fetchOnlineStockResearch(item.symbol, {
          force,
          includeNews: false,
          yfClient,
        })
      )
    );
    for (const r of settled) {
      if (r && r.status === 'available' && (r.currentPrice != null || r.targetMean != null)) {
        results.push({
          symbol: r.symbol,
          name: r.name,
          market: r.market,
          drUnderlying: r.drUnderlying,
          currentPrice: r.currentPrice,
          changePercent: r.changePercent,
          targetMean: r.targetMean,
          targetLow: r.targetLow,
          targetHigh: r.targetHigh,
          currency: r.currency,
          upsidePct: r.upsidePct,
          analystCount: r.analystCount,
          counts: r.counts,
          recommendationNorm: r.recommendationNorm,
          trailingPE: r.fundamentals?.trailingPE ?? null,
          dividendYieldPct: r.fundamentals?.dividendYieldPct ?? null,
          roePct: r.fundamentals?.roePct ?? null,
          sourceProvider: 'online_auto',
          latestAsOf: r.fetchedAt.slice(0, 10),
          freshness: { status: 'recent', ageDays: 0, isStale: false, label: 'ดึงออนไลน์อัตโนมัติ' },
          reportCount: 0,
          automated: true,
        });
      }
    }
  }

  results.sort(
    (a, b) =>
      (b.upsidePct ?? -9999) - (a.upsidePct ?? -9999) ||
      (b.analystCount - a.analystCount) ||
      a.symbol.localeCompare(b.symbol)
  );

  return {
    items: results,
    total: results.length,
    automated: true,
    updatedAt: new Date().toISOString(),
  };
}

export function buildOnlineConsensusPeriod(online) {
  if (!online || online.status !== 'available') return null;
  if (online.targetMean == null && !online.analystCount) return null;
  return {
    fiscalPeriod: '12M_ONLINE',
    currency: online.currency || 'THB',
    sourceProvider: online.sourceLabel || 'Yahoo Finance Online',
    rightsStatus: 'ONLINE_AUTO',
    analystCount: online.analystCount || 0,
    recordCount: 1,
    targetMean: online.targetMean,
    targetMedian: online.targetMean,
    targetHigh: online.targetHigh,
    targetLow: online.targetLow,
    counts: online.counts || { buy: 0, hold: 0, sell: 0 },
    latestAsOf: online.fetchedAt?.slice(0, 10) || null,
    freshness: { status: 'recent', ageDays: 0, isStale: false, label: 'อัปเดตออนไลน์อัตโนมัติ' },
    hasUnknownDates: false,
    hasStaleRecords: false,
    brokers: [],
  };
}

export function formatOnlineResearchForAi(online) {
  if (!online || online.status !== 'available') return '';
  const parts = [];
  if (online.targetMean != null) {
    parts.push(
      `เป้าวิเคราะห์ออนไลน์ (${online.analystCount} ราย): เฉลี่ย ${online.targetMean} ${online.currency} (กรอบ ${online.targetLow ?? '—'}–${online.targetHigh ?? '—'}, Upside ${online.upsidePct ?? '—'}%, Buy ${online.counts?.buy ?? 0}/Hold ${online.counts?.hold ?? 0}/Sell ${online.counts?.sell ?? 0})`
    );
  }
  const f = online.fundamentals || {};
  const fundBits = [];
  if (f.trailingPE != null) fundBits.push(`P/E ${f.trailingPE}x`);
  if (f.dividendYieldPct != null) fundBits.push(`ปันผล ${f.dividendYieldPct}%`);
  if (f.roePct != null) fundBits.push(`ROE ${f.roePct}%`);
  if (f.revenueGrowthPct != null) fundBits.push(`รายได้โต ${f.revenueGrowthPct}%`);
  if (fundBits.length) parts.push(`งบสำคัญ: ${fundBits.join(' · ')}`);
  if (online.recentActions?.length) {
    const acts = online.recentActions.slice(0, 3).map((a) => `${a.firm} (${a.toGrade}, ${a.date || '-'})`);
    parts.push(`ความเคลื่อนไหวนักวิเคราะห์ล่าสุด: ${acts.join(', ')}`);
  }
  return parts.join('\n');
}
