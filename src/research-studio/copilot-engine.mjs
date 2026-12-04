/**
 * NUGAOM Global Research Studio — Context-Aware AI Research Copilot Engine
 * Phase 1 grounded deterministic responder: pulls exact metrics from Quant, Financial, Valuation & News engines.
 * Never fabricates numbers or fake news. Separates Facts from Interpretation.
 */

export const SUGGESTED_QUESTIONS = Object.freeze([
  'หุ้นตัวนี้น่าสนใจอย่างไร?',
  'งบล่าสุดดีขึ้นหรือแย่ลง?',
  'ราคาปัจจุบันแพงหรือถูก?',
  'วิเคราะห์กราฟทุก Timeframe',
  'เปรียบเทียบกับคู่แข่ง',
  'มีความเสี่ยงอะไรบ้าง?',
  'สร้างแผนเทรด Risk Reward 1:3',
  'สร้างบทวิเคราะห์แบบนักวิเคราะห์หลักทรัพย์',
  'สรุปผลประกอบการล่าสุด',
  'หุ้นตัวนี้เหมาะกับการลงทุนระยะยาวหรือไม่?',
]);

export function buildCopilotAnswer(question, ctx) {
  const { instrument, timeframe, technical, score, valuation, tradingPlan, peers = [] } = ctx;
  const q = String(question || '').trim();
  const qLower = q.toLowerCase();
  const m = instrument.metrics;
  const cur = instrument.currency;
  const price = instrument.quote.price;
  const annual = instrument.financials?.annual || [];
  const latest = annual[annual.length - 1];
  const prev = annual.length >= 2 ? annual[annual.length - 2] : null;

  const facts = [];
  const interpretation = [];
  let title = `วิเคราะห์ ${instrument.symbol} (${instrument.exchange})`;

  if (qLower.includes('งบ') || qLower.includes('ผลประกอบการ') || qLower.includes('financial') || qLower.includes('earning')) {
    title = `สรุปงบการเงินและผลประกอบการ ${instrument.symbol}`;
    if (latest && prev) {
      const revDelta = (((latest.revenue - prev.revenue) / Math.max(prev.revenue, 1)) * 100).toFixed(1);
      const npDelta = (((latest.netProfit - prev.netProfit) / Math.max(prev.netProfit, 1)) * 100).toFixed(1);
      facts.push(`รายได้ล่าสุด (${latest.period}): ${latest.revenue.toLocaleString()} ${instrument.financials.unit} (${Number(revDelta) >= 0 ? '+' : ''}${revDelta}% เทียบ ${prev.period})`);
      facts.push(`กำไรสุทธิ: ${latest.netProfit.toLocaleString()} ${instrument.financials.unit} (${Number(npDelta) >= 0 ? '+' : ''}${npDelta}%) | Net Margin ${latest.netMargin}%`);
      facts.push(`ROE ${m.roe ?? 'N/A'}% · ROIC ${m.roic ?? 'N/A'}% · EPS Growth ${m.epsGrowth ?? 'N/A'}%`);
      if (instrument.earnings?.length) {
        const lastE = instrument.earnings[instrument.earnings.length - 1];
        facts.push(`งบไตรมาสล่าสุด ${lastE.quarter}: EPS จริง ${lastE.epsAct} vs คาดการณ์ ${lastE.epsEst} (Surprise ${lastE.surprisePct >= 0 ? '+' : ''}${lastE.surprisePct}%)`);
      }
      interpretation.push(
        Number(npDelta) >= 10
          ? 'ทิศทางงบการเงินอยู่ในช่วงขยายตัวแข็งแกร่ง อัตรากำไรควบคุมได้ดี หนุนคุณภาพพื้นฐานระยะกลาง'
          : Number(npDelta) >= 0
            ? 'งบการเงินเติบโตอย่างมีเสถียรภาพ เน้นติดตามการรักษาระดับ Margin และกระแสเงินสดอิสระ'
            : 'กำไรชะลอตัวลงตามวัฏจักรอุตสาหกรรม ควรใช้ Margin of Safety ที่กว้างขึ้นก่อนเข้าลงทุน'
      );
    } else {
      facts.push(`${instrument.symbol} เป็น ${instrument.assetType} จึงไม่มีงบกำไรขาดทุนแบบบริษัทดำเนินงาน`);
      interpretation.push('พิจารณาจาก P/E ดัชนี, อัตราปันผล และสัดส่วน Sector แทน');
    }
  } else if (qLower.includes('แพง') || qLower.includes('ถูก') || qLower.includes('valuation') || qLower.includes('มูลค่า')) {
    title = `ประเมินความถูก–แพง (${instrument.symbol})`;
    facts.push(`ราคาปัจจุบัน ${price} ${cur} | P/E ${m.pe ?? 'N/A'}x | Forward P/E ${m.forwardPe ?? 'N/A'}x | P/BV ${m.pbv ?? 'N/A'}x | EV/EBITDA ${m.evEbitda ?? 'N/A'}x`);
    if (valuation) {
      facts.push(`โมเดล ${valuation.model} (สมมติฐานปัจจุบัน): Fair Value ${valuation.fairValue} ${cur} (${valuation.upsidePct >= 0 ? '+' : ''}${valuation.upsidePct}%)`);
      facts.push(`กรอบ Bear–Base–Bull: ${valuation.bearCase} / ${valuation.baseCase} / ${valuation.bullCase} ${cur} | ราคา Margin of Safety (${valuation.marginOfSafetyPct}%): ${valuation.marginOfSafetyPrice} ${cur}`);
      interpretation.push(
        valuation.upsidePct >= 15
          ? 'ราคาตลาดมีส่วนลดเทียบ Fair Value ตามสมมติฐานปัจจุบันอย่างมีนัยสำคัญ เหมาะแก่การทยอยสะสมเมื่อเทคนิคยืนยัน'
          : valuation.upsidePct >= -5
            ? 'ราคาซื้อขายใกล้เคียงมูลค่าพื้นฐาน (Fairly Valued) ความได้เปรียบขึ้นกับการเลือกจังหวะเข้าซื้อและการเติบโตที่เหนือคาด'
            : 'ราคาสูงกว่ามูลค่าพื้นฐานตามสมมติฐานปัจจุบัน (Premium Valuation) มีความเสี่ยงหากการเติบโตชะลอต่ำกว่าคาด'
      );
    }
  } else if (qLower.includes('กราฟ') || qLower.includes('timeframe') || qLower.includes('เทคนิค') || qLower.includes('technical')) {
    title = `วิเคราะห์เทคนิค ${instrument.symbol} (${timeframe})`;
    if (technical?.ready) {
      facts.push(`แนวโน้ม (${timeframe}): ${technical.trend} | ราคา ${price} vs EMA20 (${technical.snapshot.ema20}) / EMA50 (${technical.snapshot.ema50})`);
      facts.push(`RSI(14): ${technical.snapshot.rsi14} (${technical.momentum}) | ADX(14): ${technical.snapshot.adx14?.value ?? 'N/A'} | Volume: ${technical.volRatio}x Avg`);
      facts.push(`แนวรับยืนยันแล้ว: ${technical.supports.map((s) => s.price).join(', ') || 'N/A'} | แนวต้านยืนยันแล้ว: ${technical.resistances.map((r) => r.price).join(', ') || 'N/A'}`);
      facts.push(`โครงสร้าง: ${technical.structureTags.join(' · ') || 'Consolidating'} | SMC Zone: ${technical.smc?.premiumDiscount?.zone || 'N/A'}`);
      interpretation.push(
        technical.trendBias === 'Bullish'
          ? 'โครงสร้างราคายังได้เปรียบฝั่งซื้อ ควรรอจังหวะย่อใกล้ EMA20/แนวรับ หรือ Breakout พร้อม Volume > 1.2x เพื่อคุม R:R'
          : 'ยังไม่พบสัญญาณกลับตัวขาขึ้นที่ยืนยันเต็มรูปแบบ ควรรอแท่งเทียนยืนเหนือแนวต้านสำคัญและควบคุมขนาดความเสี่ยง'
      );
    }
  } else if (qLower.includes('แผนเทรด') || qLower.includes('1:3') || qLower.includes('trading')) {
    title = `แผนเทรดเชิงปริมาณ R:R 1:3 (${instrument.symbol})`;
    const sup = technical?.supports?.[0]?.price ?? Number((price * 0.94).toFixed(2));
    const sl = Math.min(sup, Number((price * 0.95).toFixed(2)));
    const risk = Math.max(0.01, price - sl);
    const tp1 = Number((price + risk * 1.5).toFixed(2));
    const tp2 = Number((price + risk * 2.5).toFixed(2));
    const tp3 = Number((price + risk * 3.0).toFixed(2));
    facts.push(`Entry อ้างอิง: ${price} ${cur} | Stop Loss (ใต้แนวรับ): ${sl} ${cur} (-${(((price - sl) / price) * 100).toFixed(1)}%)`);
    facts.push(`TP1 (1.5R): ${tp1} | TP2 (2.5R): ${tp2} | TP3 (3.0R): ${tp3} ${cur}`);
    if (tradingPlan?.valid) {
      facts.push(`ขนาดไม้จาก Trading Plan ปัจจุบัน: ${tradingPlan.shares.toLocaleString()} หุ้น (Board Lot ${tradingPlan.boardLot}) ความเสี่ยงสุทธิ ${tradingPlan.actualRiskPct}% ของพอร์ต`);
    }
    interpretation.push('แบ่งทำกำไรเป็น 3 ขั้นเพื่อล็อกต้นทุนที่ TP1 และปล่อยให้แนวโน้มทำงานถึง TP3 พร้อมปรับ SL ขึ้นตาม Higher Low');
  } else if (qLower.includes('คู่แข่ง') || qLower.includes('peer') || qLower.includes('เปรียบเทียบ')) {
    title = `เปรียบเทียบ ${instrument.symbol} กับหุ้นในกลุ่ม`;
    const list = peers.length ? peers : [instrument];
    list.forEach((p) => {
      facts.push(`${p.symbol} (${p.exchange}): P/E ${p.metrics.pe ?? 'N/A'}x · ROE ${p.metrics.roe ?? 'N/A'}% · Rev Growth ${p.metrics.revenueGrowth ?? 'N/A'}% · 1Y Return ${p.performance['1Y'] ?? 'N/A'}%`);
    });
    interpretation.push('ควรเทียบทั้งระดับ P/E และคุณภาพกำไร (ROE/ROIC) ควบคู่กับความแตกต่างของโมเดลธุรกิจและสกุลเงิน');
  } else if (qLower.includes('เสี่ยง') || qLower.includes('risk')) {
    title = `สรุปความเสี่ยงสำคัญของ ${instrument.symbol}`;
    facts.push(`Beta: ${m.beta ?? 'N/A'} | Debt/Equity: ${m.debtToEquity ?? 'N/A'}x | ATR Volatility: ${technical?.atrPct ?? 'N/A'}%`);
    const negNews = (instrument.news || []).filter((n) => n.sentiment === 'Negative');
    if (negNews.length) {
      negNews.forEach((n) => facts.push(`ประเด็นข่าวเชิงลบ (${n.publishedAt}): ${n.headline} — ${n.fact}`));
    }
    if (instrument.drInfo) {
      facts.push(`ความเสี่ยงเฉพาะ DR: ${instrument.drInfo.fxExposure} (Tracking Diff ${instrument.drInfo.trackingDiffPct}%)`);
    }
    interpretation.push('กำหนดขนาด Position Size ไม่เกิน 1–2% Risk per Trade และติดตามวันประกาศงบถัดไป (' + (m.earningsDate || 'N/A') + ')');
  } else {
    title = `ภาพรวมการวิเคราะห์ ${instrument.symbol} (${instrument.exchange})`;
    facts.push(`ราคา ${price} ${cur} (${instrument.quote.changePct >= 0 ? '+' : ''}${instrument.quote.changePct}%) | Research Score: ${score?.overallScore ?? 'N/A'}/100 (${score?.grade?.label || ''})`);
    facts.push(`พื้นฐาน: P/E ${m.pe ?? 'N/A'}x · Fwd P/E ${m.forwardPe ?? 'N/A'}x · ROE ${m.roe ?? 'N/A'}% · Div Yield ${m.dividendYield ?? 'N/A'}%`);
    if (valuation) facts.push(`มูลค่าเหมาะสม (${valuation.model}): ${valuation.fairValue} ${cur} (${valuation.upsidePct >= 0 ? '+' : ''}${valuation.upsidePct}%)`);
    if (technical?.ready) facts.push(`เทคนิค (${timeframe}): ${technical.trend} | RSI ${technical.snapshot.rsi14} | แนวรับ ${technical.supports[0]?.price ?? 'N/A'} / แนวต้าน ${technical.resistances[0]?.price ?? 'N/A'}`);
    interpretation.push(
      (score?.overallScore ?? 0) >= 75
        ? 'คุณภาพพื้นฐานและโมเมนตัมโดยรวมแข็งแกร่ง เหมาะสำหรับการศึกษาเพื่อลงทุนระยะกลาง–ยาว โดยรอจังหวะซื้อในโซนที่มี Margin of Safety'
        : 'ควรชั่งน้ำหนักระหว่างความถูก–แพง ความเสี่ยงเฉพาะตัว และรอสัญญาณยืนยันจากทั้งงบการเงินและกราฟราคา'
    );
  }

  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: 'assistant',
    title,
    question: q,
    facts,
    interpretation,
    sources: [
      `${instrument.dataSource} (${instrument.dataDelayLabel})`,
      `Quant Engine (${timeframe}) · Valuation (${valuation?.model || 'N/A'})`,
    ],
    createdAt: new Date().toISOString(),
  };
}
