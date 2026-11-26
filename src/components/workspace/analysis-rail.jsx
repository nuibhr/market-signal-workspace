'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Calendar,
  Clock,
  Compass,
  Globe2,
  Radar,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import TradePlanCard from '../signals/trade-plan-card.jsx';
import { formatQuotePrice } from '../../markets/quote-format.mjs';
import { createSignalSpeaker } from '../../auto-pick/speech.mjs';

function format(value, digits = 2) {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';
}

function pctDiff(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from <= 0) return null;
  return ((to - from) / from) * 100;
}

function signedPct(val, digits = 1) {
  if (!Number.isFinite(val)) return '—';
  return `${val >= 0 ? '+' : ''}${val.toFixed(digits)}%`;
}

function computeChartHealthScore(analysis) {
  if (!analysis) return 0;
  let score = 50;
  if (analysis.trend === 'up') score += 18;
  else if (analysis.trend === 'down') score -= 18;
  if (Number.isFinite(analysis.price) && Number.isFinite(analysis.ema20)) {
    score += analysis.price >= analysis.ema20 ? 10 : -10;
  }
  if (Number.isFinite(analysis.ema20) && Number.isFinite(analysis.ema50)) {
    score += analysis.ema20 >= analysis.ema50 ? 10 : -8;
  }
  if (Number.isFinite(analysis.rsi14)) {
    if (analysis.rsi14 >= 48 && analysis.rsi14 <= 68) score += 8;
    else if (analysis.rsi14 > 75 || analysis.rsi14 < 28) score -= 8;
  }
  if (Number.isFinite(analysis.macdHistogram)) {
    score += analysis.macdHistogram >= 0 ? 6 : -6;
  }
  return Math.max(12, Math.min(96, Math.round(score)));
}

function buildBeginnerBrief(asset, analysis, tradePlan, aiResult, marketContext) {
  if (!analysis) return null;
  const market = asset?.id || 'thai';
  const priceStr = formatQuotePrice(analysis.price, asset);
  const safeSupport = Number.isFinite(analysis.support) && analysis.support > 0 ? analysis.support : analysis.price * 0.96;
  const safeResistance = Number.isFinite(analysis.resistance) && analysis.resistance > 0 ? analysis.resistance : analysis.price * 1.06;
  const supStr = Number.isFinite(analysis.support) ? formatQuotePrice(analysis.support, asset) : `~${formatQuotePrice(safeSupport, asset)} (หลุดกรอบ Pivot)`;
  const resStr = Number.isFinite(analysis.resistance) ? formatQuotePrice(analysis.resistance, asset) : `~${formatQuotePrice(safeResistance, asset)} (ทะลุกรอบ Pivot)`;
  const ema20Str = formatQuotePrice(analysis.ema20, asset);
  const ema50Str = formatQuotePrice(analysis.ema50, asset);

  const rr = analysis.levels?.rrPlan;
  const refEntry = tradePlan?.entry ?? rr?.entry ?? analysis.price;
  const refStop = tradePlan?.stopLoss ?? rr?.stop ?? safeSupport;
  const refTarget = tradePlan?.tp1 ?? rr?.target ?? safeResistance;
  const entryStr = formatQuotePrice(refEntry, asset);
  const stopStr = formatQuotePrice(refStop, asset);
  const targetStr = formatQuotePrice(refTarget, asset);

  const distSup = pctDiff(safeSupport, analysis.price);
  const distRes = pctDiff(analysis.price, safeResistance);
  const stopPct = pctDiff(refStop, refEntry);
  const rsi = analysis.rsi14;
  const aboveEma20 = Number.isFinite(analysis.ema20) && analysis.price >= analysis.ema20;
  const emaBullish = Number.isFinite(analysis.ema20) && Number.isFinite(analysis.ema50) && analysis.ema20 >= analysis.ema50;

  let mood = { tone: 'neutral', badge: '🟡 พักตัวออกข้าง · ใจเย็นรอดูทิศทาง', headline: `กราฟ ${asset.symbol} กำลังพักตัวในกรอบ ยังไม่รีบไล่ราคา` };
  if (analysis.trend === 'up' && aboveEma20) {
    mood = { tone: 'up', badge: '🟢 ทรงกราฟแข็งแรง · แรงซื้อยังคุมเกม', headline: `กราฟ ${asset.symbol} อยู่ฝั่งขาขึ้น แรงซื้อยังคุมจังหวะได้ดี` };
  } else if (analysis.trend === 'down' || (!aboveEma20 && !emaBullish)) {
    mood = { tone: 'down', badge: '🔴 กราฟอ่อนแรง · มือใหม่ยังไม่ควรรีบสวน', headline: `กราฟ ${asset.symbol} ยังอยู่ใต้แรงขาย ควรรอให้หยุดลงและสร้างฐานก่อน` };
  }

  const aiLiveSummary = aiResult?.narrative?.summary || null;
  const aiLiveRisk = aiResult?.narrative?.risk || null;

  // ── 1) DR80 X-Ray Differentiated Brief ───────────────────────────────
  if (market === 'dr') {
    const u = marketContext?.underlying;
    const fx = marketContext?.fx;
    const spread = marketContext?.spreadStatus;
    const uSummary = u?.price != null
      ? `หุ้นแม่ ${u.symbol} ล่าสุด ${format(u.price, 2)} ${u.currency || 'USD'} (${signedPct(u.changePct, 2)})`
      : `DR ตัวนี้อ้างอิงหุ้นต่างประเทศ (${u?.symbol || asset.symbol})`;
    const spreadNote = marketContext?.fairValueThb != null
      ? ` · ราคาประเมินเทียบหุ้นแม่ราว ${format(marketContext.fairValueThb, 2)} บาท (${spread?.label || ''})`
      : '';

    const overviewText = aiLiveSummary
      ? `${aiLiveSummary} — ${uSummary}${spreadNote}`
      : `${asset.symbol} ราคากระดานไทย ${priceStr} (${aboveEma20 ? 'ยืนเหนือ EMA20 แรงซื้อพยุงอยู่' : 'ยังอยู่ใต้ EMA20 ควรรอสร้างฐาน'}) · ${uSummary}${spreadNote} มือใหม่ควรดูทรงหุ้นแม่ควบคู่กับกระดานไทยเสมอครับ`;

    const sessionGuide = marketContext?.hasNightSession
      ? `${asset.symbol} เป็น DR ฝั่ง${marketContext.region === 'eu' ? 'ยุโรป' : 'สหรัฐฯ'} เทรดได้ 2 รอบ: 🌞 รอบกลางวัน 08:00–16:30 น. (ตลาดแม่ยังไม่เปิด สเปรดอาจกว้างกว่าปกติ) และ 🌙 รอบค่ำ 19:00–02:45 น. (ตลาดแม่เปิดจริง ราคาวิ่งตามหุ้นแม่แม่นที่สุด — มือใหม่มักได้ราคาสมเหตุสมผลกว่ารอบค่ำครับ)`
      : `${asset.symbol} เป็น DR ฝั่งเอเชีย เทรดเฉพาะ 🌞 รอบกลางวัน 08:00–16:30 น. (ไม่มีรอบกลางคืน) ช่วงที่ตลาดฮ่องกง/ญี่ปุ่นเปิดตรงกันคือช่วงที่ราคาสะท้อนหุ้นแม่ชัดที่สุด ควรวาง Limit Order แทนการเคาะขวาครับ`;

    const fxGuide = fx?.rate != null
      ? `อัตราแลกเปลี่ยน ${fx.pair} ล่าสุดอยู่ที่ ${format(fx.rate, 2)} (${signedPct(fx.changePct, 2)}) — ${fx.wind?.label || 'ค่าเงินทรงตัว'}: ${fx.wind?.note || ''}${marketContext?.fairValueThb != null ? ` · ราคาประเมิน Fair Value อยู่ที่ประมาณ ${format(marketContext.fairValueThb, 2)} บาท เทียบกระดานไทย ${priceStr} (${signedPct(marketContext.premiumPct, 2)})` : ''}`
      : `ราคา DR80 ในไทยคิดจาก (ราคาหุ้นแม่ × อัตราแลกเปลี่ยน ÷ อัตราส่วน DR) ถ้าเงินบาทอ่อนค่าจะเป็นลมส่งช่วยหนุนราคา DR แต่ถ้าบาทแข็งเร็วราคา DR อาจขึ้นช้ากว่าหุ้นแม่ครับ`;

    const riskParts = [];
    if (aiLiveRisk) riskParts.push(aiLiveRisk);
    if (marketContext?.premiumPct != null && marketContext.premiumPct >= 1.5) {
      riskParts.push(`ตอนนี้กระดานไทยแพงกว่ามูลค่าหุ้นแม่ +${marketContext.premiumPct}% มือใหม่ไม่ควรไล่เคาะขวา รอช่วงตลาดแม่เปิดหรือตั้งรอแถวแนวรับ ${supStr} จะได้เปรียบกว่า`);
    }
    riskParts.push(`จุดอ้างอิงเข้า ${entryStr} · จุดคัทลอส ${stopStr}${stopPct != null && stopPct > 0 ? ` (เสี่ยงราว ${stopPct.toFixed(1)}%)` : ''} · เป้า 2R ${targetStr}`);
    if (Number.isFinite(rsi)) {
      riskParts.push(rsi >= 70 ? `RSI ${rsi.toFixed(1)} ตึงตัวสูง ระวังแรงขายทำกำไร` : rsi <= 32 ? `RSI ${rsi.toFixed(1)} อยู่ในโซนขายมากเกิน รอแท่งเขียวหยุดลงก่อน` : `RSI ${rsi.toFixed(1)} สมดุล`);
    }
    const riskGuide = riskParts.join(' · ');

    const speechScript = `แผนหุ้น ดีอาร์ เอ็กซเรย์ ${asset.symbol} ${mood.headline} ราคากระดานไทย ${priceStr} บาท ${u?.price != null ? `หุ้นแม่ ${u.symbol} อยู่ที่ ${format(u.price, 2)} ${u.currency || ''}` : ''} ${fx?.wind?.label ? fx.wind.label.replace(/[^\u0E00-\u0E7FA-Za-z0-9\s.%+-]/g, '') : ''} แนวรับ ${supStr} จุดคัท ${stopStr} เป้าสองอาร์ ${targetStr}`;

    return {
      mode: 'dr_xray',
      mood,
      healthScore: computeChartHealthScore(analysis),
      refEntry,
      refStop,
      refTarget,
      supStr,
      resStr,
      tabs: [
        { id: 'overview', label: '🌐 สรุปทรง DR เทียบหุ้นแม่', text: overviewText },
        { id: 'session', label: '🕒 รอบกลางวัน vs รอบค่ำ', text: sessionGuide },
        { id: 'fx', label: '💱 ค่าเงินบาทช่วยหรือฉุด?', text: fxGuide },
        { id: 'risk', label: '🛡️ คัทลอส & สิ่งที่ต้องระวัง', text: riskGuide },
      ],
      speechScript,
      isAiLive: Boolean(aiLiveSummary),
      providerLabel: aiResult?.provider || 'DR X-Ray · วิเคราะห์สดจากกราฟและหุ้นแม่',
    };
  }

  // ── 2) US / ETF Wall Street Radar Differentiated Brief ───────────────
  if (market === 'us') {
    const c = marketContext?.consensus;
    const r52 = marketContext?.range52w;
    const rs = marketContext?.rsVsSpy;
    const earn = marketContext?.earnings;
    const usdThb = marketContext?.usdThbRate;

    const wsLine = c?.targetMean != null
      ? `นักวิเคราะห์ Wall Street ${c.analystCount || 'หลาย'} รายให้เป้าเฉลี่ย $${format(c.targetMean, 2)} (${signedPct(c.upsidePct, 1)} จากราคาปัจจุบัน · Buy ${c.counts?.buy ?? 0}/Hold ${c.counts?.hold ?? 0}/Sell ${c.counts?.sell ?? 0})`
      : `กำลังอ่านทรงกราฟเทคนิคหุ้นสหรัฐฯ จากแท่งปิดรายวันจริง`;

    const overviewText = aiLiveSummary
      ? `${aiLiveSummary} — ${wsLine}`
      : `${asset.symbol} ล่าสุด ${priceStr} (${aboveEma20 ? `ยืนเหนือ EMA20 ที่ ${ema20Str}` : `อยู่ใต้ EMA20 ที่ ${ema20Str}`}) · ${wsLine}`;

    const rangeGuide = r52?.high != null
      ? `รอบ 52 สัปดาห์ ${asset.symbol} แกว่งระหว่าง $${format(r52.low, 2)} – $${format(r52.high, 2)} ตอนนี้อยู่ห่างจุดสูงสุดปี ${signedPct(r52.pctFromHigh, 1)} (ตำแหน่ง ${r52.positionPct ?? '—'}% ของกรอบปี) — ${r52.pctFromHigh != null && r52.pctFromHigh >= -8 ? 'อยู่โซนใกล้ไฮปี โมเมนตัมแข็งแรงแต่มือใหม่ไม่ควรไล่ซื้อไกลแนวรับ' : r52.pctFromHigh != null && r52.pctFromHigh <= -25 ? 'ปรับฐานลงมาจากไฮปีค่อนข้างลึก ควรรอให้กลับมายืนเหนือ EMA20/50 ก่อนเข้าสะสม' : 'อยู่กลางกรอบปี เหมาะวางแผนทยอยเก็บใกล้แนวรับ ' + supStr}`
      : `แนวรับสำคัญอยู่ที่ ${supStr} และแนวต้านที่ ${resStr} มือใหม่ควรรอราคาใกล้โซนรับแทนการไล่ราคาตอนแท่งเขียวใหญ่ครับ`;

    const catalystParts = [];
    if (earn?.date) {
      catalystParts.push(
        earn.isSoon
          ? `⚠️ เตือนใกล้วันประกาศงบไตรมาสวันที่ ${earn.date} (อีก ${earn.daysUntil} วัน) หุ้นสหรัฐฯ มักเปิดกระโดดแรงหลังงบ มือใหม่ควรลดขนาดไม้หรือรอหลังงบออกก่อน`
          : `📅 วันประกาศงบไตรมาสถัดไปคาดการณ์วันที่ ${earn.date}${earn.daysUntil != null ? ` (อีก ${earn.daysUntil} วัน)` : ''}`
      );
    } else {
      catalystParts.push('ยังไม่มีกำหนดประกาศงบในระยะประชิด');
    }
    if (rs?.excess20dPct != null) {
      catalystParts.push(
        rs.excess20dPct >= 0
          ? `💪 ความแข็งแรงเทียบตลาด 20 วันล่าสุด: ${asset.symbol} (${signedPct(rs.stock20dPct, 1)}) วิ่งนำดัชนี S&P 500 อยู่ ${signedPct(rs.excess20dPct, 1)} จัดเป็นหุ้นนำตลาด`
          : `📉 ความแข็งแรงเทียบตลาด 20 วันล่าสุด: ${asset.symbol} (${signedPct(rs.stock20dPct, 1)}) ยังอ่อนกว่า S&P 500 อยู่ ${signedPct(rs.excess20dPct, 1)} ควรใจเย็นรอโมเมนตัมฟื้น`
      );
    }
    if (aiLiveRisk) catalystParts.push(aiLiveRisk);
    const catalystGuide = catalystParts.join(' · ');

    const thbEntry = usdThb && Number.isFinite(refEntry) ? ` (≈ ฿${format(refEntry * usdThb, 0)} ต่อ 1 หุ้น ที่เรต ${format(usdThb, 2)})` : '';
    const budgetGuide = `กรอบ Swing 2R ของ ${asset.symbol}: จุดอ้างอิงเข้า ${entryStr}${thbEntry} · จุดคัทลอส ${stopStr}${stopPct != null && stopPct > 0 ? ` (ความเสี่ยง ${stopPct.toFixed(1)}%)` : ''} · เป้า 2R ${targetStr} — ถ้านักลงทุนมือใหม่ทยอยซื้อผ่านแอปหุ้นนอก (เช่น Dime!/InnovestX แบบเศษหุ้น) แนะนำแบ่งเงินเป็น 3 ไม้ ไม่ใส่เต็มพอร์ตในไม้เดียวครับ`;

    const speechScript = `แผนหุ้น สหรัฐฯ ${asset.symbol} ${mood.headline} ราคาล่าสุด ${priceStr} ดอลลาร์ ${c?.targetMean != null ? `เป้านักวิเคราะห์วอลล์สตรีทเฉลี่ย ${format(c.targetMean, 2)} ดอลลาร์` : ''} ${earn?.isSoon ? `ระวังใกล้วันประกาศงบอีก ${earn.daysUntil} วัน` : ''} แนวรับ ${supStr} จุดคัท ${stopStr} เป้าสองอาร์ ${targetStr}`;

    return {
      mode: 'us_wallstreet',
      mood,
      healthScore: computeChartHealthScore(analysis),
      refEntry,
      refStop,
      refTarget,
      supStr,
      resStr,
      tabs: [
        { id: 'overview', label: '🗽 สรุปกราฟ + Wall Street', text: overviewText },
        { id: 'range52w', label: '📏 แพงไปไหมเทียบไฮ 52W?', text: rangeGuide },
        { id: 'catalyst', label: '📅 วันงบ & เทียบ S&P 500', text: catalystGuide },
        { id: 'budget', label: '💵 แผนแบ่งไม้ 2R / USD', text: budgetGuide },
      ],
      speechScript,
      isAiLive: Boolean(aiLiveSummary),
      providerLabel: aiResult?.provider || 'Wall Street Radar · กราฟ + Consensus สด',
    };
  }

  // ── 3) Thai SET100 + mai Beginner 2R Mentor Brief ───────────────────
  const overviewText = aiLiveSummary
    ? `${aiLiveSummary} — ราคาปัจจุบันอยู่ที่ ${priceStr} (แนวรับใกล้สุด ${supStr} · แนวต้านถัดไป ${resStr})`
    : `ตอนนี้ ${asset.symbol} ราคา ${priceStr} ${aboveEma20 ? `ยืนอยู่เหนือเส้นค่าเฉลี่ยระยะสั้น (${ema20Str}) แปลว่ายังมีแรงซื้อพยุงอยู่` : `ยังอยู่ใต้เส้นค่าเฉลี่ยระยะสั้น (${ema20Str}) แปลว่าแรงขายยังกดไว้เล็กน้อย`} และ${emaBullish ? `แนวโน้มกลาง (${ema50Str}) ยังชี้ขึ้นสวยครับ` : `ภาพระยะกลางยังต้องรอให้กลับมายืนเหนือ ${ema50Str} ให้มั่นคงก่อนครับ`}`;

  const entryGuide = `สำหรับมือใหม่ หลักง่ายๆ คือ "ซื้อใกล้แนวรับ ไม่ไล่ซื้อตอนห่างไกล" — โซนแนวรับสำคัญของ ${asset.symbol} อยู่ที่ ${supStr}${distSup != null ? ` (ห่างจากราคาตอนนี้ประมาณ ${Math.abs(distSup).toFixed(1)}%)` : ''} และแนวต้านด้านบนอยู่ที่ ${resStr}${distRes != null ? ` (เหลือระยะวิ่งประมาณ ${Math.max(0, distRes).toFixed(1)}%)` : ''} ถ้าเข้าใกล้แนวรับจะได้เปรียบเรื่องจุดคัทที่แคบกว่ามากครับ`;

  const stopGuide = `ก่อนกดซื้อทุกครั้ง มือใหม่ควรถามตัวเองก่อนว่า "ถ้าผิดทางจะยอมเสียกี่บาท" — จากกราฟตอนนี้ จุดอ้างอิงเข้า ${entryStr} จุดคัทลอสอยู่ที่ ${stopStr}${stopPct != null && stopPct > 0 ? ` (ระยะเสี่ยงราว ${stopPct.toFixed(1)}%)` : ''} และเป้าคุ้มเสี่ยง 2R อยู่ที่ ${targetStr} แนะนำกดปุ่ม "คำนวณไม้ 2R" ด้านขวาเพื่อให้ระบบคิดจำนวนหุ้นที่เหมาะกับเงินทุนของคุณอัตโนมัติครับ`;

  const riskParts = [];
  if (aiLiveRisk) riskParts.push(aiLiveRisk);
  if (Number.isFinite(rsi) && rsi >= 70) {
    riskParts.push(`RSI ขึ้นมาที่ ${rsi.toFixed(1)} (โซนร้อนแรง) ระวังแรงขายทำกำไรระยะสั้น อย่ารีบไล่ตามแท่งเขียวใหญ่ครับ`);
  } else if (Number.isFinite(rsi) && rsi <= 32) {
    riskParts.push(`RSI ลงมาต่ำที่ ${rsi.toFixed(1)} ราคาลงมาเยอะแล้วแต่ยังไม่ควรรีบรับมีด รอแท่งเขียวหยุดลงก่อนจะปลอดภัยกว่า`);
  } else if (Number.isFinite(rsi)) {
    riskParts.push(`RSI อยู่ที่ ${rsi.toFixed(1)} ถือว่ายังไม่ตึงตัวเกินไป แต่ให้เช็กแนวต้าน ${resStr} ว่ามีแรงขายดักอยู่หรือไม่`);
  }
  if (rr?.blocked) {
    riskParts.push('มีแนวต้านขวางอยู่ก่อนถึงเป้า 2R แนะนำรอให้ราคาทะลุแนวต้านก่อนค่อยวางแผนจะคุ้มกว่าครับ');
  }
  const riskGuide = riskParts.join(' · ');

  const speechScript = `แผนหุ้น ${asset.symbol} ${mood.headline} ราคาปัจจุบัน ${priceStr} แนวรับสำคัญ ${supStr} แนวต้าน ${resStr} จุดคัทลอสอ้างอิง ${stopStr} เป้าสองอาร์ ${targetStr} ข้อควรระวัง ${riskGuide}`;

  return {
    mode: 'thai_mentor',
    mood,
    healthScore: computeChartHealthScore(analysis),
    refEntry,
    refStop,
    refTarget,
    supStr,
    resStr,
    tabs: [
      { id: 'overview', label: '🧭 สรุปทรงกราฟ (มือใหม่)', text: overviewText },
      { id: 'entry', label: '🟢 ดูโซนแนวรับตรงไหน?', text: entryGuide },
      { id: 'stop', label: '🛡️ ถ้าผิดทางคัทตรงไหน?', text: stopGuide },
      { id: 'risk', label: '⚠️ จุดเสี่ยงที่ต้องระวัง', text: riskGuide },
    ],
    speechScript,
    isAiLive: Boolean(aiLiveSummary),
    providerLabel: aiResult?.provider || 'วิเคราะห์สดจากแท่งเทียนจริง',
  };
}

export default function AnalysisRail({
  asset,
  analysis,
  tradePlan,
  tradePlanState,
  aiState,
  aiResult,
  marketContext = null,
  contextLoading = false,
  sourceState,
  barsCount = 0,
  latestDay,
  timeframe = '1D',
  freshness,
  chartOnly = false,
  onOpenAutomation,
  onRunAiScan,
  aiScanning = false,
  aiScanCount = 0,
}) {
  const connected = Boolean(analysis);
  const current = connected && freshness === 'recent' && !chartOnly;
  const [activePrompt, setActivePrompt] = useState('overview');
  const [typedLen, setTypedLen] = useState(9999);
  const [speechState, setSpeechState] = useState('idle');
  const speakerRef = useRef(null);

  const brief = useMemo(
    () => buildBeginnerBrief(asset, analysis, tradePlan, aiResult, marketContext),
    [asset, analysis, tradePlan, aiResult, marketContext]
  );

  // Reset active tab cleanly when market changes
  useEffect(() => {
    setActivePrompt('overview');
  }, [asset?.id, asset?.symbol]);

  const promptTabs = brief?.tabs || [];
  const activeTabObj = promptTabs.find((t) => t.id === activePrompt) || promptTabs[0] || null;
  const activeText = activeTabObj?.text || '';

  useEffect(() => {
    if (!activeText) {
      setTypedLen(0);
      return undefined;
    }
    if (aiScanCount === 0 && activePrompt === 'overview') {
      setTypedLen(activeText.length);
      return undefined;
    }
    setTypedLen(0);
    let idx = 0;
    const step = Math.max(2, Math.ceil(activeText.length / 42));
    const timer = window.setInterval(() => {
      idx += step;
      if (idx >= activeText.length) {
        setTypedLen(activeText.length);
        window.clearInterval(timer);
      } else {
        setTypedLen(idx);
      }
    }, 18);
    return () => window.clearInterval(timer);
  }, [activeText, aiScanCount, activePrompt, asset?.symbol]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    speakerRef.current = createSignalSpeaker(window, state => setSpeechState(state));
    return () => speakerRef.current?.stop();
  }, []);

  const handleToggleSpeech = () => {
    if (!brief?.speechScript || !speakerRef.current) return;
    if (speechState === 'speaking' || speechState === 'starting') {
      speakerRef.current.stop();
      return;
    }
    speakerRef.current.unlock?.();
    speakerRef.current.play(brief.speechScript);
  };

  const pricePosPct = useMemo(() => {
    if (!analysis || !Number.isFinite(analysis.price)) return 50;
    const sup = Number.isFinite(analysis.support) ? analysis.support : analysis.price * 0.96;
    const res = Number.isFinite(analysis.resistance) ? analysis.resistance : analysis.price * 1.06;
    const span = res - sup;
    if (span <= 0) return 50;
    return Math.max(4, Math.min(96, ((analysis.price - sup) / span) * 100));
  }, [analysis]);

  const riskMarket = ['thai', 'dr', 'us', 'tfex', 'forex'].includes(asset?.id) ? asset.id : 'thai';
  const riskParams = new URLSearchParams({ market: riskMarket, symbol: asset?.symbol || '' });
  if (Number.isFinite(brief?.refEntry) && brief.refEntry > 0) riskParams.set('entry', Number(brief.refEntry).toFixed(2));
  if (Number.isFinite(brief?.refStop) && brief.refStop > 0) riskParams.set('sl', Number(brief.refStop).toFixed(2));
  const riskHref = `/risk?${riskParams.toString()}`;
  const researchHref = `/research?symbol=${encodeURIComponent(asset?.symbol || 'PTT')}`;

  const marketClass = asset?.id === 'dr' ? 'ai-deck-market-dr' : asset?.id === 'us' ? 'ai-deck-market-us' : 'ai-deck-market-thai';
  const kickerText = asset?.id === 'dr'
    ? `DR X-RAY · เทียบหุ้นแม่ + ลมส่งค่าเงิน + รอบเทรด (${asset.symbol} · ${timeframe})`
    : asset?.id === 'us'
      ? `WALL STREET RADAR · เป้านักวิเคราะห์ + ไฮ 52 สัปดาห์ + วันงบ (${asset.symbol} · ${timeframe})`
      : `AI CHART SCAN · อ่านกราฟภาษามือใหม่เข้าใจง่าย (${asset.symbol} · ${timeframe})`;

  const aiErrorLabel =
    aiState === 'RATE_LIMITED'
      ? 'กดสแกนถี่ไปเล็กน้อย รอสักครู่แล้วกดสแกนใหม่ได้ครับ (ข้อมูลวิเคราะห์กราฟสดยังแสดงครบ)'
      : aiState === 'MEMBERSHIP_REQUIRED'
        ? 'เข้าสู่ระบบ LINE (ทดลองฟรี 7 วัน) เพื่อปลดล็อกบทวิเคราะห์ AI Grok สดแบบเรียลไทม์บนกราฟนี้'
        : ['MODEL_UNAVAILABLE', 'MODEL_TIMEOUT', 'CLOUD_AI_NOT_CONFIGURED', 'AI_UNAVAILABLE', 'INVALID_INPUT'].includes(aiState)
          ? 'เชื่อมต่อ Grok AI ชั่วคราวไม่สำเร็จ ระบบแสดงผลสรุปจากแท่งเทียนและข้อมูลตลาดจริงแทนให้ทันทีครับ'
          : null;

  return (
    <section id="section-signals" className="insight-rail ai-deck-full" aria-label="AI วิเคราะห์กราฟแบบโต้ตอบสำหรับมือใหม่">
      <div className={`panel ai-deck-card ${marketClass}`}>
        <div className="ai-deck-head">
          <div className="ai-deck-title-wrap">
            <span className="ai-deck-kicker">
              <Sparkles size={14} /> {kickerText}
            </span>
            <h2>
              {connected ? brief.mood.headline : `กำลังเตรียมข้อมูลวิเคราะห์กราฟ ${asset.symbol}`}
            </h2>
          </div>

          <div className="ai-deck-actions">
            {connected && (
              <button
                type="button"
                className={`ai-scan-trigger-btn ${aiScanning ? 'is-scanning' : ''}`}
                disabled={aiScanning}
                onClick={() => {
                  setActivePrompt('overview');
                  onRunAiScan?.();
                }}
              >
                <Sparkles size={16} className={aiScanning ? 'animate-spin' : ''} />
                <span>
                  {aiScanning
                    ? 'กำลังสแกนกราฟสด…'
                    : asset?.id === 'dr'
                      ? `AI สแกน DR X-Ray ${asset.symbol}`
                      : asset?.id === 'us'
                        ? `AI สแกน Wall Street ${asset.symbol}`
                        : `AI สแกนกราฟ ${asset.symbol} สด`}
                </span>
              </button>
            )}
            {connected && (
              <button
                type="button"
                className="ai-deck-voice-btn"
                onClick={handleToggleSpeech}
                aria-label="ฟังเสียง AI อธิบายกราฟ"
              >
                {speechState === 'speaking' ? <><VolumeX size={16} /> หยุดเสียง</> : <><Volume2 size={16} /> ฟังสรุปมือใหม่</>}
              </button>
            )}
          </div>
        </div>

        {/* Differentiated DR80 X-Ray Strip */}
        {connected && asset?.id === 'dr' && (
          <div className="ai-market-radar-strip is-dr" aria-label="ข้อมูล DR X-Ray เทียบหุ้นแม่และค่าเงินบาท">
            <div className="ai-radar-card">
              <span className="ai-radar-label"><Globe2 size={14} /> หุ้นแม่ต่างประเทศ</span>
              <strong>
                {marketContext?.underlying?.symbol || asset.symbol}
                {marketContext?.underlying?.price != null && (
                  <small className={(marketContext.underlying.changePct ?? 0) >= 0 ? 'positive' : 'negative'}>
                    {' '}{format(marketContext.underlying.price, 2)} {marketContext.underlying.currency || 'USD'} ({signedPct(marketContext.underlying.changePct, 2)})
                  </small>
                )}
              </strong>
              <span className="ai-radar-sub">
                {contextLoading ? 'กำลังดึงราคาหุ้นแม่สด…' : marketContext?.underlying?.marketState ? `สถานะตลาดแม่: ${marketContext.underlying.marketState}` : 'อ้างอิงหุ้นแม่จากตลาดหลัก'}
              </span>
            </div>

            <div className="ai-radar-card">
              <span className="ai-radar-label">💱 ลมส่งค่าเงินบาท</span>
              <strong>
                {marketContext?.fx?.pair || 'USD/THB'}{' '}
                {marketContext?.fx?.rate != null ? format(marketContext.fx.rate, 2) : '—'}
              </strong>
              <span className="ai-radar-sub">
                {marketContext?.fx?.wind?.label || (contextLoading ? 'กำลังเช็กค่าเงิน…' : 'อ้างอิงอัตราแลกเปลี่ยนล่าสุด')}
              </span>
            </div>

            <div className="ai-radar-card">
              <span className="ai-radar-label"><Clock size={14} /> รอบเทรด DR80</span>
              <strong>{marketContext?.hasNightSession ? 'กลางวัน + รอบค่ำ' : 'เฉพาะกลางวัน (เอเชีย)'}</strong>
              <span className="ai-radar-sub">
                {marketContext?.sessionStatus?.badge || '08:00–16:30 น.'}
              </span>
            </div>

            <div className="ai-radar-card">
              <span className="ai-radar-label">⚖️ เช็กสเปรดเทียบหุ้นแม่</span>
              <strong>
                {marketContext?.fairValueThb != null
                  ? `Fair ~฿${format(marketContext.fairValueThb, 2)} (${signedPct(marketContext.premiumPct, 2)})`
                  : `กระดานไทย ฿${format(analysis.price, 2)}`}
              </strong>
              <span className={`ai-radar-sub ${marketContext?.spreadStatus?.tone === 'warn' ? 'is-warn' : marketContext?.spreadStatus?.tone === 'good' ? 'is-good' : ''}`}>
                {marketContext?.spreadStatus?.label || 'แนะนำวาง Limit Order ช่วงตลาดแม่เปิด'}
              </span>
            </div>
          </div>
        )}

        {/* Differentiated US Wall Street Radar Strip */}
        {connected && asset?.id === 'us' && (
          <div className="ai-market-radar-strip is-us" aria-label="ข้อมูล Wall Street Radar หุ้นสหรัฐฯ">
            <div className="ai-radar-card">
              <span className="ai-radar-label"><TrendingUp size={14} /> เป้า Wall Street</span>
              <strong>
                {marketContext?.consensus?.targetMean != null
                  ? `$${format(marketContext.consensus.targetMean, 2)}`
                  : contextLoading ? 'กำลังดึง…' : '—'}
                {marketContext?.consensus?.upsidePct != null && (
                  <small className={marketContext.consensus.upsidePct >= 0 ? 'positive' : 'negative'}>
                    {' '}({signedPct(marketContext.consensus.upsidePct, 1)})
                  </small>
                )}
              </strong>
              <span className="ai-radar-sub">
                {marketContext?.consensus?.analystCount > 0
                  ? `นักวิเคราะห์ ${marketContext.consensus.analystCount} ราย · Buy ${marketContext.consensus.counts?.buy ?? 0} / Hold ${marketContext.consensus.counts?.hold ?? 0} / Sell ${marketContext.consensus.counts?.sell ?? 0}`
                  : 'ยังไม่มีผลโหวตนักวิเคราะห์ในฐานข้อมูล'}
              </span>
            </div>

            <div className="ai-radar-card">
              <span className="ai-radar-label">📏 ระยะห่างไฮ 52 สัปดาห์</span>
              <strong>
                {marketContext?.range52w?.pctFromHigh != null
                  ? `${signedPct(marketContext.range52w.pctFromHigh, 1)} จากไฮปี`
                  : '—'}
              </strong>
              {marketContext?.range52w?.positionPct != null ? (
                <div className="ai-52w-bar-wrap">
                  <div className="ai-52w-track">
                    <span className="ai-52w-pin" style={{ left: `${marketContext.range52w.positionPct}%` }} />
                  </div>
                  <span className="ai-radar-sub">
                    ${format(marketContext.range52w.low, 0)} – ${format(marketContext.range52w.high, 0)}
                  </span>
                </div>
              ) : (
                <span className="ai-radar-sub">วัดจากกรอบราคาสูงสุด–ต่ำสุด 1 ปี</span>
              )}
            </div>

            <div className="ai-radar-card">
              <span className="ai-radar-label">⚡ แรงเทียบ S&amp;P 500 (20D)</span>
              <strong className={(marketContext?.rsVsSpy?.excess20dPct ?? 0) >= 0 ? 'positive' : 'negative'}>
                {marketContext?.rsVsSpy?.excess20dPct != null
                  ? `${marketContext.rsVsSpy.excess20dPct >= 0 ? 'นำตลาด ' : 'ตามตลาด '}${signedPct(marketContext.rsVsSpy.excess20dPct, 1)}`
                  : '—'}
              </strong>
              <span className="ai-radar-sub">
                {marketContext?.rsVsSpy
                  ? `${asset.symbol} ${signedPct(marketContext.rsVsSpy.stock20dPct, 1)} vs SPY ${signedPct(marketContext.rsVsSpy.spy20dPct, 1)}`
                  : 'เทียบผลตอบแทน 20 วันกับ SPY'}
              </span>
            </div>

            <div className="ai-radar-card">
              <span className="ai-radar-label"><Calendar size={14} /> วันงบ &amp; คิดเป็นบาท</span>
              <strong className={marketContext?.earnings?.isSoon ? 'negative' : ''}>
                {marketContext?.earnings?.date
                  ? `${marketContext.earnings.date}${marketContext.earnings.daysUntil != null ? ` (${marketContext.earnings.daysUntil} วัน)` : ''}`
                  : marketContext?.usdThbRate
                    ? `≈ ฿${format(analysis.price * marketContext.usdThbRate, 0)} / หุ้น`
                    : 'ยังไม่มีวันงบใกล้ๆ'}
              </strong>
              <span className={`ai-radar-sub ${marketContext?.earnings?.isSoon ? 'is-warn' : ''}`}>
                {marketContext?.earnings?.isSoon
                  ? '⚠️ ใกล้วันงบ หุ้นนอกแกว่งแรง คุมขนาดไม้'
                  : marketContext?.usdThbRate
                    ? `1 หุ้น ≈ ฿${format(analysis.price * marketContext.usdThbRate, 0)} (USD/THB ${format(marketContext.usdThbRate, 2)})`
                    : 'รองรับทยอยสะสมเศษหุ้น USD'}
              </span>
            </div>
          </div>
        )}

        {connected && brief ? (
          <div className="ai-deck-grid">
            {/* Left: Interactive Beginner Mentor & Q&A Chips */}
            <div className="ai-deck-mentor">
              <div className="ai-deck-status-row">
                <span className={`ai-mood-badge is-${brief.mood.tone}`}>{brief.mood.badge}</span>
                <span className="ai-provider-chip">
                  {aiState === 'loading' || aiScanning
                    ? '⚡ กำลังเรียก AI วิเคราะห์สด…'
                    : brief.isAiLive
                      ? `✦ ${brief.providerLabel} · ${latestDay}`
                      : `📊 ${brief.providerLabel} · ${latestDay}`}
                </span>
              </div>

              {/* Health Score Meter */}
              <div className="ai-health-meter">
                <div className="ai-health-head">
                  <span>คะแนนความแข็งแรงของกราฟ (Chart Health)</span>
                  <strong className={brief.healthScore >= 65 ? 'positive' : brief.healthScore <= 40 ? 'negative' : ''}>
                    {brief.healthScore} / 100
                  </strong>
                </div>
                <div className="ai-health-track">
                  <div
                    className={`ai-health-fill ${brief.healthScore >= 65 ? 'is-good' : brief.healthScore <= 40 ? 'is-weak' : 'is-mid'}`}
                    style={{ width: `${brief.healthScore}%` }}
                  />
                </div>
              </div>

              {/* Interactive Question Tabs */}
              <div className="ai-prompt-chips" role="tablist" aria-label="เลือกคำถามที่มือใหม่อยากรู้เกี่ยวกับกราฟนี้">
                {promptTabs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={activePrompt === item.id}
                    className={`ai-prompt-chip ${activePrompt === item.id ? 'is-active' : ''}`}
                    onClick={() => setActivePrompt(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Live Typewriter Output Bubble */}
              <div className="ai-mentor-bubble" aria-live="polite">
                <div className="ai-mentor-bubble-head">
                  <Compass size={16} />
                  <strong>{activeTabObj?.label}</strong>
                  {!current && <small className="ai-hist-tag">อ้างอิงแท่งปิดย้อนหลัง</small>}
                </div>
                <p className="ai-mentor-text">
                  {activeText.slice(0, typedLen)}
                  {typedLen < activeText.length && <span className="ai-cursor" aria-hidden="true">▍</span>}
                </p>
                {aiErrorLabel && (
                  <small className="ai-note-muted">{aiErrorLabel}</small>
                )}
              </div>

              {/* Live Technical Events */}
              {analysis.events?.length > 0 && (
                <div className="ai-event-pills">
                  {analysis.events.slice(0, 6).map((event) => (
                    <span key={event.label} className={`ai-event-pill is-${event.tone}`}>
                      {event.label}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Visual Support/Resistance Price Ladder + 2R Action Card */}
            <div className="ai-deck-visual">
              <div className="ai-ladder-box">
                <div className="ai-ladder-head">
                  <strong>📍 ตำแหน่งราคาเทียบแนวรับ–แนวต้าน</strong>
                  <small>Pivot {analysis.levels?.period === 'month' ? 'เดือนก่อน' : analysis.levels?.period === 'week' ? 'สัปดาห์ก่อน' : 'วันก่อน'}</small>
                </div>
                <div className="ai-ladder-track">
                  <span className="ai-ladder-marker" style={{ left: `${pricePosPct}%` }}>
                    <b>{formatQuotePrice(analysis.price, asset)}</b>
                  </span>
                </div>
                <div className="ai-ladder-metrics">
                  <div className="is-sup">
                    <span>🟢 แนวรับ (Support)</span>
                    <strong>{brief.supStr}</strong>
                  </div>
                  <div className="is-now">
                    <span>📍 ราคาล่าสุด</span>
                    <strong>{formatQuotePrice(analysis.price, asset)}</strong>
                  </div>
                  <div className="is-res">
                    <span>🔴 แนวต้าน (Resistance)</span>
                    <strong>{brief.resStr}</strong>
                  </div>
                </div>
              </div>

              <div className="ai-plan-box">
                <div className="ai-ladder-head">
                  <strong><Target size={15} /> กรอบวางแผน 2R อ้างอิง</strong>
                  <small>{analysis.levels?.rrPlan?.blocked ? '⚠️ แนวต้านใกล้' : 'คุมความเสี่ยง 1:2'}</small>
                </div>
                <div className="ai-plan-triple">
                  <div>
                    <span>อ้างอิงเข้า</span>
                    <strong>{formatQuotePrice(brief.refEntry, asset)}</strong>
                  </div>
                  <div>
                    <span>Stop Loss</span>
                    <strong className="negative">{formatQuotePrice(brief.refStop, asset)}</strong>
                  </div>
                  <div>
                    <span>เป้า 2R</span>
                    <strong className="positive">{formatQuotePrice(brief.refTarget, asset)}</strong>
                  </div>
                </div>
                <div className="ai-quick-cta-row">
                  <Link href={riskHref} className="ai-cta-btn is-primary">
                    <Calculator size={15} /> คำนวณไม้ 2R
                  </Link>
                  <Link href={researchHref} className="ai-cta-btn">
                    <BookOpen size={15} /> Research {asset.symbol}
                  </Link>
                  <button type="button" className="ai-cta-btn" onClick={onOpenAutomation}>
                    <Radar size={15} /> สแกนทั้งตลาด
                  </button>
                </div>
              </div>

              <div className="ai-compact-indicators">
                <span>EMA20 <b>{formatQuotePrice(analysis.ema20, asset)}</b></span>
                <span>EMA50 <b>{formatQuotePrice(analysis.ema50, asset)}</b></span>
                <span>RSI 14 <b>{format(analysis.rsi14, 1)}</b></span>
                <span>MACD <b className={analysis.macdHistogram >= 0 ? 'positive' : 'negative'}>{format(analysis.macdHistogram, 3)}</b></span>
              </div>
            </div>
          </div>
        ) : sourceState === 'loading' ? (
          <div className="ai-deck-loading" aria-busy="true">
            <span className="ui-skeleton-line" />
            <span className="ui-skeleton-line" />
          </div>
        ) : (
          <div className="ai-deck-empty">
            <AlertTriangle size={20} />
            <div>
              <strong>{barsCount > 0 ? `ข้อมูลยังไม่พอสำหรับวิเคราะห์ ${asset.symbol} (${barsCount} แท่ง)` : `รอข้อมูลแท่งราคาของ ${asset.symbol}`}</strong>
              <p>ต้องมีแท่งปิดจริงอย่างน้อย 50 แท่งเพื่อคำนวณ EMA50, RSI และกรอบแนวรับ–แนวต้านอย่างซื่อตรง</p>
            </div>
          </div>
        )}

        {!['thai', 'dr', 'us'].includes(asset.id) && (
          <div style={{ marginTop: '14px' }}>
            <TradePlanCard plan={tradePlan} state={tradePlanState} asset={asset} />
          </div>
        )}

        <p className="ai-deck-disclaimer">
          <ShieldCheck size={14} /> สรุปเพื่อช่วยอ่านกราฟสำหรับผู้เริ่มต้นจากข้อมูลแท่งเทียนจริงเท่านั้น ไม่ใช่คำแนะนำหรือคำสั่งซื้อขายหลักทรัพย์
        </p>
      </div>
    </section>
  );
}
