import { ALL_ASSETS } from '../markets/catalog.mjs';
import { speakableSymbol } from '../auto-pick/announcements.mjs';
import { hasDrNightSession } from '../markets/dr-sessions.mjs';
import { delayedChartSnapshot } from '../market-data/delayed-candles.mjs';
import { analyzeCandles } from '../analysis/technical.mjs';
import { fetchUsLiveQuotes } from '../market-data/us-live-quotes.mjs';
import { activeReferenceSignals } from '../signals/store.mjs';
import { memberFavorites } from '../membership/favorites.mjs';

const CACHE_TTL_MS = 60_000;
const TRIGGER_CACHE = new Map();
const scanCache = new Map();
const scanInflight = new Map();

const CORE_INTRADAY_WATCH = [
  // Top liquid SET100 leaders
  { market: 'thai', symbol: 'PTT' },
  { market: 'thai', symbol: 'ADVANC' },
  { market: 'thai', symbol: 'CPALL' },
  { market: 'thai', symbol: 'BDMS' },
  { market: 'thai', symbol: 'KBANK' },
  { market: 'thai', symbol: 'SCB' },
  { market: 'thai', symbol: 'DELTA' },
  { market: 'thai', symbol: 'GULF' },
  { market: 'thai', symbol: 'AOT' },
  { market: 'thai', symbol: 'PTTEP' },
  { market: 'thai', symbol: 'BBL' },
  { market: 'thai', symbol: 'KTB' },
  // Top liquid DR80
  { market: 'dr', symbol: 'NVDA80' },
  { market: 'dr', symbol: 'AAPL80' },
  { market: 'dr', symbol: 'TSLA80' },
  { market: 'dr', symbol: 'MSFT80' },
  { market: 'dr', symbol: 'BABA80' },
  { market: 'dr', symbol: 'TENCENT80' },
  // Top liquid US leaders (Webull Production)
  { market: 'us', symbol: 'NVDA' },
  { market: 'us', symbol: 'AAPL' },
  { market: 'us', symbol: 'MSFT' },
  { market: 'us', symbol: 'PLTR' },
  { market: 'us', symbol: 'TSLA' },
  { market: 'us', symbol: 'AMD' },
  { market: 'us', symbol: 'META' },
  { market: 'us', symbol: 'AMZN' },
];

const ASSET_MAP = new Map(ALL_ASSETS.map((a) => [`${a.id}:${a.symbol}`, a]));

let yfClientSingleton = null;
async function getYahooClient() {
  if (!yfClientSingleton) {
    const { default: YahooFinance } = await import('yahoo-finance2');
    yfClientSingleton = new YahooFinance({
      suppressNotices: ['yahooSurvey'],
      versionCheck: false,
      fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(7000) }),
    });
  }
  return yfClientSingleton;
}

export function bangkokClock(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Bangkok',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(now));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const minutes = hour * 60 + minute;
  const day = `${map.year}-${map.month}-${map.day}`;
  const weekday = map.weekday;
  const isWeekday = !['Sat', 'Sun'].includes(weekday);
  const thaiOpen =
    isWeekday &&
    ((minutes >= 9 * 60 + 55 && minutes <= 12 * 60 + 35) ||
      (minutes >= 14 * 60 + 25 && minutes <= 16 * 60 + 35));
  const drDayOpen = isWeekday && minutes >= 8 * 60 && minutes <= 16 * 60 + 35;
  const drNightOpen =
    (isWeekday && minutes >= 19 * 60) ||
    (!['Sun', 'Mon'].includes(weekday) && minutes <= 2 * 60 + 45);
  const usPreOpen = isWeekday && minutes >= 15 * 60 && minutes < 20 * 60 + 30;
  const usOpen =
    (isWeekday && minutes >= 20 * 60 + 30) ||
    (!['Sun', 'Mon'].includes(weekday) && minutes < 3 * 60);
  const usPostOpen = !['Sun', 'Mon'].includes(weekday) && minutes >= 3 * 60 && minutes < 7 * 60;

  return { day, weekday, hour, minute, minutes, thaiOpen, drDayOpen, drNightOpen, usPreOpen, usOpen, usPostOpen };
}

function round2(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function formatPrice(n, market = 'thai') {
  if (!Number.isFinite(n)) return '';
  if (market === 'us') {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return n.toLocaleString('th-TH', { minimumFractionDigits: n < 10 ? 2 : 0, maximumFractionDigits: 2 });
}

export function evaluateIntradayPlanTrigger({
  market,
  symbol,
  livePrice,
  changePct = null,
  bars = [],
  analysis = null,
  customPlan = null,
  isWatched = false,
  sourceName = null,
  day,
  now = Date.now(),
}) {
  if (!Number.isFinite(livePrice) || livePrice <= 0 || !Array.isArray(bars) || bars.length < 25) {
    return null;
  }

  const recent20 = bars.slice(-20);
  const high20 = Math.max(...recent20.map((b) => b.high));
  const low20 = Math.min(...recent20.map((b) => b.low));
  const lastClose = bars.at(-1)?.close ?? livePrice;

  const ema20 = analysis?.ema20 ?? null;
  const ema50 = analysis?.ema50 ?? null;
  const support = Number.isFinite(analysis?.support) ? analysis.support : low20;
  const resistance = Number.isFinite(analysis?.resistance) ? analysis.resistance : high20;

  const entryRef = Number.isFinite(customPlan?.entry) && customPlan.entry > 0
    ? round2(customPlan.entry)
    : round2(Math.max(support, Number.isFinite(ema20) ? Math.min(ema20, lastClose) : support));
  const stopRef = Number.isFinite(customPlan?.stopLoss) && customPlan.stopLoss > 0
    ? round2(customPlan.stopLoss)
    : round2(Math.max(low20 * 0.992, entryRef * 0.955));
  const risk = Math.max(0.05, entryRef - stopRef);
  const tp1Ref = Number.isFinite(customPlan?.tp1) && customPlan.tp1 > 0
    ? round2(customPlan.tp1)
    : round2(entryRef + risk * 2);
  const tp2Ref = Number.isFinite(customPlan?.tp2) && customPlan.tp2 > 0
    ? round2(customPlan.tp2)
    : round2(entryRef + risk * 3);

  const spokenName = speakableSymbol(symbol);
  const unit = market === 'us' ? 'ดอลลาร์' : 'บาท';
  const bullishContext =
    Boolean(customPlan) ||
    analysis?.trend === 'up' ||
    (Number.isFinite(ema20) && Number.isFinite(ema50) && ema20 >= ema50);

  let trigger = null;
  let triggerLabel = '';
  let speechText = '';
  const side = 'LONG';
  let eventType = 'INTRADAY_PLAN';

  // 1. Reached TP2 or TP1 Target
  if (Number.isFinite(tp2Ref) && livePrice >= tp2Ref && (customPlan || lastClose < tp2Ref)) {
    trigger = 'TARGET_2R';
    triggerLabel = 'แผนหุ้นถึงเป้า TP2 (3R)';
    eventType = 'TARGET';
    speechText = `แผนหุ้น ${spokenName} ราคา ${formatPrice(livePrice, market)} ${unit} แตะเป้าหมายสองที่ ${formatPrice(tp2Ref, market)} ${unit} แล้ว อย่าลืมล็อคกำไรตามแผน`;
  } else if (bullishContext && Number.isFinite(tp1Ref) && livePrice >= tp1Ref && (customPlan || lastClose < tp1Ref)) {
    trigger = 'TARGET_2R';
    triggerLabel = 'แผนหุ้นถึงเป้า 2R';
    eventType = 'TARGET';
    speechText = `แผนหุ้น ${spokenName} ราคา ${formatPrice(livePrice, market)} ${unit} แตะเป้าทำกำไรแล้ว อย่าลืมล็อคกำไรตามแผน`;
  }
  // 2. Stop-Loss breach watch
  else if (Number.isFinite(stopRef) && livePrice <= stopRef && (customPlan || lastClose > stopRef)) {
    trigger = 'STOP_WATCH';
    triggerLabel = 'แผนหุ้นเตือนหลุดจุดคัท';
    eventType = 'STOP';
    speechText = `แผนหุ้น ${spokenName} เตือนราคาหลุดแนวรับที่ ${formatPrice(livePrice, market)} ${unit} คุมความเสี่ยงกันด้วยนะ`;
  }
  // 3. Breakout above 20-day high with clear intraday strength
  else if (
    Number.isFinite(high20) &&
    livePrice > high20 * 1.003 &&
    livePrice <= high20 * 1.06 &&
    (changePct == null || changePct >= 1.2)
  ) {
    trigger = 'BREAKOUT_20D';
    triggerLabel = 'แผนหุ้นเบรกแนวต้าน 20 วัน';
    eventType = 'ENTRY';
    speechText = `แผนหุ้น ${spokenName} เบรคแนวต้าน ${formatPrice(high20, market)} ${unit} ราคาล่าสุด ${formatPrice(livePrice, market)} ${unit} คุมคัทแถว ${formatPrice(stopRef, market)} ${unit}`;
  }
  // 4. Strong Intraday Surge on watched/favorite or recommended stocks
  else if ((isWatched || customPlan) && Number.isFinite(changePct) && changePct >= 2.5) {
    trigger = 'SURGE_UP';
    triggerLabel = 'หุ้นที่เฝ้าเด้งขึ้นแรง';
    eventType = 'ENTRY';
    speechText = `แผนหุ้น ${spokenName} ที่เฝ้าดูเด้งขึ้นมาแรงบวก ${changePct.toFixed(1)} เปอร์เซ็นต์ ที่ราคา ${formatPrice(livePrice, market)} ${unit}`;
  }
  // 5. Pullback into Buy Zone
  else if (
    bullishContext &&
    Number.isFinite(entryRef) &&
    livePrice >= stopRef * 1.01 &&
    Math.abs((livePrice - entryRef) / entryRef) <= 0.014
  ) {
    trigger = 'BUY_ZONE';
    triggerLabel = 'แผนหุ้นเข้าโซนรับ';
    eventType = 'ENTRY';
    speechText = `แผนหุ้น ${spokenName} เข้าโซนรับแถว ${formatPrice(livePrice, market)} ${unit} จุดคัทอ้างอิง ${formatPrice(stopRef, market)} ${unit} เป้าสองอาร์ ${formatPrice(tp1Ref, market)} ${unit}`;
  }

  if (!trigger) return null;

  const id = `intraday:${day}:${market}:${symbol}:${trigger}`;
  const firstSeenIso = TRIGGER_CACHE.get(id) || new Date(now).toISOString();
  if (!TRIGGER_CACHE.has(id)) {
    TRIGGER_CACHE.set(id, firstSeenIso);
    if (TRIGGER_CACHE.size > 600) {
      TRIGGER_CACHE.delete(TRIGGER_CACHE.keys().next().value);
    }
  }

  return {
    id,
    market,
    symbol,
    spokenName,
    type: eventType,
    mode: 'intraday-plan',
    side,
    trigger,
    triggerLabel,
    price: round2(livePrice),
    changePct: round2(changePct),
    entry: entryRef,
    stopLoss: stopRef,
    tp1: tp1Ref,
    tp2: tp2Ref,
    support: round2(support),
    resistance: round2(resistance),
    speechText,
    priceAt: firstSeenIso,
    createdAt: firstSeenIso,
    source: sourceName || (market === 'us' ? 'Webull OpenAPI Live + Daily Plan' : 'Yahoo Live Quote + Daily Plan'),
  };
}

export async function scanIntradayPlans({
  now = Date.now(),
  member = null,
  extraSymbols = [],
  force = false,
  snapshotLoader = delayedChartSnapshot,
  quoteFetcher = null,
  usQuoteFetcher = null,
} = {}) {
  const clock = bangkokClock(now);
  const usActive = clock.usPreOpen || clock.usOpen || clock.usPostOpen;
  const anyOpen = clock.thaiOpen || clock.drDayOpen || clock.drNightOpen || usActive;

  if (!anyOpen && !force) {
    return {
      status: 'closed',
      session: clock,
      watchedCount: 0,
      events: [],
      checkedAt: new Date(now).toISOString(),
      note: 'นอกเวลาทำการตลาดไทย / DR / สหรัฐฯ · ระบบจะเปิดเฝ้าแผนหุ้นอัตโนมัติเมื่อเปิดตลาด',
    };
  }

  const cacheKey = `${member?.id || 'anon'}:${[...extraSymbols].sort().join(',')}`;
  if (!force) {
    const hit = scanCache.get(cacheKey);
    if (hit && now - hit.at < CACHE_TTL_MS) return hit.data;
    if (scanInflight.has(cacheKey)) return scanInflight.get(cacheKey);
  }

  const job = (async () => {
    const watchSet = new Map();
    const customPlans = new Map();
    const watchedFlags = new Set();

    const addTarget = (market, symbol, { plan = null, watched = false } = {}) => {
      const key = `${market}:${symbol}`;
      if (!ASSET_MAP.has(key)) return;
      if (!watchSet.has(key)) watchSet.set(key, { market, symbol });
      if (plan && !customPlans.has(key)) customPlans.set(key, plan);
      if (watched) watchedFlags.add(key);
    };

    // 1. Active Auto-Pick Signals across Thai, DR, and US
    const activeMarkets = [];
    if (clock.thaiOpen || force) activeMarkets.push('thai');
    if (clock.drDayOpen || clock.drNightOpen || force) activeMarkets.push('dr');
    if (usActive || force) activeMarkets.push('us');

    for (const mkt of activeMarkets) {
      try {
        const activeSignals = await activeReferenceSignals(mkt);
        for (const sig of activeSignals || []) {
          if (sig?.symbol && sig?.plan) {
            addTarget(mkt, sig.symbol, { plan: sig.plan, watched: true });
          }
        }
      } catch {
        // Non-fatal if signal table empty
      }
    }

    // 2. Member's Saved Favorites
    if (member?.id) {
      try {
        const favs = await memberFavorites(member);
        for (const item of favs?.items || []) {
          if (!item?.market || !item?.symbol) continue;
          if (item.market === 'thai' && (clock.thaiOpen || force)) addTarget('thai', item.symbol, { watched: true });
          else if (item.market === 'dr' && (clock.drDayOpen || (clock.drNightOpen && hasDrNightSession(item.symbol)) || force)) {
            addTarget('dr', item.symbol, { watched: true });
          } else if (item.market === 'us' && (usActive || force)) {
            addTarget('us', item.symbol, { watched: true });
          }
        }
      } catch {
        // Non-fatal
      }
    }

    // 3. Explicit extraSymbols passed from UI
    for (const raw of extraSymbols.slice(0, 10)) {
      const sym = String(raw || '').trim().toUpperCase();
      const asset = ASSET_MAP.get(`thai:${sym}`) || ASSET_MAP.get(`dr:${sym}`) || ASSET_MAP.get(`us:${sym}`);
      if (asset) addTarget(asset.id, asset.symbol, { watched: true });
    }

    // 4. Core liquid leaders
    for (const item of CORE_INTRADAY_WATCH) {
      if (item.market === 'thai' && (clock.thaiOpen || force)) addTarget('thai', item.symbol);
      else if (item.market === 'dr' && (clock.drDayOpen || (clock.drNightOpen && hasDrNightSession(item.symbol)) || force)) {
        addTarget('dr', item.symbol);
      } else if (item.market === 'us' && (usActive || force)) {
        addTarget('us', item.symbol);
      }
    }

    const targets = [...watchSet.values()].slice(0, 30);
    if (!targets.length) {
      return {
        status: 'closed',
        session: clock,
        watchedCount: 0,
        events: [],
        checkedAt: new Date(now).toISOString(),
      };
    }

    const thaiDrTargets = targets.filter((t) => t.market === 'thai' || t.market === 'dr');
    const usTargets = targets.filter((t) => t.market === 'us');

    const quoteByKey = new Map();

    // Fetch Thai & DR quotes
    if (thaiDrTargets.length) {
      const bkSymbols = thaiDrTargets.map((t) => `${t.symbol}.BK`);
      try {
        const quotes = typeof quoteFetcher === 'function'
          ? await quoteFetcher(bkSymbols)
          : await (await getYahooClient()).quote(bkSymbols);
        for (const q of Array.isArray(quotes) ? quotes : [quotes]) {
          if (!q?.symbol) continue;
          const sym = String(q.symbol).toUpperCase().replace(/\.BK$/i, '');
          const price = Number(q.regularMarketPrice);
          const chg = Number(q.regularMarketChangePercent);
          if (Number.isFinite(price) && price > 0) {
            quoteByKey.set(`bk:${sym}`, { price, changePct: Number.isFinite(chg) ? chg : null, source: 'Yahoo Live Quote + Daily Plan' });
          }
        }
      } catch {
        // Non-fatal; US Webull quotes can still succeed independently
      }
    }

    // Fetch US quotes via Webull Production (or FMP fallback)
    if (usTargets.length) {
      try {
        const usItems = usTargets.map((t) => ({
          asset: ASSET_MAP.get(`us:${t.symbol}`) || { symbol: t.symbol, id: 'us' },
          ticker: t.symbol,
          zone: 'America/New_York',
        }));
        const usMap = typeof usQuoteFetcher === 'function'
          ? await usQuoteFetcher(usItems)
          : await fetchUsLiveQuotes(usItems, { now });
        for (const [sym, q] of usMap.entries()) {
          if (Number.isFinite(q?.price) && q.price > 0) {
            quoteByKey.set(`us:${sym}`, {
              price: q.price,
              changePct: Number.isFinite(q.changePercent) ? q.changePercent : null,
              source: q.provider === 'webull' ? 'Webull OpenAPI Live + Daily Plan' : 'FMP Live + Daily Plan',
            });
          }
        }
      } catch {
        // Non-fatal
      }
    }

    const events = [];
    for (const target of targets) {
      const key = `${target.market}:${target.symbol}`;
      const q = target.market === 'us' ? quoteByKey.get(`us:${target.symbol}`) : quoteByKey.get(`bk:${target.symbol}`);
      if (!q || !Number.isFinite(q.price) || q.price <= 0) continue;

      const asset = ASSET_MAP.get(key);
      if (!asset) continue;
      const snap = await snapshotLoader(asset, '1d', now).catch(() => null);
      if (!snap?.bars?.length) continue;

      const analysis = analyzeCandles(snap.bars, null, '1 วัน', {
        timeframe: '1d',
        dailyBars: snap.bars,
      });
      const ev = evaluateIntradayPlanTrigger({
        market: target.market,
        symbol: target.symbol,
        livePrice: q.price,
        changePct: q.changePct,
        bars: snap.bars,
        analysis,
        customPlan: customPlans.get(key) || null,
        isWatched: watchedFlags.has(key),
        sourceName: q.source,
        day: clock.day,
        now,
      });
      if (ev) events.push(ev);
    }

    const payload = {
      status: 'available',
      session: clock,
      watchedCount: targets.length,
      watchedByMarket: {
        thai: targets.filter((t) => t.market === 'thai').length,
        dr: targets.filter((t) => t.market === 'dr').length,
        us: targets.filter((t) => t.market === 'us').length,
      },
      events: events.slice(0, 10),
      checkedAt: new Date(now).toISOString(),
      note: 'เฝ้าแผนหุ้น Thai / DR / US และรายการโปรดของคุณระหว่างวันแบบอัตโนมัติ',
    };

    scanCache.set(cacheKey, { data: payload, at: now });
    if (scanCache.size > 80) scanCache.delete(scanCache.keys().next().value);
    return payload;
  })();

  if (!force) scanInflight.set(cacheKey, job);
  try {
    return await job;
  } finally {
    scanInflight.delete(cacheKey);
  }
}
