// Pro LINE group copy formatters (no private wallet/budget disclosure on group shares).

const DEFAULT_ORIGIN = 'https://nugaom.io';

function fmtNum(value, decimals = 2) {
  return Number.isFinite(Number(value))
    ? Number(value).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : '—';
}

function fmtPct(base, target) {
  const b = Number(base);
  const t = Number(target);
  if (!Number.isFinite(b) || !Number.isFinite(t) || b <= 0) return null;
  const pct = ((t - b) / b) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

export function chartUrlForSymbol({ market = 'thai', symbol, origin = DEFAULT_ORIGIN } = {}) {
  const cleanMarket = ['thai', 'dr', 'us', 'tfex'].includes(market) ? market : 'thai';
  const cleanSym = String(symbol || '').trim().toUpperCase();
  if (!cleanSym) return `${origin}/${cleanMarket}`;
  return `${origin}/${cleanMarket}?symbol=${encodeURIComponent(cleanSym)}#chart-panel`;
}

export function formatProLineTradePlan({
  market = 'thai',
  symbol,
  name,
  section,
  price,
  changePct,
  entry,
  stopLoss,
  tp1,
  tp2,
  stage,
  score,
  rvol,
  smcTags = [],
  criteriaPassed = [],
  origin = DEFAULT_ORIGIN,
} = {}) {
  const unit = market === 'us' ? '$' : '฿';
  const sym = String(symbol || '').toUpperCase();
  const marketTag = market === 'dr' ? 'DR80' : market === 'us' ? 'US Equity' : section === 'MAI_INITIAL' ? 'mai' : 'SET';

  const setupParts = [];
  if (stage === 2) setupParts.push('Stage 2 ขาขึ้น');
  else if (stage === 1) setupParts.push('Stage 1 สะสมฐาน');
  if (Array.isArray(smcTags) && smcTags.length) setupParts.push(smcTags.slice(0, 2).join(' · '));
  if (Number.isFinite(score)) setupParts.push(`Score ${score}/8`);
  if (Number.isFinite(rvol) && rvol >= 1.2) setupParts.push(`RVOL ${Number(rvol).toFixed(1)}×`);

  const slPct = fmtPct(entry, stopLoss);
  const tp1Pct = fmtPct(entry, tp1);
  const tp2Pct = fmtPct(entry, tp2);
  const chgText = Number.isFinite(Number(changePct))
    ? ` (${Number(changePct) >= 0 ? '+' : ''}${Number(changePct).toFixed(2)}%)`
    : '';

  const lines = [
    `📊 แผนเทรด ${sym} · ${marketTag}${name && name !== sym ? ` (${name})` : ''}`,
    ...(setupParts.length ? [`🏷️ Setup: ${setupParts.join(' | ')}`] : []),
    `💰 ราคาล่าสุด: ${unit}${fmtNum(price)}${chgText}`,
    '━━━━━━━━━━━━━━',
    `🟢 โซนรับ (Entry): ${unit}${fmtNum(entry)}`,
    `🔴 จุดคัท (SL): ${unit}${fmtNum(stopLoss)}${slPct ? ` (${slPct})` : ''}`,
    `🎯 เป้า TP1 (1.5R): ${unit}${fmtNum(tp1)}${tp1Pct ? ` (${tp1Pct})` : ''}`,
    ...(Number.isFinite(Number(tp2)) ? [`🚀 เป้า TP2 (2.5R): ${unit}${fmtNum(tp2)}${tp2Pct ? ` (${tp2Pct})` : ''}`] : []),
  ];

  if (Array.isArray(criteriaPassed) && criteriaPassed.length) {
    lines.push(`✅ เหตุผล: ${criteriaPassed.slice(0, 3).join(' · ')}`);
  }

  lines.push('━━━━━━━━━━━━━━');
  lines.push(`🔗 กราฟ & แผนสด: ${chartUrlForSymbol({ market, symbol: sym, origin })}`);
  lines.push('⚠️ แผนอ้างอิง SL แคบ + แบ่งขาย TP1 ที่ 1.5R โปรดคุมเสี่ยงก่อนเข้าออเดอร์');
  return lines.join('\n');
}

export function formatPersonalTradePlan({
  market = 'thai',
  symbol,
  price,
  entry,
  stopLoss,
  tp1,
  tp2,
  units,
  unitLabel = 'หุ้น',
  capitalThb,
  riskThb,
  tp1Thb,
  modeLabel = 'คุมเสี่ยง 2R',
} = {}) {
  const unit = market === 'us' ? '$' : '฿';
  const sym = String(symbol || '').toUpperCase();
  const slPct = fmtPct(entry, stopLoss);
  return [
    `📝 บันทึกแผนส่วนตัว · ${sym} (${modeLabel})`,
    `• ราคาปัจจุบัน: ${unit}${fmtNum(price)}`,
    `• ขนาดไม้: ${Number(units || 0).toLocaleString('th-TH')} ${unitLabel} (ใช้เงิน ฿${Math.round(Number(capitalThb || 0)).toLocaleString('th-TH')})`,
    `• Entry: ${unit}${fmtNum(entry)} | SL: ${unit}${fmtNum(stopLoss)}${slPct ? ` (${slPct})` : ''} | เสี่ยง 1R: -฿${Math.round(Number(riskThb || 0)).toLocaleString('th-TH')}`,
    `• TP1 (1.5R): ${unit}${fmtNum(tp1)} (+฿${Math.round(Number(tp1Thb || 0)).toLocaleString('th-TH')})${Number.isFinite(Number(tp2)) ? ` | TP2 (2.5R): ${unit}${fmtNum(tp2)}` : ''}`,
  ].join('\n');
}

export function formatPlaybookLineSummary({
  market = 'thai',
  roundLabel = 'โพยประจำรอบ',
  picks = [],
  postId = null,
  origin = DEFAULT_ORIGIN,
} = {}) {
  const unit = market === 'us' ? '$' : '฿';
  const marketName = market === 'dr' ? 'DR80' : market === 'us' ? 'หุ้นสหรัฐฯ' : 'หุ้นไทย SET';
  const statusMap = {
    WAITING: 'รอเข้า',
    ENTERED: 'เข้าแล้ว',
    TARGET: 'ถึงเป้า 🎯',
    STOP: 'โดนคัท 🔴',
    REVIEW: 'รอตรวจ',
    EXPIRED: 'หมดอายุ',
    ENDED: 'จบรอบ',
  };
  const header = `📣 สรุปโพย ${marketName} · ${roundLabel}`;
  const body = (picks || []).slice(0, 5).map((p, idx) => {
    const tag = statusMap[p.status] || p.status;
    const chg = Number.isFinite(p.changePct) ? ` (${p.changePct >= 0 ? '+' : ''}${p.changePct.toFixed(2)}%)` : '';
    return `${idx + 1}. #${p.symbol} [${tag}]${chg}\n   รับ ${unit}${fmtNum(p.entry)} | เป้า ${unit}${fmtNum(p.tp1)} | คัท ${unit}${fmtNum(p.sl)}`;
  });
  const link = `${origin}/playbook?market=${encodeURIComponent(market)}${postId ? `&post=${encodeURIComponent(postId)}` : ''}`;
  return [header, '━━━━━━━━━━━━━━', ...body, '━━━━━━━━━━━━━━', `🔗 ติดตามผลแท่ง 15m สด: ${link}`].join('\n');
}
