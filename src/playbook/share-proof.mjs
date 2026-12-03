import { PLAYBOOK_ROUNDS, playbookHref } from './links.mjs';

const MARKET_META = {
  thai: {
    label: 'หุ้นไทย (SET / mai)',
    shortLabel: 'หุ้นไทย',
    emoji: '🇹🇭',
    accent: '#53d6aa',
    accentDark: 'rgba(83, 214, 170, 0.18)',
    currencyPrefix: '฿',
  },
  dr: {
    label: 'DR80 หุ้นโลก',
    shortLabel: 'DR80',
    emoji: '🌏',
    accent: '#f2be62',
    accentDark: 'rgba(242, 190, 98, 0.18)',
    currencyPrefix: '฿',
  },
  us: {
    label: 'หุ้นสหรัฐฯ (US)',
    shortLabel: 'หุ้นสหรัฐฯ',
    emoji: '🇺🇸',
    accent: '#38bdf8',
    accentDark: 'rgba(56, 189, 248, 0.18)',
    currencyPrefix: '$',
  },
};

const STATUS_META = {
  TARGET: { label: '🎯 ถึงเป้า TP1', short: '🎯 ถึงเป้า TP1', color: '#53d6aa', bg: 'rgba(83, 214, 170, 0.2)', rank: 5 },
  ENTERED: { label: '⚡ เข้าแผนแล้ว', short: '⚡ เข้าแผน', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.2)', rank: 4 },
  WAITING: { label: '⏳ รอเข้าโซน', short: '⏳ รอเข้า', color: '#f2be62', bg: 'rgba(242, 190, 98, 0.18)', rank: 2 },
  ENDED: { label: '✓ ครบเวลาติดตาม', short: '✓ จบรอบ', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.16)', rank: 2 },
  REVIEW: { label: '🔍 รอตรวจสอบ', short: '🔍 รอตรวจ', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.18)', rank: 1 },
  EXPIRED: { label: '⌛ หมดรอบ', short: '⌛ หมดรอบ', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.15)', rank: 1 },
  STOP: { label: '🛑 แตะจุดคัท SL', short: '🛑 คัท SL', color: '#fa7185', bg: 'rgba(250, 113, 133, 0.18)', rank: 0 },
};

const numFmt = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 });
const pctFmt = new Intl.NumberFormat('th-TH', { signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const timeFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatPlaybookPrice(market, value) {
  if (!Number.isFinite(Number(value))) return '—';
  const meta = MARKET_META[market] || MARKET_META.thai;
  return `${meta.currencyPrefix}${numFmt.format(Number(value))}`;
}

export function formatPlaybookTime(ms) {
  if (!ms) return '—';
  return `${timeFmt.format(new Date(ms))} น.`;
}

/**
 * Summarize real tracked outcomes across recent sent Playbook rounds.
 * Uses ONLY real persisted Playbook rows (zero fabricated figures).
 */
export function summarizePlaybookProof(posts = []) {
  const list = Array.isArray(posts) ? posts : [];
  const flat = [];
  for (const post of list) {
    for (const pick of post.picks || []) {
      flat.push({
        ...pick,
        postId: post.id,
        round: post.round,
        roundLabel: PLAYBOOK_ROUNDS[post.round] || post.round,
        publishedAt: post.publishedAt,
      });
    }
  }

  // Deduplicate by symbol, keeping the highest-priority tracked outcome (TARGET > ENTERED > highest changePct > newest)
  const bestBySymbol = new Map();
  for (const item of flat) {
    const prev = bestBySymbol.get(item.symbol);
    if (!prev) {
      bestBySymbol.set(item.symbol, item);
      continue;
    }
    const prevRank = STATUS_META[prev.status]?.rank ?? 0;
    const nextRank = STATUS_META[item.status]?.rank ?? 0;
    const prevChg = Number.isFinite(prev.changePct) ? prev.changePct : -999;
    const nextChg = Number.isFinite(item.changePct) ? item.changePct : -999;
    if (nextRank > prevRank || (nextRank === prevRank && nextChg > prevChg)) {
      bestBySymbol.set(item.symbol, item);
    }
  }

  const uniquePicks = [...bestBySymbol.values()];
  const targetCount = uniquePicks.filter((p) => p.status === 'TARGET').length;
  const enteredCount = uniquePicks.filter((p) => p.status === 'ENTERED').length;
  const waitingCount = uniquePicks.filter((p) => p.status === 'WAITING').length;
  const stopCount = uniquePicks.filter((p) => p.status === 'STOP').length;
  const positiveCount = uniquePicks.filter((p) => Number.isFinite(p.changePct) && p.changePct > 0).length;
  const decidedCount = targetCount + stopCount;
  const winRatePct = decidedCount > 0 ? Math.round((targetCount / decidedCount) * 100) : null;

  const sortedProof = [...uniquePicks].sort((a, b) => {
    const rA = STATUS_META[a.status]?.rank ?? 0;
    const rB = STATUS_META[b.status]?.rank ?? 0;
    if (rB !== rA) return rB - rA;
    const cA = Number.isFinite(a.changePct) ? a.changePct : -999;
    const cB = Number.isFinite(b.changePct) ? b.changePct : -999;
    if (cB !== cA) return cB - cA;
    return (b.publishedAt || 0) - (a.publishedAt || 0);
  });

  // Prefer winners / active positive movers first; fall back cleanly to latest tracked items if none settled yet
  const highlightPicks = sortedProof.filter((p) => p.status === 'TARGET' || p.status === 'ENTERED' || (Number.isFinite(p.changePct) && p.changePct > 0));
  const featured = (highlightPicks.length >= 3 ? highlightPicks : sortedProof).slice(0, 5);
  const bestPick =
    sortedProof.find((p) => p.status === 'TARGET' || (Number.isFinite(p.changePct) && p.changePct > 0)) ||
    sortedProof[0] ||
    null;

  return {
    totalRounds: list.length,
    totalPlans: uniquePicks.length,
    targetCount,
    enteredCount,
    waitingCount,
    stopCount,
    positiveCount,
    decidedCount,
    winRatePct,
    featured,
    bestPick,
    latestPost: list[0] || null,
  };
}

/**
 * Voice script reading the EXACT official sent Playbook round (100% synced with Telegram & /playbook).
 */
export function buildSentPlaybookSpeech({ market = 'thai', post }) {
  const meta = MARKET_META[market] || MARKET_META.thai;
  if (!post || !Array.isArray(post.picks) || !post.picks.length) {
    return `โพย${meta.shortLabel}รอบล่าสุดกำลังรอการส่งจากระบบอัตโนมัติค่ะ`;
  }
  const roundLabel = PLAYBOOK_ROUNDS[post.round] || post.round;
  const unit = market === 'us' ? 'ดอลลาร์' : 'บาท';
  const lines = post.picks.slice(0, 5).map((p, idx) => {
    const entry = Number.isFinite(Number(p.entry)) ? Number(p.entry).toFixed(2) : '';
    const tp1 = Number.isFinite(Number(p.tp1)) ? Number(p.tp1).toFixed(2) : '';
    const sl = Number.isFinite(Number(p.sl)) ? Number(p.sl).toFixed(2) : '';
    return `ตัวที่ ${idx + 1} ${p.symbol} จุดเข้า ${entry} เป้าแรก ${tp1} จุดคัท ${sl} ${unit}`;
  });
  return `สรุปโพย${meta.shortLabel}ที่ส่งจริง ${roundLabel} ทั้งหมด ${post.picks.length} แผนค่ะ ${lines.join(' · ')} สามารถติดตามผลจริงจากแท่งสิบห้านาทีได้ที่หน้าติดตามโพยนะคะ`;
}

/**
 * Copy-ready Thai LINE group summary backed strictly by real timestamped Playbook records.
 */
export function formatPlaybookProofForLine({ market = 'thai', posts = [], mode = 'proof', appOrigin = 'https://nugaom.io' }) {
  const meta = MARKET_META[market] || MARKET_META.thai;
  const summary = summarizePlaybookProof(posts);
  const trackingUrl = `${String(appOrigin).replace(/\/$/, '')}${playbookHref(market)}`;

  if (mode === 'latest' && summary.latestPost?.picks?.length) {
    const post = summary.latestPost;
    const roundLabel = PLAYBOOK_ROUNDS[post.round] || post.round;
    const lines = [
      `${meta.emoji} โพย${meta.label} · ${roundLabel}`,
      `🕒 บันทึกเวลาส่งจริง: ${formatPlaybookTime(post.publishedAt)}`,
      '',
      ...post.picks.map((p, i) => {
        const st = STATUS_META[p.status]?.short || p.status;
        const move = Number.isFinite(p.changePct) ? ` (${pctFmt.format(p.changePct)}%)` : '';
        return `${i + 1}. ${p.symbol} [${st}]${move}\n   เข้า ${formatPlaybookPrice(market, p.entry)} | เป้า ${formatPlaybookPrice(market, p.tp1)} | คัท ${formatPlaybookPrice(market, p.sl)}`;
      }),
      '',
      `🔍 ติดตามสถานะแท่ง 15 นาทีสด: ${trackingUrl}`,
      `💬 LINE OA: @noomnugaom`,
    ];
    return lines.join('\n');
  }

  const headline =
    summary.targetCount > 0
      ? `🏆 อัปเดตผลงานโพยจริง ${meta.emoji} ${meta.label} — ถึงเป้า TP1 แล้ว ${summary.targetCount} ตัว!`
      : `📡 สรุปผลติดตามโพยจริง ${meta.emoji} ${meta.label} (${summary.totalPlans} แผนล่าสุด)`;

  const statsLine = [
    `📊 ติดตาม ${summary.totalPlans} แผน (${summary.totalRounds} รอบล่าสุด)`,
    summary.targetCount > 0 ? `🎯 ถึงเป้า TP1: ${summary.targetCount}` : null,
    summary.enteredCount > 0 ? `⚡ เข้าแผนแล้ว: ${summary.enteredCount}` : null,
    summary.positiveCount > 0 ? `📈 กำลังบวก: ${summary.positiveCount}` : null,
    summary.winRatePct != null ? `✅ อัตราปิดเป้า: ${summary.winRatePct}% (${summary.targetCount}/${summary.decidedCount})` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const pickLines = summary.featured.map((p, i) => {
    const st = STATUS_META[p.status]?.short || p.status;
    const chg = Number.isFinite(p.changePct) ? `${pctFmt.format(p.changePct)}%` : 'รอแท่ง 15m';
    const refP = formatPlaybookPrice(market, p.referencePrice ?? p.entry);
    const curP = p.latestPrice != null ? ` → ${formatPlaybookPrice(market, p.latestPrice)}` : '';
    return `${i + 1}. ${p.symbol} · ${st} · ${chg}\n   ราคาตอนส่ง ${refP}${curP} | เป้า ${formatPlaybookPrice(market, p.tp1)} (ส่ง ${formatPlaybookTime(p.publishedAt)})`;
  });

  return [
    headline,
    statsLine,
    '',
    ...(pickLines.length ? pickLines : ['ระบบกำลังรอแท่งปิด 15 นาทีหลังรอบส่งโพยล่าสุด']),
    '',
    `🔍 ตรวจหลักฐานเวลาย้อนหลังจริงทั้งหมด: ${trackingUrl}`,
    `💬 สนใจใช้เรดาร์สแกน & รับโพยอัตโนมัติ ทัก LINE OA: @noomnugaom`,
    `⚠️ บันทึกตามเวลาส่งจริงจากแท่งปิด 15 นาที · ใช้ประกอบการวางแผน ไม่ใช่คำแนะนำการลงทุน`,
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

/**
 * Generates a 1080x1350 (4:5) high-resolution PNG Proof / Playbook card in the browser
 * for 1-click sharing in LINE groups, OpenChat, Facebook, and IG.
 */
export function renderPlaybookProofCardPng({ market = 'thai', posts = [], mode = 'proof' }) {
  if (typeof document === 'undefined') return null;
  const meta = MARKET_META[market] || MARKET_META.thai;
  const summary = summarizePlaybookProof(posts);
  const picks =
    mode === 'latest' && summary.latestPost?.picks?.length
      ? summary.latestPost.picks.slice(0, 5).map((p) => ({
          ...p,
          publishedAt: summary.latestPost.publishedAt,
          roundLabel: PLAYBOOK_ROUNDS[summary.latestPost.round] || summary.latestPost.round,
        }))
      : summary.featured.slice(0, 5);

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1. Background Deep Obsidian-Navy Gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#070c14');
  bg.addColorStop(0.55, '#0b1526');
  bg.addColorStop(1, '#060a12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient glow matching market accent
  const glow = ctx.createRadialGradient(W * 0.82, 160, 20, W * 0.82, 160, 520);
  glow.addColorStop(0, meta.accentDark);
  glow.addColorStop(1, 'rgba(7, 12, 20, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const fontSans = 'Prompt, Inter, "Sukhumvit Set", -apple-system, sans-serif';
  const fontMono = '"JetBrains Mono", "SF Mono", monospace';

  // 2. Top Brand Row
  drawRoundedRect(ctx, 56, 54, 52, 52, 14);
  ctx.fillStyle = meta.accent;
  ctx.fill();
  ctx.fillStyle = '#06101a';
  ctx.font = `800 28px ${fontSans}`;
  ctx.textAlign = 'center';
  ctx.fillText('N', 82, 90);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 26px ${fontSans}`;
  ctx.fillText('NUGAOM AI PICK', 124, 79);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 16px ${fontSans}`;
  ctx.fillText('LIVE FORWARD TRACK RECORD · บันทึกเวลาส่งจริง', 124, 104);

  // Market Pill Top-Right
  const marketPillText = `${meta.shortLabel} · VERIFIED 15M`;
  ctx.font = `700 18px ${fontSans}`;
  const pillW = Math.max(210, ctx.measureText(marketPillText).width + 40);
  drawRoundedRect(ctx, W - 56 - pillW, 58, pillW, 44, 22);
  ctx.fillStyle = meta.accentDark;
  ctx.fill();
  ctx.strokeStyle = meta.accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = meta.accent;
  ctx.textAlign = 'center';
  ctx.fillText(marketPillText, W - 56 - pillW / 2, 86);

  // 3. Headline
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 42px ${fontSans}`;
  const mainTitle =
    mode === 'latest'
      ? `โพย${meta.shortLabel}รอบล่าสุด (ส่งจริง)`
      : `สรุปผลงานโพยจริง · ${meta.label}`;
  ctx.fillText(mainTitle, 56, 174);

  ctx.fillStyle = '#9aa8bc';
  ctx.font = `500 21px ${fontSans}`;
  const subTitle =
    mode === 'latest' && summary.latestPost
      ? `${PLAYBOOK_ROUNDS[summary.latestPost.round] || summary.latestPost.round} · บันทึกเมื่อ ${formatPlaybookTime(summary.latestPost.publishedAt)}`
      : `ตรวจผลจากแท่งปิด 15 นาทีจริง · ล็อกราคาตอนส่งแก้ไขย้อนหลังไม่ได้`;
  ctx.fillText(subTitle, 56, 214);

  // 4. KPI Strip (3 cards)
  const kpis = [
    {
      label: '🎯 ถึงเป้า TP1',
      value: `${summary.targetCount} ตัว`,
      sub: summary.winRatePct != null ? `ปิดเป้า ${summary.winRatePct}% (${summary.targetCount}/${summary.decidedCount})` : 'ติดตามผลจริงต่อเนื่อง',
      color: '#53d6aa',
    },
    {
      label: '📈 กำลังบวก / เข้าแผน',
      value: `${Math.max(summary.positiveCount, summary.enteredCount)} ตัว`,
      sub: summary.bestPick && Number.isFinite(summary.bestPick.changePct)
        ? `เด่นสุด ${summary.bestPick.symbol} ${pctFmt.format(summary.bestPick.changePct)}%`
        : 'อัปเดตตามแท่งปิด 15m',
      color: '#38bdf8',
    },
    {
      label: '📡 โพยที่ติดตาม',
      value: `${summary.totalPlans} แผน`,
      sub: `จาก ${summary.totalRounds} รอบส่งล่าสุด`,
      color: meta.accent,
    },
  ];
  const kpiGap = 18;
  const kpiW = (W - 112 - kpiGap * 2) / 3;
  kpis.forEach((k, idx) => {
    const x = 56 + idx * (kpiW + kpiGap);
    const y = 248;
    drawRoundedRect(ctx, x, y, kpiW, 118, 18);
    ctx.fillStyle = 'rgba(15, 25, 42, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#9aa8bc';
    ctx.font = `600 18px ${fontSans}`;
    ctx.fillText(k.label, x + 20, y + 34);

    ctx.fillStyle = k.color;
    ctx.font = `800 34px ${fontSans}`;
    ctx.fillText(k.value, x + 20, y + 76);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 15px ${fontSans}`;
    ctx.fillText(k.sub, x + 20, y + 102);
  });

  // 5. Pick Rows (up to 5 sleek cards)
  const startY = 394;
  const rowH = 148;
  const rowGap = 16;

  picks.forEach((p, idx) => {
    const y = startY + idx * (rowH + rowGap);
    const st = STATUS_META[p.status] || STATUS_META.WAITING;

    drawRoundedRect(ctx, 56, y, W - 112, rowH, 18);
    ctx.fillStyle = 'rgba(12, 20, 34, 0.92)';
    ctx.fill();
    ctx.strokeStyle = p.status === 'TARGET' ? 'rgba(83, 214, 170, 0.5)' : 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = p.status === 'TARGET' ? 2 : 1;
    ctx.stroke();

    // Rank + Symbol
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 30px ${fontSans}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${idx + 1}. ${p.symbol}`, 82, y + 48);

    // Status Pill
    ctx.font = `700 17px ${fontSans}`;
    const stW = ctx.measureText(st.label).width + 28;
    const symW = ctx.measureText(`${idx + 1}. ${p.symbol}`).width;
    const badgeX = Math.max(270, 82 + symW + 30);
    drawRoundedRect(ctx, badgeX, y + 22, stW, 34, 17);
    ctx.fillStyle = st.bg;
    ctx.fill();
    ctx.fillStyle = st.color;
    ctx.textAlign = 'center';
    ctx.fillText(st.label, badgeX + stW / 2, y + 45);

    // Right-side % Change
    ctx.textAlign = 'right';
    if (Number.isFinite(p.changePct)) {
      ctx.fillStyle = p.changePct >= 0 ? '#53d6aa' : '#fa7185';
      ctx.font = `800 32px ${fontMono}`;
      ctx.fillText(`${pctFmt.format(p.changePct)}%`, W - 82, y + 50);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 20px ${fontSans}`;
      ctx.fillText('รอแท่ง 15m', W - 82, y + 48);
    }

    // Bottom detail line: Entry / TP1 / SL + Sent time
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 19px ${fontMono}`;
    const levelsText = `Entry ${formatPlaybookPrice(market, p.entry)}   ·   TP1 ${formatPlaybookPrice(market, p.tp1)}   ·   SL ${formatPlaybookPrice(market, p.sl)}`;
    ctx.fillText(levelsText, 82, y + 92);

    ctx.fillStyle = '#8b9cb3';
    ctx.font = `500 16px ${fontSans}`;
    const refTxt = `ราคาตอนส่ง ${formatPlaybookPrice(market, p.referencePrice ?? p.entry)}${p.latestPrice != null ? `  →  ล่าสุด ${formatPlaybookPrice(market, p.latestPrice)}` : ''}  ·  ส่ง ${formatPlaybookTime(p.publishedAt)}`;
    ctx.fillText(refTxt, 82, y + 124);
  });

  // 6. Footer CTA Box
  const footY = H - 126;
  drawRoundedRect(ctx, 56, footY, W - 112, 82, 16);
  ctx.fillStyle = 'rgba(15, 25, 42, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 21px ${fontSans}`;
  ctx.fillText(`🔍 ตรวจผลย้อนหลังจริง: nugaom.io${playbookHref(market)}`, 82, footY + 34);
  ctx.fillStyle = '#78869a';
  ctx.font = `500 15px ${fontSans}`;
  ctx.fillText('บันทึกเวลาส่งจริงจากแท่งปิด 15 นาที · เพื่อการวางแผนและศึกษาข้อมูล ไม่ใช่คำแนะนำการลงทุน', 82, footY + 62);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#53d6aa';
  ctx.font = `800 22px ${fontSans}`;
  ctx.fillText('LINE OA: @noomnugaom', W - 82, footY + 46);

  return canvas.toDataURL('image/png');
}
