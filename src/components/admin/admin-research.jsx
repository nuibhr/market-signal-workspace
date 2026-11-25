'use client';

import { useState } from 'react';
import { BookOpen, Check, DownloadCloud, FileText, RefreshCw, Trash2, Upload, XCircle } from 'lucide-react';
import { useAdminResource } from './use-admin-resource.mjs';

const SAMPLE_IAA_CSV = `symbol,broker_name,fiscal_period,target_price,recommendation,eps,dividend_yield_pct,source_as_of
PTT,BLS,FY2026,42.5,Trading Buy,3.45,5.2,2026-11-10
PTT,PI,FY2026,44.0,Buy,3.60,5.5,2026-11-12`;

export default function AdminResearch() {
  const [filterSymbol, setFilterSymbol] = useState('');
  const research = useAdminResource(`/api/admin/research?symbol=${encodeURIComponent(filterSymbol)}`);
  const [csvPayload, setCsvPayload] = useState(SAMPLE_IAA_CSV);
  const [devSymbol, setDevSymbol] = useState('PTT');
  const [reportForm, setReportForm] = useState({
    symbol: 'PTT',
    brokerName: 'Pi Securities (003)',
    reportTitle: 'PTT Earnings & Outlook Update',
    reportDate: '2026-11-12',
    fiscalPeriod: 'FY2026',
    rawText: '--- Page 1 ---\nRecommendation: Buy\nTarget Price: 44.00 THB\nคาดกำไรสุทธิปี FY2026 เติบโตจากการฟื้นตัวของธุรกิจก๊าซและปิโตรเคมี',
    autoApprove: false,
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const postAction = async (payload, okMsg) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || json.reason || 'ทำรายการไม่สำเร็จ');
      setNotice(typeof okMsg === 'function' ? okMsg(json) : okMsg);
      research.reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const summary = research.data?.summary || {};
  const docs = research.data?.documents || [];
  const consensus = research.data?.consensus || [];

  return (
    <div style={{ display: 'grid', gap: '18px' }}>
      <section className="account-card">
        <div className="admin-section-title">
          <div>
            <h2>📚 คลังบทวิเคราะห์โบรกเกอร์ &amp; IAA Consensus</h2>
            <p>นำเข้าข้อมูล IAA Consensus ที่ได้รับอนุญาต, ตรวจทานข้อความสกัดจาก PDF พร้อมอ้างอิงเลขหน้า และแยกปีงบประมาณ</p>
          </div>
          <button className="account-secondary" onClick={research.reload} disabled={research.loading}>
            <RefreshCw size={16} /> รีเฟรช
          </button>
        </div>

        <div className="admin-stat-grid compact" style={{ marginBottom: '16px' }}>
          <article><span>Consensus Records</span><strong>{summary.consensusCount ?? 0}</strong></article>
          <article><span>เอกสารโบรกเกอร์ทั้งหมด</span><strong>{summary.documentCount ?? 0}</strong></article>
          <article><span>ผ่านการตรวจ (Approved)</span><strong style={{ color: '#34d399' }}>{summary.approvedCount ?? 0}</strong></article>
          <article><span>รอตรวจทาน (Needs Review)</span><strong style={{ color: '#fbbf24' }}>{summary.needsReviewCount ?? 0}</strong></article>
        </div>

        {notice && <div className="account-alert success" role="status"><Check size={16} /> {notice}</div>}
        {error && <div className="account-alert error" role="alert"><XCircle size={16} /> {error}</div>}

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginTop: '8px' }}>
          <input
            value={devSymbol}
            onChange={(e) => setDevSymbol(e.target.value.toUpperCase())}
            placeholder="ชื่อหุ้น เช่น PTT, ADVANC, NVDA"
            style={{ padding: '8px 12px', borderRadius: '10px', background: 'rgba(15,23,42,0.8)', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.25)' }}
          />
          <button
            type="button"
            className="account-secondary"
            disabled={busy || !devSymbol.trim()}
            onClick={() =>
              postAction(
                { action: 'fetch-dev-consensus', symbol: devSymbol.trim() },
                (j) => `ดึง Consensus อ้างอิง ${j.symbol} (${j.provider}) แล้ว`
              )
            }
          >
            <DownloadCloud size={15} /> ดึง Consensus ทดสอบ (Yahoo Local Dev / FMP US)
          </button>
        </div>
      </section>

      {/* Import IAA CSV / JSON */}
      <section className="account-card">
        <h3><Upload size={16} style={{ verticalAlign: '-2px' }} /> 1. นำเข้าตาราง IAA Consensus (CSV / JSON ที่ได้รับอนุญาต)</h3>
        <textarea
          rows={5}
          value={csvPayload}
          onChange={(e) => setCsvPayload(e.target.value)}
          style={{ width: '100%', marginTop: '10px', padding: '12px', borderRadius: '12px', background: 'rgba(15,23,42,0.85)', color: '#e2e8f0', border: '1px solid rgba(148,163,184,0.25)', fontFamily: 'monospace', fontSize: '12px' }}
        />
        <div style={{ marginTop: '10px', display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className="account-primary"
            disabled={busy || !csvPayload.trim()}
            onClick={() =>
              postAction(
                { action: 'import-iaa', payload: csvPayload, sourceProvider: 'iaa_export', rightsStatus: 'CONFIRMED' },
                (j) => `นำเข้าสำเร็จ ${j.imported} รายการ (ข้าม ${j.skipped} รายการ)`
              )
            }
          >
            <BookOpen size={15} /> นำเข้า IAA Consensus
          </button>
        </div>
      </section>

      {/* Ingest Broker Research Note / Extracted PDF Text */}
      <section className="account-card">
        <h3><FileText size={16} style={{ verticalAlign: '-2px' }} /> 2. เพิ่มบทวิเคราะห์โบรกเกอร์ (สกัด Target + หลักฐานเลขหน้าอัตโนมัติ)</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginTop: '10px' }}>
          <input value={reportForm.symbol} onChange={(e) => setReportForm({ ...reportForm, symbol: e.target.value.toUpperCase() })} placeholder="Symbol (PTT)" />
          <input value={reportForm.brokerName} onChange={(e) => setReportForm({ ...reportForm, brokerName: e.target.value })} placeholder="ชื่อโบรกเกอร์" />
          <input value={reportForm.reportTitle} onChange={(e) => setReportForm({ ...reportForm, reportTitle: e.target.value })} placeholder="ชื่อรายงาน" />
          <input value={reportForm.reportDate} onChange={(e) => setReportForm({ ...reportForm, reportDate: e.target.value })} placeholder="วันที่ YYYY-MM-DD" />
        </div>
        <textarea
          rows={5}
          value={reportForm.rawText}
          onChange={(e) => setReportForm({ ...reportForm, rawText: e.target.value })}
          placeholder="วางข้อความที่สกัดจาก PDF (รองรับ --- Page 1 --- เพื่ออ้างอิงเลขหน้า)"
          style={{ width: '100%', marginTop: '10px', padding: '12px', borderRadius: '12px', background: 'rgba(15,23,42,0.85)', color: '#e2e8f0', border: '1px solid rgba(148,163,184,0.25)', fontSize: '12px' }}
        />
        <div style={{ marginTop: '10px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="account-primary"
            disabled={busy}
            onClick={() =>
              postAction(
                { action: 'ingest-report', ...reportForm },
                (j) => `บันทึกเอกสารสถานะ "${j.document?.review_status}" (TP=${j.document?.target_price ?? 'รอตรวจ'})`
              )
            }
          >
            บันทึกเข้าคิวตรวจสอบ / สกัดข้อมูล
          </button>
        </div>
      </section>

      {/* Review Queue & Active Records */}
      <section className="account-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ margin: 0 }}>3. รายการรอตรวจทาน &amp; บทวิเคราะห์ในระบบ ({docs.length} เอกสาร · {consensus.length} Consensus)</h3>
          <input
            value={filterSymbol}
            onChange={(e) => setFilterSymbol(e.target.value.toUpperCase())}
            placeholder="กรองตามชื่อหุ้น…"
            style={{ padding: '6px 10px', borderRadius: '8px', background: 'rgba(15,23,42,0.8)', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.25)', fontSize: '12px' }}
          />
        </div>

        <div style={{ display: 'grid', gap: '8px' }}>
          {docs.map((doc) => (
            <article key={doc.document_id} style={{ padding: '12px', borderRadius: '10px', background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(148,163,184,0.16)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <strong>{doc.symbol} · {doc.broker_name}</strong>{' '}
                  <small style={{ color: '#94a3b8' }}>({doc.report_title} · v{doc.version})</small>
                  <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '4px' }}>
                    TP: <b>{doc.target_price ?? '—'}</b> · Rec: <b>{doc.recommendation_raw || doc.recommendation_norm}</b> · วันที่: {doc.report_date || 'ไม่ระบุ'} · สถานะ:{' '}
                    <b style={{ color: doc.review_status === 'approved' ? '#34d399' : doc.review_status === 'needs_review' ? '#fbbf24' : '#f87171' }}>
                      {doc.review_status}
                    </b>
                  </div>
                  {doc.evidence_quote && (
                    <small style={{ color: '#94a3b8', display: 'block', marginTop: '4px' }}>
                      [หน้า {doc.evidence_page ?? '?'}] &ldquo;{doc.evidence_quote}&rdquo;
                    </small>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  {doc.review_status !== 'approved' && doc.rights_status !== 'REVOKED' && (
                    <button
                      type="button"
                      className="account-primary"
                      disabled={busy}
                      onClick={() => postAction({ action: 'review-report', documentId: doc.document_id, decision: 'approve' }, 'อนุมัติแสดงผลแล้ว')}
                    >
                      <Check size={14} /> อนุมัติ
                    </button>
                  )}
                  <button
                    type="button"
                    className="account-secondary"
                    disabled={busy}
                    onClick={() => postAction({ action: 'review-report', documentId: doc.document_id, decision: 'revoke' }, 'เพิกถอนสิทธิ์เอกสารแล้ว')}
                  >
                    <Trash2 size={14} /> เพิกถอน
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {consensus.length > 0 && (
          <div style={{ display: 'grid', gap: '6px', marginTop: '14px' }}>
            <small style={{ color: '#94a3b8', fontWeight: 700 }}>IAA / Consensus Records ล่าสุด:</small>
            {consensus.slice(0, 12).map((row) => (
              <div key={row.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '8px', background: 'rgba(30,41,59,0.55)', fontSize: '12px' }}>
                <span>
                  <b>{row.symbol}</b> ({row.fiscal_period}) · {row.broker_name} · TP <b>{row.target_price ?? '—'} {row.currency}</b> · {row.recommendation_raw || row.recommendation_norm} ·{' '}
                  <small style={{ color: '#94a3b8' }}>{row.freshness?.label} · [{row.rights_status}]</small>
                </span>
                <button
                  type="button"
                  className="account-secondary"
                  disabled={busy}
                  onClick={() => postAction({ action: 'delete-consensus', id: row.id }, 'ลบรายการแล้ว')}
                >
                  ลบ
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
