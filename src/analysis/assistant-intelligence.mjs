import { fetchOnlineStockResearch } from '../research/online-automation.mjs';
import { publicNewsFeed } from '../market-data/rss-news.mjs';

const MACRO_TTL_MS = 15 * 60_000;
const SENTIMENT_TTL_MS = 60 * 60_000;
const HEADLINES_TTL_MS = 10 * 60_000;

let macroCache = { data: null, expiresAt: 0 };
let sentimentCache = { data: null, expiresAt: 0 };
let headlinesCache = { data: null, expiresAt: 0 };

let yfSingleton = null;
async function getYahooClient() {
  if (!yfSingleton) {
    const { default: YahooFinance } = await import('yahoo-finance2');
    yfSingleton = new YahooFinance({
      suppressNotices: ['yahooSurvey'],
      versionCheck: false,
      fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(5500) }),
    });
  }
  return yfSingleton;
}

// 0-token Thai natural language -> ticker alias dictionary
const THAI_ALIAS_RULES = [
  // Thai SET100 blue-chips (longer phrases first to avoid partial collisions)
  { re: /ปตท\.?\s*สผ|สผ\.?(?=\s|$)/i, symbol: 'PTTEP' },
  { re: /ปตท(?!\.?\s*สผ)/i, symbol: 'PTT' },
  { re: /แอดวานซ์|เอไอเอส/i, symbol: 'ADVANC' },
  { re: /กสิกร|เคแบงก์|เคแบงค์/i, symbol: 'KBANK' },
  { re: /ไทยพาณิชย์|เอสซีบี/i, symbol: 'SCB' },
  { re: /แบงก์กรุงเทพ|ธนาคารกรุงเทพ/i, symbol: 'BBL' },
  { re: /กรุงไทย/i, symbol: 'KTB' },
  { re: /ซีพีออลล์|เซเว่น/i, symbol: 'CPALL' },
  { re: /เดลต้า/i, symbol: 'DELTA' },
  { re: /กัลฟ์/i, symbol: 'GULF' },
  { re: /ท่าอากาศยาน|เอโอที/i, symbol: 'AOT' },
  { re: /กรุงเทพดุสิต|บีดีเอ็มเอส/i, symbol: 'BDMS' },
  { re: /กลุ่มทรู|หุ้นทรู|ทรูคอร์ป/i, symbol: 'TRUE' },
  { re: /ไมเนอร์|หุ้นมินท์/i, symbol: 'MINT' },
  { re: /เซ็นทรัลพัฒนา|ซีพีเอ็น/i, symbol: 'CPN' },
  { re: /ไทยออยล์/i, symbol: 'TOP' },
  { re: /บ้านปู/i, symbol: 'BANPU' },
  { re: /ปูนซิเมนต์|ปูนใหญ่|เอสซีจี/i, symbol: 'SCC' },
  { re: /ทิสโก้/i, symbol: 'TISCO' },
  { re: /แลนด์แอนด์เฮ้าส์/i, symbol: 'LH' },
  { re: /โอสถสภา/i, symbol: 'OSP' },
  { re: /คาราบาว/i, symbol: 'CBG' },
  // Global US & DR giants (auto-switches to DR80 if user mentions DR / ดีอาร์)
  { re: /เอ็นวิเดีย|เอ็นวีเดีย|อินวิเดีย/i, symbol: 'NVDA', drSymbol: 'NVDA80' },
  { re: /แอปเปิล|แอปเปิ้ล/i, symbol: 'AAPL', drSymbol: 'AAPL80' },
  { re: /เทสลา|เทสล่า/i, symbol: 'TSLA', drSymbol: 'TSLA80' },
  { re: /ไมโครซอฟท์|ไมโครซอฟต์/i, symbol: 'MSFT', drSymbol: 'MSFT80' },
  { re: /กูเกิล|กูเกิ้ล|อัลฟาเบต/i, symbol: 'GOOGL', drSymbol: 'GOOG80' },
  { re: /อเมซอน|แอมะซอน/i, symbol: 'AMZN', drSymbol: 'AMZN80' },
  { re: /เมต้า|เฟซบุ๊ก|เฟสบุ๊ค/i, symbol: 'META', drSymbol: 'META80' },
  { re: /เน็ตฟลิกซ์|เนตฟลิกซ์/i, symbol: 'NFLX', drSymbol: 'NFLX80' },
  { re: /อาลีบาบา/i, symbol: 'BABA80', drSymbol: 'BABA80' },
  { re: /เทนเซ็นต์|เทนเซนต์/i, symbol: 'TENCENT80', drSymbol: 'TENCENT80' },
  { re: /เสียวหมี่|เซียวหมี่/i, symbol: 'XIAOMI80', drSymbol: 'XIAOMI80' },
  { re: /บีวายดี/i, symbol: 'BYDCOM80', drSymbol: 'BYDCOM80' },
  { re: /โซนี่/i, symbol: 'SONY80', drSymbol: 'SONY80' },
  { re: /โตโยต้า/i, symbol: 'TOYOTA80', drSymbol: 'TOYOTA80' },
];

const DR_MENTION_RE = /\bDR\b|ดีอาร์|กระดานไทย|หุ้นแม่/i;

export function detectThaiStockAliases(question) {
  const text = String(question || '');
  if (!text.trim()) return [];
  const wantsDr = DR_MENTION_RE.test(text);
  const found = [];
  const seen = new Set();
  for (const rule of THAI_ALIAS_RULES) {
    if (rule.re.test(text)) {
      const sym = wantsDr && rule.drSymbol ? rule.drSymbol : rule.symbol;
      if (!seen.has(sym)) {
        seen.add(sym);
        found.push(sym);
      }
    }
  }
  return found.slice(0, 3);
}

const MACRO_KEYWORDS_RE =
  /ตลาดโลก|ตลาดหุ้น|ภาพรวมตลาด|ภาวะตลาด|ตลาดวันนี้|วันนี้ตลาด|ดัชนี|เซ็ต|SET\s*Index|S&P|Nasdaq|ดาวโจนส์|ทองคำ|ราคาทอง|น้ำมัน|WTI|ค่าเงิน|เงินบาท|ดอลลาร์|USDTHB|บอนด์ยีลด์|ดอกเบี้ย|เฟด|Fed|เงินเฟ้อ|CPI|เศรษฐกิจ|บิตคอยน์|บิทคอยน์|Bitcoin|BTC|กลัวหรือโลภ|อารมณ์ตลาด|Fear\s*&?\s*Greed|ข่าววันนี้|ข่าวตลาด|ข่าวด่วน/i;

const NEWS_KEYWORDS_RE = /ข่าว|ประเด็น|ทำไมลง|ทำไมขึ้น|เกิดอะไรขึ้น|ประกาศงบ|งบออก|catalyst/i;

const ON_SCREEN_REF_RE = /ตัวนี้|หุ้นนี้|กราฟนี้|แนวรับ|แนวต้าน|จุดเข้า|จุดคัท|คัทลอส|stop\s*loss|เป้า|แพงไป|ถูกไป|น่าซื้อ|ควรซื้อ|fair\s*value|หุ้นแม่/i;

/**
 * 0-token Smart Intent Router: decides which free external feeds to pull so
 * general investing questions spend 0 API calls and minimal prompt tokens.
 */
export function classifyAssistantIntent(question, detected = { symbols: [], explicitMatched: false }) {
  const text = String(question || '').trim();
  const hasExplicitStock = Boolean(detected?.explicitMatched && detected?.symbols?.length > 0);
  const hasMacroSignal = MACRO_KEYWORDS_RE.test(text);
  const hasNewsSignal = NEWS_KEYWORDS_RE.test(text);
  const referencesOnScreen = !hasExplicitStock && Boolean(detected?.symbols?.length > 0) && ON_SCREEN_REF_RE.test(text);

  if (hasExplicitStock) {
    return {
      intent: 'stock',
      needsStock: true,
      needsOnlineResearch: true,
      needsMacro: hasMacroSignal,
      needsSentiment: /กลัวหรือโลภ|อารมณ์ตลาด|Fear\s*&?\s*Greed/i.test(text),
      needsMarketNews: false,
      referencesOnScreen: false,
    };
  }

  if (hasMacroSignal) {
    return {
      intent: 'macro',
      needsStock: false,
      needsOnlineResearch: false,
      needsMacro: true,
      needsSentiment: true,
      needsMarketNews: true,
      referencesOnScreen: false,
    };
  }

  if (referencesOnScreen) {
    return {
      intent: 'stock',
      needsStock: true,
      needsOnlineResearch: true,
      needsMacro: false,
      needsSentiment: false,
      needsMarketNews: false,
      referencesOnScreen: true,
    };
  }

  return {
    intent: 'general',
    needsStock: false,
    needsOnlineResearch: false,
    needsMacro: false,
    needsSentiment: false,
    needsMarketNews: hasNewsSignal,
    referencesOnScreen: false,
  };
}

function roundNum(val, digits = 2) {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function fmtSignedPct(val) {
  const n = roundNum(val, 2);
  if (n === null) return '';
  return ` (${n >= 0 ? '+' : ''}${n}%)`;
}

const MACRO_TICKERS = [
  { ticker: '^SET.BK', label: 'SET', digits: 1 },
  { ticker: '^GSPC', label: 'S&P500', digits: 0 },
  { ticker: '^IXIC', label: 'Nasdaq', digits: 0 },
  { ticker: 'GC=F', label: 'ทองคำ', digits: 1, prefix: '$' },
  { ticker: 'CL=F', label: 'น้ำมันWTI', digits: 2, prefix: '$' },
  { ticker: '^TNX', label: 'US10Y', digits: 2, suffix: '%' },
  { ticker: 'USDTHB=X', label: 'USD/THB', digits: 2 },
  { ticker: 'BTC-USD', label: 'BTC', digits: 0, prefix: '$' },
];

export async function fetchGlobalMacroPulse({ now = Date.now(), yfClient = null, force = false } = {}) {
  if (!force && macroCache.data && macroCache.expiresAt > now) {
    return macroCache.data;
  }
  try {
    const yf = yfClient || (await getYahooClient());
    const quotes = await yf.quote(MACRO_TICKERS.map((m) => m.ticker));
    const arr = Array.isArray(quotes) ? quotes : quotes ? [quotes] : [];
    const bySym = new Map(arr.filter(Boolean).map((q) => [String(q.symbol || '').toUpperCase(), q]));
    const items = [];
    for (const def of MACRO_TICKERS) {
      const q = bySym.get(def.ticker.toUpperCase());
      const px = roundNum(q?.regularMarketPrice, def.digits);
      if (px === null) continue;
      const chg = roundNum(q?.regularMarketChangePercent, 2);
      const valStr = `${def.prefix || ''}${px.toLocaleString('en-US', { maximumFractionDigits: def.digits })}${def.suffix || ''}`;
      items.push(`${def.label} ${valStr}${fmtSignedPct(chg)}`);
    }
    if (!items.length) return null;
    const summary = `• ภาพรวมตลาดโลกสด (Yahoo Macro): ${items.join(' | ')}`;
    macroCache = { data: { summary, count: items.length, fetchedAt: new Date(now).toISOString() }, expiresAt: now + MACRO_TTL_MS };
    return macroCache.data;
  } catch {
    return macroCache.data || null;
  }
}

function thaiRating(rating) {
  const r = String(rating || '').toLowerCase();
  if (r.includes('extreme fear')) return 'กลัวสุดขีด (Extreme Fear)';
  if (r.includes('fear')) return 'กลัว (Fear)';
  if (r.includes('extreme greed')) return 'โลภสุดขีด (Extreme Greed)';
  if (r.includes('greed')) return 'โลภ (Greed)';
  if (r.includes('neutral')) return 'เป็นกลาง (Neutral)';
  return rating || '—';
}

export async function fetchMarketSentiment({ now = Date.now(), fetcher = fetch, force = false } = {}) {
  if (!force && sentimentCache.data && sentimentCache.expiresAt > now) {
    return sentimentCache.data;
  }
  const bits = [];
  const [cnnRes, cryptoRes] = await Promise.allSettled([
    fetcher('https://production.dataviz.cnn.io/index/fearandgreed/graphdata', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NugaomBot/1.0)' },
      signal: AbortSignal.timeout(4000),
    }).then((r) => (r.ok ? r.json() : null)),
    fetcher('https://api.alternative.me/fng/?limit=1', {
      signal: AbortSignal.timeout(4000),
    }).then((r) => (r.ok ? r.json() : null)),
  ]);

  const cnnScore = Number(cnnRes.status === 'fulfilled' ? cnnRes.value?.fear_and_greed?.score : NaN);
  const cnnRating = cnnRes.status === 'fulfilled' ? cnnRes.value?.fear_and_greed?.rating : null;
  if (Number.isFinite(cnnScore)) {
    bits.push(`ตลาดหุ้นสหรัฐฯ (CNN Fear & Greed): ${Math.round(cnnScore)}/100 [${thaiRating(cnnRating)}]`);
  }

  const cryptoEntry = cryptoRes.status === 'fulfilled' ? cryptoRes.value?.data?.[0] : null;
  const cryptoScore = Number(cryptoEntry?.value);
  if (Number.isFinite(cryptoScore)) {
    bits.push(`คริปโต (Crypto F&G): ${Math.round(cryptoScore)}/100 [${thaiRating(cryptoEntry?.value_classification)}]`);
  }

  if (!bits.length) return sentimentCache.data || null;
  const summary = `• ดัชนีอารมณ์ตลาดโลก: ${bits.join(' | ')}`;
  sentimentCache = { data: { summary, fetchedAt: new Date(now).toISOString() }, expiresAt: now + SENTIMENT_TTL_MS };
  return sentimentCache.data;
}

export async function fetchCompactMarketHeadlines({ now = Date.now(), newsFetcher = publicNewsFeed, force = false } = {}) {
  if (!force && headlinesCache.data && headlinesCache.expiresAt > now) {
    return headlinesCache.data;
  }
  try {
    const feed = await Promise.race([
      newsFetcher(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 4500)),
    ]);
    const markets = feed?.markets || [];
    const thai = (markets.find((m) => m.id === 'thai')?.articles || []).slice(0, 3);
    const us = (markets.find((m) => m.id === 'us')?.articles || []).slice(0, 2);
    const picked = [...thai, ...us]
      .map((a) => String(a?.title || '').replace(/\s+/g, ' ').trim().slice(0, 88))
      .filter(Boolean);
    if (!picked.length) return null;
    const summary = `• พาดหัวข่าวตลาดล่าสุด: ${picked.map((t, i) => `${i + 1}) ${t}`).join(' ; ')}`;
    headlinesCache = { data: { summary, count: picked.length, fetchedAt: new Date(now).toISOString() }, expiresAt: now + HEADLINES_TTL_MS };
    return headlinesCache.data;
  } catch {
    return headlinesCache.data || null;
  }
}

export function formatCompactOnlineResearchLines(online) {
  if (!online || online.status !== 'available') return [];
  const lines = [];
  const bits = [];

  if (online.targetMean != null) {
    bits.push(
      `เป้าวิเคราะห์เฉลี่ย ${online.targetMean} ${online.currency || ''}` +
        `${online.upsidePct != null ? ` (${online.upsidePct >= 0 ? '+' : ''}${online.upsidePct}%)` : ''}` +
        `${online.analystCount ? ` จาก ${online.analystCount} ราย [Buy ${online.counts?.buy ?? 0}/Hold ${online.counts?.hold ?? 0}/Sell ${online.counts?.sell ?? 0}]` : ''}`
    );
  }
  const f = online.fundamentals || {};
  const fund = [];
  if (f.trailingPE != null) fund.push(`P/E ${f.trailingPE}x`);
  if (f.forwardPE != null) fund.push(`Fwd P/E ${f.forwardPE}x`);
  if (f.roePct != null) fund.push(`ROE ${f.roePct}%`);
  if (f.revenueGrowthPct != null) fund.push(`รายได้โต ${f.revenueGrowthPct}%`);
  if (f.profitMarginPct != null) fund.push(`อัตรากำไร ${f.profitMarginPct}%`);
  if (f.dividendYieldPct != null) fund.push(`ปันผล ${f.dividendYieldPct}%`);
  if (f.fiftyTwoWeekLow != null && f.fiftyTwoWeekHigh != null) {
    fund.push(`52W [${f.fiftyTwoWeekLow}–${f.fiftyTwoWeekHigh}]`);
  }
  if (fund.length) bits.push(fund.join(', '));

  if (bits.length) {
    lines.push(`• ข้อมูลบทวิเคราะห์ & งบออนไลน์ ${online.symbol} (${online.sourceLabel || 'Yahoo Online'}): ${bits.join(' | ')}`);
  }

  const symbolNews = (online.news || [])
    .filter((n) => n?.title)
    .slice(0, 3)
    .map((n) => String(n.title).replace(/\s+/g, ' ').trim().slice(0, 85));
  if (symbolNews.length) {
    lines.push(`• ข่าวล่าสุด ${online.symbol}: ${symbolNews.map((t, i) => `${i + 1}) ${t}`).join(' ; ')}`);
  }
  return lines;
}

export async function fetchCompactOnlineResearchForChat(
  symbol,
  { now = Date.now(), includeNews = true, onlineFetcher = fetchOnlineStockResearch, timeoutMs = 4500 } = {}
) {
  try {
    const data = await Promise.race([
      onlineFetcher(symbol, { includeNews, now }),
      new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    return formatCompactOnlineResearchLines(data);
  } catch {
    return [];
  }
}

export function resetAssistantIntelligenceCaches() {
  macroCache = { data: null, expiresAt: 0 };
  sentimentCache = { data: null, expiresAt: 0 };
  headlinesCache = { data: null, expiresAt: 0 };
}
