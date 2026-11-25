'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, FileText, Loader2, RefreshCw, Sparkles, TrendingUp } from 'lucide-react';

const AI_ERRORS = {
  LOGIN_REQUIRED: 'กรุณาเข้าสู่ระบบ LINE (หรือเลือกสิทธิ์ใน /dev) ก่อนกดวิเคราะห์หุ้นด้วย AI',
  MEMBERSHIP_REQUIRED: 'ฟีเจอร์วิเคราะห์หุ้นด้วย AI สำหรับสมาชิก Trial / Basic / PRO VIP',
  GROK_NOT_CONFIGURED: 'ยังไม่ได้ตั้งค่าคีย์ GROK_API_KEY หรือ GROQ_API_KEY ใน .env.local',
  GROK_AUTH_FAILED: 'คีย์ Grok / Groq API ไม่ถูกต้อง กรุณาตรวจสอบใน .env.local',
  GROK_RATE_LIMIT: 'Grok / Groq API จำกัดคำขอชั่วคราว กรุณาลองใหม่อีกครั้ง',
  GROK_TIMEOUT: 'การวิเคราะห์ใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง',
  OLLAMA_UNAVAILABLE: 'ยังไม่ได้ตั้งค่าคีย์ Grok และยังไม่ได้เปิด Ollama ในเครื่อง',
};

export default function ResearchConsensusPanel({ symbol, currentPrice = null, analysis = null }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiReport, setAiReport] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);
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

  const load = async (sym, signal) => {
    if (!sym) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/research?symbol=${encodeURIComponent(sym)}`, {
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
    setAiReport(null);
    setAiError('');
    const controller = new AbortController();
    load(symbol, controller.signal);
    return () => controller.abort();
  }, [symbol]);

  const runAiAnalyze = async () => {
    if (aiBusy || !symbol) return;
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
        throw new Error(AI_ERRORS[json.error] || json.error || 'ไม่สามารถวิเคราะห์หุ้นด้วย AI ได้');
      }
      setAiReport(json);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiBusy(false);
    }
  };

  const primary = data?.consensusPeriods?.[0] || null;
  const reports = data?.brokerReports || [];
  const priceNum = Number(currentPrice);
  const upsidePct =
    primary?.targetMean && Number.isFinite(priceNum) && priceNum > 0
      ? Math.round(((primary.targetMean - priceNum) / priceNum) * 1000) / 10
      : null;

  return (
    <section
      id="section-research"
      aria-label="มุมมองนักวิเคราะห์ บทวิเคราะห์โบรกเกอร์ และปุ่มวิเคราะห์หุ้นด้วย AI"
      style={{
        marginTop: '18px',
        padding: '18px 20px',
        borderRadius: '16px',
        background: 'rgba(15, 23, 42, 0.85)',
        border: '1px solid rgba(148, 163, 184, 0.18)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <BookOpen size={17} color="#38bdf8" />
          <strong style={{ fontSize: '15px', color: '#f8fafc' }}>
            Consensus, บทวิเคราะห์ &amp; AI วิเคราะห์หุ้น ({symbol})
          </strong>
          {primary?.rightsStatus === 'LOCAL_DEV_ONLY' && (
            <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24' }}>
              LOCAL DEV PREVIEW · AGGREGATE
            </span>
          )}
          {primary?.rightsStatus === 'CONFIRMED' && (
            <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.16)', color: '#34d399' }}>
              LICENSED / VERIFIED
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={runAiAnalyze}
            disabled={aiBusy}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '10px',
              border: 'none',
              background: aiBusy ? 'rgba(56, 189, 248, 0.25)' : 'linear-gradient(135deg, #38bdf8, #818cf8)',
              color: '#020617',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: aiBusy ? 'wait' : 'pointer',
              boxShadow: '0 4px 14px rgba(56, 189, 248, 0.25)',
            }}
          >
            {aiBusy ? <Loader2 size={14} style={{ animation: 'nugaomSpin 1s linear infinite' }} /> : <Sparkles size={14} />}
            {aiBusy ? `กำลังวิเคราะห์ ${symbol}… (${aiElapsedSec} วิ)` : `วิเคราะห์หุ้น ${symbol} ด้วย AI (Grok)`}
          </button>

          <button
            type="button"
            onClick={() => load(symbol)}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid rgba(148,163,184,0.22)',
              background: 'rgba(30,41,59,0.7)',
              color: '#cbd5e1',
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={12} /> {loading ? 'กำลังโหลด…' : 'อัปเดต'}
          </button>
        </div>
      </div>

      {aiBusy && (
        <div
          role="status"
          aria-live="polite"
          style={{
            marginBottom: '12px',
            padding: '12px 16px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.12), rgba(129, 140, 248, 0.12))',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            color: '#e0f2fe',
          }}
        >
          <style>{`@keyframes nugaomSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
          <Loader2 size={18} color="#38bdf8" style={{ flexShrink: 0, animation: 'nugaomSpin 1s linear infinite' }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12.5px' }}>
            <strong style={{ color: '#f8fafc' }}>
              กำลังวิเคราะห์หุ้น {symbol} ด้วย AI (Grok)… {aiElapsedSec} วินาที
            </strong>
            <span style={{ color: '#94a3b8', fontSize: '12px' }}>
              กำลังดึงแท่งราคาล่าสุด แนวรับ-แนวต้าน Consensus นักวิเคราะห์ และคำนวณแผนความเสี่ยง 2R
            </span>
          </div>
        </div>
      )}

      {aiError && (
        <div
          role="alert"
          style={{
            marginBottom: '12px',
            padding: '10px 14px',
            borderRadius: '10px',
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#fca5a5',
            fontSize: '12.5px',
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
            marginBottom: '14px',
            padding: '14px 16px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.12), rgba(129, 140, 248, 0.1))',
            border: '1px solid rgba(56, 189, 248, 0.32)',
            display: 'grid',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <strong style={{ fontSize: '14px', color: '#38bdf8' }}>
              ✦ {aiReport.analysis.headline || `สรุปผลวิเคราะห์ ${symbol}`}
            </strong>
            <span style={{ fontSize: '11px', color: '#94a3b8' }}>
              {aiReport.provider} · {aiReport.model}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', fontSize: '12.5px', color: '#e2e8f0', lineHeight: 1.5 }}>
            <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(15, 23, 42, 0.65)' }}>
              <small style={{ color: '#72dfb3', fontWeight: 700, display: 'block', marginBottom: '4px' }}>📈 มุมมองเทคนิค</small>
              {aiReport.analysis.technicalView}
            </div>
            <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(15, 23, 42, 0.65)' }}>
              <small style={{ color: '#f2be62', fontWeight: 700, display: 'block', marginBottom: '4px' }}>🏛️ Consensus &amp; บทวิเคราะห์</small>
              {aiReport.analysis.fundamentalView}
            </div>
            <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(15, 23, 42, 0.65)' }}>
              <small style={{ color: '#fda4af', fontWeight: 700, display: 'block', marginBottom: '4px' }}>🛡️ แผนคุมความเสี่ยง 2R</small>
              {aiReport.analysis.riskPlan}
            </div>
          </div>
        </div>
      )}

      {!primary && !reports.length ? (
        <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8' }}>
          ยังไม่มีข้อมูล IAA Consensus หรือบทวิเคราะห์ PDF ที่ผ่านการตรวจสิทธิ์สำหรับ {symbol} (แอดมินสามารถนำเข้าหรือตรวจทานได้ที่หลังบ้าน Tab &ldquo;บทวิเคราะห์ &amp; IAA&rdquo;)
        </p>
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          {data?.consensusPeriods?.map((period) => (
            <div
              key={period.fiscalPeriod}
              style={{
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'rgba(30, 41, 59, 0.55)',
                border: '1px solid rgba(56, 189, 248, 0.16)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                <div style={{ fontSize: '12px', color: '#cbd5e1', fontWeight: 600 }}>
                  งวดประมาณการ: <b style={{ color: '#38bdf8' }}>{period.fiscalPeriod}</b> · ที่มา: {period.sourceProvider} ·{' '}
                  <b>{period.analystCount}</b> นักวิเคราะห์
                </div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background:
                      period.freshness?.status === 'stale'
                        ? 'rgba(239, 68, 68, 0.16)'
                        : period.freshness?.status === 'unknown'
                          ? 'rgba(245, 158, 11, 0.16)'
                          : 'rgba(16, 185, 129, 0.14)',
                    color:
                      period.freshness?.status === 'stale'
                        ? '#fca5a5'
                        : period.freshness?.status === 'unknown'
                          ? '#fbbf24'
                          : '#6ee7b7',
                  }}
                >
                  {period.freshness?.isStale && <AlertTriangle size={11} style={{ verticalAlign: '-1px', marginRight: '4px' }} />}
                  {period.freshness?.label || 'ไม่ระบุวันที่'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px' }}>
                <div>
                  <small style={{ color: '#94a3b8', display: 'block', fontSize: '11px' }}>เป้าหมายเฉลี่ย</small>
                  <strong style={{ fontSize: '18px', color: '#f8fafc' }}>
                    {period.targetMean !== null ? `${period.targetMean.toLocaleString()} ${period.currency}` : '—'}
                  </strong>
                  {upsidePct !== null && period === primary && (
                    <small style={{ display: 'block', color: upsidePct >= 0 ? '#34d399' : '#f87171', fontWeight: 700, fontSize: '11px' }}>
                      <TrendingUp size={11} style={{ verticalAlign: '-1px', marginRight: '3px' }} />
                      {upsidePct >= 0 ? `+${upsidePct}%` : `${upsidePct}%`} เทียบราคาปัจจุบัน
                    </small>
                  )}
                </div>
                <div>
                  <small style={{ color: '#94a3b8', display: 'block', fontSize: '11px' }}>กรอบ High – Low</small>
                  <strong style={{ fontSize: '15px', color: '#e2e8f0' }}>
                    {period.targetLow ?? '—'} – {period.targetHigh ?? '—'}
                  </strong>
                </div>
                <div>
                  <small style={{ color: '#94a3b8', display: 'block', fontSize: '11px' }}>สัดส่วนคำแนะนำ</small>
                  <div style={{ display: 'flex', gap: '6px', fontSize: '12px', fontWeight: 700, marginTop: '2px' }}>
                    <span style={{ color: '#34d399' }}>ซื้อ {period.counts.buy}</span>
                    <span style={{ color: '#fbbf24' }}>ถือ {period.counts.hold}</span>
                    <span style={{ color: '#f87171' }}>ขาย {period.counts.sell}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}

          {reports.length > 0 ? (
            <div style={{ display: 'grid', gap: '8px' }}>
              <small style={{ color: '#94a3b8', fontWeight: 700, fontSize: '11px' }}>
                บทวิเคราะห์ที่ผ่านการตรวจสอบ ({reports.length} ฉบับ):
              </small>
              {reports.map((rep) => (
                <article
                  key={rep.documentId}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(15, 23, 42, 0.7)',
                    border: '1px solid rgba(148, 163, 184, 0.16)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
                    <strong style={{ fontSize: '13px', color: '#f8fafc', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <FileText size={14} color="#38bdf8" /> {rep.brokerName} · {rep.reportTitle}
                    </strong>
                    <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                      {rep.reportDate || 'ไม่ระบุวันที่'} · {rep.fiscalPeriod} ·{' '}
                      <b style={{ color: '#38bdf8' }}>{rep.targetPrice ? `TP ${rep.targetPrice} ${rep.currency}` : 'ไม่ระบุเป้า'}</b>{' '}
                      {rep.recommendationRaw ? `(${rep.recommendationRaw})` : ''}
                    </span>
                  </div>
                  {rep.evidenceQuote && (
                    <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#cbd5e1', fontStyle: 'italic' }}>
                      <CheckCircle2 size={12} color="#34d399" style={{ verticalAlign: '-1px', marginRight: '5px' }} />
                      หลักฐาน [หน้า {rep.evidencePage ?? '?'}]: &ldquo;{rep.evidenceQuote}&rdquo;
                    </p>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>
              ℹ️ ยังไม่มีหลักฐานอ้างอิงจากเอกสาร PDF โบรกเกอร์สำหรับ {symbol}
            </p>
          )}
        </div>
      )}

      <small style={{ display: 'block', marginTop: '10px', fontSize: '11px', color: '#64748b' }}>
        {data?.disclaimer || 'ข้อมูลนักวิเคราะห์เป็นข้อมูลประกอบการค้นคว้า ไม่ใช่คำสั่งซื้อขายอัตโนมัติ'}
      </small>
    </section>
  );
}
