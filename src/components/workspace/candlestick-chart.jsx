'use client';

import { useEffect, useMemo, useRef } from 'react';
const EMPTY_LINES = Object.freeze([]);
const TIMEFRAME_LABELS = { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1d': '1D' };

export default function CandlestickChart({ symbol, timeframe = '1d', bars = null, analysis = null, smc = null, indicators = {}, chartStyle = 'candles', chartRange = 'recent', loading = false, scanning = false, scanMessage = '', source = 'ตลาด', timeZone = 'Asia/Bangkok', priceLines = EMPTY_LINES, markers = EMPTY_LINES, pricePrecision }) {
  const containerRef = useRef(null);
  const candles = useMemo(() => bars ?? [], [bars]);

  useEffect(() => {
    let chart;
    let cancelled = false;
    let observer;

    async function mountChart() {
      if (!containerRef.current) return;
      const { createChart, CandlestickSeries, HistogramSeries, LineSeries, ColorType, LineStyle, TickMarkType, createSeriesMarkers } = await import('lightweight-charts');
      if (cancelled || !containerRef.current) return;

      const container = containerRef.current;
      delete container.dataset.seriesSha256;
      delete container.dataset.seriesCount;
      const thaiIntraday = Boolean(bars && timeframe !== '1d');
      const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false });
      const day = new Intl.DateTimeFormat('en-GB', { timeZone, day: '2-digit', month: 'short' });
      const fullTime = new Intl.DateTimeFormat('th-TH', { timeZone, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
      const initialWidth = Math.max(280, Math.round(container.clientWidth || 720));
      const initialHeight = container.clientHeight > 180
        ? Math.round(container.clientHeight)
        : 500;
      chart = createChart(container, {
        width: initialWidth,
        height: initialHeight,
        layout: { background: { type: ColorType.Solid, color: '#09111d' }, textColor: '#94a3b8', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", "Sukhumvit Set", "Prompt", Inter, sans-serif', fontSize: 12 },
        grid: { vertLines: { color: '#172334' }, horzLines: { color: '#172334' } },
        crosshair: { vertLine: { color: '#47c8bd', labelBackgroundColor: '#16323a' }, horzLine: { color: '#47c8bd', labelBackgroundColor: '#16323a' } },
        rightPriceScale: { borderColor: '#223047', scaleMargins: { top: 0.08, bottom: 0.22 } },
        timeScale: { borderColor: '#223047', timeVisible: true, secondsVisible: false, rightOffset: 3,
          ...(thaiIntraday ? { tickMarkFormatter: (time, type) => {
            if (typeof time !== 'number') return null;
            const date = new Date(time * 1000);
            return type === TickMarkType.Time || type === TickMarkType.TimeWithSeconds ? clock.format(date)
              : type === TickMarkType.Year ? new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric' }).format(date) : day.format(date);
          } } : {}) },
        localization: { locale: 'en-US', ...(thaiIntraday ? { timeFormatter: time => typeof time === 'number' ? fullTime.format(new Date(time * 1000)) : String(time) } : {}) },
      });
      const precision = pricePrecision ?? (symbol.includes('/') ? symbol.endsWith('/JPY') ? 3 : 5 : (candles.at(-1)?.close ?? 1) < 1 ? 4 : 2);
      const priceFormat = { type: 'price', precision, minMove: 10 ** -precision };
      const series = chartStyle === 'line'
        ? chart.addSeries(LineSeries, { color: '#6bdac3', lineWidth: 2, priceFormat })
        : chart.addSeries(CandlestickSeries, {
          upColor: '#53d6aa', downColor: '#fa7185', borderUpColor: '#53d6aa', borderDownColor: '#fa7185', wickUpColor: '#53d6aa', wickDownColor: '#fa7185',
          priceFormat,
        });
      series.setData(chartStyle === 'line' ? candles.map(bar => ({ time: bar.time, value: bar.close })) : candles);
      const mergedMarkers = [
        ...markers,
        ...(indicators.smc && smc?.available && Array.isArray(smc.markers) ? smc.markers : []),
      ];
      if (mergedMarkers.length) createSeriesMarkers(series, mergedMarkers);
      const encoded = new TextEncoder().encode(JSON.stringify(candles.map(({time,open,high,low,close,volume}) => [time,open,high,low,close,volume])));
      if (globalThis.crypto?.subtle) {
        const digest = await crypto.subtle.digest('SHA-256', encoded);
        if (cancelled || !containerRef.current) return;
        container.dataset.seriesSha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
      }
      container.dataset.seriesCount = String(candles.length);
      container.dataset.seriesSymbol = symbol;
      container.dataset.seriesTimeframe = timeframe;
      if (indicators.volume) {
        const volume = chart.addSeries(HistogramSeries, {
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume',
          lastValueVisible: false,
          priceLineVisible: false,
        });
        volume.setData(candles.map(bar => ({ time: bar.time, value: bar.volume, color: bar.close >= bar.open ? '#53d6aa4d' : '#fa71854d' })));
        chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      }
      if (analysis && bars) {
        const addOverlay = (data, color, width = 1) => {
          const overlay = chart.addSeries(LineSeries, { color, lineWidth: width, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
          overlay.setData(data);
        };
        if (indicators.ema20) addOverlay(analysis.ema20Series, '#f0bc72', 2);
        if (indicators.ema50) addOverlay(analysis.ema50Series, '#9e91f5', 2);
        if (indicators.sma20) addOverlay(analysis.sma20Series, '#7daaf4', 2);
        if (indicators.vwap && analysis.vwapSeries?.length) addOverlay(analysis.vwapSeries, '#f8ca62', 2);
        if (indicators.donchian) {
          addOverlay(analysis.donchianUpperSeries, '#ee93b8');
          addOverlay(analysis.donchianLowerSeries, '#ee93b8');
        }
        if (indicators.bollinger) {
          addOverlay(analysis.bollingerUpperSeries, '#7091e7');
          addOverlay(analysis.bollingerLowerSeries, '#7091e7');
        }
        if (indicators.levels) {
          const pivot = analysis.levels?.pivots?.standard;
          if (pivot) for (const key of ['s3','s2','s1','pivot','r1','r2','r3']) {
            if (Number.isFinite(pivot[key]) && pivot[key] > 0) series.createPriceLine({ price: pivot[key], color: key.startsWith('s') ? '#55cba9' : key.startsWith('r') ? '#f1ad73' : '#b6a5e8', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: key === 'pivot' ? 'P' : key.toUpperCase() });
          }
          const rr = analysis.levels?.rrPlan;
          if (rr) for (const [title, price, color] of [['SL · ATR', rr.stop, '#fa7185'], ['TP · 2R', rr.target, '#7daaf4']]) series.createPriceLine({ price, color, lineWidth: 2, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title });
        }
      }
      for (const line of priceLines) {
        if (Number.isFinite(line.price) && line.price > 0) series.createPriceLine({ price: line.price, title: line.title, color: line.color, lineWidth: 2, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
      }
      if (indicators.smc && smc?.available) {
        if (smc.activeOb) {
          series.createPriceLine({ price: smc.activeOb.top, title: 'OB บน', color: '#34d399', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
          series.createPriceLine({ price: smc.activeOb.bottom, title: 'OB ล่าง', color: '#10b981', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
        }
        if (smc.activeFvg) {
          series.createPriceLine({ price: smc.activeFvg.top, title: 'FVG บน', color: '#fbbf24', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true });
          series.createPriceLine({ price: smc.activeFvg.bottom, title: 'FVG ล่าง', color: '#f59e0b', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true });
        }
      }
      if (candles.length) {
        if (chartRange === 'all') chart.timeScale().fitContent();
        else chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, candles.length - 90), to: candles.length + 3 });
      }

      observer = new ResizeObserver(entries => {
        const rect = entries[0]?.contentRect;
        if (rect?.width > 0) {
          const nextWidth = Math.round(rect.width);
          const nextHeight = rect.height > 180 ? Math.round(rect.height) : 500;
          chart?.applyOptions({ width: nextWidth, height: nextHeight });
        }
      });
      observer.observe(container);
    }

    mountChart();
    return () => {
      cancelled = true;
      observer?.disconnect();
      chart?.remove();
    };
  }, [candles, analysis, smc, bars, indicators, timeframe, chartStyle, chartRange, symbol, timeZone, priceLines, markers, pricePrecision]);

  return (
    <div className={`chart-surface ${scanning ? 'is-ai-scanning' : ''}`}>
      <div
        ref={containerRef}
        className="chart-canvas"
        aria-label={`${bars ? 'Market' : 'Unavailable'} ${TIMEFRAME_LABELS[timeframe]} ${chartStyle === 'line' ? 'line' : 'candlestick'} chart for ${symbol}`}
      />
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
      {loading ? (
        <div className="chart-loading-skeleton" aria-busy="true" aria-label={`กำลังโหลดกราฟ ${symbol} ${TIMEFRAME_LABELS[timeframe]}`}>
          <div className="chart-skeleton-head"><span className="ui-skeleton-line" /><span className="ui-skeleton-line" /></div>
          <div className="chart-skeleton-grid">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ '--bar-height': `${36 + ((index * 19) % 50)}%`, '--bar-offset': `${(index * 13) % 31}%` }} />)}</div>
          <span className="chart-skeleton-caption">กำลังอ่านแท่ง {TIMEFRAME_LABELS[timeframe]} จาก {source}…</span>
        </div>
      ) : !bars && (
        <div className="chart-empty">
          <strong>ยังไม่มีแท่งราคาสำหรับกราฟนี้</strong>
          <span>เลือกสินทรัพย์อื่น หรือรอเชื่อมแหล่งข้อมูลราคา</span>
        </div>
      )}
    </div>
  );
}
