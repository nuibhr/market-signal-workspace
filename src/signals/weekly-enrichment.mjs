// Weekly review enrichment utilities:
// - Filter out stale/delisted tickers whose latest candle lags the market window end date
// - Generate plain-Thai per-stock technical analysis, Risk:Reward guidance & regime context

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDayMs(dayStr) {
  if (!dayStr || typeof dayStr !== 'string') return NaN;
  const ts = Date.parse(`${dayStr.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(ts) ? ts : NaN;
}

export function isFreshForMarketWindow(endDay, marketEndDay, maxLagDays = 10) {
  const endMs = parseDayMs(endDay);
  const marketMs = parseDayMs(marketEndDay);
  if (!Number.isFinite(endMs) || !Number.isFinite(marketMs)) return true;
  return marketMs - endMs <= maxLagDays * DAY_MS;
}

function formatNum(val, digits = 2) {
  return Number.isFinite(Number(val)) ? Number(val).toFixed(digits) : '—';
}

export function buildMoverAnalysisNote(item) {
  const parts = [];
  const ret = Number(item?.return5dPct);
  const peak = Number(item?.peak5dPct);
  const rvol = Number(item?.rvol5d);
  const distRes =
    Number.isFinite(item?.resistance) && Number.isFinite(item?.endPrice) && item.endPrice > 0
      ? ((item.resistance - item.endPrice) / item.endPrice) * 100
      : null;

  parts.push(item?.uptrend ? 'ยืนทรงขาขึ้นต่อเนื่อง' : 'รีบาวด์จากกรอบฐานราคา');

  if (Number.isFinite(rvol) && rvol >= 1.5) {
    parts.push(`วอลุ่มเด่น ${rvol.toFixed(1)}x`);
  } else if (Number.isFinite(rvol) && rvol > 0) {
    parts.push(`วอลุ่ม ${rvol.toFixed(1)}x`);
  }

  if (Number.isFinite(peak) && Number.isFinite(ret) && peak - ret >= 3) {
    parts.push(`ทำจุดสูงสุด +${peak.toFixed(1)}% แล้วพักตัว`);
  }

  if (distRes != null) {
    parts.push(distRes <= 1.5 ? 'จ่อทดสอบแนวต้าน' : `ระยะถึงต้าน +${distRes.toFixed(1)}%`);
  }
  return parts.join(' · ');
}

export function buildGuidanceAnalysisNote(item) {
  const entry = Number(item?.entry);
  const sl = Number(item?.stopLoss);
  const tp1 = Number(item?.tp1);
  const endPrice = Number(item?.endPrice);
  const rvol = Number(item?.rvol5d);

  const riskPct =
    Number.isFinite(entry) && Number.isFinite(sl) && entry > 0 && entry > sl
      ? ((entry - sl) / entry) * 100
      : null;
  const rrRatio =
    Number.isFinite(entry) && Number.isFinite(sl) && Number.isFinite(tp1) && entry > sl
      ? (tp1 - entry) / (entry - sl)
      : null;

  const entryDiffPct =
    Number.isFinite(endPrice) && Number.isFinite(entry) && endPrice > 0
      ? ((entry - endPrice) / endPrice) * 100
      : null;

  const parts = [item?.nearSupport ? 'พักใกล้โซนแนวรับ' : 'ยืนทรงแกร่งกว่าตลาด'];
  if (entryDiffPct != null) {
    if (entryDiffPct <= -0.5) parts.push(`รอย่อรับ ${formatNum(entry)}`);
    else if (entryDiffPct >= 0.5) parts.push(`รอยืนเหนือ ${formatNum(entry)}`);
    else parts.push(`ใกล้จุดแผน ${formatNum(entry)}`);
  }
  if (riskPct != null) parts.push(`SL ${riskPct.toFixed(1)}%`);
  if (rrRatio != null) parts.push(`R:R 1:${rrRatio.toFixed(1)}`);
  if (Number.isFinite(rvol) && rvol >= 1.2) parts.push(`วอลุ่ม ${rvol.toFixed(1)}x`);
  return parts.join(' · ');
}

export function buildDipAnalysisNote(item) {
  const ret = Number(item?.return5dPct);
  const parts = [item?.uptrend ? 'พักฐานในเทรนด์ขาขึ้น' : 'อ่อนตัวรอดูจุดสร้างฐาน'];
  if (Number.isFinite(ret)) parts.push(`5D ${ret.toFixed(1)}%`);
  if (item?.nearSupport && Number.isFinite(item?.low5)) {
    parts.push(`แนวรับ ${formatNum(item.low5)}`);
  }
  return parts.join(' · ');
}

export function buildMarketRegimeContext(summary = {}) {
  const adv = Number(summary.advancers ?? 0);
  const dec = Number(summary.decliners ?? 0);
  const total = Math.max(1, adv + dec);
  const breadthPct = Math.round((adv / total) * 100);
  const avgRet = Number(summary.avgReturn5dPct ?? 0);
  const wr = Number(summary.backtestWinRate ?? 0);
  const pf = Number(summary.profitFactor ?? 0);

  let regimeLabel = 'ภาวะตลาดแกว่งตัวเลือกหุ้น';
  let regimeAdvice = 'เน้นคัดเฉพาะตัวที่ยืนแนวโน้มดีและคุมความเสี่ยงต่อไม้ให้สั้น';
  if (breadthPct < 30 || avgRet <= -2.5) {
    regimeLabel = 'ภาวะตลาดพักฐานกว้าง (Risk-Off)';
    regimeAdvice = 'ตลาดส่วนใหญ่ลงทำให้โอกาสชนะสั้นต่ำกว่าปกติ — เน้นถือเงินสดและลดขนาดไม้';
  } else if (breadthPct >= 60 && avgRet >= 1.5) {
    regimeLabel = 'ภาวะตลาดแข็งแกร่งกระจายตัว (Risk-On)';
    regimeAdvice = 'แรงซื้อกระจายหลายกลุ่ม เหมาะเน้นหุ้นนำตลาดและปล่อยกำไรวิ่งต่อ';
  }

  const systemHealth =
    Number.isFinite(pf) && pf >= 1
      ? `ระบบหลัก Win Rate ${wr ? `${wr.toFixed(1)}%` : '—'} (PF ${pf.toFixed(2)}x)`
      : `ระบบคุมขาดทุนสั้นช่วงตลาดผันผวน`;

  return {
    breadthPct,
    regimeLabel,
    regimeAdvice,
    winRateContext: `${regimeAdvice} · ${systemHealth}`,
  };
}

export function enrichWeeklyItem(item, kind = 'mover') {
  if (!item || typeof item !== 'object') return item;
  const entry = Number(item.entry);
  const sl = Number(item.stopLoss);
  const tp1 = Number(item.tp1);
  const riskPct =
    Number.isFinite(entry) && Number.isFinite(sl) && entry > 0 && entry > sl
      ? Number((((entry - sl) / entry) * 100).toFixed(2))
      : item.riskPct ?? null;
  const rrRatio =
    Number.isFinite(entry) && Number.isFinite(sl) && Number.isFinite(tp1) && entry > sl
      ? Number(((tp1 - entry) / (entry - sl)).toFixed(2))
      : item.rrRatio ?? null;

  let analysisNote = item.analysisNote || '';
  if (!analysisNote) {
    if (kind === 'guidance') analysisNote = buildGuidanceAnalysisNote(item);
    else if (kind === 'dip') analysisNote = buildDipAnalysisNote(item);
    else analysisNote = buildMoverAnalysisNote(item);
  }
  const guidanceNote = kind === 'guidance' ? analysisNote : item.guidanceNote || buildGuidanceAnalysisNote(item);

  return {
    ...item,
    riskPct,
    rrRatio,
    analysisNote,
    guidanceNote,
  };
}

export function enrichWeeklyReport(report) {
  if (!report || !Array.isArray(report.markets)) return report;
  const markets = report.markets.map(m => {
    const marketEndDay = m?.summary?.dateRange?.to;
    const filterFresh = arr =>
      (Array.isArray(arr) ? arr : []).filter(item =>
        isFreshForMarketWindow(item?.endDay, marketEndDay, 10)
      );

    const missedMovers = filterFresh(m.missedMovers).map(it => enrichWeeklyItem(it, 'mover'));
    const nextWeekGuidance = filterFresh(m.nextWeekGuidance).map(it => enrichWeeklyItem(it, 'guidance'));
    const dipPullbacks = filterFresh(m.dipPullbacks).map(it => enrichWeeklyItem(it, 'dip'));

    // Also ensure triggeredWinners & protectedStops always have clean analysis/outcome text
    const ensureTradeNotes = t => {
      if (!t || typeof t !== 'object') return t;
      const riskPct =
        t.riskPct ??
        (Number.isFinite(t.entry) && Number.isFinite(t.sl) && t.entry > 0
          ? Number((((t.entry - t.sl) / t.entry) * 100).toFixed(2))
          : null);
      const analysisNote =
        t.analysisNote ||
        `Stage 2 (${t.setup || 'BREAKOUT'}) · คุม SL ${riskPct != null ? `${riskPct.toFixed(1)}%` : 'ตามแผน'}`;
      const outcomeNote =
        t.outcomeNote ||
        `${t.netR >= 0 ? 'ปิดกำไร' : 'ปิดคัทตามวินัย'} ${t.netR >= 0 ? '+' : ''}${Number(t.netR || 0).toFixed(2)}R (${t.returnPct >= 0 ? '+' : ''}${Number(t.returnPct || 0).toFixed(1)}%)`;
      return { ...t, riskPct, analysisNote, outcomeNote };
    };

    const regime = buildMarketRegimeContext(m.summary);
    return {
      ...m,
      summary: {
        ...m.summary,
        ...regime,
      },
      missedMovers,
      nextWeekGuidance,
      dipPullbacks,
      triggeredWinners: (m.triggeredWinners || []).map(ensureTradeNotes),
      protectedStops: (m.protectedStops || []).map(ensureTradeNotes),
    };
  });

  return {
    ...report,
    markets,
  };
}
