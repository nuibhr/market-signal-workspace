/**
 * NUGAOM Research Score Engine (0–100)
 * Transparent, deterministic multi-pillar scoring with sector adjustments and honest data coverage.
 * IMPORTANT: Score represents analytical quality/strength snapshot — NOT win rate or guaranteed return.
 */

const clamp = (v, min = 0, max = 100) => Math.max(min, Math.min(max, Math.round(v)));

const SECTOR_WEIGHTS = Object.freeze({
  default: { fundamental: 0.3, technical: 0.25, valuation: 0.2, growth: 0.15, sentiment: 0.1 },
  tech: { fundamental: 0.28, technical: 0.25, valuation: 0.17, growth: 0.2, sentiment: 0.1 },
  bank: { fundamental: 0.32, technical: 0.22, valuation: 0.26, growth: 0.1, sentiment: 0.1 },
  energy: { fundamental: 0.3, technical: 0.24, valuation: 0.26, growth: 0.1, sentiment: 0.1 },
  telecom: { fundamental: 0.32, technical: 0.23, valuation: 0.22, growth: 0.13, sentiment: 0.1 },
  etf: { fundamental: 0.25, technical: 0.3, valuation: 0.2, growth: 0.15, sentiment: 0.1 },
});

export function gradeForScore(score) {
  if (score >= 80) return { label: 'Strong Quality', tone: 'strong', color: '#10B981' };
  if (score >= 65) return { label: 'Positive', tone: 'positive', color: '#2563EB' };
  if (score >= 50) return { label: 'Neutral', tone: 'neutral', color: '#D97706' };
  if (score >= 35) return { label: 'Weak', tone: 'weak', color: '#EA580C' };
  return { label: 'High Risk', tone: 'risk', color: '#EF4444' };
}

export function calculateResearchScore(instrument, technicalAnalysis = null, valuationResult = null) {
  const m = instrument?.metrics || {};
  const sectorKey = instrument?.sectorModel || 'default';
  const weights = SECTOR_WEIGHTS[sectorKey] || SECTOR_WEIGHTS.default;

  const missingFields = [];
  const checkField = (key, label) => {
    const ok = m[key] != null && Number.isFinite(m[key]);
    if (!ok) missingFields.push(label);
    return ok;
  };

  const trackedFields = [
    ['pe', 'P/E'],
    ['forwardPe', 'Forward P/E'],
    ['pbv', 'P/BV'],
    ['roe', 'ROE'],
    ['roic', 'ROIC'],
    ['revenueGrowth', 'Revenue Growth'],
    ['epsGrowth', 'EPS Growth'],
    ['fcf', 'Free Cash Flow'],
    ['debtToEquity', 'Debt/Equity'],
    ['evEbitda', 'EV/EBITDA'],
  ];
  let presentCount = 0;
  for (const [k, label] of trackedFields) {
    if (checkField(k, label)) presentCount += 1;
  }
  const dataCoveragePct = Math.round((presentCount / trackedFields.length) * 100);

  // 1. Fundamental Quality (0-100)
  let fundScore = 55;
  const fundReasons = [];
  if (m.roe != null) {
    if (m.roe >= 25) { fundScore += 22; fundReasons.push(`ROE สูงมาก (${m.roe}%)`); }
    else if (m.roe >= 14) { fundScore += 14; fundReasons.push(`ROE แข็งแกร่ง (${m.roe}%)`); }
    else if (m.roe >= 8) { fundScore += 6; fundReasons.push(`ROE ระดับมาตรฐาน (${m.roe}%)`); }
    else { fundScore -= 8; fundReasons.push(`ROE ต่ำ (${m.roe}%)`); }
  }
  if (m.roic != null) {
    if (m.roic >= 20) { fundScore += 15; fundReasons.push(`ROIC ดีเยี่ยม (${m.roic}%)`); }
    else if (m.roic >= 10) { fundScore += 8; fundReasons.push(`ROIC ผ่านเกณฑ์ (${m.roic}%)`); }
  }
  if (m.debtToEquity != null) {
    if (m.debtToEquity <= 0.5) { fundScore += 10; fundReasons.push(`หนี้สินต่ำ (D/E ${m.debtToEquity}x)`); }
    else if (m.debtToEquity > 2.0) { fundScore -= 12; fundReasons.push(`ภาระหนี้สูง (D/E ${m.debtToEquity}x)`); }
  }
  if (m.fcf != null && m.fcf > 0) {
    fundScore += 6;
    fundReasons.push('กระแสเงินสดอิสระเป็นบวก');
  }
  fundScore = clamp(fundScore);

  // 2. Technical Strength (0-100)
  let techScore = 52;
  const techReasons = [];
  if (technicalAnalysis?.ready) {
    if (technicalAnalysis.trend === 'Strong Uptrend') { techScore += 26; techReasons.push('แนวโน้มขาขึ้นแข็งแกร่ง (ราคา > EMA20 > EMA50)'); }
    else if (technicalAnalysis.trend === 'Mild Uptrend') { techScore += 14; techReasons.push('แนวโน้มขาขึ้นระยะกลาง'); }
    else if (technicalAnalysis.trend === 'Downtrend') { techScore -= 20; techReasons.push('แนวโน้มขาลงต่ำกว่าค่าเฉลี่ยหลัก'); }
    const rsi = technicalAnalysis.snapshot?.rsi14;
    if (rsi != null) {
      if (rsi >= 50 && rsi <= 68) { techScore += 12; techReasons.push(`โมเมนตัม RSI สมดุล (${rsi})`); }
      else if (rsi > 72) { techScore += 4; techReasons.push(`RSI เข้าเขต Overbought (${rsi})`); }
      else if (rsi < 35) { techScore -= 10; techReasons.push(`RSI อ่อนแรง (${rsi})`); }
    }
    if (technicalAnalysis.volRatio >= 1.2) { techScore += 6; techReasons.push(`Volume ยืนยัน (${technicalAnalysis.volRatio}x)`); }
  } else {
    const ret3m = instrument?.performance?.['3M'] ?? 0;
    techScore = clamp(55 + ret3m * 0.9);
    techReasons.push(`อ้างอิงโมเมนตัมราคา 3 เดือน (${ret3m >= 0 ? '+' : ''}${ret3m}%)`);
  }
  techScore = clamp(techScore);

  // 3. Valuation Attractiveness (0-100)
  let valScore = 54;
  const valReasons = [];
  if (valuationResult && Number.isFinite(valuationResult.upsidePct)) {
    if (valuationResult.upsidePct >= 20) { valScore = 86; valReasons.push(`Upside จากโมเดล ${valuationResult.model} สูง (+${valuationResult.upsidePct.toFixed(1)}%)`); }
    else if (valuationResult.upsidePct >= 8) { valScore = 72; valReasons.push(`ราคาต่ำกว่า Fair Value (+${valuationResult.upsidePct.toFixed(1)}%)`); }
    else if (valuationResult.upsidePct >= -5) { valScore = 58; valReasons.push(`ราคาใกล้เคียง Fair Value (${valuationResult.upsidePct.toFixed(1)}%)`); }
    else if (valuationResult.upsidePct >= -18) { valScore = 40; valReasons.push(`ราคาสูงกว่า Fair Value (${valuationResult.upsidePct.toFixed(1)}%)`); }
    else { valScore = 26; valReasons.push(`Valuation ตึงตัว (${valuationResult.upsidePct.toFixed(1)}%)`); }
  } else {
    if (sectorKey === 'bank' && m.pbv != null) {
      valScore = m.pbv <= 0.8 ? 82 : m.pbv <= 1.1 ? 68 : 48;
      valReasons.push(`ธนาคาร P/BV ${m.pbv}x`);
    } else if (m.forwardPe != null) {
      if (m.forwardPe <= 12) { valScore = 82; valReasons.push(`Forward P/E ต่ำ (${m.forwardPe}x)`); }
      else if (m.forwardPe <= 22) { valScore = 70; valReasons.push(`Forward P/E เหมาะสม (${m.forwardPe}x)`); }
      else if (m.forwardPe <= 35) { valScore = 55; valReasons.push(`Forward P/E พรีเมียม (${m.forwardPe}x)`); }
      else { valScore = 34; valReasons.push(`Forward P/E สูง (${m.forwardPe}x)`); }
    }
  }
  if (m.dividendYield != null && m.dividendYield >= 4) {
    valScore = clamp(valScore + 8);
    valReasons.push(`ปันผลสูง (${m.dividendYield}%)`);
  }

  // 4. Growth Potential (0-100)
  let growthScore = 50;
  const growthReasons = [];
  if (m.revenueGrowth != null) {
    if (m.revenueGrowth >= 20) { growthScore += 22; growthReasons.push(`รายได้โตสูง (+${m.revenueGrowth}%)`); }
    else if (m.revenueGrowth >= 10) { growthScore += 14; growthReasons.push(`รายได้โตสองหลัก (+${m.revenueGrowth}%)`); }
    else if (m.revenueGrowth >= 4) { growthScore += 6; growthReasons.push(`รายได้โตมั่นคง (+${m.revenueGrowth}%)`); }
    else { growthScore -= 6; growthReasons.push(`รายได้เติบโตช้า (${m.revenueGrowth}%)`); }
  }
  if (m.epsGrowth != null) {
    if (m.epsGrowth >= 20) { growthScore += 22; growthReasons.push(`EPS โตโดดเด่น (+${m.epsGrowth}%)`); }
    else if (m.epsGrowth >= 10) { growthScore += 14; growthReasons.push(`EPS เติบโตดี (+${m.epsGrowth}%)`); }
    else if (m.epsGrowth < 0) { growthScore -= 12; growthReasons.push(`EPS ชะลอตัว (${m.epsGrowth}%)`); }
  }
  growthScore = clamp(growthScore);

  // 5. Sentiment & Risk (0-100)
  let sentScore = 60;
  const sentReasons = [];
  const news = instrument?.news || [];
  const posNews = news.filter((n) => n.sentiment === 'Positive').length;
  const negNews = news.filter((n) => n.sentiment === 'Negative').length;
  sentScore += (posNews - negNews) * 10;
  if (posNews > negNews) sentReasons.push(`ข่าวเชิงบวกมากกว่า (${posNews} บวก / ${negNews} ลบ)`);
  else if (negNews > posNews) sentReasons.push(`มีประเด็นข่าวต้องระวัง (${negNews} ลบ)`);
  else sentReasons.push('Sentiment ข่าวอยู่ในระดับกลาง');

  if (m.beta != null) {
    if (m.beta <= 1.0) { sentScore += 8; sentReasons.push(`ความผันผวนต่ำกว่าตลาด (Beta ${m.beta})`); }
    else if (m.beta >= 1.45) { sentScore -= 10; sentReasons.push(`ความผันผวนสูงกว่าตลาด (Beta ${m.beta})`); }
  }
  sentScore = clamp(sentScore);

  const overallScore = clamp(
    fundScore * weights.fundamental +
      techScore * weights.technical +
      valScore * weights.valuation +
      growthScore * weights.growth +
      sentScore * weights.sentiment
  );

  return {
    overallScore,
    grade: gradeForScore(overallScore),
    sectorModel: sectorKey,
    dataCoveragePct,
    missingFields,
    disclaimer:
      'NUGAOM Research Score เป็นคะแนนเชิงวิเคราะห์ตามหลักเกณฑ์พื้นฐาน เทคนิค มูลค่า และการเติบโต ไม่ใช่ Win Rate หรือการรับประกันว่าหุ้นจะปรับตัวขึ้น',
    pillars: [
      { id: 'fundamental', label: 'Fundamental Quality', weightPct: Math.round(weights.fundamental * 100), score: fundScore, reasons: fundReasons },
      { id: 'technical', label: 'Technical Strength', weightPct: Math.round(weights.technical * 100), score: techScore, reasons: techReasons },
      { id: 'valuation', label: 'Valuation Attractiveness', weightPct: Math.round(weights.valuation * 100), score: valScore, reasons: valReasons },
      { id: 'growth', label: 'Growth Potential', weightPct: Math.round(weights.growth * 100), score: growthScore, reasons: growthReasons },
      { id: 'sentiment', label: 'Sentiment & Risk', weightPct: Math.round(weights.sentiment * 100), score: sentScore, reasons: sentReasons },
    ],
  };
}
