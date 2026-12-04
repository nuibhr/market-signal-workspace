import { ENGINE_VERSION, FRAMES, scanSetup } from './engine.mjs';

const asOf = Date.parse('2026-12-01T10:45:00+07:00') / 1000;
const format = value => Number(value.toFixed(1));

function fixture(root) {
  const base = root === 'S50' ? 856 : 4020;
  const scale = root === 'S50' ? 1 : 2.5;
  const direction = root === 'S50' ? 1 : -1;
  const price = offset => format(base + offset * direction * scale);
  const prevRange = 4;
  const previous = { high: base + prevRange * scale / 2, low: base - prevRange * scale / 2, close: base };
  const anchor = price(prevRange * .55);
  const contract = {
    root, symbol: root + 'Z26', name: root === 'S50' ? 'SET50 Index Futures' : 'Gold Online Futures',
    priceUnit: root === 'S50' ? 'จุด' : 'USD/oz', tickSize: .1, multiplier: root === 'S50' ? 200 : 300,
    feePerSide: root === 'S50' ? 26 : 47, slippageTicks: 1, margin: root === 'S50' ? 14000 : 22500,
    lastTradingAt: Date.parse('2026-12-29T16:30:00+07:00') / 1000, costSource: 'DEMO', maxSpreadTicks: 3,
  };
  function makeBar(time, open, close, wick, volume) {
    return { time, open, close, high: format(Math.max(open, close) + wick), low: format(Math.min(open, close) - wick), volume };
  }
  const frames = Object.fromEntries(Object.entries(FRAMES).map(([frame, seconds]) => {
    const end = asOf - asOf % seconds;
    const length = frame === '60m' ? 240 : frame === '15m' ? 225 : 225;
    const bars = Array.from({ length }, (_, index) => {
      const offset = 1.9 - (length - index) * (frame === '60m' ? .047 : frame === '15m' ? .027 : .018);
      const open = price(offset + Math.sin(index * .7) * .24);
      const close = price(offset + Math.sin(index * .7 + .52) * .34);
      return makeBar(end - (length - index) * seconds, open, close, scale * .36, 80 + index % 18 * 3);
    });
    if (frame === '5m') {
      bars.splice(-2, 2, makeBar(end - 600, price(1.8), price(2.65), .12 * scale, 142),
        makeBar(end - 300, anchor, price(2.55), .1 * scale, root === 'S50' ? 150 : 95));
    }
    return [frame, bars];
  }));
  const session = { start: asOf - 3600, end: asOf + 6300, tradeDay: '2026-12-01' };
  const scan = scanSetup({ asOf, contract, previous, session, frames, quality: 'DEMO' });
  return { schema: 1, mode: 'demo', quality: 'DEMO', source: 'DEMO · ข้อมูลจำลอง', asOf,
    expiresAt: asOf + 2700, observedAt: asOf, contract, quote: { price: price(2.55), bid: price(2.55) - .1, ask: price(2.55) + .1 },
    frames, scan, engineVersion: ENGINE_VERSION, signal: null };
}
const previews = Object.fromEntries(['S50', 'GO'].map(root => [root, fixture(root)]));
export const demoFor = root => previews[root] ?? null;
