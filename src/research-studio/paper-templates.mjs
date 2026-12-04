/**
 * NUGAOM Global Research Studio — Research Paper Templates, Custom Template Trainer & Export Formatters
 * Supports 8 built-in templates + user-trained Custom Templates (persona tone, sections, style guide),
 * traceable live data provenance, analyst consensus, Draft workflow, Clean Text / Compact Social Brief / PDF / HTML / Markdown / Social Card export.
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

function fmtNum(val, digits = 2) {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtSignedPct(val, digits = 1) {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;
}

function formatMetricParts(m = {}, isEn = false) {
  const parts = [];
  const has = (v) => v != null && v !== '' && Number.isFinite(Number(v));
  if (has(m.pe)) parts.push(`P/E ${Number(m.pe).toFixed(1)}x`);
  if (has(m.forwardPe)) parts.push(`Fwd P/E ${Number(m.forwardPe).toFixed(1)}x`);
  if (has(m.pbv)) parts.push(`P/BV ${Number(m.pbv).toFixed(2)}x`);
  if (has(m.evEbitda)) parts.push(`EV/EBITDA ${Number(m.evEbitda).toFixed(1)}x`);
  if (has(m.roe)) parts.push(`ROE ${Number(m.roe).toFixed(1)}%`);
  if (has(m.roic)) parts.push(`ROIC ${Number(m.roic).toFixed(1)}%`);
  if (has(m.revenueGrowth)) {
    parts.push(`${isEn ? 'Rev Growth' : 'รายได้โต'} ${fmtSignedPct(m.revenueGrowth, 1)}`);
  }
  if (has(m.dividendYield)) {
    parts.push(`${isEn ? 'Div Yield' : 'ปันผล'} ${Number(m.dividendYield).toFixed(2)}%`);
  }
  return parts;
}

function trimSentence(text, maxChars = 260) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, maxChars);
  const lastPeriod = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(' '));
  return `${(lastPeriod > maxChars * 0.6 ? cut.slice(0, lastPeriod) : cut).trim()}…`;
}

/**
 * Removes all Markdown syntax (##, **, __, `, ---, > , table pipes) for crisp plain-text copy to LINE/FB/Docs.
 */
export function stripMarkdownFormatting(text) {
  return String(text ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !/^\s*\|?[\s:-]+\|[\s|:-]*$/.test(line)) // drop markdown table separators |---:|
    .filter((line) => !/^\s*[-*_]{3,}\s*$/.test(line)) // drop --- horizontal rules
    .map((line) => {
      let s = line;
      s = s.replace(/^\s*#{1,6}\s+/, ''); // strip # / ## / ### headings
      s = s.replace(/^\s*>\s?/, ''); // strip blockquote >
      s = s.replace(/^\s*[-*]\s+/, '• '); // normalize bullet dashes to clean bullet dot
      s = s.replace(/\*\*(.*?)\*\*/g, '$1'); // strip **bold**
      s = s.replace(/__(.*?)__/g, '$1'); // strip __bold__
      s = s.replace(/`([^`]+)`/g, '$1'); // strip inline `code`
      s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)'); // unwrap markdown links
      if (/^\s*\|.*\|\s*$/.test(s)) {
        s = s
          .replace(/^\s*\|/, '')
          .replace(/\|\s*$/, '')
          .split('|')
          .map((c) => c.trim())
          .filter(Boolean)
          .join(' · ');
      }
      return s.replace(/[ \t]+$/g, '');
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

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
      : '[มุมมอง VI: โฟกัสคุณภาพกำไร กระแสเงินสด และส่วนเผื่อความปลอดภัย] ';
  }
  if (toneId === 'quant-trader') {
    return isEn
      ? '[Quant Trading Lens: Focus on trend structure, liquidity zones, and strict R:R risk limits] '
      : '[มุมมองเทรดเดอร์เชิงปริมาณ: โฟกัสโครงสร้างเทรนด์ แนวรับ–แนวต้าน และ R:R] ';
  }
  if (toneId === 'retail-clear') {
    return isEn
      ? '[Plain-Language Summary] '
      : '[สรุปอ่านง่ายสำหรับนักลงทุน] ';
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
        : templateId === 'quick'
          ? ['summary', 'metrics', 'valuation', 'technical', 'plan', 'catalysts', 'sources']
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
      : `\nเป้านักวิเคราะห์ตลาด (${consensus.source}): เป้าเฉลี่ย ${consensus.targetMean} ${cur} (กรอบ ${consensus.targetLow ?? '—'}–${consensus.targetHigh ?? '—'} จาก ${consensus.analystCount} ราย)`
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
      heading: isEn ? '1. Investment Summary' : '1. บทสรุปการลงทุน',
      body:
        tonePrefix(effectiveTone, isEn) +
        (isEn
          ? `${instrument.name} (${instrument.exchange}:${instrument.symbol}) trades at ${fmtNum(price) ?? price} ${cur}. Model fair value (${valuation?.model || 'DCF'}): ${fmtNum(fair) ?? fair} ${cur} (${fmtSignedPct(upside, 1) || '0%'} vs market). NUGAOM Score: ${overall}/100 (${score?.grade?.label || 'Neutral'}).`
          : `${instrument.nameTh || instrument.name} (${instrument.exchange}:${instrument.symbol}) ราคาปัจจุบัน ${fmtNum(price) ?? price} ${cur} ประเมินมูลค่าเหมาะสม (${valuation?.model || 'Forward P/E'}) ที่ ${fmtNum(fair) ?? fair} ${cur} (${fmtSignedPct(upside, 1) || '0%'}) คะแนน NUGAOM Score ${overall}/100 (${score?.grade?.label || 'Neutral'})`) +
        consensusLine +
        styleGuideNote,
    });
  }

  if (enabledSet.has('score')) {
    const pillarLine = (score?.pillars || [])
      .map((p) => `${p.label.split(' ')[0]} ${p.score}`)
      .join(' · ');
    blocks.push({
      id: `blk-score-${Date.now()}-${seq++}`,
      type: 'score_snapshot',
      heading: isEn ? '2. NUGAOM Research Score Breakdown' : '2. โครงสร้างคะแนน NUGAOM Score',
      body: isEn
        ? `Overall ${overall}/100 (${score?.grade?.label || 'Neutral'}) · Coverage ${score?.dataCoveragePct ?? 100}%${pillarLine ? `\n${pillarLine}` : ''}`
        : `คะแนนรวม ${overall}/100 (${score?.grade?.label || 'Neutral'}) · ความครบถ้วนข้อมูล ${score?.dataCoveragePct ?? 100}%${pillarLine ? `\nรายด้าน: ${pillarLine}` : ''}`,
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
    const profileShort = trimSentence(instrument.profile?.summary, 320);
    blocks.push({
      id: `blk-biz-${Date.now()}-${seq++}`,
      type: 'section',
      heading: isEn ? '3. Business Overview' : '3. ภาพรวมธุรกิจและกลุ่มอุตสาหกรรม',
      body: `${isEn ? 'Sector / Industry' : 'กลุ่มอุตสาหกรรม'}: ${instrument.sector || '—'} · ${instrument.industry || '—'}${profileShort ? `\n${profileShort}` : ''}`,
    });
  }

  if (enabledSet.has('metrics')) {
    const mParts = formatMetricParts(instrument.metrics, isEn);
    blocks.push({
      id: `blk-metrics-${Date.now()}-${seq++}`,
      type: 'metrics_snapshot',
      heading: isEn ? '4. Financial Performance Snapshot' : '4. ตัวเลขพื้นฐานและอัตราส่วนสำคัญ',
      body: mParts.length
        ? mParts.join(' · ')
        : isEn
          ? 'Core valuation ratios are pending upstream disclosure.'
          : 'อยู่ระหว่างรออัปเดตตัวเลขอัตราส่วนงบการเงินจากแหล่งข้อมูลต้นทาง',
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
      heading: isEn ? '5. Valuation (Bear / Base / Bull)' : '5. การประเมินมูลค่า (Bear / Base / Bull)',
      body: isEn
        ? `Model: ${valuation.model} (Rev Growth ${valuation.inputs.revenueGrowth}%, WACC ${valuation.inputs.wacc}%, Terminal ${valuation.inputs.terminalGrowth}%, MoS ${valuation.marginOfSafetyPct}%).`
        : `โมเดล ${valuation.model} (สมมติฐานรายได้โต ${valuation.inputs.revenueGrowth}% · WACC ${valuation.inputs.wacc}% · Terminal ${valuation.inputs.terminalGrowth}% · MoS ${valuation.marginOfSafetyPct}%)`,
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
    const supStr = (technical?.supports || []).slice(0, 3).map((s) => fmtNum(s.price) ?? s.price).join(', ');
    const resStr = (technical?.resistances || []).slice(0, 3).map((r) => fmtNum(r.price) ?? r.price).join(', ');
    const sigLines = (technical?.signals || [])
      .slice(0, 4)
      .map((s) => `• ${s.name}: ${s.reason || s.status}`)
      .join('\n');

    blocks.push({
      id: `blk-tech-${Date.now()}-${seq++}`,
      type: 'section',
      heading: isEn ? '6. Technical Analysis & Key Levels' : '6. กราฟเทคนิคและแนวรับ–แนวต้าน',
      body: technical?.ready
        ? isEn
          ? `Timeframe ${technical.timeframe} · Trend: ${technical.trend} · RSI(14): ${technical.snapshot.rsi14 ?? '—'} · Volume: ${technical.volRatio}x Avg\nSupports: ${supStr || '—'} ${cur}\nResistances: ${resStr || '—'} ${cur}${sigLines ? `\n${sigLines}` : ''}`
          : `ไทม์เฟรม ${technical.timeframe} · แนวโน้ม: ${technical.trend} · RSI(14): ${technical.snapshot.rsi14 ?? '—'} · วอลุ่ม: ${technical.volRatio}x ค่าเฉลี่ย\nแนวรับสำคัญ: ${supStr || '—'} ${cur}\nแนวต้านสำคัญ: ${resStr || '—'} ${cur}${sigLines ? `\n${sigLines}` : ''}`
        : isEn
          ? 'No technical bar snapshot attached yet.'
          : 'ยังไม่มีข้อมูลการวิเคราะห์เทคนิค ณ ขณะสร้างเอกสาร',
    });
  }

  if (enabledSet.has('plan') && tradingPlan?.valid) {
    blocks.push({
      id: `blk-plan-${Date.now()}-${seq++}`,
      type: 'trading_plan_snapshot',
      heading: isEn ? '7. Trading Plan & Risk Sizing' : '7. แผนเทรดและการคุมความเสี่ยง',
      body: isEn
        ? `${tradingPlan.direction} (${tradingPlan.strategy}) · Entry ${fmtNum(tradingPlan.entry) ?? tradingPlan.entry} · SL ${fmtNum(tradingPlan.stopLoss) ?? tradingPlan.stopLoss} · TP1 ${fmtNum(tradingPlan.tp1) ?? tradingPlan.tp1} (1:${tradingPlan.rr1})${tradingPlan.tp2 ? ` · TP2 ${fmtNum(tradingPlan.tp2) ?? tradingPlan.tp2} (1:${tradingPlan.rr2})` : ''} · Size ${tradingPlan.shares.toLocaleString()} shares (Risk ${tradingPlan.actualRiskPct}%)`
        : `ฝั่ง ${tradingPlan.direction} (${tradingPlan.strategy}) · เข้า ${fmtNum(tradingPlan.entry) ?? tradingPlan.entry} · คัท SL ${fmtNum(tradingPlan.stopLoss) ?? tradingPlan.stopLoss} · เป้า 1: ${fmtNum(tradingPlan.tp1) ?? tradingPlan.tp1} (1:${tradingPlan.rr1})${tradingPlan.tp2 ? ` · เป้า 2: ${fmtNum(tradingPlan.tp2) ?? tradingPlan.tp2} (1:${tradingPlan.rr2})` : ''} · ขนาดไม้ ${tradingPlan.shares.toLocaleString()} หุ้น (เสี่ยง ${tradingPlan.actualRiskPct}%)`,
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
    const posHeadlines = (instrument.news || []).filter((n) => n.sentiment === 'Positive').slice(0, 3).map((n) => n.headline);
    const negHeadlines = (instrument.news || []).filter((n) => n.sentiment === 'Negative').slice(0, 3).map((n) => n.headline);
    blocks.push({
      id: `blk-cat-${Date.now()}-${seq++}`,
      type: 'section',
      heading: isEn ? '8. Key Catalysts & Risks' : '8. ปัจจัยหนุนและความเสี่ยงสำคัญ',
      body: isEn
        ? `Catalysts:\n• ${posHeadlines.join('\n• ') || 'Earnings execution & margin expansion'}\n\nKey Risks:\n• ${negHeadlines.join('\n• ') || 'Valuation compression, macro rates, and FX volatility'}`
        : `ปัจจัยหนุน:\n• ${posHeadlines.join('\n• ') || 'การเติบโตของผลประกอบการและการควบคุมอัตรากำไรตามแผน'}\n\nความเสี่ยงที่ต้องติดตาม:\n• ${negHeadlines.join('\n• ') || 'ความผันผวนเศรษฐกิจมหภาค ดอกเบี้ย ค่าเงิน และการปรับลด P/E'}`,
    });
  }

  if (enabledSet.has('sources')) {
    const provLines = (instrument.dataProvenance?.sources || []).map(
      (s) => `• ${isEn ? s.categoryEn : s.category}: ${s.provider} (${s.ticker})`
    );
    const disclaimerText =
      customTemplate?.disclaimer?.trim() ||
      (isEn
        ? 'Disclosure: Prepared for educational research and personal planning only. Not investment advice and does not guarantee future returns.'
        : 'หมายเหตุ: เอกสารเพื่อการศึกษาและวางแผนลงทุนส่วนบุคคล มิใช่คำแนะนำการซื้อขายหลักทรัพย์และไม่รับประกันผลตอบแทน ตัวเลขเป็น Snapshot ณ เวลาที่สร้าง');

    blocks.push({
      id: `blk-sources-${Date.now()}-${seq++}`,
      type: 'citation',
      heading: isEn ? '9. Verified Data Sources & Disclosure' : '9. แหล่งข้อมูลอ้างอิงและคำเตือน',
      body: `${isEn ? 'Data Sources' : 'แหล่งข้อมูลจริง'} (${instrument.updatedAt.slice(0, 16).replace('T', ' ')}):\n${provLines.length ? provLines.join('\n') : `• ${instrument.dataSource} (${instrument.dataDelayLabel})`}\n\n${disclaimerText}`,
    });
  }

  return {
    id: `paper-${instrument.symbol}-${Date.now()}`,
    instrumentId: instrument.id,
    symbol: instrument.symbol,
    exchange: instrument.exchange,
    companyName: instrument.nameTh || instrument.name,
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
      consensusTarget: consensus?.targetMean ?? null,
      consensusCount: consensus?.analystCount ?? null,
    },
    title: isEn
      ? `${instrument.symbol} (${instrument.exchange}) — ${tplLabel}`
      : `บทวิเคราะห์หุ้น ${instrument.symbol} (${instrument.exchange}) — ${tplLabel}`,
    blocks,
    versions: [],
  };
}

/**
 * Clean, zero-markdown executive plain text (no **, no ##, no |---|, deduplicated)
 * Ready to copy-paste into LINE, Facebook, Telegram, Notion, Google Docs, or Word.
 */
export function paperToCleanText(paper) {
  if (!paper) return '';
  const isEn = paper.language === 'en';
  const cur = paper.currency || '';
  const hm = paper.headerMeta || {};
  const upsideStr = fmtSignedPct(hm.upsidePct, 1) || '0.0%';

  const lines = [
    `📊 ${stripMarkdownFormatting(paper.title)}`,
    isEn
      ? `${paper.companyName} (${paper.exchange}:${paper.symbol}) · ${paper.researchDate} · By ${paper.analystName}`
      : `${paper.companyName} (${paper.exchange}:${paper.symbol}) · วันที่ ${paper.researchDate} · โดย ${paper.analystName}`,
    '━━━━━━━━━━━━━━━━━━━━',
    isEn
      ? `💰 Current Price: ${fmtNum(hm.currentPrice) ?? hm.currentPrice} ${cur}`
      : `💰 ราคาปัจจุบัน: ${fmtNum(hm.currentPrice) ?? hm.currentPrice} ${cur}`,
    isEn
      ? `🎯 Model Fair Value: ${fmtNum(hm.fairValue) ?? hm.fairValue} ${cur} (${upsideStr})`
      : `🎯 มูลค่าเหมาะสม (โมเดล): ${fmtNum(hm.fairValue) ?? hm.fairValue} ${cur} (${upsideStr})`,
    isEn
      ? `⭐ NUGAOM Score: ${hm.researchScore}/100 · View: ${hm.rating}`
      : `⭐ คะแนน NUGAOM Score: ${hm.researchScore}/100 · มุมมอง: ${hm.rating}`,
  ];

  if (hm.consensusTarget != null && Number(hm.consensusTarget) > 0) {
    lines.push(
      isEn
        ? `📌 Street Consensus: ${fmtNum(hm.consensusTarget)} ${cur}${hm.consensusCount ? ` (${hm.consensusCount} analysts)` : ''}`
        : `📌 เป้านักวิเคราะห์ตลาด: ${fmtNum(hm.consensusTarget)} ${cur}${hm.consensusCount ? ` (${hm.consensusCount} ราย)` : ''}`
    );
  }

  lines.push('');

  for (const blk of paper.blocks || []) {
    const cleanHeading = stripMarkdownFormatting(blk.heading || (isEn ? 'Section' : 'หัวข้อ'));
    lines.push(`▸ ${cleanHeading}`);

    const cleanBody = stripMarkdownFormatting(blk.body || '');
    if (cleanBody) lines.push(cleanBody);

    if (blk.type === 'chart_snapshot' && blk.snapshot) {
      lines.push(
        isEn
          ? `• Chart: ${blk.snapshot.symbol} (${blk.snapshot.exchange}) · TF ${blk.snapshot.timeframe} · ${blk.snapshot.source || ''}`
          : `• ภาพกราฟ: ${blk.snapshot.symbol} (${blk.snapshot.exchange}) · TF ${blk.snapshot.timeframe} · ${blk.snapshot.source || ''}`
      );
    }

    if (blk.type === 'valuation_snapshot' && blk.snapshot) {
      const s = blk.snapshot;
      lines.push(
        isEn
          ? `• Range: Bear ${fmtNum(s.bearCase) ?? s.bearCase} · Base ${fmtNum(s.baseCase) ?? s.baseCase} (${fmtSignedPct(s.upsidePct, 1) || '0%'}) · Bull ${fmtNum(s.bullCase) ?? s.bullCase} · MoS ${fmtNum(s.marginOfSafetyPrice) ?? s.marginOfSafetyPrice} ${s.currency}`
          : `• กรอบมูลค่า: Bear ${fmtNum(s.bearCase) ?? s.bearCase} · Base ${fmtNum(s.baseCase) ?? s.baseCase} (${fmtSignedPct(s.upsidePct, 1) || '0%'}) · Bull ${fmtNum(s.bullCase) ?? s.bullCase} · จุดปลอดภัย MoS ${fmtNum(s.marginOfSafetyPrice) ?? s.marginOfSafetyPrice} ${s.currency}`
      );
    }

    // Avoid repeating trading plan if body already contains Entry/SL summary
    if (blk.type === 'trading_plan_snapshot' && blk.snapshot && !cleanBody) {
      const p = blk.snapshot;
      lines.push(
        isEn
          ? `• ${p.direction} (${p.strategy}) · Entry ${p.entry} · SL ${p.stopLoss} · TP1 ${p.tp1} (1:${p.rr1}) · Size ${p.shares} shares · Risk ${p.actualRiskPct}%`
          : `• ฝั่ง ${p.direction} (${p.strategy}) · เข้า ${p.entry} · คัท SL ${p.stopLoss} · เป้า 1: ${p.tp1} (1:${p.rr1}) · ${p.shares} หุ้น · เสี่ยง ${p.actualRiskPct}%`
      );
    }

    lines.push('');
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Concise, scannable 1-screen Social / LINE / Facebook brief (ZERO **, ##, or table clutter).
 */
export function paperToCompactBrief(paper) {
  if (!paper) return '';
  const isEn = paper.language === 'en';
  const cur = paper.currency || '';
  const hm = paper.headerMeta || {};
  const blocks = paper.blocks || [];
  const upsideStr = fmtSignedPct(hm.upsidePct, 1) || '0.0%';

  const metricsBlk = blocks.find((b) => b.type === 'metrics_snapshot');
  const valBlk = blocks.find((b) => b.type === 'valuation_snapshot');
  const planBlk = blocks.find((b) => b.type === 'trading_plan_snapshot');
  const techBlk = blocks.find((b) => /technical|เทคนิค/i.test(b.heading || ''));
  const catBlk = blocks.find((b) => /catalyst|ปัจจัยหนุน/i.test(b.heading || ''));

  const lines = [
    isEn
      ? `📊 ${paper.symbol} (${paper.exchange}) — Quick Research Brief`
      : `📊 สรุปหุ้น ${paper.symbol} (${paper.exchange}) · ${paper.researchDate}`,
    `${paper.companyName}`,
    '━━━━━━━━━━━━━━━',
    isEn
      ? `💰 Price: ${fmtNum(hm.currentPrice) ?? hm.currentPrice} ${cur} → Fair Value: ${fmtNum(hm.fairValue) ?? hm.fairValue} ${cur} (${upsideStr})`
      : `💰 ราคา ${fmtNum(hm.currentPrice) ?? hm.currentPrice} ${cur} → เป้าโมเดล ${fmtNum(hm.fairValue) ?? hm.fairValue} ${cur} (${upsideStr})`,
    isEn
      ? `⭐ NUGAOM Score: ${hm.researchScore}/100 · ${hm.rating}`
      : `⭐ คะแนน NUGAOM Score: ${hm.researchScore}/100 · ${hm.rating}`,
  ];

  if (hm.consensusTarget != null && Number(hm.consensusTarget) > 0) {
    lines.push(
      isEn
        ? `📌 Street Consensus: ${fmtNum(hm.consensusTarget)} ${cur}${hm.consensusCount ? ` (${hm.consensusCount} analysts)` : ''}`
        : `📌 เป้านักวิเคราะห์ตลาด: ${fmtNum(hm.consensusTarget)} ${cur}${hm.consensusCount ? ` (${hm.consensusCount} ราย)` : ''}`
    );
  }

  if (metricsBlk?.snapshot) {
    const parts = formatMetricParts(metricsBlk.snapshot, isEn).slice(0, 5);
    if (parts.length) {
      lines.push('');
      lines.push(isEn ? '▸ Key Fundamentals' : '▸ ตัวเลขพื้นฐานเด่น');
      lines.push(`• ${parts.join(' · ')}`);
    }
  }

  if (valBlk?.snapshot) {
    const s = valBlk.snapshot;
    lines.push(
      isEn
        ? `• Valuation (${s.model}): Bear ${fmtNum(s.bearCase) ?? s.bearCase} | Base ${fmtNum(s.baseCase) ?? s.baseCase} | Bull ${fmtNum(s.bullCase) ?? s.bullCase} ${s.currency}`
        : `• กรอบมูลค่า (${s.model}): Bear ${fmtNum(s.bearCase) ?? s.bearCase} | Base ${fmtNum(s.baseCase) ?? s.baseCase} | Bull ${fmtNum(s.bullCase) ?? s.bullCase} ${s.currency}`
    );
  }

  if (techBlk?.body || planBlk?.snapshot) {
    lines.push('');
    lines.push(isEn ? '▸ Technical & Trade Plan' : '▸ เทคนิค & แผนเทรด');
    if (techBlk?.body) {
      const techLines = stripMarkdownFormatting(techBlk.body).split('\n').filter(Boolean).slice(0, 3);
      for (const tl of techLines) lines.push(`• ${tl.replace(/^•\s*/, '')}`);
    }
    if (planBlk?.snapshot) {
      const p = planBlk.snapshot;
      lines.push(
        isEn
          ? `• Plan: ${p.direction} · Entry ${fmtNum(p.entry) ?? p.entry} · SL ${fmtNum(p.stopLoss) ?? p.stopLoss} · TP1 ${fmtNum(p.tp1) ?? p.tp1} (1:${p.rr1})`
          : `• แผน: ${p.direction} · เข้า ${fmtNum(p.entry) ?? p.entry} · คัท SL ${fmtNum(p.stopLoss) ?? p.stopLoss} · เป้า TP1 ${fmtNum(p.tp1) ?? p.tp1} (1:${p.rr1})`
      );
    }
  }

  if (catBlk?.body) {
    const cleanCat = stripMarkdownFormatting(catBlk.body)
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('•'))
      .slice(0, 3);
    if (cleanCat.length) {
      lines.push('');
      lines.push(isEn ? '▸ Key Watchpoints' : '▸ ประเด็นติดตาม');
      lines.push(...cleanCat);
    }
  }

  lines.push('');
  lines.push(
    isEn
      ? `⚠️ Educational research snapshot (${paper.analystName}) — Not investment advice.`
      : `⚠️ สรุปเพื่อการศึกษาและวางแผนส่วนบุคคล (${paper.analystName}) ไม่ใช่คำแนะนำการซื้อขาย · NUGAOM Research Studio`
  );

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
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
    if (blk.type === 'trading_plan_snapshot' && blk.snapshot && !blk.body) {
      const p = blk.snapshot;
      lines.push(`- **${p.direction} (${p.strategy})** | Entry: ${p.entry} | SL: ${p.stopLoss} | TP1: ${p.tp1} (1:${p.rr1}) | TP2: ${p.tp2} (1:${p.rr2}) | Size: ${p.shares} shares | Risk: ${p.actualRiskPct}%`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function paperToHtml(paper) {
  const isEn = paper.language === 'en';
  const esc = (s) =>
    stripMarkdownFormatting(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');

  const blocksHtml = (paper.blocks || [])
    .map((blk) => {
      let extra = '';
      if (blk.type === 'chart_snapshot' && blk.snapshot?.dataUrl) {
        extra = `<figure style="margin:12px 0"><img src="${blk.snapshot.dataUrl}" alt="${esc(blk.heading)}" style="width:100%;border-radius:8px;border:1px solid #e2e8f0"/><figcaption style="font-size:12px;color:#475569;margin-top:4px">${esc(blk.snapshot.symbol)} · ${esc(blk.snapshot.timeframe)} · ${esc(blk.snapshot.source || '')}</figcaption></figure>`;
      } else if (blk.type === 'metrics_snapshot' && blk.snapshot) {
        const s = blk.snapshot;
        const cells = [
          ['P/E', s.pe != null ? `${Number(s.pe).toFixed(1)}x` : null],
          ['Fwd P/E', s.forwardPe != null ? `${Number(s.forwardPe).toFixed(1)}x` : null],
          ['P/BV', s.pbv != null ? `${Number(s.pbv).toFixed(2)}x` : null],
          ['ROE', s.roe != null ? `${Number(s.roe).toFixed(1)}%` : null],
          [isEn ? 'Div Yield' : 'ปันผล', s.dividendYield != null ? `${Number(s.dividendYield).toFixed(2)}%` : null],
        ].filter(([, v]) => v != null);
        if (cells.length) {
          extra = `<table class="tbl"><thead><tr>${cells.map(([k]) => `<th>${k}</th>`).join('')}</tr></thead><tbody><tr>${cells.map(([, v]) => `<td style="text-align:right;font-weight:700">${v}</td>`).join('')}</tr></tbody></table>`;
        }
      } else if (blk.type === 'valuation_snapshot' && blk.snapshot) {
        const s = blk.snapshot;
        extra = `<table class="tbl"><thead><tr><th>Bear Case</th><th>Base (Fair Value)</th><th>Bull Case</th><th>Margin of Safety</th></tr></thead><tbody><tr><td style="text-align:right">${fmtNum(s.bearCase) ?? s.bearCase} ${s.currency}</td><td style="text-align:right;font-weight:700;color:#0284c7">${fmtNum(s.baseCase) ?? s.baseCase} ${s.currency} (${fmtSignedPct(s.upsidePct, 1) || '0%'})</td><td style="text-align:right;color:#059669">${fmtNum(s.bullCase) ?? s.bullCase} ${s.currency}</td><td style="text-align:right">${fmtNum(s.marginOfSafetyPrice) ?? s.marginOfSafetyPrice} ${s.currency}</td></tr></tbody></table>`;
      } else if (blk.type === 'trading_plan_snapshot' && blk.snapshot) {
        const p = blk.snapshot;
        extra = `<table class="tbl"><thead><tr><th>${isEn ? 'Entry' : 'จุดเข้า'}</th><th>Stop Loss</th><th>TP1</th><th>${isEn ? 'Position' : 'ขนาดไม้'}</th><th>${isEn ? 'Risk' : 'ความเสี่ยง'}</th></tr></thead><tbody><tr><td style="text-align:right;font-weight:700">${fmtNum(p.entry) ?? p.entry}</td><td style="text-align:right;color:#dc2626">${fmtNum(p.stopLoss) ?? p.stopLoss}</td><td style="text-align:right;color:#059669">${fmtNum(p.tp1) ?? p.tp1} (1:${p.rr1})</td><td style="text-align:right">${Number(p.shares || 0).toLocaleString()}</td><td style="text-align:right">${p.actualRiskPct}%</td></tr></tbody></table>`;
      }

      const hideBody = blk.type === 'metrics_snapshot' && extra;
      return `<section style="margin-bottom:18px;page-break-inside:avoid"><h2 style="font-size:15.5px;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin:0 0 8px">${esc(blk.heading)}</h2>${!hideBody && blk.body ? `<p style="font-size:13px;line-height:1.68;color:#1e293b;margin:0 0 6px">${esc(blk.body)}</p>` : ''}${extra}</section>`;
    })
    .join('');

  return `<!DOCTYPE html><html lang="${paper.language || 'th'}"><head><meta charset="utf-8"/><title>${esc(paper.title)}</title><style>@page{size:A4;margin:15mm}body{font-family:'IBM Plex Sans Thai','Prompt',Inter,sans-serif;color:#0f172a;margin:0;padding:24px;background:#fff;max-width:820px;margin-inline:auto}.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin:14px 0 22px;font-size:12px}.meta strong{display:block;font-size:14.5px;margin-top:2px}.tbl{width:100%;border-collapse:collapse;margin:8px 0;font-size:12.5px}.tbl th{background:#f8fafc;border:1px solid #e2e8f0;padding:6px 8px;text-align:left;color:#475569}.tbl td{border:1px solid #e2e8f0;padding:6px 8px}</style></head><body><div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0284c7;padding-bottom:10px"><div><div style="font-size:11px;font-weight:700;color:#0284c7;letter-spacing:0.08em">NUGAOM GLOBAL RESEARCH STUDIO · ${esc(paper.status.toUpperCase())} v${paper.version}</div><h1 style="font-size:20px;margin:4px 0 0">${esc(paper.title)}</h1></div><div style="text-align:right;font-size:12px;color:#475569">${esc(paper.researchDate)}<br/>${esc(paper.analystName)}</div></div><div class="meta"><div>${isEn ? 'Current Price' : 'ราคาปัจจุบัน'}<strong>${fmtNum(paper.headerMeta.currentPrice) ?? paper.headerMeta.currentPrice} ${paper.currency}</strong></div><div>${isEn ? 'Model Fair Value' : 'มูลค่าเหมาะสม'}<strong>${fmtNum(paper.headerMeta.fairValue) ?? paper.headerMeta.fairValue} ${paper.currency} (${fmtSignedPct(paper.headerMeta.upsidePct, 1) || '0%'})</strong></div><div>NUGAOM Score<strong>${paper.headerMeta.researchScore} / 100</strong></div><div>${isEn ? 'Analytical View' : 'มุมมองวิเคราะห์'}<strong>${esc(paper.headerMeta.rating)}</strong></div></div>${blocksHtml}</body></html>`;
}
