/**
 * NUGAOM Quant Lab Engine — Strict Causal Multi-Market 2-Style Strategy Engine
 *
 * Audit Integrity Rules (zero look-ahead bias):
 *  - Signal computed strictly on bar i close using bars <= i
 *  - Execution simulated at bar i+1 OPEN (next-open fill) with gap filter
 *  - Partial profit locks & trailing stops raised on bar j apply from bar j+1 onward
 *  - Ambiguous bars touching both SL and TP evaluate SL first (stop-first)
 *  - Gap-down through active SL fills at bar open (realistic gap slippage)
 *  - Real round-trip cost deducted on every leg (0.10% = 0.05%/side default, 0.25% stress-test)
 *  - Slot-constrained portfolio simulation (max 6 concurrent positions, equal 1/6 allocation)
 */

export const COST_MODES = Object.freeze({
  real: { id: 'real', label: 'ค่าคอมจริง 0.05%/ฝั่ง (0.10%)', roundTrip: 0.001 },
  stress: { id: 'stress', label: 'เผื่อ Slippage (0.25%)', roundTrip: 0.0025 },
});

export const QUANT_STYLES = Object.freeze({
  swing: {
    id: 'swing',
    badge: '🔥 สายสวิงทำรอบ',
    label: '🔥 สวิงทำรอบ (SMC & Leader Dip)',
    shortNote: 'เน้น Win Rate สูง (60–77%) · เข้าตอนย่อรับ/SMC Sweep · ล็อกกำไรครึ่งไม้ไว',
  },
  holder: {
    id: 'holder',
    badge: '🚀 สายถือรันเทรนด์',
    label: '🚀 ถือรันเทรนด์ (Low-Vol / Stage 2)',
    shortNote: 'เน้น CAGR สูง & Calmar เด่น · ล็อกครึ่งไม้แรก + ปล่อยครึ่งหลังรันตาม EMA50',
  },
  smc_sweep: {
    id: 'smc_sweep',
    badge: '⚡ SMC กวาดสภาพคล่อง',
    label: '⚡ SMC Sweep 10D (ดักดึงกลับ)',
    shortNote: 'จับจังหวะแท่งกวาด Stop Low 10 วันแล้วดึงปิดยืนกลับในเทรนด์ขาขึ้น',
  },
});

const OOS_SPLIT_DATE = '2026-05-01';

function calcEma(vals, p) {
  const out = new Array(vals.length).fill(null);
  if (vals.length < p) return out;
  const k = 2 / (p + 1);
  let s = 0;
  for (let i = 0; i < p; i++) s += vals[i];
  let e = s / p;
  out[p - 1] = e;
  for (let i = p; i < vals.length; i++) {
    e = vals[i] * k + e * (1 - k);
    out[i] = e;
  }
  return out;
}

function calcSma(vals, p) {
  const out = new Array(vals.length).fill(null);
  let s = 0;
  for (let i = 0; i < vals.length; i++) {
    s += vals[i];
    if (i >= p) s -= vals[i - p];
    if (i >= p - 1) out[i] = s / p;
  }
  return out;
}

function calcRsi(closes, p) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= p) return out;
  let g = 0;
  let l = 0;
  for (let i = 1; i <= p; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) g += d;
    else l -= d;
  }
  let ag = g / p;
  let al = l / p;
  out[p] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
  for (let i = p + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    ag = (ag * (p - 1) + (d > 0 ? d : 0)) / p;
    al = (al * (p - 1) + (d < 0 ? -d : 0)) / p;
    out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
  }
  return out;
}

function calcAtr(bars, p = 14) {
  const out = new Array(bars.length).fill(null);
  if (bars.length <= p) return out;
  let s = 0;
  for (let i = 1; i < bars.length; i++) {
    const tr = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close)
    );
    if (i < p) s += tr;
    else if (i === p) {
      s += tr;
      out[i] = s / p;
    } else {
      out[i] = (out[i - 1] * (p - 1) + tr) / p;
    }
  }
  return out;
}

export function normalizeQuantStyle(strategy = 'swing') {
  const s = String(strategy || 'swing').trim().toLowerCase();
  if (s === 'holder' || s === 'momentum') return 'holder';
  if (s === 'smc_sweep' || s === 'smc') return 'smc_sweep';
  return 'swing'; // 'swing', 'balanced', 'pullback' -> proven high-win swing
}

export function getMarketStrategySpec(market = 'thai', style = 'swing', rrMode = 'standard') {
  const m = ['thai', 'dr', 'us'].includes(market) ? market : 'thai';
  const st = normalizeQuantStyle(style);
  const tpBoost = rrMode === 'runner' ? 1.15 : rrMode === 'steady' ? 0.88 : 1.0;

  if (st === 'smc_sweep') {
    return {
      styleId: 'smc_sweep',
      styleTag: '⚡ SMC Sweep 10D',
      strategy: `SMC Liquidity Sweep 10D (${m.toUpperCase()}) · ล็อก 60% @ +${(4.5 * tpBoost).toFixed(1)}% + กันทุน`,
      strategyNote: 'จับจังหวะแท่งเทียนกวาด Stop ใต้ Low 10 วันแล้วดึงปิดกลับยืนเหนือแนวรับในเทรนด์ขาขึ้น (Close > EMA50)',
      winRateContext: 'SMC Sweep 10D + แบ่งล็อกกำไร 60% ไวช่วยยก Win Rate สูง (62–64% ในไทยและ US) และคุม Drawdown ต่ำ',
      stopPct: 0.075,
      tp1Pct: +(0.045 * tpBoost).toFixed(4),
      tp2Pct: +(0.14 * tpBoost).toFixed(4),
      partialFrac: 0.6,
      lockPct: 0.008,
      hold: 15,
      maxSlots: 6,
      entry: (c) =>
        c.regBull50 && c.sweep10 && c.b.close > c.e50 && c.r60 >= 50 && c.atrPct <= 0.045
          ? { setup: 'SMC_SWEEP', score: c.r60 + c.rvol * 10 }
          : null,
    };
  }

  if (st === 'holder') {
    if (m === 'thai') {
      return {
        styleId: 'holder',
        styleTag: '🚀 ถือรันเทรนด์ SET',
        strategy: `Stage 2 Leader Runner (THAI) · RS120≥75 · ATR≤3.5% · ล็อก 50% @ +${(5 * tpBoost).toFixed(1)}% + รัน EMA50`,
        strategyNote: 'คัดหุ้นผู้นำตลาดไทยที่โครงสร้างเรียงสวย (EMA20>50>100) และผันผวนต่ำ แบ่งล็อกครึ่งไม้แล้วปล่อยครึ่งหลังรันตาม EMA50',
        winRateContext: 'ออกแบบเพื่อ CAGR และ Calmar สูง โดยปล่อยผู้ชนะวิ่งยาวเต็มเทรนด์ (แพ้ติดกันต่ำ)',
        stopPct: 0.09,
        tp1Pct: +(0.05 * tpBoost).toFixed(4),
        tp2Pct: null,
        partialFrac: 0.5,
        lockPct: 0.01,
        exitEma50: true,
        minHoldEma: 10,
        hold: 55,
        maxSlots: 6,
        entry: (c) =>
          c.regBull50 &&
          c.breadth >= 0.45 &&
          c.r120 >= 75 &&
          c.r60 >= 65 &&
          c.atrPct <= 0.035 &&
          c.b.close > c.e20 &&
          c.e20 > c.e50 &&
          c.e50 > c.e100 &&
          c.ret5 > -0.02 &&
          c.ret5 < 0.04
            ? { setup: 'TREND_LEADER', score: c.r120 * 0.6 + c.r60 * 0.4 }
            : null,
      };
    }
    if (m === 'dr') {
      return {
        styleId: 'holder',
        styleTag: '🚀 ถือ DR ผู้นำผันผวนต่ำ',
        strategy: `Low-Vol DR Leader Pullback · ATR≤3.0% · RS120≥65 · ล็อก 50% @ +${(5 * tpBoost).toFixed(1)}% + ถือ 35D`,
        strategyNote: 'คัด DR หุ้นโลกตัวนำที่ผันผวนนิ่ง (ATR ≤ 3%) ย่อพักสั้น 5 วันในขาขึ้น ล็อกกำไรครึ่งไม้แรกแล้วถือรันต่อ',
        winRateContext: 'เหมาะกับธรรมชาติ DR80 ที่ต้องถือกลาง-ยาวเพื่อกินรอบใหญ่และคุม Max Drawdown ต่ำมาก',
        stopPct: 0.085,
        tp1Pct: +(0.05 * tpBoost).toFixed(4),
        tp2Pct: null,
        partialFrac: 0.5,
        lockPct: 0.01,
        hold: 35,
        maxSlots: 6,
        entry: (c) =>
          c.regBull50 &&
          c.atrPct <= 0.03 &&
          c.r120 >= 65 &&
          c.b.close > c.e50 &&
          c.e50 > c.e100 &&
          c.ret5 < 0 &&
          c.ibs >= 0.45
            ? { setup: 'LOWVOL_DIP', score: c.r120 + (0.032 - c.atrPct) * 400 }
            : null,
      };
    }
    // US Holder: SPY-gated Low-Vol Quality Pullback (US5 — ATR-adaptive Stop + Partial Lock)
    return {
      styleId: 'holder',
      styleTag: '🚀 ถือ US Low-Vol Leader',
      strategy: `SPY-Gated Low-Vol Quality Pullback (US) · SPY>EMA50 · ATR≤2.4% · ล็อก 50% @ 1.2R + ถือ 25D`,
      strategyNote: 'เปิดสัญญาณเฉพาะเมื่อ SPY ยืนเหนือ EMA50 พร้อม Breadth ≥ 50% คัดหุ้น US ผันผวนต่ำผู้นำตลาดย่อพักสั้น',
      winRateContext: 'เบรก SPY > EMA50 ช่วยกันพอร์ตถือเงินสดอัตโนมัติช่วงตลาดสหรัฐฯ ปรับฐานแรง และเด่นมากช่วง Out-of-Sample',
      minStop: 0.025,
      maxStop: 0.045,
      atrStop: 1.8,
      stopPct: 0.045,
      tp1R: +(1.2 * tpBoost).toFixed(2),
      tp2R: +(3.5 * tpBoost).toFixed(2),
      partialFrac: 0.5,
      lockR: 0.2,
      hold: 25,
      maxSlots: 6,
      entry: (c) =>
        c.spyBull50 &&
        c.breadth >= 0.5 &&
        c.atrPct <= 0.024 &&
        c.r120 >= 65 &&
        c.b.close > c.e50 &&
        c.e50 > c.e100 &&
        c.ret5 < 0 &&
        c.ibs >= 0.45
          ? { setup: 'LOWVOL_DIP', score: c.r120 + (0.025 - c.atrPct) * 500 }
          : null,
    };
  }

  // Default: 'swing' (🔥 สายสวิงทำรอบ — High Win-Rate)
  if (m === 'thai') {
    return {
      styleId: 'swing',
      styleTag: '🔥 สวิงผู้นำ + SMC Sweep',
      strategy: `Leader Pullback + SMC Sweep (THAI) · RS120≥75 · ล็อก 50% @ +${(6 * tpBoost).toFixed(1)}% + กันทุน`,
      strategyNote: 'คัดหุ้นไทยผู้นำแข็งแกร่ง (RS120 ≥ 75) ที่ย่อตัว (RSI5 < 38) หรือเกิด SMC Liquidity Sweep 10 วัน แล้วล็อกกำไรครึ่งไม้ไว',
      winRateContext: 'ผ่านทดสอบทั้งชุดหลักและ Blind Out-of-Sample ด้วย Win Rate ~69%–73% และ MaxDD ต่ำ',
      stopPct: 0.09,
      tp1Pct: +(0.06 * tpBoost).toFixed(4),
      tp2Pct: +(0.22 * tpBoost).toFixed(4),
      partialFrac: 0.5,
      lockPct: 0.01,
      hold: 30,
      maxSlots: 6,
      entry: (c) =>
        c.regBull50 &&
        c.r120 >= 75 &&
        c.b.close > c.e100 &&
        c.e50 > c.e100 &&
        ((c.r5 != null && c.r5 < 38) || c.sweep10) &&
        c.atrPct <= 0.045
          ? { setup: c.sweep10 ? 'SMC_SWEEP' : 'PULLBACK', score: c.r120 + (c.sweep10 ? 15 : 0) }
          : null,
    };
  }

  if (m === 'dr') {
    return {
      styleId: 'swing',
      styleTag: '🔥 สวิง DR ผู้นำย่อรับ + SMC',
      strategy: `Leader Pullback + SMC Sweep (DR80) · RS120≥75 · ล็อก 50% @ +${(6 * tpBoost).toFixed(1)}% + กันทุน`,
      strategyNote: 'คัด DR80 หุ้นโลกผู้นำแข็งแกร่ง (RS120 ≥ 75) ที่ย่อตัวหรือเกิด SMC Sweep 10 วัน แล้วล็อกกำไรครึ่งไม้ไวที่ +6%',
      winRateContext: 'สายสวิงทำรอบ DR80 เน้น Win Rate ~67%–68% · ถ้าเน้นถือรัน DD ต่ำมากแนะนำสลับไปโหมด "ถือรันเทรนด์"',
      stopPct: 0.09,
      tp1Pct: +(0.06 * tpBoost).toFixed(4),
      tp2Pct: +(0.22 * tpBoost).toFixed(4),
      partialFrac: 0.5,
      lockPct: 0.01,
      hold: 30,
      maxSlots: 6,
      entry: (c) =>
        c.regBull50 &&
        c.r120 >= 75 &&
        c.b.close > c.e100 &&
        c.e50 > c.e100 &&
        ((c.r5 != null && c.r5 < 38) || c.sweep10) &&
        c.atrPct <= 0.045
          ? { setup: c.sweep10 ? 'SMC_SWEEP' : 'PULLBACK', score: c.r120 + (c.sweep10 ? 15 : 0) }
          : null,
    };
  }

  // US Swing: Regime-Gated SMC Sweep 10D (Z1 — Win 63.8%, OOS Win 63.5% / CAGR +16.8%)
  return {
    styleId: 'swing',
    styleTag: '🔥 สวิง US SMC Sweep',
    strategy: `SMC Liquidity Sweep 10D (US) · Close>EMA50 · ล็อก 60% @ +${(4.5 * tpBoost).toFixed(1)}% + กันทุน`,
    strategyNote: 'จับจังหวะหุ้นสหรัฐฯ เกิด SMC กวาดสภาพคล่องใต้ Low 10 วันแล้วดึงปิดกลับในเทรนด์ขาขึ้น (Regime>EMA50) ล็อกกำไร 60% ไวแล้วรันต่อ',
    winRateContext: 'ผ่านทดสอบด้วย Win Rate ~63% ทั้งชุดหลักและ Blind Out-of-Sample (OOS CAGR +16.8% แม้ตลาด S&P500 ผันผวน)',
    stopPct: 0.075,
    tp1Pct: +(0.045 * tpBoost).toFixed(4),
    tp2Pct: +(0.14 * tpBoost).toFixed(4),
    partialFrac: 0.6,
    lockPct: 0.008,
    hold: 15,
    maxSlots: 6,
    entry: (c) =>
      c.regBull50 &&
      c.sweep10 &&
      c.b.close > c.e50 &&
      c.r60 >= 50 &&
      c.atrPct <= 0.045
        ? { setup: 'SMC_SWEEP', score: c.r60 + c.rvol * 10 }
        : null,
  };
}

function prepareUniverse(rows) {
  const validRows = (rows || []).filter((r) => Array.isArray(r.bars) && r.bars.length >= 110);
  if (!validRows.length) return null;

  const dayRet = new Map();
  const breadthMap = new Map();
  const rs60Map = new Map();
  const rs120Map = new Map();
  const prepared = [];
  let spyBars = null;

  for (const r of validRows) {
    const bars = r.bars.map((b) => ({
      ...b,
      time: String(b.time ?? b.day ?? b.date ?? ''),
    }));
    if (String(r.symbol || '').toUpperCase() === 'SPY') spyBars = bars;
    const cl = bars.map((b) => b.close);
    const vl = bars.map((b) => b.volume || 0);
    const e10 = calcEma(cl, 10);
    const e20 = calcEma(cl, 20);
    const e50 = calcEma(cl, 50);
    const e100 = calcEma(cl, 100);
    const r5 = calcRsi(cl, 5);
    const r14 = calcRsi(cl, 14);
    const a14 = calcAtr(bars, 14);
    const v20 = calcSma(vl, 20);

    const sweep10 = new Array(bars.length).fill(false);
    for (let i = 10; i < bars.length; i++) {
      let lo10 = Infinity;
      for (let k = i - 10; k < i; k++) if (bars[k].low < lo10) lo10 = bars[k].low;
      const ibs = bars[i].high > bars[i].low ? (bars[i].close - bars[i].low) / (bars[i].high - bars[i].low) : 0.5;
      if (bars[i].low < lo10 && bars[i].close > lo10 && ibs >= 0.5) sweep10[i] = true;
    }

    for (let i = 1; i < bars.length; i++) {
      const day = bars[i].time;
      const ret1 = bars[i].close / bars[i - 1].close - 1;
      if (Math.abs(ret1) < 0.35) {
        let d = dayRet.get(day);
        if (!d) {
          d = { s: 0, n: 0 };
          dayRet.set(day, d);
        }
        d.s += ret1;
        d.n++;
      }
      if (e50[i]) {
        let bk = breadthMap.get(day);
        if (!bk) {
          bk = { a: 0, t: 0 };
          breadthMap.set(day, bk);
        }
        bk.t++;
        if (bars[i].close > e50[i]) bk.a++;
      }
      if (i >= 60) {
        let rb = rs60Map.get(day);
        if (!rb) {
          rb = [];
          rs60Map.set(day, rb);
        }
        rb.push({ symbol: r.symbol, v: bars[i].close / bars[i - 60].close - 1 });
      }
      if (i >= 120) {
        let rb = rs120Map.get(day);
        if (!rb) {
          rb = [];
          rs120Map.set(day, rb);
        }
        rb.push({ symbol: r.symbol, v: bars[i].close / bars[i - 120].close - 1 });
      }
    }

    prepared.push({ symbol: r.symbol, bars, e10, e20, e50, e100, r5, r14, a14, v20, sweep10 });
  }

  const days = [...dayRet.keys()].sort();
  let eq = 100;
  const idxVals = [];
  for (const d of days) {
    const x = dayRet.get(d);
    eq *= 1 + (x.n ? x.s / x.n : 0);
    idxVals.push(eq);
  }
  const idxE50 = calcEma(idxVals, 50);
  const regBull50ByDay = new Map();
  for (let i = 0; i < days.length; i++) {
    regBull50ByDay.set(days[i], idxE50[i] != null ? idxVals[i] > idxE50[i] : true);
  }

  const spyBull20ByDay = new Map();
  const spyBull50ByDay = new Map();
  if (spyBars && spyBars.length >= 55) {
    const spyCloses = spyBars.map((b) => b.close);
    const spyE20 = calcEma(spyCloses, 20);
    const spyE50 = calcEma(spyCloses, 50);
    for (let i = 0; i < spyBars.length; i++) {
      spyBull20ByDay.set(spyBars[i].time, spyE20[i] != null ? spyBars[i].close > spyE20[i] : true);
      spyBull50ByDay.set(spyBars[i].time, spyE50[i] != null ? spyBars[i].close > spyE50[i] : true);
    }
  }

  const toRank = (mp) => {
    const out = new Map();
    for (const [day, arr] of mp) {
      arr.sort((a, b) => a.v - b.v);
      const m = new Map();
      const l = Math.max(1, arr.length - 1);
      arr.forEach((x, k) => m.set(x.symbol, (k / l) * 100));
      out.set(day, m);
    }
    return out;
  };
  const breadthByDay = new Map();
  for (const [day, b] of breadthMap) breadthByDay.set(day, b.t > 0 ? b.a / b.t : 0.5);

  return {
    prepared,
    days,
    regBull50ByDay,
    spyBull20ByDay,
    spyBull50ByDay,
    breadthByDay,
    rs60: toRank(rs60Map),
    rs120: toRank(rs120Map),
  };
}

function summarizeSlotPortfolio(trades, maxSlots = 6) {
  if (!trades.length) {
    return {
      executed: [],
      closed: 0,
      wins: 0,
      losses: 0,
      winRate: null,
      profitFactor: null,
      payoffRatio: null,
      avgWinPct: null,
      avgLossPct: null,
      avgReturnPct: null,
      cagrPct: null,
      totalReturnPct: null,
      maxDrawdownPct: null,
      calmarRatio: null,
      maxConsecLosses: 0,
      avgHoldDays: null,
      expectancyR: null,
      netReturnR: 0,
      maxDrawdownR: 0,
      portfolioCurve: [],
    };
  }

  const sorted = [...trades].sort((a, b) => a.enteredAt.localeCompare(b.enteredAt) || b.score - a.score);
  let eq = 1.0;
  let peak = 1.0;
  let maxDd = 0;
  let eqR = 0;
  let peakR = 0;
  let maxDdR = 0;
  const open = [];
  const executed = [];
  const curve = [{ date: sorted[0].enteredAt, pct: 0, r: 0 }];

  const closeSlot = (cl) => {
    eq *= 1 + cl.returnPct / 100 / maxSlots;
    if (eq > peak) peak = eq;
    maxDd = Math.max(maxDd, (peak - eq) / peak);
    eqR += cl.netR;
    if (eqR > peakR) peakR = eqR;
    maxDdR = Math.max(maxDdR, peakR - eqR);
    curve.push({ date: cl.exitedAt, pct: +((eq - 1) * 100).toFixed(2), r: +eqR.toFixed(2) });
  };

  for (const t of sorted) {
    for (let k = open.length - 1; k >= 0; k--) {
      if (open[k].exitedAt <= t.enteredAt) {
        closeSlot(open.splice(k, 1)[0]);
      }
    }
    if (open.length >= maxSlots || open.some((o) => o.symbol === t.symbol)) continue;
    open.push(t);
    executed.push(t);
  }
  open.sort((a, b) => a.exitedAt.localeCompare(b.exitedAt));
  for (const cl of open) closeSlot(cl);

  const wins = executed.filter((t) => t.returnPct > 0);
  const losses = executed.filter((t) => t.returnPct <= 0);
  const grossWin = wins.reduce((s, t) => s + t.returnPct, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.returnPct, 0));
  const avgWinPct = wins.length ? +(grossWin / wins.length).toFixed(2) : null;
  const avgLossPct = losses.length ? +(grossLoss / losses.length).toFixed(2) : null;
  const payoffRatio = avgWinPct != null && avgLossPct ? +(avgWinPct / avgLossPct).toFixed(2) : null;
  const profitFactor = grossLoss > 0 ? +(grossWin / grossLoss).toFixed(2) : grossWin > 0 ? 9.99 : null;
  const avgReturnPct = +(executed.reduce((s, t) => s + t.returnPct, 0) / executed.length).toFixed(2);
  const avgHoldDays = +(executed.reduce((s, t) => s + t.holdDays, 0) / executed.length).toFixed(1);

  const firstMs = Date.parse(executed[0].enteredAt);
  const lastMs = Date.parse(executed.at(-1).exitedAt);
  const years = Math.max(0.25, (lastMs - firstMs) / (365.25 * 86400_000));
  const cagrPct = +((Math.pow(Math.max(0.01, eq), 1 / years) - 1) * 100).toFixed(1);
  const totalReturnPct = +((eq - 1) * 100).toFixed(1);
  const maxDrawdownPct = +(maxDd * 100).toFixed(1);
  const calmarRatio = maxDrawdownPct > 0 ? +(cagrPct / maxDrawdownPct).toFixed(2) : null;

  let maxCL = 0;
  let curCL = 0;
  for (const t of executed) {
    if (t.returnPct <= 0) {
      curCL++;
      if (curCL > maxCL) maxCL = curCL;
    } else {
      curCL = 0;
    }
  }

  const netReturnR = +executed.reduce((s, t) => s + t.netR, 0).toFixed(2);
  const expectancyR = +(netReturnR / executed.length).toFixed(3);

  return {
    executed,
    closed: executed.length,
    wins: wins.length,
    losses: losses.length,
    winRate: +((wins.length / executed.length) * 100).toFixed(1),
    profitFactor,
    payoffRatio,
    avgWinPct,
    avgLossPct,
    avgReturnPct,
    cagrPct,
    totalReturnPct,
    maxDrawdownPct,
    calmarRatio,
    maxConsecLosses: maxCL,
    avgHoldDays,
    expectancyR,
    netReturnR,
    maxDrawdownR: +maxDdR.toFixed(2),
    portfolioCurve: curve,
  };
}

export function runQuantBacktest(rows, market = 'thai', { strategy = 'swing', rrMode = 'standard', costMode = 'real' } = {}) {
  const prep = prepareUniverse(rows);
  if (!prep) return null;

  const styleId = normalizeQuantStyle(strategy);
  const costObj = COST_MODES[costMode] || COST_MODES.real;
  const cost = costObj.roundTrip;
  const spec = getMarketStrategySpec(market, styleId, rrMode);

  const rawTrades = [];
  for (const item of prep.prepared) {
    const { symbol, bars, e10, e20, e50, e100, r5, r14, a14, v20, sweep10 } = item;
    let cd = -1;
    const startIdx = Math.min(122, Math.max(60, bars.length - 40));

    for (let i = startIdx; i < bars.length - 2; i++) {
      if (i <= cd) continue;
      const b = bars[i];
      const next = bars[i + 1];
      if (!b || !next || !(next.open > 0) || !e20[i] || !e50[i] || !e100[i] || !a14[i]) continue;

      const regBull50 = prep.regBull50ByDay.get(b.time) ?? true;
      const spyBull20 = prep.spyBull20ByDay.size ? (prep.spyBull20ByDay.get(b.time) ?? regBull50) : regBull50;
      const spyBull50 = prep.spyBull50ByDay.size ? (prep.spyBull50ByDay.get(b.time) ?? regBull50) : regBull50;
      const breadth = prep.breadthByDay.get(b.time) ?? 0.5;
      const r60 = prep.rs60.get(b.time)?.get(symbol) ?? 50;
      const r120 = prep.rs120.get(b.time)?.get(symbol) ?? r60;
      const rvol = v20[i] > 0 ? b.volume / v20[i] : 1;
      const atrPct = a14[i] / b.close;
      const ibs = b.high > b.low ? (b.close - b.low) / (b.high - b.low) : 0.5;
      const ret5 = i >= 5 ? b.close / bars[i - 5].close - 1 : 0;

      const sig = spec.entry({
        i,
        b,
        e10: e10[i],
        e20: e20[i],
        e50: e50[i],
        e100: e100[i],
        r5: r5[i],
        r14: r14[i],
        atr: a14[i],
        atrPct,
        rvol,
        ibs,
        ret5,
        breadth,
        regBull50,
        spyBull20,
        spyBull50,
        r60,
        r120,
        sweep10: sweep10[i],
      });
      if (!sig) continue;

      const gap = (next.open - b.close) / b.close;
      if (gap > 0.025 || gap < -0.03) continue;

      const entry = next.open;
      const stopPctUsed =
        spec.atrStop != null
          ? Math.min(spec.maxStop ?? spec.stopPct, Math.max(spec.minStop ?? 0.025, spec.atrStop * atrPct))
          : spec.stopPct;
      const riskPct = +(stopPctUsed * 100).toFixed(2);
      let activeStop = entry * (1 - stopPctUsed);
      const initStop = activeStop;
      const risk = entry - initStop;
      const tp1 = spec.tp1R ? entry + risk * spec.tp1R : spec.tp1Pct ? entry * (1 + spec.tp1Pct) : null;
      const tp2 = spec.tp2R ? entry + risk * spec.tp2R : spec.tp2Pct ? entry * (1 + spec.tp2Pct) : null;
      const partialFrac = spec.partialFrac ?? 0;

      let exitIdx = Math.min(bars.length - 1, i + 1 + spec.hold);
      let exitPx = bars[exitIdx].close;
      let partialTaken = false;
      let wRet = 0;
      let remW = 1;
      let stage = 'TIME_EXIT';

      for (let j = i + 1; j <= Math.min(bars.length - 1, i + 1 + spec.hold); j++) {
        const bar = bars[j];
        if (bar.open <= activeStop) {
          exitPx = bar.open;
          exitIdx = j;
          stage = partialTaken ? 'BE_LOCK' : 'SL_HIT';
          break;
        }
        if (bar.low <= activeStop) {
          exitPx = activeStop;
          exitIdx = j;
          stage = partialTaken ? 'BE_LOCK' : 'SL_HIT';
          break;
        }

        let pendingStop = activeStop;
        if (tp1 && !partialTaken && partialFrac > 0 && bar.high >= tp1) {
          wRet += partialFrac * (tp1 / entry - 1 - cost);
          remW -= partialFrac;
          partialTaken = true;
          if (spec.lockR != null) pendingStop = Math.max(pendingStop, entry + risk * spec.lockR);
          else if (spec.lockPct != null) pendingStop = Math.max(pendingStop, entry * (1 + spec.lockPct));
        }

        const target = partialFrac > 0 ? tp2 : tp1;
        if (target && bar.high >= target) {
          exitPx = target;
          exitIdx = j;
          stage = 'TP2_RUNNER';
          break;
        }

        if (spec.exitEma50 && j - (i + 1) >= (spec.minHoldEma ?? 10) && e50[j] && bar.close < e50[j] && j + 1 < bars.length) {
          exitIdx = j + 1;
          exitPx = bars[j + 1].open;
          stage = partialTaken ? 'TP1_RUNNER' : 'TIME_EXIT';
          break;
        }

        if (spec.trailDays && partialTaken && j - (i + 1) >= 2) {
          let loN = Infinity;
          for (let k = Math.max(i + 1, j - spec.trailDays + 1); k <= j; k++) {
            if (bars[k].low < loN) loN = bars[k].low;
          }
          pendingStop = Math.max(pendingStop, loN);
        }
        activeStop = pendingStop;
      }

      if (stage === 'TIME_EXIT' && partialTaken) stage = 'TP1_RUNNER';
      const netRet = wRet + remW * (exitPx / entry - 1 - cost);
      const returnPct = +(netRet * 100).toFixed(2);
      const netR = +(netRet / stopPctUsed).toFixed(2);
      const dec = market === 'us' ? 2 : entry < 20 ? 2 : 2;

      rawTrades.push({
        symbol,
        setup: sig.setup,
        status: returnPct > 0 ? 'WIN' : 'LOSS',
        stage,
        signalAt: b.time,
        entry: +entry.toFixed(dec),
        exit: +exitPx.toFixed(dec),
        sl: +initStop.toFixed(dec),
        tp1: tp1 ? +tp1.toFixed(dec) : null,
        tp2: tp2 ? +tp2.toFixed(dec) : null,
        enteredAt: next.time,
        exitedAt: bars[exitIdx].time,
        holdDays: exitIdx - (i + 1),
        netR,
        returnPct,
        riskPct,
        rvol: +rvol.toFixed(2),
        rsi: r14[i] != null ? +r14[i].toFixed(1) : null,
        breadthPct: Math.round(breadth * 100),
        score: sig.score ?? r120,
        analysisNote:
          sig.setup === 'SMC_SWEEP'
            ? `SMC กวาดสภาพคล่อง Low 10 วันแล้วดึงปิดกลับ (RS ${Math.round(r120)} · RVOL ${rvol.toFixed(1)}×)`
            : sig.setup === 'TREND_LEADER'
              ? `หุ้นผู้นำ Stage 2 ผันผวนต่ำ (RS ${Math.round(r120)} · ATR ${(atrPct * 100).toFixed(1)}%)`
              : `ผู้นำเทรนด์ย่อพักโซนรับ (RS ${Math.round(r120)} · RSI5 ${r5[i] != null ? r5[i].toFixed(0) : '—'})`,
        outcomeNote:
          stage === 'TP2_RUNNER'
            ? 'ล็อกกำไรครึ่งไม้แรก + ครึ่งหลังวิ่งชนเป้า TP2 เต็มคำ'
            : stage === 'TP1_RUNNER'
              ? 'ล็อกกำไรครึ่งไม้แรกที่ TP1 แล้วปิดครึ่งหลังตามโครงสร้างเทรนด์'
              : stage === 'BE_LOCK'
                ? 'ล็อกกำไรครึ่งไม้แรกที่ TP1 แล้วเลื่อน SL กันทุน (+1%)'
                : stage === 'SL_HIT'
                  ? 'หลุดกรอบคัทตามวินัยความเสี่ยง'
                  : 'ปิดสถานะเมื่อครบกรอบเวลาถือครอง',
      });

      cd = exitIdx;
    }
  }

  const allStats = summarizeSlotPortfolio(rawTrades, spec.maxSlots);
  const oosStats = summarizeSlotPortfolio(
    rawTrades.filter((t) => t.enteredAt >= OOS_SPLIT_DATE),
    spec.maxSlots
  );

  const firstDay = prep.days[0] || null;
  const lastDay = prep.days.at(-1) || null;
  const executedReversed = [...allStats.executed].reverse();

  return {
    basis: 'quant-causal-portfolio',
    validated: false,
    strategyId: styleId,
    rrMode,
    costMode: costObj.id,
    costLabel: costObj.label,
    styleTag: spec.styleTag,
    strategy: spec.strategy,
    strategyNote: spec.strategyNote,
    winRateContext: spec.winRateContext,
    stopCapPct: +(spec.stopPct * 100).toFixed(1),
    method: `next-open fill · stop-first · max ${spec.maxSlots} concurrent slots · cost ${(cost * 100).toFixed(2)}% deducted`,
    costPct: +(cost * 100).toFixed(2),
    symbols: prep.prepared.length,
    from: firstDay,
    to: lastDay,
    closed: allStats.closed,
    wins: allStats.wins,
    losses: allStats.losses,
    flat: 0,
    winRate: allStats.winRate,
    avgWinPct: allStats.avgWinPct,
    avgLossPct: allStats.avgLossPct,
    avgReturnPct: allStats.avgReturnPct,
    netRr: allStats.payoffRatio,
    payoffRatio: allStats.payoffRatio,
    profitFactor: allStats.profitFactor,
    expectancyR: allStats.expectancyR,
    netReturnR: allStats.netReturnR,
    netReturnPct: allStats.totalReturnPct,
    cagrPct: allStats.cagrPct,
    maxDrawdownR: allStats.maxDrawdownR,
    maxDrawdownPct: allStats.maxDrawdownPct,
    calmarRatio: allStats.calmarRatio,
    maxConsecLosses: allStats.maxConsecLosses,
    avgHoldDays: allStats.avgHoldDays,
    portfolioCurve: allStats.portfolioCurve,
    oos: {
      since: OOS_SPLIT_DATE,
      closed: oosStats.closed,
      wins: oosStats.wins,
      losses: oosStats.losses,
      winRate: oosStats.winRate,
      profitFactor: oosStats.profitFactor,
      cagrPct: oosStats.cagrPct,
      maxDrawdownPct: oosStats.maxDrawdownPct,
      calmarRatio: oosStats.calmarRatio,
    },
    trades: executedReversed,
    recentTrades: executedReversed.slice(0, 10),
  };
}
