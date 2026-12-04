// Shared persistent portfolio/sizing profile and lot-aware 2R position sizing.

export const SIZING_PROFILE_KEY = 'nugaom_sizing_profile_v1';

export const DEFAULT_SIZING_PROFILE = Object.freeze({
  mode: 'risk', // 'risk' | 'budget'
  portfolioThb: 100000,
  riskPct: 1.0,
  budgetThb: 20000,
  portfolioUsd: 10000,
});

export function readSizingProfile(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  try {
    const raw = storage?.getItem?.(SIZING_PROFILE_KEY);
    if (!raw) return { ...DEFAULT_SIZING_PROFILE };
    const parsed = JSON.parse(raw);
    return {
      mode: parsed?.mode === 'budget' ? 'budget' : 'risk',
      portfolioThb: Number.isFinite(Number(parsed?.portfolioThb)) && Number(parsed.portfolioThb) >= 1000
        ? Number(parsed.portfolioThb)
        : DEFAULT_SIZING_PROFILE.portfolioThb,
      riskPct: Number.isFinite(Number(parsed?.riskPct)) && Number(parsed.riskPct) >= 0.25 && Number(parsed.riskPct) <= 10
        ? Number(parsed.riskPct)
        : DEFAULT_SIZING_PROFILE.riskPct,
      budgetThb: Number.isFinite(Number(parsed?.budgetThb)) && Number(parsed.budgetThb) >= 500
        ? Number(parsed.budgetThb)
        : DEFAULT_SIZING_PROFILE.budgetThb,
      portfolioUsd: Number.isFinite(Number(parsed?.portfolioUsd)) && Number(parsed.portfolioUsd) >= 100
        ? Number(parsed.portfolioUsd)
        : DEFAULT_SIZING_PROFILE.portfolioUsd,
    };
  } catch {
    return { ...DEFAULT_SIZING_PROFILE };
  }
}

export function saveSizingProfile(patch = {}, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  const next = { ...readSizingProfile(storage), ...patch };
  try {
    storage?.setItem?.(SIZING_PROFILE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function snapThaiTickPrice(price) {
  if (!Number.isFinite(price) || price <= 0) return 0;
  let tick = 0.01;
  if (price >= 400) tick = 2;
  else if (price >= 200) tick = 1;
  else if (price >= 100) tick = 0.5;
  else if (price >= 25) tick = 0.25;
  else if (price >= 10) tick = 0.1;
  else if (price >= 5) tick = 0.05;
  else if (price >= 2) tick = 0.02;
  return Number((Math.round(price / tick) * tick).toFixed(2));
}

export function computeLotAwareSizing({
  market = 'thai',
  entry,
  stopLoss,
  mode = 'risk',
  portfolioThb = 100000,
  riskPct = 1.0,
  budgetThb = 20000,
  portfolioUsd = 10000,
  fxRate = 34.5,
} = {}) {
  const lotStep = market === 'dr' ? 1 : market === 'us' ? 0.0001 : 100;
  const unitLabel = market === 'dr' ? 'หน่วย' : 'หุ้น';
  const rawEntry = Math.max(0.01, Number(entry) || 1);
  const safeEntry = market === 'thai' ? snapThaiTickPrice(rawEntry) : Number(rawEntry.toFixed(2));
  const rawStop = Math.min(safeEntry - 0.01, Number(stopLoss) || safeEntry * 0.94);
  const safeStop = market === 'thai' ? Math.min(safeEntry - 0.01, snapThaiTickPrice(rawStop)) : Number(rawStop.toFixed(2));
  const riskPerUnit = Math.max(0.01, safeEntry - safeStop);
  const slPct = (riskPerUnit / safeEntry) * 100;
  const tp1 = market === 'thai' ? snapThaiTickPrice(safeEntry + riskPerUnit * 1.5) : Number((safeEntry + riskPerUnit * 1.5).toFixed(2));
  const tp2 = market === 'thai' ? snapThaiTickPrice(safeEntry + riskPerUnit * 2.5) : Number((safeEntry + riskPerUnit * 2.5).toFixed(2));

  let units = 0;
  let capitalThb = 0;
  let riskThb = 0;
  let tp1Thb = 0;
  let tp2Thb = 0;

  if (market === 'us') {
    const safeFx = Math.max(1, Number(fxRate) || 34.5);
    if (mode === 'budget') {
      const budgetUsd = Math.max(10, Number(budgetThb) || 0) / safeFx;
      units = Number((budgetUsd / safeEntry).toFixed(4));
      capitalThb = units * safeEntry * safeFx;
      riskThb = units * riskPerUnit * safeFx;
      tp1Thb = units * (tp1 - safeEntry) * safeFx;
      tp2Thb = units * (tp2 - safeEntry) * safeFx;
    } else {
      const maxRiskUsd = (Math.max(100, Number(portfolioUsd) || 10000) * Math.max(0.25, Number(riskPct) || 1)) / 100;
      units = Math.max(0.01, Number((maxRiskUsd / riskPerUnit).toFixed(2)));
      capitalThb = units * safeEntry * safeFx;
      riskThb = units * riskPerUnit * safeFx;
      tp1Thb = units * (tp1 - safeEntry) * safeFx;
      tp2Thb = units * (tp2 - safeEntry) * safeFx;
    }
  } else {
    if (mode === 'budget') {
      const rawUnits = Math.floor(Math.max(0, Number(budgetThb) || 0) / safeEntry);
      units = Math.max(0, Math.floor(rawUnits / lotStep) * lotStep);
    } else {
      const riskBudget = (Math.max(1000, Number(portfolioThb) || 0) * Math.max(0.25, Number(riskPct) || 1)) / 100;
      const byRisk = Math.floor(riskBudget / riskPerUnit);
      const byCap = Math.floor(Math.max(1000, Number(portfolioThb) || 0) / safeEntry);
      units = Math.max(0, Math.floor(Math.min(byRisk, byCap) / lotStep) * lotStep);
    }
    capitalThb = units * safeEntry;
    riskThb = units * riskPerUnit;
    tp1Thb = units * (tp1 - safeEntry);
    tp2Thb = units * (tp2 - safeEntry);
  }

  let lotWarning = null;
  if (market === 'thai' && units === 0) {
    const minCapital = Math.round(100 * safeEntry);
    const minRisk = Math.round(100 * riskPerUnit);
    lotWarning = `100 หุ้นใช้เงินขั้นต่ำ ฿${minCapital.toLocaleString('th-TH')} (เสี่ยง 1R ฿${minRisk.toLocaleString('th-TH')}) — เกินงบที่ตั้งไว้ ลองเทียบ DR หรือปรับงบ/ความเสี่ยง`;
  } else if (market === 'dr' && units === 0) {
    lotWarning = `งบปัจจุบันยังไม่พอซื้อขั้นต่ำ 1 หน่วย (฿${safeEntry.toFixed(2)})`;
  }

  const splitUnits1 = market === 'thai' ? Math.floor((units / 2) / 100) * 100 : Number((units / 2).toFixed(market === 'dr' ? 0 : 2));
  const splitUnits2 = Math.max(0, Number((units - splitUnits1).toFixed(market === 'us' ? 4 : 0)));
  const splitPrice2 = market === 'thai'
    ? snapThaiTickPrice(safeStop + riskPerUnit * 0.45)
    : Number((safeStop + riskPerUnit * 0.45).toFixed(2));

  return {
    lotStep,
    unitLabel,
    safeEntry,
    safeStop,
    riskPerUnit,
    slPct,
    tp1,
    tp2,
    units,
    capitalThb,
    riskThb,
    tp1Thb,
    tp2Thb,
    lotWarning,
    splitPlan: units >= (market === 'thai' ? 200 : market === 'dr' ? 2 : 0.02)
      ? {
          tranche1Units: splitUnits1,
          tranche1Price: safeEntry,
          tranche2Units: splitUnits2,
          tranche2Price: splitPrice2,
        }
      : null,
  };
}
