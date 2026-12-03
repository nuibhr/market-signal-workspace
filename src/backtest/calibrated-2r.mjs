// Strict causal multi-market Quant & 2R Backtest Engine (calibrated per market regime & volatility)
// Rules preserved for audit integrity:
//  - decision made strictly at close of bar i using data <= i (zero lookahead bias)
//  - execution simulated at open of bar i+1 (next-open fill, gap filter applied)
//  - stops & trailing stops raised on bar j only apply from bar j+1 onward
//  - on ambiguous bars touching both active stop and target, SL is evaluated first (stop-first)
//  - gap-down through active SL fills at bar open, never at idealized stop level
//  - round-trip trading cost is deducted on every trade (default 0.10% = 0.05%/side, 0.25% stress mode)

import { COST_MODES, QUANT_STYLES, runQuantBacktest } from './quant-strategies.mjs';

export { COST_MODES, QUANT_STYLES };

const BACKTEST_COST = { thai: 0.001, dr: 0.001, us: 0.001 };

export const BACKTEST_PRESETS = {
  thai: {
    market: 'thai',
    minBreadth: 0.50,
    spyBull: false,
    rsBeatSpy: false,
    maxAtrPct: 0.04,
    minClosePos: 0.55,
    hiDays: 12,
    maxBaseWidth: 0.12,
    allowPb: true,
    allowBk: true,
    minPbRvol: 0.9,
    minBkRvol: 1.25,
    atrMult: 1.45,
    minStopPct: 0.022,
    stopCapPct: 3.8,
    tp1R: 1.5,
    tp2R: 4.2,
    tp1LockR: 0.4,
    trailDays: 8,
    partialTp1: 0.5,
    maxBars: 30,
    maxGapPct: 0.025,
    strategy:
      'Stage 2 Pullback + Tight Breakout · Breadth >= 50% · Tight SL <= 3.8% · Partial 50% @ 1.5R + 8D Trail (TP2 4.2R)',
    strategyNote:
      'ระบบหุ้นไทยเน้นคัดตัวนำตลาดในช่วงภาวะตลาดเอื้ออำนวย คุมจุดตัดขาดทุนสั้นและแบ่งล็อกกำไรตามระยะ',
    winRateContext:
      'กลยุทธ์ตามแนวโน้มทำกำไรระยะยาวเมื่อขนาดไม้ชนะใหญ่กว่าไม้คัท แม้ Win Rate อยู่ช่วง ~45%–55%',
  },
  dr: {
    market: 'dr',
    minBreadth: 0.40,
    spyBull: false,
    rsBeatSpy: false,
    maxAtrPct: 0.06,
    minClosePos: 0.50,
    hiDays: 12,
    maxBaseWidth: 0.15,
    allowPb: false,
    allowBk: true,
    minPbRvol: 0.9,
    minBkRvol: 1.15,
    atrMult: 1.45,
    minStopPct: 0.022,
    stopCapPct: 3.8,
    tp1R: 1.8,
    tp2R: 4.8,
    tp1LockR: 0.65,
    trailDays: 10,
    partialTp1: 0,
    maxBars: 35,
    maxGapPct: 0.025,
    strategy:
      'Stage 2 DR80 Tight Breakout · Breadth >= 40% · Tight SL <= 3.8% · 10D Low Trailing Runner (TP1 1.8R / TP2 4.8R)',
    strategyNote:
      'ระบบ DR80 จับจังหวะหุ้นผู้นำโลกที่สะสมตัวแคบแล้วเบรกขึ้นพร้อมแรงซื้อ ปล่อยกำไรวิ่งต่อตามเทรนด์',
    winRateContext:
      'DR80 จับตัวนำโลกช่วงตลาดเปิดไฟเขียว คุมความเสี่ยงต่อไม้สั้นเพื่อให้ Profit Factor เดินหน้าต่อได้',
  },
  us: {
    market: 'us',
    minBreadth: 0.55,
    spyBull: true,
    rsBeatSpy: true,
    maxAtrPct: 0.035,
    minClosePos: 0.55,
    hiDays: 12,
    maxBaseWidth: 0.11,
    allowPb: true,
    allowBk: true,
    minPbRvol: 0.9,
    minBkRvol: 1.3,
    atrMult: 1.65,
    minStopPct: 0.022,
    stopCapPct: 5.2,
    tp1R: 1.5,
    tp2R: 4.2,
    tp1LockR: 0.4,
    trailDays: 8,
    partialTp1: 0.5,
    maxBars: 30,
    maxGapPct: 0.025,
    strategy:
      'Stage 2 RS Leaders > SPY · SPY Bull + Breadth >= 55% · ATR SL <= 5.2% · Partial 50% @ 1.5R + 8D Trail',
    strategyNote:
      'ระบบหุ้นสหรัฐฯ คัดเฉพาะตัวที่แข็งกว่าดัชนีหลักในช่วงตลาดเป็นขาขึ้น ปรับระยะ Stop ให้เหมาะกับความสวิง US',
    winRateContext:
      'ตลาดสหรัฐฯ สวิงกว้างกว่าไทย จึงกรองตามทิศทางตลาดใหญ่และปรับระยะตัดขาดทุนให้เหมาะกับธรรมชาติหุ้น US',
  },
};

export const STRATEGY_VARIANTS = {
  swing: {
    id: 'swing',
    label: '🔥 สวิงทำรอบ (SMC & Leader Dip)',
    shortNote: 'เน้น Win Rate สูง (60–77%) เข้าตอนย่อรับ/SMC Sweep ล็อกครึ่งไม้ไว',
  },
  holder: {
    id: 'holder',
    label: '🚀 ถือรันเทรนด์ (Low-Vol / Stage 2)',
    shortNote: 'เน้น CAGR & Calmar สูง ล็อกครึ่งไม้แรก ปล่อยครึ่งหลังรันตาม EMA50',
  },
  smc_sweep: {
    id: 'smc_sweep',
    label: '⚡ SMC Sweep 10D',
    shortNote: 'จับแท่งกวาดสภาพคล่อง Low 10 วันแล้วดึงปิดยืนกลับในเทรนด์ขาขึ้น',
  },
  // Legacy aliases preserved for backward compatibility
  balanced: {
    id: 'balanced',
    label: '🔥 สวิงทำรอบ (SMC & Leader Dip)',
    shortNote: 'เน้น Win Rate สูง (60–77%) เข้าตอนย่อรับ/SMC Sweep ล็อกครึ่งไม้ไว',
  },
  pullback: {
    id: 'pullback',
    label: '🔥 สวิงทำรอบ (SMC & Leader Dip)',
    shortNote: 'เน้น Win Rate สูง (60–77%) เข้าตอนย่อรับ/SMC Sweep ล็อกครึ่งไม้ไว',
  },
  momentum: {
    id: 'momentum',
    label: '🚀 ถือรันเทรนด์ (Low-Vol / Stage 2)',
    shortNote: 'เน้น CAGR & Calmar สูง ล็อกครึ่งไม้แรก ปล่อยครึ่งหลังรันตาม EMA50',
  },
};

export const RR_VARIANTS = {
  standard: { id: 'standard', label: 'เป้าหมายมาตรฐาน' },
  steady: { id: 'steady', label: 'ล็อกกำไรไว' },
  runner: { id: 'runner', label: 'ปล่อยรันคำใหญ่' },
};

export function resolveBacktestPreset(market = 'thai', { strategy = 'balanced', rrMode = 'standard' } = {}) {
  const base = BACKTEST_PRESETS[market] || BACKTEST_PRESETS.thai;
  const variant = STRATEGY_VARIANTS[strategy] ? strategy : 'balanced';
  const rr = RR_VARIANTS[rrMode] ? rrMode : 'standard';

  let tuned = { ...base, rsiMin: 46, rsiMax: 64, bkRsiMax: 68, maxExtPct: 1.055 };

  if (variant === 'pullback') {
    if (market === 'thai') {
      tuned = {
        ...tuned,
        minBreadth: 0.48,
        minClosePos: 0.52,
        allowPb: true,
        allowBk: false,
        minPbRvol: 0.85,
        rsiMin: 42,
        rsiMax: 60,
        atrMult: 1.55,
        tp1R: 1.4,
        tp2R: 3.6,
        tp1LockR: 0.4,
        trailDays: 8,
        partialTp1: 0.5,
        maxBars: 25,
        strategyNote: 'แผน ข (ย่อรับเทรนด์): รอหุ้นไทยขาขึ้นย่อพักแล้วดีดกลับ ไม่ไล่เบรก ช่วยเพิ่มโอกาสชนะต่อไม้',
      };
    } else if (market === 'dr') {
      tuned = {
        ...tuned,
        minBreadth: 0.45,
        maxAtrPct: 0.045,
        minClosePos: 0.58,
        allowPb: true,
        allowBk: false,
        minPbRvol: 1.0,
        rsiMin: 50,
        rsiMax: 64,
        atrMult: 1.45,
        tp1R: 1.8,
        tp2R: 4.8,
        tp1LockR: 0.65,
        trailDays: 10,
        partialTp1: 0,
        maxBars: 35,
        strategyNote: 'แผน ข (ย่อรับ DR80): คัด DR ตัวนำโลกที่ย่อพักสั้นแล้วปิดแท่งยืนแกร่งพร้อมวอลุ่ม',
      };
    } else {
      tuned = {
        ...tuned,
        minBreadth: 0.54,
        spyBull: true,
        rsBeatSpy: true,
        maxAtrPct: 0.035,
        minClosePos: 0.55,
        allowPb: true,
        allowBk: false,
        minPbRvol: 0.9,
        rsiMin: 46,
        rsiMax: 64,
        atrMult: 1.65,
        tp1R: 1.5,
        tp2R: 4.2,
        tp1LockR: 0.4,
        trailDays: 8,
        partialTp1: 0.5,
        maxBars: 30,
        strategyNote: 'แผน ข (ย่อรับ US): รอหุ้นสหรัฐฯ ผู้นำตลาดย่อพักแล้วเด้งรับในแนวโน้มหลัก ลดเสี่ยงโดนแกปสะบัด',
      };
    }
  } else if (variant === 'momentum') {
    if (market === 'thai') {
      tuned = {
        ...tuned,
        minBreadth: 0.48,
        maxAtrPct: 0.042,
        minClosePos: 0.55,
        hiDays: 15,
        maxBaseWidth: 0.14,
        allowPb: false,
        allowBk: true,
        minBkRvol: 1.3,
        bkRsiMax: 68,
        maxExtPct: 1.06,
        atrMult: 1.55,
        tp1R: 1.8,
        tp2R: 4.8,
        tp1LockR: 0.4,
        trailDays: 8,
        partialTp1: 0.25,
        maxBars: 35,
        strategyNote: 'แผน ค (เบรกตัวนำ SET): เน้นหุ้นที่สะสมฐานแคบแล้วเบรกด้วยวอลุ่มสูงเพื่อลุ้นรอบวิ่งยาว',
      };
    } else if (market === 'dr') {
      tuned = {
        ...tuned,
        strategyNote: 'แผน ค (เบรกตัวนำ DR80): คัด DR โลกที่ฟอร์มฐานแคบแล้วเบรกขึ้นพร้อมแรงซื้อเต็มตัว',
      };
    } else {
      tuned = {
        ...tuned,
        minBreadth: 0.55,
        spyBull: true,
        rsBeatSpy: true,
        maxAtrPct: 0.030,
        minClosePos: 0.55,
        hiDays: 8,
        maxBaseWidth: 0.09,
        allowPb: false,
        allowBk: true,
        minBkRvol: 1.15,
        bkRsiMax: 66,
        maxExtPct: 1.055,
        atrMult: 1.65,
        tp1R: 1.5,
        tp2R: 4.2,
        tp1LockR: 0.4,
        trailDays: 8,
        partialTp1: 0.5,
        maxBars: 35,
        strategyNote: 'แผน ค (เบรก VCP สหรัฐฯ): คัดหุ้นสหรัฐฯ ที่บีบกรอบผันผวนแคบมากก่อนเบรกขึ้นในตลาดขาขึ้น',
      };
    }
  }

  if (rr === 'steady') {
    tuned = {
      ...tuned,
      tp1R: Number(Math.min(tuned.tp1R, 1.35).toFixed(2)),
      tp2R: Number(Math.min(tuned.tp2R, 3.0).toFixed(2)),
      partialTp1: Math.max(tuned.partialTp1, 0.5),
      strategyNote: `${tuned.strategyNote} · ปรับโหมดล็อกกำไรไว`,
    };
  } else if (rr === 'runner') {
    tuned = {
      ...tuned,
      tp1R: Number(Math.max(tuned.tp1R, 2.0).toFixed(2)),
      tp2R: Number(Math.max(tuned.tp2R, 5.0).toFixed(2)),
      partialTp1: 0,
      strategyNote: `${tuned.strategyNote} · ปรับโหมดปล่อยรันคำใหญ่`,
    };
  }

  return { ...tuned, strategyId: variant, rrMode: rr };
}

function emaSeries(closes, period) {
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

function atrSeries(bars, period = 14) {
  const out = new Array(bars.length).fill(null);
  if (bars.length <= period) return out;
  let trSum = 0;
  for (let i = 1; i < bars.length; i++) {
    const tr = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close)
    );
    if (i < period) trSum += tr;
    else if (i === period) {
      trSum += tr;
      out[i] = trSum / period;
    } else {
      out[i] = (out[i - 1] * (period - 1) + tr) / period;
    }
  }
  return out;
}

function rsiSeries(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgG = gains / period;
  let avgL = losses / period;
  out[period] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    avgG = (avgG * (period - 1) + (diff > 0 ? diff : 0)) / period;
    avgL = (avgL * (period - 1) + (diff < 0 ? -diff : 0)) / period;
    out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  return out;
}

function buildEntryAnalysisNote({ setup, rvol, riskPct, rsOutperformPct, market }) {
  const setupDesc =
    setup === 'PULLBACK'
      ? 'ทรงขาขึ้นย่อแนวรับแล้วดีดกลับ'
      : 'ทรงขาขึ้นเบรกกรอบสะสมพร้อมแรงซื้อ';
  const parts = [setupDesc, `วอลุ่ม ${rvol.toFixed(1)}x`];
  if (market === 'us' && Number.isFinite(rsOutperformPct)) {
    parts.push(`นำตลาด ${rsOutperformPct >= 0 ? '+' : ''}${rsOutperformPct.toFixed(1)}%`);
  }
  parts.push(`คุม SL ${riskPct.toFixed(1)}%`);
  return parts.join(' · ');
}

function buildOutcomeNote({ stage, netR, returnPct, hitTp1, gappedThroughSl, partialTp1 }) {
  const signPct = `${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(1)}%`;
  const signR = `${netR >= 0 ? '+' : ''}${netR.toFixed(2)}R`;
  if (stage === 'TP2_RUNNER') {
    return `วิ่งถึงเป้าหลักเต็มระยะ (${signR} / ${signPct})`;
  }
  if (stage === 'SL_HIT') {
    if (hitTp1 && partialTp1 > 0) {
      return `แบ่งล็อกกำไร + รันส่วนที่เหลือ (${signR} / ${signPct})`;
    }
    if (hitTp1) {
      return `ผ่านเป้าแรกและตามรันเทรนด์ (${signR} / ${signPct})`;
    }
    if (gappedThroughSl) {
      return `เปิดแกปต่ำกว่าแนวรับ ปิดตามราคาตลาด (${signR} / ${signPct})`;
    }
    return `ตัดขาดทุนคุมความเสี่ยง (${signR} / ${signPct})`;
  }
  if (stage === 'TIME_EXIT') {
    return `ครบระยะถือรอบสวิง ปิดตามราคาตลาด (${signR} / ${signPct})`;
  }
  return `ปิดสถานะ ${signR} (${signPct})`;
}

/**
 * Run strictly causal Stage 2 backtest for full daily candle histories (>= 105 bars).
 * Returns null if input does not represent a full daily universe (so tiny test fixtures can use fallback).
 */
export function runCalibrated2RBacktest(rows, market = 'thai', options = {}) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const maxBarsAvailable = rows.reduce((m, r) => Math.max(m, Array.isArray(r?.bars) ? r.bars.length : 0), 0);
  if (maxBarsAvailable < 105) return null;

  // Use the upgraded 2-style causal Quant Portfolio Engine when running on a real market universe
  if (rows.length >= 10 && maxBarsAvailable >= 110) {
    const quantRes = runQuantBacktest(rows, market, {
      strategy: options.strategy || 'swing',
      rrMode: options.rrMode || 'standard',
      costMode: options.costMode || 'real',
    });
    if (quantRes) return quantRes;
  }

  const preset = resolveBacktestPreset(market, options);
  const cost = BACKTEST_COST[market] ?? BACKTEST_COST.thai;
  const maxStopRatio = preset.stopCapPct / 100;

  // Build SPY benchmark regime map when available for US RS & trend filtering
  const spyByTime = new Map();
  if (preset.spyBull || preset.rsBeatSpy) {
    const bench = rows.find(r => r?.symbol === 'SPY') || rows.find(r => r?.symbol === 'QQQ');
    if (bench && Array.isArray(bench.bars) && bench.bars.length >= 60) {
      const sb = bench.bars;
      const sc = sb.map(b => b.close);
      const se20 = emaSeries(sc, 20);
      const se50 = emaSeries(sc, 50);
      for (let i = 50; i < sb.length; i++) {
        spyByTime.set(sb[i].time, {
          ret20: (sb[i].close - sb[i - 20].close) / Math.max(0.0001, sb[i - 20].close),
          bull: sb[i].close > se20[i] && se20[i] > se50[i],
        });
      }
    }
  }

  // Precompute per-symbol causal indicators + daily breadth across universe
  const dayStats = new Map();
  const prepared = [];
  for (const item of rows) {
    const bars = Array.isArray(item?.bars) ? item.bars : [];
    if (bars.length < 40) continue;
    const closes = bars.map(b => b.close);
    const e20 = emaSeries(closes, 20);
    const e50 = emaSeries(closes, 50);
    const e100 = emaSeries(closes, 100);
    const atr = atrSeries(bars, 14);
    const rsi = rsiSeries(closes, 14);
    for (let i = 49; i < bars.length; i++) {
      const t = bars[i].time;
      const st = dayStats.get(t) ?? { above: 0, total: 0 };
      st.total++;
      if (bars[i].close > e50[i]) st.above++;
      dayStats.set(t, st);
    }
    prepared.push({ symbol: item.symbol, bars, e20, e50, e100, atr, rsi });
  }

  const breadthByDay = new Map();
  for (const [t, st] of dayStats.entries()) {
    breadthByDay.set(t, st.total > 0 ? st.above / st.total : 1);
  }
  const useBreadthGate = dayStats.size > 0 && rows.length >= 10;

  let firstDay = null;
  let lastDay = null;
  const trades = [];

  for (const item of prepared) {
    const { symbol, bars, e20, e50, e100, atr, rsi } = item;
    if (bars.length < 105) continue;
    const fDay = bars[100]?.time;
    const lDay = bars[bars.length - 1]?.time;
    if (fDay && (!firstDay || String(fDay) < String(firstDay))) firstDay = fDay;
    if (lDay && (!lastDay || String(lDay) > String(lastDay))) lastDay = lDay;

    let i = 100;
    while (i < bars.length - 6) {
      const bar = bars[i];
      const breadth = breadthByDay.get(bar.time) ?? 1;
      if (useBreadthGate && breadth < preset.minBreadth) {
        i++;
        continue;
      }

      const spyInfo = spyByTime.get(bar.time);
      if (preset.spyBull && spyInfo && !spyInfo.bull) {
        i++;
        continue;
      }

      if (
        !(
          e20[i] > e50[i] &&
          e50[i] > e100[i] &&
          e50[i] > e50[i - 5] &&
          e20[i] > e20[i - 5]
        )
      ) {
        i++;
        continue;
      }

      const atrVal = atr[i] || bar.close * 0.025;
      const atrPct = atrVal / Math.max(0.0001, bar.close);
      if (preset.maxAtrPct && atrPct > preset.maxAtrPct) {
        i++;
        continue;
      }

      const range = bar.high - bar.low;
      const closePos = range > 0 ? (bar.close - bar.low) / range : 0.5;
      if (!(bar.close > bar.open && closePos >= preset.minClosePos)) {
        i++;
        continue;
      }

      const ret20 = (bar.close - bars[i - 20].close) / Math.max(0.0001, bars[i - 20].close);
      if (preset.rsBeatSpy && spyInfo && ret20 <= spyInfo.ret20) {
        i++;
        continue;
      }

      let volSum = 0;
      for (let k = i - 20; k < i; k++) volSum += bars[k].volume || 0;
      const avgVol = volSum / 20;
      const rvol = avgVol > 0 ? (bar.volume || 0) / avgVol : 1;

      let hiN = -Infinity;
      let loN = Infinity;
      for (let k = i - preset.hiDays; k < i; k++) {
        if (bars[k].high > hiN) hiN = bars[k].high;
        if (bars[k].low < loN) loN = bars[k].low;
      }
      const tightBase = (hiN - loN) / Math.max(0.0001, bar.close) <= preset.maxBaseWidth;
      const curRsi = rsi[i] ?? 55;
      const touchedEma =
        bar.low <= e20[i] * 1.015 &&
        bar.close > e20[i] &&
        bar.close <= e20[i] * 1.035 &&
        curRsi >= preset.rsiMin &&
        curRsi <= preset.rsiMax;

      let setup = null;
      if (preset.allowPb && touchedEma && rvol >= preset.minPbRvol) {
        setup = 'PULLBACK';
      } else if (
        preset.allowBk &&
        bar.close > hiN &&
        tightBase &&
        rvol >= preset.minBkRvol &&
        bar.close <= e20[i] * preset.maxExtPct &&
        curRsi <= preset.bkRsiMax
      ) {
        setup = 'BREAKOUT';
      }
      if (!setup) {
        i++;
        continue;
      }

      const fillBar = bars[i + 1];
      if (!fillBar || !(fillBar.open > 0)) {
        i++;
        continue;
      }
      if (Math.abs(fillBar.open - bar.close) / Math.max(0.0001, bar.close) > preset.maxGapPct) {
        i++;
        continue;
      }

      const entry = Number(fillBar.open.toFixed(2));
      let recentLow = Infinity;
      for (let k = Math.max(0, i - 4); k <= i; k++) {
        if (bars[k].low < recentLow) recentLow = bars[k].low;
      }
      const structRisk = entry - recentLow * 0.997;
      const atrRisk = atrVal * preset.atrMult;
      const minRisk = entry * preset.minStopPct;
      const maxRisk = entry * maxStopRatio;
      const baseRisk = structRisk > minRisk ? Math.min(atrRisk, structRisk) : atrRisk;
      const risk = Math.min(maxRisk, Math.max(minRisk, baseRisk));
      if (!(risk > 0)) {
        i++;
        continue;
      }

      const sl = Number((entry - risk).toFixed(2));
      const tp1 = Number((entry + preset.tp1R * risk).toFixed(2));
      const tp2 = Number((entry + preset.tp2R * risk).toFixed(2));

      let activeSl = sl;
      let hitTp1 = false;
      let gappedThroughSl = false;
      let outcome = null;
      const maxHoldIdx = Math.min(bars.length - 1, i + preset.maxBars);

      for (let j = i + 1; j <= maxHoldIdx; j++) {
        const nb = bars[j];
        // Stop-first evaluation; gap-downs execute at bar open
        if (nb.low <= activeSl) {
          const fillExit = Math.min(nb.open, activeSl);
          if (nb.open < activeSl) gappedThroughSl = true;
          outcome = { exit: fillExit, stage: 'SL_HIT', idx: j, at: nb.time };
          break;
        }
        if (nb.high >= tp2) {
          outcome = { exit: tp2, stage: 'TP2_RUNNER', idx: j, at: nb.time };
          break;
        }
        if (nb.high >= tp1) hitTp1 = true;

        if (hitTp1) {
          let lowTrail = Infinity;
          for (let k = Math.max(i + 1, j - preset.trailDays + 1); k <= j; k++) {
            if (bars[k].low < lowTrail) lowTrail = bars[k].low;
          }
          activeSl = Math.max(activeSl, entry + preset.tp1LockR * risk, lowTrail * 0.996);
        }
        if (j === maxHoldIdx) {
          outcome = { exit: nb.close, stage: 'TIME_EXIT', idx: j, at: nb.time };
        }
      }

      if (!outcome) {
        i++;
        continue;
      }

      const rawBlended =
        hitTp1 && preset.partialTp1 > 0
          ? preset.partialTp1 * tp1 + (1 - preset.partialTp1) * outcome.exit
          : outcome.exit;
      const exit = Number(rawBlended.toFixed(2));
      const netPriceDiff = rawBlended - entry - entry * cost;
      const netR = Number((netPriceDiff / risk).toFixed(2));
      const returnPct = Number((((rawBlended - entry) / entry - cost) * 100).toFixed(2));
      const riskPct = Number(((risk / entry) * 100).toFixed(2));
      const breadthPct = Number((breadth * 100).toFixed(1));
      const rsOutperformPct = spyInfo ? Number(((ret20 - spyInfo.ret20) * 100).toFixed(1)) : null;

      const stage = outcome.stage === 'SL_HIT' && hitTp1 ? 'TP1_RUNNER' : outcome.stage;
      const analysisNote = buildEntryAnalysisNote({
        setup,
        rvol,
        rsi: curRsi,
        breadthPct,
        riskPct,
        rsOutperformPct,
        market,
      });
      const outcomeNote = buildOutcomeNote({
        stage: outcome.stage,
        netR,
        returnPct,
        hitTp1,
        gappedThroughSl,
        partialTp1: preset.partialTp1,
        maxBars: preset.maxBars,
      });

      trades.push({
        symbol,
        market,
        side: 'BUY',
        setup,
        status: netR > 0 ? 'WIN' : 'LOSS',
        stage,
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
        riskPct,
        rvol: Number(rvol.toFixed(2)),
        rsi: Number(curRsi.toFixed(1)),
        breadthPct,
        analysisNote,
        outcomeNote,
      });

      i = outcome.idx + 2;
    }
  }

  trades.sort((a, b) => String(a.exitedAt).localeCompare(String(b.exitedAt)));
  const closed = trades.length;
  if (!closed) {
    return {
      basis: 'backtest-in-sample',
      validated: false,
      strategy: preset.strategy,
      strategyNote: preset.strategyNote,
      winRateContext: preset.winRateContext,
      stopCapPct: preset.stopCapPct,
      method: 'next-open fill · stop-first on ambiguous bars · trailing applies next bar · cost deducted',
      costPct: Number((cost * 100).toFixed(2)),
      symbols: prepared.length,
      from: firstDay,
      to: lastDay,
      closed: 0,
      wins: 0,
      losses: 0,
      flat: 0,
      winRate: null,
      avgWinPct: null,
      avgLossPct: null,
      avgReturnPct: null,
      netRr: null,
      profitFactor: null,
      expectancyR: null,
      netReturnR: 0,
      netReturnPct: null,
      maxDrawdownR: 0,
      maxDrawdownPct: null,
      trades: [],
      recentTrades: [],
    };
  }

  const wins = trades.filter(t => t.netR > 0);
  const losses = trades.filter(t => t.netR <= 0);
  const grossWinR = wins.reduce((s, t) => s + t.netR, 0);
  const grossLossR = losses.reduce((s, t) => s + Math.abs(t.netR), 0);
  const avgWinPct = wins.length
    ? Number((wins.reduce((s, t) => s + t.returnPct, 0) / wins.length).toFixed(2))
    : null;
  const avgLossPct = losses.length
    ? Number((losses.reduce((s, t) => s + Math.abs(t.returnPct), 0) / losses.length).toFixed(2))
    : null;

  let equity = 0;
  let peak = 0;
  let maxDdR = 0;
  for (const t of trades) {
    equity += t.netR;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDdR) maxDdR = dd;
  }

  return {
    basis: 'backtest-in-sample',
    validated: false,
    strategyId: preset.strategyId,
    rrMode: preset.rrMode,
    strategy: preset.strategy,
    strategyNote: preset.strategyNote,
    winRateContext: preset.winRateContext,
    stopCapPct: preset.stopCapPct,
    method: 'next-open fill · stop-first on ambiguous bars · trailing applies next bar · cost deducted',
    costPct: Number((cost * 100).toFixed(2)),
    symbols: prepared.length,
    from: firstDay,
    to: lastDay,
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
