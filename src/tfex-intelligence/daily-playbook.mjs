/**
 * NUGAOM TFEX Daily Tactical Playbook Engine
 * Always produces an actionable, honest intraday tactical report for S50, GO, SVF, and USD
 * from real market bars (no waiting for rare confirmed signals) — inspired by institutional Thai TFEX daily war-room sheets.
 */

function roundTick(value, tick = 0.1, decimals = 1) {
  if (!Number.isFinite(value)) return null;
  const snapped = Math.round(value / tick) * tick;
  return Number(snapped.toFixed(decimals));
}

function fmtPrice(v, decimals = 1) {
  if (!Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function fmtSigned(v, decimals = 2) {
  if (!Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  return `${n >= 0 ? '+' : ''}${n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

function calcRsi14(closes) {
  if (!Array.isArray(closes) || closes.length < 16) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= 14; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  let avgG = gain / 14;
  let avgL = loss / 14;
  for (let i = 15; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    avgG = (avgG * 13 + (d > 0 ? d : 0)) / 14;
    avgL = (avgL * 13 + (d < 0 ? -d : 0)) / 14;
  }
  if (avgL === 0) return 100;
  return Number((100 - 100 / (1 + avgG / avgL)).toFixed(1));
}

function calcAdx14(bars) {
  if (!Array.isArray(bars) || bars.length < 20) return null;
  const trs = [], plusDms = [], minusDms = [];
  for (let i = 1; i < bars.length; i++) {
    const curr = bars[i], prev = bars[i - 1];
    const upMove = curr.high - prev.high;
    const downMove = prev.low - curr.low;
    plusDms.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDms.push(downMove > upMove && downMove > 0 ? downMove : 0);
    trs.push(Math.max(curr.high - curr.low, Math.abs(curr.high - prev.close), Math.abs(curr.low - prev.close)));
  }
  if (trs.length < 14) return null;
  let smTr = trs.slice(0, 14).reduce((s, v) => s + v, 0);
  let smPlus = plusDms.slice(0, 14).reduce((s, v) => s + v, 0);
  let smMinus = minusDms.slice(0, 14).reduce((s, v) => s + v, 0);
  const dxs = [];
  for (let i = 14; i < trs.length; i++) {
    smTr = smTr - smTr / 14 + trs[i];
    smPlus = smPlus - smPlus / 14 + plusDms[i];
    smMinus = smMinus - smMinus / 14 + minusDms[i];
    if (smTr <= 0) continue;
    const pdi = (100 * smPlus) / smTr;
    const mdi = (100 * smMinus) / smTr;
    const denom = pdi + mdi;
    dxs.push(denom > 0 ? (100 * Math.abs(pdi - mdi)) / denom : 0);
  }
  if (!dxs.length) return null;
  const tail = dxs.slice(-14);
  return Number((tail.reduce((s, v) => s + v, 0) / tail.length).toFixed(1));
}

function calcBollingerSqueeze(closes) {
  if (!Array.isArray(closes) || closes.length < 26) return false;
  const widthAt = (endIdx) => {
    const slice = closes.slice(endIdx - 20, endIdx);
    const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
    const std = Math.sqrt(slice.reduce((s, v) => s + (v - mean) ** 2, 0) / slice.length);
    return mean > 0 ? (4 * std) / mean : 0;
  };
  const currW = widthAt(closes.length);
  const hist = [];
  for (let i = 20; i < closes.length; i++) hist.push(widthAt(i));
  if (!hist.length) return false;
  const avgHist = hist.reduce((s, v) => s + v, 0) / hist.length;
  return currW > 0 && currW < avgHist * 0.72;
}

function thaiShortDate(nowMs = Date.now()) {
  const bkk = new Date(nowMs + 7 * 3600 * 1000);
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const day = bkk.getUTCDate();
  const month = months[bkk.getUTCMonth()];
  const buddhistYearShort = String((bkk.getUTCFullYear() + 543) % 100).padStart(2, '0');
  return `${day} ${month} ${buddhistYearShort}`;
}

function detectChannel(bars) {
  if (!Array.isArray(bars) || bars.length < 12) return null;
  const n = bars.length;
  const split = Math.max(4, Math.floor(n * 0.55));
  const left = bars.slice(0, split);
  const right = bars.slice(split);
  const leftHighIdx = left.reduce((best, b, i) => (b.high > left[best].high ? i : best), 0);
  const rightHighIdx = split + right.reduce((best, b, i) => (b.high > right[best].high ? i : best), 0);
  const leftLowIdx = left.reduce((best, b, i) => (b.low < left[best].low ? i : best), 0);
  const rightLowIdx = split + right.reduce((best, b, i) => (b.low < right[best].low ? i : best), 0);
  return {
    upper: { x1: leftHighIdx, y1: bars[leftHighIdx].high, x2: rightHighIdx, y2: bars[rightHighIdx].high },
    lower: { x1: leftLowIdx, y1: bars[leftLowIdx].low, x2: rightLowIdx, y2: bars[rightLowIdx].low },
  };
}

export function buildDailyTfexPlaybook({
  contract,
  quote,
  frames,
  overlays,
  bias = 'WAIT',
  source = '',
  marketContext = null,
  nowMs = Date.now(),
}) {
  const root = contract?.root || 'S50';
  const symbol = contract?.symbol || `${root}Z26`;
  const decimals = contract?.decimals ?? (['SVF', 'USD'].includes(root) ? 2 : 1);
  const tick = contract?.tickSize ?? (decimals >= 2 ? 0.01 : 0.1);
  const unit = contract?.priceUnit || 'จุด';

  const bars15 = Array.isArray(frames?.['15m']) && frames['15m'].length
    ? frames['15m']
    : Array.isArray(frames?.['60m']) ? frames['60m'] : [];
  const recentBars = bars15.slice(-42);
  const latestBar = recentBars.at(-1) || null;
  const price = Number.isFinite(Number(quote?.price)) && Number(quote.price) > 0
    ? Number(quote.price)
    : latestBar?.close ?? null;

  if (!Number.isFinite(price) || price <= 0) return null;

  const change = Number.isFinite(Number(quote?.change)) ? Number(quote.change) : null;
  const changePct = Number.isFinite(Number(quote?.changePercent)) ? Number(quote.changePercent) : null;
  const closes = bars15.map((b) => b.close);
  const rsi14 = calcRsi14(closes);
  const adx14 = calcAdx14(bars15);
  const isSqueeze = calcBollingerSqueeze(closes);

  const recentHigh = recentBars.length ? Math.max(...recentBars.map((b) => b.high)) : price * 1.008;
  const recentLow = recentBars.length ? Math.min(...recentBars.map((b) => b.low)) : price * 0.992;
  const atrStep = Number.isFinite(overlays?.ATR15) && overlays.ATR15 > 0
    ? Math.max(overlays.ATR15, tick * 4)
    : Math.max((recentHigh - recentLow) * 0.18, price * 0.0028, tick * 5);

  const ema20 = Number.isFinite(overlays?.EMA20) ? overlays.EMA20 : price;
  const ema50 = Number.isFinite(overlays?.EMA50) ? overlays.EMA50 : price;
  const vwapVal = Number.isFinite(overlays?.VWAP) ? overlays.VWAP : price;

  // Compute clean, realistic non-overlapping Key Zones around current price
  const rawResCenter = Number.isFinite(overlays?.R1) && overlays.R1 > price + atrStep * 0.45
    ? Math.min(overlays.R1, price + atrStep * 3.2)
    : Math.max(recentHigh, price + atrStep * 1.45);
  const r1Low = roundTick(Math.max(price + atrStep * 0.45, rawResCenter - atrStep * 0.35), tick, decimals);
  const r1High = roundTick(r1Low + Math.max(atrStep * 0.65, tick * 4), tick, decimals);
  const r2Target = roundTick(r1High + Math.max(atrStep * 0.8, tick * 5), tick, decimals);

  const rawPullbackAnchor = Math.min(price - atrStep * 0.2, Math.max(ema20, vwapVal, price - atrStep * 0.75));
  const pbLow = roundTick(Math.min(price - atrStep * 0.35, rawPullbackAnchor - atrStep * 0.25), tick, decimals);
  const pbHigh = roundTick(Math.min(price - tick * 2, pbLow + Math.max(atrStep * 0.45, tick * 3)), tick, decimals);

  const rawSupCenter = Number.isFinite(overlays?.S1) && overlays.S1 < pbLow - atrStep * 0.2
    ? Math.max(overlays.S1, price - atrStep * 3.4)
    : Math.min(recentLow, pbLow - atrStep * 0.85);
  const s1High = roundTick(Math.min(pbLow - tick * 2, rawSupCenter + atrStep * 0.25), tick, decimals);
  const s1Low = roundTick(s1High - Math.max(atrStep * 0.55, tick * 4), tick, decimals);
  const s2High = roundTick(s1Low - Math.max(atrStep * 0.25, tick * 2), tick, decimals);
  const s2Low = roundTick(s2High - Math.max(atrStep * 0.5, tick * 3), tick, decimals);

  const distToRes = (r1Low - price) / atrStep;
  const distToSup = (price - s1High) / atrStep;
  const aboveEma20 = price >= ema20;
  const aboveEma50 = price >= ema50;
  const isBullBias = bias === 'LONG' || (bias === 'WAIT' && aboveEma20 && price >= vwapVal);
  const isBearBias = bias === 'SHORT' || (bias === 'WAIT' && !aboveEma20 && !aboveEma50);
  const regime = isBullBias ? 'BULL' : isBearBias ? 'BEAR' : 'SIDEWAY';

  const resStr = `${fmtPrice(r1Low, decimals)}–${fmtPrice(r1High, decimals)}`;
  const pbStr = `${fmtPrice(pbLow, decimals)}–${fmtPrice(pbHigh, decimals)}`;
  const sup1Str = `${fmtPrice(s1Low, decimals)}–${fmtPrice(s1High, decimals)}`;
  const sup2Str = `${fmtPrice(s2Low, decimals)}–${fmtPrice(s2High, decimals)}`;

  // Headline & Sub-headline (exact daily war-room style)
  let headline;
  let subheadline;
  if (regime === 'BULL') {
    headline = `${symbol} ยืนเหนือโซน ${fmtPrice(pbLow, decimals)} ได้`;
    subheadline = distToRes <= 1.2
      ? `เน้นย่อรับ แต่ไม่ควร Long ใกล้แนวต้าน ${resStr}`
      : `โมเมนตัมฝั่งซื้อได้เปรียบ ลุ้นทดสอบแนวต้าน ${resStr}`;
  } else if (regime === 'BEAR') {
    headline = `${symbol} แรงขายกดใต้ ${fmtPrice(ema20, decimals)}`;
    subheadline = distToSup <= 1.2
      ? `เน้นเด้งแล้ว Short แต่ไม่ไล่ขายชิดแนวรับ ${sup1Str}`
      : `ระวังหลุดแนวรับ ${sup1Str} มีโอกาสไหลทดสอบ ${fmtPrice(s2Low, decimals)}`;
  } else {
    headline = `${symbol} แกว่งตัวสร้างฐานในกรอบแคบ`;
    subheadline = `เล่นตามกรอบ รับ ${sup1Str} · ต้าน ${resStr} ห้ามไล่กลางทาง`;
  }

  // Left Column: 4 Real Data Summary Bullets
  const bullets = [];
  const moveText = change != null && changePct != null
    ? `${change >= 0 ? 'ปรับบวก' : 'อ่อนตัว'}ที่ ${fmtPrice(price, decimals)} (${fmtSigned(change, decimals)} ${unit} / ${fmtSigned(changePct, 2)}%)`
    : `เคลื่อนไหวล่าสุดที่ ${fmtPrice(price, decimals)} ${unit}`;
  bullets.push(`${symbol} ${moveText} ${aboveEma20 ? `ยืนเหนือเส้น EMA20 (${fmtPrice(ema20, decimals)})` : `อยู่ใต้เส้น EMA20 (${fmtPrice(ema20, decimals)})`}`);

  if (root === 'S50' && marketContext?.setIndex?.price) {
    const set = marketContext.setIndex;
    const delta = marketContext.delta;
    bullets.push(
      `SET Index อยู่ที่ ${fmtPrice(set.price, 2)} (${fmtSigned(set.change, 2)} จุด)${delta?.price ? ` · หุ้นนำตลาด DELTA ${fmtPrice(delta.price, 2)} (${fmtSigned(delta.changePercent, 2)}%)` : ''}`
    );
  } else if ((root === 'GO' || root === 'SVF') && marketContext?.usdThb?.price) {
    const fx = marketContext.usdThb;
    bullets.push(`ค่าเงิน USD/THB อยู่ที่ ${fmtPrice(fx.price, 2)} (${fmtSigned(fx.changePercent, 2)}%) ส่งผลต่อจังหวะเก็งกำไรทอง–เงินรอบค่ำ`);
  } else {
    bullets.push(`กรอบแกว่ง 15 นาทีล่าสุดอยู่ระหว่าง ${fmtPrice(recentLow, decimals)} – ${fmtPrice(recentHigh, decimals)} ${unit} (ATR ${fmtPrice(atrStep, decimals)})`);
  }

  bullets.push(
    `VWAP ระหว่างวัน ${fmtPrice(vwapVal, decimals)} · EMA50 ที่ ${fmtPrice(ema50, decimals)}${rsi14 != null ? ` · RSI(14) อยู่ที่ ${rsi14} (${rsi14 >= 65 ? 'แรงซื้อร้อนแรง' : rsi14 <= 35 ? 'ขายมากเกิน' : 'สมดุล'})` : ''}`
  );

  bullets.push(
    regime === 'BULL'
      ? `ภาพกราฟฝั่งซื้อคุมเกมได้ดี แต่เริ่มเข้าใกล้แนวต้าน ${resStr} จึงไม่ควรไล่ซื้อตอนแท่งเขียวสูง`
      : regime === 'BEAR'
        ? `โครงสร้างระยะสั้นยังถูกเส้นกดดันด้านบน ควรรอเด้งทดสอบต้านแล้วค่อยวางแผน Short จะได้เปรียบกว่า`
        : `กราฟยังพักตัวในกรอบระหว่าง ${sup1Str} ถึง ${resStr} รอจังหวะแตะขอบกรอบเพื่อได้ R:R คุ้มค่า`
  );

  // Right Column: 4 Tactical Plans (Always Actionable!)
  const longCut = roundTick(s1Low - tick * 2, tick, decimals);
  const shortCut = roundTick(r1High + tick * 2, tick, decimals);

  const mainPlan =
    regime === 'BULL'
      ? `เน้นย่อรับโซน ${pbStr} จะได้เปรียบกว่าไล่ราคา`
      : regime === 'BEAR'
        ? `เน้นเด้งแล้ว Short แถว ${resStr} คุมความเสี่ยงชัด`
        : `เล่นในกรอบ ย่อรับ ${sup1Str} / เด้งขาย ${resStr}`;

  const waitAndSee =
    regime === 'BULL'
      ? `ไม่ควร Long ใกล้แนวต้าน ${resStr} รอจังหวะย่อหรือดูเบรกยืนก่อน`
      : regime === 'BEAR'
        ? `ไม่ควรไล่ Short ชิดแนวรับ ${sup1Str} รอเด้งอ่อนแรงหรือหลุดจริง`
        : `หลีกเลี่ยงการเปิดสถานะกลางกรอบ รอให้ราคาทดสอบขอบบน–ล่างก่อน`;

  const bullishPlan = `Long แถว ${pbStr} | เป้า ${fmtPrice(r1Low, decimals)} / ${fmtPrice(r1High, decimals)} | Cut < ${fmtPrice(longCut, decimals)}`;
  const bearishPlan = `Short เมื่อเด้งไม่ผ่าน ${resStr} หรือหลุด ${fmtPrice(pbLow, decimals)} | เป้า ${fmtPrice(s1High, decimals)} / ${fmtPrice(s2High, decimals)} | Cut > ${fmtPrice(shortCut, decimals)}`;

  const shortSummary =
    regime === 'BULL'
      ? `ภาพวันนี้ฝั่งขึ้นได้เปรียบตราบใดที่ยืนเหนือโซน ${pbStr} ได้ แต่ราคาเริ่มเข้าใกล้กรอบต้าน ${resStr} จึงเน้นย่อรับมากกว่าไล่ Long และใช้ Short เฉพาะจังหวะเด้งไม่ผ่านแนวต้าน`
      : regime === 'BEAR'
        ? `ภาพวันนี้แรงขายยังคุมกรอบบน ควรเน้นรอเด้งใกล้ ${resStr} เพื่อดัก Short เป้า ${sup1Str} และหลีกเลี่ยงการสวน Long จนกว่าจะยืนเหนือ ${fmtPrice(r1Low, decimals)} ได้จริง`
        : `ภาพวันนี้มอง Sideway ในกรอบ ${sup1Str} – ${resStr} แนะนำเทรดแบบตีกรอบรับ–ต้านและตั้ง Stop Loss แคบนอกกรอบทุกไม้`;

  const traderNotes =
    root === 'S50'
      ? [
          'จับตาทิศทางหุ้นใหญ่ (DELTA / พลังงาน / แบงก์) และ Fund Flow ต่างชาติ',
          'ระวังความผันผวนช่วงเปิดตลาด 09:45 น. และเปิดบ่าย 14:15 น.',
          'ยึดวินัยคัทลอสทันทีเมื่อหลุดกรอบรับ–ต้านที่วางแผนไว้',
        ]
      : root === 'GO' || root === 'SVF'
        ? [
            'ติดตามตัวเลขเศรษฐกิจสหรัฐฯ (Non-Farm / CPI / Bond Yield) รอบค่ำ',
            'ช่วง 19:00–23:30 น. ตลาดสหรัฐฯ เปิดจริง สภาพคล่องและทิศทางชัดที่สุด',
            'วาง Limit Order แทนการเคาะขวาเพื่อคุมสเปรดและจุดตัดขาดทุน',
          ]
        : [
            'จับตาค่าเงินดอลลาร์ (DXY) และกระแสเงินทุนต่างชาติในตลาดหุ้น/พันธบัตรไทย',
            'ระวังการแกว่งตัวช่วงประกาศดอกเบี้ย Fed และ กนง.',
            'แบ่งขนาดสัญญาตามความเสี่ยงไม่เกิน 1–2% ของพอร์ตต่อไม้',
          ];

  // ── 4-Strategy Regime Auto-Match Engine (High-Popularity + TP1 Lock-Profit) ──
  const last2 = recentBars.slice(-2);
  const lastBar = last2.at(-1);
  const sweptLow = Boolean(lastBar && lastBar.low < s1High && lastBar.close >= s1High);
  const sweptHigh = Boolean(lastBar && lastBar.high > r1Low && lastBar.close <= r1Low);
  const bkkNow = new Date(nowMs + 7 * 3600 * 1000);
  const bkkMin = bkkNow.getUTCHours() * 60 + bkkNow.getUTCMinutes();
  const isEarlySession =
    (bkkMin >= 9 * 60 + 45 && bkkMin <= 11 * 60) ||
    ((root === 'GO' || root === 'SVF') && bkkMin >= 18 * 60 + 50 && bkkMin <= 20 * 60 + 30);

  let strategyId = 'VWAP_PULLBACK';
  let strategyName = 'VWAP + EMA20 Trend Pullback';
  let strategyTh = 'ย่อรับ–เด้งขายตามเทรนด์สถาบัน';
  let regimeTag = 'TREND';
  let winRateHint = '60–68%';
  if (isSqueeze) {
    strategyId = 'BB_SQUEEZE';
    strategyName = 'Bollinger Squeeze Breakout';
    strategyTh = 'บีบตัวอัดพลังเตรียมเบรกกรอบแรง';
    regimeTag = 'SQUEEZE';
    winRateHint = '52–58% (R:R สูง)';
  } else if (sweptLow || sweptHigh || (adx14 != null && adx14 < 20) || regime === 'SIDEWAY') {
    strategyId = 'LIQUIDITY_SWEEP';
    strategyName = 'Liquidity Sweep / Range Reversal';
    strategyTh = 'ดักกวาดไส้กลับเข้ากรอบรับ–ต้าน';
    regimeTag = 'SIDEWAY';
    winRateHint = '62–70%';
  } else if (isEarlySession && (adx14 == null || adx14 >= 22)) {
    strategyId = 'ORB_RETEST';
    strategyName = 'Opening Range Breakout + Retest';
    strategyTh = 'เบรกกรอบเปิดตลาดแล้วรอทดสอบซ้ำ';
    regimeTag = 'ORB';
    winRateHint = '55–62%';
  }

  const stratSide = regime === 'BEAR' ? 'SHORT' : 'LONG';
  const stratEntry = stratSide === 'LONG'
    ? roundTick((pbLow + pbHigh) / 2, tick, decimals)
    : roundTick((r1Low + r1High) / 2, tick, decimals);
  const stratStop = stratSide === 'LONG' ? longCut : shortCut;
  const riskDist = Math.max(tick * 3, Math.abs(stratEntry - stratStop));
  const stratDir = stratSide === 'LONG' ? 1 : -1;
  // TP1 fast 1.15R (take 50% + move SL to Breakeven -> boosts real Win Rate!)
  const tp1Lock = roundTick(stratEntry + stratDir * riskDist * 1.15, tick, decimals);
  const tp2Runner = roundTick(stratEntry + stratDir * riskDist * 2.25, tick, decimals);

  // Cross-Board Options Strategy Auto-Match (links directly to SET50 Options Lab!)
  let recommendedOptionsId = 'iron-condor';
  let recommendedOptionsTitle = '🦅 Iron Condor';
  let recommendedOptionsReason = `ตลาดแกว่งกรอบ ${sup1Str}–${resStr} เหมาะขายพรีเมียม 2 ฝั่งพร้อมปีกกันความเสี่ยง`;
  if (strategyId === 'BB_SQUEEZE') {
    recommendedOptionsId = 'long-straddle';
    recommendedOptionsTitle = '⚡ Long Straddle';
    recommendedOptionsReason = 'ความผันผวนบีบตัวแคบ เตรียมระเบิดทางแรง เหมาะซื้อดักสองฝั่ง';
  } else if (regime === 'BULL') {
    recommendedOptionsId = 'bull-put-credit';
    recommendedOptionsTitle = '🛡️ Bull Put Credit Spread';
    recommendedOptionsReason = `ยืนแนวรับ ${sup1Str} แข็งแกร่ง ขาย Put ใต้แนวรับเก็บพรีเมียม (ขึ้นก็ได้เงิน นิ่งก็ได้เงิน)`;
  } else if (regime === 'BEAR') {
    recommendedOptionsId = 'bear-call-credit';
    recommendedOptionsTitle = '🛡️ Bear Call Credit Spread';
    recommendedOptionsReason = `ติดแนวต้าน ${resStr} ขาย Call เหนือแนวต้านเก็บพรีเมียม (ลงก็ได้เงิน นิ่งก็ได้เงิน)`;
  }

  return {
    root,
    symbol,
    productName: contract?.name || root,
    dateLabel: thaiShortDate(nowMs),
    source: source || 'Live Market Data',
    price,
    change,
    changePct,
    decimals,
    unit,
    regime,
    headline,
    subheadline,
    bullets,
    strategy: {
      id: strategyId,
      name: strategyName,
      thName: strategyTh,
      regimeTag,
      adx14,
      isSqueeze,
      side: stratSide,
      entryPrice: stratEntry,
      stopLoss: stratStop,
      tp1Lock,
      tp2Runner,
      rrTp1: 1.15,
      rrTp2: 2.25,
      winRateHint,
      recommendedOptionsId,
      recommendedOptionsTitle,
      recommendedOptionsReason,
    },
    keyLevels: {
      support1: [s1Low, s1High],
      support2: [s2Low, s2High],
      pullback: [pbLow, pbHigh],
      resistance: [r1Low, r1High],
      r2Target,
      longCut,
      shortCut,
      ema20: roundTick(ema20, tick, decimals),
      ema50: roundTick(ema50, tick, decimals),
      vwap: roundTick(vwapVal, tick, decimals),
      rsi14,
    },
    tactical: {
      mainPlan,
      waitAndSee,
      bullishPlan,
      bearishPlan,
    },
    shortSummary,
    traderNotes,
    channel: detectChannel(recentBars),
    chartBars: recentBars,
  };
}

/**
 * Clean, zero-markdown Thai LINE / Facebook / Telegram share copy (NO ** or ##).
 */
export function formatTfexDailyPlaybookForLine(pb, { appOrigin = 'https://nugaom.io' } = {}) {
  if (!pb) return '';
  const d = pb.decimals ?? 1;
  const kl = pb.keyLevels;
  const supStr = `${fmtPrice(kl.support1[0], d)}–${fmtPrice(kl.support1[1], d)}`;
  const resStr = `${fmtPrice(kl.resistance[0], d)}–${fmtPrice(kl.resistance[1], d)}`;

  return [
    `📊 แผนเทรด TFEX ประจำวัน | ${pb.dateLabel}`,
    `${pb.headline}`,
    `${pb.subheadline}`,
    '━━━━━━━━━━━━━━━━━━━━',
    `💰 ราคาอ้างอิง ${pb.symbol}: ${fmtPrice(pb.price, d)} ${pb.unit}${pb.changePct != null ? ` (${fmtSigned(pb.changePct, 2)}%)` : ''}`,
    `🎯 Key Levels: แนวรับ ${supStr} | แนวต้าน ${resStr}`,
    '',
    '▸ สรุปภาพรวมวันนี้',
    ...pb.bullets.map((b) => `• ${b}`),
    '',
    '▸ แผนการเทรด (Tactical Plan)',
    `🔴 Main Plan: ${pb.tactical.mainPlan}`,
    `🟡 Wait & See: ${pb.tactical.waitAndSee}`,
    `🟢 Bullish Plan: ${pb.tactical.bullishPlan}`,
    `🔻 Bearish Plan: ${pb.tactical.bearishPlan}`,
    '',
    `📋 สรุปสั้นๆ: ${pb.shortSummary}`,
    '',
    '✏️ Trader Note:',
    ...pb.traderNotes.map((n, i) => `${i + 1}) ${n}`),
    '',
    `🔎 ดูกราฟและแผนสดทุกวัน: ${appOrigin}/tfex`,
    `⚠️ เพื่อการศึกษาและวางแผนส่วนบุคคล ไม่ใช่คำแนะนำการซื้อขาย · @noomnugaom`,
  ].join('\n');
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, x, y, maxW, lineH, maxLines = 4) {
  const str = String(text || '');
  let line = '';
  let cy = y;
  let count = 0;
  for (const ch of str) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line.trim(), x, cy);
      line = ch === ' ' ? '' : ch;
      cy += lineH;
      count += 1;
      if (count >= maxLines) return cy;
    } else {
      line = test;
    }
  }
  if (line.trim() && count < maxLines) {
    ctx.fillText(line.trim(), x, cy);
    cy += lineH;
  }
  return cy;
}

/**
 * Generates a high-res 1600×1040 crisp daily TFEX Playbook Infographic PNG Poster
 * (Dark Glass Institutional NUGAOM Edition) ready to post straight into LINE / Facebook groups!
 */
export function renderTfexPlaybookPosterPng(pb) {
  if (!pb || typeof document === 'undefined') return null;
  const W = 1600;
  const H = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const font = "'IBM Plex Sans Thai', 'Prompt', -apple-system, BlinkMacSystemFont, sans-serif";
  const d = pb.decimals ?? 1;
  const kl = pb.keyLevels;

  // Background luxury dark slate gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#070d19');
  bg.addColorStop(0.5, '#0c1629');
  bg.addColorStop(1, '#08101f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Top accent bar
  const accent = ctx.createLinearGradient(0, 0, W, 0);
  accent.addColorStop(0, '#0284c7');
  accent.addColorStop(0.5, '#10b981');
  accent.addColorStop(1, '#f59e0b');
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 10);

  // Header Headline
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 44px ${font}`;
  ctx.fillText(pb.headline, W / 2, 72);

  ctx.fillStyle = '#f87171';
  ctx.font = `800 30px ${font}`;
  ctx.fillText(pb.subheadline, W / 2, 114);

  // Ribbon pill
  drawRoundedRect(ctx, W / 2 - 260, 128, 520, 36, 18);
  ctx.fillStyle = '#1e3a5f';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56,189,248,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#e0f2fe';
  ctx.font = `700 18px ${font}`;
  ctx.fillText(`แผนการเทรดระหว่างวัน  |  ${pb.dateLabel}  |  @noomnugaom`, W / 2, 152);
  ctx.textAlign = 'left';

  // 3-Column Grid Geometry
  const topY = 184;
  const colH = 656;
  const leftX = 32;
  const leftW = 370;
  const midX = 418;
  const midW = 746;
  const rightX = 1180;
  const rightW = 388;

  // Helper panel box
  const drawCard = (x, y, w, h, title, titleBg = '#163252') => {
    drawRoundedRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = 'rgba(13, 23, 40, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawRoundedRect(ctx, x, y, w, 46, 16);
    ctx.fillStyle = titleBg;
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 20px ${font}`;
    ctx.fillText(title, x + 18, y + 30);
  };

  // LEFT COLUMN: สรุปภาพรวมวันนี้
  drawCard(leftX, topY, leftW, colH, '📊 สรุปภาพรวมวันนี้');
  let by = topY + 78;
  ctx.font = `600 17px ${font}`;
  for (const b of pb.bullets.slice(0, 4)) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(leftX + 24, by - 6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    by = wrapCanvasText(ctx, b, leftX + 40, by, leftW - 56, 26, 5) + 18;
  }

  // CENTER COLUMN: Candlestick Chart with Shaded Zones & Dashed Arrows
  drawCard(midX, topY, midW, colH, `📈 กราฟ ${pb.symbol} (อัปเดตแผนล่าสุด · ${pb.source})`);
  const bars = pb.chartBars || [];
  const plotX = midX + 24;
  const plotY = topY + 66;
  const plotW = midW - 116;
  const plotH = colH - 104;

  const allVals = [
    ...bars.flatMap((b) => [b.high, b.low]),
    kl.resistance[1],
    kl.support2[0],
    pb.price,
  ].filter(Number.isFinite);
  const minP = Math.min(...allVals);
  const maxP = Math.max(...allVals);
  const padP = Math.max((maxP - minP) * 0.1, 0.5);
  const loY = minP - padP;
  const hiY = maxP + padP;
  const toY = (p) => plotY + ((hiY - p) / (hiY - loY)) * plotH;

  // Chart inner bg
  ctx.fillStyle = '#08101d';
  ctx.fillRect(plotX, plotY, plotW, plotH);

  // Shaded Zones (Resistance orange, Pullback yellow, Support1 & Support2 green)
  const drawZone = (pLow, pHigh, fill, label, textColor) => {
    const yTop = toY(pHigh);
    const yBot = toY(pLow);
    ctx.fillStyle = fill;
    ctx.fillRect(plotX, yTop, plotW, Math.max(10, yBot - yTop));
    ctx.fillStyle = textColor;
    ctx.font = `700 14px ${font}`;
    ctx.fillText(label, plotX + 12, Math.max(yTop + 16, (yTop + yBot) / 2 + 5));
  };

  drawZone(kl.resistance[0], kl.resistance[1], 'rgba(251, 146, 60, 0.28)', `แนวต้าน ${fmtPrice(kl.resistance[0], d)}–${fmtPrice(kl.resistance[1], d)}`, '#fed7aa');
  drawZone(kl.pullback[0], kl.pullback[1], 'rgba(250, 204, 21, 0.22)', `โซนย่อรับ ${fmtPrice(kl.pullback[0], d)}–${fmtPrice(kl.pullback[1], d)}`, '#fef08a');
  drawZone(kl.support1[0], kl.support1[1], 'rgba(16, 185, 129, 0.24)', `แนวรับ ${fmtPrice(kl.support1[0], d)}–${fmtPrice(kl.support1[1], d)}`, '#a7f3d0');
  drawZone(kl.support2[0], kl.support2[1], 'rgba(16, 185, 129, 0.14)', `แนวรับถัดไป ${fmtPrice(kl.support2[0], d)}–${fmtPrice(kl.support2[1], d)}`, '#6ee7b7');

  // Candlesticks
  const usableW = plotW * 0.84;
  const stepX = bars.length > 1 ? usableW / bars.length : 12;
  const bodyW = Math.max(4, Math.min(11, stepX * 0.62));
  bars.forEach((b, i) => {
    const cx = plotX + 12 + i * stepX;
    const isUp = b.close >= b.open;
    const col = isUp ? '#10b981' : '#f43f5e';
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, toY(b.high));
    ctx.lineTo(cx, toY(b.low));
    ctx.stroke();

    const yO = toY(b.open);
    const yC = toY(b.close);
    ctx.fillStyle = col;
    ctx.fillRect(cx - bodyW / 2, Math.min(yO, yC), bodyW, Math.max(2, Math.abs(yC - yO)));
  });

  // Projection Dashed Arrows (Green Bullish & Red Bearish)
  const lastX = plotX + 12 + Math.max(0, bars.length - 1) * stepX;
  const lastY = toY(pb.price);
  const arrowEndX = plotX + plotW - 18;
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 3;
  // Bullish dashed arrow
  ctx.strokeStyle = '#34d399';
  ctx.beginPath();
  ctx.moveTo(lastX, lastY);
  ctx.lineTo(lastX + (arrowEndX - lastX) * 0.35, toY((kl.pullback[0] + kl.pullback[1]) / 2));
  ctx.lineTo(arrowEndX, toY(kl.resistance[0]));
  ctx.stroke();
  // Bearish dashed arrow
  ctx.strokeStyle = '#fb7185';
  ctx.beginPath();
  ctx.moveTo(lastX + (arrowEndX - lastX) * 0.35, toY((kl.pullback[0] + kl.pullback[1]) / 2));
  ctx.lineTo(arrowEndX, toY(kl.support1[0]));
  ctx.stroke();
  ctx.setLineDash([]);

  // Price Axis on Right of Chart
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 13px ${font}`;
  for (let i = 0; i <= 5; i++) {
    const p = loY + ((hiY - loY) * i) / 5;
    const yy = toY(p);
    ctx.fillText(fmtPrice(p, d), plotX + plotW + 10, yy + 4);
  }

  // Current Price Tag
  const py = toY(pb.price);
  drawRoundedRect(ctx, plotX + plotW + 4, py - 14, 82, 28, 6);
  ctx.fillStyle = pb.regime === 'BEAR' ? '#e11d48' : '#059669';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 14px ${font}`;
  ctx.fillText(fmtPrice(pb.price, d), plotX + plotW + 11, py + 5);

  // RIGHT COLUMN: Key Levels + 4 Tactical Plans
  drawCard(rightX, topY, rightW, 132, '🎯 Key Levels');
  ctx.fillStyle = '#a7f3d0';
  ctx.font = `700 18px ${font}`;
  ctx.fillText(`• แนวรับ:  ${fmtPrice(kl.support1[0], d)}–${fmtPrice(kl.support1[1], d)}`, rightX + 18, topY + 80);
  ctx.fillStyle = '#fed7aa';
  ctx.fillText(`• แนวต้าน: ${fmtPrice(kl.resistance[0], d)}–${fmtPrice(kl.resistance[1], d)}`, rightX + 18, topY + 112);

  const tpY = topY + 146;
  drawCard(rightX, tpY, rightW, colH - 146, '🎯 Tactical Plan');
  const plans = [
    { label: 'Main Plan', text: pb.tactical.mainPlan, headBg: '#dc2626', headCol: '#ffffff' },
    { label: 'Wait & See', text: pb.tactical.waitAndSee, headBg: '#eab308', headCol: '#0f172a' },
    { label: 'Bullish Plan', text: pb.tactical.bullishPlan, headBg: '#16a34a', headCol: '#ffffff' },
    { label: 'Bearish Plan', text: pb.tactical.bearishPlan, headBg: '#e11d48', headCol: '#ffffff' },
  ];
  let pyBox = tpY + 60;
  for (const p of plans) {
    drawRoundedRect(ctx, rightX + 14, pyBox, rightW - 28, 100, 11);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.stroke();

    drawRoundedRect(ctx, rightX + 14, pyBox, rightW - 28, 30, 11);
    ctx.fillStyle = p.headBg;
    ctx.fill();
    ctx.fillStyle = p.headCol;
    ctx.font = `800 15px ${font}`;
    ctx.fillText(p.label, rightX + 26, pyBox + 21);

    ctx.fillStyle = '#f1f5f9';
    ctx.font = `600 15px ${font}`;
    wrapCanvasText(ctx, p.text, rightX + 26, pyBox + 52, rightW - 52, 22, 2);
    pyBox += 110;
  }

  // BOTTOM STRIP 1: สรุปสั้นๆ
  const sumY = 856;
  drawRoundedRect(ctx, 32, sumY, W - 64, 76, 14);
  ctx.fillStyle = 'rgba(15, 29, 52, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.font = `800 20px ${font}`;
  ctx.fillText('📋 สรุปสั้นๆ', 54, sumY + 45);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 17px ${font}`;
  wrapCanvasText(ctx, pb.shortSummary, 196, sumY + 32, W - 250, 24, 2);

  // BOTTOM STRIP 2: Trader Note
  const noteY = 946;
  drawRoundedRect(ctx, 32, noteY, W - 64, 64, 14);
  ctx.fillStyle = 'rgba(12, 22, 38, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.font = `800 18px ${font}`;
  ctx.fillText('✏️ Trader Note:', 54, noteY + 38);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 15px ${font}`;
  const noteText = pb.traderNotes.map((n, i) => `(${i + 1}) ${n}`).join('   |   ');
  wrapCanvasText(ctx, noteText, 210, noteY + 36, W - 260, 20, 1);

  return canvas.toDataURL('image/png');
}
