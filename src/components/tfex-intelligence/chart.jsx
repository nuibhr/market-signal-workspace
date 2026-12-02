'use client';

import { useMemo } from 'react';
import NugaomKLineChart from '../charts/nugaom-kline-chart.jsx';

export default function TfexChart({ bars = [], overlays = null, setup = null, referencePlan = null, theme = 'dark', frame = '15m', symbol = 'TFEX', precision = 1 }) {
  const plan = useMemo(() => {
    const src = setup && Number.isFinite(setup.entry) ? setup : (referencePlan && Number.isFinite(referencePlan.entry) ? referencePlan : null);
    if (!src) return null;
    return {
      side: src.side,
      entry: src.entry,
      entryZone: src.zone,
      trigger: src.trigger,
      stop: src.stop,
      tp1: src.tp1,
      tp2: src.tp2,
    };
  }, [setup, referencePlan]);

  return (
    <NugaomKLineChart
      symbol={symbol}
      timeframe={frame}
      bars={bars}
      theme={theme}
      timeZone="Asia/Bangkok"
      pricePrecision={precision}
      height={520}
      plan={plan}
      overlays={overlays}
      ariaLabel={`กราฟ KLineChart Full Option ${symbol} ${frame} พร้อมเครื่องมือวาดและอินดิเคเตอร์`}
    />
  );
}
