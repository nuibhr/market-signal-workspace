'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Compass,
  Radar,
  ShieldCheck,
  Sparkles,
  Target,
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

function buildBeginnerBrief(asset, analysis, tradePlan, aiResult) {
  if (!analysis) return null;
  const priceStr = formatQuotePrice(analysis.price, asset);
  const supStr = formatQuotePrice(analysis.support, asset);
  const resStr = formatQuotePrice(analysis.resistance, asset);
  const ema20Str = formatQuotePrice(analysis.ema20, asset);
  const ema50Str = formatQuotePrice(analysis.ema50, asset);
  const rr = analysis.levels?.rrPlan;
  const refEntry = tradePlan?.entry ?? rr?.entry ?? analysis.price;
  const refStop = tradePlan?.stopLoss ?? rr?.stop ?? analysis.support;
  const refTarget = tradePlan?.tp1 ?? rr?.target ?? analysis.resistance;
  const entryStr = formatQuotePrice(refEntry, asset);
  const stopStr = formatQuotePrice(refStop, asset);
  const targetStr = formatQuotePrice(refTarget, asset);

  const distSup = pctDiff(analysis.support, analysis.price);
  const distRes = pctDiff(analysis.price, analysis.resistance);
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

  const overviewText = aiLiveSummary
    ? `${aiLiveSummary} — ราคาปัจจุบันอยู่ที่ ${priceStr} (แนวรับใกล้สุด ${supStr} · แนวต้านถัดไป ${resStr})`
    : `ตอนนี้ ${asset.symbol} ราคา ${priceStr} ${aboveEma20 ? `ยืนอยู่เหนือเส้นค่าเฉลี่ยระยะสั้น (${ema20Str}) แปลว่ายังมีแรงซื้อพยุงอยู่` : `ยังอยู่ใต้เส้นค่าเฉลี่ยระยะสั้น (${ema20Str}) แปลว่าแรงขายยังกดไว้เล็กน้อย`} และ${emaBullish ? `แนวโน้มกลาง (${ema50Str}) ยังชี้ขึ้นสวยครับ` : `ภาพระยะกลางยังต้องรอให้กลับมายืนเหนือ ${ema50Str} ให้มั่นคงก่อนครับ`}`;

  const entryGuide = `สำหรับมือใหม่ หลักง่ายๆ คือ "ซื้อใกล้แนวรับ ไม่ไล่ซื้อตอนห่างไกล" — โซนแนวรับสำคัญของ ${asset.symbol} อยู่ที่ ${supStr}${distSup != null ? ` (ห่างจากราคาตอนนี้ประมาณ ${Math.abs(distSup).toFixed(1)}%)` : ''} และแนวต้านด้านบนอยู่ที่ ${resStr}${distRes != null ? ` (เหลือระยะวิ่งประมาณ ${Math.max(0, distRes).toFixed(1)}%)` : ''} ถ้าเข้าใกล้แนวรับจะได้เปรียบเรื่องจุดคัทที่แคบกว่ามากครับ`;

  const stopGuide = `ก่อนกดซื้อทุกครั้ง มือใหม่ควรถามตัวเองก่อนว่า "ถ้าผิดทางจะยอมเสียกี่บาท" — จากกราฟตอนนี้ จุดอ้างอิงเข้า ${entryStr} จุดคัทลอสอยู่ที่ ${stopStr}${stopPct != null && stopPct > 0 ? ` (ระยะเสี่ยงราว ${stopPct.toFixed(1)}%)` : ''} และเป้าคุ้มเสี่ยง 2R อยู่ที่ ${targetStr} แนะนำกดปุ่ม "ส่งไปคำนวณไม้ 2R" ด้านขวาเพื่อให้ระบบคิดจำนวนหุ้นที่เหมาะกับเงินทุนของคุณอัตโนมัติครับ`;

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

  const speechScript = `สรุปกราฟ ${asset.symbol} แบบเข้าใจง่ายครับ ${mood.headline} ราคาปัจจุบัน ${priceStr} แนวรับสำคัญ ${supStr} แนวต้าน ${resStr} จุดคัทลอสอ้างอิง ${stopStr} เป้าสองอาร์ ${targetStr} ข้อควรระวัง ${riskGuide}`;

  return {
    mood,
    healthScore: computeChartHealthScore(analysis),
    refEntry,
    refStop,
    refTarget,
    overviewText,
    entryGuide,
    stopGuide,
    riskGuide,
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
    () => buildBeginnerBrief(asset, analysis, tradePlan, aiResult),
    [asset, analysis, tradePlan, aiResult]
  );

  const activeText = useMemo(() => {
    if (!brief) return '';
    if (activePrompt === 'entry') return brief.entryGuide;
    if (activePrompt === 'stop') return brief.stopGuide;
    if (activePrompt === 'risk') return brief.riskGuide;
    return brief.overviewText;
  }, [brief, activePrompt]);

  // Playful real-time typewriter reveal whenever user triggers AI Scan or switches interactive Q&A tab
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

  // Price ladder position (0% = support, 100% = resistance)
  const pricePosPct = useMemo(() => {
    if (!analysis || !Number.isFinite(analysis.support) || !Number.isFinite(analysis.resistance) || !Number.isFinite(analysis.price)) return 50;
    const span = analysis.resistance - analysis.support;
    if (span <= 0) return 50;
    return Math.max(4, Math.min(96, ((analysis.price - analysis.support) / span) * 100));
  }, [analysis]);

  const riskMarket = ['thai', 'dr', 'us', 'tfex', 'forex'].includes(asset?.id) ? asset.id : 'thai';
  const riskParams = new URLSearchParams({ market: riskMarket, symbol: asset?.symbol || '' });
  if (Number.isFinite(brief?.refEntry) && brief.refEntry > 0) riskParams.set('entry', Number(brief.refEntry).toFixed(2));
  if (Number.isFinite(brief?.refStop) && brief.refStop > 0) riskParams.set('sl', Number(brief.refStop).toFixed(2));
  const riskHref = `/risk?${riskParams.toString()}`;
  const researchHref = `/research?symbol=${encodeURIComponent(asset?.symbol || 'PTT')}`;

  const promptTabs = [
    { id: 'overview', label: '🧭 สรุปทรงกราฟ (มือใหม่)' },
    { id: 'entry', label: '🟢 ดูโซนแนวรับตรงไหน?' },
    { id: 'stop', label: '🛡️ ถ้าผิดทางคัทตรงไหน?' },
    { id: 'risk', label: '⚠️ จุดเสี่ยงที่ต้องระวัง' },
  ];

  return (
    <section id="section-signals" className="insight-rail ai-deck-full" aria-label="AI วิเคราะห์กราฟแบบโต้ตอบสำหรับมือใหม่">
      <div className="panel ai-deck-card">
        <div className="ai-deck-head">
          <div className="ai-deck-title-wrap">
            <span className="ai-deck-kicker">
              <Sparkles size={14} /> AI CHART SCAN · อ่านกราฟภาษามือใหม่เข้าใจง่าย ({asset.symbol} · {timeframe})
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
                <span>{aiScanning ? 'กำลังสแกนกราฟสด…' : `AI สแกนกราฟ ${asset.symbol} สด`}</span>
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
                      : `📊 วิเคราะห์จากแท่งปิดจริง · ${latestDay}`}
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
                  <strong>
                    {promptTabs.find(t => t.id === activePrompt)?.label}
                  </strong>
                  {!current && <small className="ai-hist-tag">อ้างอิงแท่งปิดย้อนหลัง</small>}
                </div>
                <p className="ai-mentor-text">
                  {activeText.slice(0, typedLen)}
                  {typedLen < activeText.length && <span className="ai-cursor" aria-hidden="true">▍</span>}
                </p>
                {aiState === 'MEMBERSHIP_REQUIRED' && (
                  <small className="ai-note-muted">
                    เข้าสู่ระบบ LINE (ทดลองฟรี 7 วัน) เพื่อปลดล็อกบทวิเคราะห์ AI Grok สดแบบเรียลไทม์บนกราฟนี้
                  </small>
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
                    <strong>{formatQuotePrice(analysis.support, asset)}</strong>
                  </div>
                  <div className="is-now">
                    <span>📍 ราคาล่าสุด</span>
                    <strong>{formatQuotePrice(analysis.price, asset)}</strong>
                  </div>
                  <div className="is-res">
                    <span>🔴 แนวต้าน (Resistance)</span>
                    <strong>{formatQuotePrice(analysis.resistance, asset)}</strong>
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
