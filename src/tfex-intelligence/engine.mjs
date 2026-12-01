import { atr, ema, median, pivots, tickPrice, ticks, vwap } from './indicators.mjs';
import { costReady, tradeEconomics } from './risk.mjs';

export const FRAMES = { '5m': 300, '15m': 900, '60m': 3600 };
export const SCORE_LIMITS = { trend: 25, pivot: 20, priceAction: 20, rr: 15, volume: 10, volatility: 10 };
export const DEFAULT_THRESHOLDS = { candidate: 80, confirmation: 65 };
export const ENGINE_VERSION = 'tfex-intelligence-1';

export function closedBars(bars, asOf, frame) {
  return (bars ?? []).filter(bar => Number.isSafeInteger(bar.time) &&
    bar.time + frame <= asOf && (bar.closedAt == null || bar.closedAt === bar.time + frame) &&
    [bar.open, bar.high, bar.low, bar.close].every(price => Number.isFinite(price) && price > 0) &&
    bar.high >= Math.max(bar.open, bar.close) && bar.low <= Math.min(bar.open, bar.close))
    .toSorted((a, b) => a.time - b.time).filter((bar, index, all) => index === 0 || bar.time !== all[index - 1].time);
}

const isAbove = (value, level, dir) => (value - level) * dir > 0;
const touches = (bar, level) => bar.low <= level && bar.high >= level;

function context(bars) {
  const closes = bars.map(bar => bar.close);
  return { bar: bars.at(-1), fast: ema(closes, 20), middle: ema(closes, 50),
    slow: ema(closes, 200), slope: ema(closes.slice(0, -3), 20), atr: atr(bars) };
}

function findPattern(side, levels, five, fifteen) {
  const dir = side === 'LONG' ? 1 : -1;
  const [a, b] = five.slice(-2);
  const primary = dir > 0 ? levels.H4 : levels.L4;
  const reversible = dir > 0 ? levels.L3 : levels.H3;
  const impulse = Math.abs(b.close - b.open) / Math.max(b.high - b.low, Number.EPSILON);
  const bullish = isAbove(b.close, b.open, dir);
  if (isAbove(a.close, primary, dir) && isAbove(b.close, primary, dir) &&
      (touches(b, primary) || Math.abs(b.close - primary) <= fifteen.atr * .45)) {
    return { type: 'BREAKOUT', anchor: primary, impulse, structureStop: dir > 0 ? b.low : b.high };
  }
  if (isAbove(fifteen.fast, fifteen.middle, dir) && isAbove(b.close, fifteen.fast, dir) && touches(b, fifteen.fast) && bullish) {
    return { type: 'PULLBACK', anchor: fifteen.fast, impulse, structureStop: dir > 0 ? b.low : b.high };
  }
  const swept = dir > 0 ? b.low < reversible : b.high > reversible;
  if (swept && isAbove(b.close, reversible, dir) && bullish) {
    return { type: 'REVERSAL', anchor: reversible, impulse, structureStop: dir > 0 ? b.low : b.high };
  }
  return null;
}

function makeSetup(side, pattern, five, fifteen, hourly, levels, contract, sessionBars, asOf, expiresAt) {
  const dir = side === 'LONG' ? 1 : -1;
  const { tickSize } = contract;
  const bar = five.at(-1);
  const anchorTick = ticks(pattern.anchor, tickSize);
  const room = Math.max(2, ticks(fifteen.atr * .3, tickSize, Math.ceil));
  const entryTicks = [anchorTick, anchorTick + dir * room].sort((a, b) => a - b);
  const worst = entryTicks[dir > 0 ? 1 : 0];
  const stopTicks = dir > 0 ? Math.min(ticks(pattern.structureStop, tickSize, Math.floor) - 1, anchorTick - room)
    : Math.max(ticks(pattern.structureStop, tickSize, Math.ceil) + 1, anchorTick + room);
  const span = Math.abs(worst - stopTicks);
  const feeTicks = Math.ceil((2 * contract.feePerSide) / (tickSize * contract.multiplier) + 2 * contract.slippageTicks);
  const prices = value => tickPrice(value, tickSize);
  const setup = {
    side, type: pattern.type, entry: prices(worst), zone: entryTicks.map(prices), trigger: prices(anchorTick),
    invalidation: prices(stopTicks), stop: prices(stopTicks),
    tp1: prices(worst + dir * Math.ceil(1.75 * (span + feeTicks) + feeTicks)),
    tp2: prices(worst + dir * Math.ceil(2.75 * (span + feeTicks) + feeTicks)),
    createdAt: asOf, expiresAt,
  };
  const first = tradeEconomics({ ...setup, target: setup.tp1 }, contract);
  const second = tradeEconomics({ ...setup, target: setup.tp2 }, contract);
  if (!first || !second) return null;
  const match = (timeframe, level) => isAbove(timeframe.bar.close, level, dir);
  const trend60 = match(hourly, hourly.fast) && isAbove(hourly.fast, hourly.middle, dir);
  const mainTrend = isAbove(hourly.middle, hourly.slow, dir);
  const trend15 = match(fifteen, fifteen.middle) && isAbove(fifteen.fast, fifteen.slope, dir);
  const classical = ['PP', 'R1', 'S1', 'R2', 'S2'].some(key => Math.abs(levels[key] - pattern.anchor) <= fifteen.atr * .65);
  const cam = ['H3', 'H4', 'L3', 'L4'].some(key => Math.abs(levels[key] - pattern.anchor) <= fifteen.atr * .65);
  const sessionVwap = vwap(sessionBars);
  const normalVolume = median(five.slice(-21, -1).map(item => item.volume));
  const relativeVolume = normalVolume > 0 && Number.isFinite(bar.volume) ? bar.volume / normalVolume : null;
  const atrTicks = fifteen.atr / tickSize;
  const volatilityValid = atrTicks >= 4 && atrTicks <= 130 && span <= atrTicks * 3;
  const awards = {
    trend: (trend60 ? 10 : 0) + (mainTrend ? 7 : 0) + (trend15 ? 8 : 0),
    pivot: (cam ? 10 : 0) + (classical ? 6 : 0) + (sessionVwap !== null && isAbove(bar.close, sessionVwap, dir) ? 4 : 0),
    priceAction: 14 + (pattern.impulse >= .45 ? 6 : 0),
    rr: second.rr >= 2.5 ? 15 : second.rr >= 1.5 ? 8 : 0,
    volume: relativeVolume >= 1.25 ? 10 : relativeVolume >= 1 ? 6 : 0,
    volatility: volatilityValid ? 10 : 0,
  };
  const reasons = {
    trend: `60 นาที ${trend60 ? 'ตรง' : 'ไม่ตรง'}ฝั่ง · EMA50/200 ${mainTrend ? 'เรียงตาม' : 'สวน'}ฝั่ง · 15 นาที ${trend15 ? 'สอดคล้อง' : 'ยังไม่สอดคล้อง'}`,
    pivot: `Camarilla ${cam ? 'ใกล้' : 'ห่าง'}จุดเข้า · Classic ${classical ? 'ใกล้' : 'ห่าง'} · VWAP ${sessionVwap === null ? 'ไม่พร้อม' : isAbove(bar.close, sessionVwap, dir) ? 'ตรงฝั่ง' : 'สวนฝั่ง'}`,
    priceAction: `รูปแบบ ${pattern.type} · ตัวแท่งคิดเป็น ${Math.round(pattern.impulse * 100)}% ของช่วงแท่ง`,
    rr: `TP1 ${first.rr.toFixed(2)}R · TP2 ${second.rr.toFixed(2)}R หลังต้นทุน`,
    volume: relativeVolume === null ? 'ปริมาณอ้างอิงไม่พอ' : `วอลุ่ม ${relativeVolume.toFixed(2)} เท่าของมัธยฐาน 20 แท่งก่อนหน้า`,
    volatility: `ATR ${atrTicks.toFixed(1)} tick · ${volatilityValid ? 'ผ่าน' : 'นอกเกณฑ์'}`,
  };
  return { ...setup, rr: { tp1: first.rr, tp2: second.rr }, cost: first.cost, risk: first.risk, awards, reasons,
    score: Object.values(awards).reduce((sum, value) => sum + value, 0), valid: volatilityValid && span > 0 && first.rr >= 1.5 };
}

export function scanSetup(input, thresholds = DEFAULT_THRESHOLDS) {
  const { asOf, contract, previous, session, quality } = input;
  const wait = (reason, extra = {}) => ({ side: 'WAIT', status: 'NO_TRADE', reason, ...extra });
  if (!['LIVE', 'DEMO', 'REPLAY'].includes(quality)) return wait(quality === 'DELAYED' ? 'DELAYED_DATA' : 'STALE_DATA');
  if (!costReady(contract) || !session || session.end <= asOf || session.start > asOf) return wait('METADATA_OR_SESSION');
  const history = Object.fromEntries(Object.entries(FRAMES).map(([name, seconds]) => [name, closedBars(input.frames?.[name], asOf, seconds)]));
  if (history['5m'].length < 21 || history['15m'].length < 53 || history['60m'].length < 200 ||
      !previous || ![previous.high, previous.low, previous.close].every(Number.isFinite) ||
      previous.high <= previous.low || previous.close < previous.low || previous.close > previous.high) return wait('INSUFFICIENT_HISTORY');
  const five = history['5m'], fifteen = context(history['15m']), hourly = context(history['60m']);
  const sessionBars = five.filter(bar => bar.time >= session.start);
  if (sessionBars.length < 2 || asOf - (five.at(-1).closedAt ?? five.at(-1).time + FRAMES['5m']) > 360) return wait('INSUFFICIENT_SESSION');
  const levels = pivots(previous);
  const vwapValue = vwap(sessionBars);
  const overlays = { ...levels, EMA20: fifteen.fast, EMA50: fifteen.middle, EMA200: fifteen.slow, VWAP: vwapValue, ATR: fifteen.atr };
  const candidates = ['LONG', 'SHORT'].flatMap(side => {
    const pattern = findPattern(side, levels, five, fifteen);
    if (!pattern) return [];
    const expiresAt = Math.min(session.end, asOf + 2700);
    const setup = makeSetup(side, pattern, five, fifteen, hourly, levels, contract, sessionBars, asOf, expiresAt);
    return setup ? [{ ...setup, manageUntil: session.end }] : [];
  }).toSorted((a, b) => b.score - a.score);
  const setup = candidates[0] ?? null;
  if (!setup) return wait('NO_PATTERN', { overlays });
  if (!setup.valid || setup.score < thresholds.confirmation) return wait('NO_TRADE_ZONE', { overlays, score: setup.score, awards: setup.awards, reasons: setup.reasons });
  if (setup.score < thresholds.candidate) return { side: 'WAIT', status: 'WAIT_CONFIRMATION', reason: 'SCORE_BELOW_CANDIDATE', setup, overlays, score: setup.score };
  return { side: setup.side, status: 'CANDIDATE', setup, overlays, score: setup.score };
}
