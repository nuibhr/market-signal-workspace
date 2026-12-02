/**
 * NUGAOM Global Research Studio — Quantitative Trading Plan & Backtesting Engine
 * Deterministic position sizing (board lots, fees, slippage, short eligibility)
 * + Causal out-of-sample backtest with Sharpe, Sortino, Max Drawdown, Profit Factor, Expectancy.
 */

const round = (v, d = 2) => (Number.isFinite(v) ? Number(v.toFixed(d)) : null);

export const TRADING_STRATEGIES = Object.freeze([
  'Breakout',
  'Pullback',
  'Trend Following',
  'Mean Reversion',
  'Swing Trading',
  'Position Trading',
]);

export function calculateTradingPlan(params) {
  const {
    direction = 'Long',
    strategy = 'Swing Trading',
    entry = 100,
    stopLoss = 94,
    tp1 = 112,
    tp2 = 120,
    tp3 = 130,
    portfolioSize = 500_000,
    riskPct = 1.5,
    feePct = 0.16,
    slippagePct = 0.1,
    boardLot = 100,
    shortable = true,
    currency = 'THB',
    fxToThb = 1,
  } = params || {};

  const warnings = [];
  const isShort = direction === 'Short';
  if (isShort && !shortable) {
    warnings.push('สินทรัพย์นี้ไม่รองรับการเปิดสถานะ Short (เช่น DR บางรายการในตลาดหลักทรัพย์ไทย)');
  }

  const entryNum = Number(entry);
  const slNum = Number(stopLoss);
  const tp1Num = Number(tp1);
  const tp2Num = Number(tp2);
  const tp3Num = Number(tp3);
  const portNum = Math.max(0, Number(portfolioSize));
  const riskPctNum = Math.max(0.1, Math.min(25, Number(riskPct)));
  const feeRate = Math.max(0, Number(feePct)) / 100;
  const slipRate = Math.max(0, Number(slippagePct)) / 100;
  const lot = Math.max(1, Math.round(Number(boardLot) || 1));

  if (!Number.isFinite(entryNum) || entryNum <= 0 || !Number.isFinite(slNum) || slNum <= 0) {
    return { valid: false, warnings: ['กรุณาระบุราคา Entry และ Stop Loss ที่มากกว่า 0'] };
  }
  if (!isShort && slNum >= entryNum) {
    return { valid: false, warnings: ['ฝั่ง Long ต้องกำหนด Stop Loss ต่ำกว่าราคา Entry'] };
  }
  if (isShort && slNum <= entryNum) {
    return { valid: false, warnings: ['ฝั่ง Short ต้องกำหนด Stop Loss สูงกว่าราคา Entry'] };
  }

  // Convert portfolio size (in THB) to instrument currency for accurate global sizing
  const portfolioInLocal = portNum / Math.max(fxToThb || 1, 0.0001);
  const maxRiskLocal = portfolioInLocal * (riskPctNum / 100);

  // Effective risk per share includes round-trip fees + slippage
  const rawStopDist = Math.abs(entryNum - slNum);
  const roundTripCostPerShare = (entryNum + slNum) * (feeRate + slipRate);
  const netRiskPerShare = rawStopDist + roundTripCostPerShare;

  const rawShares = Math.floor(maxRiskLocal / Math.max(netRiskPerShare, 0.0001));
  const maxAffordableShares = Math.floor(portfolioInLocal / (entryNum * (1 + feeRate + slipRate)));
  const cappedShares = Math.min(rawShares, maxAffordableShares);
  const shares = Math.floor(cappedShares / lot) * lot;

  if (shares <= 0) {
    warnings.push(`ขนาดพอร์ตหรือความเสี่ยงต่อไม้ยังไม่พอซื้อขั้นต่ำ ${lot} หุ้น (Board Lot)`);
  }
  if (rawShares > maxAffordableShares && shares > 0) {
    warnings.push('จำกัดขนาดไม้ตามเงินทุนที่มีในพอร์ต (100% Cash Cap — ไม่ใช้ Margin)');
  }

  const requiredCapital = shares * entryNum * (1 + feeRate + slipRate);
  const plannedLoss = shares * netRiskPerShare;
  const exposurePct = portfolioInLocal > 0 ? (requiredCapital / portfolioInLocal) * 100 : 0;
  const actualRiskPct = portfolioInLocal > 0 ? (plannedLoss / portfolioInLocal) * 100 : 0;

  const evalTp = (tpVal) => {
    if (!Number.isFinite(tpVal) || tpVal <= 0) return { rr: null, profit: null, movePct: null };
    const rawGain = isShort ? entryNum - tpVal : tpVal - entryNum;
    const netGainPerShare = rawGain - (entryNum + tpVal) * (feeRate + slipRate);
    return {
      rr: round(netGainPerShare / netRiskPerShare, 2),
      profit: round(shares * netGainPerShare, 2),
      movePct: round(((tpVal - entryNum) / entryNum) * 100, 2),
    };
  };

  const t1 = evalTp(tp1Num);
  const t2 = evalTp(tp2Num);
  const t3 = evalTp(tp3Num);

  if (t1.rr != null && t1.rr < 1.5) {
    warnings.push(`Risk/Reward เป้าแรก (1:${t1.rr}) ต่ำกว่าเกณฑ์แนะนำ 1:2`);
  }

  return {
    valid: shares > 0 && !(isShort && !shortable),
    direction,
    strategy,
    currency,
    fxToThb,
    entry: round(entryNum, 2),
    stopLoss: round(slNum, 2),
    tp1: round(tp1Num, 2),
    tp2: round(tp2Num, 2),
    tp3: round(tp3Num, 2),
    boardLot: lot,
    shares,
    requiredCapital: round(requiredCapital, 2),
    requiredCapitalThb: round(requiredCapital * fxToThb, 0),
    riskPerShare: round(netRiskPerShare, 3),
    potentialLoss: round(plannedLoss, 2),
    potentialLossThb: round(plannedLoss * fxToThb, 0),
    actualRiskPct: round(actualRiskPct, 2),
    portfolioExposurePct: round(exposurePct, 1),
    rr1: t1.rr,
    rr2: t2.rr,
    rr3: t3.rr,
    potentialProfit1: t1.profit,
    potentialProfit2: t2.profit,
    potentialProfit3: t3.profit,
    warnings,
  };
}

/**
 * Deterministic Causal Backtesting Engine (signal on bar i close → execute on bar i+1 open)
 * Accounts for Trading Fees + Slippage + Out-of-Sample Split (70% In-Sample / 30% Out-of-Sample).
 */
export function runStrategyBacktest(bars, {
  strategy = 'EMA Trend',
  feePct = 0.16,
  slippagePct = 0.1,
  initialCapital = 500_000,
  stopLossPct = 5,
  takeProfitPct = 10,
} = {}) {
  if (!Array.isArray(bars) || bars.length < 60) {
    return { ready: false, reason: 'ต้องการข้อมูล OHLCV อย่างน้อย 60 แท่งสำหรับ Backtest' };
  }

  const feeRate = (feePct + slippagePct) / 100;
  const splitIdx = Math.floor(bars.length * 0.7);

  // Pre-compute causal EMA10 / EMA20 / EMA50
  const ema = (period) => {
    const out = new Array(bars.length).fill(null);
    let val = 0;
    for (let i = 0; i < period; i++) val += bars[i].close;
    val /= period;
    out[period - 1] = val;
    const k = 2 / (period + 1);
    for (let i = period; i < bars.length; i++) {
      val = bars[i].close * k + val * (1 - k);
      out[i] = val;
    }
    return out;
  };
  const ema10 = ema(10);
  const ema20 = ema(20);
  const ema50 = ema(50);

  let equity = initialCapital;
  let peakEquity = initialCapital;
  let maxDrawdownPct = 0;
  let position = null;
  let barsInMarket = 0;
  const trades = [];
  const equityCurve = [];
  const barReturns = [];

  for (let i = 50; i < bars.length - 1; i++) {
    const bar = bars[i];
    const nextBar = bars[i + 1];
    const prevEquity = equity;

    if (position) {
      barsInMarket += 1;
      const hitSl = bar.low <= position.sl;
      const hitTp = bar.high >= position.tp;
      const trendExit = strategy === 'EMA Trend' && ema10[i] < ema20[i];

      if (hitSl || hitTp || trendExit) {
        const rawExit = hitSl ? position.sl : hitTp ? position.tp : nextBar.open;
        const exitPrice = rawExit * (1 - feeRate);
        const ret = (exitPrice - position.entryPrice) / position.entryPrice;
        const pnl = position.allocated * ret;
        equity += pnl;
        trades.push({
          entryTime: position.entryTime,
          exitTime: hitSl || hitTp ? bar.time : nextBar.time,
          entryPrice: round(position.entryPrice, 2),
          exitPrice: round(exitPrice, 2),
          returnPct: round(ret * 100, 2),
          pnl: round(pnl, 2),
          outOfSample: position.entryIndex >= splitIdx,
          reason: hitSl ? 'Stop Loss' : hitTp ? 'Take Profit' : 'Trend Exit',
        });
        position = null;
      }
    } else {
      let signal = false;
      if (strategy === 'EMA Trend') {
        signal = ema10[i] > ema20[i] && ema20[i] > ema50[i] && bars[i - 1].close <= ema20[i - 1] && bar.close > ema20[i];
      } else if (strategy === 'Breakout') {
        let hh = -Infinity;
        for (let j = i - 20; j < i; j++) if (bars[j].high > hh) hh = bars[j].high;
        signal = bar.close > hh;
      } else {
        // Pullback
        signal = ema20[i] > ema50[i] && bar.low <= ema20[i] * 1.005 && bar.close > bar.open;
      }

      if (signal) {
        // Causal execution on NEXT bar open
        const entryPrice = nextBar.open * (1 + feeRate);
        position = {
          entryIndex: i + 1,
          entryTime: nextBar.time,
          entryPrice,
          sl: entryPrice * (1 - stopLossPct / 100),
          tp: entryPrice * (1 + takeProfitPct / 100),
          allocated: equity * 0.95,
        };
      }
    }

    if (equity > peakEquity) peakEquity = equity;
    const dd = ((peakEquity - equity) / peakEquity) * 100;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    equityCurve.push({ time: bar.time, equity: round(equity, 2), outOfSample: i >= splitIdx });
    barReturns.push(prevEquity > 0 ? (equity - prevEquity) / prevEquity : 0);
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const avgWinPct = wins.length ? wins.reduce((s, t) => s + t.returnPct, 0) / wins.length : 0;
  const avgLossPct = losses.length ? losses.reduce((s, t) => s + t.returnPct, 0) / losses.length : 0;
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
  const expectancyPct = (winRate / 100) * avgWinPct + (1 - winRate / 100) * avgLossPct;

  // Max consecutive losses
  let curStreak = 0;
  let maxConsecutiveLosses = 0;
  for (const t of trades) {
    if (t.pnl <= 0) {
      curStreak += 1;
      if (curStreak > maxConsecutiveLosses) maxConsecutiveLosses = curStreak;
    } else curStreak = 0;
  }

  // Sharpe & Sortino (annualized on active bar returns)
  const meanR = barReturns.reduce((s, r) => s + r, 0) / Math.max(barReturns.length, 1);
  const stdR = Math.sqrt(barReturns.reduce((s, r) => s + Math.pow(r - meanR, 2), 0) / Math.max(barReturns.length, 1));
  const downR = barReturns.filter((r) => r < 0);
  const downStd = Math.sqrt(downR.reduce((s, r) => s + r * r, 0) / Math.max(downR.length, 1));
  const sharpe = stdR > 0 ? (meanR / stdR) * Math.sqrt(252) : 0;
  const sortino = downStd > 0 ? (meanR / downStd) * Math.sqrt(252) : 0;

  const oosTrades = trades.filter((t) => t.outOfSample);
  const oosWinRate = oosTrades.length ? (oosTrades.filter((t) => t.pnl > 0).length / oosTrades.length) * 100 : null;

  return {
    ready: true,
    strategy,
    dataMode: 'HISTORICAL_BACKTEST_ONLY',
    totalTrades: trades.length,
    winRate: round(winRate, 1),
    profitFactor: round(profitFactor, 2),
    expectancyPct: round(expectancyPct, 2),
    maxDrawdownPct: round(maxDrawdownPct, 2),
    avgWinPct: round(avgWinPct, 2),
    avgLossPct: round(avgLossPct, 2),
    totalReturnPct: round(((equity - initialCapital) / initialCapital) * 100, 2),
    sharpeRatio: round(sharpe, 2),
    sortinoRatio: round(sortino, 2),
    exposurePct: round((barsInMarket / Math.max(1, bars.length - 51)) * 100, 1),
    maxConsecutiveLosses,
    outOfSampleTrades: oosTrades.length,
    outOfSampleWinRate: oosWinRate != null ? round(oosWinRate, 1) : null,
    equityCurve,
    trades: trades.slice(-15).reverse(),
    methodologyNotes: [
      `รวมค่าธรรมเนียม ${feePct}% + Slippage ${slippagePct}% ต่อขา`,
      'ป้องกัน Look-ahead Bias: คำนวณสัญญาณที่ราคาปิดแท่ง i และเข้าซื้อที่ราคาเปิดแท่ง i+1',
      'แบ่ง In-Sample 70% / Out-of-Sample 30% — ผล Backtest แยกขาดจาก Paper/Live Trading และไม่รับประกันผลตอบแทนในอนาคต',
    ],
  };
}
