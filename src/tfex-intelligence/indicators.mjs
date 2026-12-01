export function ema(values, period) {
  if (values.length < period) return null;
  const weight = 2 / (period + 1);
  let result = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  for (let index = period; index < values.length; index++) result += (values[index] - result) * weight;
  return result;
}

export function atr(bars, period = 14) {
  const ranges = bars.slice(1).map(({ high, low }, index) =>
    Math.max(high - low, Math.abs(high - bars[index].close), Math.abs(low - bars[index].close)));
  if (ranges.length < period) return null;
  let value = ranges.slice(0, period).reduce((sum, range) => sum + range, 0) / period;
  for (const range of ranges.slice(period)) value += (range - value) / period;
  return value;
}

export function vwap(bars) {
  if (!bars.length || bars.some(bar => !Number.isFinite(bar.volume) || bar.volume < 0)) return null;
  const volume = bars.reduce((sum, bar) => sum + bar.volume, 0);
  return volume > 0 ? bars.reduce((sum, bar) => sum + (bar.high + bar.low + bar.close) / 3 * bar.volume, 0) / volume : null;
}

export function pivots({ high, low, close }) {
  const pp = (high + low + close) / 3;
  const range = high - low;
  return {
    PP: pp, R1: 2 * pp - low, S1: 2 * pp - high, R2: pp + range, S2: pp - range,
    H3: close + range * 1.1 / 4, H4: close + range * 1.1 / 2,
    L3: close - range * 1.1 / 4, L4: close - range * 1.1 / 2,
  };
}

export function median(values) {
  if (!values.length || values.some(value => !Number.isFinite(value))) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return (sorted[middle] + sorted[sorted.length - 1 - middle]) / 2;
}

// All inputs are carried in exchange ticks for arithmetic across both products.
export function ticks(price, tickSize, round = Math.round) {
  const raw = price / tickSize;
  return round(Number(raw.toFixed(8)));
}

export function tickPrice(value, tickSize) {
  return Number((value * tickSize).toFixed(8));
}
