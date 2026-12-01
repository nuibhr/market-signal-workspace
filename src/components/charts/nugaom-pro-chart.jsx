'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './nugaom-pro-chart.module.css';

const EMPTY_ARR = Object.freeze([]);

/* ─── Crisp 1.65px Institutional SVG Icons (Zero Emoji Chrome) ─── */
function Icon({ name, size = 15 }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };
  switch (name) {
    case 'crosshair':
      return <svg {...props}><circle cx="12" cy="12" r="2.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg>;
    case 'trend':
      return <svg {...props}><circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M6.6 16.6 17.4 7.4"/></svg>;
    case 'ray':
      return <svg {...props}><circle cx="5" cy="18" r="2"/><path d="M6.6 16.6 20 5"/><path d="M15 5h5v5"/></svg>;
    case 'hline':
      return <svg {...props}><path d="M3 12h18"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>;
    case 'fib':
      return <svg {...props}><path d="M3 5h18M3 10h18M3 15h18M3 20h18"/><path d="M6 5l12 15" strokeDasharray="2 2"/></svg>;
    case 'long':
      return <svg {...props}><rect x="4" y="4" width="16" height="8" rx="1.5" fill="rgba(16,185,129,0.22)" stroke="#10b981"/><rect x="4" y="12" width="16" height="7" rx="1.5" fill="rgba(244,63,94,0.22)" stroke="#f43f5e"/><path d="M4 12h16" stroke="#38bdf8"/></svg>;
    case 'short':
      return <svg {...props}><rect x="4" y="5" width="16" height="7" rx="1.5" fill="rgba(244,63,94,0.22)" stroke="#f43f5e"/><rect x="4" y="12" width="16" height="8" rx="1.5" fill="rgba(16,185,129,0.22)" stroke="#10b981"/><path d="M4 12h16" stroke="#38bdf8"/></svg>;
    case 'measure':
      return <svg {...props}><path d="M21 8 8 21l-5-5L16 3z"/><path d="m14 5 2 2M11 8l2 2M8 11l2 2"/></svg>;
    case 'magnet':
      return <svg {...props}><path d="M6 4v7a6 6 0 0 0 12 0V4"/><path d="M6 8h3M15 8h3"/></svg>;
    case 'undo':
      return <svg {...props}><path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>;
    case 'trash':
      return <svg {...props}><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>;
    case 'candles':
      return <svg {...props}><path d="M8 4v3M8 15v5"/><rect x="6" y="7" width="4" height="8" rx="0.8"/><path d="M16 3v4M16 14v6"/><rect x="14" y="7" width="4" height="7" rx="0.8"/></svg>;
    case 'hollow':
      return <svg {...props}><path d="M8 4v3M8 15v5"/><rect x="6" y="7" width="4" height="8" rx="0.8"/><path d="M16 4v4M16 14v5"/><rect x="14" y="8" width="4" height="6" rx="0.8" fill="currentColor"/></svg>;
    case 'heikin':
      return <svg {...props}><path d="M6 17V9M12 14V6M18 11V4"/><rect x="4.5" y="11" width="3" height="6" rx="0.6" fill="currentColor"/><rect x="10.5" y="8" width="3" height="6" rx="0.6" fill="currentColor"/><rect x="16.5" y="5" width="3" height="6" rx="0.6" fill="currentColor"/></svg>;
    case 'area':
      return <svg {...props}><path d="M3 18 9 11l4 4 8-9"/><path d="M3 18h18" opacity="0.45"/></svg>;
    case 'fx':
      return <svg {...props}><path d="M6 18V9a4 4 0 0 1 4-4h2"/><path d="M4 11h6"/><path d="m14 11 6 7M20 11l-6 7"/></svg>;
    case 'autofit':
      return <svg {...props}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2"/></svg>;
    case 'zoomIn':
      return <svg {...props}><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/></svg>;
    case 'zoomOut':
      return <svg {...props}><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>;
    case 'camera':
      return <svg {...props}><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="14" r="3.5"/></svg>;
    case 'expand':
      return <svg {...props}><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>;
    case 'shrink':
      return <svg {...props}><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>;
    case 'plan':
      return <svg {...props}><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>;
    default:
      return null;
  }
}

/* ─── Quantitative Indicator Calculations ─── */
function calcHeikinAshi(bars) {
  if (!bars.length) return [];
  const out = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const haClose = (b.open + b.high + b.low + b.close) / 4;
    const haOpen = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    const haHigh = Math.max(b.high, haOpen, haClose);
    const haLow = Math.min(b.low, haOpen, haClose);
    out.push({ ...b, open: haOpen, high: haHigh, low: haLow, close: haClose });
  }
  return out;
}

function calcEmaSeries(bars, period) {
  if (!Array.isArray(bars) || bars.length < period) return [];
  let ema = 0;
  for (let i = 0; i < period; i++) ema += bars[i].close;
  ema /= period;
  const k = 2 / (period + 1);
  const out = [{ time: bars[period - 1].time, value: ema }];
  for (let i = period; i < bars.length; i++) {
    ema = bars[i].close * k + ema * (1 - k);
    out.push({ time: bars[i].time, value: ema });
  }
  return out;
}

function calcBollingerSeries(bars, period = 20, mult = 2) {
  if (!Array.isArray(bars) || bars.length < period) return { upper: [], basis: [], lower: [] };
  const upper = [];
  const basis = [];
  const lower = [];
  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += bars[j].close;
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = bars[j].close - mean;
      sq += d * d;
    }
    const std = Math.sqrt(sq / period);
    const time = bars[i].time;
    basis.push({ time, value: mean });
    upper.push({ time, value: mean + mult * std });
    lower.push({ time, value: mean - mult * std });
  }
  return { upper, basis, lower };
}

function calcVwapSeries(bars) {
  if (!Array.isArray(bars) || !bars.length) return [];
  const hasVol = bars.some((b) => Number.isFinite(b.volume) && b.volume > 0);
  if (!hasVol) return [];
  let cumPV = 0;
  let cumV = 0;
  let lastDay = null;
  const out = [];
  for (const b of bars) {
    const dayKey = typeof b.time === 'number'
      ? Math.floor((b.time + 7 * 3600) / 86400)
      : String(b.time).slice(0, 10);
    if (typeof b.time === 'number' && dayKey !== lastDay) {
      cumPV = 0;
      cumV = 0;
      lastDay = dayKey;
    }
    const tp = (b.high + b.low + b.close) / 3;
    const vol = Number.isFinite(b.volume) && b.volume > 0 ? b.volume : 1;
    cumPV += tp * vol;
    cumV += vol;
    if (cumV > 0) out.push({ time: b.time, value: cumPV / cumV });
  }
  return out;
}

function calcRsiSeries(bars, period = 14) {
  if (!Array.isArray(bars) || bars.length <= period) return [];
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    if (diff >= 0) avgGain += diff;
    else avgLoss -= diff;
  }
  avgGain /= period;
  avgLoss /= period;
  const out = [];
  const pushVal = (time, g, l) => {
    const rs = l === 0 ? 100 : g / l;
    const rsi = l === 0 ? 100 : 100 - 100 / (1 + rs);
    out.push({ time, value: Number(rsi.toFixed(2)) });
  };
  pushVal(bars[period].time, avgGain, avgLoss);
  for (let i = period + 1; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    pushVal(bars[i].time, avgGain, avgLoss);
  }
  return out;
}

function calcMacdSeries(bars, fast = 12, slow = 26, signalPeriod = 9) {
  if (!Array.isArray(bars) || bars.length < slow + signalPeriod) return { macd: [], signal: [], hist: [] };
  const emaFast = calcEmaSeries(bars, fast);
  const emaSlow = calcEmaSeries(bars, slow);
  const fastMap = new Map(emaFast.map((p) => [p.time, p.value]));
  const macdLine = [];
  for (const s of emaSlow) {
    const f = fastMap.get(s.time);
    if (f !== undefined) macdLine.push({ time: s.time, value: f - s.value });
  }
  if (macdLine.length < signalPeriod) return { macd: [], signal: [], hist: [] };
  let sig = 0;
  for (let i = 0; i < signalPeriod; i++) sig += macdLine[i].value;
  sig /= signalPeriod;
  const k = 2 / (signalPeriod + 1);
  const signalLine = [{ time: macdLine[signalPeriod - 1].time, value: sig }];
  const hist = [];
  let prevDiff = 0;
  for (let i = signalPeriod - 1; i < macdLine.length; i++) {
    if (i >= signalPeriod) {
      sig = macdLine[i].value * k + sig * (1 - k);
      signalLine.push({ time: macdLine[i].time, value: sig });
    }
    const diff = macdLine[i].value - sig;
    const growing = Math.abs(diff) >= Math.abs(prevDiff);
    const color = diff >= 0
      ? (growing ? 'rgba(16, 185, 129, 0.85)' : 'rgba(16, 185, 129, 0.42)')
      : (growing ? 'rgba(244, 63, 94, 0.85)' : 'rgba(244, 63, 94, 0.42)');
    prevDiff = diff;
    hist.push({ time: macdLine[i].time, value: diff, color });
  }
  return { macd: macdLine.slice(signalPeriod - 1), signal: signalLine, hist };
}

/* ─── Canvas Primitives (Lightweight Charts v5 Series Primitives) ─── */
function createBandPrimitive(series, { top, bottom, fill, border, label, labelColor }) {
  return {
    paneViews: () => [{
      zOrder: () => 'bottom',
      renderer: () => ({
        draw(target) {
          if (!Number.isFinite(top) || !Number.isFinite(bottom)) return;
          const y1 = series.priceToCoordinate(Math.max(top, bottom));
          const y2 = series.priceToCoordinate(Math.min(top, bottom));
          if (y1 === null || y2 === null) return;
          const height = Math.max(2, y2 - y1);
          target.useMediaCoordinateSpace(({ context, mediaSize }) => {
            context.save();
            context.fillStyle = fill;
            context.fillRect(0, y1, mediaSize.width, height);
            if (border) {
              context.strokeStyle = border;
              context.lineWidth = 1;
              context.setLineDash([4, 3]);
              context.strokeRect(0, y1, mediaSize.width, height);
            }
            if (label && height >= 14) {
              context.font = '600 10px Inter, Prompt, sans-serif';
              context.fillStyle = labelColor || '#cbd5e1';
              context.textAlign = 'right';
              context.fillText(label, Math.max(60, mediaSize.width - 10), y1 + 12);
            }
            context.restore();
          });
        },
      }),
    }],
  };
}

function createRiskRewardPrimitive(series, plan, dark) {
  return {
    paneViews: () => [{
      zOrder: () => 'bottom',
      renderer: () => ({
        draw(target) {
          if (!plan || !Number.isFinite(plan.entry)) return;
          const yEntry = series.priceToCoordinate(plan.entry);
          const yStop = Number.isFinite(plan.stop) ? series.priceToCoordinate(plan.stop) : null;
          const tpTarget = Number.isFinite(plan.tp2) ? plan.tp2 : plan.tp1;
          const yTarget = Number.isFinite(tpTarget) ? series.priceToCoordinate(tpTarget) : null;
          if (yEntry === null) return;

          target.useMediaCoordinateSpace(({ context, mediaSize }) => {
            context.save();
            const startX = Math.max(24, mediaSize.width * 0.62);
            const boxW = Math.max(90, mediaSize.width - startX - 6);

            if (yTarget !== null) {
              const top = Math.min(yEntry, yTarget);
              const h = Math.max(4, Math.abs(yTarget - yEntry));
              const grad = context.createLinearGradient(0, top, 0, top + h);
              grad.addColorStop(0, dark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(5, 150, 105, 0.14)');
              grad.addColorStop(1, dark ? 'rgba(16, 185, 129, 0.06)' : 'rgba(5, 150, 105, 0.04)');
              context.fillStyle = grad;
              context.fillRect(startX, top, boxW, h);
              context.strokeStyle = 'rgba(16, 185, 129, 0.45)';
              context.lineWidth = 1;
              context.strokeRect(startX, top, boxW, h);

              const pct = ((tpTarget - plan.entry) / plan.entry) * 100;
              const rr = Number.isFinite(plan.stop) && Math.abs(plan.entry - plan.stop) > 0
                ? Math.abs(tpTarget - plan.entry) / Math.abs(plan.entry - plan.stop)
                : null;
              if (h >= 18) {
                const txt = `TARGET ${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%${rr ? ` · ${rr.toFixed(1)}R` : ''}`;
                context.font = '700 10px Inter, Prompt, sans-serif';
                const tw = context.measureText(txt).width + 12;
                const badgeX = Math.max(startX + 6, startX + boxW - tw - 8);
                const badgeY = Math.max(12, Math.min(top + 6, Math.max(yEntry, yTarget) - 24));
                context.fillStyle = dark ? 'rgba(6, 78, 59, 0.94)' : 'rgba(209, 250, 229, 0.96)';
                context.fillRect(badgeX, badgeY, tw, 18);
                context.fillStyle = dark ? '#6ee7b7' : '#047857';
                context.fillText(txt, badgeX + 6, badgeY + 13);
              }
            }

            if (yStop !== null) {
              const top = Math.min(yEntry, yStop);
              const h = Math.max(4, Math.abs(yStop - yEntry));
              const grad = context.createLinearGradient(0, top, 0, top + h);
              grad.addColorStop(0, dark ? 'rgba(244, 63, 94, 0.20)' : 'rgba(225, 29, 72, 0.13)');
              grad.addColorStop(1, dark ? 'rgba(244, 63, 94, 0.06)' : 'rgba(225, 29, 72, 0.04)');
              context.fillStyle = grad;
              context.fillRect(startX, top, boxW, h);
              context.strokeStyle = 'rgba(244, 63, 94, 0.45)';
              context.lineWidth = 1;
              context.strokeRect(startX, top, boxW, h);

              const pct = ((plan.stop - plan.entry) / plan.entry) * 100;
              if (h >= 16) {
                const txt = `RISK ${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
                context.font = '700 10px Inter, Prompt, sans-serif';
                const tw = context.measureText(txt).width + 12;
                context.fillStyle = dark ? 'rgba(136, 19, 55, 0.92)' : 'rgba(255, 228, 230, 0.95)';
                context.fillRect(startX + 6, top + h - 22, tw, 17);
                context.fillStyle = dark ? '#fda4af' : '#be123c';
                context.fillText(txt, startX + 12, top + h - 10);
              }
            }

            context.restore();
          });
        },
      }),
    }],
  };
}

function createInteractiveDrawingsPrimitive(chart, series, drawingsRef, precision, dark) {
  const FIB_LEVELS = [
    { r: 0, color: '#94a3b8', fill: 'rgba(148, 163, 184, 0.06)' },
    { r: 0.236, color: '#f43f5e', fill: 'rgba(244, 63, 94, 0.06)' },
    { r: 0.382, color: '#f59e0b', fill: 'rgba(245, 158, 11, 0.07)' },
    { r: 0.5, color: '#10b981', fill: 'rgba(16, 185, 129, 0.08)' },
    { r: 0.618, color: '#22d3ee', fill: 'rgba(34, 211, 238, 0.10)' },
    { r: 0.786, color: '#818cf8', fill: 'rgba(129, 140, 248, 0.07)' },
    { r: 1, color: '#94a3b8', fill: null },
  ];

  return {
    paneViews: () => [{
      zOrder: () => 'top',
      renderer: () => ({
        draw(target) {
          const items = drawingsRef.current || [];
          if (!items.length) return;
          const timeScale = chart.timeScale();

          target.useMediaCoordinateSpace(({ context, mediaSize }) => {
            context.save();
            for (const d of items) {
              if (d.type === 'trend' || d.type === 'ray') {
                const x1 = timeScale.logicalToCoordinate(d.p1.logical);
                const y1 = series.priceToCoordinate(d.p1.price);
                const x2 = timeScale.logicalToCoordinate(d.p2.logical);
                const y2 = series.priceToCoordinate(d.p2.price);
                if (x1 === null || y1 === null || x2 === null || y2 === null) continue;

                let endX = x2;
                let endY = y2;
                if (d.type === 'ray' && Math.abs(x2 - x1) > 0.5) {
                  const slope = (y2 - y1) / (x2 - x1);
                  const targetX = x2 >= x1 ? mediaSize.width : 0;
                  endX = targetX;
                  endY = y1 + slope * (targetX - x1);
                }

                context.strokeStyle = d.type === 'ray' ? '#38bdf8' : '#fbbf24';
                context.lineWidth = 2;
                context.setLineDash([]);
                context.beginPath();
                context.moveTo(x1, y1);
                context.lineTo(endX, endY);
                context.stroke();

                for (const [ax, ay] of [[x1, y1], [x2, y2]]) {
                  context.fillStyle = '#090d16';
                  context.beginPath();
                  context.arc(ax, ay, 3.8, 0, Math.PI * 2);
                  context.fill();
                  context.stroke();
                }
              } else if (d.type === 'fib') {
                const x1 = timeScale.logicalToCoordinate(d.p1.logical);
                const x2 = timeScale.logicalToCoordinate(d.p2.logical);
                if (x1 === null || x2 === null) continue;
                const leftX = Math.min(x1, x2);
                const rightX = Math.max(Math.max(x1, x2), leftX + 120);
                const span = d.p2.price - d.p1.price;

                const coords = FIB_LEVELS.map((lvl) => {
                  const price = d.p2.price - span * lvl.r;
                  return { ...lvl, price, y: series.priceToCoordinate(price) };
                });

                for (let i = 0; i < coords.length - 1; i++) {
                  const a = coords[i];
                  const b = coords[i + 1];
                  if (a.y === null || b.y === null || !a.fill) continue;
                  context.fillStyle = a.fill;
                  context.fillRect(leftX, Math.min(a.y, b.y), rightX - leftX, Math.abs(b.y - a.y));
                }

                context.font = '600 10px Inter, Prompt, sans-serif';
                for (const lvl of coords) {
                  if (lvl.y === null) continue;
                  context.strokeStyle = lvl.color;
                  context.lineWidth = lvl.r === 0.618 || lvl.r === 0.5 ? 1.5 : 1;
                  context.setLineDash(lvl.r === 0 || lvl.r === 1 ? [] : [4, 3]);
                  context.beginPath();
                  context.moveTo(leftX, lvl.y);
                  context.lineTo(rightX, lvl.y);
                  context.stroke();
                  context.fillStyle = lvl.color;
                  context.fillText(`${lvl.r.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')} (${lvl.price.toFixed(precision)})`, leftX + 6, lvl.y - 3);
                }
                context.setLineDash([]);
              } else if (d.type === 'long' || d.type === 'short') {
                const x1 = timeScale.logicalToCoordinate(d.p1.logical);
                if (x1 === null) continue;
                const boxW = Math.max(120, Math.min(240, mediaSize.width - x1 - 12));
                const entry = d.p1.price;
                const stop = d.p2.price;
                const risk = Math.abs(entry - stop);
                if (risk <= 0) continue;
                const targetPrice = d.type === 'long' ? entry + risk * 2 : entry - risk * 2;
                const yE = series.priceToCoordinate(entry);
                const yS = series.priceToCoordinate(stop);
                const yT = series.priceToCoordinate(targetPrice);
                if (yE === null || yS === null || yT === null) continue;

                // Profit box
                const pTop = Math.min(yE, yT);
                const pH = Math.max(4, Math.abs(yT - yE));
                context.fillStyle = 'rgba(16, 185, 129, 0.22)';
                context.fillRect(x1, pTop, boxW, pH);
                context.strokeStyle = 'rgba(16, 185, 129, 0.72)';
                context.lineWidth = 1.2;
                context.strokeRect(x1, pTop, boxW, pH);

                // Risk box
                const rTop = Math.min(yE, yS);
                const rH = Math.max(4, Math.abs(yS - yE));
                context.fillStyle = 'rgba(244, 63, 94, 0.22)';
                context.fillRect(x1, rTop, boxW, rH);
                context.strokeStyle = 'rgba(244, 63, 94, 0.72)';
                context.strokeRect(x1, rTop, boxW, rH);

                // Entry line
                context.strokeStyle = '#38bdf8';
                context.lineWidth = 1.6;
                context.beginPath();
                context.moveTo(x1, yE);
                context.lineTo(x1 + boxW, yE);
                context.stroke();

                const gainPct = ((targetPrice - entry) / entry) * 100;
                const riskPct = ((stop - entry) / entry) * 100;
                context.font = '700 10px Inter, Prompt, sans-serif';
                context.fillStyle = '#6ee7b7';
                context.fillText(`2R TP ${targetPrice.toFixed(precision)} (${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}%)`, x1 + 6, pTop + 13);
                context.fillStyle = '#fda4af';
                context.fillText(`SL ${stop.toFixed(precision)} (${riskPct >= 0 ? '+' : ''}${riskPct.toFixed(2)}%)`, x1 + 6, rTop + rH - 5);
              } else if (d.type === 'measure') {
                const x1 = timeScale.logicalToCoordinate(d.p1.logical);
                const y1 = series.priceToCoordinate(d.p1.price);
                const x2 = timeScale.logicalToCoordinate(d.p2.logical);
                const y2 = series.priceToCoordinate(d.p2.price);
                if (x1 === null || y1 === null || x2 === null || y2 === null) continue;
                const left = Math.min(x1, x2);
                const top = Math.min(y1, y2);
                const w = Math.max(4, Math.abs(x2 - x1));
                const h = Math.max(4, Math.abs(y2 - y1));
                const up = d.p2.price >= d.p1.price;

                context.fillStyle = up ? 'rgba(56, 189, 248, 0.16)' : 'rgba(244, 63, 94, 0.16)';
                context.fillRect(left, top, w, h);
                context.strokeStyle = up ? '#38bdf8' : '#fb7185';
                context.lineWidth = 1.25;
                context.setLineDash([4, 3]);
                context.strokeRect(left, top, w, h);
                context.setLineDash([]);

                const delta = d.p2.price - d.p1.price;
                const pct = d.p1.price > 0 ? (delta / d.p1.price) * 100 : 0;
                const barsDiff = Math.abs(Math.round(d.p2.logical - d.p1.logical));
                const label = `${delta >= 0 ? '+' : ''}${delta.toFixed(precision)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${barsDiff} แท่ง`;
                context.font = '700 10.5px Inter, Prompt, sans-serif';
                const tw = context.measureText(label).width + 14;
                const lx = Math.max(6, Math.min(mediaSize.width - tw - 6, left + w / 2 - tw / 2));
                const ly = Math.max(8, top - 24);
                context.fillStyle = dark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
                context.fillRect(lx, ly, tw, 20);
                context.strokeStyle = up ? '#38bdf8' : '#fb7185';
                context.strokeRect(lx, ly, tw, 20);
                context.fillStyle = up ? (dark ? '#7dd3fc' : '#0369a1') : (dark ? '#fda4af' : '#be123c');
                context.fillText(label, lx + 7, ly + 14);
              }
            }
            context.restore();
          });
        },
      }),
    }],
  };
}

function normalizeBars(rawBars, timeframe) {
  if (!Array.isArray(rawBars) || !rawBars.length) return EMPTY_ARR;
  const intraday = ['1m', '5m', '15m', '30m', '60m', '1h', '4h'].includes(String(timeframe || '').toLowerCase());
  const byTime = new Map();
  for (const bar of rawBars) {
    if (!bar) continue;
    const open = Number(bar.open);
    const high = Number(bar.high);
    const low = Number(bar.low);
    const close = Number(bar.close);
    if (![open, high, low, close].every(Number.isFinite)) continue;
    let time = bar.time;
    if (typeof time === 'string') {
      if (intraday && time.includes('T')) {
        const ms = Date.parse(time);
        if (!Number.isFinite(ms)) continue;
        time = Math.floor(ms / 1000);
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(time)) {
        // valid BusinessDay string
      } else {
        const ms = Date.parse(time);
        if (!Number.isFinite(ms)) continue;
        time = intraday ? Math.floor(ms / 1000) : new Date(ms).toISOString().slice(0, 10);
      }
    } else if (typeof time === 'number') {
      if (time > 1e12) time = Math.floor(time / 1000);
    } else {
      continue;
    }
    byTime.set(time, {
      time,
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
      volume: Number.isFinite(Number(bar.volume)) ? Number(bar.volume) : 0,
    });
  }
  return [...byTime.values()].sort((a, b) => (a.time > b.time ? 1 : a.time < b.time ? -1 : 0));
}

function guessPrecision(bars, explicitPrecision) {
  if (Number.isFinite(explicitPrecision)) return explicitPrecision;
  const last = bars.at(-1)?.close;
  if (!Number.isFinite(last)) return 2;
  if (last >= 500) return 1;
  if (last < 5) return 3;
  return 2;
}

const CHART_STYLES = [
  { id: 'candles', label: 'แท่งเทียน', icon: 'candles' },
  { id: 'hollow', label: 'Hollow', icon: 'hollow' },
  { id: 'heikin', label: 'Heikin-Ashi', icon: 'heikin' },
  { id: 'area', label: 'Area', icon: 'area' },
];

const DRAWING_TOOLS = [
  { id: 'cursor', label: 'เคอร์เซอร์ / ส่องราคา', icon: 'crosshair' },
  { id: 'trend', label: 'เทรนด์ไลน์ (คลิก 2 จุด)', icon: 'trend' },
  { id: 'ray', label: 'เส้น Ray ต่อแนวโน้ม (คลิก 2 จุด)', icon: 'ray' },
  { id: 'hline', label: 'เส้นแนวรับ / แนวต้าน (คลิก 1 จุด)', icon: 'hline' },
  { id: 'fib', label: 'Fibonacci Retracement (คลิก 2 จุด)', icon: 'fib' },
  { id: 'long', label: 'วางแผน Long 2R (คลิก Entry → SL)', icon: 'long' },
  { id: 'short', label: 'วางแผน Short 2R (คลิก Entry → SL)', icon: 'short' },
  { id: 'measure', label: 'วัดระยะจุด / % / จำนวนแท่ง (คลิก 2 จุด)', icon: 'measure' },
];

export default function NugaomProChart({
  symbol = '',
  timeframe = '1d',
  bars = EMPTY_ARR,
  theme = 'dark',
  timeZone = 'Asia/Bangkok',
  pricePrecision,
  minMove,
  height = 480,
  chartStyle: externalChartStyle = 'candles',
  chartRange = 'recent',
  plan = null,
  smc = null,
  overlays = null,
  analysis = null,
  priceLines = EMPTY_ARR,
  markers = EMPTY_ARR,
  initialToggles = {},
  loading = false,
  scanning = false,
  scanMessage = '',
  emptyText = 'ยังไม่มีแท่งราคา',
  compact = false,
  ariaLabel = '',
}) {
  const containerRef = useRef(null);
  const chartApiRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const userPriceLinesRef = useRef([]);
  const drawingsRef = useRef([]);
  const undoStackRef = useRef([]);
  const pendingPointRef = useRef(null);

  const [chartStyle, setChartStyle] = useState(externalChartStyle === 'line' ? 'area' : externalChartStyle || 'candles');
  const [showEma, setShowEma] = useState(initialToggles.ema ?? true);
  const [showBb, setShowBb] = useState(initialToggles.bb ?? false);
  const [showVwap, setShowVwap] = useState(initialToggles.vwap ?? false);
  const [showPlan, setShowPlan] = useState(initialToggles.plan ?? Boolean(plan));
  const [showSmc, setShowSmc] = useState(initialToggles.smc ?? Boolean(smc?.available));
  const [showPivots, setShowPivots] = useState(initialToggles.pivots ?? false);
  const [showVolume, setShowVolume] = useState(initialToggles.volume ?? true);
  const [showRsi, setShowRsi] = useState(initialToggles.rsi ?? false);
  const [showMacd, setShowMacd] = useState(initialToggles.macd ?? false);
  const [fitPlanInScale, setFitPlanInScale] = useState(false);

  const [scaleMode, setScaleMode] = useState('normal'); // 'normal' | 'log' | 'percent'
  const [magnetMode, setMagnetMode] = useState(true);
  const [activeTool, setActiveTool] = useState('cursor');
  const [drawCount, setDrawCount] = useState(0);
  const [pendingTip, setPendingTip] = useState('');
  const [hoverBar, setHoverBar] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [shotStatus, setShotStatus] = useState('');
  const [fxOpen, setFxOpen] = useState(false);
  const [drawRevision, setDrawRevision] = useState(0);

  const activeToolRef = useRef(activeTool);
  const magnetRef = useRef(magnetMode);
  useEffect(() => { activeToolRef.current = activeTool; pendingPointRef.current = null; setPendingTip(''); }, [activeTool]);
  useEffect(() => { magnetRef.current = magnetMode; }, [magnetMode]);

  useEffect(() => {
    if (externalChartStyle) {
      setChartStyle(externalChartStyle === 'line' ? 'area' : externalChartStyle);
    }
  }, [externalChartStyle]);

  const rawCandles = useMemo(() => normalizeBars(bars, timeframe), [bars, timeframe]);
  const displayCandles = useMemo(
    () => (chartStyle === 'heikin' ? calcHeikinAshi(rawCandles) : rawCandles),
    [rawCandles, chartStyle],
  );
  const precision = useMemo(() => guessPrecision(rawCandles, pricePrecision), [rawCandles, pricePrecision]);

  const ema20 = useMemo(() => calcEmaSeries(rawCandles, 20), [rawCandles]);
  const ema50 = useMemo(() => calcEmaSeries(rawCandles, 50), [rawCandles]);
  const ema200 = useMemo(() => calcEmaSeries(rawCandles, 200), [rawCandles]);
  const bbData = useMemo(() => calcBollingerSeries(rawCandles, 20, 2), [rawCandles]);
  const vwapData = useMemo(
    () => (analysis?.vwapSeries?.length ? analysis.vwapSeries : calcVwapSeries(rawCandles)),
    [rawCandles, analysis],
  );
  const rsi14 = useMemo(() => calcRsiSeries(rawCandles, 14), [rawCandles]);
  const macdData = useMemo(() => calcMacdSeries(rawCandles, 12, 26, 9), [rawCandles]);

  const ema20Map = useMemo(() => new Map(ema20.map((p) => [p.time, p.value])), [ema20]);
  const ema50Map = useMemo(() => new Map(ema50.map((p) => [p.time, p.value])), [ema50]);
  const ema200Map = useMemo(() => new Map(ema200.map((p) => [p.time, p.value])), [ema200]);
  const vwapMap = useMemo(() => new Map(vwapData.map((p) => [p.time, p.value])), [vwapData]);

  const activeBar = hoverBar ?? rawCandles.at(-1) ?? null;
  const activeIdx = useMemo(() => {
    if (!activeBar || !rawCandles.length) return -1;
    return rawCandles.findIndex((b) => b.time === activeBar.time);
  }, [activeBar, rawCandles]);
  const prevBar = activeIdx > 0 ? rawCandles[activeIdx - 1] : null;
  const deltaVal = activeBar && prevBar ? activeBar.close - prevBar.close : (activeBar ? activeBar.close - activeBar.open : null);
  const changePct = activeBar && prevBar && prevBar.close > 0
    ? ((activeBar.close - prevBar.close) / prevBar.close) * 100
    : (activeBar && activeBar.open > 0 ? ((activeBar.close - activeBar.open) / activeBar.open) * 100 : null);

  const subPaneCount = (showRsi ? 1 : 0) + (showMacd ? 1 : 0);
  const baseHeight = compact ? Math.max(height, 440) : Math.max(height, 500);
  const computedHeight = fullscreen
    ? 'calc(100vh - 96px)'
    : `${baseHeight + subPaneCount * 110}px`;

  const applyGoldenFraming = useCallback((chartInstance, count, rangeMode = chartRange) => {
    if (!chartInstance || !count) return;
    try {
      chartInstance.priceScale('right').applyOptions({ autoScale: true });
      if (rangeMode === 'all') {
        chartInstance.timeScale().fitContent();
      } else {
        const idealSpan = compact ? 58 : 78;
        const span = Math.min(count, idealSpan);
        const rightPad = Math.max(8, Math.round(span * 0.16));
        chartInstance.timeScale().setVisibleLogicalRange({
          from: Math.max(-2, count - span),
          to: count + rightPad,
        });
      }
    } catch {}
  }, [chartRange, compact]);

  // Mount & Sync Lightweight Charts v5
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let cancelled = false;
    let chart = null;
    let observer = null;

    async function mount() {
      const lwc = await import('lightweight-charts');
      if (cancelled || !container) return;
      const {
        createChart,
        CandlestickSeries,
        AreaSeries,
        LineSeries,
        HistogramSeries,
        ColorType,
        CrosshairMode,
        LineStyle,
        PriceScaleMode,
        createSeriesMarkers,
      } = lwc;

      const dark = theme !== 'light';
      const isIntraday = ['1m', '5m', '15m', '30m', '60m', '1h', '4h'].includes(String(timeframe).toLowerCase());
      const bg = dark ? '#090d16' : '#ffffff';
      const textColor = dark ? '#8b9bb4' : '#475569';
      const gridColor = dark ? 'rgba(148, 163, 184, 0.055)' : 'rgba(15, 23, 42, 0.055)';
      const borderColor = dark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.10)';

      const scaleEnum = scaleMode === 'log'
        ? PriceScaleMode.Logarithmic
        : scaleMode === 'percent'
          ? PriceScaleMode.Percentage
          : PriceScaleMode.Normal;

      chart = createChart(container, {
        width: Math.max(280, container.clientWidth || 720),
        height: container.clientHeight || baseHeight,
        layout: {
          background: { type: ColorType.Solid, color: bg },
          textColor,
          fontFamily: "'Inter', 'Prompt', system-ui, sans-serif",
          fontSize: 11,
          attributionLogo: false,
          panes: {
            separatorColor: dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.10)',
            separatorHoverColor: 'rgba(56, 189, 248, 0.45)',
            enableResize: true,
          },
        },
        grid: {
          vertLines: { color: gridColor, style: LineStyle.Dotted },
          horzLines: { color: gridColor, style: LineStyle.Dotted },
        },
        crosshair: {
          mode: magnetMode ? CrosshairMode.Magnet : CrosshairMode.Normal,
          vertLine: {
            color: dark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(71, 85, 105, 0.35)',
            width: 1,
            style: LineStyle.Dashed,
            labelBackgroundColor: dark ? '#1e293b' : '#0f172a',
          },
          horzLine: {
            color: dark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(71, 85, 105, 0.35)',
            width: 1,
            style: LineStyle.Dashed,
            labelBackgroundColor: dark ? '#1e293b' : '#0f172a',
          },
        },
        rightPriceScale: {
          borderColor,
          autoScale: true,
          mode: scaleEnum,
          scaleMargins: {
            top: 0.11,
            bottom: showVolume ? 0.21 : 0.11,
          },
          alignLabels: true,
        },
        timeScale: {
          borderColor,
          timeVisible: isIntraday,
          secondsVisible: false,
          rightOffset: 10,
          barSpacing: compact ? 9 : 10,
          minBarSpacing: 3,
          fixLeftEdge: false,
          fixRightEdge: false,
          tickMarkFormatter: (time) => {
            if (typeof time === 'number') {
              return new Intl.DateTimeFormat('th-TH', {
                timeZone,
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }).format(new Date(time * 1000));
            }
            if (typeof time === 'string') return time.slice(5);
            return '';
          },
        },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
        handleScale: { axisPressedMouseMove: { time: true, price: true }, mouseWheel: true, pinch: true },
      });
      chartApiRef.current = chart;

      const priceFormat = {
        type: 'price',
        precision,
        minMove: Number.isFinite(minMove) ? minMove : Number((1 / 10 ** precision).toFixed(precision)),
      };

      // Golden-Ratio Autoscale Provider: keeps candles crisp & dominant (never crushed by far TP2/Pivot lines!)
      const autoscaleInfoProvider = (original) => {
        const res = original();
        if (!res || !res.priceRange) return res;
        let { minValue, maxValue } = res.priceRange;
        if (!Number.isFinite(minValue) || !Number.isFinite(maxValue)) return res;
        const candleSpan = Math.max(maxValue - minValue, Math.abs(maxValue) * 0.002 || 0.5);

        if (showPlan && plan && Number.isFinite(plan.entry)) {
          const targets = fitPlanInScale
            ? [plan.entry, plan.stop, plan.tp1, plan.tp2]
            : [plan.entry, plan.stop, plan.tp1];
          for (const lvl of targets) {
            if (!Number.isFinite(lvl)) continue;
            // Only expand to include plan level if requested (fitPlan) or within 1.85x candle range
            const distFromRange = lvl > maxValue ? lvl - maxValue : lvl < minValue ? minValue - lvl : 0;
            if (fitPlanInScale || distFromRange <= candleSpan * 1.35) {
              minValue = Math.min(minValue, lvl);
              maxValue = Math.max(maxValue, lvl);
            }
          }
        }
        return {
          ...res,
          priceRange: { minValue, maxValue },
        };
      };

      let mainSeries;
      if (chartStyle === 'area') {
        mainSeries = chart.addSeries(AreaSeries, {
          lineColor: '#38bdf8',
          topColor: dark ? 'rgba(56, 189, 248, 0.28)' : 'rgba(2, 132, 199, 0.20)',
          bottomColor: 'rgba(56, 189, 248, 0.01)',
          lineWidth: 2,
          priceFormat,
          autoscaleInfoProvider,
          lastValueVisible: true,
          priceLineVisible: true,
          priceLineColor: '#38bdf8',
        });
        mainSeries.setData(displayCandles.map((b) => ({ time: b.time, value: b.close })));
      } else {
        const isHollow = chartStyle === 'hollow';
        mainSeries = chart.addSeries(CandlestickSeries, {
          upColor: isHollow ? 'transparent' : '#089981',
          downColor: '#f23645',
          borderUpColor: '#089981',
          borderDownColor: '#f23645',
          wickUpColor: '#089981',
          wickDownColor: '#f23645',
          priceFormat,
          autoscaleInfoProvider,
          lastValueVisible: true,
          priceLineVisible: true,
          priceLineStyle: LineStyle.Dotted,
        });
        mainSeries.setData(displayCandles);
      }
      mainSeriesRef.current = mainSeries;
      userPriceLinesRef.current = [];

      // Attach Interactive User Drawings Primitive (Trendline, Ray, Fib, Long/Short R:R, Measure Box)
      mainSeries.attachPrimitive(createInteractiveDrawingsPrimitive(chart, mainSeries, drawingsRef, precision, dark));

      // Volume Histogram anchored cleanly to bottom 18%
      if (showVolume && rawCandles.some((b) => Number.isFinite(b.volume) && b.volume > 0)) {
        const vol = chart.addSeries(HistogramSeries, {
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume',
          lastValueVisible: false,
          priceLineVisible: false,
        });
        vol.setData(rawCandles.map((b) => ({
          time: b.time,
          value: b.volume ?? 0,
          color: b.close >= b.open ? 'rgba(8, 153, 129, 0.28)' : 'rgba(242, 54, 69, 0.28)',
        })));
        chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.83, bottom: 0 } });
      }

      // EMA 20 / 50 / 200
      if (showEma) {
        const addEma = (seriesData, color, width = 1.5) => {
          if (!seriesData.length) return;
          const l = chart.addSeries(LineSeries, {
            color,
            lineWidth: width,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
            autoscaleInfoProvider: () => null,
          });
          l.setData(seriesData);
        };
        addEma(ema20, '#f59e0b', 1.6);
        addEma(ema50, '#a78bfa', 1.6);
        addEma(ema200, '#38bdf8', 1.35);
      }

      // Bollinger Bands (20, 2)
      if (showBb && bbData.basis.length) {
        const addBbLine = (data, color, style = LineStyle.Solid, width = 1.2) => {
          const l = chart.addSeries(LineSeries, {
            color,
            lineWidth: width,
            lineStyle: style,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
            autoscaleInfoProvider: () => null,
          });
          l.setData(data);
        };
        addBbLine(bbData.upper, 'rgba(56, 189, 248, 0.65)', LineStyle.Solid, 1.2);
        addBbLine(bbData.basis, 'rgba(148, 163, 184, 0.55)', LineStyle.Dashed, 1);
        addBbLine(bbData.lower, 'rgba(56, 189, 248, 0.65)', LineStyle.Solid, 1.2);
      }

      // VWAP Curve
      if (showVwap && vwapData.length) {
        const l = chart.addSeries(LineSeries, {
          color: '#facc15',
          lineWidth: 1.8,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
          autoscaleInfoProvider: () => null,
        });
        l.setData(vwapData);
      }

      // Pivot / Camarilla levels (non-intrusive dashed lines)
      if (showPivots) {
        const piv = overlays || analysis?.levels?.pivots?.standard;
        if (piv) {
          const defs = [
            ['P', piv.PP ?? piv.pivot, '#64748b', true],
            ['H3', piv.H3, 'rgba(56, 189, 248, 0.65)', false],
            ['H4', piv.H4, 'rgba(16, 185, 129, 0.65)', false],
            ['L3', piv.L3, 'rgba(245, 158, 11, 0.65)', false],
            ['L4', piv.L4, 'rgba(244, 63, 94, 0.65)', false],
            ['R1', piv.R1 ?? piv.r1, 'rgba(245, 158, 11, 0.65)', false],
            ['S1', piv.S1 ?? piv.s1, 'rgba(16, 185, 129, 0.65)', false],
            ['VWAP', piv.VWAP, 'rgba(250, 204, 21, 0.85)', true],
          ];
          for (const [label, val, color, axisLabelVisible] of defs) {
            if (Number.isFinite(val) && val > 0) {
              mainSeries.createPriceLine({ price: val, title: label, color, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible });
            }
          }
        }
      }

      // SMC Shaded OB & FVG Boxes + BOS/CHoCH/Sweep Markers
      const allMarkers = [...markers];
      if (showSmc && smc?.available) {
        if (Array.isArray(smc.markers)) allMarkers.push(...smc.markers);
        if (smc.activeOb) {
          mainSeries.attachPrimitive(createBandPrimitive(mainSeries, {
            top: smc.activeOb.top,
            bottom: smc.activeOb.bottom,
            fill: dark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(5, 150, 105, 0.10)',
            border: 'rgba(52, 211, 153, 0.45)',
            label: 'SMC Order Block',
            labelColor: dark ? '#6ee7b7' : '#047857',
          }));
        }
        if (smc.activeFvg) {
          mainSeries.attachPrimitive(createBandPrimitive(mainSeries, {
            top: smc.activeFvg.top,
            bottom: smc.activeFvg.bottom,
            fill: dark ? 'rgba(245, 158, 11, 0.12)' : 'rgba(217, 119, 6, 0.09)',
            border: 'rgba(251, 191, 36, 0.45)',
            label: 'SMC FVG',
            labelColor: dark ? '#fde68a' : '#b45309',
          }));
        }
      }
      if (allMarkers.length) {
        const sortedMarkers = [...allMarkers].sort((a, b) => (a.time > b.time ? 1 : a.time < b.time ? -1 : 0));
        createSeriesMarkers(mainSeries, sortedMarkers);
      }

      // TradingView-Style Risk/Reward Position Box + Plan Price Lines
      if (showPlan && plan && Number.isFinite(plan.entry)) {
        mainSeries.attachPrimitive(createRiskRewardPrimitive(mainSeries, plan, dark));
        const planLines = [
          ['Entry', plan.entry, '#38bdf8', LineStyle.Solid, 2],
          ['SL', plan.stop, '#f43f5e', LineStyle.Dashed, 1],
          ['TP1', plan.tp1, '#10b981', LineStyle.Dashed, 1],
          ['TP2', plan.tp2, '#34d399', LineStyle.Dotted, 1],
        ];
        for (const [title, val, color, style, lineWidth] of planLines) {
          if (Number.isFinite(val) && val > 0) {
            mainSeries.createPriceLine({ price: val, title, color, lineWidth, lineStyle: style, axisLabelVisible: true });
          }
        }
      }

      // Caller-supplied price lines
      for (const line of priceLines) {
        if (Number.isFinite(line.price) && line.price > 0) {
          mainSeries.createPriceLine({ price: line.price, title: line.title, color: line.color, lineWidth: 1.5, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
        }
      }

      // Re-apply persisted user horizontal lines on re-render
      for (const item of drawingsRef.current) {
        if (item.type === 'hline') {
          const pl = mainSeries.createPriceLine({
            price: item.price,
            title: 'S/R',
            color: '#38bdf8',
            lineWidth: 1.8,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
          });
          userPriceLinesRef.current.push(pl);
        }
      }

      // Multi-Pane Sub-Indicators (Lightweight Charts v5 native panes)
      let nextPane = 1;
      if (showRsi && rsi14.length) {
        const rsiPaneIdx = nextPane++;
        const rsiSeries = chart.addSeries(LineSeries, {
          color: '#38bdf8',
          lineWidth: 1.7,
          priceLineVisible: false,
          priceFormat: { type: 'price', precision: 1, minMove: 0.1 },
        }, rsiPaneIdx);
        rsiSeries.setData(rsi14);
        rsiSeries.attachPrimitive(createBandPrimitive(rsiSeries, {
          top: 70,
          bottom: 30,
          fill: dark ? 'rgba(139, 92, 246, 0.08)' : 'rgba(139, 92, 246, 0.06)',
          border: null,
        }));
        rsiSeries.createPriceLine({ price: 70, title: '70', color: 'rgba(244, 63, 94, 0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
        rsiSeries.createPriceLine({ price: 30, title: '30', color: 'rgba(16, 185, 129, 0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
        const panes = chart.panes?.();
        if (panes?.[rsiPaneIdx]?.setHeight) panes[rsiPaneIdx].setHeight(105);
      }

      if (showMacd && macdData.macd.length) {
        const macdPaneIdx = nextPane++;
        const histSeries = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, macdPaneIdx);
        histSeries.setData(macdData.hist);
        const mLine = chart.addSeries(LineSeries, { color: '#38bdf8', lineWidth: 1.5, priceLineVisible: false }, macdPaneIdx);
        mLine.setData(macdData.macd);
        const sLine = chart.addSeries(LineSeries, { color: '#f59e0b', lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false }, macdPaneIdx);
        sLine.setData(macdData.signal);
        const panes = chart.panes?.();
        if (panes?.[macdPaneIdx]?.setHeight) panes[macdPaneIdx].setHeight(105);
      }

      // Golden-Ratio Initial Auto-Fix Framing
      applyGoldenFraming(chart, rawCandles.length, chartRange);

      // Live Crosshair OHLCV Readout
      chart.subscribeCrosshairMove((param) => {
        if (!param?.time) {
          setHoverBar(null);
          return;
        }
        const match = rawCandles.find((b) => b.time === param.time);
        setHoverBar(match ?? null);
      });

      // Magnet-Aware Interactive Drawing Clicks
      chart.subscribeClick((param) => {
        const mode = activeToolRef.current;
        if (mode === 'cursor' || !param?.point) return;
        let clickedPrice = mainSeries.coordinateToPrice(param.point.y);
        if (!Number.isFinite(clickedPrice)) return;

        const logical = param.logical != null
          ? param.logical
          : chart.timeScale().coordinateToLogical(param.point.x);

        // Snap to nearest OHLC if Magnet Mode enabled
        if (magnetRef.current && param.time != null) {
          const bar = rawCandles.find((b) => b.time === param.time);
          if (bar) {
            const candidates = [bar.high, bar.low, bar.open, bar.close];
            let best = clickedPrice;
            let bestDist = Infinity;
            for (const c of candidates) {
              const d = Math.abs(c - clickedPrice);
              if (d < bestDist) {
                bestDist = d;
                best = c;
              }
            }
            clickedPrice = best;
          }
        }
        clickedPrice = Number(clickedPrice.toFixed(precision));

        if (mode === 'hline') {
          const pl = mainSeries.createPriceLine({
            price: clickedPrice,
            title: 'S/R',
            color: '#38bdf8',
            lineWidth: 1.8,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
          });
          userPriceLinesRef.current.push(pl);
          const item = { id: Date.now() + Math.random(), type: 'hline', price: clickedPrice };
          drawingsRef.current = [...drawingsRef.current, item];
          undoStackRef.current.push(item.id);
          setDrawCount(drawingsRef.current.length);
          setActiveTool('cursor');
          return;
        }

        if (['trend', 'ray', 'fib', 'long', 'short', 'measure'].includes(mode) && Number.isFinite(logical)) {
          const prev = pendingPointRef.current;
          if (!prev) {
            pendingPointRef.current = { logical, price: clickedPrice };
            setPendingTip(
              mode === 'long' || mode === 'short'
                ? `Entry ${clickedPrice.toFixed(precision)} · คลิกจุด Stop Loss`
                : `จุดที่ 1: ${clickedPrice.toFixed(precision)} · คลิกจุดที่ 2`,
            );
          } else {
            const item = {
              id: Date.now() + Math.random(),
              type: mode,
              p1: prev,
              p2: { logical, price: clickedPrice },
            };
            drawingsRef.current = [...drawingsRef.current, item];
            undoStackRef.current.push(item.id);
            pendingPointRef.current = null;
            setPendingTip('');
            setDrawCount(drawingsRef.current.length);
            // Force canvas repaint by nudging options
            try { chart.applyOptions({}); } catch {}
            setActiveTool('cursor');
          }
        }
      });

      observer = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (rect?.width > 0 && rect?.height > 0) {
          chart?.applyOptions({ width: Math.round(rect.width), height: Math.round(rect.height) });
        }
      });
      observer.observe(container);
    }

    mount();
    return () => {
      cancelled = true;
      observer?.disconnect();
      chart?.remove();
      chartApiRef.current = null;
      mainSeriesRef.current = null;
    };
  }, [
    displayCandles, rawCandles, theme, chartStyle, chartRange, timeframe, timeZone, precision, minMove,
    baseHeight, showEma, showBb, showVwap, showPlan, showSmc, showPivots, showVolume, showRsi, showMacd,
    fitPlanInScale, scaleMode, magnetMode, plan, smc, overlays, analysis, priceLines, markers, symbol,
    compact, ema20, ema50, ema200, bbData, vwapData, rsi14, macdData, applyGoldenFraming, drawRevision,
  ]);

  function autoFixView() {
    applyGoldenFraming(chartApiRef.current, rawCandles.length, 'recent');
  }

  function zoomBy(factor) {
    const chart = chartApiRef.current;
    if (!chart) return;
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const span = range.to - range.from;
    const nextSpan = Math.max(14, Math.min(rawCandles.length + 40, span * factor));
    chart.timeScale().setVisibleLogicalRange({ from: range.to - nextSpan, to: range.to });
  }

  function undoDrawing() {
    if (!drawingsRef.current.length) return;
    const next = drawingsRef.current.slice(0, -1);
    drawingsRef.current = next;
    setDrawCount(next.length);
    setDrawRevision((r) => r + 1);
  }

  function clearDrawings() {
    drawingsRef.current = [];
    undoStackRef.current = [];
    pendingPointRef.current = null;
    setPendingTip('');
    setDrawCount(0);
    setDrawRevision((r) => r + 1);
  }

  async function captureChart() {
    const chart = chartApiRef.current;
    if (!chart || typeof chart.takeScreenshot !== 'function') return;
    try {
      const shot = chart.takeScreenshot();
      const out = document.createElement('canvas');
      const headerH = 48;
      out.width = shot.width;
      out.height = shot.height + headerH;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 15px Inter, Prompt, sans-serif';
      const planSummary = plan?.entry
        ? `   |   ENTRY ${plan.entry.toFixed(precision)} · SL ${plan.stop?.toFixed(precision) ?? '-'} · TP1 ${plan.tp1?.toFixed(precision) ?? '-'}`
        : '';
      ctx.fillText(`NUGAOM SUPERCHART  ·  ${symbol} (${String(timeframe).toUpperCase()})${planSummary}`, 16, 30);
      ctx.drawImage(shot, 0, headerH);
      const link = document.createElement('a');
      link.download = `nugaom-${symbol || 'chart'}-${timeframe}.png`;
      link.href = out.toDataURL('image/png');
      link.click();
      setShotStatus('Saved');
      setTimeout(() => setShotStatus(''), 2000);
    } catch {
      setShotStatus('Error');
      setTimeout(() => setShotStatus(''), 2000);
    }
  }

  const fmtP = (v) => (Number.isFinite(v) ? v.toFixed(precision) : '—');
  const activeTime = activeBar?.time;
  const curEma20 = (activeTime != null ? ema20Map.get(activeTime) : null) ?? ema20.at(-1)?.value;
  const curEma50 = (activeTime != null ? ema50Map.get(activeTime) : null) ?? ema50.at(-1)?.value;
  const curEma200 = (activeTime != null ? ema200Map.get(activeTime) : null) ?? ema200.at(-1)?.value;
  const curVwap = (activeTime != null ? vwapMap.get(activeTime) : null) ?? vwapData.at(-1)?.value;

  const activeIndicatorCount = [showEma, showBb, showVwap, showPlan && Boolean(plan), showSmc && Boolean(smc?.available), showPivots, showVolume, showRsi, showMacd].filter(Boolean).length;

  return (
    <div className={`${styles.shell} ${fullscreen ? styles.fullscreen : ''}`} data-theme={theme}>
      {/* ─── Single-Row Institutional Top Command Bar (42px) ─── */}
      <div className={styles.topBar} role="toolbar" aria-label="แถบเครื่องมือกราฟ Nugaom SuperChart">
        <div className={styles.barGroup}>
          {/* Chart Style Segmented Control */}
          <div className={styles.segmented} role="group" aria-label="รูปแบบกราฟ">
            {CHART_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`${styles.segBtn} ${chartStyle === st.id ? styles.segBtnActive : ''}`}
                onClick={() => setChartStyle(st.id)}
                title={st.label}
                aria-label={st.label}
              >
                <Icon name={st.icon} size={14} />
                {chartStyle === st.id && <span className={styles.segLabel}>{st.label}</span>}
              </button>
            ))}
          </div>

          <span className={styles.vDivider} aria-hidden="true" />

          {/* Indicators Popover + Quick Core Toggles */}
          <div className={styles.popoverAnchor}>
            <button
              type="button"
              className={`${styles.cmdBtn} ${fxOpen ? styles.cmdBtnActive : ''}`}
              onClick={() => setFxOpen((v) => !v)}
              aria-expanded={fxOpen}
            >
              <Icon name="fx" size={14} />
              <span>อินดิเคเตอร์</span>
              <span className={styles.countBadge}>{activeIndicatorCount}</span>
            </button>

            {fxOpen && (
              <div className={styles.fxPopover} role="dialog" aria-label="เลือกอินดิเคเตอร์">
                <div className={styles.fxSectionTitle}>Overlays บนกราฟหลัก</div>
                <label className={styles.fxRow}><input type="checkbox" checked={showEma} onChange={(e) => setShowEma(e.target.checked)} /><span>EMA 20 / 50 / 200</span><small>เทรนด์</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showBb} onChange={(e) => setShowBb(e.target.checked)} /><span>Bollinger Bands (20, 2)</span><small>กรอบผันผวน</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showVwap} onChange={(e) => setShowVwap(e.target.checked)} /><span>VWAP (ต้นทุนเฉลี่ย)</span><small>สถาบัน</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showVolume} onChange={(e) => setShowVolume(e.target.checked)} /><span>Volume Histogram</span><small>ปริมาณซื้อขาย</small></label>
                {plan && <label className={styles.fxRow}><input type="checkbox" checked={showPlan} onChange={(e) => setShowPlan(e.target.checked)} /><span>Trade Plan (R:R Box)</span><small>Entry / SL / TP</small></label>}
                {smc?.available && <label className={styles.fxRow}><input type="checkbox" checked={showSmc} onChange={(e) => setShowSmc(e.target.checked)} /><span>SMC (OB / FVG / BOS)</span><small>Smart Money</small></label>}
                {(overlays || analysis?.levels?.pivots?.standard) && (
                  <label className={styles.fxRow}><input type="checkbox" checked={showPivots} onChange={(e) => setShowPivots(e.target.checked)} /><span>Pivot &amp; Camarilla</span><small>แนวรับ-ต้านวัน</small></label>
                )}
                <div className={styles.fxSectionTitle}>Sub-Panes (กราฟแยกด้านล่าง)</div>
                <label className={styles.fxRow}><input type="checkbox" checked={showRsi} onChange={(e) => setShowRsi(e.target.checked)} /><span>RSI (14) + โซน 30/70</span><small>โมเมนตัม</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showMacd} onChange={(e) => setShowMacd(e.target.checked)} /><span>MACD (12, 26, 9)</span><small>รอบคลื่น</small></label>
                <button type="button" className={styles.fxDoneBtn} onClick={() => setFxOpen(false)}>ปิดหน้าต่าง</button>
              </div>
            )}
          </div>

          {/* Fast 1-Click Core Chips */}
          <button type="button" className={`${styles.quickChip} ${showEma ? styles.quickChipActive : ''}`} onClick={() => setShowEma((v) => !v)}>EMA</button>
          <button type="button" className={`${styles.quickChip} ${showBb ? styles.quickChipActive : ''}`} onClick={() => setShowBb((v) => !v)}>BB</button>
          {plan && (
            <button type="button" className={`${styles.quickChip} ${showPlan ? styles.quickChipActive : ''}`} onClick={() => setShowPlan((v) => !v)}>
              <Icon name="plan" size={12} /> Plan
            </button>
          )}
          {smc?.available && (
            <button type="button" className={`${styles.quickChip} ${showSmc ? styles.quickChipActive : ''}`} onClick={() => setShowSmc((v) => !v)}>SMC</button>
          )}
          <button type="button" className={`${styles.quickChip} ${showRsi ? styles.quickChipActive : ''}`} onClick={() => setShowRsi((v) => !v)}>RSI</button>
          <button type="button" className={`${styles.quickChip} ${showMacd ? styles.quickChipActive : ''}`} onClick={() => setShowMacd((v) => !v)}>MACD</button>
        </div>

        {/* Right Utility Controls */}
        <div className={styles.barGroup}>
          {plan && showPlan && (
            <button
              type="button"
              className={`${styles.cmdBtn} ${fitPlanInScale ? styles.cmdBtnActive : ''}`}
              onClick={() => setFitPlanInScale((v) => !v)}
              title="ปรับระยะแกนราคาให้เห็นครบทั้ง Entry, SL และ TP2"
            >
              <span>{fitPlanInScale ? 'แท่งเทียน' : 'เห็น TP2'}</span>
            </button>
          )}
          <button type="button" className={`${styles.cmdBtn} ${styles.autoBtn}`} onClick={autoFixView} title="Auto-Fit จัดระยะกราฟสวยพอดีจออัตโนมัติ (ดับเบิลคลิกกราฟได้)">
            <Icon name="autofit" size={14} />
            <span>Auto</span>
          </button>
          <div className={styles.iconPair}>
            <button type="button" className={styles.iconBtn} onClick={() => zoomBy(0.75)} title="ซูมเข้า"><Icon name="zoomIn" size={14} /></button>
            <button type="button" className={styles.iconBtn} onClick={() => zoomBy(1.33)} title="ซูมออก"><Icon name="zoomOut" size={14} /></button>
          </div>
          <button type="button" className={styles.iconBtn} onClick={captureChart} title="บันทึกรูปกราฟ PNG ความละเอียดสูง">
            {shotStatus ? <span className={styles.shotOk}>{shotStatus}</span> : <Icon name="camera" size={14} />}
          </button>
          <button type="button" className={`${styles.iconBtn} ${fullscreen ? styles.iconBtnActive : ''}`} onClick={() => setFullscreen((v) => !v)} title={fullscreen ? 'ย่อกราฟ' : 'ขยายกราฟเต็มหน้าจอ'}>
            <Icon name={fullscreen ? 'shrink' : 'expand'} size={14} />
          </button>
        </div>
      </div>

      {/* ─── TradingView-Style Workspace Body: Left Drawing Rail + Full Canvas ─── */}
      <div className={styles.workspaceBody}>
        <aside className={styles.drawRail} aria-label="เครื่องมือวาดกราฟ">
          {DRAWING_TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              className={`${styles.railBtn} ${activeTool === tool.id ? styles.railBtnActive : ''}`}
              onClick={() => setActiveTool((cur) => (cur === tool.id && tool.id !== 'cursor' ? 'cursor' : tool.id))}
              title={tool.label}
              aria-label={tool.label}
              aria-pressed={activeTool === tool.id}
            >
              <Icon name={tool.icon} size={15} />
            </button>
          ))}
          <span className={styles.railDivider} aria-hidden="true" />
          <button
            type="button"
            className={`${styles.railBtn} ${magnetMode ? styles.railBtnMagnet : ''}`}
            onClick={() => setMagnetMode((v) => !v)}
            title={magnetMode ? 'โหมดแม่เหล็กเปิดอยู่ (ดูดติด High/Low แท่งเทียนอัตโนมัติ)' : 'เปิดโหมดแม่เหล็ก OHLC'}
            aria-pressed={magnetMode}
          >
            <Icon name="magnet" size={15} />
          </button>
          <button
            type="button"
            className={styles.railBtn}
            onClick={undoDrawing}
            disabled={drawCount === 0}
            title="ย้อนกลับเส้นล่าสุด"
          >
            <Icon name="undo" size={15} />
          </button>
          <button
            type="button"
            className={`${styles.railBtn} ${drawCount > 0 ? styles.railBtnDanger : ''}`}
            onClick={clearDrawings}
            disabled={drawCount === 0}
            title={`ล้างเส้นที่วาดทั้งหมด (${drawCount})`}
          >
            <Icon name="trash" size={15} />
            {drawCount > 0 && <span className={styles.railCount}>{drawCount}</span>}
          </button>
        </aside>

        {/* Main Chart Canvas Area */}
        <div
          className={`${styles.canvasWrap} ${activeTool !== 'cursor' ? styles.canvasDrawing : ''}`}
          style={{ height: computedHeight }}
          onDoubleClick={autoFixView}
        >
          {/* Floating Glassmorphic OHLCV + Indicator HUD (Inside Canvas Top-Left) */}
          <div className={styles.floatingHud}>
            <div className={styles.hudRow}>
              <span className={styles.hudSymbol}>{symbol}</span>
              <span className={styles.hudTf}>{String(timeframe).toUpperCase()}</span>
              {activeBar && (
                <>
                  <span className={styles.kv}>O<b>{fmtP(activeBar.open)}</b></span>
                  <span className={styles.kv}>H<b>{fmtP(activeBar.high)}</b></span>
                  <span className={styles.kv}>L<b>{fmtP(activeBar.low)}</b></span>
                  <span className={styles.kv}>C<b className={activeBar.close >= activeBar.open ? styles.up : styles.down}>{fmtP(activeBar.close)}</b></span>
                  {changePct !== null && (
                    <span className={`${styles.deltaBadge} ${changePct >= 0 ? styles.deltaUp : styles.deltaDown}`}>
                      {deltaVal >= 0 ? '+' : ''}{fmtP(deltaVal)} ({changePct >= 0 ? '+' : ''}{changePct.toFixed(2)}%)
                    </span>
                  )}
                  {Number.isFinite(activeBar.volume) && activeBar.volume > 0 && (
                    <span className={styles.kv}>Vol<b>{Math.round(activeBar.volume).toLocaleString('en-US')}</b></span>
                  )}
                </>
              )}
            </div>
            {(showEma || showVwap || showBb) && (
              <div className={styles.hudIndicators}>
                {showEma && Number.isFinite(curEma20) && <span style={{ color: '#f59e0b' }}>EMA20 <b>{fmtP(curEma20)}</b></span>}
                {showEma && Number.isFinite(curEma50) && <span style={{ color: '#a78bfa' }}>EMA50 <b>{fmtP(curEma50)}</b></span>}
                {showEma && Number.isFinite(curEma200) && <span style={{ color: '#38bdf8' }}>EMA200 <b>{fmtP(curEma200)}</b></span>}
                {showVwap && Number.isFinite(curVwap) && <span style={{ color: '#facc15' }}>VWAP <b>{fmtP(curVwap)}</b></span>}
                {showBb && <span style={{ color: '#7dd3fc' }}>BB(20,2)</span>}
              </div>
            )}
          </div>

          <div
            ref={containerRef}
            className={styles.canvasHost}
            role="img"
            aria-label={ariaLabel || `กราฟ Nugaom SuperChart ${symbol} ${timeframe}`}
          />

          {/* Active Drawing Guidance Banner */}
          {activeTool !== 'cursor' && (
            <div className={styles.toolHint}>
              {pendingTip || DRAWING_TOOLS.find((t) => t.id === activeTool)?.label}
              <button type="button" className={styles.hintEsc} onClick={() => setActiveTool('cursor')}>ยกเลิก</button>
            </div>
          )}

          {/* TradingView Bottom-Right Scale Micro-Controls ([ % ] [ log ] [ auto ]) */}
          <div className={styles.scaleMicroBar} role="group" aria-label="ปรับสเกลแกนราคา">
            <button
              type="button"
              className={`${styles.microBtn} ${scaleMode === 'percent' ? styles.microBtnActive : ''}`}
              onClick={() => setScaleMode((m) => (m === 'percent' ? 'normal' : 'percent'))}
              title="โหมดสเกลเปอร์เซ็นต์ (%)"
            >%</button>
            <button
              type="button"
              className={`${styles.microBtn} ${scaleMode === 'log' ? styles.microBtnActive : ''}`}
              onClick={() => setScaleMode((m) => (m === 'log' ? 'normal' : 'log'))}
              title="โหมดสเกล Logarithmic"
            >log</button>
            <button
              type="button"
              className={`${styles.microBtn} ${styles.microBtnAuto}`}
              onClick={autoFixView}
              title="Auto-Fit จัดระยะกราฟพอดีจออัตโนมัติ"
            >auto</button>
          </div>

          {scanning && (
            <div className="chart-ai-scan-overlay" role="status" aria-live="polite">
              <div className="chart-ai-scan-beam" aria-hidden="true" />
              <div className="chart-ai-scan-pill">
                <span className="chart-ai-scan-dot" />
                <strong>AI กำลังสแกนกราฟ {symbol} สด…</strong>
                <span>{scanMessage || 'กำลังอ่านแท่งเทียน แนวรับ-แนวต้าน และแรงซื้อขาย'}</span>
              </div>
            </div>
          )}

          {!rawCandles.length && (
            <div className={styles.emptyOverlay} role="status">
              {loading ? 'กำลังโหลดแท่งราคา…' : emptyText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
