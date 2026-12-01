import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSmc } from './smc.mjs';

function makeBar(dayIndex, open, high, low, close, volume = 100000) {
  const day = String(dayIndex + 1).padStart(2, '0');
  return { time: `2026-11-${day}`, open, high, low, close, volume };
}

test('analyzeSmc detects causal Swing High, Bullish BOS, Bullish OB, and Bullish FVG without future peeking', () => {
  const bars = [];
  // Build 28 bars: swing high around bar 14 at 40, pullback to bar 21 bearish OB, then impulse BOS + FVG
  for (let i = 0; i < 12; i++) bars.push(makeBar(i, 35, 36, 34, 35.5));
  bars.push(makeBar(12, 35.5, 37, 35, 36.8));
  bars.push(makeBar(13, 36.8, 38.5, 36.5, 38.0));
  bars.push(makeBar(14, 38.0, 40.0, 37.8, 39.2)); // Swing High = 40.0
  bars.push(makeBar(15, 39.0, 39.2, 37.5, 37.9));
  bars.push(makeBar(16, 37.9, 38.2, 36.5, 36.8));
  bars.push(makeBar(17, 36.8, 37.2, 35.8, 36.0));
  bars.push(makeBar(18, 36.0, 36.4, 35.2, 35.5));
  bars.push(makeBar(19, 35.5, 36.0, 35.0, 35.6));
  bars.push(makeBar(20, 35.6, 36.2, 35.4, 36.0));
  bars.push(makeBar(21, 36.8, 37.0, 35.5, 35.8)); // Last bearish candle (OB: 35.5..36.8)
  bars.push(makeBar(22, 36.0, 37.5, 35.9, 37.4)); // b0 (high = 37.5)
  bars.push(makeBar(23, 37.5, 39.8, 37.4, 39.6)); // b1 impulse green
  bars.push(makeBar(24, 39.6, 41.2, 38.8, 40.9)); // b2 (low = 38.8 > b0.high 37.5 -> FVG 37.5..38.8, closes > 40 -> BOS)
  bars.push(makeBar(25, 40.9, 41.0, 38.9, 39.2));
  bars.push(makeBar(26, 39.2, 39.4, 38.1, 38.4)); // Retests inside FVG (37.5..38.8)

  const res = analyzeSmc(bars);
  assert.equal(res.available, true);
  assert.equal(res.trend, 'bullish');
  assert.equal(res.recentBos, true);
  assert.equal(res.fvgRetest, true);
  assert.ok(res.activeOb && res.activeOb.bottom === 35.5 && res.activeOb.top === 36.8);
  assert.ok(res.activeFvg && res.activeFvg.bottom === 37.5 && res.activeFvg.top === 38.8);
  assert.ok(res.markers.some(m => m.text === 'BOS'));

  // Causal guarantee: adding future bars must not change analysis of prefix (at BOS bar 24 -> 25 bars)
  const prefix = analyzeSmc(bars.slice(0, 25));
  assert.equal(prefix.recentBos, true);
  assert.equal(prefix.activeOb.bottom, 35.5);
});

test('analyzeSmc detects Bullish Liquidity Sweep when low undercuts swing low and closes above', () => {
  const bars = [];
  for (let i = 0; i < 12; i++) bars.push(makeBar(i, 50, 51, 49.5, 50.2));
  bars.push(makeBar(12, 50.2, 50.5, 48.0, 49.0)); // Swing Low = 48.0
  for (let i = 13; i < 23; i++) bars.push(makeBar(i, 49.0, 50.8, 48.6, 50.0));
  bars.push(makeBar(23, 49.5, 50.2, 47.4, 48.9)); // Sweeps 48.0 low (47.4) and reclaims 48.9
  bars.push(makeBar(24, 49.0, 50.5, 48.8, 50.1));

  const res = analyzeSmc(bars);
  assert.equal(res.available, true);
  assert.equal(res.sweep, true);
  assert.ok(res.tags.includes('Liquidity Sweep'));
  assert.ok(res.markers.some(m => m.text === 'SWEEP'));
});
