/**
 * NUGAOM Global Research Studio — Deterministic Quantitative Technical Analysis Engine
 * Computes ALL indicators, structure, patterns, and optional SMC strictly from OHLCV bars.
 * Zero LLM hallucinated numbers. Causal (no look-ahead bias).
 */

const round = (v, d = 2) => (Number.isFinite(v) ? Number(v.toFixed(d)) : null);

export function calcSMA(bars, period) {
  if (!Array.isArray(bars) || bars.length < period) return [];
  const out = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) out.push({ time: bars[i].time, value: round(sum / period, 4) });
  }
  return out;
}

export function calcEMA(bars, period) {
  if (!Array.isArray(bars) || bars.length < period) return [];
  let ema = 0;
  for (let i = 0; i < period; i++) ema += bars[i].close;
  ema /= period;
  const k = 2 / (period + 1);
  const out = [{ time: bars[period - 1].time, value: round(ema, 4) }];
  for (let i = period; i < bars.length; i++) {
    ema = bars[i].close * k + ema * (1 - k);
    out.push({ time: bars[i].time, value: round(ema, 4) });
  }
  return out;
}

export function calcRSI(bars, period = 14) {
  if (!Array.isArray(bars) || bars.length <= period) return [];
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    if (diff > 0) avgGain += diff;
    else avgLoss += Math.abs(diff);
  }
  avgGain /= period;
  avgLoss /= period;
  const out = [];
  const rsiVal = (g, l) => (l === 0 ? 100 : 100 - 100 / (1 + g / l));
  out.push({ time: bars[period].time, value: round(rsiVal(avgGain, avgLoss), 2) });
  for (let i = period + 1; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out.push({ time: bars[i].time, value: round(rsiVal(avgGain, avgLoss), 2) });
  }
  return out;
}

export function calcMACD(bars, fast = 12, slow = 26, signalPeriod = 9) {
  if (!Array.isArray(bars) || bars.length < slow + signalPeriod) return [];
  const fastMap = new Map(calcEMA(bars, fast).map((p) => [p.time, p.value]));
  const slowSeries = calcEMA(bars, slow);
  const macdLine = slowSeries
    .filter((p) => fastMap.has(p.time))
    .map((p) => ({ time: p.time, macd: fastMap.get(p.time) - p.value }));
  if (macdLine.length < signalPeriod) return [];
  let sig = 0;
  for (let i = 0; i < signalPeriod; i++) sig += macdLine[i].macd;
  sig /= signalPeriod;
  const k = 2 / (signalPeriod + 1);
  const out = [];
  for (let i = signalPeriod - 1; i < macdLine.length; i++) {
    if (i > signalPeriod - 1) sig = macdLine[i].macd * k + sig * (1 - k);
    out.push({
      time: macdLine[i].time,
      macd: round(macdLine[i].macd, 4),
      signal: round(sig, 4),
      histogram: round(macdLine[i].macd - sig, 4),
    });
  }
  return out;
}

export function calcBollinger(bars, period = 20, mult = 2) {
  if (!Array.isArray(bars) || bars.length < period) return { upper: [], middle: [], lower: [] };
  const upper = [];
  const middle = [];
  const lower = [];
  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += bars[j].close;
    const mean = sum / period;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = bars[j].close - mean;
      variance += d * d;
    }
    const std = Math.sqrt(variance / period);
    const time = bars[i].time;
    middle.push({ time, value: round(mean, 4) });
    upper.push({ time, value: round(mean + mult * std, 4) });
    lower.push({ time, value: round(mean - mult * std, 4) });
  }
  return { upper, middle, lower };
}

export function calcATR(bars, period = 14) {
  if (!Array.isArray(bars) || bars.length <= period) return [];
  const trs = [];
  for (let i = 1; i < bars.length; i++) {
    const h = bars[i].high;
    const l = bars[i].low;
    const pc = bars[i - 1].close;
    trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const out = [{ time: bars[period].time, value: round(atr, 4) }];
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    out.push({ time: bars[i + 1].time, value: round(atr, 4) });
  }
  return out;
}

export function calcADX(bars, period = 14) {
  if (!Array.isArray(bars) || bars.length < period * 2 + 1) return [];
  const dmPlus = [];
  const dmMinus = [];
  const tr = [];
  for (let i = 1; i < bars.length; i++) {
    const up = bars[i].high - bars[i - 1].high;
    const down = bars[i - 1].low - bars[i].low;
    dmPlus.push(up > down && up > 0 ? up : 0);
    dmMinus.push(down > up && down > 0 ? down : 0);
    tr.push(
      Math.max(
        bars[i].high - bars[i].low,
        Math.abs(bars[i].high - bars[i - 1].close),
        Math.abs(bars[i].low - bars[i - 1].close)
      )
    );
  }
  let sTr = tr.slice(0, period).reduce((a, b) => a + b, 0);
  let sPlus = dmPlus.slice(0, period).reduce((a, b) => a + b, 0);
  let sMinus = dmMinus.slice(0, period).reduce((a, b) => a + b, 0);
  const dxList = [];
  for (let i = period; i < tr.length; i++) {
    sTr = sTr - sTr / period + tr[i];
    sPlus = sPlus - sPlus / period + dmPlus[i];
    sMinus = sMinus - sMinus / period + dmMinus[i];
    const diPlus = sTr === 0 ? 0 : (100 * sPlus) / sTr;
    const diMinus = sTr === 0 ? 0 : (100 * sMinus) / sTr;
    const dx = diPlus + diMinus === 0 ? 0 : (100 * Math.abs(diPlus - diMinus)) / (diPlus + diMinus);
    dxList.push({ time: bars[i + 1].time, dx, diPlus, diMinus });
  }
  if (dxList.length < period) return [];
  let adx = dxList.slice(0, period).reduce((a, b) => a + b.dx, 0) / period;
  const out = [{ time: dxList[period - 1].time, value: round(adx, 2), diPlus: round(dxList[period - 1].diPlus, 2), diMinus: round(dxList[period - 1].diMinus, 2) }];
  for (let i = period; i < dxList.length; i++) {
    adx = (adx * (period - 1) + dxList[i].dx) / period;
    out.push({ time: dxList[i].time, value: round(adx, 2), diPlus: round(dxList[i].diPlus, 2), diMinus: round(dxList[i].diMinus, 2) });
  }
  return out;
}

export function calcStochastic(bars, kPeriod = 14, dPeriod = 3) {
  if (!Array.isArray(bars) || bars.length < kPeriod + dPeriod) return [];
  const rawK = [];
  for (let i = kPeriod - 1; i < bars.length; i++) {
    let hh = -Infinity;
    let ll = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (bars[j].high > hh) hh = bars[j].high;
      if (bars[j].low < ll) ll = bars[j].low;
    }
    const kVal = hh === ll ? 50 : ((bars[i].close - ll) / (hh - ll)) * 100;
    rawK.push({ time: bars[i].time, k: kVal });
  }
  const out = [];
  for (let i = dPeriod - 1; i < rawK.length; i++) {
    let sum = 0;
    for (let j = i - dPeriod + 1; j <= i; j++) sum += rawK[j].k;
    out.push({ time: rawK[i].time, k: round(rawK[i].k, 2), d: round(sum / dPeriod, 2) });
  }
  return out;
}

export function calcVWAP(bars) {
  if (!Array.isArray(bars) || bars.length === 0) return [];
  let cumPV = 0;
  let cumV = 0;
  return bars.map((b) => {
    const tp = (b.high + b.low + b.close) / 3;
    const v = Math.max(b.volume || 1, 1);
    cumPV += tp * v;
    cumV += v;
    return { time: b.time, value: round(cumPV / cumV, 4) };
  });
}

export function calcVolumeProfile(bars, bins = 18) {
  if (!Array.isArray(bars) || bars.length === 0) return { poc: null, valueAreaHigh: null, valueAreaLow: null, levels: [] };
  const slice = bars.slice(-90);
  let minP = Infinity;
  let maxP = -Infinity;
  for (const b of slice) {
    if (b.low < minP) minP = b.low;
    if (b.high > maxP) maxP = b.high;
  }
  if (maxP <= minP) return { poc: round(minP), valueAreaHigh: round(maxP), valueAreaLow: round(minP), levels: [] };
  const step = (maxP - minP) / bins;
  const buckets = Array.from({ length: bins }, (_, idx) => ({
    price: round(minP + step * (idx + 0.5), 2),
    volume: 0,
  }));
  let totalVol = 0;
  for (const b of slice) {
    const tp = (b.high + b.low + b.close) / 3;
    const idx = Math.min(bins - 1, Math.max(0, Math.floor((tp - minP) / step)));
    const vol = b.volume || 0;
    buckets[idx].volume += vol;
    totalVol += vol;
  }
  let pocIdx = 0;
  for (let i = 1; i < buckets.length; i++) {
    if (buckets[i].volume > buckets[pocIdx].volume) pocIdx = i;
  }
  // Value Area 70% around POC
  let accVol = buckets[pocIdx].volume;
  let lowIdx = pocIdx;
  let highIdx = pocIdx;
  while (accVol < totalVol * 0.7 && (lowIdx > 0 || highIdx < bins - 1)) {
    const leftVol = lowIdx > 0 ? buckets[lowIdx - 1].volume : -1;
    const rightVol = highIdx < bins - 1 ? buckets[highIdx + 1].volume : -1;
    if (rightVol >= leftVol && highIdx < bins - 1) {
      highIdx += 1;
      accVol += buckets[highIdx].volume;
    } else if (lowIdx > 0) {
      lowIdx -= 1;
      accVol += buckets[lowIdx].volume;
    } else break;
  }
  return {
    poc: buckets[pocIdx].price,
    valueAreaHigh: buckets[highIdx].price,
    valueAreaLow: buckets[lowIdx].price,
    levels: buckets,
  };
}

export function calcPivotPoints(bars) {
  if (!Array.isArray(bars) || bars.length < 2) return null;
  const prev = bars[bars.length - 2];
  const h = prev.high;
  const l = prev.low;
  const c = prev.close;
  const range = h - l;
  const p = (h + l + c) / 3;
  return {
    classic: {
      p: round(p, 2),
      r1: round(2 * p - l, 2),
      r2: round(p + range, 2),
      s1: round(2 * p - h, 2),
      s2: round(p - range, 2),
    },
    camarilla: {
      r4: round(c + (range * 1.1) / 2, 2),
      r3: round(c + (range * 1.1) / 4, 2),
      s3: round(c - (range * 1.1) / 4, 2),
      s4: round(c - (range * 1.1) / 2, 2),
    },
  };
}

/**
 * Strictly causal confirmed swing detection: a pivot at index `i` is only confirmed
 * after `rightBars` subsequent bars have closed (prevents look-ahead bias).
 */
export function detectSwings(bars, leftBars = 3, rightBars = 3) {
  const highs = [];
  const lows = [];
  for (let i = leftBars; i < bars.length - rightBars; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - leftBars; j <= i + rightBars; j++) {
      if (j === i) continue;
      if (bars[j].high >= bars[i].high) isHigh = false;
      if (bars[j].low <= bars[i].low) isLow = false;
    }
    if (isHigh) highs.push({ index: i, confirmedAtIndex: i + rightBars, time: bars[i].time, price: bars[i].high });
    if (isLow) lows.push({ index: i, confirmedAtIndex: i + rightBars, time: bars[i].time, price: bars[i].low });
  }
  return { highs, lows };
}

export function calcFibonacciLevels(bars, lookback = 60) {
  if (!Array.isArray(bars) || bars.length < 10) return null;
  const slice = bars.slice(-lookback);
  let high = -Infinity;
  let low = Infinity;
  for (const b of slice) {
    if (b.high > high) high = b.high;
    if (b.low < low) low = b.low;
  }
  const diff = high - low;
  return {
    swingHigh: round(high, 2),
    swingLow: round(low, 2),
    levels: [
      { ratio: '0.0%', price: round(high, 2) },
      { ratio: '23.6%', price: round(high - diff * 0.236, 2) },
      { ratio: '38.2%', price: round(high - diff * 0.382, 2) },
      { ratio: '50.0%', price: round(high - diff * 0.5, 2) },
      { ratio: '61.8%', price: round(high - diff * 0.618, 2) },
      { ratio: '78.6%', price: round(high - diff * 0.786, 2) },
      { ratio: '100.0%', price: round(low, 2) },
    ],
  };
}

export function analyzeTechnicals(bars, { timeframe = '1D', includeSmc = true } = {}) {
  if (!Array.isArray(bars) || bars.length < 30) {
    return { ready: false, reason: 'ข้อมูล OHLCV ไม่เพียงพอ (ต้องมีอย่างน้อย 30 แท่ง)' };
  }
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2];

  const ema10 = calcEMA(bars, 10);
  const ema20 = calcEMA(bars, 20);
  const ema50 = calcEMA(bars, 50);
  const ema100 = calcEMA(bars, 100);
  const ema200 = calcEMA(bars, 200);
  const sma20 = calcSMA(bars, 20);
  const sma50 = calcSMA(bars, 50);
  const sma200 = calcSMA(bars, 200);
  const rsi = calcRSI(bars, 14);
  const macd = calcMACD(bars, 12, 26, 9);
  const bb = calcBollinger(bars, 20, 2);
  const atr = calcATR(bars, 14);
  const adx = calcADX(bars, 14);
  const stoch = calcStochastic(bars, 14, 3);
  const vwap = calcVWAP(bars);
  const volProfile = calcVolumeProfile(bars);
  const pivots = calcPivotPoints(bars);
  const fib = calcFibonacciLevels(bars);
  const swings = detectSwings(bars, 3, 3);

  const lastVal = (arr) => (arr.length ? arr[arr.length - 1].value : null);
  const lastEma20 = lastVal(ema20);
  const lastEma50 = lastVal(ema50);
  const lastEma200 = lastVal(ema200);
  const lastRsi = lastVal(rsi);
  const lastMacd = macd.length ? macd[macd.length - 1] : null;
  const lastAtr = lastVal(atr);
  const lastAdx = adx.length ? adx[adx.length - 1] : null;
  const lastStoch = stoch.length ? stoch[stoch.length - 1] : null;
  const lastVwap = lastVal(vwap);
  const lastBbUpper = lastVal(bb.upper);
  const lastBbLower = lastVal(bb.lower);

  // Market Trend
  let trend = 'Sideways / Consolidation';
  let trendBias = 'Neutral';
  if (lastEma20 && lastEma50 && last.close > lastEma20 && lastEma20 > lastEma50 && (!lastEma200 || last.close > lastEma200)) {
    trend = 'Strong Uptrend';
    trendBias = 'Bullish';
  } else if (lastEma20 && lastEma50 && last.close > lastEma50) {
    trend = 'Mild Uptrend';
    trendBias = 'Bullish';
  } else if (lastEma20 && lastEma50 && last.close < lastEma20 && lastEma20 < lastEma50) {
    trend = 'Downtrend';
    trendBias = 'Bearish';
  }

  // Momentum
  let momentum = 'Neutral';
  if (lastRsi != null) {
    if (lastRsi >= 70) momentum = 'Overbought (Strong Bullish)';
    else if (lastRsi >= 55) momentum = 'Bullish Momentum';
    else if (lastRsi <= 30) momentum = 'Oversold (Weak)';
    else if (lastRsi <= 45) momentum = 'Bearish Momentum';
  }

  // Volatility
  const atrPct = lastAtr ? round((lastAtr / last.close) * 100, 2) : null;
  const volatility = atrPct == null ? 'N/A' : atrPct >= 3.2 ? 'High Volatility' : atrPct >= 1.6 ? 'Moderate Volatility' : 'Low Volatility';

  // Volume confirmation
  const avgVol20 = bars.slice(-21, -1).reduce((s, b) => s + (b.volume || 0), 0) / Math.max(1, Math.min(20, bars.length - 1));
  const volRatio = avgVol20 > 0 ? round(last.volume / avgVol20, 2) : 1;
  const volumeConfirmation = volRatio >= 1.35 ? 'High Volume Confirmation' : volRatio <= 0.7 ? 'Low Volume (Weak Conviction)' : 'Normal Volume';

  // Structure HH/HL/LH/LL from confirmed swings
  const lastTwoHighs = swings.highs.slice(-2);
  const lastTwoLows = swings.lows.slice(-2);
  const structureTags = [];
  if (lastTwoHighs.length === 2) {
    structureTags.push(lastTwoHighs[1].price > lastTwoHighs[0].price ? 'HH (Higher High)' : 'LH (Lower High)');
  }
  if (lastTwoLows.length === 2) {
    structureTags.push(lastTwoLows[1].price > lastTwoLows[0].price ? 'HL (Higher Low)' : 'LL (Lower Low)');
  }

  // Support & Resistance from confirmed swings
  const supports = swings.lows
    .filter((s) => s.price < last.close)
    .sort((a, b) => b.price - a.price)
    .slice(0, 3)
    .map((s) => ({ price: round(s.price, 2), time: s.time, kind: 'Confirmed Swing Low' }));
  const resistances = swings.highs
    .filter((s) => s.price > last.close)
    .sort((a, b) => a.price - b.price)
    .slice(0, 3)
    .map((s) => ({ price: round(s.price, 2), time: s.time, kind: 'Confirmed Swing High' }));

  // Signals & Patterns (with Detection Rule, Timeframe, Timestamp, Confirmed vs Developing)
  const signals = [];
  const recent20High = Math.max(...bars.slice(-21, -1).map((b) => b.high));
  const recent20Low = Math.min(...bars.slice(-21, -1).map((b) => b.low));

  if (last.close > recent20High) {
    signals.push({
      name: '20-Bar Range Breakout',
      category: 'Breakout',
      bias: 'Bullish',
      status: volRatio >= 1.2 ? 'Confirmed' : 'Developing',
      timeframe,
      timestamp: last.time,
      rule: 'Close > Highest High(20) + Volume >= 1.2x AvgVol(20)',
      reason: `ราคาปิด ${last.close} ทะลุแนวต้าน 20 แท่ง (${round(recent20High, 2)}) ปริมาณซื้อขาย ${volRatio}x ของค่าเฉลี่ย`,
    });
  } else if (last.close < recent20Low) {
    signals.push({
      name: '20-Bar Breakdown',
      category: 'Breakout',
      bias: 'Bearish',
      status: volRatio >= 1.2 ? 'Confirmed' : 'Developing',
      timeframe,
      timestamp: last.time,
      rule: 'Close < Lowest Low(20)',
      reason: `ราคาปิด ${last.close} หลุดแนวรับ 20 แท่ง (${round(recent20Low, 2)})`,
    });
  }

  if (lastEma20 && lastEma50 && lastEma20 > lastEma50 && Math.abs(last.close - lastEma20) / lastEma20 <= 0.018 && last.close >= prev.close) {
    signals.push({
      name: 'EMA20 Trend Pullback',
      category: 'Pullback',
      bias: 'Bullish',
      status: 'Confirmed',
      timeframe,
      timestamp: last.time,
      rule: 'EMA20 > EMA50 & |Close - EMA20| <= 1.8% & Bullish Close',
      reason: `ราคาย่อทดสอบเส้น EMA20 (${round(lastEma20, 2)}) ในแนวโน้มขาขึ้นและเริ่มฟื้นตัว`,
    });
  }

  if (lastBbUpper && lastBbLower && (lastBbUpper - lastBbLower) / last.close < 0.065) {
    signals.push({
      name: 'Bollinger Squeeze / Consolidation',
      category: 'Consolidation',
      bias: 'Neutral',
      status: 'Developing',
      timeframe,
      timestamp: last.time,
      rule: 'BB Width (Upper - Lower) / Close < 6.5%',
      reason: 'ความผันผวนบีบตัวแคบลง เตรียมรอสัญญาณเลือกทิศทาง Breakout',
    });
  }

  // Pattern Detection: Double Top / Double Bottom / Bull Flag / Channel
  if (lastTwoHighs.length === 2 && Math.abs(lastTwoHighs[1].price - lastTwoHighs[0].price) / lastTwoHighs[0].price < 0.025 && last.close < lastTwoHighs[1].price) {
    signals.push({
      name: 'Double Top Watch',
      category: 'Chart Pattern',
      bias: 'Bearish',
      status: supports[0] && last.close < supports[0].price ? 'Confirmed' : 'Developing',
      timeframe,
      timestamp: lastTwoHighs[1].time,
      rule: 'Two Swing Highs within 2.5% tolerance',
      reason: `พบยอดสวิงคู่ใกล้ระดับ ${round(lastTwoHighs[0].price, 2)} และ ${round(lastTwoHighs[1].price, 2)} — รอยืนยันหากหลุด Neckline`,
    });
  }
  if (lastTwoLows.length === 2 && Math.abs(lastTwoLows[1].price - lastTwoLows[0].price) / lastTwoLows[0].price < 0.025 && last.close > lastTwoLows[1].price) {
    signals.push({
      name: 'Double Bottom Watch',
      category: 'Chart Pattern',
      bias: 'Bullish',
      status: resistances[0] && last.close > resistances[0].price ? 'Confirmed' : 'Developing',
      timeframe,
      timestamp: lastTwoLows[1].time,
      rule: 'Two Swing Lows within 2.5% tolerance',
      reason: `พบฐานสวิงคู่ใกล้ระดับ ${round(lastTwoLows[0].price, 2)} และ ${round(lastTwoLows[1].price, 2)} — รอยืนยันหากผ่าน Neckline`,
    });
  }
  if (trendBias === 'Bullish' && lastRsi && lastRsi > 48 && lastRsi < 66 && lastAdx && lastAdx.value >= 20) {
    signals.push({
      name: 'Ascending Trend Channel / Bull Flag Structure',
      category: 'Chart Pattern',
      bias: 'Bullish',
      status: 'Confirmed',
      timeframe,
      timestamp: last.time,
      rule: 'EMA20 > EMA50 & ADX >= 20 & RSI 48–66',
      reason: `โครงสร้างขาขึ้นแข็งแรง (ADX ${lastAdx.value}) และ RSI (${lastRsi}) ยังไม่เข้าเขต Overbought`,
    });
  }
  if (signals.length === 0) {
    signals.push({
      name: 'Range Consolidation',
      category: 'Consolidation',
      bias: 'Neutral',
      status: 'Confirmed',
      timeframe,
      timestamp: last.time,
      rule: 'Price inside 20-bar range without extreme RSI divergence',
      reason: `ราคาเคลื่อนไหวในกรอบ ${round(recent20Low, 2)} – ${round(recent20High, 2)} รอ Volume ยืนยันการเลือกทาง`,
    });
  }

  // Optional Smart Money Concepts (SMC) — strictly causal
  let smc = null;
  if (includeSmc) {
    const latestHigh = swings.highs[swings.highs.length - 1] || null;
    const latestLow = swings.lows[swings.lows.length - 1] || null;
    const bos =
      latestHigh && last.close > latestHigh.price
        ? { type: 'Bullish BOS', level: round(latestHigh.price, 2), time: last.time, status: 'Confirmed', rule: 'Close > Last Confirmed Swing High' }
        : latestLow && last.close < latestLow.price
          ? { type: 'Bearish BOS', level: round(latestLow.price, 2), time: last.time, status: 'Confirmed', rule: 'Close < Last Confirmed Swing Low' }
          : { type: 'No Fresh BOS', level: latestHigh ? round(latestHigh.price, 2) : null, time: last.time, status: 'Developing', rule: 'Waiting for close beyond last swing' };

    const choch =
      structureTags.includes('HH (Higher High)') && latestLow && last.close < latestLow.price
        ? { detected: true, type: 'Bearish CHoCH', level: round(latestLow.price, 2), status: 'Confirmed' }
        : structureTags.includes('LL (Lower Low)') && latestHigh && last.close > latestHigh.price
          ? { detected: true, type: 'Bullish CHoCH', level: round(latestHigh.price, 2), status: 'Confirmed' }
          : { detected: false, type: 'None', level: null, status: 'None' };

    // Fair Value Gap (3-candle imbalance, causal)
    let fvg = null;
    for (let i = bars.length - 1; i >= 3; i--) {
      if (bars[i].low > bars[i - 2].high) {
        fvg = { type: 'Bullish FVG', low: round(bars[i - 2].high, 2), high: round(bars[i].low, 2), time: bars[i - 1].time, status: 'Confirmed' };
        break;
      }
      if (bars[i].high < bars[i - 2].low) {
        fvg = { type: 'Bearish FVG', low: round(bars[i].high, 2), high: round(bars[i - 2].low, 2), time: bars[i - 1].time, status: 'Confirmed' };
        break;
      }
    }

    // Order Block (last opposing candle before impulse)
    let orderBlock = null;
    for (let i = bars.length - 2; i >= Math.max(2, bars.length - 25); i--) {
      const move = (bars[i + 1].close - bars[i + 1].open) / Math.max(bars[i + 1].open, 0.01);
      if (move > 0.018 && bars[i].close < bars[i].open) {
        orderBlock = { type: 'Bullish Order Block', low: round(bars[i].low, 2), high: round(bars[i].high, 2), time: bars[i].time };
        break;
      }
      if (move < -0.018 && bars[i].close > bars[i].open) {
        orderBlock = { type: 'Bearish Order Block', low: round(bars[i].low, 2), high: round(bars[i].high, 2), time: bars[i].time };
        break;
      }
    }

    const eq = fib ? (fib.swingHigh + fib.swingLow) / 2 : last.close;
    const zone = last.close > eq * 1.01 ? 'Premium Zone (>50% Range)' : last.close < eq * 0.99 ? 'Discount Zone (<50% Range)' : 'Equilibrium (~50% Range)';

    smc = {
      bos,
      choch,
      fvg: fvg || { type: 'No Unfilled Recent FVG', low: null, high: null, time: null, status: 'None' },
      orderBlock: orderBlock || { type: 'No Recent Impulse OB', low: null, high: null, time: null },
      liquidityZone: {
        buySide: resistances[0]?.price ?? round(recent20High, 2),
        sellSide: supports[0]?.price ?? round(recent20Low, 2),
      },
      premiumDiscount: { zone, equilibrium: round(eq, 2) },
    };
  }

  return {
    ready: true,
    timeframe,
    asOf: last.time,
    lastPrice: last.close,
    trend,
    trendBias,
    momentum,
    volatility,
    atrPct,
    volRatio,
    volumeConfirmation,
    structureTags,
    supports,
    resistances,
    signals,
    smc,
    pivots,
    fib,
    volProfile,
    snapshot: {
      ema10: lastVal(ema10),
      ema20: lastEma20,
      ema50: lastEma50,
      ema100: lastVal(ema100),
      ema200: lastEma200,
      sma20: lastVal(sma20),
      sma50: lastVal(sma50),
      sma200: lastVal(sma200),
      rsi14: lastRsi,
      macd: lastMacd,
      bbUpper: lastBbUpper,
      bbLower: lastBbLower,
      atr14: lastAtr,
      adx14: lastAdx,
      stoch: lastStoch,
      vwap: lastVwap,
    },
    series: { ema10, ema20, ema50, ema100, ema200, sma20, sma50, sma200, bb, vwap, rsi, macd },
  };
}
