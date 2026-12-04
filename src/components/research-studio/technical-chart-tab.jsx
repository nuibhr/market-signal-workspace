'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  FilePlus2,
  Maximize2,
  Minimize2,
  PenTool,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { SUPPORTED_TIMEFRAMES } from '../../research-studio/mock-dataset.mjs';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import styles from './research-studio.module.css';

const CHART_TYPES = [
  { id: 'candle_solid', label: 'Candles' },
  { id: 'candle_stroke', label: 'Hollow' },
  { id: 'area', label: 'Area' },
  { id: 'ohlc', label: 'OHLC' },
];

const KLINE_INDICATORS = [
  { id: 'EMA', label: 'EMA (10/20/50/200)', pane: 'candle_pane', color: '#2563EB', calcParams: [10, 20, 50, 200] },
  { id: 'MA', label: 'SMA (20/50/200)', pane: 'candle_pane', color: '#10B981', calcParams: [20, 50, 200] },
  { id: 'BOLL', label: 'Bollinger Bands (20,2)', pane: 'candle_pane', color: '#64748B', calcParams: [20, 2] },
  { id: 'VOL', label: 'Volume', pane: 'sub', color: '#0EA5E9', calcParams: [5, 10] },
  { id: 'RSI', label: 'RSI (14)', pane: 'sub', color: '#8B5CF6', calcParams: [14] },
  { id: 'MACD', label: 'MACD (12,26,9)', pane: 'sub', color: '#F59E0B', calcParams: [12, 26, 9] },
  { id: 'KDJ', label: 'Stochastic / KDJ', pane: 'sub', color: '#EC4899', calcParams: [14, 3, 3] },
  { id: 'SR', label: 'Support / Resistance', pane: 'overlay', color: '#0EA5E9' },
  { id: 'PLAN', label: 'Entry / SL / TP Lines', pane: 'overlay', color: '#10B981' },
];

const KLINE_DRAW_TOOLS = [
  { id: 'none', label: 'Cursor' },
  { id: 'segment', label: 'Trendline' },
  { id: 'horizontalStraightLine', label: 'H-Line' },
  { id: 'priceChannelLine', label: 'Channel' },
  { id: 'fibonacciLine', label: 'Fibonacci' },
  { id: 'simpleAnnotation', label: 'Note' },
];

function toKlineTimestamp(bar) {
  if (Number.isFinite(bar.epoch) && bar.epoch > 0) return bar.epoch * 1000;
  if (typeof bar.time === 'number') return bar.time < 1e12 ? bar.time * 1000 : bar.time;
  const parsed = Date.parse(String(bar.time));
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export default function TechnicalChartTab({
  instrument,
  bars,
  barsSource = 'live',
  timeframe,
  onTimeframeChange,
  indicators,
  onToggleIndicator,
  technical,
  tradingPlan,
  theme,
  uiLang = 'th',
  onInsertChartToPaper,
  onNotify,
}) {
  const copy = getStudioCopy(uiLang);
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const klineModRef = useRef(null);
  const subPanesRef = useRef({});
  const [chartType, setChartType] = useState('candle_solid');
  const [activeTool, setActiveTool] = useState('none');
  const [drawingCount, setDrawingCount] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [showIndicatorSheet, setShowIndicatorSheet] = useState(false);
  const [showSmc, setShowSmc] = useState(true);
  const [annotation, setAnnotation] = useState('');

  useEffect(() => {
    let cancelled = false;
    let resizeObs = null;
    const container = containerRef.current;
    if (!container || !bars || bars.length === 0) return undefined;

    async function mountKLineChart() {
      const kline = await import('klinecharts');
      if (cancelled || !container) return;
      klineModRef.current = kline;

      const isDark = theme === 'dark';
      const chart = kline.init(container, {
        timezone: instrument.timezone || 'Asia/Bangkok',
        styles: {
          grid: {
            show: true,
            horizontal: { show: true, size: 1, color: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)', style: 'dashed', dashedValue: [2, 3] },
            vertical: { show: true, size: 1, color: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)', style: 'dashed', dashedValue: [2, 3] },
          },
          candle: {
            type: chartType,
            bar: {
              upColor: '#10B981',
              downColor: '#EF4444',
              noChangeColor: '#64748B',
              upBorderColor: '#10B981',
              downBorderColor: '#EF4444',
              noChangeBorderColor: '#64748B',
              upWickColor: '#10B981',
              downWickColor: '#EF4444',
              noChangeWickColor: '#64748B',
            },
            area: {
              lineSize: 2,
              lineColor: '#2563EB',
              value: 'close',
              backgroundColor: [
                { offset: 0, color: 'rgba(37, 99, 235, 0.02)' },
                { offset: 1, color: 'rgba(37, 99, 235, 0.22)' },
              ],
            },
            priceMark: {
              show: true,
              high: { show: true, color: '#64748B', textSize: 10 },
              low: { show: true, color: '#64748B', textSize: 10 },
              last: {
                show: true,
                upColor: '#10B981',
                downColor: '#EF4444',
                noChangeColor: '#64748B',
                line: { show: true, style: 'dashed', dashedValue: [4, 4], size: 1 },
                text: { show: true, size: 11, paddingLeft: 6, paddingRight: 6, paddingTop: 2, paddingBottom: 2, borderRadius: 4, color: '#ffffff' },
              },
            },
            tooltip: {
              showRule: 'always',
              showType: 'standard',
              labels: uiLang === 'th' ? ['เวลา ', 'เปิด ', 'ปิด ', 'สูง ', 'ต่ำ ', 'วอลุ่ม '] : ['T ', 'O ', 'C ', 'H ', 'L ', 'V '],
              text: { size: 11, color: isDark ? '#cbd5e1' : '#334155', marginLeft: 8, marginTop: 6 },
            },
          },
          indicator: {
            tooltip: { showRule: 'always', text: { size: 10.5, color: isDark ? '#94a3b8' : '#475569' } },
            lines: [
              { style: 'solid', smooth: false, size: 1.5, color: '#06B6D4' },
              { style: 'solid', smooth: false, size: 1.7, color: '#2563EB' },
              { style: 'solid', smooth: false, size: 1.7, color: '#F59E0B' },
              { style: 'solid', smooth: false, size: 1.6, color: '#EF4444' },
              { style: 'solid', smooth: false, size: 1.4, color: '#8B5CF6' },
            ],
          },
          xAxis: {
            axisLine: { color: isDark ? '#1e293b' : '#cbd5e1' },
            tickLine: { color: isDark ? '#1e293b' : '#cbd5e1' },
            tickText: { color: isDark ? '#94a3b8' : '#475569', size: 10.5 },
          },
          yAxis: {
            axisLine: { color: isDark ? '#1e293b' : '#cbd5e1' },
            tickLine: { color: isDark ? '#1e293b' : '#cbd5e1' },
            tickText: { color: isDark ? '#94a3b8' : '#475569', size: 10.5 },
          },
          separator: {
            size: 1,
            color: isDark ? '#1e293b' : '#e2e8f0',
          },
          crosshair: {
            show: true,
            horizontal: { show: true, line: { show: true, style: 'dashed', dashedValue: [4, 2], size: 1, color: '#64748B' } },
            vertical: { show: true, line: { show: true, style: 'dashed', dashedValue: [4, 2], size: 1, color: '#64748B' } },
          },
        },
      });

      chartRef.current = chart;
      subPanesRef.current = {};

      chart.setPriceVolumePrecision(instrument.priceDecimals ?? 2, 0);

      const klineBars = bars
        .map((b) => ({
          timestamp: toKlineTimestamp(b),
          open: Number(b.open),
          high: Number(b.high),
          low: Number(b.low),
          close: Number(b.close),
          volume: Number(b.volume || 0),
        }))
        .sort((a, b) => a.timestamp - b.timestamp);

      chart.applyNewData(klineBars);

      // Apply selected built-in KLineChart indicators
      for (const spec of KLINE_INDICATORS) {
        if (!indicators[spec.id]) continue;
        if (spec.pane === 'candle_pane') {
          chart.createIndicator({ name: spec.id, calcParams: spec.calcParams }, true, { id: 'candle_pane' });
        } else if (spec.pane === 'sub') {
          const paneId = chart.createIndicator(
            { name: spec.id, calcParams: spec.calcParams },
            false,
            { height: spec.id === 'VOL' ? 68 : 88 }
          );
          if (paneId) subPanesRef.current[spec.id] = paneId;
        }
      }

      // Draw Support/Resistance & Trading Plan priceLine overlays natively in KLineChart
      const lastTs = klineBars[klineBars.length - 1]?.timestamp;
      if (lastTs) {
        if (indicators.SR && technical?.ready) {
          for (const sup of (technical.supports || []).slice(0, 2)) {
            chart.createOverlay({
              name: 'priceLine',
              groupId: 'nugaom-auto',
              lock: true,
              points: [{ timestamp: lastTs, value: sup.price }],
              styles: {
                line: { color: '#10B981', style: 'dashed', dashedValue: [4, 4], size: 1 },
                text: { backgroundColor: '#10B981', color: '#ffffff', size: 10 },
              },
            });
          }
          for (const res of (technical.resistances || []).slice(0, 2)) {
            chart.createOverlay({
              name: 'priceLine',
              groupId: 'nugaom-auto',
              lock: true,
              points: [{ timestamp: lastTs, value: res.price }],
              styles: {
                line: { color: '#EF4444', style: 'dashed', dashedValue: [4, 4], size: 1 },
                text: { backgroundColor: '#EF4444', color: '#ffffff', size: 10 },
              },
            });
          }
        }

        if (indicators.PLAN && tradingPlan?.valid) {
          const levels = [
            { value: tradingPlan.entry, color: '#2563EB', style: 'solid' },
            { value: tradingPlan.stopLoss, color: '#EF4444', style: 'dashed' },
            tradingPlan.tp1 ? { value: tradingPlan.tp1, color: '#10B981', style: 'dashed' } : null,
            tradingPlan.tp2 ? { value: tradingPlan.tp2, color: '#059669', style: 'dashed' } : null,
          ].filter(Boolean);

          for (const lv of levels) {
            chart.createOverlay({
              name: 'priceLine',
              groupId: 'nugaom-plan',
              lock: true,
              points: [{ timestamp: lastTs, value: lv.value }],
              styles: {
                line: { color: lv.color, style: lv.style, dashedValue: [5, 3], size: 1.5 },
                text: { backgroundColor: lv.color, color: '#ffffff', size: 10 },
              },
            });
          }
        }
      }

      if (typeof ResizeObserver !== 'undefined') {
        resizeObs = new ResizeObserver(() => {
          chart.resize();
        });
        resizeObs.observe(container);
      }
    }

    mountKLineChart();

    return () => {
      cancelled = true;
      if (resizeObs) resizeObs.disconnect();
      if (klineModRef.current && container) {
        try {
          klineModRef.current.dispose(container);
        } catch {
          // ignore
        }
      }
      chartRef.current = null;
    };
  }, [bars, chartType, indicators, technical, tradingPlan, theme, instrument.timezone, instrument.priceDecimals, fullscreen, uiLang]);

  function startDrawingTool(toolId) {
    setActiveTool(toolId);
    if (toolId === 'none' || !chartRef.current) return;
    chartRef.current.createOverlay({
      name: toolId,
      groupId: 'nugaom-user-drawings',
      onDrawEnd: () => {
        setDrawingCount((c) => c + 1);
        setActiveTool('none');
      },
    });
  }

  function handleClearDrawings() {
    chartRef.current?.removeOverlay({ groupId: 'nugaom-user-drawings' });
    setDrawingCount(0);
    setActiveTool('none');
    onNotify?.(uiLang === 'th' ? 'ล้างเส้นวาดบนกราฟแล้ว' : 'Cleared user chart drawings');
  }

  function captureSnapshotDataUrl() {
    try {
      const bg = theme === 'dark' ? '#070c14' : '#ffffff';
      return chartRef.current?.getConvertPictureUrl?.(true, 'png', bg) || null;
    } catch {
      return null;
    }
  }

  function handleScreenshotDownload() {
    const dataUrl = captureSnapshotDataUrl();
    if (!dataUrl) {
      onNotify?.(uiLang === 'th' ? 'กราฟกำลังโหลด กรุณาลองอีกครั้ง' : 'Chart is still loading');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${instrument.symbol}-${timeframe}-kline-nugaom.png`;
    a.click();
    onNotify?.(uiLang === 'th' ? `ดาวน์โหลดภาพกราฟ KLineChart ${instrument.symbol} (${timeframe}) แล้ว` : `Downloaded KLineChart PNG for ${instrument.symbol} (${timeframe})`);
  }

  function handleInsertToPaper() {
    const dataUrl = captureSnapshotDataUrl();
    const activeIndLabels = KLINE_INDICATORS.filter((i) => indicators[i.id]).map((i) => i.label);
    onInsertChartToPaper({
      symbol: instrument.symbol,
      exchange: instrument.exchange,
      timeframe,
      capturedAt: new Date().toISOString(),
      indicators: activeIndLabels,
      supports: (technical?.supports || []).map((s) => s.price),
      resistances: (technical?.resistances || []).map((r) => r.price),
      drawingCount,
      tradingPlan: tradingPlan?.valid
        ? { entry: tradingPlan.entry, sl: tradingPlan.stopLoss, tp1: tradingPlan.tp1, rr1: tradingPlan.rr1 }
        : null,
      source: `KLineChart · ${instrument.dataSource} (${instrument.dataDelayLabel})`,
      annotation: annotation.trim() || `${technical?.trend || 'KLineChart Snapshot'} · RSI ${technical?.snapshot?.rsi14 ?? 'N/A'}`,
      dataUrl,
    });
  }

  const snap = technical?.snapshot || {};
  const chartHeight = fullscreen ? '64dvh' : indicators.RSI || indicators.MACD || indicators.KDJ ? '470px' : '420px';

  const chartCardContent = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Top KLineChart Controls */}
      <div className={styles.chartToolbar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className={`${styles.badge} ${barsSource === 'live' ? styles.badgeGreen : styles.badgeAmber}`}>
            KLineChart · {barsSource === 'live' ? 'LIVE OHLCV' : 'FALLBACK'}
          </span>

          <div className={styles.segmented}>
            {SUPPORTED_TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                disabled={!tf.supported}
                title={tf.supported ? `Timeframe ${tf.label}` : tf.reason}
                className={`${styles.segItem} ${timeframe === tf.id ? styles.segItemActive : ''}`}
                onClick={() => tf.supported && onTimeframeChange(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <div className={styles.segmented}>
            {CHART_TYPES.map((ct) => (
              <button
                key={ct.id}
                type="button"
                className={`${styles.segItem} ${chartType === ct.id ? styles.segItemActive : ''}`}
                onClick={() => setChartType(ct.id)}
              >
                {ct.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className={styles.btn} onClick={() => setShowIndicatorSheet(true)}>
            <SlidersHorizontal size={13} /> {copy.technical.indicators} ({Object.values(indicators).filter(Boolean).length})
          </button>
          <button type="button" className={styles.btn} onClick={handleScreenshotDownload} title="Save KLineChart PNG">
            <Camera size={13} /> PNG
          </button>
          <button type="button" className={styles.btnPrimary} onClick={handleInsertToPaper}>
            <FilePlus2 size={13} /> {copy.technical.insertChart}
          </button>
          <button type="button" className={styles.btnIcon} onClick={() => setFullscreen((v) => !v)} title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen Chart'}>
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      {/* Native KLineChart Drawing Tools Strip */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--rs-text-subtle)', display: 'inline-flex', alignItems: 'center', gap: 4, marginRight: 4 }}>
            <PenTool size={12} /> {copy.technical.drawTools}
          </span>
          {KLINE_DRAW_TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`${styles.chip} ${activeTool === t.id ? styles.chipActive : ''}`}
              onClick={() => startDrawingTool(t.id)}
            >
              {t.label}
            </button>
          ))}
          {drawingCount > 0 && (
            <button type="button" className={styles.chip} onClick={handleClearDrawings}>
              <Trash2 size={11} /> {copy.technical.clearDrawings} ({drawingCount})
            </button>
          )}
        </div>

        <input
          type="text"
          className={styles.input}
          style={{ maxWidth: 260, fontSize: 11.5, padding: '4px 8px' }}
          placeholder={copy.technical.notePlaceholder}
          value={annotation}
          onChange={(e) => setAnnotation(e.target.value)}
        />
      </div>

      {activeTool !== 'none' && (
        <div className={styles.noticeBox} style={{ padding: '6px 10px', borderColor: 'var(--rs-primary-border)', color: 'var(--rs-primary)' }}>
          {uiLang === 'th'
            ? `โหมดวาด KLineChart (${activeTool}) — คลิกบนกราฟเพื่อวางจุดวาดได้ทันที`
            : `KLineChart draw mode (${activeTool}) — click directly on chart canvas to place points`}
        </div>
      )}

      {/* KLineChart Canvas Container */}
      <div className={styles.chartCanvasWrap} style={{ height: chartHeight }}>
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      </div>

      {/* Live Quant Oscillator Readout Bar */}
      <div className={styles.metricsGrid}>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>RSI (14)</span>
          <span className={`${styles.metricValue} ${styles.num}`}>{snap.rsi14 ?? 'N/A'}</span>
        </div>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>MACD / Hist</span>
          <span className={`${styles.metricValue} ${styles.num}`} style={{ fontSize: 12.5 }}>
            {snap.macd ? `${snap.macd.macd.toFixed(2)} / ${snap.macd.histogram >= 0 ? '+' : ''}${snap.macd.histogram.toFixed(2)}` : 'N/A'}
          </span>
        </div>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>ADX (14)</span>
          <span className={`${styles.metricValue} ${styles.num}`}>{snap.adx14?.value ?? 'N/A'}</span>
        </div>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>ATR (14) / %</span>
          <span className={`${styles.metricValue} ${styles.num}`}>{snap.atr14 != null ? `${snap.atr14.toFixed(2)} (${technical.atrPct}%)` : 'N/A'}</span>
        </div>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>Stochastic K/D</span>
          <span className={`${styles.metricValue} ${styles.num}`}>{snap.stoch ? `${snap.stoch.k} / ${snap.stoch.d}` : 'N/A'}</span>
        </div>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>Volume Profile POC</span>
          <span className={`${styles.metricValue} ${styles.num}`}>{technical?.volProfile?.poc ?? 'N/A'}</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {fullscreen ? (
        <div className={styles.modalBackdrop}>
          <div className={styles.modalCard} style={{ maxWidth: '96vw', height: '92dvh' }}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>{instrument.symbol} ({instrument.exchange}) — KLineChart Fullscreen</span>
              <button type="button" className={styles.btnIcon} onClick={() => setFullscreen(false)}><X size={15} /></button>
            </div>
            <div className={styles.modalBody}>{chartCardContent}</div>
          </div>
        </div>
      ) : (
        <div className={styles.card}>{chartCardContent}</div>
      )}

      {/* Automatic Quantitative Technical Analysis Engine */}
      {technical?.ready && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>
                <Activity size={15} color="var(--rs-primary)" /> {copy.technical.quantTitle} ({timeframe})
              </h3>
              <span className={styles.cardSubtitle}>
                {copy.technical.quantSub} {technical.asOf}
              </span>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
              <input type="checkbox" checked={showSmc} onChange={(e) => setShowSmc(e.target.checked)} />
              {copy.technical.smcToggle}
            </label>
          </div>

          <div className={styles.metricsGrid} style={{ marginBottom: 12 }}>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{copy.technical.trend}</span>
              <span className={styles.metricValue} style={{ color: technical.trendBias === 'Bullish' ? 'var(--rs-positive)' : technical.trendBias === 'Bearish' ? 'var(--rs-negative)' : 'var(--rs-text)' }}>
                {technical.trend}
              </span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{copy.technical.momentum}</span>
              <span className={styles.metricValue} style={{ fontSize: 12.5 }}>{technical.momentum}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{copy.technical.volatility}</span>
              <span className={styles.metricValue} style={{ fontSize: 12.5 }}>{technical.volatility}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{copy.technical.volConfirm}</span>
              <span className={styles.metricValue} style={{ fontSize: 12 }}>{technical.volumeConfirmation} ({technical.volRatio}x)</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{copy.technical.structure}</span>
              <span className={styles.metricValue} style={{ fontSize: 12 }}>{technical.structureTags.join(' · ') || 'Balanced'}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{copy.technical.pivots}</span>
              <span className={`${styles.metricValue} ${styles.num}`} style={{ fontSize: 11.5 }}>
                {technical.pivots ? `${technical.pivots.classic.p} / ${technical.pivots.classic.r1} / ${technical.pivots.classic.s1}` : 'N/A'}
              </span>
            </div>
          </div>

          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{copy.technical.signalsTitle}</div>
          <div style={{ display: 'grid', gap: 7, marginBottom: 12 }}>
            {technical.signals.map((sig, i) => (
              <div key={i} className={styles.cardSurface} style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '8px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 12.5 }}>{sig.name}</strong>
                    <span className={`${styles.badge} ${sig.status === 'Confirmed' ? styles.badgeGreen : styles.badgeAmber}`}>{sig.status}</span>
                    <span className={`${styles.badge} ${sig.bias === 'Bullish' ? styles.badgeBlue : sig.bias === 'Bearish' ? styles.badgeRed : ''}`}>{sig.bias}</span>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--rs-text-subtle)' }}>TF {sig.timeframe} · {sig.timestamp}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--rs-text-muted)' }}>{sig.reason}</div>
                <div style={{ fontSize: 10.5, color: 'var(--rs-text-subtle)' }}>Rule: <code>{sig.rule}</code></div>
              </div>
            ))}
          </div>

          <div className={styles.grid2} style={{ marginBottom: showSmc ? 12 : 0 }}>
            <div className={styles.cardSurface}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{copy.technical.srTitle}</div>
              <div style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                {(technical.resistances || []).map((r, i) => (
                  <div key={`r-${i}`} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--rs-negative)', fontWeight: 600 }}>{copy.technical.resistance} R{i + 1}</span>
                    <span className={styles.num}><strong>{r.price}</strong> <small style={{ color: 'var(--rs-text-subtle)' }}>({r.time})</small></span>
                  </div>
                ))}
                {(technical.supports || []).map((s, i) => (
                  <div key={`s-${i}`} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--rs-positive)', fontWeight: 600 }}>{copy.technical.support} S{i + 1}</span>
                    <span className={styles.num}><strong>{s.price}</strong> <small style={{ color: 'var(--rs-text-subtle)' }}>({s.time})</small></span>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.cardSurface}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{copy.technical.fibTitle}</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, fontSize: 11.5 }}>
                {(technical.fib?.levels || []).map((lv) => (
                  <div key={lv.ratio} style={{ display: 'flex', justifyContent: 'space-between', paddingRight: 8 }}>
                    <span style={{ color: 'var(--rs-text-subtle)' }}>{lv.ratio}</span>
                    <strong className={styles.num}>{lv.price}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {showSmc && technical.smc && (
            <div className={styles.cardSurface}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{copy.technical.smcTitle}</div>
              <div className={styles.metricsGrid}>
                <div className={styles.metricBox}><span className={styles.metricLabel}>BOS</span><span className={styles.metricValue} style={{ fontSize: 12 }}>{technical.smc.bos.type} ({technical.smc.bos.level ?? '—'})</span></div>
                <div className={styles.metricBox}><span className={styles.metricLabel}>CHoCH</span><span className={styles.metricValue} style={{ fontSize: 12 }}>{technical.smc.choch.type}</span></div>
                <div className={styles.metricBox}><span className={styles.metricLabel}>Order Block</span><span className={styles.metricValue} style={{ fontSize: 11.5 }}>{technical.smc.orderBlock.low ? `${technical.smc.orderBlock.type}: ${technical.smc.orderBlock.low}–${technical.smc.orderBlock.high}` : 'None recent'}</span></div>
                <div className={styles.metricBox}><span className={styles.metricLabel}>Fair Value Gap</span><span className={styles.metricValue} style={{ fontSize: 11.5 }}>{technical.smc.fvg.low ? `${technical.smc.fvg.type}: ${technical.smc.fvg.low}–${technical.smc.fvg.high}` : 'None unfilled'}</span></div>
                <div className={styles.metricBox}><span className={styles.metricLabel}>Liquidity Zones</span><span className={`${styles.metricValue} ${styles.num}`} style={{ fontSize: 11.5 }}>BSL {technical.smc.liquidityZone.buySide} · SSL {technical.smc.liquidityZone.sellSide}</span></div>
                <div className={styles.metricBox}><span className={styles.metricLabel}>Premium / Discount</span><span className={styles.metricValue} style={{ fontSize: 11.5 }}>{technical.smc.premiumDiscount.zone}</span></div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* KLineChart Indicators Sheet */}
      {showIndicatorSheet && (
        <div className={styles.sheetBackdrop} onClick={() => setShowIndicatorSheet(false)}>
          <div className={styles.sheetBody} onClick={(e) => e.stopPropagation()}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>KLineChart Indicators & Overlays</span>
              <button type="button" className={styles.btnIcon} onClick={() => setShowIndicatorSheet(false)}><X size={15} /></button>
            </div>
            <div style={{ padding: 14, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, overflowY: 'auto' }}>
              {KLINE_INDICATORS.map((ind) => (
                <label
                  key={ind.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '9px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--rs-border)',
                    background: indicators[ind.id] ? 'var(--rs-primary-soft)' : 'var(--rs-surface)',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <input type="checkbox" checked={Boolean(indicators[ind.id])} onChange={() => onToggleIndicator(ind.id)} />
                  <span style={{ width: 9, height: 9, borderRadius: 99, background: ind.color }} />
                  {ind.label}
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
