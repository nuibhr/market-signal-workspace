/**
 * NUGAOM Global Research Studio — Research Paper Templates, Custom Template Trainer & Export Formatters
 * Supports 8 built-in templates + user-trained Custom Templates (persona tone, sections, style guide),
 * traceable live data provenance, analyst consensus, Draft workflow, PDF/HTML/Markdown/Social Card export.
 */

export const PAPER_TEMPLATES = Object.freeze([
  { id: 'quick', label: 'Quick Research (สรุป 1 หน้า)', labelEn: 'Quick Research (1 Page)', pages: '1p', tier: 'plus' },
  { id: 'technical', label: 'Technical Analysis (กราฟ 2–3 หน้า)', labelEn: 'Technical Analysis (2–3 Pages)', pages: '2-3p', tier: 'plus' },
  { id: 'fundamental', label: 'Fundamental Research (พื้นฐาน 3–5 หน้า)', labelEn: 'Fundamental Research (3–5 Pages)', pages: '3-5p', tier: 'pro' },
  { id: 'full-equity', label: 'Full Equity Research (ฉบับเต็ม 5–10 หน้า)', labelEn: 'Full Equity Research (5–10 Pages)', pages: '5-10p', tier: 'analyst' },
  { id: 'earnings', label: 'Earnings Review (รีวิวงบไตรมาส)', labelEn: 'Earnings Review', pages: '2p', tier: 'pro' },
  { id: 'peer', label: 'Global Peer Comparison (เทียบคู่แข่ง)', labelEn: 'Global Peer Comparison', pages: '3p', tier: 'pro' },
  { id: 'strategy', label: 'Trading Strategy Report (แผนเทรดเชิงปริมาณ)', labelEn: 'Trading Strategy Report', pages: '2-3p', tier: 'analyst' },
  { id: 'thesis', label: 'Investment Thesis Update (อัปเดตธีมลงทุน)', labelEn: 'Investment Thesis Update', pages: '2p', tier: 'pro' },
]);

export const TEMPLATE_TONES = Object.freeze([
  { id: 'institutional', labelTh: 'นักวิเคราะห์สถาบัน (กระชับ เชิงลึก มีตัวเลขรองรับ)', labelEn: 'Institutional Equity Analyst (Concise & Data-Led)' },
  { id: 'vi', labelTh: 'สาย VI เน้นพื้นฐาน กระแสเงินสด และ Margin of Safety', labelEn: 'Value Investor (Moat, FCF & Margin of Safety)' },
  { id: 'quant-trader', labelTh: 'สายเทคนิค & Quantitative Trading Plan (เน้น R:R และจุดคัท)', labelEn: 'Quantitative Trader (Trend, S/R & R:R Plan)' },
  { id: 'retail-clear', labelTh: 'สรุปเข้าใจง่ายสำหรับนักลงทุนทั่วไป (ภาษาเรียบง่าย)', labelEn: 'Clear Retail Summary (Plain Language)' },
]);

export const TRAINABLE_SECTIONS = Object.freeze([
  { id: 'summary', labelTh: 'บทสรุปการลงทุน & เป้านักวิเคราะห์', labelEn: 'Investment Summary & Consensus' },
  { id: 'score', labelTh: 'คะแนน NUGAOM Research Score', labelEn: 'NUGAOM Research Score Snapshot' },
  { id: 'business', labelTh: 'ภาพรวมธุรกิจและจุดแข็ง', labelEn: 'Business Overview & Moat' },
  { id: 'metrics', labelTh: 'ตัวเลขงบการเงินและอัตราส่วนสำคัญ', labelEn: 'Financial Metrics Snapshot' },
  { id: 'valuation', labelTh: 'การประเมินมูลค่า (Bear / Base / Bull)', labelEn: 'Valuation (Bear / Base / Bull)' },
  { id: 'technical', labelTh: 'การวิเคราะห์เทคนิคและแนวรับ–แนวต้าน', labelEn: 'Technical Analysis & S/R' },
  { id: 'plan', labelTh: 'แผนเทรดและการจัดการความเสี่ยง', labelEn: 'Quantitative Trading Plan' },
  { id: 'catalysts', labelTh: 'ปัจจัยหนุนและความเสี่ยงสำคัญ', labelEn: 'Key Catalysts & Risks' },
  { id: 'sources', labelTh: 'แหล่งอ้างอิงจริงและคำเตือนความเสี่ยง', labelEn: 'Verified Data Sources & Disclaimer' },
]);

export const SOCIAL_CARD_PRESETS = Object.freeze([
  { id: 'ig-portrait', label: '1080 × 1350 (IG / FB Portrait)', width: 1080, height: 1350 },
  { id: 'square', label: '1080 × 1080 (Square)', width: 1080, height: 1080 },
  { id: 'landscape', label: '1200 × 628 (X / LinkedIn)', width: 1200, height: 628 },
  { id: 'story', label: '1080 × 1920 (Story / Reels)', width: 1080, height: 1920 },
]);

export function ratingFromUpsideAndScore(upsidePct, score, language = 'th') {
  if (language === 'en') {
    if (upsidePct >= 15 && score >= 70) return 'Outperform / Accumulate (Model-Based)';
    if (upsidePct >= 5 && score >= 55) return 'Neutral / Watchlist';
    if (upsidePct < -10) return 'Valuation Stretched / Caution';
    return 'Hold / Monitor';
  }
  if (upsidePct >= 15 && score >= 70) return 'น่าสนใจสะสม (Outperform ตามสมมติฐาน)';
  if (upsidePct >= 5 && score >= 55) return 'เป็นกลาง / ติดตามจังหวะ (Neutral)';
  if (upsidePct < -10) return 'ราคาตึงตัวเทียบมูลค่า (Caution)';
  return 'ถือ / รอสัญญาณยืนยัน (Hold)';
}

function tonePrefix(toneId, isEn) {
  if (toneId === 'vi') {
    return isEn
      ? '[Value Lens: Focus on capital efficiency, cash conversion, and Margin of Safety] '
      : '[มุมมองเน้นคุณค่า VI: โฟกัสคุณภาพกำไร กระแสเงินสดอิสระ และส่วนเผื่อความปลอดภัย] ';
  }
  if (toneId === 'quant-trader') {
    return isEn
      ? '[Quant Trading Lens: Focus on trend structure, liquidity zones, and strict R:R risk limits] '
      : '[มุมมองเทรดเดอร์เชิงปริมาณ: โฟกัสโครงสร้างเทรนด์ แนวรับ–แนวต้าน และการคุมความเสี่ยง R:R] ';
  }
  if (toneId === 'retail-clear') {
    return isEn
      ? '[Plain-Language Summary] '
      : '[สรุปอ่านเข้าใจง่ายสำหรับนักลงทุน] ';
  }
  return '';
}

export function generateResearchDraft({
  instrument,
  templateId = 'full-equity',
  customTemplate = null,
  language = 'th',
  analystName = 'NUGAOM Research Desk',
  technical,
  score,
  valuation,
  tradingPlan,
}) {
  const nowIso = new Date().toISOString();
  const dateStr = nowIso.slice(0, 10);
  const isEn = language === 'en';
  const cur = instrument.currency;
  const price = instrument.quote.price;
  const fair = valuation?.fairValue ?? price;
  const upside = valuation?.upsidePct ?? 0;
  const overall = score?.overallScore ?? 60;
  const rating = ratingFromUpsideAndScore(upside, overall, language);

  const effectiveAnalyst = customTemplate?.analystName?.trim() || analystName;
  const effectiveTone = customTemplate?.tone || 'institutional';
  const enabledSet = new Set(
    customTemplate?.sections?.length
      ? customTemplate.sections
      : templateId === 'technical'
        ? ['summary', 'score', 'technical', 'plan', 'sources']
        : TRAINABLE_SECTIONS.map((s) => s.id)
  );

  const builtInTpl = PAPER_TEMPLATES.find((t) => t.id === templateId) || PAPER_TEMPLATES[0];
  const tplLabel = customTemplate
    ? `★ ${customTemplate.name}`
    : isEn
      ? builtInTpl.labelEn
      : builtInTpl.label;

  const consensus = instrument.analystConsensus;
  const consensusLine = consensus?.targetMean
    ? isEn
      ? `\nStreet Consensus (${consensus.source}): Mean Target ${consensus.targetMean} ${cur} (Range ${consensus.targetLow ?? '—'}–${consensus.targetHigh ?? '—'}, ${consensus.analystCount} analysts).`
      : `\nเป้านักวิเคราะห์ตลาด (${consensus.source}): เป้าเฉลี่ย ${consensus.targetMean} ${cur} (กรอบ ${consensus.targetLow ?? '—'}–${consensus.targetHigh ?? '—'} จาก ${consensus.analystCount} นักวิเคราะห์)`
    : '';

  const styleGuideNote = customTemplate?.styleSample?.trim()
    ? isEn
      ? `\n\n[Applied Custom Style Guide]: ${customTemplate.styleSample.trim()}`
      : `\n\n[กรอบสไตล์ที่ฝึกไว้ในเทมเพลต]: ${customTemplate.styleSample.trim()}`
    : '';

  const blocks = [];
  let seq = 1;

  if (enabledSet.has('summary')) {
    blocks.push({
      id: `blk-summary-${Date.now()}-${seq++}`,
      type: 'section',
      heading: isEn ? '1. Investment Summary' : '1. บทสรุปการลงทุน (Investment Summary)',
      body:
        tonePrefix(effectiveTone, isEn) +
        (isEn
          ? `${instrument.name} (${instrument.exchange}:${instrument.symbol}) trades at ${price} ${cur}. Using the ${valuation?.model || 'DCF'} model, estimated Fair Value is ${fair} ${cur} (${upside >= 0 ? '+' : ''}${upside}% vs market price). NUGAOM Research Score: ${overall}/100 (${score?.grade?.label || 'Neutral'}).`
          : `${instrument.nameTh || instrument.name} (${instrument.exchange}:${instrument.symbol}) ซื้อขายที่ราคา ${price} ${cur} ประเมินมูลค่าเหมาะสมด้วยโมเดล ${valuation?.model || 'Forward P/E'} ได้ที่ ${fair} ${cur} (${upside >= 0 ? '+' : ''}${upside}% เทียบราคาตลาด) คะแนน NUGAOM Research Score อยู่ที่ ${overall}/100 (${score?.grade?.label || 'Neutral'})`) +
        consensusLine +
        styleGuideNote,
    });
  }

  if (enabledSet.has('score')) {
    blocks.push({
      id: `blk-score-${Date.now()}-${seq++}`,
      type: 'score_snapshot',
      heading: isEn ? 'NUGAOM Research Score Snapshot' : 'สรุปคะแนน NUGAOM Research Score (Snapshot)',
      body: isEn
        ? `Overall Score ${overall}/100 · Data Coverage ${score?.dataCoveragePct ?? 100}%`
        : `คะแนนรวม ${overall}/100 · ความครบถ้วนของข้อมูล ${score?.dataCoveragePct ?? 100}%`,
      snapshot: {
        overallScore: overall,
        grade: score?.grade?.label || 'Neutral',
        dataCoveragePct: score?.dataCoveragePct ?? 100,
        pillars: (score?.pillars || []).map((p) => ({ label: p.label, score: p.score, weightPct: p.weightPct })),
        capturedAt: nowIso,
      },
    });
  }

  if (enabledSet.has('business')) {
    blocks.push({
      id: `blk-biz-${Date.now()}-${seq++}`,
      type: 'section',
      heading: isEn ? '2. Business Overview & Competitive Position' : '2. ภาพรวมธุรกิจและโครงสร้างรายได้',
      body: `${instrument.profile?.summary || 'N/A'}\n\n${isEn ? 'Sector / Industry' : 'กลุ่มอุตสาหกรรม'}: ${instrument.sector} · ${instrument.industry}`,
    });
  }

  if (enabledSet.has('metrics')) {
    blocks.push({
      id: `blk-metrics-${Date.now()}-${seq++}`,
      type: 'metrics_snapshot',
      heading: isEn ? '3. Financial Performance Snapshot' : '3. ตัวเลขงบการเงินและอัตราส่วนสำคัญ (Snapshot ณ เวลาสร้าง)',
      body: isEn
        ? `P/E ${instrument.metrics.pe ?? 'N/A'}x · Fwd P/E ${instrument.metrics.forwardPe ?? 'N/A'}x · P/BV ${instrument.metrics.pbv ?? 'N/A'}x · ROE ${instrument.metrics.roe ?? 'N/A'}% · Div Yield ${instrument.metrics.dividendYield ?? 'N/A'}%`
        : `P/E ${instrument.metrics.pe ?? 'N/A'}x · Forward P/E ${instrument.metrics.forwardPe ?? 'N/A'}x · P/BV ${instrument.metrics.pbv ?? 'N/A'}x · ROE ${instrument.metrics.roe ?? 'N/A'}% · ปันผล ${instrument.metrics.dividendYield ?? 'N/A'}%`,
      snapshot: {
        capturedAt: nowIso,
        currency: cur,
        price,
        pe: instrument.metrics.pe,
        forwardPe: instrument.metrics.forwardPe,
        pbv: instrument.metrics.pbv,
        evEbitda: instrument.metrics.evEbitda,
        roe: instrument.metrics.roe,
        roic: instrument.metrics.roic,
        revenueGrowth: instrument.metrics.revenueGrowth,
        epsGrowth: instrument.metrics.epsGrowth,
        dividendYield: instrument.metrics.dividendYield,
      },
    });
  }

  if (enabledSet.has('valuation') && valuation) {
    blocks.push({
      id: `blk-val-${Date.now()}-${seq++}`,
      type: 'valuation_snapshot',
      heading: isEn ? '4. Valuation Methodology & Bear / Base / Bull' : '4. การประเมินมูลค่า (กรอบ Bear / Base / Bull)',
      body: isEn
        ? `Model: ${valuation.model}. Revenue Growth ${valuation.inputs.revenueGrowth}%, WACC ${valuation.inputs.wacc}%, Terminal Growth ${valuation.inputs.terminalGrowth}%, Margin of Safety ${valuation.marginOfSafetyPct}%.`
        : `ใช้โมเดล ${valuation.model} สมมติฐานรายได้โต ${valuation.inputs.revenueGrowth}%, WACC ${valuation.inputs.wacc}%, Terminal Growth ${valuation.inputs.terminalGrowth}% และ Margin of Safety ${valuation.marginOfSafetyPct}%`,
      snapshot: {
        model: valuation.model,
        currency: cur,
        currentPrice: price,
        bearCase: valuation.bearCase,
        baseCase: valuation.baseCase,
        bullCase: valuation.bullCase,
        upsidePct: valuation.upsidePct,
        marginOfSafetyPrice: valuation.marginOfSafetyPrice,
        capturedAt: nowIso,
      },
    });
  }

  if (enabledSet.has('technical')) {
    blocks.push({
      id: `blk-tech-${Date.now()}-${seq++}`,
      type: 'section',
      heading: isEn ? '5. Technical Analysis & Support / Resistance' : '5. การวิเคราะห์กราฟเทคนิคและแนวรับ–แนวต้าน',
      body: technical?.ready
        ? isEn
          ? `Timeframe ${technical.timeframe} | Trend: ${technical.trend} | RSI(14): ${technical.snapshot.rsi14 ?? 'N/A'} | Volume: ${technical.volRatio}x Avg.\nConfirmed Supports: ${(technical.supports || []).map((s) => s.price).join(', ') || 'N/A'} ${cur}\nConfirmed Resistances: ${(technical.resistances || []).map((r) => r.price).join(', ') || 'N/A'} ${cur}\nSignals: ${(technical.signals || []).map((s) => `[${s.status}] ${s.name}`).join(' | ')}`
          : `Timeframe ${technical.timeframe} | แนวโน้ม: ${technical.trend} | RSI(14): ${technical.snapshot.rsi14 ?? 'N/A'} | วอลุ่ม: ${technical.volRatio}x ค่าเฉลี่ย\nแนวรับยืนยันแล้ว: ${(technical.supports || []).map((s) => s.price).join(', ') || 'N/A'} ${cur}\nแนวต้านยืนยันแล้ว: ${(technical.resistances || []).map((r) => r.price).join(', ') || 'N/A'} ${cur}\nสัญญาณล่าสุด: ${(technical.signals || []).map((s) => `[${s.status}] ${s.name} — ${s.reason}`).join(' | ')}`
        : isEn
          ? 'No technical bar snapshot attached yet.'
          : 'ยังไม่มีข้อมูลการวิเคราะห์เทคนิค ณ ขณะสร้างเอกสาร',
    });
  }

  if (enabledSet.has('plan') && tradingPlan?.valid) {
    blocks.push({
      id: `blk-plan-${Date.now()}-${seq++}`,
      type: 'trading_plan_snapshot',
      heading: isEn ? '6. Quantitative Trading Plan' : '6. แผนการเทรดและการจัดการความเสี่ยง (Trading Plan)',
      body: isEn
        ? `${tradingPlan.direction} (${tradingPlan.strategy}) · Entry ${tradingPlan.entry} · SL ${tradingPlan.stopLoss} · TP1 ${tradingPlan.tp1} (1:${tradingPlan.rr1}) · Position ${tradingPlan.shares} shares.`
        : `ฝั่ง ${tradingPlan.direction} (${tradingPlan.strategy}) · จุดเข้า ${tradingPlan.entry} · คัทลอส ${tradingPlan.stopLoss} · เป้า 1 ${tradingPlan.tp1} (1:${tradingPlan.rr1}) · จำนวน ${tradingPlan.shares.toLocaleString()} หุ้น`,
      snapshot: {
        direction: tradingPlan.direction,
        strategy: tradingPlan.strategy,
        currency: cur,
        entry: tradingPlan.entry,
        stopLoss: tradingPlan.stopLoss,
        tp1: tradingPlan.tp1,
        tp2: tradingPlan.tp2,
        tp3: tradingPlan.tp3,
        shares: tradingPlan.shares,
        rr1: tradingPlan.rr1,
        rr2: tradingPlan.rr2,
        actualRiskPct: tradingPlan.actualRiskPct,
        portfolioExposurePct: tradingPlan.portfolioExposurePct,
        capturedAt: nowIso,
      },
    });
  }

  if (enabledSet.has('catalysts')) {
    const posHeadlines = (instrument.news || []).filter((n) => n.sentiment === 'Positive').map((n) => n.headline);
    const negHeadlines = (instrument.news || []).filter((n) => n.sentiment === 'Negative').map((n) => n.headline);
    blocks.push({
      id: `blk-cat-${Date.now()}-${seq++}`,
      type: 'section',
      heading: isEn ? '7. Key Catalysts & Key Risks' : '7. ปัจจัยหนุน (Catalysts) และความเสี่ยงสำคัญ (Key Risks)',
      body: isEn
        ? `Catalysts:\n• ${posHeadlines.join('\n• ') || 'Earnings execution & margin expansion'}\n\nKey Risks:\n• ${negHeadlines.join('\n• ') || 'Valuation multiple compression, macro rates, FX volatility'}`
        : `ปัจจัยหนุนสำคัญ:\n• ${posHeadlines.join('\n• ') || 'การเติบโตของผลประกอบการและการควบคุมอัตรากำไรตามแผน'}\n\nความเสี่ยงที่ต้องติดตาม:\n• ${negHeadlines.join('\n• ') || 'ความผันผวนของเศรษฐกิจมหภาค ดอกเบี้ย ค่าเงิน และการปรับลด P/E Multiple'}`,
    });
  }

  if (enabledSet.has('sources')) {
    const provLines = (instrument.dataProvenance?.sources || []).map(
      (s) => `• ${isEn ? s.categoryEn : s.category}: ${s.provider} (${s.ticker})`
    );
    const disclaimerText =
      customTemplate?.disclaimer?.trim() ||
      (isEn
        ? 'Disclosure & Disclaimer: This draft is prepared for educational research and personal planning only. It is not licensed investment advice and does not guarantee future returns.'
        : 'คำเตือนความเสี่ยง (Disclosure & Disclaimer): เอกสารฉบับนี้อยู่ในสถานะ Draft เพื่อการศึกษาและวางแผนลงทุนส่วนบุคคล มิใช่คำแนะนำการซื้อขายหลักทรัพย์และไม่รับประกันผลตอบแทน ตัวเลขเป็น Snapshot ณ เวลาที่สร้างเท่านั้น');

    blocks.push({
      id: `blk-sources-${Date.now()}-${seq++}`,
      type: 'citation',
      heading: isEn ? '8. Verified Data Sources & Disclaimer' : '8. แหล่งที่มาของข้อมูลจริงและข้อจำกัดความรับผิดชอบ',
      body: `${isEn ? 'Upstream Data Lineage' : 'แหล่งข้อมูลอ้างอิงจริง'} (${instrument.updatedAt.slice(0, 16).replace('T', ' ')}):\n${provLines.length ? provLines.join('\n') : `• ${instrument.dataSource} (${instrument.dataDelayLabel})`}\n\n${disclaimerText}`,
    });
  }

  return {
    id: `paper-${instrument.symbol}-${Date.now()}`,
    instrumentId: instrument.id,
    symbol: instrument.symbol,
    exchange: instrument.exchange,
    companyName: instrument.name,
    currency: cur,
    templateId: customTemplate ? `custom:${customTemplate.id}` : builtInTpl.id,
    templateLabel: tplLabel,
    language,
    analystName: effectiveAnalyst,
    status: 'Draft',
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    researchDate: dateStr,
    isMockData: Boolean(instrument.isMock),
    headerMeta: {
      currentPrice: price,
      fairValue: fair,
      upsidePct: upside,
      rating,
      researchScore: overall,
    },
    title: isEn
      ? `${instrument.symbol} (${instrument.exchange}) — ${tplLabel}`
      : `บทวิเคราะห์หุ้น ${instrument.symbol} (${instrument.exchange}) — ${tplLabel}`,
    blocks,
    versions: [],
  };
}

export function paperToMarkdown(paper) {
  if (!paper) return '';
  const lines = [
    `# ${paper.title}`,
    '',
    `- **Company:** ${paper.companyName} (${paper.exchange}:${paper.symbol})`,
    `- **Date:** ${paper.researchDate} · **Analyst:** ${paper.analystName} · **Status:** ${paper.status} (v${paper.version})`,
    `- **Current Price:** ${paper.headerMeta.currentPrice} ${paper.currency} · **Fair Value:** ${paper.headerMeta.fairValue} ${paper.currency} (${paper.headerMeta.upsidePct >= 0 ? '+' : ''}${paper.headerMeta.upsidePct}%)`,
    `- **Research Score:** ${paper.headerMeta.researchScore}/100 · **View:** ${paper.headerMeta.rating}`,
    '',
    '---',
    '',
  ];

  for (const blk of paper.blocks || []) {
    lines.push(`## ${blk.heading || 'Section'}`);
    if (blk.body) lines.push(blk.body);
    if (blk.type === 'chart_snapshot' && blk.snapshot) {
      lines.push(
        `> Chart Snapshot: ${blk.snapshot.symbol} (${blk.snapshot.exchange}) · TF ${blk.snapshot.timeframe} · Date ${blk.snapshot.capturedAt?.slice(0, 16)} · Source: ${blk.snapshot.source}`
      );
    }
    if (blk.type === 'valuation_snapshot' && blk.snapshot) {
      const s = blk.snapshot;
      lines.push(`| Bear Case | Base Case (Fair Value) | Bull Case | Margin of Safety |`);
      lines.push(`|---:|---:|---:|---:|`);
      lines.push(`| ${s.bearCase} ${s.currency} | ${s.baseCase} ${s.currency} (${s.upsidePct >= 0 ? '+' : ''}${s.upsidePct}%) | ${s.bullCase} ${s.currency} | ${s.marginOfSafetyPrice} ${s.currency} |`);
    }
    if (blk.type === 'trading_plan_snapshot' && blk.snapshot) {
      const p = blk.snapshot;
      lines.push(`- **${p.direction} (${p.strategy})** | Entry: ${p.entry} | SL: ${p.stopLoss} | TP1: ${p.tp1} (1:${p.rr1}) | TP2: ${p.tp2} (1:${p.rr2}) | Size: ${p.shares} shares | Risk: ${p.actualRiskPct}%`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function paperToHtml(paper) {
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');
  const blocksHtml = (paper.blocks || [])
    .map((blk) => {
      let extra = '';
      if (blk.type === 'chart_snapshot' && blk.snapshot?.dataUrl) {
        extra = `<figure style="margin:12px 0"><img src="${blk.snapshot.dataUrl}" alt="${esc(blk.heading)}" style="width:100%;border-radius:8px;border:1px solid #e2e8f0"/><figcaption style="font-size:12px;color:#475569;margin-top:4px">${esc(blk.snapshot.symbol)} · ${esc(blk.snapshot.timeframe)} · ${esc(blk.snapshot.source || '')}</figcaption></figure>`;
      } else if (blk.type === 'valuation_snapshot' && blk.snapshot) {
        const s = blk.snapshot;
        extra = `<table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:13px"><thead><tr style="background:#f8fafc"><th style="border:1px solid #e2e8f0;padding:6px">Bear</th><th style="border:1px solid #e2e8f0;padding:6px">Base Fair Value</th><th style="border:1px solid #e2e8f0;padding:6px">Bull</th><th style="border:1px solid #e2e8f0;padding:6px">MoS Price</th></tr></thead><tbody><tr><td style="border:1px solid #e2e8f0;padding:6px;text-align:right">${s.bearCase} ${s.currency}</td><td style="border:1px solid #e2e8f0;padding:6px;text-align:right;font-weight:700">${s.baseCase} ${s.currency} (${s.upsidePct}%)</td><td style="border:1px solid #e2e8f0;padding:6px;text-align:right">${s.bullCase} ${s.currency}</td><td style="border:1px solid #e2e8f0;padding:6px;text-align:right">${s.marginOfSafetyPrice} ${s.currency}</td></tr></tbody></table>`;
      }
      return `<section style="margin-bottom:18px;page-break-inside:avoid"><h2 style="font-size:16px;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin:0 0 8px">${esc(blk.heading)}</h2>${blk.body ? `<p style="font-size:13.5px;line-height:1.65;color:#1e293b;margin:0">${esc(blk.body)}</p>` : ''}${extra}</section>`;
    })
    .join('');

  return `<!DOCTYPE html><html lang="${paper.language || 'th'}"><head><meta charset="utf-8"/><title>${esc(paper.title)}</title><style>@page{size:A4;margin:16mm}body{font-family:Inter,'IBM Plex Sans Thai',sans-serif;color:#0f172a;margin:0;padding:24px;background:#fff;max-width:820px;margin-inline:auto}.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin:14px 0 22px;font-size:12.5px}.meta strong{display:block;font-size:15px;margin-top:2px}</style></head><body><div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #2563eb;padding-bottom:10px"><div><div style="font-size:11px;font-weight:700;color:#2563eb;letter-spacing:0.08em">NUGAOM GLOBAL RESEARCH STUDIO · ${esc(paper.status.toUpperCase())} v${paper.version}</div><h1 style="font-size:21px;margin:4px 0 0">${esc(paper.title)}</h1></div><div style="text-align:right;font-size:12px;color:#475569">${esc(paper.researchDate)}<br/>${esc(paper.analystName)}</div></div><div class="meta"><div>Current Price<strong>${paper.headerMeta.currentPrice} ${paper.currency}</strong></div><div>Estimated Fair Value<strong>${paper.headerMeta.fairValue} ${paper.currency} (${paper.headerMeta.upsidePct >= 0 ? '+' : ''}${paper.headerMeta.upsidePct}%)</strong></div><div>Research Score<strong>${paper.headerMeta.researchScore} / 100</strong></div><div>Analytical View<strong>${esc(paper.headerMeta.rating)}</strong></div></div>${blocksHtml}</body></html>`;
}
