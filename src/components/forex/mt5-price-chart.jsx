'use client';

import { useMemo } from 'react';
import NugaomProChart from '../charts/nugaom-pro-chart.jsx';

// Forex chart adapter powered by Nugaom Pro Chart v5, preserving exact MT5 digits/point.
export default function Mt5PriceChart({ instrument, bars = [], chartStyle = 'candles', plan = null, sourceLabel = 'MT5' }) {
  const mappedPlan = useMemo(() => {
    if (!plan || !Number.isFinite(plan.entry)) return null;
    return {
      side: Number.isFinite(plan.stop) && plan.stop < plan.entry ? 'LONG' : 'SHORT',
      entry: plan.entry,
      stop: plan.stop,
      tp1: plan.target,
      tp2: plan.target2 ?? plan.target,
    };
  }, [plan]);

  return (
    <NugaomProChart
      symbol={instrument?.broker_symbol || 'FOREX'}
      timeframe="15m"
      bars={bars}
      theme="dark"
      chartStyle={chartStyle}
      timeZone="UTC"
      pricePrecision={instrument?.digits ?? 5}
      minMove={instrument?.point ?? 1e-5}
      height={370}
      plan={mappedPlan}
      initialToggles={{
        ema: true,
        plan: Boolean(mappedPlan),
        smc: false,
        pivots: false,
        volume: false,
        rsi: false,
        macd: false,
      }}
      compact
      ariaLabel={`กราฟ ${sourceLabel} ${instrument?.broker_symbol || ''} เวลา UTC`}
    />
  );
}
