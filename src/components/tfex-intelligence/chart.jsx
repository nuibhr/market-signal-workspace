'use client';

import { useMemo } from 'react';
import NugaomProChart from '../charts/nugaom-pro-chart.jsx';

export default function TfexChart({ bars = [], overlays = null, setup = null, theme = 'dark', frame = '15m', symbol = 'TFEX' }) {
  const plan = useMemo(() => {
    if (!setup || !Number.isFinite(setup.entry)) return null;
    return {
      side: setup.side,
      entry: setup.entry,
      entryZone: setup.zone,
      trigger: setup.trigger,
      stop: setup.stop,
      tp1: setup.tp1,
      tp2: setup.tp2,
    };
  }, [setup]);

  return (
    <NugaomProChart
      symbol={symbol}
      timeframe={frame}
      bars={bars}
      theme={theme}
      timeZone="Asia/Bangkok"
      pricePrecision={1}
      minMove={0.1}
      height={390}
      plan={plan}
      overlays={overlays}
      initialToggles={{
        ema: true,
        plan: true,
        smc: false,
        pivots: true,
        volume: true,
        rsi: false,
        macd: false,
      }}
      compact
      ariaLabel={`กราฟแท่งเทียน ${symbol} ${frame} พร้อมระดับราคาและเส้น EMA`}
    />
  );
}
