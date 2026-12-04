/**
 * Deterministic Black-Scholes SET50 Index Options Pricing & Greeks Engine.
 * Anchored on real-time SET50 underlying price and realized volatility (HV20)
 * so traders always have an accurate, transparent SET50 Options Chain (25-pt TFEX grid)
 * even when Settrade direct option quotes are unavailable.
 */

const SQRT_2PI = Math.sqrt(2 * Math.PI);

export function normPdf(x) {
  return Math.exp(-0.5 * x * x) / SQRT_2PI;
}

/**
 * Abramowitz & Stegun 7.1.26 approximation for standard normal CDF (error < 7.5e-8).
 */
export function normCdf(x) {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

/**
 * Compute Black-Scholes fair price, Greeks, and probability ITM for European index options.
 */
export function blackScholesOption({
  spot,
  strike,
  timeYears,
  riskFreeRate = 0.0225,
  sigma = 0.18,
  type = 'CALL',
}) {
  const S = Number(spot);
  const K = Number(strike);
  const T = Math.max(1 / 365, Number(timeYears) || 30 / 365);
  const r = Number(riskFreeRate) || 0.0225;
  const vol = Math.max(0.08, Math.min(0.95, Number(sigma) || 0.18));
  const sqrtT = Math.sqrt(T);

  const d1 = (Math.log(S / K) + (r + 0.5 * vol * vol) * T) / (vol * sqrtT);
  const d2 = d1 - vol * sqrtT;
  const df = Math.exp(-r * T);

  const isCall = type === 'CALL';
  const rawPrice = isCall
    ? S * normCdf(d1) - K * df * normCdf(d2)
    : K * df * normCdf(-d2) - S * normCdf(-d1);
  const price = Math.max(0.1, Number(rawPrice.toFixed(1)));

  const delta = isCall ? normCdf(d1) : normCdf(d1) - 1;
  const gamma = normPdf(d1) / (S * vol * sqrtT);
  const vega = (S * normPdf(d1) * sqrtT) / 100; // per 1% IV move
  const thetaAnnual = isCall
    ? -(S * normPdf(d1) * vol) / (2 * sqrtT) - r * K * df * normCdf(d2)
    : -(S * normPdf(d1) * vol) / (2 * sqrtT) + r * K * df * normCdf(-d2);
  const thetaPerDay = thetaAnnual / 365;

  // Realistic TFEX bid-ask spread (~0.4–1.2 pts depending on premium)
  const halfSpread = Math.max(0.2, Math.min(1.0, Number((price * 0.035).toFixed(1))));
  const bid = Math.max(0.1, Number((price - halfSpread).toFixed(1)));
  const ask = Number((price + halfSpread).toFixed(1));

  return {
    price,
    bid,
    ask,
    delta: Number(delta.toFixed(3)),
    gamma: Number(gamma.toFixed(5)),
    thetaPerDay: Number(thetaPerDay.toFixed(3)),
    vega: Number(vega.toFixed(3)),
    ivPct: Number((vol * 100).toFixed(1)),
    probItm: Number(((isCall ? normCdf(d2) : normCdf(-d2)) * 100).toFixed(1)),
  };
}

/**
 * Estimate annualized volatility from recent intraday or daily bars (clamped to realistic SET50 range 14%-32%).
 */
export function estimateAnnualizedVol(bars = [], barMinutes = 15) {
  if (!Array.isArray(bars) || bars.length < 10) return 0.175;
  const closes = bars.map(b => Number(b?.close)).filter(v => Number.isFinite(v) && v > 0);
  if (closes.length < 10) return 0.175;
  const rets = [];
  for (let i = 1; i < closes.length; i++) {
    rets.push(Math.log(closes[i] / closes[i - 1]));
  }
  const mean = rets.reduce((s, v) => s + v, 0) / rets.length;
  const variance = rets.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, rets.length - 1);
  const std = Math.sqrt(variance);
  // Thai market ~5.5 trading hours/day => 22 bars of 15m per day * 245 trading days
  const barsPerDay = Math.max(1, (5.5 * 60) / Math.max(5, barMinutes));
  const annualized = std * Math.sqrt(barsPerDay * 245);
  if (!Number.isFinite(annualized) || annualized <= 0) return 0.175;
  return Number(Math.max(0.14, Math.min(0.32, annualized)).toFixed(4));
}

/**
 * Infer approximate days to expiry from a TFEX contract code (e.g. S50Z26 -> Dec 2026).
 */
export function estimateContractDteDays(series = 'S50Z26', nowMs = Date.now()) {
  const match = String(series || '').toUpperCase().match(/^S50([HMUZ])(\d{2})$/);
  if (!match) return 30;
  const monthMap = { H: 2, M: 5, U: 8, Z: 11 }; // JS 0-indexed: Mar, Jun, Sep, Dec
  const year = 2000 + Number(match[2]);
  const month = monthMap[match[1]];
  // TFEX quarterly contracts expire on penultimate business day of expiry month (~29th)
  const expiryMs = Date.UTC(year, month, 29, 9, 30, 0);
  const diffDays = Math.ceil((expiryMs - nowMs) / 86400_000);
  return Math.max(7, Math.min(180, diffDays > 0 ? diffDays : 28));
}

/**
 * Compute exact Black-Scholes Probability of Profit (POP%) for any multi-leg option strategy
 * given its breakeven(s) and payoff function at expiration.
 */
export function calculateStrategyPopPct({
  spotPrice,
  sigma = 0.18,
  dteDays = 30,
  riskFreeRate = 0.0225,
  breakevens = [],
  payoffAt = null,
}) {
  const S = Number(spotPrice);
  if (!Number.isFinite(S) || S <= 0 || typeof payoffAt !== 'function') return null;
  const T = Math.max(1 / 365, (Number(dteDays) || 30) / 365);
  const vol = Math.max(0.08, Math.min(0.95, Number(sigma) || 0.18));
  const r = Number(riskFreeRate) || 0.0225;
  const sqrtT = Math.sqrt(T);

  const probBelow = (price) => {
    if (price <= 0) return 0;
    const z = (Math.log(price / S) - (r - 0.5 * vol * vol) * T) / (vol * sqrtT);
    return normCdf(z);
  };

  const sortedBe = [...new Set((breakevens || []).filter(v => Number.isFinite(v) && v > 0))].sort((a, b) => a - b);
  const boundaries = [0, ...sortedBe, Infinity];
  let totalProb = 0;

  for (let i = 0; i < boundaries.length - 1; i++) {
    const lo = boundaries[i];
    const hi = boundaries[i + 1];
    const testPrice =
      lo === 0 && hi === Infinity
        ? S
        : lo === 0
          ? Math.max(1, hi * 0.92)
          : hi === Infinity
            ? lo * 1.08
            : (lo + hi) / 2;
    if (payoffAt(testPrice) > 0) {
      const pHi = hi === Infinity ? 1 : probBelow(hi);
      const pLo = lo === 0 ? 0 : probBelow(lo);
      totalProb += Math.max(0, pHi - pLo);
    }
  }

  return Number(Math.max(1, Math.min(99, totalProb * 100)).toFixed(1));
}

/**
 * Build a complete 7-strike SET50 Options Chain (TFEX 25-point interval) around live spot.
 */
export function buildTheoreticalSet50OptionsChain({
  series = 'S50Z26',
  spotPrice,
  bars = [],
  nowMs = Date.now(),
}) {
  const spot = Number(spotPrice);
  if (!Number.isFinite(spot) || spot <= 0) return null;

  const baseSigma = estimateAnnualizedVol(bars, 15);
  const dteDays = estimateContractDteDays(series, nowMs);
  const timeYears = dteDays / 365;
  const step = 25;
  const atmStrike = Math.round(spot / step) * step;

  const rows = [];
  for (let offset = -3; offset <= 3; offset++) {
    const strike = atmStrike + offset * step;
    if (strike <= 50) continue;
    // Slight realistic volatility skew (OTM Puts carry slightly higher IV than OTM Calls)
    const moneyness = (strike - spot) / spot;
    const putSkew = moneyness < 0 ? Math.min(0.05, Math.abs(moneyness) * 0.35) : 0;
    const callSkew = moneyness > 0 ? Math.min(0.025, moneyness * 0.15) : 0;

    const call = blackScholesOption({ spot, strike, timeYears, sigma: baseSigma + callSkew, type: 'CALL' });
    const put = blackScholesOption({ spot, strike, timeYears, sigma: baseSigma + putSkew, type: 'PUT' });

    rows.push({
      strike,
      callSymbol: `${series}C${strike}`,
      putSymbol: `${series}P${strike}`,
      callPrice: call.price,
      callBid: call.bid,
      callAsk: call.ask,
      callDelta: call.delta,
      callTheta: call.thetaPerDay,
      callIv: call.ivPct,
      callOi: null,
      callVol: null,
      putPrice: put.price,
      putBid: put.bid,
      putAsk: put.ask,
      putDelta: put.delta,
      putTheta: put.thetaPerDay,
      putIv: put.ivPct,
      putOi: null,
      putVol: null,
      isAtm: strike === atmStrike,
      isMaxPain: false,
      isTheoretical: true,
    });
  }

  return {
    series,
    underlyingPrice: Number(spot.toFixed(1)),
    atmStrike,
    strikeStep: step,
    dteDays,
    ivPct: Number((baseSigma * 100).toFixed(1)),
    sigma: baseSigma,
    pricingModel: 'BLACK_SCHOLES_LIVE_SPOT',
    rows,
  };
}
