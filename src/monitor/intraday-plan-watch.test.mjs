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

test('evaluateIntradayPlanTrigger supports US Webull live alerts for surge, target, and stop in USD', () => {
  const bars = makeBars(35, 140);
  const analysis = { trend: 'up', ema20: 141.4, ema50: 138.0, support: 140.5, resistance: 143.0 };
  const surgeBars = Array.from({ length: 35 }, (_, i) => ({
    time: `2026-10-${String((i % 28) + 1).padStart(2, '0')}`,
    open: 143,
    high: 152,
    low: 138,
    close: 144,
    volume: 1_500_000,
  }));
  const surgeAnalysis = { trend: 'up', ema20: 144.0, ema50: 140.0, support: 144.0, resistance: 152.0 };

  const surge = evaluateIntradayPlanTrigger({
    market: 'us',
    symbol: 'NVDA',
    livePrice: 149.3,
    changePct: 3.4,
    bars: surgeBars,
    analysis: surgeAnalysis,
    isWatched: true,
    day: '2026-11-26',
  });
  assert.ok(surge);
  assert.equal(surge.trigger, 'SURGE_UP');
  assert.ok(surge.speechText.startsWith('แผนหุ้น '));
  assert.ok(surge.speechText.includes('ดอลลาร์'));

  const customTarget = evaluateIntradayPlanTrigger({
    market: 'us',
    symbol: 'AAPL',
    livePrice: 360.0,
    changePct: 1.5,
    bars,
    analysis,
    customPlan: { entry: 330, stopLoss: 315, tp1: 360, tp2: 375 },
    day: '2026-11-26',
  });
  assert.ok(customTarget);
  assert.equal(customTarget.trigger, 'TARGET_2R');
  assert.ok(customTarget.speechText.includes('แตะเป้าทำกำไร'));

  const customStop = evaluateIntradayPlanTrigger({
    market: 'us',
    symbol: 'MSFT',
    livePrice: 410.0,
    changePct: -2.1,
    bars,
    analysis,
    customPlan: { entry: 430, stopLoss: 412, tp1: 466, tp2: 484 },
    day: '2026-11-26',
  });
  assert.ok(customStop);
  assert.equal(customStop.trigger, 'STOP_WATCH');
  assert.ok(customStop.speechText.includes('ดอลลาร์'));
  assert.ok(customStop.speechText.includes('หลุดแนวรับ'));
});

test('scanIntradayPlans monitors Thai, DR, and US (Webull live) concurrently with force=true', async () => {
  const { scanIntradayPlans } = await import('./intraday-plan-watch.mjs');
  const bars = makeBars(35, 140);
  const res = await scanIntradayPlans({
    now: Date.UTC(2026, 10, 26, 15, 0, 0),
    force: true,
    extraSymbols: ['PTT', 'NVDA80', 'NVDA'],
    snapshotLoader: async () => ({ bars }),
    quoteFetcher: async (bkSymbols) =>
      bkSymbols
        .filter((s) => s === 'PTT.BK' || s === 'NVDA80.BK')
        .map((s) => ({
          symbol: s,
          regularMarketPrice: 149.3,
          regularMarketChangePercent: 3.4,
        })),
    usQuoteFetcher: async () =>
      new Map([
        ['NVDA', { price: 149.3, changePercent: 3.4, provider: 'webull' }],
      ]),
  });

  assert.equal(res.status, 'available');
  assert.ok(res.watchedCount >= 3);
  const markets = new Set(res.events.map((e) => e.market));
  assert.ok(markets.has('thai'), 'should alert Thai stock');
  assert.ok(markets.has('dr'), 'should alert DR stock');
  assert.ok(markets.has('us'), 'should alert US stock');
  const usEv = res.events.find((e) => e.market === 'us' && e.symbol === 'NVDA');
  assert.ok(usEv);
  assert.equal(usEv.source, 'Webull OpenAPI Live + Daily Plan');
});
