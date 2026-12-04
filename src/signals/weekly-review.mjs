import { storage } from '../storage/database.mjs';
import { ALL_ASSETS } from '../markets/catalog.mjs';
import { US_SECTOR_GROUPS, resolveUsSector } from '../markets/us-sectors.mjs';
import { resolveDrTheme, resolveThaiSector } from '../markets/thai-dr-sectors.mjs';
import { loadUniverseBacktest } from '../backtest/universe-backtest.mjs';
import { publicNewsFeed } from '../market-data/rss-news.mjs';
import { getWebullMarketSectors } from '../market-data/webull-intel.mjs';
import { isFreshForMarketWindow } from './weekly-enrichment.mjs';

const WEEKLY_CACHE_TTL_MS = 10 * 60_000;
const weeklyCache = new Map();
const weeklyInflight = new Map();

export const REVIEW_MARKETS = ['thai', 'dr', 'us'];

function round2(n) {
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

function emaLast(values, period) {
  if (!Array.isArray(values) || values.length < period) return null;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((sum, v) => sum + v, 0) / period;
  for (let i = period; i < values.length; i += 1) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

function buildSymbolKeys(market) {
  const byAssetKey = new Map();
  const assets = [];
  const seen = new Set();
  for (const asset of ALL_ASSETS) {
    if (asset.id !== market || !asset.symbol || seen.has(asset.symbol)) continue;
    seen.add(asset.symbol);
    const keys = [asset.symbol, `${asset.symbol}.BK`, asset.instrumentId].filter(Boolean);
    assets.push({ asset, keys });
    for (const k of keys) byAssetKey.set(k, asset.symbol);
  }
  return { assets, byAssetKey };
}

function resolveGroupMeta(market, symbol, asset) {
  if (market === 'us') {
    const sec = resolveUsSector(symbol, asset?.sectionId === 'US_ETFS' ? 'etf' : 'stock');
    return { id: sec.id, label: sec.shortLabel || sec.label };
  }
  if (market === 'dr') {
    const theme = resolveDrTheme(symbol, asset?.name);
    return { id: theme.id, label: theme.shortLabel || theme.label };
  }
  const sec = resolveThaiSector(symbol);
  return { id: sec.id, label: sec.shortLabel || sec.label };
}

function analyzeAssetWeek(asset, bars, market) {
  if (!Array.isArray(bars) || bars.length < 6) return null;
  const sorted = [...bars].sort((a, b) => String(a.time).localeCompare(String(b.time)));
  const last = sorted.at(-1);
  const base = sorted[sorted.length - 6];
  if (!(last?.close > 0) || !(base?.close > 0)) return null;

  const win5 = sorted.slice(-5);
  const prior = sorted.slice(-20, -5);
  const high5 = Math.max(...win5.map(b => b.high || b.close));
  const low5 = Math.min(...win5.map(b => b.low || b.close));
  const ret5dPct = ((last.close - base.close) / base.close) * 100;
  const peak5dPct = ((high5 - base.close) / base.close) * 100;

  const avgVol5 = win5.reduce((s, b) => s + (b.volume || 0), 0) / win5.length;
  const avgVolPrior = prior.length
    ? prior.reduce((s, b) => s + (b.volume || 0), 0) / prior.length
    : avgVol5;
  const rvol5d = avgVolPrior > 0 ? avgVol5 / avgVolPrior : 1;

  const closes = sorted.map(b => b.close);
  const ema20 = emaLast(closes, 20);
  const ema50 = emaLast(closes, 50);
  const uptrend = Boolean(
    ema20 &&
    last.close >= ema20 * 0.985 &&
    (!ema50 || ema20 >= ema50 * 0.99)
  );

  const recent20 = sorted.slice(-20);
  const low20 = Math.min(...recent20.map(b => b.low || b.close));
  const high20 = Math.max(...recent20.map(b => b.high || b.close));
  const refEntry = round2(ema20 ? Math.min(last.close, Math.max(low20 * 1.01, ema20)) : last.close * 0.985);
  const refStop = round2(Math.max(low20 * 0.99, refEntry * 0.94));
  const risk = Math.max(0.05, refEntry - refStop);
  const refTp1 = round2(refEntry + risk * 2);
  const sector = resolveGroupMeta(market, asset.symbol, asset);

  let lesson = 'แกว่งสะสมในกรอบ';
  if (ret5dPct >= 3 && rvol5d >= 1.25) {
    lesson = uptrend
      ? 'ยืนเหนือ EMA20 แล้วเบรกขึ้นพร้อมวอลุ่มหนาแน่น'
      : 'รีบาวด์แรงพร้อมวอลุ่มสูง (รอคอนเฟิร์มยืน EMA20)';
  } else if (ret5dPct >= 2.5 && uptrend) {
    lesson = 'ยืนนำเหนือ EMA20 ต่อเนื่องในโครงสร้างขาขึ้น';
  } else if (peak5dPct >= 4 && ret5dPct < peak5dPct - 2) {
    lesson = 'มีแรงซื้อพุ่งระหว่างสัปดาห์ก่อนย่อพักตัว';
  } else if (ret5dPct <= -3) {
    lesson = 'พักฐานแรง · รอหยุดไหลและสร้างฐานราคาใหม่';
  }

  return {
    symbol: asset.symbol,
    name: asset.name || asset.symbol,
    market,
    sectorId: sector.id,
    sectorLabel: sector.label,
    startDay: String(base.time).slice(0, 10),
    endDay: String(last.time).slice(0, 10),
    startPrice: round2(base.close),
    endPrice: round2(last.close),
    high5: round2(high5),
    low5: round2(low5),
    return5dPct: round2(ret5dPct),
    peak5dPct: round2(peak5dPct),
    rvol5d: round2(rvol5d),
    uptrend,
    nearSupport: Boolean(ema20 && last.close >= ema20 * 0.97 && last.close <= ema20 * 1.045),
    entry: refEntry,
    stopLoss: refStop,
    tp1: refTp1,
    resistance: round2(high20),
    lesson,
  };
}

function summarizeMarketWeek(market, analyzedRows, backtestPayload, webullSectors = []) {
  const allEndDates = analyzedRows.map(r => r.endDay).filter(Boolean).sort();
  const marketEndDay = allEndDates.at(-1) || null;
  const freshRows = marketEndDay
    ? analyzedRows.filter(r => isFreshForMarketWindow(r.endDay, marketEndDay, 10))
    : analyzedRows;
  const rows = freshRows.length ? freshRows : analyzedRows;

  const advancers = rows.filter(r => r.return5dPct > 0).length;
  const decliners = rows.filter(r => r.return5dPct < 0).length;
  const avgReturn5d = rows.length
    ? round2(rows.reduce((s, r) => s + r.return5dPct, 0) / rows.length)
    : null;

  const latestDates = rows.map(r => r.endDay).filter(Boolean).sort();
  const startDates = rows.map(r => r.startDay).filter(Boolean).sort();

  const missedMovers = [...rows]
    .sort((a, b) => (b.return5dPct ?? -999) - (a.return5dPct ?? -999))
    .slice(0, 5);

  const dipPullbacks = [...rows]
    .filter(r => r.return5dPct < 0)
    .sort((a, b) => (a.return5dPct ?? 999) - (b.return5dPct ?? 999))
    .slice(0, 5);

  const nextWeekGuidance = [...rows]
    .filter(r => r.uptrend && r.return5dPct >= -3.5 && r.return5dPct <= 8)
    .sort((a, b) => {
      const aScore = (a.nearSupport ? 2 : 0) + Math.min(3, a.rvol5d || 0);
      const bScore = (b.nearSupport ? 2 : 0) + Math.min(3, b.rvol5d || 0);
      return bScore - aScore || (b.return5dPct - a.return5dPct);
    })
    .slice(0, 5);

  // Sector grouping (fresh active stocks only)
  const sectorMap = new Map();
  for (const r of rows) {
    const entry = sectorMap.get(r.sectorId) || {
      id: r.sectorId,
      label: r.sectorLabel,
      count: 0,
      sumPct: 0,
      leader: null,
    };
    entry.count += 1;
    entry.sumPct += r.return5dPct;
    if (!entry.leader || r.return5dPct > entry.leader.return5dPct) {
      entry.leader = { symbol: r.symbol, return5dPct: r.return5dPct, endPrice: r.endPrice };
    }
    sectorMap.set(r.sectorId, entry);
  }
  const sectorLeadership = [...sectorMap.values()]
    .map(s => ({
      id: s.id,
      label: s.label,
      count: s.count,
      avgReturn5dPct: round2(s.sumPct / Math.max(1, s.count)),
      leader: s.leader,
    }))
    .sort((a, b) => (b.avgReturn5dPct ?? -999) - (a.avgReturn5dPct ?? -999));

  if (market === 'us' && Array.isArray(webullSectors) && webullSectors.length) {
    for (const ws of webullSectors.slice(0, 4)) {
      if (!ws?.name) continue;
      const exists = sectorLeadership.some(s => s.label.toLowerCase().includes(String(ws.name).toLowerCase()));
      if (!exists && Number.isFinite(ws.changeRatio)) {
        sectorLeadership.push({
          id: `wb-${ws.id || ws.name}`,
          label: `${ws.name} (Global Live)`,
          count: ws.constituentCount || 1,
          avgReturn5dPct: round2(ws.changeRatio * 100),
          leader: ws.topGainer ? { symbol: ws.topGainer.symbol, return5dPct: round2(ws.topGainer.changeRatio * 100), endPrice: ws.topGainer.price } : null,
        });
      }
    }
    sectorLeadership.sort((a, b) => (b.avgReturn5dPct ?? -999) - (a.avgReturn5dPct ?? -999));
  }

  // Real backtest / ledger hits from recent trades
  const tr = backtestPayload?.trackRecord || null;
  const trades = Array.isArray(tr?.trades) ? tr.trades : [];
  const triggeredWinners = trades.filter(t => t.status === 'WIN' || Number(t.netR) > 0).slice(0, 5);
  const protectedStops = trades.filter(t => t.status === 'LOSS' || Number(t.netR) < 0).slice(0, 4);

  return {
    market,
    label: market === 'thai' ? '🇹🇭 หุ้นไทย SET100 / mai' : market === 'dr' ? '🌐 DR80 หุ้นโลก (กระดานไทย)' : '🇺🇸 หุ้นสหรัฐฯ (US Real-Time + S&P 500)',
    currency: market === 'us' ? '$' : '฿',
    summary: {
      universeChecked: rows.length,
      advancers,
      decliners,
      avgReturn5dPct: avgReturn5d,
      dateRange: {
        from: startDates[0] || null,
        to: latestDates.at(-1) || null,
      },
      backtestClosed: tr?.closed ?? 0,
      backtestWinRate: tr?.winRate ?? null,
      netReturnR: tr?.netReturnR ?? null,
      profitFactor: tr?.profitFactor ?? null,
    },
    triggeredWinners,
    protectedStops,
    missedMovers,
    dipPullbacks,
    sectorLeadership,
    nextWeekGuidance,
  };
}

export function buildWeeklySpeech(marketsData) {
  const parts = [];
  for (const m of marketsData) {
    if (!m?.missedMovers?.length) continue;
    const top = m.missedMovers[0];
    const name = m.market === 'thai' ? 'หุ้นไทย' : m.market === 'dr' ? 'ดีอาร์หุ้นโลก' : 'หุ้นอเมริกา';
    const guide = m.nextWeekGuidance?.[0];
    parts.push(
      `${name} สัปดาห์ที่ผ่านมาเฉลี่ย ${m.summary.avgReturn5dPct >= 0 ? 'บวก' : 'ลบ'} ${Math.abs(m.summary.avgReturn5dPct || 0).toFixed(1)} เปอร์เซ็นต์ ตัวเด่นที่วิ่งแรงคือ ${top.symbol} บวก ${top.return5dPct.toFixed(1)} เปอร์เซ็นต์${guide ? ` และตัวน่าจับตาสัปดาห์หน้าคือ ${guide.symbol}` : ''}`
    );
  }
  if (!parts.length) {
    return 'อัพเดท สรุปสัปดาห์ที่ผ่านมา ยังรอแท่งราคาล่าสุดจากเซิร์ฟเวอร์ครบทุกตลาด';
  }
  return `อัพเดท สรุปภาพรวมและแผนสัปดาห์ที่ผ่านมา ${parts.join(' · ')}`;
}

export async function buildWeeklyReview({
  markets = REVIEW_MARKETS,
  refresh = false,
  now = Date.now(),
  db = storage,
  backtestLoader = (m) => loadUniverseBacktest(m).catch(() => null),
  newsLoader = () => publicNewsFeed().catch(() => null),
  usSectorsLoader = () => getWebullMarketSectors().catch(() => []),
} = {}) {
  const cleanMarkets = markets.filter(m => REVIEW_MARKETS.includes(m));
  const scopeKey = cleanMarkets.slice().sort().join(',') || 'thai';

  if (!refresh) {
    const cached = weeklyCache.get(scopeKey);
    if (cached && now - cached.at < WEEKLY_CACHE_TTL_MS) {
      return cached.payload;
    }
    if (weeklyInflight.has(scopeKey)) {
      return weeklyInflight.get(scopeKey);
    }
  }

  const job = (async () => {
    const rowsRaw = await db.all(
      `SELECT symbol, time, bar_json FROM scanner_candles WHERE timeframe = ? ORDER BY symbol, time`,
      '1d'
    ).catch(() => []);

    const barsBySymbol = new Map();
    for (const r of rowsRaw || []) {
      let bar;
      try {
        bar = typeof r.bar_json === 'string' ? JSON.parse(r.bar_json) : r.bar_json;
      } catch {
        continue;
      }
      if (!bar || !(Number(bar.close) > 0)) continue;
      let list = barsBySymbol.get(r.symbol);
      if (!list) {
        list = [];
        barsBySymbol.set(r.symbol, list);
      }
      list.push({
        time: r.time,
        open: Number(bar.open || bar.close),
        high: Number(bar.high || bar.close),
        low: Number(bar.low || bar.close),
        close: Number(bar.close),
        volume: Number(bar.volume || 0),
      });
    }

    const [newsFeed, webullSectors, backtests] = await Promise.all([
      newsLoader(),
      cleanMarkets.includes('us') ? usSectorsLoader() : Promise.resolve([]),
      Promise.all(cleanMarkets.map(async m => [m, await backtestLoader(m)])),
    ]);
    const backtestByMarket = new Map(backtests);

    const marketReports = cleanMarkets.map((market) => {
      const { assets } = buildSymbolKeys(market);
      const analyzed = [];
      for (const { asset, keys } of assets) {
        let bars = null;
        for (const k of keys) {
          if (barsBySymbol.has(k) && barsBySymbol.get(k).length >= 6) {
            bars = barsBySymbol.get(k);
            break;
          }
        }
        const row = bars ? analyzeAssetWeek(asset, bars, market) : null;
        if (row) analyzed.push(row);
      }
      return summarizeMarketWeek(market, analyzed, backtestByMarket.get(market), market === 'us' ? webullSectors : []);
    });

    const newsMarkets = Array.isArray(newsFeed?.markets) ? newsFeed.markets : [];
    const headlines = newsMarkets.flatMap(m =>
      (m.articles || []).slice(0, 4).map(a => ({
        market: m.id === 'thai' ? 'thai' : 'us',
        title: a.title,
        url: a.url,
        source: a.source,
        publishedAt: a.publishedAt,
      }))
    );

    const payload = {
      status: marketReports.some(m => m.summary.universeChecked > 0) ? 'available' : 'empty',
      generatedAt: new Date(now).toISOString(),
      markets: marketReports,
      headlines,
      speechText: buildWeeklySpeech(marketReports),
    };

    weeklyCache.set(scopeKey, { at: now, payload });
    return payload;
  })();

  weeklyInflight.set(scopeKey, job);
  try {
    return await job;
  } finally {
    weeklyInflight.delete(scopeKey);
  }
}

export function clearWeeklyReviewCacheForTests() {
  weeklyCache.clear();
  weeklyInflight.clear();
}
