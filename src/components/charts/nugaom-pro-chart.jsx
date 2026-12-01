'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './nugaom-pro-chart.module.css';

const EMPTY_ARR = Object.freeze([]);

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
  for (let i = signalPeriod - 1; i < macdLine.length; i++) {
    if (i >= signalPeriod) {
      sig = macdLine[i].value * k + sig * (1 - k);
      signalLine.push({ time: macdLine[i].time, value: sig });
    }
    const diff = macdLine[i].value - sig;
    hist.push({
      time: macdLine[i].time,
      value: diff,
      color: diff >= 0 ? 'rgba(52, 211, 153, 0.72)' : 'rgba(251, 113, 133, 0.72)',
    });
  }
  return { macd: macdLine.slice(signalPeriod - 1), signal: signalLine, hist };
}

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
              context.font = '700 10px Inter, Prompt, sans-serif';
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
          if (!plan || !Number.isFinite(plan.entry) || !Number.isFinite(plan.stop)) return;
          const entry = plan.entry;
          const stop = plan.stop;
          const targetTop = Number.isFinite(plan.tp2) ? plan.tp2 : plan.tp1;
          const yEntry = series.priceToCoordinate(entry);
          const yStop = series.priceToCoordinate(stop);
          const yTarget = Number.isFinite(targetTop) ? series.priceToCoordinate(targetTop) : null;
          if (yEntry === null || yStop === null) return;

          target.useMediaCoordinateSpace(({ context, mediaSize }) => {
            context.save();
            const startX = Math.round(mediaSize.width * 0.56);
            const boxW = Math.max(80, mediaSize.width - startX - 4);

            // Risk box (Entry <-> Stop)
            const rTop = Math.min(yEntry, yStop);
            const rH = Math.max(2, Math.abs(yStop - yEntry));
            context.fillStyle = dark ? 'rgba(244, 63, 94, 0.16)' : 'rgba(225, 29, 72, 0.12)';
            context.fillRect(startX, rTop, boxW, rH);
            context.strokeStyle = dark ? 'rgba(251, 113, 133, 0.5)' : 'rgba(225, 29, 72, 0.45)';
            context.lineWidth = 1;
            context.strokeRect(startX, rTop, boxW, rH);

            // Reward box (Entry <-> TP2/TP1)
            if (yTarget !== null) {
              const pTop = Math.min(yEntry, yTarget);
              const pH = Math.max(2, Math.abs(yTarget - yEntry));
              context.fillStyle = dark ? 'rgba(16, 185, 129, 0.15)' : 'rgba(5, 150, 105, 0.11)';
              context.fillRect(startX, pTop, boxW, pH);
              context.strokeStyle = dark ? 'rgba(52, 211, 153, 0.55)' : 'rgba(5, 150, 105, 0.45)';
              context.lineWidth = 1;
              context.strokeRect(startX, pTop, boxW, pH);

              if (pH >= 16) {
                context.font = '700 10.5px Inter, Prompt, sans-serif';
                context.fillStyle = dark ? '#6ee7b7' : '#047857';
                context.textAlign = 'left';
                const rewardPct = Math.abs((targetTop - entry) / Math.max(0.0001, entry) * 100);
                context.fillText(`🎯 เป้ากำไร +${rewardPct.toFixed(1)}%`, startX + 8, pTop + 13);
              }
            }

            if (rH >= 16) {
              context.font = '700 10.5px Inter, Prompt, sans-serif';
              context.fillStyle = dark ? '#fda4af' : '#be123c';
              context.textAlign = 'left';
              const riskPct = Math.abs((stop - entry) / Math.max(0.0001, entry) * 100);
              context.fillText(`🛑 ความเสี่ยง -${riskPct.toFixed(1)}%`, startX + 8, rTop + rH - 5);
            }

            // Entry zone band across full width if provided
            if (Array.isArray(plan.entryZone) && plan.entryZone.length === 2) {
              const zTop = series.priceToCoordinate(Math.max(plan.entryZone[0], plan.entryZone[1]));
              const zBot = series.priceToCoordinate(Math.min(plan.entryZone[0], plan.entryZone[1]));
              if (zTop !== null && zBot !== null) {
                context.fillStyle = dark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(14, 165, 233, 0.12)';
                context.fillRect(0, zTop, mediaSize.width, Math.max(2, zBot - zTop));
              }
            }
            context.restore();
          });
        },
      }),
    }],
  };
}

export default function NugaomProChart({
  symbol = '',
  timeframe = '1d',
  bars = EMPTY_ARR,
  theme = 'dark',
  chartStyle = 'candles',
  chartRange = 'recent',
  timeZone = 'Asia/Bangkok',
  pricePrecision,
  minMove,
  height = 460,
  plan = null,          // { side, entry, entryZone, stop, tp1, tp2, trigger }
  smc = null,           // { available, activeOb, activeFvg, markers }
  overlays = null,      // { PP, H3, H4, L3, L4, R1, R2, S1, S2, VWAP }
  analysis = null,      // optional precomputed overlays (sma20, vwapSeries, bollinger, donchian, levels)
  priceLines = EMPTY_ARR,
  markers = EMPTY_ARR,
  initialToggles = null,
  loading = false,
  emptyText = 'ยังไม่มีแท่งราคาสำหรับกรอบเวลานี้',
  scanning = false,
  scanMessage = '',
  ariaLabel,
  compact = false,
}) {
  const containerRef = useRef(null);
  const chartApiRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const userPriceLinesRef = useRef([]);
  const trendSeriesRef = useRef([]);
  const pendingPointRef = useRef(null);

  const [fullscreen, setFullscreen] = useState(false);
  const [activeTool, setActiveTool] = useState('cursor'); // 'cursor' | 'hline' | 'trend' | 'measure'
  const [drawCount, setDrawCount] = useState(0);
  const [measureHud, setMeasureHud] = useState(null);
  const [shotStatus, setShotStatus] = useState('');
  const [hoverBar, setHoverBar] = useState(null);

  const [showEma, setShowEma] = useState(initialToggles?.ema ?? true);
  const [showPlan, setShowPlan] = useState(initialToggles?.plan ?? true);
  const [showSmc, setShowSmc] = useState(initialToggles?.smc ?? true);
  const [showPivots, setShowPivots] = useState(initialToggles?.pivots ?? Boolean(overlays));
  const [showVolume, setShowVolume] = useState(initialToggles?.volume ?? true);
  const [showRsi, setShowRsi] = useState(initialToggles?.rsi ?? false);
  const [showMacd, setShowMacd] = useState(initialToggles?.macd ?? false);

  const candles = useMemo(() => (Array.isArray(bars) ? bars : []), [bars]);
  const precision = useMemo(() => {
    if (Number.isInteger(pricePrecision)) return pricePrecision;
    if (symbol.includes('/')) return symbol.endsWith('/JPY') ? 3 : 5;
    const lastClose = candles.at(-1)?.close ?? 1;
    return lastClose < 1 ? 4 : 2;
  }, [pricePrecision, symbol, candles]);

  const ema20 = useMemo(() => calcEmaSeries(candles, 20), [candles]);
  const ema50 = useMemo(() => calcEmaSeries(candles, 50), [candles]);
  const ema200 = useMemo(() => calcEmaSeries(candles, 200), [candles]);
  const rsi14 = useMemo(() => (showRsi ? calcRsiSeries(candles, 14) : []), [candles, showRsi]);
  const macdData = useMemo(() => (showMacd ? calcMacdSeries(candles) : { macd: [], signal: [], hist: [] }), [candles, showMacd]);

  const latestBar = candles.at(-1) ?? null;
  const activeBar = hoverBar ?? latestBar;
  const prevBar = useMemo(() => {
    if (!activeBar || !candles.length) return null;
    const idx = candles.findIndex((b) => b.time === activeBar.time);
    return idx > 0 ? candles[idx - 1] : null;
  }, [activeBar, candles]);
  const changePct = activeBar && prevBar?.close > 0 ? ((activeBar.close / prevBar.close - 1) * 100) : null;

  const extraPaneCount = (showRsi ? 1 : 0) + (showMacd ? 1 : 0);
  const computedHeight = fullscreen
    ? (typeof window !== 'undefined' ? Math.max(460, window.innerHeight - 135) : 640)
    : height + extraPaneCount * 105;

  const activeToolRef = useRef(activeTool);
  useEffect(() => {
    activeToolRef.current = activeTool;
    pendingPointRef.current = null;
    if (activeTool !== 'measure') setMeasureHud(null);
  }, [activeTool]);

  useEffect(() => {
    if (!fullscreen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  useEffect(() => {
    let chart;
    let cancelled = false;
    let observer;

    async function mount() {
      if (!containerRef.current) return;
      const lwc = await import('lightweight-charts');
      if (cancelled || !containerRef.current) return;
      const {
        createChart,
        CandlestickSeries,
        HistogramSeries,
        LineSeries,
        ColorType,
        LineStyle,
        TickMarkType,
        createSeriesMarkers,
      } = lwc;

      const container = containerRef.current;
      delete container.dataset.seriesSha256;
      delete container.dataset.seriesCount;
      userPriceLinesRef.current = [];
      trendSeriesRef.current = [];
      setDrawCount(0);

      const dark = theme !== 'light';
      const isIntraday = Boolean(candles.length && timeframe !== '1d' && typeof candles[0]?.time === 'number');
      const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false });
      const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone, day: '2-digit', month: 'short' });
      const fullFmt = new Intl.DateTimeFormat('th-TH', { timeZone, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

      const bgColor = dark ? '#08101c' : '#ffffff';
      const gridColor = dark ? '#132033' : '#edf1ef';
      const textColor = dark ? '#94a3b8' : '#475569';
      const borderColor = dark ? '#1e2f47' : '#dbe6df';

      chart = createChart(container, {
        width: Math.max(260, Math.round(container.clientWidth || 720)),
        height: computedHeight,
        layout: {
          background: { type: ColorType.Solid, color: bgColor },
          textColor,
          fontFamily: '"Prompt", "Inter", -apple-system, BlinkMacSystemFont, sans-serif',
          fontSize: 11.5,
          panes: {
            separatorColor: borderColor,
            separatorHoverColor: '#38bdf8',
            enableResize: true,
          },
        },
        grid: {
          vertLines: { color: gridColor },
          horzLines: { color: gridColor },
        },
        crosshair: {
          vertLine: { color: '#38bdf8', labelBackgroundColor: dark ? '#0f2942' : '#0284c7' },
          horzLine: { color: '#38bdf8', labelBackgroundColor: dark ? '#0f2942' : '#0284c7' },
        },
        rightPriceScale: {
          borderColor,
          scaleMargins: { top: 0.08, bottom: showVolume ? 0.22 : 0.08 },
        },
        timeScale: {
          borderColor,
          timeVisible: isIntraday,
          secondsVisible: false,
          rightOffset: 6,
          fixLeftEdge: false,
          ...(isIntraday ? {
            tickMarkFormatter: (time, type) => {
              if (typeof time !== 'number') return null;
              const dt = new Date(time * 1000);
              return type === TickMarkType.Time || type === TickMarkType.TimeWithSeconds
                ? clockFmt.format(dt)
                : type === TickMarkType.Year
                  ? new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric' }).format(dt)
                  : dayFmt.format(dt);
            },
          } : {}),
        },
        localization: {
          locale: 'en-US',
          ...(isIntraday ? {
            timeFormatter: (time) => (typeof time === 'number' ? fullFmt.format(new Date(time * 1000)) : String(time)),
          } : {}),
        },
        handleScroll: { vertTouchDrag: false },
      });

      chartApiRef.current = chart;

      const priceFormat = {
        type: 'price',
        precision,
        minMove: minMove ?? 10 ** -precision,
      };

      const mainSeries = chartStyle === 'line'
        ? chart.addSeries(LineSeries, { color: '#34d399', lineWidth: 2, priceFormat })
        : chart.addSeries(CandlestickSeries, {
            upColor: dark ? '#10b981' : '#059669',
            downColor: dark ? '#f43f5e' : '#e11d48',
            borderUpColor: dark ? '#34d399' : '#059669',
            borderDownColor: dark ? '#fb7185' : '#e11d48',
            wickUpColor: dark ? '#34d399' : '#059669',
            wickDownColor: dark ? '#fb7185' : '#e11d48',
            priceFormat,
            ...(showPlan && plan && Number.isFinite(plan.stop) ? {
              autoscaleInfoProvider: (original) => {
                const scale = original();
                if (!scale) return null;
                const hi = Math.max(scale.priceRange.maxValue, plan.stop, plan.tp2 ?? plan.tp1 ?? plan.entry ?? scale.priceRange.maxValue);
                const lo = Math.min(scale.priceRange.minValue, plan.stop, plan.tp2 ?? plan.tp1 ?? plan.entry ?? scale.priceRange.minValue);
                return { ...scale, priceRange: { minValue: lo, maxValue: hi } };
              },
            } : {}),
          });

      mainSeriesRef.current = mainSeries;
      if (candles.length) {
        mainSeries.setData(chartStyle === 'line' ? candles.map((b) => ({ time: b.time, value: b.close })) : candles);
      }

      // Metadata hash for verification tools
      if (candles.length) {
        container.dataset.seriesCount = String(candles.length);
        container.dataset.seriesSymbol = symbol;
        container.dataset.seriesTimeframe = timeframe;
        if (globalThis.crypto?.subtle) {
          const encoded = new TextEncoder().encode(JSON.stringify(candles.map(({ time, open, high, low, close, volume }) => [time, open, high, low, close, volume])));
          crypto.subtle.digest('SHA-256', encoded).then((digest) => {
            if (!cancelled && containerRef.current) {
              container.dataset.seriesSha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
            }
          }).catch(() => {});
        }
      }

      // Volume Histogram on main pane bottom
      if (showVolume && candles.some((b) => Number.isFinite(b.volume) && b.volume > 0)) {
        const vol = chart.addSeries(HistogramSeries, {
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume',
          lastValueVisible: false,
          priceLineVisible: false,
        });
        vol.setData(candles.map((b) => ({
          time: b.time,
          value: b.volume ?? 0,
          color: b.close >= b.open ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)',
        })));
        chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      }

      // EMA 20 / 50 / 200
      if (showEma) {
        const addLine = (seriesData, color, width = 1.5) => {
          if (!seriesData.length) return;
          const l = chart.addSeries(LineSeries, { color, lineWidth: width, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
          l.setData(seriesData);
        };
        addLine(ema20, '#f59e0b', 1.8);
        addLine(ema50, '#a78bfa', 1.8);
        addLine(ema200, '#38bdf8', 1.4);
      }

      // Extra analysis overlays (VWAP / Bollinger / Donchian if passed)
      if (analysis?.vwapSeries?.length && showPivots) {
        const l = chart.addSeries(LineSeries, { color: '#fbbf24', lineWidth: 1.6, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
        l.setData(analysis.vwapSeries);
      }

      // Pivot / Camarilla / VWAP levels
      if (showPivots) {
        const piv = overlays || analysis?.levels?.pivots?.standard;
        if (piv) {
          const defs = [
            ['P', piv.PP ?? piv.pivot, '#94a3b8', true],
            ['H4', piv.H4, '#34d399', false],
            ['H3', piv.H3, '#38bdf8', false],
            ['L3', piv.L3, '#fbbf24', false],
            ['L4', piv.L4, '#fb7185', false],
            ['R1', piv.R1 ?? piv.r1, '#f59e0b', false],
            ['S1', piv.S1 ?? piv.s1, '#10b981', false],
            ['VWAP', piv.VWAP, '#facc15', true],
          ];
          for (const [label, val, color, axisLabelVisible] of defs) {
            if (Number.isFinite(val) && val > 0) {
              mainSeries.createPriceLine({ price: val, title: label, color, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible });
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
            fill: dark ? 'rgba(16, 185, 129, 0.16)' : 'rgba(5, 150, 105, 0.11)',
            border: 'rgba(52, 211, 153, 0.55)',
            label: 'SMC Order Block',
            labelColor: dark ? '#6ee7b7' : '#047857',
          }));
        }
        if (smc.activeFvg) {
          mainSeries.attachPrimitive(createBandPrimitive(mainSeries, {
            top: smc.activeFvg.top,
            bottom: smc.activeFvg.bottom,
            fill: dark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(217, 119, 6, 0.10)',
            border: 'rgba(251, 191, 36, 0.55)',
            label: 'SMC FVG Zone',
            labelColor: dark ? '#fde68a' : '#b45309',
          }));
        }
      }
      if (allMarkers.length) {
        const sortedMarkers = [...allMarkers].sort((a, b) => (a.time > b.time ? 1 : a.time < b.time ? -1 : 0));
        createSeriesMarkers(mainSeries, sortedMarkers);
      }

      // TradingView-style Risk/Reward Position Box + Plan Price Lines
      if (showPlan && plan && Number.isFinite(plan.entry)) {
        mainSeries.attachPrimitive(createRiskRewardPrimitive(mainSeries, plan, dark));
        const planLines = [
          ['Entry', plan.entry, '#38bdf8', LineStyle.Solid],
          ['SL', plan.stop, '#f43f5e', LineStyle.Dashed],
          ['TP1', plan.tp1, '#10b981', LineStyle.Dashed],
          ['TP2', plan.tp2, '#34d399', LineStyle.Dotted],
        ];
        for (const [title, val, color, style] of planLines) {
          if (Number.isFinite(val) && val > 0) {
            mainSeries.createPriceLine({ price: val, title, color, lineWidth: title === 'Entry' ? 2 : 1, lineStyle: style, axisLabelVisible: true });
          }
        }
      }

      // Extra caller-supplied price lines
      for (const line of priceLines) {
        if (Number.isFinite(line.price) && line.price > 0) {
          mainSeries.createPriceLine({ price: line.price, title: line.title, color: line.color, lineWidth: 1.5, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
        }
      }

      // Multi-Pane Sub-Indicators (Lightweight Charts v5 native panes!)
      let nextPane = 1;
      if (showRsi && rsi14.length) {
        const rsiPaneIdx = nextPane++;
        const rsiSeries = chart.addSeries(LineSeries, {
          color: '#38bdf8',
          lineWidth: 1.8,
          priceLineVisible: false,
          priceFormat: { type: 'price', precision: 1, minMove: 0.1 },
        }, rsiPaneIdx);
        rsiSeries.setData(rsi14);
        rsiSeries.createPriceLine({ price: 70, title: 'OB 70', color: 'rgba(244, 63, 94, 0.55)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
        rsiSeries.createPriceLine({ price: 30, title: 'OS 30', color: 'rgba(52, 211, 153, 0.55)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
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

      // Initial visible range
      if (candles.length) {
        if (chartRange === 'all') {
          chart.timeScale().fitContent();
        } else {
          const span = compact ? 55 : 85;
          chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, candles.length - span), to: candles.length + 5 });
        }
      }

      // Live crosshair OHLCV readout
      chart.subscribeCrosshairMove((param) => {
        if (!param?.time) {
          setHoverBar(null);
          return;
        }
        const match = candles.find((b) => b.time === param.time);
        setHoverBar(match ?? null);
      });

      // Interactive drawing & measure clicks
      chart.subscribeClick((param) => {
        const mode = activeToolRef.current;
        if (mode === 'cursor' || !param?.point) return;
        const clickedPrice = mainSeries.coordinateToPrice(param.point.y);
        if (!Number.isFinite(clickedPrice)) return;

        if (mode === 'hline') {
          const pl = mainSeries.createPriceLine({
            price: Number(clickedPrice.toFixed(precision)),
            title: 'แนวที่ตี',
            color: '#38bdf8',
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
          });
          userPriceLinesRef.current.push(pl);
          setDrawCount((c) => c + 1);
          return;
        }

        if (mode === 'measure') {
          const prev = pendingPointRef.current;
          const idx = param.time != null ? candles.findIndex((b) => b.time === param.time) : -1;
          if (!prev) {
            pendingPointRef.current = { price: clickedPrice, idx };
            setMeasureHud({ stage: 'start', startPrice: clickedPrice });
          } else {
            const delta = clickedPrice - prev.price;
            const pct = prev.price > 0 ? (delta / prev.price) * 100 : 0;
            const barSpan = prev.idx >= 0 && idx >= 0 ? Math.abs(idx - prev.idx) : null;
            setMeasureHud({ stage: 'done', startPrice: prev.price, endPrice: clickedPrice, delta, pct, barSpan });
            pendingPointRef.current = null;
          }
          return;
        }

        if (mode === 'trend' && param.time != null) {
          const prev = pendingPointRef.current;
          if (!prev) {
            pendingPointRef.current = { time: param.time, price: clickedPrice };
          } else if (prev.time !== param.time) {
            const pts = [prev, { time: param.time, price: clickedPrice }].sort((a, b) => (a.time > b.time ? 1 : -1));
            const tl = chart.addSeries(LineSeries, {
              color: '#fbbf24',
              lineWidth: 2,
              priceLineVisible: false,
              lastValueVisible: false,
              crosshairMarkerVisible: false,
            });
            tl.setData(pts.map((p) => ({ time: p.time, value: p.price })));
            trendSeriesRef.current.push(tl);
            setDrawCount((c) => c + 1);
            pendingPointRef.current = null;
          }
        }
      });

      observer = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (rect?.width > 0) {
          chart?.applyOptions({ width: Math.round(rect.width) });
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
    candles, theme, chartStyle, chartRange, timeframe, timeZone, precision, minMove, computedHeight,
    showEma, showPlan, showSmc, showPivots, showVolume, showRsi, showMacd,
    plan, smc, overlays, analysis, priceLines, markers, symbol, compact, ema20, ema50, ema200, rsi14, macdData,
  ]);

  function clearDrawings() {
    const chart = chartApiRef.current;
    const series = mainSeriesRef.current;
    if (series) {
      for (const pl of userPriceLinesRef.current) {
        try { series.removePriceLine(pl); } catch {}
      }
    }
    if (chart) {
      for (const tl of trendSeriesRef.current) {
        try { chart.removeSeries(tl); } catch {}
      }
    }
    userPriceLinesRef.current = [];
    trendSeriesRef.current = [];
    pendingPointRef.current = null;
    setMeasureHud(null);
    setDrawCount(0);
  }

  function resetView() {
    const chart = chartApiRef.current;
    if (!chart || !candles.length) return;
    const span = compact ? 55 : 85;
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, candles.length - span), to: candles.length + 5 });
  }

  async function captureChart() {
    const chart = chartApiRef.current;
    if (!chart || typeof chart.takeScreenshot !== 'function') return;
    try {
      const shot = chart.takeScreenshot();
      const out = document.createElement('canvas');
      const headerH = 44;
      out.width = shot.width;
      out.height = shot.height + headerH;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#08101c';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 16px Inter, Prompt, sans-serif';
      const planSummary = plan?.entry
        ? ` · Entry ${plan.entry.toFixed(precision)} | SL ${plan.stop?.toFixed(precision) ?? '-'} | TP1 ${plan.tp1?.toFixed(precision) ?? '-'}`
        : '';
      ctx.fillText(`NUGAOM PRO CHART · ${symbol} (${timeframe.toUpperCase()})${planSummary}`, 16, 28);
      ctx.drawImage(shot, 0, headerH);
      const link = document.createElement('a');
      link.download = `nugaom-${symbol || 'chart'}-${timeframe}.png`;
      link.href = out.toDataURL('image/png');
      link.click();
      setShotStatus('✓ บันทึกรูปแล้ว');
      setTimeout(() => setShotStatus(''), 2200);
    } catch {
      setShotStatus('แคปรูปไม่สำเร็จ');
      setTimeout(() => setShotStatus(''), 2000);
    }
  }

  const fmtP = (v) => (Number.isFinite(v) ? v.toFixed(precision) : '—');
  const latestEma20 = ema20.at(-1)?.value;
  const latestEma50 = ema50.at(-1)?.value;
  const latestEma200 = ema200.at(-1)?.value;

  return (
    <div className={`${styles.shell} ${fullscreen ? styles.fullscreen : ''}`} data-theme={theme}>
      {/* Pro Indicator & Drawing Toolbar */}
      <div className={styles.toolbar} role="toolbar" aria-label="แถบเครื่องมือกราฟ Nugaom Pro">
        <div className={styles.group}>
          <button type="button" className={`${styles.pill} ${showEma ? styles.pillActive : ''}`} onClick={() => setShowEma((v) => !v)}>EMA</button>
          {plan && (
            <button type="button" className={`${styles.pill} ${showPlan ? styles.pillActive : ''}`} onClick={() => setShowPlan((v) => !v)}>🎯 แผนเทรด</button>
          )}
          {smc?.available && (
            <button type="button" className={`${styles.pill} ${showSmc ? styles.pillActive : ''}`} onClick={() => setShowSmc((v) => !v)}>⚡ SMC</button>
          )}
          {(overlays || analysis?.levels?.pivots?.standard) && (
            <button type="button" className={`${styles.pill} ${showPivots ? styles.pillActive : ''}`} onClick={() => setShowPivots((v) => !v)}>Pivot</button>
          )}
          <button type="button" className={`${styles.pill} ${showVolume ? styles.pillActive : ''}`} onClick={() => setShowVolume((v) => !v)}>Vol</button>
          <button type="button" className={`${styles.pill} ${showRsi ? styles.pillActive : ''}`} onClick={() => setShowRsi((v) => !v)}>RSI</button>
          <button type="button" className={`${styles.pill} ${showMacd ? styles.pillActive : ''}`} onClick={() => setShowMacd((v) => !v)}>MACD</button>
        </div>

        <div className={styles.group}>
          <button type="button" className={`${styles.pill} ${activeTool === 'hline' ? styles.pillWarn : ''}`} onClick={() => setActiveTool((t) => (t === 'hline' ? 'cursor' : 'hline'))} title="คลิกบนกราฟเพื่อตีเส้นแนวรับ/แนวต้าน">
            ➖ เส้นแนว
          </button>
          <button type="button" className={`${styles.pill} ${activeTool === 'trend' ? styles.pillWarn : ''}`} onClick={() => setActiveTool((t) => (t === 'trend' ? 'cursor' : 'trend'))} title="คลิก 2 จุดเพื่อตีเทรนด์ไลน์">
            📈 เทรนด์ไลน์
          </button>
          <button type="button" className={`${styles.pill} ${activeTool === 'measure' ? styles.pillWarn : ''}`} onClick={() => setActiveTool((t) => (t === 'measure' ? 'cursor' : 'measure'))} title="คลิก 2 จุดเพื่อวัดระยะ %">
            📏 วัดระยะ
          </button>
          {(drawCount > 0 || measureHud) && (
            <button type="button" className={styles.pill} onClick={clearDrawings} title="ล้างเส้นที่วาดทั้งหมด">
              🗑 ล้าง ({drawCount})
            </button>
          )}
          <span className={styles.divider} aria-hidden="true" />
          <button type="button" className={styles.pill} onClick={resetView} title="รีเซ็ตมุมมองกราฟ">🔍</button>
          <button type="button" className={styles.pill} onClick={captureChart} title="บันทึกรูปกราฟพร้อมแผนส่ง LINE">
            {shotStatus || '📸 แคปรูป'}
          </button>
          <button type="button" className={`${styles.pill} ${fullscreen ? styles.pillActive : ''}`} onClick={() => setFullscreen((v) => !v)} title="ขยายกราฟเต็มจอ">
            {fullscreen ? '✕ ย่อ' : '⛶ เต็มจอ'}
          </button>
        </div>
      </div>

      {/* Live OHLCV Crosshair Legend */}
      <div className={styles.legendBar}>
        <div className={styles.ohlcGroup}>
          <span className={styles.symbolTag}>{symbol} · {timeframe.toUpperCase()}</span>
          {activeBar && (
            <>
              <span className={styles.kv}>O<b>{fmtP(activeBar.open)}</b></span>
              <span className={styles.kv}>H<b>{fmtP(activeBar.high)}</b></span>
              <span className={styles.kv}>L<b>{fmtP(activeBar.low)}</b></span>
              <span className={styles.kv}>C<b className={activeBar.close >= activeBar.open ? styles.up : styles.down}>{fmtP(activeBar.close)}</b></span>
              {changePct !== null && (
                <b className={changePct >= 0 ? styles.up : styles.down}>
                  {changePct >= 0 ? '+' : ''}{changePct.toFixed(2)}%
                </b>
              )}
              {Number.isFinite(activeBar.volume) && activeBar.volume > 0 && (
                <span className={styles.kv}>Vol<b>{Math.round(activeBar.volume).toLocaleString('en-US')}</b></span>
              )}
            </>
          )}
        </div>
        {showEma && (
          <div className={styles.emaTags}>
            {Number.isFinite(latestEma20) && <span style={{ color: '#f59e0b' }}>EMA20 {fmtP(latestEma20)}</span>}
            {Number.isFinite(latestEma50) && <span style={{ color: '#a78bfa' }}>EMA50 {fmtP(latestEma50)}</span>}
            {Number.isFinite(latestEma200) && <span style={{ color: '#38bdf8' }}>EMA200 {fmtP(latestEma200)}</span>}
          </div>
        )}
      </div>

      {/* Main Chart Surface */}
      <div className={styles.canvasWrap} style={{ height: computedHeight }}>
        <div
          ref={containerRef}
          className={styles.canvasHost}
          role="img"
          aria-label={ariaLabel || `กราฟ Nugaom Pro ${symbol} ${timeframe}`}
        />

        {activeTool !== 'cursor' && (
          <div className={styles.toolHint}>
            {activeTool === 'hline' && '➖ คลิกบนกราฟเพื่อวางเส้นแนวรับ/ต้าน (กดซ้ำปุ่มเพื่อออก)'}
            {activeTool === 'trend' && '📈 คลิกจุดเริ่มต้น → จุดปลาย เพื่อตีเส้นเทรนด์ไลน์'}
            {activeTool === 'measure' && '📏 คลิกจุดที่ 1 → จุดที่ 2 เพื่อวัดระยะราคา & %'}
          </div>
        )}

        {measureHud && (
          <div className={styles.hudPill}>
            {measureHud.stage === 'start'
              ? `📏 จุดเริ่ม ${fmtP(measureHud.startPrice)} · คลิกจุดที่ 2 เพื่อวัดระยะ`
              : `📏 ${fmtP(measureHud.startPrice)} → ${fmtP(measureHud.endPrice)} · Δ ${measureHud.delta >= 0 ? '+' : ''}${fmtP(measureHud.delta)} (${measureHud.pct >= 0 ? '+' : ''}${measureHud.pct.toFixed(2)}%)${measureHud.barSpan !== null ? ` · ${measureHud.barSpan} แท่ง` : ''}`}
          </div>
        )}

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

        {!candles.length && (
          <div className={styles.emptyOverlay} role="status">
            {loading ? 'กำลังโหลดแท่งราคา…' : emptyText}
          </div>
        )}
      </div>
    </div>
  );
}
