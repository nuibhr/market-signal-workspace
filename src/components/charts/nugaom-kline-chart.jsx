'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './nugaom-pro-chart.module.css';

const EMPTY_ARR = Object.freeze([]);
let customOverlaysRegistered = false;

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
    case 'channel':
      return <svg {...props}><path d="M4 15 17 5M7 19 20 9"/><path d="M6 17 18 7" strokeDasharray="2 2" opacity="0.6"/></svg>;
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
    case 'trash':
      return <svg {...props}><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>;
    case 'candles':
      return <svg {...props}><path d="M8 4v3M8 15v5"/><rect x="6" y="7" width="4" height="8" rx="0.8"/><path d="M16 3v4M16 14v6"/><rect x="14" y="7" width="4" height="7" rx="0.8"/></svg>;
    case 'hollow':
      return <svg {...props}><path d="M8 4v3M8 15v5"/><rect x="6" y="7" width="4" height="8" rx="0.8"/><path d="M16 4v4M16 14v5"/><rect x="14" y="8" width="4" height="6" rx="0.8" fill="currentColor"/></svg>;
    case 'ohlc':
      return <svg {...props}><path d="M8 4v16M5 9h3M8 15h3M16 4v16M13 13h3M16 8h3"/></svg>;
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

function registerNugaomOverlays(registerOverlay) {
  if (customOverlaysRegistered) return;
  customOverlaysRegistered = true;

  // 1. TradingView-Style Color-Banded Draggable Fibonacci Retracement
  const FIB_DEF = [
    { r: 0, color: '#94a3b8', fill: 'rgba(148, 163, 184, 0.06)' },
    { r: 0.236, color: '#f43f5e', fill: 'rgba(244, 63, 94, 0.07)' },
    { r: 0.382, color: '#f59e0b', fill: 'rgba(245, 158, 11, 0.08)' },
    { r: 0.5, color: '#10b981', fill: 'rgba(16, 185, 129, 0.09)' },
    { r: 0.618, color: '#22d3ee', fill: 'rgba(34, 211, 238, 0.12)' },
    { r: 0.786, color: '#818cf8', fill: 'rgba(129, 140, 248, 0.08)' },
    { r: 1, color: '#94a3b8', fill: null },
  ];

  registerOverlay({
    name: 'nugaomFib',
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, bounding, overlay, precision }) => {
      const points = overlay.points || [];
      if (coordinates.length < 2 || !Number.isFinite(points[0]?.value) || !Number.isFinite(points[1]?.value)) {
        return [];
      }
      const pPrec = precision?.price ?? 2;
      const startX = Math.min(coordinates[0].x, coordinates[1].x);
      const endX = Math.max(Math.max(coordinates[0].x, coordinates[1].x), Math.min(bounding.width, startX + 180));
      const yDiff = coordinates[0].y - coordinates[1].y;
      const valDiff = points[0].value - points[1].value;
      const figures = [];

      // Diagonal swing connector
      figures.push({
        type: 'line',
        attrs: { coordinates: [coordinates[0], coordinates[1]] },
        styles: { style: 'dashed', dashedValue: [4, 4], color: 'rgba(148, 163, 184, 0.55)', size: 1 },
      });

      const levels = FIB_DEF.map((def) => ({
        ...def,
        y: coordinates[1].y + yDiff * def.r,
        val: points[1].value + valDiff * def.r,
      }));

      for (let i = 0; i < levels.length - 1; i++) {
        const a = levels[i];
        const b = levels[i + 1];
        if (!a.fill) continue;
        figures.push({
          type: 'rect',
          ignoreEvent: true,
          attrs: {
            x: startX,
            y: Math.min(a.y, b.y),
            width: Math.max(20, endX - startX),
            height: Math.abs(b.y - a.y),
          },
          styles: { style: 'fill', color: a.fill },
        });
      }

      for (const lvl of levels) {
        figures.push({
          type: 'line',
          attrs: { coordinates: [{ x: startX, y: lvl.y }, { x: endX, y: lvl.y }] },
          styles: {
            color: lvl.color,
            size: lvl.r === 0.618 || lvl.r === 0.5 ? 1.6 : 1.1,
            style: lvl.r === 0 || lvl.r === 1 ? 'solid' : 'dashed',
            dashedValue: [4, 3],
          },
        });
        figures.push({
          type: 'text',
          ignoreEvent: true,
          attrs: {
            x: startX + 6,
            y: lvl.y - 3,
            text: `${lvl.r.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')} (${lvl.val.toFixed(pPrec)})`,
            baseline: 'bottom',
          },
          styles: {
            color: lvl.color,
            size: 10.5,
            weight: 'bold',
            backgroundColor: 'transparent',
            paddingLeft: 0,
            paddingRight: 0,
          },
        });
      }
      return figures;
    },
  });

  // 2. Draggable TradingView Price Range / Measure Box
  registerOverlay({
    name: 'nugaomMeasure',
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, overlay, precision }) => {
      const points = overlay.points || [];
      if (coordinates.length < 2 || !Number.isFinite(points[0]?.value) || !Number.isFinite(points[1]?.value)) return [];
      const pPrec = precision?.price ?? 2;
      const left = Math.min(coordinates[0].x, coordinates[1].x);
      const top = Math.min(coordinates[0].y, coordinates[1].y);
      const width = Math.max(6, Math.abs(coordinates[1].x - coordinates[0].x));
      const height = Math.max(6, Math.abs(coordinates[1].y - coordinates[0].y));
      const delta = points[1].value - points[0].value;
      const pct = points[0].value > 0 ? (delta / points[0].value) * 100 : 0;
      const barsDiff = Number.isFinite(points[0].dataIndex) && Number.isFinite(points[1].dataIndex)
        ? Math.abs(points[1].dataIndex - points[0].dataIndex)
        : null;
      const up = delta >= 0;
      const stroke = up ? '#38bdf8' : '#fb7185';
      const fill = up ? 'rgba(56, 189, 248, 0.16)' : 'rgba(244, 63, 94, 0.16)';
      const label = `${delta >= 0 ? '+' : ''}${delta.toFixed(pPrec)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)${barsDiff != null ? ` · ${barsDiff} แท่ง` : ''}`;

      return [
        {
          type: 'rect',
          attrs: { x: left, y: top, width, height },
          styles: { style: 'stroke_fill', color: fill, borderColor: stroke, borderSize: 1.2, borderStyle: 'dashed' },
        },
        {
          type: 'text',
          ignoreEvent: true,
          attrs: { x: left + width / 2, y: Math.max(18, top - 6), text: label, align: 'center', baseline: 'bottom' },
          styles: {
            color: '#f8fafc',
            backgroundColor: up ? 'rgba(14, 116, 144, 0.94)' : 'rgba(159, 18, 57, 0.94)',
            borderRadius: 5,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 4,
            paddingBottom: 4,
            size: 11,
            weight: 'bold',
          },
        },
      ];
    },
  });

  // 3. Draggable Long / Short 2R Position Calculator Box
  function makeRrOverlay(name, isLong) {
    registerOverlay({
      name,
      totalStep: 3,
      needDefaultPointFigure: true,
      needDefaultXAxisFigure: true,
      needDefaultYAxisFigure: true,
      createPointFigures: ({ coordinates, bounding, overlay, precision }) => {
        const points = overlay.points || [];
        if (coordinates.length < 2 || !Number.isFinite(points[0]?.value) || !Number.isFinite(points[1]?.value)) return [];
        const pPrec = precision?.price ?? 2;
        const entry = points[0].value;
        const stop = points[1].value;
        const risk = Math.abs(entry - stop);
        if (risk <= 0) return [];
        const yEntry = coordinates[0].y;
        const yStop = coordinates[1].y;
        const yRiskPx = Math.abs(yStop - yEntry);
        const yTarget = isLong ? yEntry - yRiskPx * 2 : yEntry + yRiskPx * 2;
        const targetVal = isLong ? entry + risk * 2 : entry - risk * 2;
        const startX = Math.min(coordinates[0].x, coordinates[1].x);
        const boxW = Math.max(140, Math.min(240, bounding.width - startX - 10));

        const pTop = Math.min(yEntry, yTarget);
        const pH = Math.max(6, Math.abs(yTarget - yEntry));
        const rTop = Math.min(yEntry, yStop);
        const rH = Math.max(6, Math.abs(yStop - yEntry));
        const gainPct = ((targetVal - entry) / entry) * 100;
        const riskPct = ((stop - entry) / entry) * 100;

        return [
          {
            type: 'rect',
            attrs: { x: startX, y: pTop, width: boxW, height: pH },
            styles: { style: 'stroke_fill', color: 'rgba(16, 185, 129, 0.20)', borderColor: 'rgba(16, 185, 129, 0.72)', borderSize: 1 },
          },
          {
            type: 'rect',
            attrs: { x: startX, y: rTop, width: boxW, height: rH },
            styles: { style: 'stroke_fill', color: 'rgba(244, 63, 94, 0.20)', borderColor: 'rgba(244, 63, 94, 0.72)', borderSize: 1 },
          },
          {
            type: 'line',
            attrs: { coordinates: [{ x: startX, y: yEntry }, { x: startX + boxW, y: yEntry }] },
            styles: { color: '#38bdf8', size: 1.8 },
          },
          {
            type: 'text',
            ignoreEvent: true,
            attrs: { x: startX + 6, y: pTop + 4, text: `2R TP ${targetVal.toFixed(pPrec)} (${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}%)`, baseline: 'top' },
            styles: { color: '#6ee7b7', backgroundColor: 'rgba(6, 78, 59, 0.9)', paddingLeft: 5, paddingRight: 5, paddingTop: 2, paddingBottom: 2, borderRadius: 4, size: 10.5, weight: 'bold' },
          },
          {
            type: 'text',
            ignoreEvent: true,
            attrs: { x: startX + 6, y: rTop + rH - 4, text: `SL ${stop.toFixed(pPrec)} (${riskPct >= 0 ? '+' : ''}${riskPct.toFixed(2)}%)`, baseline: 'bottom' },
            styles: { color: '#fda4af', backgroundColor: 'rgba(136, 19, 55, 0.9)', paddingLeft: 5, paddingRight: 5, paddingTop: 2, paddingBottom: 2, borderRadius: 4, size: 10.5, weight: 'bold' },
          },
        ];
      },
    });
  }
  makeRrOverlay('nugaomLongRR', true);
  makeRrOverlay('nugaomShortRR', false);

  // 4. Locked Active Trade Plan Shaded Overlay (Entry / SL / TP1 / TP2)
  registerOverlay({
    name: 'nugaomPlanOverlay',
    totalStep: 4,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay, precision }) => {
      const points = overlay.points || [];
      if (coordinates.length < 3) return [];
      const pPrec = precision?.price ?? 1;
      const yEntry = coordinates[0].y;
      const yStop = coordinates[1].y;
      const yTp1 = coordinates[2].y;
      const yTp2 = coordinates[3]?.y ?? yTp1;
      const entryVal = points[0]?.value;
      const stopVal = points[1]?.value;
      const tp1Val = points[2]?.value;
      const tp2Val = points[3]?.value ?? tp1Val;

      const startX = Math.max(40, bounding.width * 0.62);
      const endX = bounding.width - 4;
      const boxW = Math.max(80, endX - startX);
      const figures = [];

      // Profit zone (Entry -> TP2)
      const pTop = Math.min(yEntry, yTp2);
      const pH = Math.max(4, Math.abs(yTp2 - yEntry));
      figures.push({
        type: 'rect',
        ignoreEvent: true,
        attrs: { x: startX, y: pTop, width: boxW, height: pH },
        styles: { style: 'stroke_fill', color: 'rgba(16, 185, 129, 0.14)', borderColor: 'rgba(16, 185, 129, 0.45)', borderSize: 1 },
      });

      // Risk zone (Entry -> SL)
      const rTop = Math.min(yEntry, yStop);
      const rH = Math.max(4, Math.abs(yStop - yEntry));
      figures.push({
        type: 'rect',
        ignoreEvent: true,
        attrs: { x: startX, y: rTop, width: boxW, height: rH },
        styles: { style: 'stroke_fill', color: 'rgba(244, 63, 94, 0.15)', borderColor: 'rgba(244, 63, 94, 0.45)', borderSize: 1 },
      });

      // Horizontal lines across right 38% + subtle full guide
      const lines = [
        { y: yEntry, color: '#38bdf8', label: `Entry ${entryVal?.toFixed(pPrec)}`, style: 'solid', size: 1.8, bg: 'rgba(2, 132, 199, 0.92)' },
        { y: yStop, color: '#f43f5e', label: `SL ${stopVal?.toFixed(pPrec)}`, style: 'dashed', size: 1.2, bg: 'rgba(190, 18, 60, 0.92)' },
        { y: yTp1, color: '#10b981', label: `TP1 ${tp1Val?.toFixed(pPrec)}`, style: 'dashed', size: 1.2, bg: 'rgba(4, 120, 87, 0.92)' },
      ];
      if (Number.isFinite(tp2Val) && tp2Val !== tp1Val) {
        lines.push({ y: yTp2, color: '#34d399', label: `TP2 ${tp2Val.toFixed(pPrec)}`, style: 'dashed', size: 1, bg: 'rgba(6, 95, 70, 0.92)' });
      }
      for (const l of lines) {
        figures.push({
          type: 'line',
          ignoreEvent: true,
          attrs: { coordinates: [{ x: startX, y: l.y }, { x: endX, y: l.y }] },
          styles: { color: l.color, size: l.size, style: l.style, dashedValue: [5, 3] },
        });
        figures.push({
          type: 'text',
          ignoreEvent: true,
          attrs: { x: endX - 6, y: l.y - 3, text: l.label, align: 'right', baseline: 'bottom' },
          styles: {
            color: '#ffffff',
            backgroundColor: l.bg,
            borderRadius: 4,
            paddingLeft: 6,
            paddingRight: 6,
            paddingTop: 2,
            paddingBottom: 2,
            size: 10,
            weight: 'bold',
          },
        });
      }
      return figures;
    },
  });
}

function toKLineBars(rawBars) {
  if (!Array.isArray(rawBars) || !rawBars.length) return EMPTY_ARR;
  const byTs = new Map();
  for (const bar of rawBars) {
    if (!bar) continue;
    const open = Number(bar.open);
    const high = Number(bar.high);
    const low = Number(bar.low);
    const close = Number(bar.close);
    if (![open, high, low, close].every(Number.isFinite)) continue;
    let ts;
    if (typeof bar.time === 'number') {
      ts = bar.time > 1e12 ? bar.time : bar.time * 1000;
    } else if (typeof bar.time === 'string') {
      const parsed = Date.parse(bar.time.includes('T') ? bar.time : `${bar.time}T00:00:00+07:00`);
      if (!Number.isFinite(parsed)) continue;
      ts = parsed;
    } else {
      continue;
    }
    const vol = Number.isFinite(Number(bar.volume)) ? Number(bar.volume) : 0;
    const avgP = (open + Math.max(high, open, close) + Math.min(low, open, close) + close) / 4;
    byTs.set(ts, {
      timestamp: ts,
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
      volume: vol,
      turnover: vol * avgP,
    });
  }
  return [...byTs.values()].sort((a, b) => a.timestamp - b.timestamp);
}

const CHART_STYLES = [
  { id: 'candle_solid', label: 'แท่งเทียน', icon: 'candles' },
  { id: 'candle_stroke', label: 'Hollow', icon: 'hollow' },
  { id: 'ohlc', label: 'OHLC', icon: 'ohlc' },
  { id: 'area', label: 'Area', icon: 'area' },
];

const DRAW_TOOLS = [
  { id: 'cursor', label: 'เคอร์เซอร์ (คลิกลากเส้นที่วาดเพื่อปรับจุด / คลิกขวาเพื่อลบ)', icon: 'crosshair' },
  { id: 'nugaomFib', label: 'Fibonacci Retracement (คลิก 2 จุด · ลากจุดปรับขยับได้ตลอด)', icon: 'fib' },
  { id: 'segment', label: 'เทรนด์ไลน์ (คลิก 2 จุด · ลากปรับจุดได้)', icon: 'trend' },
  { id: 'rayLine', label: 'เส้น Ray ต่อแนวโน้ม (คลิก 2 จุด)', icon: 'ray' },
  { id: 'horizontalStraightLine', label: 'เส้นแนวรับ / แนวต้าน (คลิก 1 จุด · ลากขึ้นลงได้)', icon: 'hline' },
  { id: 'parallelStraightLine', label: 'Parallel Channel กรอบคู่ขนาน (คลิก 3 จุด)', icon: 'channel' },
  { id: 'nugaomLongRR', label: 'วางแผน Long 2R (คลิก Entry → SL · ลากปรับได้)', icon: 'long' },
  { id: 'nugaomShortRR', label: 'วางแผน Short 2R (คลิก Entry → SL · ลากปรับได้)', icon: 'short' },
  { id: 'nugaomMeasure', label: 'วัดระยะ จุด / % / แท่งเทียน (คลิก 2 จุด)', icon: 'measure' },
];

export default function NugaomKLineChart({
  symbol = 'TFEX',
  timeframe = '15m',
  bars = EMPTY_ARR,
  theme = 'dark',
  timeZone = 'Asia/Bangkok',
  pricePrecision = 1,
  height = 510,
  plan = null,
  loading = false,
  emptyText = 'ยังไม่มีแท่งราคา',
  ariaLabel = '',
}) {
  const hostRef = useRef(null);
  const chartRef = useRef(null);
  const klineModRef = useRef(null);
  const paneIdsRef = useRef({ vol: null, rsi: null, macd: null, kdj: null });
  const planOverlayIdRef = useRef(null);

  const [chartType, setChartType] = useState('candle_solid');
  const [showEma, setShowEma] = useState(true);
  const [showBoll, setShowBoll] = useState(false);
  const [showVwap, setShowVwap] = useState(true);
  const [showPlan, setShowPlan] = useState(Boolean(plan));
  const [showVol, setShowVol] = useState(true);
  const [showRsi, setShowRsi] = useState(false);
  const [showMacd, setShowMacd] = useState(false);
  const [showKdj, setShowKdj] = useState(false);
  const [scaleType, setScaleType] = useState('normal'); // 'normal' | 'log' | 'percentage'
  const [magnet, setMagnet] = useState(true);
  const [activeTool, setActiveTool] = useState('cursor');
  const [drawCount, setDrawCount] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [shotStatus, setShotStatus] = useState('');
  const [chartReady, setChartReady] = useState(0);

  const dataList = useMemo(() => toKLineBars(bars), [bars]);
  const precision = Number.isFinite(pricePrecision) ? pricePrecision : 1;

  const subPaneCount = (showVol ? 1 : 0) + (showRsi ? 1 : 0) + (showMacd ? 1 : 0) + (showKdj ? 1 : 0);
  const computedHeight = fullscreen
    ? 'calc(100vh - 90px)'
    : `${Math.max(height, 480) + Math.max(0, subPaneCount - 1) * 95}px`;

  // Initialize KLineChart once per mount
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return undefined;
    let cancelled = false;
    let observer = null;

    async function boot() {
      const kline = await import('klinecharts');
      if (cancelled || !container) return;
      klineModRef.current = kline;
      registerNugaomOverlays(kline.registerOverlay);

      const dark = theme !== 'light';
      const chart = kline.init(container, {
        timezone: timeZone,
        styles: {
          grid: {
            show: true,
            horizontal: { show: true, size: 1, color: dark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.06)', style: 'dashed', dashedValue: [2, 3] },
            vertical: { show: true, size: 1, color: dark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.06)', style: 'dashed', dashedValue: [2, 3] },
          },
          candle: {
            type: 'candle_solid',
            bar: {
              upColor: '#089981',
              downColor: '#f23645',
              noChangeColor: '#64748b',
              upBorderColor: '#089981',
              downBorderColor: '#f23645',
              noChangeBorderColor: '#64748b',
              upWickColor: '#089981',
              downWickColor: '#f23645',
              noChangeWickColor: '#64748b',
            },
            area: {
              lineSize: 2,
              lineColor: '#38bdf8',
              value: 'close',
              backgroundColor: [
                { offset: 0, color: 'rgba(56, 189, 248, 0.02)' },
                { offset: 1, color: 'rgba(56, 189, 248, 0.24)' },
              ],
            },
            priceMark: {
              show: true,
              high: { show: true, color: '#94a3b8', textSize: 10 },
              low: { show: true, color: '#94a3b8', textSize: 10 },
              last: {
                show: true,
                upColor: '#089981',
                downColor: '#f23645',
                noChangeColor: '#64748b',
                line: { show: true, style: 'dashed', dashedValue: [4, 4], size: 1 },
                text: { show: true, size: 11, paddingLeft: 6, paddingRight: 6, paddingTop: 3, paddingBottom: 3, borderRadius: 4, color: '#ffffff' },
              },
            },
            tooltip: {
              showRule: 'always',
              showType: 'standard',
              labels: ['เวลา ', 'O ', 'C ', 'H ', 'L ', 'Vol '],
              text: { size: 11, color: dark ? '#cbd5e1' : '#334155', marginLeft: 8, marginTop: 6 },
            },
          },
          indicator: {
            tooltip: {
              showRule: 'always',
              text: { size: 10.5, color: dark ? '#94a3b8' : '#475569' },
            },
            lines: [
              { style: 'solid', smooth: false, size: 1.5, color: '#f59e0b' },
              { style: 'solid', smooth: false, size: 1.5, color: '#a78bfa' },
              { style: 'solid', smooth: false, size: 1.4, color: '#38bdf8' },
              { style: 'solid', smooth: false, size: 1.4, color: '#facc15' },
              { style: 'solid', smooth: false, size: 1.4, color: '#fb7185' },
            ],
          },
          xAxis: {
            axisLine: { color: dark ? 'rgba(148, 163, 184, 0.16)' : '#cbd5e1' },
            tickLine: { color: dark ? 'rgba(148, 163, 184, 0.16)' : '#cbd5e1' },
            tickText: { color: dark ? '#8b9bb4' : '#475569', size: 11 },
          },
          yAxis: {
            type: 'normal',
            axisLine: { color: dark ? 'rgba(148, 163, 184, 0.16)' : '#cbd5e1' },
            tickLine: { color: dark ? 'rgba(148, 163, 184, 0.16)' : '#cbd5e1' },
            tickText: { color: dark ? '#8b9bb4' : '#475569', size: 11 },
          },
          separator: { size: 1, color: dark ? 'rgba(148, 163, 184, 0.14)' : '#e2e8f0', activeBackgroundColor: 'rgba(56, 189, 248, 0.35)' },
          crosshair: {
            show: true,
            horizontal: {
              show: true,
              line: { show: true, style: 'dashed', dashedValue: [4, 3], size: 1, color: 'rgba(148, 163, 184, 0.4)' },
              text: { show: true, color: '#f8fafc', size: 11, backgroundColor: '#1e293b', borderRadius: 4 },
            },
            vertical: {
              show: true,
              line: { show: true, style: 'dashed', dashedValue: [4, 3], size: 1, color: 'rgba(148, 163, 184, 0.4)' },
              text: { show: true, color: '#f8fafc', size: 11, backgroundColor: '#1e293b', borderRadius: 4 },
            },
          },
          overlay: {
            point: {
              color: '#38bdf8',
              borderColor: 'rgba(56, 189, 248, 0.35)',
              borderSize: 3,
              radius: 4.5,
              activeColor: '#fbbf24',
              activeBorderColor: 'rgba(251, 191, 36, 0.4)',
              activeBorderSize: 4,
              activeRadius: 5.5,
            },
            line: { color: '#fbbf24', size: 1.8 },
            rect: { color: 'rgba(56, 189, 248, 0.15)', borderColor: '#38bdf8', borderSize: 1 },
            polygon: { color: 'rgba(56, 189, 248, 0.15)', borderColor: '#38bdf8', borderSize: 1 },
            text: { color: '#f8fafc', backgroundColor: 'rgba(15, 23, 42, 0.92)', size: 11, borderRadius: 4 },
          },
        },
      });
      chartRef.current = chart;
      chart.setOffsetRightDistance(96);
      chart.setBarSpace(10);
      chart.setPriceVolumePrecision(precision, 0);
      setChartReady((v) => v + 1);

      observer = new ResizeObserver(() => {
        try { chart.resize(); } catch {}
      });
      observer.observe(container);
    }

    boot();
    return () => {
      cancelled = true;
      observer?.disconnect();
      if (chartRef.current && klineModRef.current) {
        try { klineModRef.current.dispose(container); } catch {}
      }
      chartRef.current = null;
      paneIdsRef.current = { vol: null, rsi: null, macd: null, kdj: null };
      planOverlayIdRef.current = null;
    };
  }, [theme, timeZone]);

  // Apply data & precision smoothly (fires reliably once chartReady > 0 AND on any symbol/frame/data change)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    chart.setPriceVolumePrecision(precision, 0);
    if (dataList.length) {
      chart.applyNewData(dataList);
      chart.setBarSpace(10);
      chart.setOffsetRightDistance(96);
      chart.scrollToRealTime(0);
    }
  }, [chartReady, symbol, timeframe, dataList, precision]);

  // Sync chart style & Y-axis scale mode
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    chart.setStyles({
      candle: { type: chartType },
      yAxis: { type: scaleType },
    });
  }, [chartReady, chartType, scaleType]);

  // Sync Main-Pane Overlays (EMA, BOLL, AVP/VWAP)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    try { chart.removeIndicator('candle_pane', 'EMA'); } catch {}
    try { chart.removeIndicator('candle_pane', 'BOLL'); } catch {}
    try { chart.removeIndicator('candle_pane', 'AVP'); } catch {}
    if (showEma) chart.createIndicator({ name: 'EMA', calcParams: [20, 50, 200] }, true, { id: 'candle_pane' });
    if (showBoll) chart.createIndicator({ name: 'BOLL', calcParams: [20, 2] }, true, { id: 'candle_pane' });
    if (showVwap) chart.createIndicator('AVP', true, { id: 'candle_pane' });
  }, [chartReady, symbol, timeframe, showEma, showBoll, showVwap, dataList]);

  // Sync Sub-Pane Indicators (VOL, RSI, MACD, KDJ)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    const syncSub = (key, name, enabled, heightPx) => {
      const existing = paneIdsRef.current[key];
      if (enabled && !existing) {
        paneIdsRef.current[key] = chart.createIndicator(name, false, { height: heightPx });
      } else if (!enabled && existing) {
        try { chart.removeIndicator(existing, name); } catch {}
        paneIdsRef.current[key] = null;
      }
    };
    syncSub('vol', 'VOL', showVol, 84);
    syncSub('rsi', 'RSI', showRsi, 96);
    syncSub('macd', 'MACD', showMacd, 96);
    syncSub('kdj', 'KDJ', showKdj, 96);
    try { chart.resize(); } catch {}
  }, [chartReady, showVol, showRsi, showMacd, showKdj]);

  // Sync Active Trade Plan Overlay (Entry / SL / TP1 / TP2)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    if (planOverlayIdRef.current) {
      try { chart.removeOverlay(planOverlayIdRef.current); } catch {}
      planOverlayIdRef.current = null;
    }
    if (showPlan && plan && Number.isFinite(plan.entry) && Number.isFinite(plan.stop) && dataList.length) {
      const lastTs = dataList.at(-1).timestamp;
      const pts = [
        { timestamp: lastTs, value: plan.entry },
        { timestamp: lastTs, value: plan.stop },
        { timestamp: lastTs, value: Number.isFinite(plan.tp1) ? plan.tp1 : plan.entry },
        { timestamp: lastTs, value: Number.isFinite(plan.tp2) ? plan.tp2 : (plan.tp1 ?? plan.entry) },
      ];
      const id = chart.createOverlay({
        name: 'nugaomPlanOverlay',
        lock: true,
        points: pts,
      });
      if (typeof id === 'string') planOverlayIdRef.current = id;
    }
  }, [chartReady, symbol, timeframe, showPlan, plan, dataList]);

  // Trigger interactive KLineChart drawing tool
  const activateDrawingTool = useCallback((toolId) => {
    const chart = chartRef.current;
    setActiveTool(toolId);
    if (!chart || toolId === 'cursor') return;
    chart.createOverlay({
      name: toolId,
      mode: magnet ? 'weak_magnet' : 'normal',
      onDrawEnd: () => {
        setDrawCount((c) => c + 1);
        setActiveTool('cursor');
      },
      onRightClick: (event) => {
        if (event?.overlay?.id) {
          chart.removeOverlay(event.overlay.id);
          setDrawCount((c) => Math.max(0, c - 1));
        }
        return true;
      },
    });
  }, [magnet]);

  function autoFit() {
    const chart = chartRef.current;
    if (!chart) return;
    chart.setBarSpace(10);
    chart.setOffsetRightDistance(96);
    chart.scrollToRealTime(180);
  }

  function zoom(scale) {
    const chart = chartRef.current;
    if (!chart) return;
    try { chart.zoomAtCoordinate(scale); } catch {}
  }

  function clearAllDrawings() {
    const chart = chartRef.current;
    if (!chart) return;
    // Remove all overlays then re-attach plan if shown
    chart.removeOverlay();
    planOverlayIdRef.current = null;
    setDrawCount(0);
    setActiveTool('cursor');
    if (showPlan && plan && Number.isFinite(plan.entry) && Number.isFinite(plan.stop) && dataList.length) {
      const lastTs = dataList.at(-1).timestamp;
      const id = chart.createOverlay({
        name: 'nugaomPlanOverlay',
        lock: true,
        points: [
          { timestamp: lastTs, value: plan.entry },
          { timestamp: lastTs, value: plan.stop },
          { timestamp: lastTs, value: Number.isFinite(plan.tp1) ? plan.tp1 : plan.entry },
          { timestamp: lastTs, value: Number.isFinite(plan.tp2) ? plan.tp2 : (plan.tp1 ?? plan.entry) },
        ],
      });
      if (typeof id === 'string') planOverlayIdRef.current = id;
    }
  }

  function capturePng() {
    const chart = chartRef.current;
    if (!chart || typeof chart.getConvertPictureUrl !== 'function') return;
    try {
      const url = chart.getConvertPictureUrl(true, 'png', theme === 'light' ? '#ffffff' : '#090d16');
      const link = document.createElement('a');
      link.download = `nugaom-kline-${symbol}-${timeframe}.png`;
      link.href = url;
      link.click();
      setShotStatus('Saved');
      setTimeout(() => setShotStatus(''), 2000);
    } catch {
      setShotStatus('Error');
      setTimeout(() => setShotStatus(''), 2000);
    }
  }

  const activeFxCount = [showEma, showBoll, showVwap, showPlan && Boolean(plan), showVol, showRsi, showMacd, showKdj].filter(Boolean).length;

  return (
    <div className={`${styles.shell} ${fullscreen ? styles.fullscreen : ''}`} data-theme={theme}>
      {/* ─── KLineChart Pro Top Command Bar ─── */}
      <div className={styles.topBar} role="toolbar" aria-label="แถบเครื่องมือกราฟ KLineChart Pro">
        <div className={styles.barGroup}>
          <div className={styles.segmented} role="group" aria-label="รูปแบบแท่งเทียน">
            {CHART_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`${styles.segBtn} ${chartType === st.id ? styles.segBtnActive : ''}`}
                onClick={() => setChartType(st.id)}
                title={st.label}
                aria-label={st.label}
              >
                <Icon name={st.icon} size={14} />
                {chartType === st.id && <span className={styles.segLabel}>{st.label}</span>}
              </button>
            ))}
          </div>

          <span className={styles.vDivider} aria-hidden="true" />

          <div className={styles.popoverAnchor}>
            <button
              type="button"
              className={`${styles.cmdBtn} ${fxOpen ? styles.cmdBtnActive : ''}`}
              onClick={() => setFxOpen((v) => !v)}
              aria-expanded={fxOpen}
            >
              <Icon name="fx" size={14} />
              <span>อินดิเคเตอร์</span>
              <span className={styles.countBadge}>{activeFxCount}</span>
            </button>
            {fxOpen && (
              <div className={styles.fxPopover} role="dialog" aria-label="เลือกอินดิเคเตอร์ KLineChart">
                <div className={styles.fxSectionTitle}>Main Chart Overlays</div>
                <label className={styles.fxRow}><input type="checkbox" checked={showEma} onChange={(e) => setShowEma(e.target.checked)} /><span>EMA (20 / 50 / 200)</span><small>เทรนด์</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showBoll} onChange={(e) => setShowBoll(e.target.checked)} /><span>Bollinger Bands (20, 2)</span><small>กรอบผันผวน</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showVwap} onChange={(e) => setShowVwap(e.target.checked)} /><span>VWAP / Average Price</span><small>ต้นทุนเฉลี่ย</small></label>
                {plan && <label className={styles.fxRow}><input type="checkbox" checked={showPlan} onChange={(e) => setShowPlan(e.target.checked)} /><span>Trade Plan (Entry/SL/TP)</span><small>กล่องแผนเทรด</small></label>}
                <div className={styles.fxSectionTitle}>Sub-Panes (ปรับความสูงได้)</div>
                <label className={styles.fxRow}><input type="checkbox" checked={showVol} onChange={(e) => setShowVol(e.target.checked)} /><span>Volume (ปริมาณซื้อขาย)</span><small>VOL</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showRsi} onChange={(e) => setShowRsi(e.target.checked)} /><span>RSI (Relative Strength)</span><small>โมเมนตัม</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showMacd} onChange={(e) => setShowMacd(e.target.checked)} /><span>MACD (12, 26, 9)</span><small>รอบคลื่น</small></label>
                <label className={styles.fxRow}><input type="checkbox" checked={showKdj} onChange={(e) => setShowKdj(e.target.checked)} /><span>KDJ Stochastic</span><small>จังหวะกลับตัว</small></label>
                <button type="button" className={styles.fxDoneBtn} onClick={() => setFxOpen(false)}>ปิดหน้าต่าง</button>
              </div>
            )}
          </div>

          <button type="button" className={`${styles.quickChip} ${showEma ? styles.quickChipActive : ''}`} onClick={() => setShowEma((v) => !v)}>EMA</button>
          <button type="button" className={`${styles.quickChip} ${showBoll ? styles.quickChipActive : ''}`} onClick={() => setShowBoll((v) => !v)}>BOLL</button>
          <button type="button" className={`${styles.quickChip} ${showVwap ? styles.quickChipActive : ''}`} onClick={() => setShowVwap((v) => !v)}>VWAP</button>
          {plan && (
            <button type="button" className={`${styles.quickChip} ${showPlan ? styles.quickChipActive : ''}`} onClick={() => setShowPlan((v) => !v)}>
              <Icon name="plan" size={12} /> Plan
            </button>
          )}
          <button type="button" className={`${styles.quickChip} ${showRsi ? styles.quickChipActive : ''}`} onClick={() => setShowRsi((v) => !v)}>RSI</button>
          <button type="button" className={`${styles.quickChip} ${showMacd ? styles.quickChipActive : ''}`} onClick={() => setShowMacd((v) => !v)}>MACD</button>
        </div>

        <div className={styles.barGroup}>
          <button type="button" className={`${styles.cmdBtn} ${styles.autoBtn}`} onClick={autoFit} title="Auto-Fit จัดระยะแท่งเทียนสวยพอดีจอทันที">
            <Icon name="autofit" size={14} />
            <span>Auto</span>
          </button>
          <div className={styles.iconPair}>
            <button type="button" className={styles.iconBtn} onClick={() => zoom(0.25)} title="ซูมเข้า"><Icon name="zoomIn" size={14} /></button>
            <button type="button" className={styles.iconBtn} onClick={() => zoom(-0.25)} title="ซูมออก"><Icon name="zoomOut" size={14} /></button>
          </div>
          <button type="button" className={styles.iconBtn} onClick={capturePng} title="บันทึกรูปกราฟ PNG">
            {shotStatus ? <span className={styles.shotOk}>{shotStatus}</span> : <Icon name="camera" size={14} />}
          </button>
          <button type="button" className={`${styles.iconBtn} ${fullscreen ? styles.iconBtnActive : ''}`} onClick={() => setFullscreen((v) => !v)} title={fullscreen ? 'ย่อกราฟ' : 'ขยายกราฟเต็มจอ'}>
            <Icon name={fullscreen ? 'shrink' : 'expand'} size={14} />
          </button>
        </div>
      </div>

      {/* ─── Left Vertical Draggable Drawing Rail + Native KLineChart Canvas ─── */}
      <div className={styles.workspaceBody}>
        <aside className={styles.drawRail} aria-label="เครื่องมือวาดกราฟ KLineChart Pro">
          {DRAW_TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              className={`${styles.railBtn} ${activeTool === tool.id ? styles.railBtnActive : ''}`}
              onClick={() => activateDrawingTool(tool.id)}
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
            className={`${styles.railBtn} ${magnet ? styles.railBtnMagnet : ''}`}
            onClick={() => setMagnet((v) => !v)}
            title={magnet ? 'โหมดแม่เหล็กเปิดอยู่ (ดูดติด High/Low แท่งเทียนอัตโนมัติ)' : 'เปิดโหมดแม่เหล็ก OHLC'}
            aria-pressed={magnet}
          >
            <Icon name="magnet" size={15} />
          </button>
          <button
            type="button"
            className={`${styles.railBtn} ${drawCount > 0 ? styles.railBtnDanger : ''}`}
            onClick={clearAllDrawings}
            disabled={drawCount === 0}
            title={`ล้างเส้นวาดทั้งหมด (${drawCount}) · หรือคลิกขวาที่เส้นเพื่อลบทีละอัน`}
          >
            <Icon name="trash" size={15} />
            {drawCount > 0 && <span className={styles.railCount}>{drawCount}</span>}
          </button>
        </aside>

        <div
          className={`${styles.canvasWrap} ${activeTool !== 'cursor' ? styles.canvasDrawing : ''}`}
          style={{ height: computedHeight }}
          onDoubleClick={autoFit}
        >
          <div
            ref={hostRef}
            className={styles.canvasHost}
            role="img"
            aria-label={ariaLabel || `กราฟ KLineChart Pro ${symbol} ${timeframe}`}
          />

          {activeTool !== 'cursor' && (
            <div className={styles.toolHint}>
              {DRAW_TOOLS.find((t) => t.id === activeTool)?.label}
              <button type="button" className={styles.hintEsc} onClick={() => setActiveTool('cursor')}>ยกเลิก</button>
            </div>
          )}

          <div className={styles.scaleMicroBar} role="group" aria-label="ปรับสเกลแกนราคา">
            <button
              type="button"
              className={`${styles.microBtn} ${scaleType === 'percentage' ? styles.microBtnActive : ''}`}
              onClick={() => setScaleType((s) => (s === 'percentage' ? 'normal' : 'percentage'))}
              title="สเกลเปอร์เซ็นต์ (%)"
            >%</button>
            <button
              type="button"
              className={`${styles.microBtn} ${scaleType === 'log' ? styles.microBtnActive : ''}`}
              onClick={() => setScaleType((s) => (s === 'log' ? 'normal' : 'log'))}
              title="สเกล Logarithmic"
            >log</button>
            <button
              type="button"
              className={`${styles.microBtn} ${styles.microBtnAuto}`}
              onClick={autoFit}
              title="Auto-Fit จัดระยะกราฟพอดีจอ"
            >auto</button>
          </div>

          {!dataList.length && (
            <div className={styles.emptyOverlay} role="status">
              {loading ? 'กำลังโหลดแท่งราคาจาก Settrade TFEX…' : emptyText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
