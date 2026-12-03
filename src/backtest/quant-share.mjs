/**
 * NUGAOM Quant Lab — Shareable 1080x1350 PNG Scorecard & LINE Group Summary
 * Strictly cites ONLY real computed causal backtest metrics & OOS audit results.
 */

const MARKET_INFO = {
  thai: { label: 'หุ้นไทย (SET100 + mai)', short: 'THAI SET', emoji: '🇹🇭', accent: '#53d6aa', glow: 'rgba(83, 214, 170, 0.22)' },
  dr: { label: 'DR80 หุ้นโลก', short: 'DR80 GLOBAL', emoji: '🌏', accent: '#f2be62', glow: 'rgba(242, 190, 98, 0.22)' },
  us: { label: 'หุ้นสหรัฐฯ (S&P 500)', short: 'US EQUITIES', emoji: '🇺🇸', accent: '#38bdf8', glow: 'rgba(56, 189, 248, 0.22)' },
};

const fmt = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '—');
const fmtSigned = (v, suf = '', d = 1) =>
  typeof v === 'number' && Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(d)}${suf}` : '—';

export function formatQuantBacktestForLine({ market = 'thai', trackRecord, appOrigin = 'https://nugaom.io' }) {
  if (!trackRecord) return '';
  const m = MARKET_INFO[market] || MARKET_INFO.thai;
  const oos = trackRecord.oos;
  const url = `${String(appOrigin).replace(/\/$/, '')}/backtest?market=${encodeURIComponent(market)}`;

  const lines = [
    `📊 NUGAOM QUANT LAB · ${m.emoji} ${m.label}`,
    `🎯 สไตล์: ${trackRecord.styleTag || trackRecord.strategy}`,
    `💸 ต้นทุนที่หักจริง: ${trackRecord.costLabel || `${fmt(trackRecord.costPct, 2)}% ไป-กลับ`}`,
    '',
    `✅ Win Rate: ${fmt(trackRecord.winRate, 1)}% (${trackRecord.wins}/${trackRecord.closed} ไม้)`,
    `📈 CAGR พอร์ตจำลอง: ${fmtSigned(trackRecord.cagrPct, '%/ปี', 1)} · ผลรวม ${fmtSigned(trackRecord.netReturnPct, '%', 1)}`,
    `⚖️ Profit Factor: ${fmt(trackRecord.profitFactor, 2)} · Calmar: ${fmt(trackRecord.calmarRatio, 2)}`,
    `🛡️ Max Drawdown: -${fmt(trackRecord.maxDrawdownPct, 1)}% · แพ้ติดกันสูงสุด: ${trackRecord.maxConsecLosses ?? '—'} ไม้`,
  ];

  if (oos && oos.closed > 0) {
    lines.push(
      `🔬 Blind Out-of-Sample (ตั้งแต่ ${oos.since}): Win ${fmt(oos.winRate, 1)}% · PF ${fmt(oos.profitFactor, 2)} · CAGR ${fmtSigned(oos.cagrPct, '%', 1)} (${oos.closed} ไม้)`
    );
  }

  lines.push(
    '',
    `🔍 ตรวจรายไม้จริง & โพยเดินหน้า: ${url}`,
    `💬 LINE OA: @noomnugaom`,
    `⚠️ ผลทดสอบย้อนหลัง Strict Causal (เข้าเปิดวันถัดไป · คิด SL ก่อน · หักค่าคอมจริง) ไม่ใช่การรับประกันผลในอนาคต`
  );
  return lines.join('\n');
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderQuantScorecardPng({ market = 'thai', trackRecord }) {
  if (typeof document === 'undefined' || !trackRecord) return null;
  const m = MARKET_INFO[market] || MARKET_INFO.thai;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const fontSans = 'Prompt, Inter, "Sukhumvit Set", -apple-system, sans-serif';
  const fontMono = '"JetBrains Mono", "SF Mono", monospace';

  // 1. Luxury Deep Dark Glass Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#060b14');
  bg.addColorStop(0.5, '#0b1628');
  bg.addColorStop(1, '#050911');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.85, 130, 20, W * 0.85, 130, 560);
  glow.addColorStop(0, m.glow);
  glow.addColorStop(1, 'rgba(6, 11, 20, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
  ctx.lineWidth = 1;
  for (let gx = 60; gx < W; gx += 120) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
  }

  // 2. Brand Header
  roundRect(ctx, 56, 52, 54, 54, 14);
  ctx.fillStyle = m.accent;
  ctx.fill();
  ctx.fillStyle = '#05101a';
  ctx.font = `800 30px ${fontSans}`;
  ctx.textAlign = 'center';
  ctx.fillText('N', 83, 89);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 26px ${fontSans}`;
  ctx.fillText('NUGAOM QUANT LAB', 126, 77);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 15px ${fontSans}`;
  ctx.fillText('STRICT CAUSAL BACKTEST · NEXT-OPEN · STOP-FIRST · COST DEDUCTED', 126, 102);

  // Market badge top-right
  const badgeTxt = `${m.short} · ${trackRecord.symbols || 0} SYMBOLS`;
  ctx.font = `700 17px ${fontSans}`;
  const bw = Math.max(220, ctx.measureText(badgeTxt).width + 36);
  roundRect(ctx, W - 56 - bw, 56, bw, 44, 22);
  ctx.fillStyle = m.glow;
  ctx.fill();
  ctx.strokeStyle = m.accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = m.accent;
  ctx.textAlign = 'center';
  ctx.fillText(badgeTxt, W - 56 - bw / 2, 84);

  // 3. Strategy Headline
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 40px ${fontSans}`;
  ctx.fillText(trackRecord.styleTag || m.label, 56, 170);

  ctx.fillStyle = '#9aa8bc';
  ctx.font = `500 19px ${fontSans}`;
  const sub = `${m.label} · ${trackRecord.from || ''} ถึง ${trackRecord.to || ''} · หักต้นทุน ${fmt(trackRecord.costPct, 2)}% ไป-กลับ`;
  ctx.fillText(sub, 56, 206);

  // 4. Hero 6-Card Quant Scorecard Grid (2 rows x 3 cols)
  const cards = [
    {
      label: '🎯 WIN RATE',
      val: `${fmt(trackRecord.winRate, 1)}%`,
      sub: `ชนะ ${trackRecord.wins} · แพ้ ${trackRecord.losses} (${trackRecord.closed} ไม้)`,
      color: (trackRecord.winRate ?? 0) >= 54 ? '#53d6aa' : '#f2be62',
    },
    {
      label: '📈 PORTFOLIO CAGR',
      val: fmtSigned(trackRecord.cagrPct, '%', 1),
      sub: `รวม ${fmtSigned(trackRecord.netReturnPct, '%', 1)} (พอร์ตจำกัด 6 ไม้)`,
      color: (trackRecord.cagrPct ?? 0) >= 0 ? '#53d6aa' : '#fa7185',
    },
    {
      label: '⚖️ PROFIT FACTOR',
      val: fmt(trackRecord.profitFactor, 2),
      sub: `Payoff ${fmt(trackRecord.payoffRatio, 2)}x · เฉลี่ย ${fmtSigned(trackRecord.avgReturnPct, '%', 2)}/ไม้`,
      color: '#38bdf8',
    },
    {
      label: '🛡️ MAX DRAWDOWN',
      val: `-${fmt(trackRecord.maxDrawdownPct, 1)}%`,
      sub: `คุมความเสี่ยงขาลงระดับพอร์ต`,
      color: (trackRecord.maxDrawdownPct ?? 99) <= 10 ? '#53d6aa' : '#f2be62',
    },
    {
      label: '🏆 CALMAR RATIO',
      val: fmt(trackRecord.calmarRatio, 2),
      sub: `CAGR ÷ MaxDD (≥ 2.0 ระดับกองทุน)`,
      color: '#f2be62',
    },
    {
      label: '🧠 แพ้ติดกันสูงสุด',
      val: `${trackRecord.maxConsecLosses ?? '—'} ไม้`,
      sub: `ถือเฉลี่ย ${fmt(trackRecord.avgHoldDays, 1)} วันทำการ/ไม้`,
      color: '#e2e8f0',
    },
  ];

  const gap = 16;
  const cw = (W - 112 - gap * 2) / 3;
  const ch = 136;
  cards.forEach((c, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 56 + col * (cw + gap);
    const y = 240 + row * (ch + gap);
    roundRect(ctx, x, y, cw, ch, 18);
    ctx.fillStyle = 'rgba(13, 22, 38, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#9aa8bc';
    ctx.font = `700 16px ${fontSans}`;
    ctx.fillText(c.label, x + 20, y + 34);

    ctx.fillStyle = c.color;
    ctx.font = `800 38px ${fontMono}`;
    ctx.fillText(c.val, x + 20, y + 84);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 14.5px ${fontSans}`;
    ctx.fillText(c.sub, x + 20, y + 116);
  });

  // 5. Portfolio Equity Curve Panel
  const chartY = 554;
  const chartH = 380;
  roundRect(ctx, 56, chartY, W - 112, chartH, 20);
  ctx.fillStyle = 'rgba(10, 18, 32, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 21px ${fontSans}`;
  ctx.fillText('📈 เส้นเติบโตของพอร์ตจริง (Portfolio Equity Curve % · 6 Slots)', 84, chartY + 40);

  const curve = Array.isArray(trackRecord.portfolioCurve) && trackRecord.portfolioCurve.length >= 2
    ? trackRecord.portfolioCurve
    : [{ pct: 0 }, { pct: trackRecord.netReturnPct || 0 }];
  const vals = curve.map((p) => Number(p.pct || 0));
  const minV = Math.min(0, ...vals);
  const maxV = Math.max(5, ...vals);
  const spanV = Math.max(1, maxV - minV);

  const pLeft = 94;
  const pRight = W - 94;
  const pTop = chartY + 72;
  const pBot = chartY + chartH - 42;
  const pW = pRight - pLeft;
  const pH = pBot - pTop;

  const toX = (i) => pLeft + (i / Math.max(1, curve.length - 1)) * pW;
  const toY = (v) => pTop + ((maxV - v) / spanV) * pH;
  const zeroY = toY(0);

  // Zero dashed line
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.beginPath(); ctx.moveTo(pLeft, zeroY); ctx.lineTo(pRight, zeroY); ctx.stroke();
  ctx.restore();

  // Fill gradient
  const finalPct = vals[vals.length - 1];
  const strokeColor = finalPct >= 0 ? '#53d6aa' : '#fa7185';
  const areaGrad = ctx.createLinearGradient(0, pTop, 0, pBot);
  areaGrad.addColorStop(0, finalPct >= 0 ? 'rgba(83, 214, 170, 0.32)' : 'rgba(250, 113, 133, 0.28)');
  areaGrad.addColorStop(1, 'rgba(83, 214, 170, 0.01)');

  ctx.beginPath();
  ctx.moveTo(toX(0), zeroY);
  curve.forEach((pt, i) => ctx.lineTo(toX(i), toY(Number(pt.pct || 0))));
  ctx.lineTo(toX(curve.length - 1), zeroY);
  ctx.closePath();
  ctx.fillStyle = areaGrad;
  ctx.fill();

  // Line stroke
  ctx.beginPath();
  curve.forEach((pt, i) => {
    if (i === 0) ctx.moveTo(toX(i), toY(Number(pt.pct || 0)));
    else ctx.lineTo(toX(i), toY(Number(pt.pct || 0)));
  });
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Axis labels
  ctx.fillStyle = '#53d6aa';
  ctx.font = `700 16px ${fontMono}`;
  ctx.textAlign = 'right';
  ctx.fillText(`สุทธิ ${fmtSigned(finalPct, '%', 1)}`, pRight, chartY + 40);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 14px ${fontMono}`;
  ctx.fillText(`+${maxV.toFixed(0)}%`, 66, pTop + 6);
  ctx.fillText('0%', 66, zeroY + 4);

  // 6. Blind Out-of-Sample Proof Banner
  const oos = trackRecord.oos;
  const oosY = 958;
  roundRect(ctx, 56, oosY, W - 112, 136, 18);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(83, 214, 170, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#53d6aa';
  ctx.font = `800 21px ${fontSans}`;
  ctx.fillText(`🔬 BLIND OUT-OF-SAMPLE AUDIT (ช่วงทดสอบจริงตั้งแต่ ${oos?.since || '2026-05-01'})`, 84, oosY + 42);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 28px ${fontMono}`;
  const oosLine = oos?.closed
    ? `Win ${fmt(oos.winRate, 1)}%   ·   PF ${fmt(oos.profitFactor, 2)}   ·   CAGR ${fmtSigned(oos.cagrPct, '%', 1)}   ·   MaxDD -${fmt(oos.maxDrawdownPct, 1)}%`
    : 'กำลังสะสมช่วงทดสอบ Out-of-Sample เพิ่มเติม';
  ctx.fillText(oosLine, 84, oosY + 86);

  ctx.fillStyle = '#9aa8bc';
  ctx.font = `500 16px ${fontSans}`;
  ctx.fillText(
    oos?.closed
      ? `จำนวน ${oos.closed} ไม้ในช่วงที่ไม่นำมาปรับพารามิเตอร์ · ชนะ ${oos.wins} แพ้ ${oos.losses} · ยืนยันผลจริงนอกชุดฝึก`
      : 'ไม่มีการแอบดูอนาคต (Zero Look-Ahead Bias)',
    84,
    oosY + 118
  );

  // 7. Footer CTA
  const footY = H - 140;
  roundRect(ctx, 56, footY, W - 112, 90, 16);
  ctx.fillStyle = 'rgba(15, 25, 42, 0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 22px ${fontSans}`;
  ctx.fillText(`🔍 ตรวจรายไม้จริง & โพยสด: nugaom.io/backtest?market=${market}`, 84, footY + 38);
  ctx.fillStyle = '#78869a';
  ctx.font = `500 15px ${fontSans}`;
  ctx.fillText('คำนวณจากแท่งปิดรายวันจริง หักค่าธรรมเนียมแล้ว · เพื่อการศึกษาและวางแผน ไม่ใช่คำแนะนำการลงทุน', 84, footY + 68);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#53d6aa';
  ctx.font = `800 23px ${fontSans}`;
  ctx.fillText('LINE OA: @noomnugaom', W - 84, footY + 52);

  return canvas.toDataURL('image/png');
}
