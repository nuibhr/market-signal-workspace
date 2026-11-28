import { ALL_ASSETS } from '../markets/catalog.mjs';
import { drTradingHoursInfo } from '../markets/dr-sessions.mjs';
import { DR_SPECS } from '../dr/strategy-feed.mjs';
import { delayedChartSnapshot } from '../market-data/delayed-candles.mjs';
import { fetchOnlineStockResearch, resolveOnlineQueryTarget } from '../research/online-automation.mjs';
import { bangkokClock } from '../monitor/intraday-plan-watch.mjs';
import { getWebullSymbolIntel } from '../market-data/webull-intel.mjs';
import { fetchWatchlistQuotes } from '../market-data/stock-doctor.mjs';

const CONTEXT_TTL_MS = 15 * 60_000;
const contextCache = new Map();
const pendingContext = new Map();

const DR_SPEC_MAP = new Map(DR_SPECS.map((d) => [d.symbol.toUpperCase(), d]));
const SPY_ASSET = ALL_ASSETS.find((a) => a.id === 'us' && a.symbol === 'SPY') || null;

let yfSingleton = null;
async function getYahooClient() {
  if (!yfSingleton) {
    const { default: YahooFinance } = await import('yahoo-finance2');
    yfSingleton = new YahooFinance({
      suppressNotices: ['yahooSurvey'],
      versionCheck: false,
      fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(6500) }),
    });
  }
  return yfSingleton;
}

function roundNum(val, decimals = 2) {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function fxPairForCurrency(currency) {
  const c = String(currency || 'USD').toUpperCase();
  if (c === 'HKD') return { pair: 'HKDTHB=X', label: 'HKD/THB' };
  if (c === 'EUR') return { pair: 'EURTHB=X', label: 'EUR/THB' };
  if (c === 'JPY') return { pair: 'JPYTHB=X', label: 'JPY/THB' };
  if (c === 'SGD') return { pair: 'SGDTHB=X', label: 'SGD/THB' };
  if (c === 'CNY' || c === 'CNH') return { pair: 'CNYTHB=X', label: 'CNY/THB' };
  return { pair: 'USDTHB=X', label: 'USD/THB' };
}

function fxWindAssessment(changePct) {
  if (!Number.isFinite(changePct)) {
    return { direction: 'neutral', label: 'ค่าเงินทรงตัว', note: 'ยังไม่พบแรงเหวี่ยงค่าเงินผิดปกติ' };
  }
  if (changePct >= 0.2) {
    return {
      direction: 'tailwind',
      label: '🌬️ บาทอ่อน · ลมส่งหนุน DR',
      note: 'เงินบาทอ่อนค่าช่วยให้ราคา DR แปลงเป็นบาทมีแรงพยุงเพิ่มขึ้น',
    };
  }
  if (changePct <= -0.2) {
    return {
      direction: 'headwind',
      label: '⚠️ บาทแข็ง · กดราคา DR เล็กน้อย',
      note: 'เงินบาทแข็งค่าอาจทำให้ราคา DR ขึ้นช้ากว่าหุ้นแม่ในสกุลเงินต่างประเทศ',
    };
  }
  return {
    direction: 'neutral',
    label: '⚖️ ค่าเงินบาทนิ่ง · เคลื่อนไหวตามหุ้นแม่',
    note: 'อัตราแลกเปลี่ยนแกว่งแคบ ราคา DR จะอิงทิศทางหุ้นแม่เป็นหลัก',
  };
}

function drLiveSessionStatus(hoursInfo, now = Date.now()) {
  const clock = bangkokClock(now);
  if (clock.drDayOpen) {
    return { open: true, activeSession: 'day', badge: '🟢 เปิดตลาดรอบกลางวัน (08:00–16:30 น.)' };
  }
  if (hoursInfo.hasNightSession && clock.drNightOpen) {
    return { open: true, activeSession: 'night', badge: '🌙 เปิดตลาดรอบค่ำ (19:00–02:45 น.)' };
  }
  return {
    open: false,
    activeSession: 'closed',
    badge: hoursInfo.hasNightSession
      ? '⏸️ นอกรอบเทรด · รอรอบ 08:00 หรือ 19:00 น.'
      : '⏸️ นอกรอบเทรด · DR เอเชียเปิด 08:00–16:30 น.',
  };
}

async function computeRsVsSpy20d(symbol, now = Date.now(), snapshotLoader = delayedChartSnapshot) {
  if (!SPY_ASSET) return null;
  const targetAsset = ALL_ASSETS.find((a) => a.id === 'us' && a.symbol === symbol);
  if (!targetAsset) return null;
  try {
    const [stockSnap, spySnap] = await Promise.all([
      snapshotLoader(targetAsset, '1d', now),
      snapshotLoader(SPY_ASSET, '1d', now),
    ]);
    const sBars = stockSnap?.bars || [];
    const mBars = spySnap?.bars || [];
    if (sBars.length < 22 || mBars.length < 22) return null;
    const sRet = ((sBars.at(-1).close - sBars.at(-21).close) / sBars.at(-21).close) * 100;
    const mRet = ((mBars.at(-1).close - mBars.at(-21).close) / mBars.at(-21).close) * 100;
    if (!Number.isFinite(sRet) || !Number.isFinite(mRet)) return null;
    return {
      stock20dPct: roundNum(sRet, 1),
      spy20dPct: roundNum(mRet, 1),
      excess20dPct: roundNum(sRet - mRet, 1),
    };
  } catch {
    return null;
  }
}

export async function fetchChartMarketContext({
  market,
  symbol,
  currentPrice = null,
  now = Date.now(),
  yfClient = null,
  onlineFetcher = fetchOnlineStockResearch,
  snapshotLoader = delayedChartSnapshot,
} = {}) {
  const mkt = String(market || '').toLowerCase();
  const sym = String(symbol || '').trim().toUpperCase();
  if (!['thai', 'dr', 'us'].includes(mkt) || !sym) return null;

  const cacheKey = `${mkt}:${sym}`;
  const hit = contextCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return enrichDynamicDrSpread(hit.data, currentPrice);
  }
  if (pendingContext.has(cacheKey)) {
    const res = await pendingContext.get(cacheKey);
    return enrichDynamicDrSpread(res, currentPrice);
  }

  const job = (async () => {
    const yf = yfClient || (await getYahooClient().catch(() => null));

    if (mkt === 'dr') {
      const hoursInfo = drTradingHoursInfo(sym);
      const sessionStatus = drLiveSessionStatus(hoursInfo, now);
      const spec = DR_SPEC_MAP.get(sym) || null;
      const target = resolveOnlineQueryTarget(sym);
      const underlyingSymbol = spec?.underlying || target?.drUnderlying || sym.replace(/(?:80|01|06|13|19|23)$/, '');
      const currency = spec?.currency || (hoursInfo.region === 'eu' ? 'EUR' : hoursInfo.region === 'asia' && underlyingSymbol.endsWith('.HK') ? 'HKD' : 'USD');
      const fxInfo = fxPairForCurrency(currency);

      let underlyingQuote = null;
      let fxQuote = null;
      if (yf && underlyingSymbol) {
        try {
          const quotes = await yf.quote([underlyingSymbol, fxInfo.pair]);
          const list = Array.isArray(quotes) ? quotes : [quotes];
          underlyingQuote = list.find((q) => String(q?.symbol || '').toUpperCase() === underlyingSymbol.toUpperCase()) || null;
          fxQuote = list.find((q) => String(q?.symbol || '').toUpperCase() === fxInfo.pair.toUpperCase()) || null;
        } catch {}
      }

      const underlyingPrice = roundNum(underlyingQuote?.regularMarketPrice, 2);
      const underlyingChangePct = roundNum(underlyingQuote?.regularMarketChangePercent, 2);
      const underlyingCurrency = underlyingQuote?.currency || currency;
      const fxRate = roundNum(fxQuote?.regularMarketPrice, 2);
      const fxChangePct = roundNum(fxQuote?.regularMarketChangePercent, 2);
      const fxWind = fxWindAssessment(fxChangePct);

      const data = {
        mode: 'dr_xray',
        market: 'dr',
        symbol: sym,
        fetchedAt: new Date(now).toISOString(),
        region: hoursInfo.region,
        hasNightSession: hoursInfo.hasNightSession,
        daySession: hoursInfo.daySession,
        nightSession: hoursInfo.nightSession,
        sessionLabel: hoursInfo.label,
        sessionStatus,
        underlying: {
          symbol: underlyingSymbol,
          name: underlyingQuote?.shortName || spec?.name || sym,
          price: underlyingPrice,
          changePct: underlyingChangePct,
          currency: underlyingCurrency,
          marketState: underlyingQuote?.marketState || null,
          fiftyTwoWeekHigh: roundNum(underlyingQuote?.fiftyTwoWeekHigh, 2),
          fiftyTwoWeekLow: roundNum(underlyingQuote?.fiftyTwoWeekLow, 2),
        },
        fx: {
          pair: fxInfo.label,
          rate: fxRate,
          changePct: fxChangePct,
          wind: fxWind,
        },
        ratio: spec?.ratio ?? null,
        ratioVerified: Boolean(spec?.ratio),
        fairValueThb: null,
        premiumPct: null,
        spreadStatus: null,
      };

      contextCache.set(cacheKey, { data, expiresAt: now + CONTEXT_TTL_MS });
      return data;
    }

    if (mkt === 'us') {
      const [wbIntel, wbQuotes, online, rsVsSpy, fxQuote, calSummary] = await Promise.all([
        getWebullSymbolIntel(sym).catch(() => null),
        fetchWatchlistQuotes([sym], 'us').catch(() => []),
        onlineFetcher(sym, { includeNews: false, now, yfClient: yf }).catch(() => null),
        computeRsVsSpy20d(sym, now, snapshotLoader),
        yf ? yf.quote('USDTHB=X').catch(() => null) : Promise.resolve(null),
        yf ? yf.quoteSummary(sym, { modules: ['calendarEvents'] }).catch(() => null) : Promise.resolve(null),
      ]);
      const wbQuote = Array.isArray(wbQuotes) ? wbQuotes[0] : null;

      const rawEarnings = wbIntel?.earnings?.expectedDate || calSummary?.calendarEvents?.earnings?.earningsDate?.[0] || null;
      let earningsDate = null;
      let daysToEarnings = null;
      if (rawEarnings) {
        const ms = rawEarnings instanceof Date ? rawEarnings.getTime() : Date.parse(rawEarnings);
        if (Number.isFinite(ms)) {
          earningsDate = new Date(ms).toISOString().slice(0, 10);
          const diffDays = Math.ceil((ms - now) / 86400000);
          if (diffDays >= -2 && diffDays <= 120) daysToEarnings = diffDays;
        }
      }

      const hi52 = wbQuote?.fiftyTwoWeekHigh ?? online?.fundamentals?.fiftyTwoWeekHigh ?? null;
      const lo52 = wbQuote?.fiftyTwoWeekLow ?? online?.fundamentals?.fiftyTwoWeekLow ?? null;
      const refPrice = currentPrice ?? wbQuote?.price ?? online?.currentPrice ?? null;
      const pctFrom52wHigh =
        Number.isFinite(refPrice) && Number.isFinite(hi52) && hi52 > 0
          ? roundNum(((refPrice - hi52) / hi52) * 100, 1)
          : null;
      const positionIn52wPct =
        Number.isFinite(refPrice) && Number.isFinite(hi52) && Number.isFinite(lo52) && hi52 > lo52
          ? Math.max(0, Math.min(100, Math.round(((refPrice - lo52) / (hi52 - lo52)) * 100)))
          : null;

      const wbTargetMean = wbIntel?.targetPrice?.mean ?? null;
      const wbTargetHigh = wbIntel?.targetPrice?.high ?? null;
      const wbTargetLow = wbIntel?.targetPrice?.low ?? null;
      const targetMean = wbTargetMean ?? online?.targetMean ?? null;
      const upsidePct = targetMean && Number.isFinite(refPrice) && refPrice > 0
        ? roundNum(((targetMean - refPrice) / refPrice) * 100, 1)
        : (online?.upsidePct ?? null);
      const wbRate = wbIntel?.analystRating;
      const counts = wbRate
        ? {
            buy: (wbRate.strongBuy || 0) + (wbRate.buy || 0),
            hold: wbRate.hold || 0,
            sell: (wbRate.sell || 0) + (wbRate.underPerform || 0),
          }
        : (online?.counts ?? { buy: 0, hold: 0, sell: 0 });

      const data = {
        mode: 'us_wallstreet',
        market: 'us',
        symbol: sym,
        fetchedAt: new Date(now).toISOString(),
        consensus: {
          targetMean,
          targetHigh: wbTargetHigh ?? online?.targetHigh ?? null,
          targetLow: wbTargetLow ?? online?.targetLow ?? null,
          upsidePct,
          analystCount: wbRate?.total ?? online?.analystCount ?? 0,
          counts,
          recommendation: online?.recommendationNorm ?? null,
        },
        smartMoney: wbIntel?.capitalFlow?.length
          ? {
              largeNet5d: wbIntel.largeNet5d ?? 0,
              smallNet5d: wbIntel.smallNet5d ?? 0,
              days: wbIntel.capitalFlow,
            }
          : null,
        range52w: {
          high: hi52,
          low: lo52,
          pctFromHigh: pctFrom52wHigh,
          positionPct: positionIn52wPct,
        },
        rsVsSpy,
        earnings: {
          date: earningsDate,
          daysUntil: daysToEarnings,
          isSoon: daysToEarnings != null && daysToEarnings >= 0 && daysToEarnings <= 14,
          epsActual: wbIntel?.earnings?.epsActual ?? null,
          epsEst: wbIntel?.earnings?.epsEst ?? null,
        },
        usdThbRate: roundNum(fxQuote?.regularMarketPrice, 2),
        fundamentals: {
          trailingPE: wbQuote?.pe ?? online?.fundamentals?.trailingPE ?? null,
          forwardPE: online?.fundamentals?.forwardPE ?? null,
          pb: wbQuote?.pb ?? null,
          epsTtm: wbQuote?.epsTtm ?? null,
          revenueGrowthPct: online?.fundamentals?.revenueGrowthPct ?? null,
          profitMarginPct: online?.fundamentals?.profitMarginPct ?? null,
          dividendYieldPct: wbQuote?.dividendPercent ?? online?.fundamentals?.dividendYieldPct ?? null,
        },
      };

      contextCache.set(cacheKey, { data, expiresAt: now + CONTEXT_TTL_MS });
      return data;
    }

    // Thai mode lightweight context
    return {
      mode: 'thai_mentor',
      market: 'thai',
      symbol: sym,
      fetchedAt: new Date(now).toISOString(),
    };
  })().finally(() => {
    pendingContext.delete(cacheKey);
  });

  pendingContext.set(cacheKey, job);
  const resolved = await job;
  return enrichDynamicDrSpread(resolved, currentPrice);
}

function enrichDynamicDrSpread(data, drBoardPrice) {
  if (!data || data.mode !== 'dr_xray') return data;
  const price = Number(drBoardPrice);
  const uPrice = data.underlying?.price;
  const fxRate = data.fx?.rate;
  const ratio = data.ratio;
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(uPrice) || !Number.isFinite(fxRate) || !Number.isFinite(ratio) || ratio <= 0) {
    return data;
  }
  const fairValueThb = roundNum((uPrice * fxRate) / ratio, 2);
  if (!fairValueThb || fairValueThb <= 0) return data;
  const premiumPct = roundNum(((price - fairValueThb) / fairValueThb) * 100, 2);
  let spreadStatus = { tone: 'neutral', label: '🟢 ใกล้เคียงมูลค่าหุ้นแม่' };
  if (premiumPct >= 1.5) {
    spreadStatus = { tone: 'warn', label: `⚠️ แพงกว่าหุ้นแม่ +${premiumPct}% (อย่าเพิ่งไล่เคาะขวา)` };
  } else if (premiumPct <= -1.2) {
    spreadStatus = { tone: 'good', label: `💎 ถูกกว่าหุ้นแม่ ${premiumPct}% (มีส่วนลด)` };
  }
  return { ...data, fairValueThb, premiumPct, spreadStatus };
}
