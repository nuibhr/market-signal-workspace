'use client';

import { useEffect, useRef } from 'react';
import { CandlestickSeries, ColorType, LineSeries, LineStyle, createChart } from 'lightweight-charts';
import styles from './intelligence.module.css';

const timeFormatter = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtTime = time => timeFormatter.format(new Date(time * 1000));

function averages(bars, period) {
  if (bars.length < period) return [];
  let value = bars.slice(0, period).reduce((sum, bar) => sum + bar.close, 0) / period;
  return bars.slice(period - 1).map(({ time, close }, index) => {
    if (index) value += (close - value) * 2 / (period + 1);
    return { time, value };
  });
}

function priceBand(series, zone, dark) {
  return {
    paneViews: () => [{
      zOrder: () => 'bottom',
      renderer: () => ({
        draw(target) {
          const top = series.priceToCoordinate(zone[1]);
          const bottom = series.priceToCoordinate(zone[0]);
          if (top === null || bottom === null) return;
          target.useMediaCoordinateSpace(({ context, mediaSize }) => {
            context.fillStyle = dark ? 'rgba(38,190,135,.15)' : 'rgba(5,150,105,.11)';
            context.fillRect(0, top, mediaSize.width, Math.max(1, bottom - top));
          });
        },
      }),
    }],
  };
}

export default function TfexChart({ bars, overlays, setup, theme, frame }) {
  const host = useRef(null);
  useEffect(() => {
    if (!host.current || !bars.length) return;
    const dark = theme === 'dark';
    const grid = dark ? '#1f342f' : '#edf1ef';
    const chart = createChart(host.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: dark ? '#14231f' : '#ffffff' }, textColor: dark ? '#a9c9bd' : '#526762',
        attributionLogo: true, fontFamily: 'Inter, sans-serif' },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      localization: { locale: 'th-TH', timeFormatter: fmtTime },
      timeScale: { timeVisible: true, rightOffset: 3, borderColor: grid, tickMarkFormatter: fmtTime },
      rightPriceScale: { borderColor: grid },
      handleScroll: { vertTouchDrag: false },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: '#13845f', downColor: '#cb615c', borderVisible: false, wickUpColor: '#13845f', wickDownColor: '#cb615c',
      ...(setup ? { autoscaleInfoProvider: original => {
        const scale = original();
        if (!scale) return null;
        return { ...scale, priceRange: {
          minValue: Math.min(scale.priceRange.minValue, setup.stop, setup.tp2),
          maxValue: Math.max(scale.priceRange.maxValue, setup.stop, setup.tp2),
        } };
      } } : {}),
    });
    candles.setData(bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
    for (const [period, color] of [[20, '#7762ca'], [50, '#bc801f'], [200, '#5186aa']]) {
      const data = averages(bars, period);
      if (data.length) chart.addSeries(LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false }).setData(data);
    }
    const level = (label, price, color, labelVisible = true) => {
      if (Number.isFinite(price)) candles.createPriceLine({ price, title: label, color, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: labelVisible });
    };
    level('P', overlays?.PP, '#778899');
    for (const name of ['H3', 'H4', 'L3', 'L4']) level(name, overlays?.[name], '#749082', false);
    if (setup) {
      candles.attachPrimitive(priceBand(candles, setup.zone, dark));
      level('TP1', setup.tp1, '#11845f');
      level('TP2', setup.tp2, '#11845f');
      level('SL', setup.stop, '#c45753');
      level('เข้า', setup.trigger, '#1884a3');
    }
    const to = bars.length - 1;
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, to - 52), to: to + 4 });
    return () => chart.remove();
  }, [bars, overlays, setup, theme, frame]);
  return <div ref={host} className={styles.canvas} role="img" aria-label={`กราฟแท่งเทียน ${frame} พร้อมระดับราคาและเส้น EMA`}/>;
}
