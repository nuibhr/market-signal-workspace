/**
 * NUGAOM Global Research Studio — Interactive Valuation Engine
 * Pure deterministic valuation models (DCF, Forward P/E, P/BV, PEG, DDM, EV/EBITDA, EV/Sales, P/NAV, SOTP)
 * + Bear/Base/Bull cases + 5×5 Sensitivity Matrix. Instant recalculation without calling AI.
 */

export const VALUATION_MODELS = Object.freeze([
  { id: 'DCF', label: 'DCF (Discounted Cash Flow)', bestFor: 'Tech / Telecom / Cash Generators' },
  { id: 'Forward P/E', label: 'Forward P/E Multiple', bestFor: 'Growth & Broad Market' },
  { id: 'P/BV', label: 'P/BV (Price to Book)', bestFor: 'Banks & Financials' },
  { id: 'PEG', label: 'PEG Ratio Valuation', bestFor: 'High-Growth Equities' },
  { id: 'DDM', label: 'DDM (Dividend Discount)', bestFor: 'Dividend / Utility / Bank' },
  { id: 'EV/EBITDA', label: 'EV / EBITDA Multiple', bestFor: 'Energy / Telecom / Industrials' },
  { id: 'EV/Sales', label: 'EV / Sales Multiple', bestFor: 'High-Growth SaaS / Hardware' },
  { id: 'P/NAV', label: 'P / NAV (Net Asset Value)', bestFor: 'REIT / Property / Holding' },
  { id: 'SOTP', label: 'SOTP (Sum-of-the-Parts)', bestFor: 'Conglomerates / Multi-Business' },
]);

const round2 = (v) => (Number.isFinite(v) ? Number(v.toFixed(2)) : null);

function computeCoreFairValue(instrument, model, inputs) {
  const price = instrument.quote.price;
  const m = instrument.metrics;
  const shares = Math.max(m.sharesOutstanding || 1_000_000_000, 1);
  const wacc = Math.max(0.03, (inputs.wacc ?? 9) / 100);
  const termG = Math.min(wacc - 0.015, Math.max(0.005, (inputs.terminalGrowth ?? 2.5) / 100));
  const revG = (inputs.revenueGrowth ?? 8) / 100;
  const epsG = (inputs.epsGrowth ?? 10) / 100;
  const years = Math.max(3, Math.min(10, Math.round(inputs.forecastYears ?? 5)));
  const targetMult = Math.max(0.2, inputs.targetMultiple ?? (m.forwardPe || 18));

  const latestAnnual = instrument.financials?.annual?.[instrument.financials.annual.length - 1];
  const fcfTotal = m.fcf ?? (latestAnnual?.netProfit ? latestAnnual.netProfit * 1_000_000 * 0.85 : price * shares * 0.04);
  const netDebt = (m.enterpriseValue != null && m.marketCap != null) ? m.enterpriseValue - m.marketCap : 0;

  if (model === 'DCF') {
    let pvFcf = 0;
    let cf = Math.max(fcfTotal, price * shares * 0.015);
    const marginBoost = inputs.profitMargin && latestAnnual?.netMargin
      ? Math.max(0.6, Math.min(1.4, inputs.profitMargin / Math.max(latestAnnual.netMargin, 1)))
      : 1;
    cf *= marginBoost;
    for (let t = 1; t <= years; t++) {
      cf *= 1 + revG;
      pvFcf += cf / Math.pow(1 + wacc, t);
    }
    const terminalValue = (cf * (1 + termG)) / (wacc - termG);
    const pvTerminal = terminalValue / Math.pow(1 + wacc, years);
    const equityValue = Math.max(0, pvFcf + pvTerminal - netDebt);
    return equityValue / shares;
  }

  if (model === 'Forward P/E') {
    const baseEps = m.eps || price / Math.max(m.pe || 15, 1);
    const nextEps = baseEps * (1 + epsG);
    return nextEps * targetMult;
  }

  if (model === 'P/BV') {
    const bvps = m.bookValuePerShare || (m.pbv ? price / m.pbv : price);
    const nextBvps = bvps * (1 + Math.max(0, (m.roe || 10) / 100) * 0.55);
    const mult = targetMult > 6 && m.pbv ? m.pbv * 1.05 : targetMult;
    return nextBvps * mult;
  }

  if (model === 'PEG') {
    const baseEps = m.eps || price / Math.max(m.pe || 15, 1);
    const fairPe = Math.max(6, Math.min(60, Math.max(inputs.epsGrowth ?? 10, 4) * 1.25));
    return baseEps * (1 + epsG) * fairPe;
  }

  if (model === 'DDM') {
    const dps = m.dividendPerShare || price * ((m.dividendYield || 2.5) / 100);
    const g = Math.min(wacc - 0.015, Math.max(0.01, termG));
    return (dps * (1 + g)) / (wacc - g);
  }

  if (model === 'EV/EBITDA') {
    const currentEvEbitda = m.evEbitda || 10;
    const ebitda = (m.enterpriseValue || m.marketCap) / currentEvEbitda;
    const nextEbitda = ebitda * (1 + revG);
    const mult = targetMult > 40 ? currentEvEbitda : targetMult;
    const targetEv = nextEbitda * mult;
    return Math.max(0, targetEv - netDebt) / shares;
  }

  if (model === 'EV/Sales') {
    const baseRev = latestAnnual?.revenue
      ? latestAnnual.revenue * (instrument.financials.unit.includes('Billion') ? 1_000_000_000 : 1_000_000)
      : (m.marketCap || price * shares) * 0.25;
    const nextRev = baseRev * (1 + revG);
    const impliedEvSales = (m.enterpriseValue || m.marketCap) / Math.max(baseRev, 1);
    const mult = targetMult > 20 ? impliedEvSales : targetMult;
    return Math.max(0, nextRev * mult - netDebt) / shares;
  }

  if (model === 'P/NAV') {
    const navPerShare = m.bookValuePerShare || (m.pbv ? price / m.pbv : price) * 1.12;
    const discountMult = Math.max(0.5, Math.min(1.4, targetMult > 3 ? 0.92 : targetMult));
    return navPerShare * discountMult;
  }

  // SOTP (Sum-of-the-Parts): Weighted by business segments
  const segments = instrument.profile?.segments || [{ name: 'Core', pct: 100 }];
  const baseEps = m.eps || price / Math.max(m.pe || 15, 1);
  let sumValue = 0;
  segments.forEach((seg, idx) => {
    const segWeight = (seg.pct || 25) / 100;
    const segPremium = idx === 0 ? 1.12 : idx === 1 ? 1.0 : 0.85;
    sumValue += baseEps * (1 + epsG) * segWeight * targetMult * segPremium;
  });
  return sumValue;
}

export function calculateValuation(instrument, model, rawInputs = {}) {
  const defaults = instrument.valuationDefaults || {};
  const inputs = {
    revenueGrowth: rawInputs.revenueGrowth ?? defaults.revenueGrowth ?? 8,
    epsGrowth: rawInputs.epsGrowth ?? defaults.epsGrowth ?? 10,
    profitMargin: rawInputs.profitMargin ?? defaults.profitMargin ?? 15,
    wacc: rawInputs.wacc ?? defaults.wacc ?? 9,
    terminalGrowth: rawInputs.terminalGrowth ?? defaults.terminalGrowth ?? 2.5,
    targetMultiple: rawInputs.targetMultiple ?? defaults.targetMultiple ?? (instrument.metrics.forwardPe || 15),
    forecastYears: rawInputs.forecastYears ?? defaults.forecastYears ?? 5,
    marginOfSafety: rawInputs.marginOfSafety ?? defaults.marginOfSafety ?? 15,
  };

  const activeModel = model || defaults.recommendedModel || 'DCF';
  const currentPrice = instrument.quote.price;

  const baseFair = computeCoreFairValue(instrument, activeModel, inputs);
  const bearFair = computeCoreFairValue(instrument, activeModel, {
    ...inputs,
    revenueGrowth: inputs.revenueGrowth - 3,
    epsGrowth: inputs.epsGrowth - 3.5,
    wacc: inputs.wacc + 1.0,
    targetMultiple: inputs.targetMultiple * 0.84,
  });
  const bullFair = computeCoreFairValue(instrument, activeModel, {
    ...inputs,
    revenueGrowth: inputs.revenueGrowth + 3,
    epsGrowth: inputs.epsGrowth + 3.5,
    wacc: Math.max(4, inputs.wacc - 0.8),
    targetMultiple: inputs.targetMultiple * 1.16,
  });

  const fairValue = round2(Math.max(0.01, baseFair));
  const bearCase = round2(Math.max(0.01, Math.min(bearFair, fairValue * 0.92)));
  const bullCase = round2(Math.max(fairValue * 1.08, bullFair));
  const upsidePct = round2(((fairValue - currentPrice) / currentPrice) * 100);
  const marginOfSafetyPrice = round2(fairValue * (1 - (inputs.marginOfSafety || 0) / 100));

  // Build 5x5 Sensitivity Matrix
  const isDiscountModel = activeModel === 'DCF' || activeModel === 'DDM';
  const rowAxisLabel = isDiscountModel ? 'WACC / Discount (%)' : 'Target Multiple (x)';
  const colAxisLabel = isDiscountModel ? 'Terminal Growth (%)' : 'Growth Rate (%)';

  const rowValues = isDiscountModel
    ? [-1.0, -0.5, 0, 0.5, 1.0].map((d) => round2(Math.max(4, inputs.wacc + d)))
    : [0.85, 0.925, 1.0, 1.075, 1.15].map((m) => round2(inputs.targetMultiple * m));

  const colValues = isDiscountModel
    ? [-1.0, -0.5, 0, 0.5, 1.0].map((d) => round2(Math.max(0.5, inputs.terminalGrowth + d)))
    : [-4, -2, 0, 2, 4].map((d) => round2((activeModel === 'EV/EBITDA' || activeModel === 'EV/Sales' ? inputs.revenueGrowth : inputs.epsGrowth) + d));

  const matrix = rowValues.map((rv) =>
    colValues.map((cv) => {
      const override = isDiscountModel
        ? { ...inputs, wacc: rv, terminalGrowth: Math.min(rv - 1.5, cv) }
        : {
            ...inputs,
            targetMultiple: rv,
            epsGrowth: cv,
            revenueGrowth: cv,
          };
      const val = round2(Math.max(0.01, computeCoreFairValue(instrument, activeModel, override)));
      const up = round2(((val - currentPrice) / currentPrice) * 100);
      return { row: rv, col: cv, fairValue: val, upsidePct: up };
    })
  );

  return {
    model: activeModel,
    recommendedModel: defaults.recommendedModel || 'DCF',
    currency: instrument.currency,
    currentPrice,
    fairValue,
    upsidePct,
    marginOfSafetyPct: inputs.marginOfSafety,
    marginOfSafetyPrice,
    bearCase,
    baseCase: fairValue,
    bullCase,
    inputs,
    sensitivity: {
      rowAxisLabel,
      colAxisLabel,
      rowValues,
      colValues,
      matrix,
    },
  };
}
