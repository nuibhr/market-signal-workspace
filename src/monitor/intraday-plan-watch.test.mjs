import test from 'node:test';
import assert from 'node:assert/strict';
import { bangkokClock, evaluateIntradayPlanTrigger } from './intraday-plan-watch.mjs';

function makeBars(count = 35, base = 30) {
  return Array.from({ length: count }, (_, idx) => ({
    time: `2026-10-${String((idx % 28) + 1).padStart(2, '0')}`,
    open: base + idx * 0.05,
    high: base + idx * 0.05 + 0.4,
    low: base + idx * 0.05 - 0.3,
    close: base + idx * 0.05 + 0.1,
    volume: 1_000_000,
  }));
}

test('bangkokClock accurately detects Thai SET, DR day, and DR night sessions', () => {
  // Thu 2026-11-26 10:30 BKK = 03:30Z -> Thai open & DR day open
  const morning = bangkokClock(Date.parse('2026-11-26T03:30:00Z'));
  assert.equal(morning.thaiOpen, true);
  assert.equal(morning.drDayOpen, true);
  assert.equal(morning.drNightOpen, false);

  // Thu 2026-11-26 21:00 BKK = 14:00Z -> DR night open only
  const night = bangkokClock(Date.parse('2026-11-26T14:00:00Z'));
  assert.equal(night.thaiOpen, false);
  assert.equal(night.drDayOpen, false);
  assert.equal(night.drNightOpen, true);

  // Sat 2026-11-28 11:00 BKK -> all closed
  const sat = bangkokClock(Date.parse('2026-11-28T04:00:00Z'));
  assert.equal(sat.thaiOpen, false);
  assert.equal(sat.drDayOpen, false);
});

test('evaluateIntradayPlanTrigger emits แผนหุ้น speech for breakout and buy zone', () => {
  const bars = makeBars(35, 30);
  const high20 = Math.max(...bars.slice(-20).map((b) => b.high));
  const analysis = { trend: 'up', ema20: 31.4, ema50: 30.8, support: 31.2, resistance: high20 };

  const breakout = evaluateIntradayPlanTrigger({
    market: 'thai',
    symbol: 'PTT',
    livePrice: high20 * 1.015,
    changePct: 2.3,
    bars,
    analysis,
    day: '2026-11-26',
  });
  assert.ok(breakout);
  assert.equal(breakout.trigger, 'BREAKOUT_20D');
  assert.ok(breakout.speechText.startsWith('แผนหุ้น '));
  assert.ok(breakout.speechText.includes('เบรคแนวต้าน'));

  const buyZone = evaluateIntradayPlanTrigger({
    market: 'dr',
    symbol: 'AAPL80',
    livePrice: 31.45,
    changePct: 0.4,
    bars,
    analysis,
    day: '2026-11-26',
  });
  assert.ok(buyZone);
  assert.equal(buyZone.trigger, 'BUY_ZONE');
  assert.ok(buyZone.speechText.startsWith('แผนหุ้น '));
  assert.ok(buyZone.speechText.includes('เข้าโซนรับ'));
});
