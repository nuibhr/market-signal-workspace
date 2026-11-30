'use client';

import AccessNotice from '../account/access-notice.jsx';
import { apiIssueCode, requiredAccess } from '../account/access-state.mjs';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Newspaper,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

const AI_ERRORS = {
  LOGIN_REQUIRED: 'กรุณาเข้าสู่ระบบ LINE ก่อนกดให้ AI สรุปบทวิเคราะห์',
  MEMBERSHIP_REQUIRED: 'ฟีเจอร์สรุปด้วย AI สำหรับสมาชิก Trial / Basic / PRO VIP',
  GROK_NOT_CONFIGURED: 'ระบบ AI ยังไม่ได้เชื่อมต่อคีย์',
  GROK_AUTH_FAILED: 'คีย์ AI ไม่ถูกต้อง กรุณาแจ้งผู้ดูแลระบบ',
  GROK_RATE_LIMIT: 'มีผู้ใช้งาน AI หนาแน่น กรุณาลองใหม่อีกครั้ง',
  GROK_TIMEOUT: 'AI ใช้เวลานานเกินไป กรุณากดลองใหม่อีกครั้ง',
  OLLAMA_UNAVAILABLE: 'ระบบ AI ไม่พร้อมใช้งานชั่วคราว',
};

function fmtDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: '2-digit' });
  } catch {
    return String(iso).slice(0, 10);
  }
}

export default function ResearchConsensusPanel({ symbol, currentPrice = null, analysis = null }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiReport, setAiReport] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);
  const [accessKind, setAccessKind] = useState(null);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    if (!aiBusy) {
      setAiElapsedSec(0);
      return undefined;
    }
    const startedAt = Date.now();
    setAiElapsedSec(0);
    const timer = setInterval(() => {
      setAiElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [aiBusy]);

  const load = async (sym, { signal = undefined, force = false } = {}) => {
    if (!sym) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/research?symbol=${encodeURIComponent(sym)}${force ? '&refresh=1' : ''}`, {
        cache: 'no-store',
        signal,
      });
      if (res.ok) {
        const json = await res.json();
        if (!signal?.aborted) setData(json);
      }
    } catch {
      // Non-blocking enrichment card
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    setAccessKind(null);
    setAiReport(null);
    setAiError('');
    const controller = new AbortController();
    load(symbol, { signal: controller.signal });
    return () => controller.abort();
  }, [symbol]);

  const runAiAnalyze = async () => {
    if (aiBusy || !symbol) return;
    setAccessKind(null);
    setAiBusy(true);
    setAiError('');
    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          snapshot: analysis
            ? {
                price: currentPrice ?? analysis.price,
                support: analysis.support,
                resistance: analysis.resistance,
                rsi14: analysis.rsi14,
                trend: analysis.trend,
              }
            : currentPrice
              ? { price: currentPrice }
              : null,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== 'available') {
        const code = apiIssueCode(json, res.status);
        const access = requiredAccess(code, true);
        if (access) {
          setAccessKind(access);
          return;
        }
        throw new Error(AI_ERRORS[code] || 'ยังสรุปบทวิเคราะห์ด้วย AI ไม่ได้ กรุณาลองใหม่');
      }
      setAiReport(json);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiBusy(false);
    }
  };

  const primary = data?.consensusPeriods?.[0] || null;
  const online = data?.onlineResearch?.status === 'available' ? data.onlineResearch : null;
  const fundamentals = online?.fundamentals || null;
  const recentActions = online?.recentActions || [];
  const onlineNews = online?.news || [];
  const reports = data?.brokerReports || [];
  const effectivePrice = Number(online?.currentPrice ?? currentPrice ?? data?.latestPrice);
  const upsidePct =
    primary?.targetMean && Number.isFinite(effectivePrice) && effectivePrice > 0
      ? Math.round(((primary.targetMean - effectivePrice) / effectivePrice) * 1000) / 10
      : online?.upsidePct ?? null;

  return (
    <section
      id="section-research"
      aria-label="มุมมองนักวิเคราะห์ออนไลน์ ข่าวล่าสุด และสรุปด้วย AI"
      style={{
        marginTop: '14px',
        padding: '22px',
        borderRadius: '18px',
        background: 'rgba(15, 23, 42, 0.88)',
        border: '1px solid rgba(148, 163, 184, 0.2)',
        display: 'grid',
        gap: '16px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <BookOpen size={21} color="#38bdf8" />
          <strong style={{ fontSize: '18px', color: '#f8fafc' }}>
            สรุปบทวิเคราะห์ออนไลน์ ({symbol})
          </strong>
          {online && (
            <span style={{ fontSize: '12.5px', fontWeight: 700, padding: '4px 10px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.18)', color: '#6ee7b7', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Globe size={13} /> ออนไลน์อัตโนมัติ
            </span>
          )}
          {online?.drUnderlying && (
            <span style={{ fontSize: '12.5px', fontWeight: 700, padding: '4px 10px', borderRadius: '999px', background: 'rgba(56, 189, 248, 0.16)', color: '#7dd3fc' }}>
              หุ้นแม่ {online.drUnderlying} ({online.currency})
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={runAiAnalyze}
            disabled={aiBusy}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              minHeight: '46px',
              padding: '10px 18px',
              borderRadius: '999px',
              border: 'none',
              background: aiBusy ? 'rgba(56, 189, 248, 0.25)' : 'linear-gradient(135deg, #38bdf8, #818cf8)',
              color: '#020617',
              fontSize: '15px',
              fontWeight: 800,
              cursor: aiBusy ? 'wait' : 'pointer',
              boxShadow: '0 4px 16px rgba(56, 189, 248, 0.28)',
            }}
          >
            {aiBusy ? <Loader2 size={18} style={{ animation: 'nugaomSpin 1s linear infinite' }} /> : <Sparkles size={18} />}
            {aiBusy ? `กำลังสรุป ${symbol}… (${aiElapsedSec} วิ)` : `ให้ AI สรุปบทวิเคราะห์ ${symbol}`}
          </button>

          <button
            type="button"
            onClick={() => load(symbol, { force: true })}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              minHeight: '46px',
              padding: '10px 16px',
              borderRadius: '999px',
              border: '1px solid rgba(148,163,184,0.28)',
              background: 'rgba(30,41,59,0.78)',
              color: '#f1f5f9',
              fontSize: '14.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={16} /> {loading ? 'กำลังดึง…' : 'อัปเดตสด'}
          </button>
        </div>
      </div>

      {aiBusy && (
        <div
          role="status"
          aria-live="polite"
          style={{
            padding: '14px 18px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.14), rgba(129, 140, 248, 0.14))',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            color: '#e0f2fe',
            fontSize: '15px',
          }}
        >
          <style>{`@keyframes nugaomSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
          <Loader2 size={22} color="#38bdf8" style={{ flexShrink: 0, animation: 'nugaomSpin 1s linear infinite' }} />
          <div>
            <strong>กำลังวิเคราะห์ {symbol} ด้วย AI… ({aiElapsedSec} วินาที)</strong>
            <div style={{ color: '#cbd5e1', fontSize: '14px', marginTop: '2px' }}>
              กำลังรวบรวมราคาล่าสุด เป้านักวิเคราะห์ งบสำคัญ และแผนคุมเสี่ยง 2R
            </div>
          </div>
        </div>
      )}

      {accessKind && <AccessNotice kind={accessKind} feature="ขอสรุปบทวิเคราะห์ด้วย AI"
        returnTo={`/research?symbol=${encodeURIComponent(symbol)}#section-research`} />}
      {aiError && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: '12px',
            background: 'rgba(239, 68, 68, 0.16)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#fecaca',
            fontSize: '15px',
          }}
        >
          ⚠️ {aiError}
        </div>
      )}

      {aiReport?.analysis && (
        <div
          role="region"
          aria-label={`ผลวิเคราะห์หุ้น ${symbol} โดย AI`}
          style={{
            padding: '18px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.13), rgba(129, 140, 248, 0.11))',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            display: 'grid',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <strong style={{ fontSize: '17px', color: '#38bdf8' }}>
              ✦ {aiReport.analysis.headline || `สรุปผลวิเคราะห์ ${symbol}`}
            </strong>
            <span style={{ fontSize: '13px', color: '#cbd5e1' }}>
              {aiReport.provider} · {aiReport.model}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px', fontSize: '15px', color: '#f1f5f9', lineHeight: 1.65 }}>
            <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.72)' }}>
              <strong style={{ color: '#72dfb3', display: 'block', marginBottom: '6px', fontSize: '14.5px' }}>📈 มุมมองเทคนิค</strong>
              {aiReport.analysis.technicalView}
            </div>
            <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.72)' }}>
              <strong style={{ color: '#f2be62', display: 'block', marginBottom: '6px', fontSize: '14.5px' }}>🏛️ พื้นฐาน &amp; เป้านักวิเคราะห์</strong>
              {aiReport.analysis.fundamentalView}
            </div>
            <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.72)' }}>
              <strong style={{ color: '#fda4af', display: 'block', marginBottom: '6px', fontSize: '14.5px' }}>🛡️ แผนคุมเสี่ยง 2R</strong>
              {aiReport.analysis.riskPlan}
            </div>
          </div>
        </div>
      )}

      {/* Consensus Summary Card */}
      {primary ? (
        <div style={{ display: 'grid', gap: '14px' }}>
          {data?.consensusPeriods?.map((period) => (
            <div
              key={period.fiscalPeriod}
              style={{
                padding: '18px',
                borderRadius: '14px',
                background: 'rgba(30, 41, 59, 0.6)',
                border: '1px solid rgba(56, 189, 248, 0.2)',
                display: 'grid',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ fontSize: '14.5px', color: '#e2e8f0', fontWeight: 600 }}>
                  ที่มา: <b style={{ color: '#38bdf8' }}>{period.sourceProvider}</b> · นักวิเคราะห์ <b>{period.analystCount}</b> ราย
                </div>
                <span
                  style={{
                    fontSize: '13px',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: period.freshness?.isStale ? 'rgba(239, 68, 68, 0.18)' : 'rgba(16, 185, 129, 0.16)',
                    color: period.freshness?.isStale ? '#fca5a5' : '#6ee7b7',
                  }}
                >
                  {period.freshness?.isStale && <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: '4px' }} />}
                  {period.freshness?.label || 'อัปเดตออนไลน์'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '14px' }}>
                <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.55)' }}>
                  <span style={{ color: '#94a3b8', display: 'block', fontSize: '13.5px' }}>เป้าหมายเฉลี่ย</span>
                  <strong style={{ fontSize: '24px', color: '#ffffff' }}>
                    {period.targetMean !== null ? `${period.targetMean.toLocaleString()} ${period.currency}` : '—'}
                  </strong>
                  {upsidePct !== null && period === primary && (
                    <div style={{ color: upsidePct >= 0 ? '#34d399' : '#f87171', fontWeight: 800, fontSize: '14px', marginTop: '2px' }}>
                      <TrendingUp size={14} style={{ verticalAlign: '-2px', marginRight: '4px' }} />
                      {upsidePct >= 0 ? `+${upsidePct}%` : `${upsidePct}%`} จากราคาล่าสุด
                    </div>
                  )}
                </div>

                <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.55)' }}>
                  <span style={{ color: '#94a3b8', display: 'block', fontSize: '13.5px' }}>กรอบราคาเป้า (ต่ำ–สูง)</span>
                  <strong style={{ fontSize: '20px', color: '#e2e8f0' }}>
                    {period.targetLow ?? '—'} – {period.targetHigh ?? '—'} {period.currency}
                  </strong>
                </div>

                <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.55)' }}>
                  <span style={{ color: '#94a3b8', display: 'block', fontSize: '13.5px' }}>ความเห็นนักวิเคราะห์</span>
                  <div style={{ display: 'flex', gap: '10px', fontSize: '16px', fontWeight: 800, marginTop: '4px' }}>
                    <span style={{ color: '#34d399' }}>ซื้อ {period.counts.buy}</span>
                    <span style={{ color: '#fbbf24' }}>ถือ {period.counts.hold}</span>
                    <span style={{ color: '#f87171' }}>ขาย {period.counts.sell}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : loading ? (
        <p style={{ margin: 0, fontSize: '15.5px', color: '#cbd5e1' }}>กำลังดึงข้อมูลนักวิเคราะห์ออนไลน์สำหรับ {symbol}…</p>
      ) : (
        <p style={{ margin: 0, fontSize: '15.5px', color: '#cbd5e1' }}>
          ยังไม่มีเป้านักวิเคราะห์ออนไลน์สำหรับ {symbol} — กดปุ่ม &ldquo;ให้ AI สรุปบทวิเคราะห์&rdquo; ด้านบนเพื่อให้ AI วิเคราะห์จากราคาและข้อมูลจริงได้ทันที
        </p>
      )}

      {/* Automated Online Fundamentals Strip */}
      {fundamentals && (
        <div style={{ display: 'grid', gap: '10px' }}>
          <strong style={{ fontSize: '15px', color: '#e2e8f0' }}>📊 ตัวเลขงบและมูลค่าสำคัญ (ดึงออนไลน์อัตโนมัติ)</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
            <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.5)' }}>
              <span style={{ display: 'block', fontSize: '13px', color: '#94a3b8' }}>P/E (ปัจจุบัน)</span>
              <strong style={{ fontSize: '18px', color: '#f8fafc' }}>{fundamentals.trailingPE != null ? `${fundamentals.trailingPE}x` : '—'}</strong>
            </div>
            <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.5)' }}>
              <span style={{ display: 'block', fontSize: '13px', color: '#94a3b8' }}>ปันผล (Yield)</span>
              <strong style={{ fontSize: '18px', color: '#34d399' }}>{fundamentals.dividendYieldPct != null ? `${fundamentals.dividendYieldPct}%` : '—'}</strong>
            </div>
            <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.5)' }}>
              <span style={{ display: 'block', fontSize: '13px', color: '#94a3b8' }}>ROE</span>
              <strong style={{ fontSize: '18px', color: '#38bdf8' }}>{fundamentals.roePct != null ? `${fundamentals.roePct}%` : '—'}</strong>
            </div>
            <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.5)' }}>
              <span style={{ display: 'block', fontSize: '13px', color: '#94a3b8' }}>รายได้เติบโต</span>
              <strong style={{ fontSize: '18px', color: fundamentals.revenueGrowthPct >= 0 ? '#34d399' : '#f87171' }}>
                {fundamentals.revenueGrowthPct != null ? `${fundamentals.revenueGrowthPct >= 0 ? '+' : ''}${fundamentals.revenueGrowthPct}%` : '—'}
              </strong>
            </div>
            <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.5)' }}>
              <span style={{ display: 'block', fontSize: '13px', color: '#94a3b8' }}>อัตรากำไรสุทธิ</span>
              <strong style={{ fontSize: '18px', color: '#f8fafc' }}>{fundamentals.profitMarginPct != null ? `${fundamentals.profitMarginPct}%` : '—'}</strong>
            </div>
            <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.5)' }}>
              <span style={{ display: 'block', fontSize: '13px', color: '#94a3b8' }}>กรอบ 52 สัปดาห์</span>
              <strong style={{ fontSize: '16px', color: '#e2e8f0' }}>
                {fundamentals.fiftyTwoWeekLow ?? '—'} – {fundamentals.fiftyTwoWeekHigh ?? '—'}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Recent Institutional Analyst Actions (US / DR Underlyings) */}
      {recentActions.length > 0 && (
        <div style={{ display: 'grid', gap: '8px' }}>
          <strong style={{ fontSize: '15px', color: '#e2e8f0' }}>🏦 มุมมองโบรกเกอร์ล่าสุด (ดึงออนไลน์)</strong>
          <div style={{ display: 'grid', gap: '8px' }}>
            {recentActions.map((act, idx) => (
              <div
                key={`${act.firm}:${act.date}:${idx}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'rgba(30, 41, 59, 0.48)',
                  fontSize: '14.5px',
                }}
              >
                <strong style={{ color: '#f8fafc' }}>{act.firm}</strong>
                <span style={{ color: '#7dd3fc', fontWeight: 700 }}>
                  {act.fromGrade ? `${act.fromGrade} → ` : ''}
                  {act.toGrade}
                </span>
                <span style={{ color: '#94a3b8', fontSize: '13.5px' }}>{fmtDate(act.date)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Online News Headlines */}
      {onlineNews.length > 0 && (
        <div style={{ display: 'grid', gap: '8px' }}>
          <strong style={{ fontSize: '15px', color: '#e2e8f0', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
            <Newspaper size={17} color="#38bdf8" /> ข่าวสารออนไลน์ล่าสุด
          </strong>
          <div style={{ display: 'grid', gap: '8px' }}>
            {onlineNews.map((item) => (
              <a
                key={item.url}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'rgba(15, 23, 42, 0.65)',
                  border: '1px solid rgba(148, 163, 184, 0.14)',
                  color: '#f1f5f9',
                  textDecoration: 'none',
                  fontSize: '15px',
                  lineHeight: 1.5,
                }}
              >
                <span>
                  <strong style={{ display: 'block', fontWeight: 600 }}>{item.title}</strong>
                  <small style={{ color: '#94a3b8', fontSize: '13px' }}>
                    {item.source} {item.publishedAt ? `· ${fmtDate(item.publishedAt)}` : ''}
                  </small>
                </span>
                <ExternalLink size={18} color="#38bdf8" style={{ flexShrink: 0 }} />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Existing Verified Broker Reports (if any in DB) */}
      {reports.length > 0 && (
        <div style={{ display: 'grid', gap: '8px' }}>
          <strong style={{ fontSize: '15px', color: '#e2e8f0' }}>บทวิเคราะห์เพิ่มเติมในระบบ ({reports.length})</strong>
          {reports.map((rep) => (
            <article
              key={rep.documentId}
              style={{
                padding: '14px',
                borderRadius: '12px',
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid rgba(148, 163, 184, 0.18)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <strong style={{ fontSize: '15px', color: '#f8fafc', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <FileText size={16} color="#38bdf8" /> {rep.brokerName} · {rep.reportTitle}
                </strong>
                <span style={{ fontSize: '14px', color: '#cbd5e1' }}>
                  {rep.reportDate || ''} · <b style={{ color: '#38bdf8' }}>{rep.targetPrice ? `TP ${rep.targetPrice} ${rep.currency}` : ''}</b>
                </span>
              </div>
              {rep.evidenceQuote && (
                <p style={{ margin: '6px 0 0', fontSize: '14px', color: '#cbd5e1' }}>
                  <CheckCircle2 size={14} color="#34d399" style={{ verticalAlign: '-2px', marginRight: '6px' }} />
                  &ldquo;{rep.evidenceQuote}&rdquo;
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      <small style={{ display: 'block', fontSize: '13px', color: '#94a3b8' }}>
        ข้อมูลดึงจากแหล่งออนไลน์เพื่อประกอบการตัดสินใจ ไม่ใช่คำสั่งซื้อขายอัตโนมัติ
      </small>
    </section>
  );
}
