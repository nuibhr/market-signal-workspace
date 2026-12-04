// Strictly causal Smart Money Concepts (SMC) detector over closed OHLCV bars.
// Confirmed pivots require `right` subsequent bars, so no bar peeks into the future.

const finite = v => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function analyzeSmc(bars = [], { pivotLeft = 2, pivotRight = 2 } = {}) {
  const empty = {
    available: false,
    trend: 'neutral',
    recentBos: false,
    recentChoch: false,
    fvgRetest: false,
    obRetest: false,
    sweep: false,
    tags: [],
    primarySetup: null,
    activeOb: null,
    activeFvg: null,
    lastSwingHigh: null,
    lastSwingLow: null,
    markers: [],
    zones: [],
  };

  if (!Array.isArray(bars) || bars.length < Math.max(25, pivotLeft + pivotRight + 10)) {
    return empty;
  }

  const n = bars.length;
  const swingHighs = [];
  const swingLows = [];
  const structureEvents = [];
  const bullishFvgs = [];
  const bullishObs = [];
  const sweeps = [];

  let trend = 'neutral';
  let activeHigh = null;
  let activeLow = null;
  let activeHighBroken = false;
  let activeLowBroken = false;

  for (let i = pivotLeft + pivotRight; i < n; i += 1) {
    const bar = bars[i];
    if (!bar || ![bar.open, bar.high, bar.low, bar.close].every(finite)) continue;

    // 1. Confirm swing pivot at p = i - pivotRight (strictly causal as of bar i)
    const p = i - pivotRight;
    if (p >= pivotLeft) {
      const center = bars[p];
      let isHigh = true;
      let isLow = true;
      for (let k = p - pivotLeft; k <= p + pivotRight; k += 1) {
        if (k === p) continue;
        if (bars[k].high >= center.high) isHigh = false;
        if (bars[k].low <= center.low) isLow = false;
      }
      if (isHigh) {
        activeHigh = { index: p, time: center.time, price: center.high };
        activeHighBroken = false;
        swingHighs.push(activeHigh);
      }
      if (isLow) {
        activeLow = { index: p, time: center.time, price: center.low };
        activeLowBroken = false;
        swingLows.push(activeLow);
      }
    }

    // 2. Liquidity Sweep (bullish stop hunt below confirmed swing low, close back above)
    if (activeLow && bar.low < activeLow.price && bar.close > activeLow.price) {
      sweeps.push({ index: i, time: bar.time, level: activeLow.price, low: bar.low });
    }

    // 3. BOS / CHoCH on closed candle beyond confirmed swing level
    if (activeHigh && !activeHighBroken && bar.close > activeHigh.price) {
      const eventType = trend === 'bearish' ? 'CHoCH' : 'BOS';
      structureEvents.push({
        type: eventType,
        direction: 'bullish',
        index: i,
        time: bar.time,
        level: activeHigh.price,
      });
      activeHighBroken = true;
      trend = 'bullish';

      // Locate last bearish candle before impulse leg as Bullish Order Block
      for (let k = i - 1; k >= Math.max(0, i - 8); k -= 1) {
        const cand = bars[k];
        if (cand && cand.close < cand.open && finite(cand.low) && finite(cand.high)) {
          bullishObs.push({
            index: k,
            time: cand.time,
            top: Number(cand.open.toFixed(4)),
            bottom: Number(cand.low.toFixed(4)),
            active: true,
            retesting: false,
            brokenAt: null,
          });
          break;
        }
      }
    } else if (activeLow && !activeLowBroken && bar.close < activeLow.price) {
      const eventType = trend === 'bullish' ? 'CHoCH' : 'BOS';
      structureEvents.push({
        type: eventType,
        direction: 'bearish',
        index: i,
        time: bar.time,
        level: activeLow.price,
      });
      activeLowBroken = true;
      trend = 'bearish';
    }

    // 4. Bullish Fair Value Gap (3-candle imbalance: bar[i-2].high < bar[i].low)
    if (i >= 2) {
      const b0 = bars[i - 2];
      const b1 = bars[i - 1];
      const b2 = bar;
      if (
        finite(b0?.high) && finite(b1?.close) && finite(b1?.open) && finite(b2?.low)
        && b1.close > b1.open
        && b2.low > b0.high
      ) {
        const gapPct = (b2.low - b0.high) / b1.close;
        // Filter out micro 1-tick noise; keep genuine institutional imbalance >= 0.2%
        if (gapPct >= 0.002) {
          bullishFvgs.push({
            index: i,
            time: b1.time,
            top: Number(b2.low.toFixed(4)),
            bottom: Number(b0.high.toFixed(4)),
            active: true,
            retesting: false,
          });
        }
      }
    }

    // 5. Update active OB / FVG mitigation states as bar i closes
    for (const ob of bullishObs) {
      if (!ob.active || ob.index >= i - 1) continue;
      if (bar.close < ob.bottom) {
        ob.active = false;
        ob.brokenAt = bar.time;
      } else {
        ob.retesting = bar.low <= ob.top * 1.015 && bar.close >= ob.bottom;
      }
    }
    for (const fvg of bullishFvgs) {
      if (!fvg.active || fvg.index >= i) continue;
      if (bar.close < fvg.bottom) {
        fvg.active = false;
      } else {
        fvg.retesting = bar.low <= fvg.top * 1.01 && bar.close >= fvg.bottom;
      }
    }
  }

  const latestBar = bars.at(-1);
  const latestPrice = latestBar.close;

  const activeObs = bullishObs.filter(ob => ob.active);
  const activeFvgs = bullishFvgs.filter(fvg => fvg.active);
  const latestOb = activeObs.at(-1) || null;
  const latestFvg = activeFvgs.at(-1) || null;

  const recentBullishStruct = structureEvents.findLast(
    ev => ev.direction === 'bullish' && (n - 1 - ev.index) <= 7
  );
  const recentSweep = sweeps.findLast(sw => (n - 1 - sw.index) <= 5);

  const obRetest = Boolean(
    latestOb && latestPrice >= latestOb.bottom && latestPrice <= latestOb.top * 1.02
  );
  const fvgRetest = Boolean(
    latestFvg && latestPrice >= latestFvg.bottom && latestPrice <= latestFvg.top * 1.015
  );
  const recentBos = Boolean(recentBullishStruct);
  const recentChoch = Boolean(recentBullishStruct?.type === 'CHoCH');
  const sweep = Boolean(recentSweep);

  const tags = [];
  if (recentChoch) tags.push('CHoCH กลับตัว');
  else if (recentBos) tags.push('BOS ขาขึ้น');
  if (obRetest) tags.push('ย่อรับ Bullish OB');
  if (fvgRetest) tags.push('เติมช่อง FVG');
  if (sweep) tags.push('Liquidity Sweep');
  if (!tags.length && trend === 'bullish') tags.push('โครงสร้าง Bullish');

  const markers = [
    ...structureEvents.slice(-4).map(ev => ({
      time: ev.time,
      position: ev.direction === 'bullish' ? 'aboveBar' : 'belowBar',
      color: ev.direction === 'bullish' ? '#34d399' : '#fb7185',
      shape: ev.direction === 'bullish' ? 'arrowUp' : 'arrowDown',
      text: ev.type,
    })),
    ...sweeps.slice(-2).map(sw => ({
      time: sw.time,
      position: 'belowBar',
      color: '#fbbf24',
      shape: 'circle',
      text: 'SWEEP',
    })),
  ].sort((a, b) => (typeof a.time === 'number' && typeof b.time === 'number' ? a.time - b.time : String(a.time).localeCompare(String(b.time))));

  const zones = [];
  if (latestOb) {
    zones.push({
      kind: 'OB',
      label: 'Bullish OB',
      top: latestOb.top,
      bottom: latestOb.bottom,
      time: latestOb.time,
      retesting: obRetest,
    });
  }
  if (latestFvg) {
    zones.push({
      kind: 'FVG',
      label: 'Bullish FVG',
      top: latestFvg.top,
      bottom: latestFvg.bottom,
      time: latestFvg.time,
      retesting: fvgRetest,
    });
  }

  return {
    available: true,
    trend,
    recentBos,
    recentChoch,
    fvgRetest,
    obRetest,
    sweep,
    tags,
    primarySetup: tags[0] || null,
    activeOb: latestOb,
    activeFvg: latestFvg,
    lastSwingHigh: activeHigh,
    lastSwingLow: activeLow,
    markers,
    zones,
  };
}
