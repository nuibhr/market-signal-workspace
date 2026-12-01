'use client';

import { useMemo } from 'react';
import NugaomProChart from '../charts/nugaom-pro-chart.jsx';

const EMPTY_LINES = Object.freeze([]);
const TIMEFRAME_LABELS = { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1d': '1D' };

export default function CandlestickChart({
  symbol,
  timeframe = '1d',
  bars = null,
  analysis = null,
  smc = null,
  indicators = {},
  chartStyle = 'candles',
  chartRange = 'recent',
  loading = false,
  scanning = false,
  scanMessage = '',
  source = 'ตลาด',
  timeZone = 'Asia/Bangkok',
  priceLines = EMPTY_LINES,
  markers = EMPTY_LINES,
  pricePrecision,
}) {
  const candles = useMemo(() => (Array.isArray(bars) ? bars : []), [bars]);

  const derivedPlan = useMemo(() => {
    const rr = analysis?.levels?.rrPlan;
    if (rr && Number.isFinite(rr.entry ?? candles.at(-1)?.close) && Number.isFinite(rr.stop)) {
      const entry = Number.isFinite(rr.entry) ? rr.entry : candles.at(-1)?.close;
      const risk = Math.abs(entry - rr.stop);
      return {
        side: rr.stop < entry ? 'LONG' : 'SHORT',
        entry,
        stop: rr.stop,
        tp1: Number.isFinite(rr.target) ? rr.target : entry + risk * 1.5,
        tp2: Number.isFinite(rr.target2) ? rr.target2 : entry + risk * 2.5,
      };
    }
    return null;
  }, [analysis, candles]);

  return (
    <div className={`chart-surface ${scanning ? 'is-ai-scanning' : ''}`}>
      <NugaomProChart
        symbol={symbol}
        timeframe={timeframe}
        bars={candles}
        theme="dark"
        chartStyle={chartStyle}
        chartRange={chartRange}
        timeZone={timeZone}
        pricePrecision={pricePrecision}
        height={480}
        plan={derivedPlan}
        smc={smc}
        analysis={analysis}
        priceLines={priceLines}
        markers={markers}
        initialToggles={{
          ema: indicators.ema20 !== false || indicators.ema50 !== false,
          plan: Boolean(derivedPlan),
          smc: indicators.smc !== false,
          pivots: Boolean(indicators.levels),
          volume: indicators.volume !== false,
          rsi: false,
          macd: false,
        }}
        loading={loading}
        emptyText={`ยังไม่มีข้อมูลแท่ง ${TIMEFRAME_LABELS[timeframe] || timeframe} จาก ${source}`}
        scanning={scanning}
        scanMessage={scanMessage}
        ariaLabel={`${bars ? 'Market' : 'Unavailable'} ${TIMEFRAME_LABELS[timeframe]} ${chartStyle === 'line' ? 'line' : 'candlestick'} chart for ${symbol}`}
      />
    </div>
  );
}
