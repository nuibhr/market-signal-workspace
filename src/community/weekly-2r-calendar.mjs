import { nativeTradingDay } from '../daytrade/calendar.mjs';
import { DR_NEW_SCHEDULE_EFFECTIVE_DAY, hasDrNightSession } from '../markets/dr-sessions.mjs';
import { newYorkParts } from '../market-data/fmp-us.mjs';

export const CANDLE_MS = 15 * 60_000;
export const PLAN_MS = 7 * 86_400_000;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const THAI_OFFSET = 7 * 60 * MINUTE_MS;

const thaiStock = [[585, 750], [825, 1005]];
const tfexIndex = [[585, 750], [825, 1020]];
const tfexOvernight = [1125, 1620]; // 18:45 bucket through 02:45 next calendar day.
const drOvernight = [1125, 1620];

// The 2026 SET/TFEX holidays are shared with the native scanner calendar.
// https://www.set.or.th/en/about/event-calendar/holiday?year=2027
const thaiHolidays2027 = new Set([
  '01-01', '02-22', '04-06', '04-13', '04-14', '04-15', '05-03', '05-04', '05-20',
  '06-03', '07-19', '07-28', '08-12', '10-13', '10-25', '12-06', '12-10', '12-31',
]);
// https://www.nyse.com/trade/hours-calendars
const usHolidays = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19',
  '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18',
  '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
]);
const usEarlyClosures = new Set(['2026-11-27', '2026-12-24', '2027-11-26']);

function thaiWindows(asset, day) {
  if (asset.id === 'thai') return thaiStock;
  if (asset.id === 'dr') {
    const windows = day >= DR_NEW_SCHEDULE_EFFECTIVE_DAY ? [[465, 1005]] : thaiStock;
    return hasDrNightSession(asset.symbol) ? [...windows, drOvernight] : windows;
  }
  if (/^S50[A-Z]\d{2}$/.test(asset.symbol)) return tfexIndex;
  if (/^(GO|SVF|USD)[A-Z]\d{2}$/.test(asset.symbol)) {
    return [[day >= '2026-11-16' ? 480 : 585, 1020], tfexOvernight];
  }
  return null;
}

function marketDay(asset, utcDay) {
  const weekday = new Date(utcDay).getUTCDay();
  const day = new Date(utcDay).toISOString().slice(0, 10);
  const year = day.slice(0, 4);
  if (year !== '2026' && year !== '2027') return null;
  if (weekday === 0 || weekday === 6) return [];
  if (asset.id === 'us') {
    if (usHolidays.has(day)) return [];
    const noonUtc = utcDay + 12 * 60 * MINUTE_MS;
    const utcOffset = (12 * 60 - newYorkParts(noonUtc).minutes) * MINUTE_MS;
    return [[utcDay + utcOffset + 570 * MINUTE_MS, utcDay + utcOffset + (usEarlyClosures.has(day) ? 780 : 960) * MINUTE_MS]];
  }
  if (year === '2026' ? nativeTradingDay(utcDay / 1000).closedReason : thaiHolidays2027.has(day.slice(5))) return [];
  return thaiWindows(asset, day)?.map(([start, end]) => [
    utcDay - THAI_OFFSET + start * MINUTE_MS, utcDay - THAI_OFFSET + end * MINUTE_MS,
  ]) ?? null;
}

export function* weekly2RSlots(asset, from, through) {
  // Include the prior date's evening session when the plan starts after midnight.
  const offset = asset.id === 'us' ? -5 * 60 * MINUTE_MS : THAI_OFFSET;
  const firstDay = Math.floor((from + offset) / DAY_MS) * DAY_MS - (asset.id === 'us' ? 0 : DAY_MS);
  const lastDay = Math.floor((through + offset + (asset.id === 'us' ? 60 * MINUTE_MS : 0)) / DAY_MS) * DAY_MS;
  for (let day = firstDay; day <= lastDay; day += DAY_MS) {
    const windows = marketDay(asset, day);
    if (!windows) {
      yield null;
      return;
    }
    for (const [start, end] of windows) {
      for (let open = start; open < end && open + CANDLE_MS <= through; open += CANDLE_MS) {
        if (open >= from) yield open;
      }
    }
  }
}
