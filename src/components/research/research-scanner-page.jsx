'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Globe,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import MarketNavigation from '../layout/market-navigation.jsx';
import SmartBackLink from '../layout/smart-back-link.jsx';
import AmbientLiquidGlass from '../landing/ambient-liquid-glass.jsx';
import SoundMonitorPill from '../monitor/sound-monitor-pill.jsx';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import ResearchConsensusPanel from './research-consensus-panel.jsx';
import { ALL_ASSETS } from '../../markets/catalog.mjs';

const MARKET_TABS = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'thai', label: '🇹🇭 หุ้นไทย' },
  { id: 'dr', label: '🌐 DR80' },
  { id: 'us', label: '🇺🇸 หุ้นสหรัฐฯ' },
];

const QUICK_PICKS = ['PTT', 'ADVANC', 'KBANK', 'SCB', 'CPALL', 'DELTA', 'NVDA80', 'AAPL80'];
const ASSET_BY_SYMBOL = new Map(ALL_ASSETS.map((a) => [a.symbol.toUpperCase(), a]));

export default function ResearchScannerPage() {
  const searchParams = useSearchParams();
  const initialSymbol = (searchParams.get('symbol') || 'PTT').trim().toUpperCase();

  const [marketFilter, setMarketFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('upside'); // 'upside' | 'analysts' | 'dividend' | 'symbol'
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [selectedPrice, setSelectedPrice] = useState(null);

  const loadDirectory = useCallback(async ({ force = false } = {}) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const url = `/api/research?list=1${force ? '&refresh=1' : ''}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setItems(Array.isArray(json.items) ? json.items : []);
        if (json.updatedAt) setUpdatedAt(json.updatedAt);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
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
      .catch(() => {});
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
      if (sortBy === 'dividend') return (b.dividendYieldPct ?? -1) - (a.dividendYieldPct ?? -1);
      if (sortBy === 'symbol') return a.symbol.localeCompare(b.symbol);
      return ((b.upsidePct ?? -9999) - (a.upsidePct ?? -9999)) || (b.analystCount - a.analystCount);
    });
  }, [items, marketFilter, query, sortBy]);

  const normalizedQuery = query.trim().toUpperCase().replace(/\.BK$/i, '');
  const canDirectLookup = /^[A-Z0-9._-]{1,14}$/.test(normalizedQuery);

  function openSymbol(sym) {
    const clean = String(sym || '').trim().toUpperCase().replace(/\.BK$/i, '');
    if (!clean) return;
    setSelectedSymbol(clean);
    const el = document.getElementById('research-detail-anchor');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div style={{ minHeight: '100dvh', background: '#020617', color: '#f8fafc', position: 'relative', overflowX: 'clip' }}>
      <AmbientLiquidGlass isLight={false} />

      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          backdropFilter: 'blur(18px)',
          background: 'rgba(2, 6, 23, 0.88)',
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <SmartBackLink
              fallback="/thai"
              currentPathname="/research"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                minHeight: '44px',
                padding: '8px 16px',
                borderRadius: '999px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                background: 'rgba(15, 23, 42, 0.7)',
                color: '#e2e8f0',
                textDecoration: 'none',
                fontSize: '15px',
                fontWeight: 700,
              }}
            />
            <div>
              <div style={{ fontSize: '12.5px', letterSpacing: '0.06em', fontWeight: 800, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Globe size={15} /> AUTO ONLINE RESEARCH
              </div>
              <h1 style={{ margin: '2px 0 0', fontSize: '23px', fontWeight: 800, color: '#f8fafc' }}>
                ห้อง Research อัตโนมัติ (ดึงข้อมูลออนไลน์ทันที)
              </h1>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <SoundMonitorPill />
            <Link
              href="/account"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: '44px',
                padding: '8px 18px',
                borderRadius: '999px',
                background: 'rgba(30, 41, 59, 0.85)',
                border: '1px solid rgba(148, 163, 184, 0.28)',
                color: '#f8fafc',
                fontSize: '15px',
                textDecoration: 'none',
                fontWeight: 700,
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

      <main style={{ maxWidth: '1320px', margin: '0 auto', padding: '20px 16px calc(88px + env(safe-area-inset-bottom, 0px))', position: 'relative', zIndex: 1, display: 'grid', gap: '18px' }}>
        {/* Hero Search & Auto-Sync Bar (Zero Document Uploads!) */}
        <section
          style={{
            padding: '22px',
            borderRadius: '20px',
            background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.92), rgba(15, 31, 54, 0.85))',
            border: '1px solid rgba(56, 189, 248, 0.22)',
            display: 'grid',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <p style={{ margin: 0, fontSize: '16px', color: '#e2e8f0', fontWeight: 600 }}>
                พิมพ์ชื่อหุ้นไทย, DR80 หรือหุ้นอเมริกา ระบบดึงเป้านักวิเคราะห์ งบสำคัญ และข่าวออนไลน์ให้อัตโนมัติ ไม่ต้องแนบเอกสาร
              </p>
              {updatedAt && (
                <small style={{ display: 'block', marginTop: '4px', fontSize: '13.5px', color: '#94a3b8' }}>
                  ซิงก์ออนไลน์ล่าสุด: {new Date(updatedAt).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' })}
                </small>
              )}
            </div>
            <button
              type="button"
              onClick={() => loadDirectory({ force: true })}
              disabled={refreshing || loading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                minHeight: '46px',
                padding: '10px 18px',
                borderRadius: '999px',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                background: 'rgba(56, 189, 248, 0.14)',
                color: '#e0f2fe',
                fontSize: '15px',
                fontWeight: 700,
                cursor: refreshing ? 'wait' : 'pointer',
              }}
            >
              <RefreshCw size={18} /> {refreshing ? 'กำลังดึงออนไลน์…' : 'อัปเดตข้อมูลออนไลน์'}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (canDirectLookup) openSymbol(normalizedQuery);
            }}
            style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}
          >
            <div style={{ position: 'relative', flex: '1 1 220px', display: 'flex', alignItems: 'center' }}>
              <Search size={22} color="#7dd3fc" style={{ position: 'absolute', left: '16px', pointerEvents: 'none' }} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="พิมพ์ชื่อหุ้นที่ต้องการดู เช่น PTT, ADVANC, SCB, NVDA80, AAPL…"
                aria-label="ค้นหาหุ้นเพื่อดึงบทวิเคราะห์ออนไลน์"
                style={{
                  width: '100%',
                  minHeight: '50px',
                  padding: '10px 18px 10px 48px',
                  borderRadius: '999px',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  background: 'rgba(2, 6, 23, 0.85)',
                  color: '#f8fafc',
                  fontSize: '16px',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={!canDirectLookup}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                minHeight: '50px',
                padding: '10px 22px',
                borderRadius: '999px',
                border: 'none',
                background: canDirectLookup ? 'linear-gradient(135deg, #38bdf8, #818cf8)' : 'rgba(56, 189, 248, 0.2)',
                color: canDirectLookup ? '#020617' : '#94a3b8',
                fontSize: '15.5px',
                fontWeight: 800,
                cursor: canDirectLookup ? 'pointer' : 'not-allowed',
              }}
            >
              <Sparkles size={19} /> ดึงบทวิเคราะห์ {canDirectLookup ? normalizedQuery : 'ออนไลน์'}
            </button>
          </form>

          {/* Quick Pick Chips */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '14px', color: '#94a3b8', fontWeight: 700 }}>หุ้นยอดนิยม:</span>
            {QUICK_PICKS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => openSymbol(sym)}
                style={{
                  minHeight: '40px',
                  padding: '6px 14px',
                  borderRadius: '999px',
                  border: selectedSymbol === sym ? '1px solid #38bdf8' : '1px solid rgba(148, 163, 184, 0.22)',
                  background: selectedSymbol === sym ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255, 255, 255, 0.05)',
                  color: selectedSymbol === sym ? '#ffffff' : '#cbd5e1',
                  fontSize: '14.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {sym}
              </button>
            ))}
          </div>
        </section>

        {/* Full Live Online Research + Fundamentals + News + AI Panel */}
        <div id="research-detail-anchor">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', color: '#cbd5e1', fontSize: '15px' }}>
            <TrendingUp size={18} color="#38bdf8" />
            <span>บทวิเคราะห์ออนไลน์ของหุ้นที่เลือก:</span>
            <strong style={{ color: '#ffffff', fontSize: '18px' }}>{selectedSymbol}</strong>
            {selectedPrice != null && <span style={{ color: '#38bdf8', fontWeight: 700 }}>(ราคาล่าสุด {selectedPrice})</span>}
          </div>
          <ResearchConsensusPanel symbol={selectedSymbol} currentPrice={selectedPrice} />
        </div>

        {/* Automated Online Consensus Directory Table */}
        <section
          style={{
            padding: '20px',
            borderRadius: '20px',
            background: 'rgba(15, 23, 42, 0.85)',
            border: '1px solid rgba(148, 163, 184, 0.18)',
            display: 'grid',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {MARKET_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMarketFilter(tab.id)}
                  style={{
                    minHeight: '44px',
                    padding: '8px 16px',
                    borderRadius: '999px',
                    border: marketFilter === tab.id ? '1px solid #38bdf8' : '1px solid rgba(148, 163, 184, 0.22)',
                    background: marketFilter === tab.id ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                    color: marketFilter === tab.id ? '#ffffff' : '#cbd5e1',
                    fontSize: '15px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="เรียงลำดับตาราง"
              style={{
                minHeight: '44px',
                padding: '8px 16px',
                borderRadius: '999px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                background: 'rgba(2, 6, 23, 0.85)',
                color: '#f8fafc',
                fontSize: '15px',
                fontWeight: 600,
              }}
            >
              <option value="upside">เรียงตาม Upside สูงสุด</option>
              <option value="dividend">เรียงตามปันผล % สูงสุด</option>
              <option value="analysts">เรียงตามจำนวนนักวิเคราะห์</option>
              <option value="symbol">เรียงตามชื่อหุ้น A–Z</option>
            </select>
          </div>

          <div className="research-table-wrap" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '15px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.2)', color: '#cbd5e1', textAlign: 'left' }}>
                  <th style={{ padding: '12px 10px' }}>หุ้น</th>
                  <th style={{ padding: '12px 10px', textAlign: 'right' }}>ราคาล่าสุด</th>
                  <th style={{ padding: '12px 10px', textAlign: 'right' }}>เป้านักวิเคราะห์</th>
                  <th style={{ padding: '12px 10px', textAlign: 'right' }}>Upside</th>
                  <th style={{ padding: '12px 10px' }}>มุมมอง (ซื้อ/ถือ/ขาย)</th>
                  <th style={{ padding: '12px 10px', textAlign: 'right' }}>P/E · ปันผล</th>
                  <th style={{ padding: '12px 10px', textAlign: 'right' }}>อ่านสรุป</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '28px', textAlign: 'center', color: '#cbd5e1', fontSize: '16px' }}>
                      กำลังดึงข้อมูลนักวิเคราะห์และงบสำคัญจากออนไลน์…
                    </td>
                  </tr>
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '26px', textAlign: 'center', color: '#cbd5e1', fontSize: '15.5px' }}>
                      ไม่พบในตาราง — กดปุ่ม &ldquo;ดึงบทวิเคราะห์ออนไลน์&rdquo; ด้านบนเพื่อค้นหาหุ้น {normalizedQuery || 'ที่ต้องการ'} ได้ทันที
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((row) => {
                    const isSelected = row.symbol === selectedSymbol;
                    const upColor = row.upsidePct == null ? '#94a3b8' : row.upsidePct >= 0 ? '#34d399' : '#f87171';
                    const assetObj = ASSET_BY_SYMBOL.get(row.symbol) || { symbol: row.symbol, id: row.market };
                    return (
                      <tr
                        key={row.symbol}
                        onClick={() => openSymbol(row.symbol)}
                        style={{
                          borderBottom: '1px solid rgba(148, 163, 184, 0.12)',
                          background: isSelected ? 'rgba(56, 189, 248, 0.14)' : 'transparent',
                          cursor: 'pointer',
                        }}
                      >
                        <td style={{ padding: '12px 10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <InstrumentLogo asset={assetObj} />
                            <div>
                              <strong style={{ color: '#ffffff', fontSize: '16px' }}>{row.symbol}</strong>
                              <div style={{ fontSize: '13px', color: '#94a3b8' }}>
                                {row.drUnderlying ? `อ้างอิง ${row.drUnderlying}` : row.name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                          {row.currentPrice != null ? `${row.currentPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${row.currency}` : '—'}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 800, color: '#38bdf8', fontVariantNumeric: 'tabular-nums' }}>
                          {row.targetMean != null ? `${row.targetMean.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${row.currency}` : '—'}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 800, color: upColor, fontVariantNumeric: 'tabular-nums' }}>
                          {row.upsidePct != null ? `${row.upsidePct >= 0 ? '+' : ''}${row.upsidePct}%` : '—'}
                        </td>
                        <td style={{ padding: '12px 10px', fontSize: '14.5px', fontWeight: 700 }}>
                          <span style={{ color: '#34d399' }}>ซื้อ {row.counts?.buy ?? 0}</span> ·{' '}
                          <span style={{ color: '#fbbf24' }}>ถือ {row.counts?.hold ?? 0}</span> ·{' '}
                          <span style={{ color: '#f87171' }}>ขาย {row.counts?.sell ?? 0}</span>
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'right', fontSize: '14px', color: '#cbd5e1', fontVariantNumeric: 'tabular-nums' }}>
                          {row.trailingPE != null ? `P/E ${row.trailingPE}x` : '—'}
                          {row.dividendYieldPct != null ? ` · ปันผล ${row.dividendYieldPct}%` : ''}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openSymbol(row.symbol);
                            }}
                            style={{
                              minHeight: '42px',
                              padding: '8px 14px',
                              borderRadius: '999px',
                              border: '1px solid rgba(56, 189, 248, 0.45)',
                              background: isSelected ? '#38bdf8' : 'rgba(56, 189, 248, 0.14)',
                              color: isSelected ? '#020617' : '#e0f2fe',
                              fontWeight: 800,
                              fontSize: '14px',
                              cursor: 'pointer',
                            }}
                          >
                            {isSelected ? 'กำลังดู' : 'ดูสรุป & AI'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="research-mobile-cards">
            {loading ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#cbd5e1' }}>กำลังดึงข้อมูลนักวิเคราะห์จากออนไลน์…</div>
            ) : filteredItems.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#cbd5e1' }}>ไม่พบในรายการ — กดค้นหาด้านบนเพื่อดึงสด</div>
            ) : (
              filteredItems.map((row) => {
                const isSelected = row.symbol === selectedSymbol;
                const upColor = row.upsidePct == null ? '#94a3b8' : row.upsidePct >= 0 ? '#34d399' : '#f87171';
                const assetObj = ASSET_BY_SYMBOL.get(row.symbol) || { symbol: row.symbol, id: row.market };
                return (
                  <article
                    key={`m-${row.symbol}`}
                    onClick={() => openSymbol(row.symbol)}
                    style={{
                      padding: '14px',
                      borderRadius: '16px',
                      background: isSelected ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 6, 23, 0.65)',
                      border: `1px solid ${isSelected ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.16)'}`,
                      display: 'grid',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <InstrumentLogo asset={assetObj} />
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ color: '#ffffff', fontSize: '16px', display: 'block' }}>{row.symbol}</strong>
                          <small style={{ color: '#94a3b8', fontSize: '12px', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {row.drUnderlying ? `อ้างอิง ${row.drUnderlying}` : row.name}
                          </small>
                        </div>
                      </div>
                      <span style={{ fontWeight: 800, color: upColor, fontSize: '15px' }}>
                        {row.upsidePct != null ? `${row.upsidePct >= 0 ? '+' : ''}${row.upsidePct}%` : '—'}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '13px', color: '#cbd5e1' }}>
                      <div>ราคา: <b>{row.currentPrice != null ? `${row.currentPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${row.currency}` : '—'}</b></div>
                      <div>เป้า: <b style={{ color: '#38bdf8' }}>{row.targetMean != null ? `${row.targetMean.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${row.currency}` : '—'}</b></div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '12.5px' }}>
                      <div>
                        <span style={{ color: '#34d399', fontWeight: 700 }}>ซื้อ {row.counts?.buy ?? 0}</span> ·{' '}
                        <span style={{ color: '#fbbf24' }}>ถือ {row.counts?.hold ?? 0}</span> ·{' '}
                        <span style={{ color: '#f87171' }}>ขาย {row.counts?.sell ?? 0}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); openSymbol(row.symbol); }}
                        style={{ minHeight: '36px', padding: '6px 12px', borderRadius: '999px', border: '1px solid rgba(56, 189, 248, 0.4)', background: isSelected ? '#38bdf8' : 'rgba(56, 189, 248, 0.16)', color: isSelected ? '#020617' : '#e0f2fe', fontWeight: 800, fontSize: '12.5px' }}
                      >
                        {isSelected ? 'กำลังดู' : 'ดูสรุป & AI'}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
          <style>{`
            .research-mobile-cards { display: none; }
            @media (max-width: 720px) {
              .research-table-wrap { display: none; }
              .research-mobile-cards { display: grid; gap: 10px; }
            }
          `}</style>
        </section>
      </main>
    </div>
  );
}
