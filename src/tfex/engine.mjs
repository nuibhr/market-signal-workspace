/**
 * Pure TFEX analytics, margin shield, 2R position sizing, options payoff,
 * and trade plan P&L calculation engine (shared by server and client).
 */

export const TFEX_PRODUCT_SPECS = Object.freeze({
  S50: Object.freeze({
    root: 'S50',
    name: 'SET50 Index Futures',
    unit: 'จุดดัชนี',
    multiplier: 200,
    tickSize: 0.1,
    tickValueTHB: 20,
    im: 10850,
    mm: 7595,
    fm: 3255,
    feePerContractRoundTrip: 170,
  }),
  GO: Object.freeze({
    root: 'GO',
    name: 'Gold Online Futures',
    unit: 'USD / oz',
    multiplier: 300,
    tickSize: 0.1,
    tickValueTHB: 30,
    im: 31500,
    mm: 22050,
    fm: 9450,
    feePerContractRoundTrip: 180,
  }),
  SVF: Object.freeze({
    root: 'SVF',
    name: 'Silver Online Futures',
    unit: 'USD / oz',
    multiplier: 3000,
    tickSize: 0.01,
    tickValueTHB: 30,
    im: 26250,
    mm: 18375,
    fm: 7875,
    feePerContractRoundTrip: 180,
  }),
  USD: Object.freeze({
    root: 'USD',
    name: 'USD Futures',
    unit: 'THB / USD',
    multiplier: 1000,
    tickSize: 0.01,
    tickValueTHB: 10,
    im: 1050,
    mm: 735,
    fm: 315,
    feePerContractRoundTrip: 50,
  }),
  OPT: Object.freeze({
    root: 'OPT',
    name: 'SET50 Index Options',
    unit: 'จุดดัชนี',
    multiplier: 200,
    tickSize: 0.1,
    tickValueTHB: 20,
    im: 0,
    mm: 0,
    fm: 0,
    feePerContractRoundTrip: 120,
  }),
});

export function inferTfexProduct(symbol) {
  const clean = String(symbol || '').trim().toUpperCase();
  if (/^S50[FGHJKMNQUVXZ]\d{2}[CP]\d{3,4}$/.test(clean)) return 'OPT';
  if (clean.startsWith('S50')) return 'S50';
  if (clean.startsWith('SVF')) return 'SVF';
  if (clean.startsWith('GO')) return 'GO';
  if (clean.startsWith('USD')) return 'USD';
  return null;
}

export function getTfexSpec(productOrSymbol) {
  const upper = String(productOrSymbol || '').trim().toUpperCase();
  if (TFEX_PRODUCT_SPECS[upper]) return TFEX_PRODUCT_SPECS[upper];
  const inferred = inferTfexProduct(upper);
  return inferred ? TFEX_PRODUCT_SPECS[inferred] : TFEX_PRODUCT_SPECS.S50;
}

/**
 * Calculate P&L in THB and R-multiple for a TFEX futures/options position.
 */
export function calculateTfexPlanPnl({
  product,
  symbol,
  side = 'LONG',
  contracts = 1,
  entryPrice,
  exitPrice,
  stopLoss = null,
  includeFees = true,
}) {
  const spec = getTfexSpec(product || symbol);
  const qty = Math.max(0, Number(contracts) || 0);
  if (!Number.isFinite(entryPrice) || entryPrice <= 0 || !Number.isFinite(exitPrice) || exitPrice <= 0 || qty <= 0) {
    return null;
  }
  const dir = side === 'SHORT' ? -1 : 1;
  const pointDiff = (exitPrice - entryPrice) * dir;
  const grossPnlThb = pointDiff * qty * spec.multiplier;
  const feesThb = includeFees ? spec.feePerContractRoundTrip * qty : 0;
  const netPnlThb = Number((grossPnlThb - feesThb).toFixed(2));

  let rMultiple = null;
  if (Number.isFinite(stopLoss) && stopLoss > 0) {
    const riskPts = side === 'SHORT' ? stopLoss - entryPrice : entryPrice - stopLoss;
    if (riskPts > 0) {
      rMultiple = Number((pointDiff / riskPts).toFixed(2));
    }
  }

  return {
    pointDiff: Number(pointDiff.toFixed(4)),
    grossPnlThb: Number(grossPnlThb.toFixed(2)),
    feesThb,
    netPnlThb,
    rMultiple,
  };
}

/**
 * 2R Position Sizing calculator for any TFEX product.
 */
export function calculateTfex2RSizing({
  capitalThb = 300000,
  riskPct = 2,
  slPoints = 5,
  product = 'S50',
  entryPrice = null,
  side = 'LONG',
}) {
  const spec = getTfexSpec(product);
  const capital = Math.max(0, Number(capitalThb) || 0);
  const pct = Math.max(0.1, Math.min(20, Number(riskPct) || 0));
  const sl = Math.max(spec.tickSize, Number(slPoints) || spec.tickSize);

  const maxRiskThb = capital * (pct / 100);
  const riskPerContractThb = sl * spec.multiplier;
  const safeContracts = riskPerContractThb > 0 ? Math.floor(maxRiskThb / riskPerContractThb) : 0;
  const imRequiredThb = safeContracts * spec.im;
  const imUtilizationPct = capital > 0 ? Number(((imRequiredThb / capital) * 100).toFixed(1)) : 0;
  const imSafe = imRequiredThb <= capital;
  const reward2RThb = safeContracts * riskPerContractThb * 2;
  const reward3RThb = safeContracts * riskPerContractThb * 3;

  const dir = side === 'SHORT' ? -1 : 1;
  const hasEntry = Number.isFinite(entryPrice) && entryPrice > 0;
  const digits = spec.tickSize < 0.1 ? 2 : 1;
  const roundPrice = value => Number(value.toFixed(digits));

  return {
    product: spec.root,
    spec,
    maxRiskThb: Math.round(maxRiskThb),
    riskPerContractThb: Math.round(riskPerContractThb),
    safeContracts,
    imRequiredThb,
    imUtilizationPct,
    imSafe,
    reward2RThb: Math.round(reward2RThb),
    reward3RThb: Math.round(reward3RThb),
    stopLossPrice: hasEntry ? roundPrice(entryPrice - dir * sl) : null,
    target2RPrice: hasEntry ? roundPrice(entryPrice + dir * sl * 2) : null,
    target3RPrice: hasEntry ? roundPrice(entryPrice + dir * sl * 3) : null,
  };
}

/**
 * Multi-asset portfolio stress testing (supports S50, GO, SVF, USD).
 */
export function evaluateTfexPortfolioStress({
  equityThb = 300000,
  positions = [],
  shocks = {},
}) {
  const equity = Math.max(0, Number(equityThb) || 0);
  const legs = [];
  let totalPlThb = 0;
  let totalIm = 0;
  let totalMm = 0;
  let totalFm = 0;

  for (const pos of positions) {
    const contracts = Math.max(0, Math.floor(Number(pos?.contracts) || 0));
    if (contracts <= 0) continue;
    const spec = getTfexSpec(pos.product || pos.symbol);
    if (spec.root === 'OPT') continue;
    const side = pos.side === 'SHORT' ? 'SHORT' : 'LONG';
    const shock = Number(shocks[spec.root] ?? pos.shock ?? 0) || 0;
    const diff = side === 'LONG' ? shock : -shock;
    const plThb = Math.round(diff * contracts * spec.multiplier);
    const im = contracts * spec.im;
    const mm = contracts * spec.mm;
    const fm = contracts * spec.fm;
    totalPlThb += plThb;
    totalIm += im;
    totalMm += mm;
    totalFm += fm;
    legs.push({
      product: spec.root,
      symbol: pos.symbol || spec.root,
      side,
      contracts,
      shock,
      plThb,
      im,
      mm,
      fm,
    });
  }

  const newEquityThb = Math.max(0, equity + totalPlThb);
  const marginUsagePct = newEquityThb > 0 ? Number(((totalIm / newEquityThb) * 100).toFixed(1)) : totalIm > 0 ? 999 : 0;
  const bufferToCallThb = newEquityThb - totalMm;
  const bufferToForceThb = newEquityThb - totalFm;
  const callTriggered = totalMm > 0 && newEquityThb < totalMm;
  const forceTriggered = totalFm > 0 && newEquityThb < totalFm;

  let advice = '';
  if (forceTriggered) {
    advice = `🚨 วิกฤตขั้นสูงสุด! พอร์ตหลุดระดับ Force Close (ขาด ${Math.abs(bufferToForceThb).toLocaleString('en-US')} ฿) โบรกเกอร์จะบังคับปิดสถานะทันที ต้องลดสัญญาหรือเติมเงินประกันเร่งด่วน`;
  } else if (callTriggered) {
    const deficit = Math.abs(bufferToCallThb);
    const largest = [...legs].sort((a, b) => b.im - a.im)[0];
    const trim = largest ? Math.min(largest.contracts, Math.ceil(deficit / (getTfexSpec(largest.product).im * 0.7))) : 1;
    advice = `🚨 พอร์ตโดน MARGIN CALL (ขาด MM ${deficit.toLocaleString('en-US')} ฿) แนะนำลดสถานะ ${largest?.product || 'S50'} อย่างน้อย ${trim} สัญญา เพื่อพ้นระดับ Call ทันที`;
  } else if (marginUsagePct > 65) {
    advice = `⚠️ Margin Usage ${marginUsagePct}% เริ่มตึงตัว ควรลดขนาดสัญญาให้ IM Utilization ต่ำกว่า 50% เพื่อรองรับความผันผวนเปิดกระโดดข้ามคืน`;
  } else {
    advice = `✓ พอร์ตปลอดภัยสูง: เงินสำรองคงเหลือ ${Math.max(0, newEquityThb - totalIm).toLocaleString('en-US')} ฿ ยังรองรับแรงกระแทกตามสมมติฐานได้โดยไม่โดน Margin Call`;
  }

  return {
    legs,
    totalPlThb,
    newEquityThb,
    totalIm,
    totalMm,
    totalFm,
    marginUsagePct,
    bufferToCallThb,
    bufferToForceThb,
    callTriggered,
    forceTriggered,
    advice,
  };
}

import { calculateStrategyPopPct } from './options-pricing.mjs';

/**
 * Compute expiration payoff profile for SET50 Options strategies (200 THB/point),
 * including Black-Scholes Probability of Profit (POP%).
 */
export function buildOptionsStrategyPayoff({ spotPrice = 900, legs = [], sigma = 0.18, dteDays = 30 }) {
  const multiplier = TFEX_PRODUCT_SPECS.OPT.multiplier;
  const validLegs = (legs || []).filter(
    leg => ['CALL', 'PUT'].includes(leg?.type)
      && ['BUY', 'SELL'].includes(leg?.action)
      && Number.isFinite(Number(leg?.strike))
      && Number.isFinite(Number(leg?.premium))
      && Number(leg?.premium) >= 0
      && (Number(leg?.qty) || 1) > 0
  ).map(leg => ({
    type: leg.type,
    action: leg.action,
    strike: Number(leg.strike),
    premium: Number(leg.premium),
    qty: Math.max(1, Math.floor(Number(leg.qty) || 1)),
    fromLiveChain: Boolean(leg.fromLiveChain),
  }));

  if (!validLegs.length) {
    return { legs: [], points: [], netPremiumPts: 0, netPremiumThb: 0, maxProfitThb: 0, maxLossThb: 0, breakevens: [] };
  }

  const strikes = validLegs.map(l => l.strike);
  const center = Number.isFinite(spotPrice) && spotPrice > 0 ? spotPrice : strikes[0];
  const minStrike = Math.max(100, Math.floor((Math.min(center, ...strikes) - 60) / 10) * 10);
  const maxStrike = Math.ceil((Math.max(center, ...strikes) + 60) / 10) * 10;

  let netCashflowPts = 0;
  for (const leg of validLegs) {
    const sign = leg.action === 'BUY' ? -1 : 1;
    netCashflowPts += sign * leg.premium * leg.qty;
  }

  const evalPayoffThb = s => {
    let pts = netCashflowPts;
    for (const leg of validLegs) {
      const intrinsic = leg.type === 'CALL' ? Math.max(0, s - leg.strike) : Math.max(0, leg.strike - s);
      const sign = leg.action === 'BUY' ? 1 : -1;
      pts += sign * intrinsic * leg.qty;
    }
    return Math.round(pts * multiplier);
  };

  const points = [];
  for (let s = minStrike; s <= maxStrike; s += 5) {
    points.push({ strike: s, payoffThb: evalPayoffThb(s) });
  }

  const payoffs = points.map(p => p.payoffThb);
  const minPayoff = Math.min(...payoffs);
  const maxPayoff = Math.max(...payoffs);

  // Detect unbounded upside/downside beyond tested wing
  const lowWingSlope = evalPayoffThb(minStrike - 10) - evalPayoffThb(minStrike);
  const highWingSlope = evalPayoffThb(maxStrike + 10) - evalPayoffThb(maxStrike);
  const unlimitedProfit = highWingSlope > 0 || lowWingSlope > 0;
  const unlimitedLoss = highWingSlope < 0 || lowWingSlope < 0;

  const breakevens = [];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1], b = points[i];
    if (a.payoffThb === 0) breakevens.push(a.strike);
    else if ((a.payoffThb < 0 && b.payoffThb > 0) || (a.payoffThb > 0 && b.payoffThb < 0)) {
      const ratio = Math.abs(a.payoffThb) / (Math.abs(a.payoffThb) + Math.abs(b.payoffThb));
      breakevens.push(Number((a.strike + ratio * (b.strike - a.strike)).toFixed(1)));
    }
  }

  const popPct = calculateStrategyPopPct({
    spotPrice: center,
    sigma,
    dteDays,
    breakevens,
    payoffAt: evalPayoffThb,
  });

  return {
    legs: validLegs,
    points,
    netPremiumPts: Number(netCashflowPts.toFixed(2)),
    netPremiumThb: Math.round(netCashflowPts * multiplier),
    maxProfitThb: unlimitedProfit ? null : maxPayoff,
    maxLossThb: unlimitedLoss ? null : minPayoff,
    unlimitedProfit,
    unlimitedLoss,
    breakevens: [...new Set(breakevens)],
    popPct,
    isCredit: netCashflowPts >= 0,
  };
}

/**
 * Construct option playbook legs anchored on live/theoretical chain rows (25-pt TFEX grid or dynamic).
 * Supports 7 institutional strategies including high-POP Credit Spreads & Iron Condor.
 */
export function buildPlaybookLegs(strategyId, chainRows = [], underlyingPrice = null) {
  const rows = Array.isArray(chainRows) ? [...chainRows].sort((a, b) => a.strike - b.strike) : [];
  const step = rows.length >= 2
    ? Math.max(10, Math.min(50, Math.abs(rows[1].strike - rows[0].strike) || 25))
    : 25;
  const atmStrike = rows.find(r => r.isAtm)?.strike
    ?? (Number.isFinite(underlyingPrice) && underlyingPrice > 0 ? Math.round(underlyingPrice / step) * step : 1000);

  const lookup = (strike, side) => {
    const row = rows.find(r => r.strike === strike);
    const val = side === 'CALL' ? row?.callPrice : row?.putPrice;
    const delta = side === 'CALL' ? row?.callDelta : row?.putDelta;
    if (Number.isFinite(val) && val >= 0) {
      return { price: val, delta: Number.isFinite(delta) ? delta : null, fromLiveChain: !row?.isTheoretical };
    }
    const dist = side === 'CALL' ? Math.max(0, atmStrike - strike) : Math.max(0, strike - atmStrike);
    const est = Number(Math.max(1.2, dist + Math.max(2.0, 14 - Math.abs(strike - atmStrike) * 0.25)).toFixed(1));
    return { price: est, delta: null, fromLiveChain: false };
  };

  const leg = (type, action, strike) => {
    const { price, delta, fromLiveChain } = lookup(strike, type);
    return { type, action, strike, premium: price, delta, qty: 1, fromLiveChain };
  };

  if (strategyId === 'bull-put-credit') {
    const shortK = atmStrike - step;
    const longK = atmStrike - step * 2;
    return {
      id: 'bull-put-credit',
      title: '🛡️ Bull Put Credit Spread',
      badge: 'Win Rate สูง · ฝั่งขึ้น/ไซด์เวย์',
      category: 'CREDIT',
      subtitle: `Sell Put ${shortK} + Buy Put ${longK} (รับพรีเมียมใต้แนวรับ)`,
      legs: [leg('PUT', 'SELL', shortK), leg('PUT', 'BUY', longK)],
    };
  }
  if (strategyId === 'bear-call-credit') {
    const shortK = atmStrike + step;
    const longK = atmStrike + step * 2;
    return {
      id: 'bear-call-credit',
      title: '🛡️ Bear Call Credit Spread',
      badge: 'Win Rate สูง · ฝั่งลง/ไซด์เวย์',
      category: 'CREDIT',
      subtitle: `Sell Call ${shortK} + Buy Call ${longK} (รับพรีเมียมเหนือแนวต้าน)`,
      legs: [leg('CALL', 'SELL', shortK), leg('CALL', 'BUY', longK)],
    };
  }
  if (strategyId === 'iron-condor') {
    const shortP = atmStrike - step;
    const longP = atmStrike - step * 2;
    const shortC = atmStrike + step;
    const longC = atmStrike + step * 2;
    return {
      id: 'iron-condor',
      title: '🦅 Iron Condor',
      badge: 'Win Rate สูง · กรอบไซด์เวย์',
      category: 'CREDIT',
      subtitle: `Sell ${shortP}P/${shortC}C · Buy ปีก ${longP}P/${longC}C`,
      legs: [
        leg('PUT', 'BUY', longP),
        leg('PUT', 'SELL', shortP),
        leg('CALL', 'SELL', shortC),
        leg('CALL', 'BUY', longC),
      ],
    };
  }
  if (strategyId === 'bull-call') {
    const longK = atmStrike;
    const shortK = atmStrike + step;
    return {
      id: 'bull-call',
      title: '🐂 Bull Call Debit Spread',
      badge: 'เก็งกำไรขาขึ้นคุมต้นทุน',
      category: 'DEBIT',
      subtitle: `Buy Call ${longK} + Sell Call ${shortK}`,
      legs: [leg('CALL', 'BUY', longK), leg('CALL', 'SELL', shortK)],
    };
  }
  if (strategyId === 'bear-put') {
    const longK = atmStrike;
    const shortK = atmStrike - step;
    return {
      id: 'bear-put',
      title: '🐻 Bear Put Debit Spread',
      badge: 'เก็งกำไรขาลงคุมความเสี่ยง',
      category: 'DEBIT',
      subtitle: `Buy Put ${longK} + Sell Put ${shortK}`,
      legs: [leg('PUT', 'BUY', longK), leg('PUT', 'SELL', shortK)],
    };
  }
  if (strategyId === 'long-straddle') {
    return {
      id: 'long-straddle',
      title: '⚡ Long Straddle',
      badge: 'ดักระเบิดข่าวแรง 2 ทิศทาง',
      category: 'DEBIT',
      subtitle: `Buy Call ${atmStrike} + Buy Put ${atmStrike}`,
      legs: [leg('CALL', 'BUY', atmStrike), leg('PUT', 'BUY', atmStrike)],
    };
  }
  if (strategyId === 'protective-put') {
    const putK = atmStrike - step;
    return {
      id: 'protective-put',
      title: '🛟 Protective Put',
      badge: 'ประกันพอร์ตหุ้นไทย',
      category: 'HEDGE',
      subtitle: `Buy Put ${putK} (กันตลาดลงแรง)`,
      legs: [leg('PUT', 'BUY', putK)],
    };
  }
  return null;
}

/**
 * Summarize a member's TFEX trade plans with optional live quote mark-to-market.
 */
export function summarizeTfexPlans(plans = [], quoteMap = {}) {
  let plannedCount = 0;
  let openCount = 0;
  let closedCount = 0;
  let winCount = 0;
  let lossCount = 0;
  let realizedPnlThb = 0;
  let unrealizedPnlThb = 0;
  let hasLiveMark = false;
  let lockedImThb = 0;

  let grossProfitThb = 0;
  let grossLossThb = 0;
  for (const plan of plans) {
    if (plan.status === 'planned') plannedCount += 1;
    else if (plan.status === 'open') {
      openCount += 1;
      const spec = getTfexSpec(plan.product || plan.symbol);
      lockedImThb += (plan.contracts || 1) * spec.im;
      const livePrice = quoteMap[plan.symbol]?.price ?? quoteMap[plan.symbol];
      if (Number.isFinite(livePrice) && livePrice > 0) {
        const mark = calculateTfexPlanPnl({
          product: plan.product,
          symbol: plan.symbol,
          side: plan.side,
          contracts: plan.contracts,
          entryPrice: plan.entryPrice ?? plan.entry_price,
          exitPrice: livePrice,
          includeFees: false,
        });
        if (mark) {
          unrealizedPnlThb += mark.netPnlThb;
          hasLiveMark = true;
        }
      }
    } else if (plan.status === 'closed') {
      closedCount += 1;
      const pnl = Number(plan.realizedPnlThb ?? plan.realized_pnl_thb ?? 0) || 0;
      realizedPnlThb += pnl;
      if (pnl > 0) {
        winCount += 1;
        grossProfitThb += pnl;
      } else if (pnl < 0) {
        lossCount += 1;
        grossLossThb += Math.abs(pnl);
      }
    }
  }

  const winRatePct = closedCount > 0 ? Number(((winCount / closedCount) * 100).toFixed(1)) : null;
  const profitFactor = grossLossThb > 0
    ? Number((grossProfitThb / grossLossThb).toFixed(2))
    : grossProfitThb > 0
      ? 9.99
      : null;
  const expectancyThb = closedCount > 0 ? Number((realizedPnlThb / closedCount).toFixed(0)) : null;

  return {
    plannedCount,
    openCount,
    closedCount,
    winCount,
    lossCount,
    winRatePct,
    profitFactor,
    expectancyThb,
    realizedPnlThb: Number(realizedPnlThb.toFixed(2)),
    unrealizedPnlThb: hasLiveMark ? Number(unrealizedPnlThb.toFixed(2)) : null,
    lockedImThb,
  };
}
