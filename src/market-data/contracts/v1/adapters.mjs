import { buildDecisionBrief } from '../../../signals/decision-brief.mjs';
import { summarizeSignals, tickPrice } from '../../../signals/model.mjs';
import { runCalibrated2RBacktest } from '../../../backtest/calibrated-2r.mjs';
import { timestamp } from './pipeline.mjs';
import { ALL_ASSETS, US_ETFS, US_STOCKS } from '../../../markets/catalog.mjs';
import { evaluateMinerviniStage2 } from '../../../analysis/minervini-stage2.mjs';
import { analyzeSmc } from '../../../analysis/smc.mjs';
import { calcAtr, calcEma, calcMacd, calcRsi, scoreDRCandidate, THAI_DIVIDEND_PORTFOLIO_MODEL } from '../../../dr/strategy-tracker.mjs';
import { DR_SPECS } from '../../../dr/strategy-feed.mjs';
import { buildUsEodPlan } from '../../../auto-pick/us-engine.mjs';
import { resolveUsSector } from '../../../markets/us-sectors.mjs';
const catalogById = new Map(ALL_ASSETS.map(asset => [asset.instrumentId, asset]));
const usInfoBySymbol = new Map([...US_STOCKS, ...US_ETFS].map(asset => [asset.symbol, asset]));
// Built lazily: strategy-feed.mjs and this module import each other, so DR_SPECS is not ready at load time.
let drSpecMap = null;
const drSpecBySymbol = { get: symbol => (drSpecMap ??= new Map(DR_SPECS.map(spec => [spec.symbol, spec]))).get(symbol) };

// Strict in-sample backtest of the 2R rule set over the bars currently loaded.
// Rules that keep it honest (see audit 2026-11-05):
//  - decision at the CLOSE of bar i, fill at the OPEN of bar i+1 (no peeking at later bars)
//  - a stop/lock raised by bar j only applies from bar j+1
//  - when one bar touches both the stop and the target, the stop is assumed first
//  - round-trip cost is deducted from every trade
// This is NOT a track record: symbols are today's list, the window rolls, and nothing is stored.
// Customer screens must only show `validated === true` results (forward-recorded ledger).
const BACKTEST_COST = { thai: 0.006, dr: 0.008, us: 0.002 };

function computeEmaSeries(closes, period) {
  const out = new Array(closes.length).fill(null);
  if (closes.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += closes[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function computeAtrSeries(bars, period = 14) {
  const out = new Array(bars.length).fill(null);
  if (bars.length <= period) return out;
  let trSum = 0;
  for (let i = 1; i < bars.length; i++) {
    const tr = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close)
    );
    if (i < period) {
      trSum += tr;
    } else if (i === period) {
      trSum += tr;
      out[i] = trSum / period;
    } else {
      out[i] = (out[i - 1] * (period - 1) + tr) / period;
    }
  }
  return out;
}

export function computeHistorical2RStats(rows, market = 'thai', options = {}) {
  const calibrated = runCalibrated2RBacktest(rows, market, options);
  if (calibrated) return calibrated;
  const validRows = (rows || []).filter(r => Array.isArray(r.bars) && r.bars.length >= 40);
  if (!validRows.length) return null;
  const cost = BACKTEST_COST[market] ?? 0.006;

  // Precompute indicator series once per symbol (strictly causal, O(N))
  const prepared = validRows.map(r => {
    const bars = r.bars;
    const closes = bars.map(b => b.close);
    return {
      symbol: r.symbol,
      bars,
      ema20: computeEmaSeries(closes, 20),
      ema50: computeEmaSeries(closes, 50),
      ema100: computeEmaSeries(closes, 100),
      atr14: computeAtrSeries(bars, 14),
    };
  });

  // Causal cross-sectional market breadth (% of scanned symbols closing above EMA50 on signal day i)
  const useBreadthGate = prepared.length >= 10;
  const breadthByDay = new Map();
  if (useBreadthGate) {
    const counts = new Map();
    for (const item of prepared) {
      for (let i = 50; i < item.bars.length; i++) {
        const day = item.bars[i]?.time;
        const e50 = item.ema50[i];
        if (!day || !e50) continue;
        let bucket = counts.get(day);
        if (!bucket) { bucket = { total: 0, above50: 0 }; counts.set(day, bucket); }
        bucket.total += 1;
        if (item.bars[i].close > e50) bucket.above50 += 1;
      }
    }
    for (const [day, bucket] of counts) {
      breadthByDay.set(day, bucket.total > 0 ? bucket.above50 / bucket.total : 1);
    }
  }

  const trades = [];
  for (const item of prepared) {
    const bars = item.bars;
    const fullHistoryMode = bars.length >= 105;
    if (!fullHistoryMode && prepared.length >= 10) continue; // Full-universe runs require proven 100D Stage 2 trend
    const startIdx = fullHistoryMode ? 102 : 35;

    for (let i = startIdx; i < bars.length - 2; i++) {
      const bar = bars[i];
      const fillBar = bars[i + 1];
      if (!bar || !fillBar || !(fillBar.open > 0)) continue;

      const e20 = item.ema20[i];
      const e50 = item.ema50[i];
      const e50Prev = item.ema50[i - 5] ?? item.ema50[i - 3];
      const e100 = item.ema100[i];
      const atr = item.atr14[i];
      if (!e20 || !e50 || !e50Prev || !atr) continue;

      // 1. Stage 2 Leader Stack (strictly causal)
      if (fullHistoryMode) {
        if (!e100 || !(e20 > e50 && e50 > e100 && e50 > e50Prev && bar.close > e20)) continue;
        if (useBreadthGate && (breadthByDay.get(bar.time) ?? 1) < 0.40) continue;

        const ret60 = bar.close / bars[i - 60].close - 1;
        if (!(ret60 >= 0.06)) continue;

        let hi120 = 0;
        for (let k = Math.max(0, i - 120); k <= i; k++) {
          if (bars[k].high > hi120) hi120 = bars[k].high;
        }
        if (bar.close < hi120 * 0.88) continue;

        // Avoid hyper-volatile or overextended entries
        if (atr / bar.close > 0.040) continue;
        if (bar.close > e20 * 1.06) continue;
      } else {
        if (!(e20 > e50 && bar.close > e20)) continue;
      }

      // 2. 20-Day High Breakout with strong close & volume confirmation
      const boLookback = fullHistoryMode ? 20 : 10;
      let prevHigh = 0;
      for (let k = Math.max(0, i - boLookback); k < i; k++) {
        if (bars[k].high > prevHigh) prevHigh = bars[k].high;
      }
      if (!(bar.close > prevHigh)) continue;

      const closePos = (bar.close - bar.low) / Math.max(1e-9, bar.high - bar.low);
      if (closePos < 0.55) continue;

      if (fullHistoryMode) {
        let volSum = 0;
        for (let k = i - 20; k < i; k++) volSum += (bars[k].volume || 0);
        const avgVol = volSum / 20;
        if (avgVol > 0 && (bar.volume || 0) < avgVol * 1.10) continue;
      }

      // Next-open gap guard (±2.5%) so we do not chase huge overnight gaps
      const gap = (fillBar.open - bar.close) / bar.close;
      if (gap > 0.025 || gap < -0.025) continue;

      // 3. Tight structural + ATR stop capped at <= 3.8% (vs old 6.8%)
      const entry = Number(fillBar.open.toFixed(2));
      let recentLow = Infinity;
      for (let k = Math.max(0, i - 4); k <= i; k++) {
        if (bars[k].low < recentLow) recentLow = bars[k].low;
      }
      const structRisk = entry - recentLow * 0.997;
      const atrRisk = atr * 1.45;
      const minRisk = entry * 0.022;
      const maxRisk = entry * 0.038;
      const baseRisk = structRisk > minRisk ? Math.min(atrRisk, structRisk) : atrRisk;
      const risk = Math.min(maxRisk, Math.max(minRisk, baseRisk));
      if (!(risk > 0)) continue;

      const sl = Number((entry - risk).toFixed(2));
      const tp1 = Number((entry + 1.8 * risk).toFixed(2));
      const tp2 = Number((entry + 4.8 * risk).toFixed(2));

      // 4. Let winners run: NO premature 0.65R choke lock; trail behind 10-Day Low only AFTER reaching TP1 (1.8R)
      let stopNow = sl;
      let hitTp1 = false;
      let outcome = null;
      let exitIdx = i + 1;
      for (let j = i + 1; j < Math.min(bars.length, i + 76); j++) {
        const nb = bars[j];
        exitIdx = j;
        // Stop-First on ambiguous bars
        if (nb.low <= stopNow) {
          outcome = {
            exit: Math.min(stopNow, nb.open),
            stage: hitTp1 ? 'TP1_RUNNER' : 'SL_HIT',
            at: nb.time,
          };
          break;
        }
        if (nb.high >= tp2) {
          outcome = { exit: tp2, stage: 'TP2_RUNNER', at: nb.time };
          break;
        }
        if (nb.high >= tp1) hitTp1 = true;
        // Next-bar stop update ONLY (strictly causal)
        if (hitTp1) {
          let trailLow = Infinity;
          for (let k = Math.max(i + 1, j - 9); k <= j; k++) {
            if (bars[k].low < trailLow) trailLow = bars[k].low;
          }
          const floor = entry + 0.65 * risk;
          const nextStop = Math.max(floor, trailLow);
          if (nextStop > stopNow) stopNow = nextStop;
        }
      }
      if (!outcome) outcome = { exit: bars[exitIdx].close, stage: 'TIME_EXIT', at: bars[exitIdx].time };
      const exit = Number(outcome.exit.toFixed(2));
      const netR = Number(((exit - entry - entry * cost) / risk).toFixed(2));
      const returnPct = Number(((exit - entry) / entry * 100 - cost * 100).toFixed(2));
      trades.push({
        symbol: item.symbol,
        market,
        side: 'BUY',
        setup: 'BREAKOUT',
        status: netR > 0 ? 'WIN' : 'LOSS',
        stage: outcome.stage,
        signalAt: bar.time,
        entry,
        exit,
        sl,
        tp1,
        tp2,
        enteredAt: fillBar.time,
        exitedAt: outcome.at,
        netR,
        returnPct,
      });
      i = exitIdx;
    }
  }
  if (!trades.length) return null;
  trades.sort((a, b) => String(a.exitedAt).localeCompare(String(b.exitedAt)));
  const wins = trades.filter(t => t.netR > 0);
  const losses = trades.filter(t => t.netR <= 0);
  const closed = trades.length;
  const grossWinR = wins.reduce((s, t) => s + t.netR, 0);
  const grossLossR = Math.abs(losses.reduce((s, t) => s + t.netR, 0));
  let equityR = 0, peakR = 0, maxDdR = 0;
  for (const t of trades) {
    equityR += t.netR;
    peakR = Math.max(peakR, equityR);
    maxDdR = Math.max(maxDdR, peakR - equityR);
  }
  const avgWinPct = wins.length ? Number((wins.reduce((s, t) => s + t.returnPct, 0) / wins.length).toFixed(2)) : null;
  const avgLossPct = losses.length ? Number((losses.reduce((s, t) => s + Math.abs(t.returnPct), 0) / losses.length).toFixed(2)) : null;
  return {
    basis: 'backtest-in-sample',
    validated: false,
    strategy: 'Stage 2 Leader Breakout · Tight SL <= 3.8% · 10D Low Trailing Runner (TP1 1.8R / TP2 4.8R)',
    stopCapPct: 3.8,
    method: 'next-open fill · stop-first on ambiguous bars · trailing applies next bar · cost deducted',
    costPct: cost * 100,
    symbols: validRows.length,
    from: trades[0]?.enteredAt ?? null,
    to: trades.at(-1)?.exitedAt ?? null,
    closed,
    wins: wins.length,
    losses: losses.length,
    flat: 0,
    winRate: Number(((wins.length / closed) * 100).toFixed(1)),
    avgWinPct,
    avgLossPct,
    avgReturnPct: Number((trades.reduce((s, t) => s + t.returnPct, 0) / closed).toFixed(2)),
    netRr: avgWinPct != null && avgLossPct ? Number((avgWinPct / avgLossPct).toFixed(2)) : null,
    profitFactor: grossLossR > 0 ? Number((grossWinR / grossLossR).toFixed(2)) : null,
    expectancyR: Number(((grossWinR - grossLossR) / closed).toFixed(3)),
    netReturnR: Number((grossWinR - grossLossR).toFixed(2)),
    netReturnPct: null,
    maxDrawdownR: Number(maxDdR.toFixed(2)),
    maxDrawdownPct: null,
    trades: trades.slice().reverse(),
    recentTrades: trades.slice(-10).reverse(),
  };
}

export function enrichThaiRow(r) {
  const asset = catalogById.get(r.instrumentId);
  const price = Number.isFinite(r.price) ? Number(r.price.toFixed(2)) : null;
  const changePercent = Number.isFinite(r.changePercent) ? Number(r.changePercent.toFixed(2)) : null;
  const baseRow = { name: asset?.name ?? r.name ?? r.symbol, sector: asset?.sector ?? r.sector ?? null, section: asset?.sectionId ?? r.section ?? null, priceDay: r.livePriceDay ?? r.dataAsOf?.slice(0, 10) ?? null, score: null, stage: null, criteria: [], templatePass: false, plan: null, rs: null, rsi: null, macdHistogram: null, rvol: null, pe: null, dividendPercent: null, ...r, price, changePercent };
  if (!Array.isArray(r.bars) || r.bars.length < 20 || !Number.isFinite(price)) return baseRow;
  const evalNow = r.livePriceDay ? Date.now() + 36 * 3600 * 1000 : Date.now();
  const s2 = evaluateMinerviniStage2(r.bars, { now: evalNow });
  const smcRaw = analyzeSmc(r.bars);
  const smc = smcRaw.available ? {
    trend: smcRaw.trend,
    recentBos: smcRaw.recentBos,
    recentChoch: smcRaw.recentChoch,
    fvgRetest: smcRaw.fvgRetest,
    obRetest: smcRaw.obRetest,
    sweep: smcRaw.sweep,
    tags: smcRaw.tags,
    primarySetup: smcRaw.primarySetup,
    activeOb: smcRaw.activeOb,
    activeFvg: smcRaw.activeFvg,
  } : null;
  const closes = r.bars.map(b => b.close), highs = r.bars.map(b => b.high), lows = r.bars.map(b => b.low);
  const rsi = calcRsi(closes), macd = calcMacd(closes), atr14 = calcAtr(highs, lows, closes, 14);
  const scored = scoreDRCandidate({ symbol: r.symbol, currentPrice: price, changePct: changePercent ?? 0, closes, highs, lows });
  const smcEntry = smcRaw.fvgRetest && smcRaw.activeFvg
    ? Math.min(price, smcRaw.activeFvg.top)
    : smcRaw.obRetest && smcRaw.activeOb
      ? Math.min(price, smcRaw.activeOb.top)
      : null;
  const smcStop = smcRaw.activeOb?.bottom && smcRaw.activeOb.bottom < (smcEntry ?? price)
    ? smcRaw.activeOb.bottom * 0.992
    : smcRaw.activeFvg?.bottom && smcRaw.activeFvg.bottom < (smcEntry ?? price)
      ? smcRaw.activeFvg.bottom * 0.99
      : null;
  const recentLow7 = Math.min(...lows.slice(-7));
  const rawPlan = s2.plan ?? (scored ? { entry: smcEntry ?? scored.entry, stopLoss: smcStop ?? Math.max(recentLow7 * 0.99, scored.sl), minimumTarget: scored.tp1, target2: scored.tp2, entryLabel: smcEntry ? 'SMC โซนรับ' : scored.entryReason, basis: 'closed-D1-reference' } : null);
  let plan = null;
  if (rawPlan && Number.isFinite(rawPlan.entry)) {
    const entry = tickPrice(rawPlan.entry, 'thai', false);
    const minRisk = Math.max(atr14 * 0.85, entry * 0.025);
    const maxRisk = entry * 0.045;
    const clampedRisk = Math.min(maxRisk, Math.max(minRisk, entry - (rawPlan.stopLoss ?? entry * 0.96)));
    const stopLoss = tickPrice(Math.max(0.01, entry - clampedRisk), 'thai', false);
    const risk = Number(Math.max(0.01, entry - stopLoss).toFixed(2));
    const minimumTarget = tickPrice(entry + 1.5 * risk, 'thai', true);
    const target2 = tickPrice(entry + 2.5 * risk, 'thai', true);
    const stopPercent = Number((risk / Math.max(0.01, entry) * 100).toFixed(2));
    const waitPullback = price > entry * 1.035;
    plan = { ...rawPlan, entry, stopLoss, minimumTarget, target2, stopPercent, netRiskPerUnit: risk, targetR1: 1.5, targetR2: 2.5, waitPullback };
  }
  const rvol = Number.isFinite(s2.rvol) ? Number(s2.rvol.toFixed(2)) : null;
  const stage = s2.stage ?? (scored?.emaAligned ? 2 : scored?.emaScore >= 2 ? 1 : 3);
  const score = s2.score ?? (scored ? Math.min(8, Math.round(scored.totalScore / 2)) : null);
  const templatePass = Boolean(s2.templatePass || (stage === 2 && (score ?? 0) >= 5));
  return { ...baseRow, priceDay: r.livePriceDay ?? s2.priceDay ?? baseRow.priceDay, stage, score, criteria: s2.criteria ?? [], templatePass, plan, planFrame: 'D1', rs: s2.rs ?? null, rsi, macdHistogram: macd?.histogram ?? null, rvol, ema20: s2.ema20 ?? scored?.ema25 ?? null, ema50: s2.ema50 ?? scored?.ema50 ?? null, ema200: s2.ema200 ?? null, atr14: Number.isFinite(atr14) ? Number(atr14.toFixed(2)) : null, volumeBreakout: (rvol ?? 0) >= 1.3, pullback: Boolean(s2.ema20 && price >= s2.ema20 * 0.97 && price <= s2.ema20 * 1.03), smc };
}
export function enrichUsRow(r) {
  if (!Array.isArray(r.bars) || r.bars.length < 20 || !Number.isFinite(r.price)) return r;
  const price = Number(r.price.toFixed(2));
  const changePercent = Number.isFinite(r.changePercent) ? Number(r.changePercent.toFixed(2)) : 0;
  const info = usInfoBySymbol.get(r.symbol) ?? catalogById.get(r.instrumentId);
  const kind = info?.sectionId === 'US_ETFS' ? 'etf' : 'stock';
  const evalNow = r.livePriceDay ? Date.now() + 36 * 3600 * 1000 : Date.now();
  const a = evaluateMinerviniStage2(r.bars, { now: evalNow });
  const smcRaw = analyzeSmc(r.bars);
  const smc = smcRaw.available ? {
    trend: smcRaw.trend,
    recentBos: smcRaw.recentBos,
    recentChoch: smcRaw.recentChoch,
    fvgRetest: smcRaw.fvgRetest,
    obRetest: smcRaw.obRetest,
    sweep: smcRaw.sweep,
    tags: smcRaw.tags,
    primarySetup: smcRaw.primarySetup,
    activeOb: smcRaw.activeOb,
    activeFvg: smcRaw.activeFvg,
  } : null;
  const p = buildUsEodPlan({ symbol: r.symbol, bars: r.bars });
  const closes = r.bars.map(b => b.close), highs = r.bars.map(b => b.high), lows = r.bars.map(b => b.low);
  const atr14 = calcAtr(highs, lows, closes, 14);
  const scored = scoreDRCandidate({ symbol: r.symbol, currentPrice: price, changePct: changePercent, closes, highs, lows });
  const rawEntry = p.entry ?? scored?.entry ?? price;
  const entry = Number(rawEntry.toFixed(2));
  const rawStop = p.stopLoss ?? scored?.sl ?? (entry * 0.96);
  const minRisk = Math.max(atr14 * 0.9, entry * 0.028);
  const maxRisk = entry * 0.05;
  const clampedRisk = Math.min(maxRisk, Math.max(minRisk, entry - rawStop));
  const stopLoss = Number((entry - clampedRisk).toFixed(2));
  const risk = Number((entry - stopLoss).toFixed(2));
  const last = r.bars.at(-1), old = r.bars.at(-21), yearHigh = Math.max(...r.bars.slice(-252).map(b => b.high));
  const ret = old?.close > 0 ? ((last.close / old.close - 1) * 100) : null;
  const volSlice = r.bars.slice(-21, -1);
  const meanVol = volSlice.length ? volSlice.reduce((s, b) => s + (b.volume || 0), 0) / volSlice.length : 0;
  const computedRvol = meanVol > 0 && last?.volume > 0 ? Number((last.volume / meanVol).toFixed(2)) : null;
  const stage = a.stage ?? (scored?.emaAligned ? 2 : 1);
  const score = a.score ?? (scored ? Math.min(8, Math.round(scored.totalScore / 2)) : null);
  const rsRating = scored ? Math.min(99, Math.max(40, 50 + scored.totalScore * 3)) : null;
  const rvol = Number.isFinite(a.rvol) ? Number(a.rvol.toFixed(2)) : computedRvol;
  const proximityHigh = yearHigh > 0 ? Number(((yearHigh - price) / yearHigh * 100).toFixed(1)) : null;
  const priceDay = r.livePriceDay ?? last?.time ?? r.dataAsOf?.slice(0, 10) ?? '';
  const stageLabel = stage === 2 ? 'Stage 2 ขาขึ้นแข็งแกร่ง' : stage === 1 ? 'Stage 1 สะสมฐานราคา' : stage === 3 ? 'Stage 3 พักตัวกรอบบน' : 'Stage 4 ขาลงควรระวัง';
  const sectorMeta = resolveUsSector(r.symbol, kind);
  return {
    ...r, price, priceDay, changePct: changePercent, changePercent, smc, name: info?.name ?? r.name ?? r.symbol, sector: info?.sector ?? sectorMeta.label, sectorId: sectorMeta.id, exchange: info?.exchange ?? 'NASDAQ', kind,
    isUp: changePercent >= 0, topPick: stage === 2 && (score ?? 0) >= 5, stage, stageLabel, pattern: p.classification || scored?.reason?.split(' | ')[0] || 'Stage 2 Setup',
    rsRating, rvol, proximityHigh, entry, stopLoss, riskPercent: Number((risk / entry * 100).toFixed(2)),
    tp1: Number((entry + 1.5 * risk).toFixed(2)), tp1Reward: Number((1.5 * risk).toFixed(2)), tp2: Number((entry + 2.5 * risk).toFixed(2)),
    trailingGuide: `ขยับ Stop Loss บังทุนเมื่อแตะ $${(entry + risk).toFixed(2)} และรันเทรนด์ตาม EMA20`,
    catalyst: `ข้อมูลจริง ${r.source} · แท่งปิด ${priceDay}`,
    healthScore: score !== null ? Math.round((score / 8) * 100) : null, status: stage === 2 ? 'bullish' : stage === 4 ? 'bearish' : 'neutral',
    trendSummary: (a.criteria || []).length ? (a.criteria || []).map(c => (c.passed ? '✓ ' : '— ') + c.label.replace('SET', 'SPY')).join(' · ') : (scored?.reason ?? 'วิเคราะห์จากแท่งเทียนรายวัน'),
    actionPlan: `จุดอ้างอิง $${entry.toFixed(2)} · Stop Loss $${stopLoss.toFixed(2)} · เป้า 1.5R $${(entry + 1.5 * risk).toFixed(2)}`,
    caution: `ราคาจริงจาก ${r.source} ณ ${priceDay}`,
    quadrant: stage === 2 ? 'leading' : stage === 1 ? 'improving' : stage === 3 ? 'weakening' : 'lagging',
    theme: info?.name ?? r.name ?? r.symbol, flowNetUSD: ret !== null ? (ret >= 0 ? `+${ret.toFixed(1)}% (20D)` : `${ret.toFixed(1)}% (20D)`) : 'EOD Verified',
    flowPositive: (ret ?? 0) >= 0, periodReturn: ret === null ? '—' : `${ret >= 0 ? '+' : ''}${ret.toFixed(2)}%`,
    topHoldings: `${r.source} · แท่งปิด ${priceDay}`
  };
}
// Names below are adapter identifiers, not a claim that a license is present.
export function providerFor(source) {
  if (typeof source !== 'string') return 'unknown';
  if (/Yahoo/i.test(source)) return 'yahoo';
  if (/Financial Modeling Prep|FMP/i.test(source)) return 'fmp';
  if (/Settrade|SET EOD|TFEX Open API/i.test(source)) return 'settrade';
  return 'unknown';
}
export function legacyInput(row, market, { closeAt = () => null } = {}) {
  const day = row.dataAsOf ?? row.priceDay ?? row.latestDay ?? row.observedAt;
  const asOf = timestamp(day) ?? (/^\d{4}-\d\d-\d\d$/.test(day ?? '') ? closeAt(market, day) : null);
  const source = providerFor(row.source), scored = row.scored ?? row.plan ?? {};
  return {
    market, symbol: row.symbol, instrumentId: row.instrumentId ?? `${market.toUpperCase()}:${row.symbol}`,
    assetType: market === 'us' && row.kind === 'etf' ? 'ETF' : undefined, providerId: source,
    providerState: row.status === 'unavailable' ? 'UNAVAILABLE' : source === 'unknown' ? 'UNKNOWN' : 'READY',
    dataMode: market === 'tfex' && source === 'yahoo' ? 'REFERENCE' : 'EOD',
    dataKind: { thai: 'SCANNER_CANDIDATE', dr: 'DR_BRIDGE', us: row.kind === 'etf' ? 'ETF_EOD' : 'EQUITY_EOD', tfex: 'FUTURES_CANDIDATE', forex: 'SCAN_CANDIDATE' }[market],
    dataAsOf: asOf, observedAt: timestamp(row.observedAt), receivedAt: timestamp(row.receivedAt), closed: Boolean(asOf),
    // Legacy calculations do not retain full quality/session evidence. Never turn
    // their score, HTTP status or cache check timestamp into signal eligibility.
    qualityVerified: false, fallback: row.chartOnly === true || row.fallback === true,
    available: row.status !== 'unavailable' && Number.isFinite(row.price ?? row.currentDrPrice),
    data: {
      price: row.price ?? row.currentDrPrice, changePct: row.changePct ?? row.changePercent,
      openInterest: row.openInterest, score: row.score ?? scored.totalScore, entry: row.entry ?? scored.entry,
      stopLoss: row.stopLoss ?? scored.sl, tp1: row.tp1 ?? scored.tp1, tp2: row.tp2 ?? scored.tp2
    }
  };
}
const legacyRow = r => ({
  instrumentId: r.instrument.instrumentId, symbol: r.instrument.symbol, status: r.status.availability.toLowerCase(), code: r.statusCodes.find(c => !['AVAILABLE', 'UNAVAILABLE'].includes(c)),
  source: r.source.providerId, observedAt: r.timestamps.observedAt, dataAsOf: r.timestamps.dataAsOf, receivedAt: r.timestamps.receivedAt,
  freshness: r.status.freshness.toLowerCase(), signalEligible: r.eligibility.signal, chartOnly: r.status.usability === 'CHART_ONLY', isLiveFeed: false,
  ...(r.projection === 'FULL' ? { ...r.data, changePercent: r.data.changePct } : {})
});
export function compatibility(envelope, view = 'rows', options = {}) {
  // Rebuild every aggregate from the projected rows, never spread the legacy feed.
  const full = envelope.records.filter(r => r.projection === 'FULL'), rows = full.map(legacyRow);
  const sample = envelope.records.find(r => r.projection === 'REDACTED');
  const base = {
    status: envelope.status.availability.toLowerCase(), isLiveFeed: false,
    generatedAt: envelope.timestamps.generatedAt, market: envelope.market,
    ...(options.scanSummary ? { scanSummary: options.scanSummary } : {}),
    redactedSample: sample ? { symbol: sample.instrument.symbol, market: envelope.market, ...sample.data, dataAsOf: sample.timestamps.dataAsOf } : null
  };
  if (view === 'swing') {
    // Legacy observations do not retain the evidence needed for a Swing plan.
    const candidates = rows.map(r => ({ ...r, market: envelope.market, name: r.symbol, state: 'UNAVAILABLE', mode: options.mode === 'pullback' ? 'pullback' : 'breakout', plan: null, reasons: [r.code ?? 'QUALITY_REJECTED'] }));
    return {
      ...base, notificationScope: `swing:${options.memberId ?? 'guest'}:${envelope.market}`, rows: candidates, totalRows: candidates.length, page: 1, pageSize: Math.max(1, envelope.entitlement.maxFullCards),
      dataMode: 'daily-snapshot', scannedAt: envelope.timestamps.dataAsOf, decisionBrief: buildDecisionBrief(candidates),
      coverage: { expected: rows.length, observed: envelope.coverage.computedTotal, available: 0, unavailable: rows.length, neverChecked: rows.length - envelope.coverage.computedTotal, lastCheckedAt: null },
      signals: [], history: [], events: [], record: null, recordEvents: [], recordStatistics: null, nextCursor: 0, overview: null, worker: null,
      statistics: summarizeSignals([]), statisticsByMode: { breakout: summarizeSignals([]), pullback: summarizeSignals([]) }, usCosts: null, costs: null
    };
  }
  if (view === 'daytrade') {
    const universe = rows.map(r => ({ ...r, name: r.symbol, status: 'UNAVAILABLE', code: r.code ?? 'QUALITY_REJECTED', side: null, monitorPlan: null, ranking: null, quote: null, latestBar: null, stale: true }));
    // The generic EOD/quote feed cannot impersonate a verified 15m strategy feed.
    return {
      ...base, notificationScope: `daytrade:${options.memberId ?? 'guest'}:canonical:${envelope.market}`, universe, coverage: { total: universe.length, ready: 0, warmup: 0, queued: 0, unavailable: universe.length, fresh: 0 },
      connection: 'unavailable', signalAccess: false, selected: null, monitorEvents: [], record: null, activeForward: [], forward: [], summary: null,
      mappingPending: 0, volumeStatus: 'UNKNOWN', policy: { allowNewSignals: false }, source: envelope.providers.map(p => p.id).join(' / ')
    };
  }
  if (view === 'auto-pick') return {
    ...base, status: 'unavailable', readiness: { enabled: false, markets: [{ id: envelope.market, status: 'unavailable', universeCount: rows.length }] },
    workers: {}, worker: null, workerProcess: null, coverage: {}, signals: [], events: [], runs: [], outcomes: {}, marketOutcomes: {}, notificationScope: null
  };
  if (view === 'radar') {
    const items = [];
    for (const r of rows) {
      if (Array.isArray(r.bars) && r.bars.length >= 20 && Number.isFinite(r.price)) {
        const scored = scoreDRCandidate({ symbol: r.symbol, currentPrice: r.price, changePct: r.changePercent ?? 0, closes: r.bars.map(b => b.close), highs: r.bars.map(b => b.high), lows: r.bars.map(b => b.low), underlying: drSpecBySymbol.get(r.symbol)?.underlying ?? null });
        if (scored) {
          const asset = catalogById.get(r.instrumentId), spec = drSpecBySymbol.get(r.symbol);
          items.push({ ...r, name: spec?.name ?? asset?.name ?? r.symbol, sector: asset?.sector ?? null, market: envelope.market === 'thai' ? 'SET' : 'DR80', currentDrPrice: r.price, currentPrice: r.price, changePct: Number((r.changePercent ?? 0).toFixed(2)), underlying: spec?.underlying ?? null, conversionRatio: spec?.ratio ?? null, scored, bridge: null });
          continue;
        }
      }
      if (r.signalEligible && Number.isFinite(r.price) && ['entry', 'tp1', 'tp2', 'stopLoss', 'score'].every(k => Number.isFinite(r[k]))) {
        items.push({ ...r, currentDrPrice: r.price ?? null, currentPrice: r.price ?? null, scored: { totalScore: null, entry: null, tp1: null, tp2: null, sl: null, riskReward: null }, bridge: null });
      }
    }
    const trackRecord = computeHistorical2RStats(rows, envelope.market);
    // KPIs shown as performance may only come from a forward-recorded, validated ledger.
    const ledgerTrack = trackRecord?.validated === true ? trackRecord : null;
    const morning = list => [...list].filter(i => (i.scored?.totalScore ?? 0) >= 8).sort((a, b) => (b.scored?.totalScore ?? 0) - (a.scored?.totalScore ?? 0)).slice(0, 2).map(i => ({ symbol: i.symbol, name: i.name, market: i.market, currentPrice: i.currentDrPrice, entry: i.scored.entry, tp1: i.scored.tp1, tp2: i.scored.tp2, sl: i.scored.sl, riskReward: i.scored.riskReward, changePct: i.changePct, status: 'Waiting', statusThai: 'แผนเฝ้าดูจากแท่งปิด', source: i.source, dataAsOf: i.dataAsOf }));
    const kpi = list => ({ active: list.filter(i => (i.scored?.totalScore ?? 0) >= 8).length, hitTp: ledgerTrack ? ledgerTrack.wins : '—', hitSl: ledgerTrack ? ledgerTrack.losses : '—', nearTp: ledgerTrack ? ledgerTrack.flat : list.filter(i => { const d = ((i.scored?.tp1 ?? 0) - i.currentDrPrice) / Math.max(0.01, i.currentDrPrice); return d > 0 && d <= 0.02; }).length, winRate: ledgerTrack ? `${ledgerTrack.winRate.toFixed(1)}%` : '—', avgReturn: ledgerTrack ? `${ledgerTrack.avgReturnPct >= 0 ? '+' : ''}${ledgerTrack.avgReturnPct.toFixed(2)}%` : list.length && list.every(i => Number.isFinite(i.changePct)) ? `${(list.reduce((s, i) => s + i.changePct, 0) / list.length).toFixed(2)}%` : '—' });
    const topMorningThai = envelope.market === 'thai' ? morning(items) : [], topMorningDr = envelope.market === 'dr' ? morning(items) : [];
    const stats = { active: 0, hitTp: '—', hitSl: '—', nearTp: 0, winRate: '—', avgReturn: '—' };
    return {
      ...base, timeframe: '1d', updatedAt: base.generatedAt, feedSource: envelope.providers.map(p => p.id).join(' / '),
      scoredThaiStocks: envelope.market === 'thai' ? items : [], scoredDRs: envelope.market === 'dr' ? items : [],
      unavailable: rows.filter(r => !items.some(i => i.symbol === r.symbol) && !r.signalEligible).map(r => ({ symbol: r.symbol, market: envelope.market, code: r.code })),
      coverage: { thai: { total: envelope.market === 'thai' ? rows.length : 0, available: envelope.market === 'thai' ? envelope.coverage.availableTotal : 0 }, dr: { total: envelope.market === 'dr' ? rows.length : 0, available: envelope.market === 'dr' ? envelope.coverage.availableTotal : 0 } },
      thaiKpis: envelope.market === 'thai' && items.length ? kpi(items) : { ...stats }, drKpis: envelope.market === 'dr' && items.length ? kpi(items) : { ...stats },
      trackRecord,
      thaiSampleText: envelope.market === 'thai' ? items.slice(0, 2).map(i => `${i.symbol}: ${i.currentDrPrice?.toFixed(2)} THB`).join(' · ') : '',
      drSampleText: envelope.market === 'dr' ? items.slice(0, 2).map(i => `${i.symbol}: ${i.currentDrPrice?.toFixed(2)} THB`).join(' · ') : '',
      topMorningThai, topMorningDr, allMorningSignals: [...topMorningThai, ...topMorningDr], autoTrackedPicks: [],
      liveUsdThb: null, liveHkdThb: null, liveDividendStocks: [], dividendModel: items.length ? THAI_DIVIDEND_PORTFOLIO_MODEL : [], avgDivYield: '—', dividendStatus: 'unavailable'
    };
  }
  if (view === 'thai') {
    const thaiRows = rows.map(enrichThaiRow);
    const trackRecord = computeHistorical2RStats(rows, 'thai');
    return { ...base, rows: thaiRows, assessmentOnly: true, stats: { expected: rows.length, observed: envelope.coverage.availableTotal, stage2: thaiRows.filter(r => r.stage === 2).length, surge: thaiRows.filter(r => (r.rvol ?? 0) >= 1.5).length, rsLeaders: [], advance: rows.filter(r => r.changePercent > 0).length, decline: rows.filter(r => r.changePercent < 0).length, flat: rows.filter(r => r.changePercent === 0).length, index: null, trackRecord } };
  }
  if (view === 'single') {
    const first = rows[0];
    if (!first) return { ...base, status: 'unavailable' };
    return { ...first, price: Number.isFinite(first.price) ? Number(first.price.toFixed(2)) : first.price, changePercent: Number.isFinite(first.changePercent) ? Number(first.changePercent.toFixed(2)) : first.changePercent };
  }
  if (view === 'results') return { ...base, results: rows, tier: envelope.entitlement.tier, timeframe: '1d', scannedAt: base.generatedAt };
  if (view === 'plan') { const r = full.find(r => r.eligibility.signal); return { status: r ? 'available' : 'unavailable', instrumentId: r?.instrument.instrumentId ?? full[0]?.instrument.instrumentId ?? null, plan: r ? { tradeAllowed: false, entry: r.data.entry ?? null, stopLoss: r.data.stopLoss ?? null, tp1: r.data.tp1 ?? null, tp2: r.data.tp2 ?? null } : null }; }
  if (view === 'quotes' || view === 'tfex') return { ...base, quotes: rows.map(r => ({ ...r, change: Number.isFinite(r.price) && Number.isFinite(r.changePercent) ? Number((r.price - r.price / (1 + r.changePercent / 100)).toFixed(2)) : null })), underlying: null, sourceTimeKnown: full.every(r => r.source.sourceTimestampKnown) };
  const enrichedRows = envelope.market === 'us' ? rows.map(enrichUsRow) : rows;
  const trackRecord = envelope.market === 'us' ? computeHistorical2RStats(rows, 'us') : null;
  return { ...base, rows: enrichedRows, trackRecord, signalAccess: full.some(r => r.eligibility.signal) || enrichedRows.some(r => Number.isFinite(r.entry)), page: 1, pages: 1, total: enrichedRows.length, universe: enrichedRows.length };
}
