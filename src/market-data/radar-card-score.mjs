// Normalizes Thai/DR screener rows and Radar items into a unified 16-point card model
// with tight structural SL and 1.5R / 2.5R targets without fabricating missing metrics.

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

export function buildRadarCardView(row, market = 'thai') {
  if (!row) return null;

  const isRadarItem = Boolean(row.scored);
  if (isRadarItem) {
    const s = row.scored;
    const price = num(row.currentPrice ?? row.currentDrPrice ?? row.price);
    const changePct = num(row.changePct ?? row.changePercent) ?? 0;
    const entry = num(s.entry);
    const sl = num(s.sl);
    const tp1 = num(s.tp1);
    const tp2 = num(s.tp2);
    const riskReward = num(s.riskReward) ?? (entry && sl && tp1 && entry > sl ? Number(((tp1 - entry) / (entry - sl)).toFixed(2)) : null);
    const stopPercent = entry && sl && entry > 0 ? Number((((entry - sl) / entry) * 100).toFixed(1)) : null;
    const inBuyZone = Boolean(price && entry && sl && price <= entry * 1.015 && price >= sl);

    return {
      symbol: row.symbol,
      name: row.name || row.symbol,
      sector: row.sector || null,
      section: row.section || (market === 'dr' ? 'DR80' : 'SET'),
      market,
      price,
      changePercent: changePct,
      priceDay: row.dataAsOf || row.priceDay || null,
      totalScore: Math.max(0, Math.min(16, Math.round(Number(s.totalScore || 0)))),
      emaScore: Number(s.emaScore || 0),
      camScore: Number(s.camScore || 0),
      rsiScore: Number(s.rsiScore || 0),
      macdScore: Number(s.macdScore || 0),
      emaAligned: Boolean(s.emaAligned),
      rsi: num(s.rsi),
      rvol: num(row.rvol),
      pe: num(row.pe),
      dividendPercent: num(row.dividendPercent),
      rsExcess: num(row.rs?.excessReturnPercent),
      stage: row.stage ?? (s.emaAligned ? 2 : null),
      templatePass: Boolean(row.templatePass ?? s.emaAligned),
      smc: row.smc || null,
      criteria: Array.isArray(row.criteria) ? row.criteria : [],
      entry,
      sl,
      tp1,
      tp2,
      riskReward,
      stopPercent,
      inBuyZone,
      reason: String(s.reason || 'Camarilla + Trend').split(' | ')[0],
      preview: Boolean(row.preview),
      status: row.status || 'available',
    };
  }

  const price = num(row.price);
  const changePct = num(row.changePercent) ?? 0;
  const plan = row.plan || null;
  const entry = num(plan?.entry);
  const sl = num(plan?.stopLoss);
  const tp1 = num(plan?.minimumTarget);
  const risk = entry && sl && entry > sl ? entry - sl : null;
  const tp2 = num(plan?.target2) ?? (entry && risk ? Number((entry + risk * 2.5).toFixed(2)) : null);
  const riskReward = num(plan?.targetR1) ?? (risk && tp1 ? Number(((tp1 - entry) / risk).toFixed(2)) : null);
  const stopPercent = num(plan?.stopPercent) ?? (entry && sl && entry > 0 ? Number((((entry - sl) / entry) * 100).toFixed(1)) : null);
  const inBuyZone = Boolean(price && entry && sl && price <= entry * 1.015 && price >= sl);

  // Derive 4-pillar sub-scores from real screening indicators (0..16 total).
  const templateScore = num(row.score);
  const emaScore = row.templatePass ? 3 : row.stage === 2 ? 2 : templateScore >= 4 ? 1 : 0;
  const distToEntry = price && entry && entry > 0 ? Math.abs(price - entry) / entry : null;
  const camScore = inBuyZone ? 4 : distToEntry !== null && distToEntry <= 0.03 ? 3 : plan ? 2 : 0;
  const rsi = num(row.rsi);
  const rsiScore = rsi !== null ? (rsi >= 45 && rsi <= 68 ? 3 : rsi >= 35 && rsi < 45 ? 2 : rsi > 68 && rsi <= 75 ? 1 : 0) : 0;
  const rvol = num(row.rvol);
  const rsOut = Boolean(row.rs?.outperforming);
  const smcHit = Boolean(row.smc?.obRetest || row.smc?.fvgRetest || row.smc?.recentBos || row.smc?.recentChoch || row.smc?.sweep);
  const macdScore = Math.min(3, (rvol !== null && rvol >= 1.3 ? 1 : 0) + (rsOut ? 1 : 0) + (smcHit ? 1 : 0));
  const bonusScore = Math.min(3, (row.stage === 2 ? 1 : 0) + (smcHit ? 1 : 0) + (templateScore !== null && templateScore >= 7 ? 1 : 0));
  const totalScore = row.preview
    ? 0
    : Math.max(0, Math.min(16, emaScore + camScore + rsiScore + macdScore + bonusScore));

  let reason = 'แผนเฝ้าดูโครงสร้าง';
  if (row.smc?.primarySetup) reason = `SMC ${row.smc.primarySetup}`;
  else if (row.templatePass) reason = 'Stage 2 · EMA เรียงตัวขึ้น';
  else if (row.volumeBreakout) reason = 'Volume Surge จ่อเบรก';
  else if (row.pullback) reason = 'ย่อรับแนวรับ EMA';
  else if (row.stage === 2) reason = 'โครงสร้างขาขึ้น Stage 2';

  return {
    symbol: row.symbol,
    name: row.name || row.symbol,
    sector: row.sector || null,
    section: row.section || (market === 'dr' ? 'DR80' : 'SET'),
    market,
    price,
    changePercent: changePct,
    priceDay: row.priceDay || null,
    totalScore,
    emaScore,
    camScore,
    rsiScore,
    macdScore,
    emaAligned: Boolean(row.templatePass || row.stage === 2),
    rsi,
    rvol,
    pe: num(row.pe),
    dividendPercent: num(row.dividendPercent),
    rsExcess: num(row.rs?.excessReturnPercent),
    stage: row.stage ?? null,
    templatePass: Boolean(row.templatePass),
    smc: row.smc || null,
    criteria: Array.isArray(row.criteria) ? row.criteria : [],
    entry,
    sl,
    tp1,
    tp2,
    riskReward,
    stopPercent,
    inBuyZone,
    reason,
    preview: Boolean(row.preview),
    status: row.status || 'available',
  };
}
