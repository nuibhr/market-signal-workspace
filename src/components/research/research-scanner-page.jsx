'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Upload,
} from 'lucide-react';
import MarketNavigation from '../layout/market-navigation.jsx';
import AmbientLiquidGlass from '../landing/ambient-liquid-glass.jsx';
import SoundMonitorPill from '../monitor/sound-monitor-pill.jsx';
import ResearchConsensusPanel from './research-consensus-panel.jsx';
import { ALL_ASSETS } from '../../markets/catalog.mjs';

const MARKET_TABS = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'thai', label: '🇹🇭 หุ้นไทย SET/mai' },
  { id: 'dr', label: '🌐 DR80' },
  { id: 'us', label: '🇺🇸 หุ้นสหรัฐฯ' },
];

const SAMPLE_IAA_CSV = `symbol,broker_name,fiscal_period,target_price,recommendation,eps_estimate,pe_estimate,div_yield_pct,source_as_of
PTT,PI,FY2026,44.00,Buy,3.95,9.6,5.8,2026-11-24
ADVANC,Trinity,FY2026,370.00,Buy,14.80,22.4,4.5,2026-11-24
CPALL,ASL,FY2026,64.00,Buy,2.95,18.5,3.2,2026-11-24
BDMS,KSS,FY2026,28.50,Buy,1.08,21.8,3.5,2026-11-24`;

const ASSET_SET = new Set(ALL_ASSETS.map((a) => a.symbol));

export default function ResearchScannerPage() {
  const searchParams = useSearchParams();
  const initialSymbol = (searchParams.get('symbol') || 'PTT').trim().toUpperCase();

  const [activeTab, setActiveTab] = useState('scanner'); // 'scanner' | 'import'
  const [marketFilter, setMarketFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('upside'); // 'upside' | 'analysts' | 'symbol'
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [selectedPrice, setSelectedPrice] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Admin IAA Import state
  const [iaaPayload, setIaaPayload] = useState('');
  const [iaaBusy, setIaaBusy] = useState(false);
  const [iaaMsg, setIaaMsg] = useState('');
  const [iaaErr, setIaaErr] = useState('');

  // Admin Broker PDF Summary state
  const [docForm, setDocForm] = useState({
    symbol: initialSymbol,
    brokerName: '',
    reportTitle: '',
    reportDate: new Date().toISOString().slice(0, 10),
    targetPrice: '',
    recommendation: 'Buy',
    bulletsText: '',
    evidenceQuote: '',
    evidencePage: '1',
    sourceUrl: '',
    autoApprove: true,
  });
  const [docBusy, setDocBusy] = useState(false);
  const [docMsg, setDocMsg] = useState('');
  const [docErr, setDocErr] = useState('');

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/research?list=1', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setItems(Array.isArray(json.items) ? json.items : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
    fetch('/api/account', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.account?.admin) setIsAdmin(true);
      })
      .catch(() => { });
  }, [loadDirectory]);

  useEffect(() => {
    const found = items.find((i) => i.symbol === selectedSymbol);
    if (found && Number.isFinite(found.currentPrice)) {
      setSelectedPrice(found.currentPrice);
      return;
    }
    let cancelled = false;
    fetch(`/api/research?symbol=${encodeURIComponent(selectedSymbol)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && Number.isFinite(d?.latestPrice)) {
          setSelectedPrice(d.latestPrice);
        }
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [selectedSymbol, items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toUpperCase();
    const list = items.filter((item) => {
      if (marketFilter !== 'all' && item.market !== marketFilter) return false;
      if (q && !item.symbol.includes(q) && !String(item.name || '').toUpperCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'analysts') return (b.analystCount - a.analystCount) || ((b.upsidePct ?? -999) - (a.upsidePct ?? -999));
      if (sortBy === 'symbol') return a.symbol.localeCompare(b.symbol);
      return ((b.upsidePct ?? -9999) - (a.upsidePct ?? -9999)) || (b.analystCount - a.analystCount);
    });
  }, [items, marketFilter, query, sortBy]);

  const exactCatalogQuery = useMemo(() => {
    const q = query.trim().toUpperCase();
    return q && ASSET_SET.has(q) ? q : null;
  }, [query]);

  async function handleIaaFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setIaaPayload(text);
      setIaaErr('');
      setIaaMsg(`โหลดไฟล์ "${file.name}" แล้ว (${text.split('\n').length} บรรทัด) — กด "นำเข้าข้อมูล IAA" เพื่อบันทึก`);
    } catch {
      setIaaErr('อ่านไฟล์ไม่สำเร็จ');
    }
  }

  async function submitIaaImport(e) {
    e.preventDefault();
    if (!iaaPayload.trim() || iaaBusy) return;
    setIaaBusy(true);
    setIaaErr('');
    setIaaMsg('');
    try {
      let parsedPayload = iaaPayload.trim();
      if (parsedPayload.startsWith('[') || parsedPayload.startsWith('{')) {
        try {
          parsedPayload = JSON.parse(parsedPayload);
        } catch {
          // send as raw string if not strict JSON
        }
      }
      const res = await fetch('/api/admin/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'import-iaa',
          payload: parsedPayload,
          sourceProvider: 'iaa_export',
          rightsStatus: 'CONFIRMED',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'นำเข้าไม่สำเร็จ');
      setIaaMsg(`นำเข้า IAA Consensus สำเร็จ: เพิ่ม/อัปเดต ${json.imported ?? 0} รายการ (ข้าม ${json.skipped ?? 0} รายการ)`);
      await loadDirectory();
    } catch (err) {
      setIaaErr(err.message || 'นำเข้า IAA Consensus ไม่สำเร็จ');
    } finally {
      setIaaBusy(false);
    }
  }

  async function submitBrokerReport(e) {
    e.preventDefault();
    if (docBusy) return;
    setDocBusy(true);
    setDocErr('');
    setDocMsg('');
    try {
      const bullets = docForm.bulletsText
        .split('\n')
        .map((s) => s.trim().replace(/^[-•*]\s*/, ''))
        .filter(Boolean);
      const res = await fetch('/api/admin/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ingest-report',
          symbol: docForm.symbol.trim().toUpperCase(),
          brokerName: docForm.brokerName.trim(),
          reportTitle: docForm.reportTitle.trim() || `บทวิเคราะห์ ${docForm.symbol.trim().toUpperCase()}`,
          reportDate: docForm.reportDate.trim() || null,
          targetPrice: docForm.targetPrice ? Number(docForm.targetPrice) : null,
          recommendation: docForm.recommendation,
          bullets,
          evidenceQuote: docForm.evidenceQuote.trim(),
          evidencePage: docForm.evidencePage ? Number(docForm.evidencePage) : 1,
          sourceUrl: docForm.sourceUrl.trim() || null,
          rightsStatus: 'CONFIRMED',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'บันทึกบทวิเคราะห์ไม่สำเร็จ');

      if (docForm.autoApprove && json.documentId) {
        await fetch('/api/admin/research', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'review-report', documentId: json.documentId, decision: 'approve' }),
        });
      }
      setDocMsg(`บันทึกบทวิเคราะห์ ${docForm.symbol.trim().toUpperCase()} จาก ${docForm.brokerName.trim()} เรียบร้อยแล้ว`);
      setSelectedSymbol(docForm.symbol.trim().toUpperCase());
      setDocForm((prev) => ({ ...prev, reportTitle: '', targetPrice: '', bulletsText: '', evidenceQuote: '', sourceUrl: '' }));
      await loadDirectory();
    } catch (err) {
      setDocErr(err.message || 'บันทึกบทวิเคราะห์ไม่สำเร็จ');
    } finally {
      setDocBusy(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#020617', color: '#f8fafc', position: 'relative' }}>
      <AmbientLiquidGlass isLight={false} />

      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          backdropFilter: 'blur(18px)',
          background: 'rgba(2, 6, 23, 0.85)',
          borderBottom: '1px solid rgba(148, 163, 184, 0.14)',
        }}
      >
        <div
          style={{
            maxWidth: '1320px',
            margin: '0 auto',
            padding: '12px 20px 8px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Link
              href="/thai"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(148, 163, 184, 0.22)',
                color: '#cbd5e1',
                textDecoration: 'none',
                fontSize: '12.5px',
              }}
            >
              <ArrowLeft size={15} /> กระดานสแกน
            </Link>
            <div>
              <div style={{ fontSize: '10.5px', letterSpacing: '0.08em', fontWeight: 800, color: '#38bdf8' }}>
                SCAN RESEARCH · IAA CONSENSUS &amp; BROKER REPORTS
              </div>
              <h1 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: '#f8fafc' }}>
                ศูนย์รวมบทวิเคราะห์ IAA Consensus &amp; AI Research
              </h1>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <SoundMonitorPill />
            <Link
              href="/account"
              style={{
                padding: '7px 14px',
                borderRadius: '999px',
                background: 'rgba(30, 41, 59, 0.8)',
                border: '1px solid rgba(148, 163, 184, 0.24)',
                color: '#e2e8f0',
                fontSize: '12.5px',
                textDecoration: 'none',
                fontWeight: 600,
              }}
            >
              บัญชีของฉัน
            </Link>
          </div>
        </div>

        <div style={{ maxWidth: '1320px', margin: '0 auto', padding: '0 20px 10px' }}>
          <MarketNavigation current="research" />
        </div>
      </header>

      <main style={{ maxWidth: '1320px', margin: '0 auto', padding: '20px 20px 64px', position: 'relative', zIndex: 1 }}>
        {/* Mode Switcher */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setActiveTab('scanner')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 16px',
                borderRadius: '11px',
                border: activeTab === 'scanner' ? '1px solid rgba(56, 189, 248, 0.6)' : '1px solid rgba(148, 163, 184, 0.2)',
                background: activeTab === 'scanner' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(15, 23, 42, 0.7)',
                color: activeTab === 'scanner' ? '#e0f2fe' : '#94a3b8',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <BookOpen size={15} /> ตารางสแกน IAA Consensus ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 16px',
                borderRadius: '11px',
                border: activeTab === 'import' ? '1px solid rgba(52, 211, 153, 0.6)' : '1px solid rgba(148, 163, 184, 0.2)',
                background: activeTab === 'import' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(15, 23, 42, 0.7)',
                color: activeTab === 'import' ? '#d1fae5' : '#94a3b8',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Upload size={15} /> นำเข้าข้อมูล Settrade IAA Consensus &amp; บทวิเคราะห์
            </button>
          </div>

          <button
            type="button"
            onClick={loadDirectory}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 13px',
              borderRadius: '10px',
              border: '1px solid rgba(148, 163, 184, 0.22)',
              background: 'rgba(15, 23, 42, 0.75)',
              color: '#cbd5e1',
              fontSize: '12.5px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} /> {loading ? 'กำลังโหลด…' : 'รีเฟรชรายการ'}
          </button>
        </div>

        {activeTab === 'import' ? (
          <section
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
              gap: '18px',
            }}
          >
            {!isAdmin && (
              <div
                style={{
                  gridColumn: '1 / -1',
                  padding: '14px 18px',
                  borderRadius: '12px',
                  background: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  color: '#fde68a',
                  fontSize: '13px',
                }}
              >
                🔒 การนำเข้าข้อมูล IAA Consensus และบทวิเคราะห์โบรกเกอร์สงวนสิทธิ์สำหรับผู้ดูแลระบบ (Admin) — หากทดสอบในเครื่อง สามารถเลือกโปรไฟล์ Super Admin ได้ที่{' '}
                <Link href="/dev" style={{ color: '#38bdf8', fontWeight: 700 }}>
                  /dev
                </Link>
              </div>
            )}

            {/* IAA Consensus Bulk CSV / JSON Importer */}
            <form
              onSubmit={submitIaaImport}
              style={{
                padding: '20px',
                borderRadius: '16px',
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileSpreadsheet size={18} color="#38bdf8" />
                  <strong style={{ fontSize: '15px' }}>1. นำเข้า Settrade IAA Consensus (CSV / JSON)</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setIaaPayload(SAMPLE_IAA_CSV)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: '1px solid rgba(56, 189, 248, 0.35)',
                    background: 'rgba(56, 189, 248, 0.1)',
                    color: '#7dd3fc',
                    fontSize: '11.5px',
                    cursor: 'pointer',
                  }}
                >
                  ใส่ตัวอย่าง CSV
                </button>
              </div>

              <p style={{ margin: 0, fontSize: '12.5px', color: '#94a3b8', lineHeight: 1.5 }}>
                วางข้อมูลที่ดึงมาจาก Settrade IAA Consensus ได้ทั้งแบบ CSV (คอลัมน์ <code>symbol, broker_name, fiscal_period, target_price, recommendation, source_as_of</code>) หรือ JSON Array แล้วกดนำเข้า
              </p>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: '1px dashed rgba(148, 163, 184, 0.35)',
                  background: 'rgba(2, 6, 23, 0.5)',
                  fontSize: '12.5px',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  width: 'fit-content',
                }}
              >
                <Upload size={14} /> เลือกไฟล์ .csv หรือ .json
                <input type="file" accept=".csv,.json,.txt" onChange={handleIaaFileUpload} style={{ display: 'none' }} />
              </label>

              <textarea
                rows={10}
                value={iaaPayload}
                onChange={(e) => setIaaPayload(e.target.value)}
                placeholder="วางข้อมูล CSV หรือ JSON จาก Settrade IAA Consensus ที่นี่..."
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1px solid rgba(148, 163, 184, 0.22)',
                  background: 'rgba(2, 6, 23, 0.75)',
                  color: '#e2e8f0',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: '12px',
                  resize: 'vertical',
                }}
              />

              {iaaMsg && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.14)', color: '#6ee7b7', fontSize: '12.5px' }}>
                  <CheckCircle2 size={14} style={{ display: 'inline', marginRight: '6px' }} />
                  {iaaMsg}
                </div>
              )}
              {iaaErr && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.14)', color: '#fca5a5', fontSize: '12.5px' }}>
                  ⚠️ {iaaErr}
                </div>
              )}

              <button
                type="submit"
                disabled={!isAdmin || iaaBusy || !iaaPayload.trim()}
                style={{
                  padding: '10px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: !isAdmin || iaaBusy ? 'rgba(56, 189, 248, 0.25)' : 'linear-gradient(135deg, #38bdf8, #818cf8)',
                  color: '#020617',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: !isAdmin || iaaBusy ? 'not-allowed' : 'pointer',
                }}
              >
                {iaaBusy ? 'กำลังนำเข้าข้อมูล IAA…' : 'นำเข้าข้อมูล IAA Consensus ลงระบบ'}
              </button>
            </form>

            {/* Broker PDF Report Summary Form */}
            <form
              onSubmit={submitBrokerReport}
              style={{
                padding: '20px',
                borderRadius: '16px',
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={18} color="#34d399" />
                <strong style={{ fontSize: '15px' }}>2. เพิ่มบทวิเคราะห์โบรกเกอร์ (PDF / สรุปประเด็น)</strong>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <label style={{ fontSize: '12px', color: '#cbd5e1' }}>
                  ชื่อหุ้น (Symbol)
                  <input
                    required
                    value={docForm.symbol}
                    onChange={(e) => setDocForm((p) => ({ ...p, symbol: e.target.value.toUpperCase() }))}
                    placeholder="เช่น PTT, ADVANC, NVDA80"
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', background: '#020617', color: '#f8fafc' }}
                  />
                </label>
                <label style={{ fontSize: '12px', color: '#cbd5e1' }}>
                  ชื่อโบรกเกอร์
                  <input
                    required
                    value={docForm.brokerName}
                    onChange={(e) => setDocForm((p) => ({ ...p, brokerName: e.target.value }))}
                    placeholder="เช่น บล.พาย (Pi), ASL, Trinity"
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', background: '#020617', color: '#f8fafc' }}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <label style={{ fontSize: '12px', color: '#cbd5e1' }}>
                  ราคาเป้าหมาย
                  <input
                    type="number"
                    step="0.01"
                    value={docForm.targetPrice}
                    onChange={(e) => setDocForm((p) => ({ ...p, targetPrice: e.target.value }))}
                    placeholder="44.00"
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', background: '#020617', color: '#f8fafc' }}
                  />
                </label>
                <label style={{ fontSize: '12px', color: '#cbd5e1' }}>
                  คำแนะนำ
                  <select
                    value={docForm.recommendation}
                    onChange={(e) => setDocForm((p) => ({ ...p, recommendation: e.target.value }))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', background: '#020617', color: '#f8fafc' }}
                  >
                    <option value="Buy">Buy / ซื้อ</option>
                    <option value="Hold">Hold / ถือ</option>
                    <option value="Sell">Sell / ขาย</option>
                  </select>
                </label>
                <label style={{ fontSize: '12px', color: '#cbd5e1' }}>
                  วันที่ออกบทวิเคราะห์
                  <input
                    type="date"
                    value={docForm.reportDate}
                    onChange={(e) => setDocForm((p) => ({ ...p, reportDate: e.target.value }))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', background: '#020617', color: '#f8fafc' }}
                  />
                </label>
              </div>

              <label style={{ fontSize: '12px', color: '#cbd5e1' }}>
                หัวข้อบทวิเคราะห์
                <input
                  value={docForm.reportTitle}
                  onChange={(e) => setDocForm((p) => ({ ...p, reportTitle: e.target.value }))}
                  placeholder="เช่น กำไร Q3 เด่นกว่าคาด ปรับเป้าขึ้นรับปันผลสูง"
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', background: '#020617', color: '#f8fafc' }}
                />
              </label>

              <label style={{ fontSize: '12px', color: '#cbd5e1' }}>
                ประเด็นสำคัญ (บรรทัดละ 1 ข้อ)
                <textarea
                  rows={3}
                  value={docForm.bulletsText}
                  onChange={(e) => setDocForm((p) => ({ ...p, bulletsText: e.target.value }))}
                  placeholder="- คาดกำไรปกติไตรมาส 4 เติบโต +15% YoY&#10;- ปันผลคาดการณ์ 5.8% ต่อปี"
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', background: '#020617', color: '#f8fafc' }}
                />
              </label>

              <label style={{ fontSize: '12px', color: '#cbd5e1' }}>
                ข้อความอ้างอิงจากหน้า PDF (Evidence Quote)
                <input
                  value={docForm.evidenceQuote}
                  onChange={(e) => setDocForm((p) => ({ ...p, evidenceQuote: e.target.value }))}
                  placeholder="ข้อความสั้นๆ ที่ใช้อ้างอิงตัวเลขเป้าหมายในบทวิเคราะห์"
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', background: '#020617', color: '#f8fafc' }}
                />
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#cbd5e1' }}>
                <input
                  type="checkbox"
                  checked={docForm.autoApprove}
                  onChange={(e) => setDocForm((p) => ({ ...p, autoApprove: e.target.checked }))}
                />
                อนุมัติแสดงผลบนหน้าลูกค้าทันทีหลังบันทึก
              </label>

              {docMsg && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.14)', color: '#6ee7b7', fontSize: '12.5px' }}>
                  ✓ {docMsg}
                </div>
              )}
              {docErr && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.14)', color: '#fca5a5', fontSize: '12.5px' }}>
                  ⚠️ {docErr}
                </div>
              )}

              <button
                type="submit"
                disabled={!isAdmin || docBusy || !docForm.symbol.trim() || !docForm.brokerName.trim()}
                style={{
                  padding: '10px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: !isAdmin || docBusy ? 'rgba(16, 185, 129, 0.25)' : 'linear-gradient(135deg, #10b981, #38bdf8)',
                  color: '#020617',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: !isAdmin || docBusy ? 'not-allowed' : 'pointer',
                }}
              >
                {docBusy ? 'กำลังบันทึก…' : 'บันทึกบทวิเคราะห์โบรกเกอร์'}
              </button>
            </form>
          </section>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '18px' }}>
            {/* Search & Filter Bar */}
            <section
              style={{
                padding: '16px 18px',
                borderRadius: '16px',
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(148, 163, 184, 0.18)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {MARKET_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMarketFilter(tab.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '999px',
                        border: marketFilter === tab.id ? '1px solid #38bdf8' : '1px solid rgba(148, 163, 184, 0.2)',
                        background: marketFilter === tab.id ? 'rgba(56, 189, 248, 0.18)' : 'transparent',
                        color: marketFilter === tab.id ? '#e0f2fe' : '#94a3b8',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px' }} />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="ค้นหาชื่อหุ้น เช่น PTT, ADVANC, NVDA80…"
                      style={{
                        padding: '7px 12px 7px 30px',
                        borderRadius: '10px',
                        border: '1px solid rgba(148, 163, 184, 0.25)',
                        background: 'rgba(2, 6, 23, 0.8)',
                        color: '#f8fafc',
                        fontSize: '12.5px',
                        width: '230px',
                      }}
                    />
                  </div>
                  {exactCatalogQuery && (
                    <button
                      type="button"
                      onClick={() => setSelectedSymbol(exactCatalogQuery)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '7px 12px',
                        borderRadius: '10px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #38bdf8, #818cf8)',
                        color: '#020617',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      <Sparkles size={13} /> เปิดดู {exactCatalogQuery}
                    </button>
                  )}
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="เรียงลำดับ"
                    style={{
                      padding: '7px 10px',
                      borderRadius: '10px',
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      background: 'rgba(2, 6, 23, 0.8)',
                      color: '#cbd5e1',
                      fontSize: '12.5px',
                    }}
                  >
                    <option value="upside">เรียงตาม Upside % สูงสุด</option>
                    <option value="analysts">เรียงตามจำนวนนักวิเคราะห์</option>
                    <option value="symbol">เรียงตามชื่อหุ้น A–Z</option>
                  </select>
                </div>
              </div>

              {/* Directory Table */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.16)', color: '#94a3b8', textAlign: 'left', fontSize: '12px' }}>
                      <th style={{ padding: '10px 8px' }}>หุ้น</th>
                      <th style={{ padding: '10px 8px' }}>ตลาด</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>ราคาปิดล่าสุด</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>เป้าหมาย IAA / Consensus</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>Upside</th>
                      <th style={{ padding: '10px 8px' }}>มุมมอง (B/H/S)</th>
                      <th style={{ padding: '10px 8px' }}>บทวิเคราะห์ PDF</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>จัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>
                          กำลังโหลดข้อมูล Scan Research &amp; IAA Consensus…
                        </td>
                      </tr>
                    ) : filteredItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '22px', textAlign: 'center', color: '#94a3b8' }}>
                          ยังไม่มีรายการ IAA Consensus ที่ตรงกับคำค้นหา — สามารถพิมพ์ชื่อหุ้นด้านบนเพื่อวิเคราะห์ด้วย AI (Grok) หรือกดแท็บ{' '}
                          <button
                            type="button"
                            onClick={() => setActiveTab('import')}
                            style={{ background: 'none', border: 'none', color: '#38bdf8', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            นำเข้าข้อมูล Settrade IAA Consensus
                          </button>
                        </td>
                      </tr>
                    ) : (
                      filteredItems.map((row) => {
                        const isSelected = row.symbol === selectedSymbol;
                        const upColor = row.upsidePct == null ? '#94a3b8' : row.upsidePct >= 0 ? '#34d399' : '#f87171';
                        return (
                          <tr
                            key={row.symbol}
                            onClick={() => setSelectedSymbol(row.symbol)}
                            style={{
                              borderBottom: '1px solid rgba(148, 163, 184, 0.1)',
                              background: isSelected ? 'rgba(56, 189, 248, 0.12)' : 'transparent',
                              cursor: 'pointer',
                            }}
                          >
                            <td style={{ padding: '10px 8px' }}>
                              <strong style={{ color: '#f8fafc' }}>{row.symbol}</strong>
                              <div style={{ fontSize: '11px', color: '#94a3b8' }}>{row.name}</div>
                            </td>
                            <td style={{ padding: '10px 8px', textTransform: 'uppercase', fontSize: '11.5px', color: '#cbd5e1' }}>
                              {row.market}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                              {row.currentPrice != null ? `${row.currentPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${row.currency}` : '—'}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700, color: '#38bdf8', fontVariantNumeric: 'tabular-nums' }}>
                              {row.targetMean != null ? `${row.targetMean.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${row.currency}` : '—'}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, color: upColor, fontVariantNumeric: 'tabular-nums' }}>
                              {row.upsidePct != null ? `${row.upsidePct >= 0 ? '+' : ''}${row.upsidePct}%` : '—'}
                            </td>
                            <td style={{ padding: '10px 8px', fontSize: '12px' }}>
                              <span style={{ color: '#34d399' }}>B:{row.counts?.buy ?? 0}</span> ·{' '}
                              <span style={{ color: '#fbbf24' }}>H:{row.counts?.hold ?? 0}</span> ·{' '}
                              <span style={{ color: '#f87171' }}>S:{row.counts?.sell ?? 0}</span>
                            </td>
                            <td style={{ padding: '10px 8px', fontSize: '12px', color: '#cbd5e1' }}>
                              {row.reportCount > 0 ? `${row.reportCount} ฉบับ` : '—'}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedSymbol(row.symbol);
                                }}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '8px',
                                  border: '1px solid rgba(56, 189, 248, 0.4)',
                                  background: isSelected ? '#38bdf8' : 'rgba(56, 189, 248, 0.12)',
                                  color: isSelected ? '#020617' : '#7dd3fc',
                                  fontWeight: 700,
                                  fontSize: '11.5px',
                                  cursor: 'pointer',
                                }}
                              >
                                {isSelected ? 'กำลังดู' : 'อ่าน & วิเคราะห์ AI'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Full Consensus + Broker Reports + AI (Grok) Analysis Panel for Selected Stock */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', color: '#94a3b8', fontSize: '12.5px' }}>
                <TrendingUp size={14} color="#38bdf8" />
                <span>รายละเอียดบทวิเคราะห์ &amp; ปุ่มวิเคราะห์ AI (Grok) ของหุ้นที่เลือก:</span>
                <strong style={{ color: '#f8fafc' }}>{selectedSymbol}</strong>
                {selectedPrice != null && <span style={{ color: '#38bdf8' }}>(ราคาปิดล่าสุด {selectedPrice})</span>}
              </div>
              <ResearchConsensusPanel symbol={selectedSymbol} currentPrice={selectedPrice} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
