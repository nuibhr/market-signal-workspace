'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { RotateCw, X } from 'lucide-react';
import { useDeskResource } from '../workspace/use-desk-resource.jsx';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { US_STOCKS } from '../../markets/catalog.mjs';
import { US_SECTOR_GROUPS } from '../../markets/us-sectors.mjs';
import { findThaiDrForUsSymbol } from './us-dr-map.mjs';
import UsSectorHeatmap from './us-sector-heatmap.jsx';
import UsSmartMoneyHub from './us-smart-money-hub.jsx';
import UsCompareLab from './us-compare-lab.jsx';
import UsSizingFxLab from './us-sizing-fx-lab.jsx';
import UsXrayDrawer from './us-xray-drawer.jsx';
import WeeklyWrapupHub from '../signals/weekly-wrapup-hub.jsx';
import styles from './us-stage2-desk.module.css';

const US_DIAG_SYMBOLS = ['NVDA', 'PLTR', 'AAPL', 'MSFT', 'META', 'AMZN', 'AVGO', 'TSLA'];
const money = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');

function computeUsMarketSession() {
  const bkk = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
  const h = bkk.getHours();
  const m = bkk.getMinutes();
  const d = bkk.getDay();
  if (d === 0 || d === 6) {
    return { isOpen: false, label: 'วันหยุดสุดสัปดาห์', hours: 'เปิดจันทร์ 20:30 น. (ไทย)' };
  }
  if ((h > 15 || (h === 15 && m >= 0)) && (h < 20 || (h === 20 && m < 30))) {
    return { isOpen: true, label: 'Pre-Market สหรัฐฯ', hours: '15:00–20:30 น. (เวลาไทย)' };
  }
  if (h > 20 || (h === 20 && m >= 30) || h < 3) {
    return { isOpen: true, label: 'ตลาดเปิดปกติ (RTH)', hours: '20:30–03:00 น. (เวลาไทย)' };
  }
  if (h >= 3 && h < 7) {
    return { isOpen: true, label: 'After-Hours สหรัฐฯ', hours: '03:00–07:00 น. (เวลาไทย)' };
  }
  return { isOpen: false, label: 'EOD Signals พร้อมใช้งาน', hours: 'สแกนแท่งปิดครบแล้ว' };
}

export default function UsStage2Desk({
  onSelect,
  favorites = [],
  onToggleFavorite,
  activeTab: externalTab,
  onTabChange,
  hasProAccess = false,
  planLabel = null,
}) {
  const [internalTab, setInternalTab] = useState('focus');
  const activeTab = externalTab ?? internalTab;
  const setActiveTab = (tab) => {
    onTabChange?.(tab);
    setInternalTab(tab);
  };

  // Focus & Screener states
  const [focusFilter, setFocusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState('all');
  const [minHealth, setMinHealth] = useState(0);
  const [maxRiskPct, setMaxRiskPct] = useState(100);
  const [stage2Only, setStage2Only] = useState(false);
  const [sortBy, setSortBy] = useState('score');
  const [feedPage, setFeedPage] = useState(1);
  const [showGuide, setShowGuide] = useState(true);

  // Interactive cross-tab states
  const [selectedDiag, setSelectedDiag] = useState('NVDA');
  const [diagLiveRows, setDiagLiveRows] = useState([]);
  const [xrayRow, setXrayRow] = useState(null);
  const [compareSymbols, setCompareSymbols] = useState(['NVDA', 'AMD', 'AVGO', 'TSM']);
  const [sizingPreset, setSizingPreset] = useState({ ticker: 'NVDA', entry: 149.3, stop: 140.0 });
  const [session, setSession] = useState(computeUsMarketSession);

  const feedView = ['focus', 'screener'].includes(activeTab) ? activeTab : activeTab === 'smartmoney' ? 'rotation' : 'focus';
  const feed = useDeskResource('/api/us/desk?' + new URLSearchParams({ view: feedView, q: searchQuery, page: String(feedPage) }));
  const diagnostic = useDeskResource('/api/us/desk?' + new URLSearchParams({ view: 'diagnostic', symbol: selectedDiag }), { enabled: activeTab === 'focus' });
  const fxFeed = useDeskResource('/api/dr-strategy/feed', { interval: 300000 });
  const liveFxRate = Number(fxFeed.data?.liveUsdThb || fxFeed.data?.price || 0) || 34.5;

  useEffect(() => {
    const id = setInterval(() => setSession(computeUsMarketSession()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const pollUsQuotes = () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      fetch(`/api/stock-doctor?symbols=${US_DIAG_SYMBOLS.join(',')}&market=us`, { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          if (!cancelled && Array.isArray(j?.rows) && j.rows.length > 0) setDiagLiveRows(j.rows);
        })
        .catch(() => {});
    };
    pollUsQuotes();
    const id = setInterval(pollUsQuotes, 180_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  useEffect(() => setFeedPage(1), [searchQuery]);

  const rows = useMemo(
    () => (feed.data?.rows?.length ? feed.data.rows : diagLiveRows).filter(r => Number.isFinite(r?.price)),
    [feed.data, diagLiveRows]
  );

  const diagSourceRows = useMemo(
    () => [...(diagnostic.data?.rows || []), ...(feed.data?.rows || []), ...diagLiveRows],
    [diagnostic.data, feed.data, diagLiveRows]
  );

  const diagMap = useMemo(
    () => Object.fromEntries(US_DIAG_SYMBOLS.map(s => [s, diagSourceRows.find(r => r.symbol === s) || { symbol: s, name: s, stage: null, healthScore: '—', stageLabel: 'รอข้อมูล', trendSummary: 'กำลังอ่านราคาสด…' }])),
    [diagSourceRows]
  );

  const filteredFocus = useMemo(() => {
    const base = rows.filter(pick => {
      if (focusFilter === 'top3') return pick.topPick;
      if (focusFilter === 'mag7') return ['NVDA', 'MSFT', 'AAPL', 'META', 'AMZN', 'GOOGL', 'TSLA'].includes(pick.symbol);
      if (focusFilter === 'rs') return Number(pick.rsRating) > 0;
      if (focusFilter === 'dr') return Boolean(findThaiDrForUsSymbol(pick.symbol));
      if (focusFilter === 'favorites') return favorites.includes(pick.symbol);
      return true;
    });
    const q = searchQuery.trim().toLowerCase();
    return q ? base.filter(p => `${p.symbol} ${p.name} ${p.sector}`.toLowerCase().includes(q)) : base;
  }, [rows, focusFilter, favorites, searchQuery]);

  const filteredScreener = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = rows.filter(item => {
      const matchQ = !q || `${item.symbol} ${item.name} ${item.sector}`.toLowerCase().includes(q);
      const matchSec = sectorFilter === 'all' || item.sectorId === sectorFilter || (item.sector || '').toLowerCase().includes(sectorFilter.toLowerCase());
      const matchHealth = (item.healthScore ?? 0) >= minHealth;
      const matchRisk = !Number.isFinite(item.riskPercent) || item.riskPercent <= maxRiskPct;
      const matchStage = !stage2Only || item.stage === 2;
      return matchQ && matchSec && matchHealth && matchRisk && matchStage;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'change') return (b.changePercent ?? -999) - (a.changePercent ?? -999);
      if (sortBy === 'rs') return (Number(b.rsRating) || 0) - (Number(a.rsRating) || 0);
      if (sortBy === 'rvol') return (Number(b.rvol) || 0) - (Number(a.rvol) || 0);
      if (sortBy === 'risk') return (a.riskPercent ?? 999) - (b.riskPercent ?? 999);
      return (b.healthScore ?? 0) - (a.healthScore ?? 0);
    });
  }, [rows, searchQuery, sectorFilter, minHealth, maxRiskPct, stage2Only, sortBy]);

  const handleSelectChart = (item) => {
    onSelect?.({ symbol: item.symbol, name: item.name || item.symbol, id: 'us', kind: 'stock' });
    onTabChange?.('chart');
    setTimeout(() => document.getElementById('chart-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const handleSendToSizing = (item) => {
    if (!item?.symbol) return;
    setSizingPreset({
      ticker: item.symbol,
      entry: Number(item.entry || item.price || 100),
      stop: Number(item.stopLoss || (item.price ? Number((item.price * 0.94).toFixed(2)) : 94)),
    });
    setActiveTab('sizing');
  };

  const handleSendToCompare = (symbol) => {
    const clean = String(symbol || '').trim().toUpperCase();
    if (!clean) return;
    setCompareSymbols(prev => (prev.includes(clean) ? prev : prev.length >= 4 ? [...prev.slice(1), clean] : [...prev, clean]));
    setActiveTab('compare');
  };

  const currentDiag = diagMap[selectedDiag] || diagMap.NVDA;
  const isWebullLive = feed.data?.liveProvider?.activePrimary === 'webull-prod' || rows.some(r => r.provider === 'webull');

  return (
    <section id="us-stage2-command-desk" className={styles.desk} aria-label="US Command Center">
      {/* 1. Unified Command Status Ribbon */}
      <div className={styles.statusRibbon}>
        <div className={styles.statusLeft}>
          <span className={styles.sessionBadge}>
            <span className={`${styles.sessionDot} ${session.isOpen ? styles.sessionDotLive : ''}`} />
            {session.label} · {session.hours}
          </span>
          <span className={styles.fxPill}>
            USD/THB <b>{liveFxRate.toFixed(2)} ฿</b>
          </span>
        </div>
        <div className={styles.statusRight}>
          <span className={styles.webullBadge}>
            ● {isWebullLive ? 'Nugaom Real-Time · Live' : 'US Delayed · Live'}
          </span>
          <button
            type="button"
            className={styles.reloadBtn}
            onClick={() => { feed.reload(); diagnostic.reload(); fxFeed.reload(); }}
          >
            <RotateCw size={12} className={feed.busy ? styles.spinIcon : ''} />
            <span>อัปเดตสด</span>
          </button>
        </div>
      </div>

      {/* 2. Guided 3-Step Workflow Strip */}
      {showGuide && (
        <div className={styles.workflowBar}>
          <button type="button" className={styles.stepBtn} onClick={() => setActiveTab('heatmap')}>
            <span className={styles.stepNum}>1</span>
            <span>
              <b>Sector Heatmap &amp; สแกน</b>
              <small>มองสีเขียว-แดงทั้งตลาด + คลิกเจาะ Sector</small>
            </span>
          </button>
          <button type="button" className={styles.stepBtn} onClick={() => setActiveTab('smartmoney')}>
            <span className={styles.stepNum}>2</span>
            <span>
              <b>Smart Money &amp; X-Ray</b>
              <small>ดูรายใหญ่เก็บ/ขาย + เป้า Wall Street</small>
            </span>
          </button>
          <button type="button" className={styles.stepBtn} onClick={() => setActiveTab('sizing')}>
            <span className={styles.stepNum}>3</span>
            <span>
              <b>หนุ่มนักออม 2R &amp; โพย</b>
              <small>ใส่เงินบาท ได้จำนวนหุ้น + จุด SL/TP</small>
            </span>
          </button>
          <button type="button" className={styles.dismissBtn} onClick={() => setShowGuide(false)} aria-label="ซ่อนแถบแนะนำ 3 ขั้นตอน">
            <span>ซ่อน</span>
            <X size={13} />
          </button>
        </div>
      )}

      {/* 3. Tab Views */}
      {activeTab === 'focus' && (
        <>
          <div className={styles.heroCompact}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              <span style={{ padding: '6px 12px', borderRadius: '10px', background: 'rgba(16,185,129,0.12)', fontSize: '12px', color: '#6ee7b7', fontWeight: 700 }}>
                ⚡ ผ่าน Stage 2: {rows.filter(r => r.stage === 2).length} / {rows.length} ตัว
              </span>
              <span style={{ padding: '6px 12px', borderRadius: '10px', background: 'rgba(56,189,248,0.12)', fontSize: '12px', color: '#7dd3fc', fontWeight: 700 }}>
                🇹🇭 มี DR80 ในไทย: {rows.filter(r => Boolean(findThaiDrForUsSymbol(r.symbol))).length} ตัว
              </span>
              <span style={{ padding: '6px 12px', borderRadius: '10px', background: 'rgba(245,158,11,0.12)', fontSize: '12px', color: '#fcd34d', fontWeight: 700 }}>
                💱 USD/THB: {liveFxRate.toFixed(2)} ฿
              </span>
            </div>
            {hasProAccess ? (
              <a href="/backtest?market=us" className={styles.heroCta}>
                📊 {planLabel || 'PRO VIP'} · สถิติ Backtest 2R ↗
              </a>
            ) : (
              <a href="/account" className={styles.heroCta}>
                ⭐ ปลดล็อก PRO VIP (฿399/ด.) ↗
              </a>
            )}
          </div>

          {/* Interactive AI Stage Health Diagnostic */}
          <div className={styles.diagSection}>
            <div className={styles.diagHeader}>
              <h3>🔍 เช็กสุขภาพ Stage หุ้นยอดนิยม (คลิกตัวหุ้นเพื่อตรวจผลทันที)</h3>
              <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>คลิกชื่อหุ้นหรือเปิด X-Ray เพื่อดู Bid/Ask + Smart Money</span>
            </div>

            <div className={styles.diagPills}>
              {US_DIAG_SYMBOLS.map(sym => {
                const d = diagMap[sym];
                const active = selectedDiag === sym;
                return (
                  <button
                    key={sym}
                    type="button"
                    className={`${styles.diagPill} ${active ? styles.diagPillActive : ''}`}
                    onClick={() => setSelectedDiag(sym)}
                  >
                    <span>{d.stage === 4 ? '🔴' : d.stage === 2 ? '🟢' : '🟡'}</span>
                    <b>{sym}</b>
                    <small style={{ color: '#94a3b8' }}>S{d.stage ?? '—'}</small>
                  </button>
                );
              })}
            </div>

            {currentDiag && (
              <div className={styles.diagResult}>
                <div className={styles.diagMeta}>
                  <InstrumentLogo asset={{ market: 'us', symbol: currentDiag.symbol }} />
                  <div>
                    <h4>
                      {currentDiag.symbol} · {currentDiag.stageLabel}
                      {Number.isFinite(currentDiag.price) && (
                        <span style={{ marginLeft: '10px', color: '#38bdf8' }}>${money(currentDiag.price)}</span>
                      )}
                    </h4>
                    <p>{currentDiag.trendSummary}</p>
                  </div>
                </div>
                <div className={styles.diagRight}>
                  <span className={styles.scoreBadge}>Health {currentDiag.healthScore}/100</span>
                  <button type="button" className={styles.btnXray} style={{ padding: '8px 13px' }} onClick={() => setXrayRow(currentDiag)}>
                    🔎 เปิด X-Ray
                  </button>
                  <button type="button" className={styles.btnPrimary} style={{ padding: '8px 13px' }} onClick={() => handleSelectChart(currentDiag)}>
                    📈 ดูกราฟ →
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Filter Strip */}
          <div className={styles.filterStrip}>
            <div className={styles.filterPills}>
              {[
                ['all', '🌐 ผลสแกนทั้งหมด'],
                ['top3', '🔥 Top Picks'],
                ['mag7', '⚡ Mag 7 & AI'],
                ['dr', '🇹🇭 มี DR80 ในไทย'],
                ['rs', '💎 High RS'],
                ['favorites', `⭐ หุ้นโปรด (${favorites.length})`],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`${styles.filterPill} ${focusFilter === id ? styles.filterPillActive : ''}`}
                  onClick={() => setFocusFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="🔍 ค้นหา NVDA, PLTR, AAPL…"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Focus Cards */}
          <div className={styles.cardsGrid}>
            {filteredFocus.map(item => {
              const dr = findThaiDrForUsSymbol(item.symbol);
              return (
                <article key={item.symbol} className={styles.card}>
                  <div className={styles.cardTop}>
                    <div className={styles.cardIdentity}>
                      <InstrumentLogo asset={{ market: 'us', symbol: item.symbol }} />
                      <div>
                        <h4>
                          <span>{item.symbol}</span>
                          {onToggleFavorite && (
                            <button type="button" className={styles.favBtn} onClick={() => onToggleFavorite(item.symbol)}>
                              {favorites.includes(item.symbol) ? '★' : '☆'}
                            </button>
                          )}
                        </h4>
                        <button
                          type="button"
                          className={styles.sectorLinkBtn}
                          onClick={() => {
                            setSectorFilter(item.sectorId || 'all');
                            setActiveTab('screener');
                          }}
                        >
                          🔗 {item.sector}
                        </button>
                      </div>
                    </div>
                    <div className={styles.cardPrice}>
                      <strong>${money(item.price)}</strong>
                      <span className={item.isUp ? styles.up : styles.down}>
                        {item.isUp ? '+' : ''}{money(item.changePercent)}%
                      </span>
                    </div>
                  </div>

                  <div className={styles.telemetryStrip}>
                    {Number.isFinite(item.bid) && Number.isFinite(item.ask) ? (
                      <span>
                        <b style={{ color: '#34d399' }}>Bid ${money(item.bid)}</b> · <b style={{ color: '#fb7185' }}>Ask ${money(item.ask)}</b>
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>Health {item.healthScore ?? '—'}/100 · RS {item.rsRating ?? '—'}</span>
                    )}
                    {dr && (
                      <a href={`/dr?symbol=${encodeURIComponent(dr.drSymbol)}`} className={styles.drBadge}>
                        🇹🇭 {dr.drSymbol} ↗
                      </a>
                    )}
                  </div>

                  <div className={styles.blueprintGrid}>
                    <div className={styles.bpCell}><span>ENTRY</span><b>${money(item.entry)}</b></div>
                    <div className={styles.bpCell}><span>SL (-{money(item.riskPercent, 1)}%)</span><b style={{ color: '#fb7185' }}>${money(item.stopLoss)}</b></div>
                    <div className={styles.bpCell}><span>TP1 (2R)</span><b style={{ color: '#34d399' }}>${money(item.tp1)}</b></div>
                    <div className={styles.bpCell}><span>TP2 (3R)</span><b style={{ color: '#38bdf8' }}>${money(item.tp2)}</b></div>
                  </div>

                  <div className={styles.cardActions}>
                    <button type="button" className={styles.btnXray} onClick={() => setXrayRow(item)}>🔎 X-Ray</button>
                    <button type="button" className={styles.btnGhost} onClick={() => handleSendToSizing(item)}>📐 ไซส์</button>
                    <button type="button" className={styles.btnCompare} onClick={() => handleSendToCompare(item.symbol)}>⚔️ เทียบ</button>
                    <button type="button" className={styles.btnPrimary} onClick={() => handleSelectChart(item)}>📈 กราฟ</button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {activeTab === 'heatmap' && (
        <UsSectorHeatmap
          existingRows={rows}
          onSelectTile={setXrayRow}
          onJumpToSectorScanner={(sectorId) => {
            setSectorFilter(sectorId || 'all');
            setActiveTab('screener');
          }}
        />
      )}

      {activeTab === 'smartmoney' && (
        <UsSmartMoneyHub
          etfRotationRows={feed.data?.rows || []}
          onOpenXray={setXrayRow}
          onSendToSizing={handleSendToSizing}
          onSendToCompare={handleSendToCompare}
          onSelectChart={handleSelectChart}
        />
      )}

      {activeTab === 'compare' && (
        <UsCompareLab
          initialSymbols={compareSymbols}
          liveFxRate={liveFxRate}
          onOpenSizing={handleSendToSizing}
          onSelectChart={handleSelectChart}
          onOpenXray={setXrayRow}
        />
      )}

      {activeTab === 'screener' && (
        <>
          <div className={styles.pagination}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button type="button" disabled={feedPage <= 1 || feed.busy} onClick={() => setFeedPage(v => v - 1)}>← ก่อนหน้า</button>
              <span>หน้า {feedPage}/{feed.data?.pages || 1} · หุ้นทั้งหมด {feed.data?.universe || US_STOCKS.length} ตัว</span>
              <button type="button" disabled={feed.busy || feedPage >= (feed.data?.pages || 1)} onClick={() => setFeedPage(v => v + 1)}>ถัดไป →</button>
            </div>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="🔍 พิมพ์ชื่อหุ้นหรือบริษัท…"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          <div className={styles.filterPills}>
            <button type="button" className={`${styles.filterPill} ${sectorFilter === 'all' ? styles.filterPillActive : ''}`} onClick={() => setSectorFilter('all')}>
              ทุก Sector
            </button>
            {US_SECTOR_GROUPS.map(sec => (
              <button
                key={sec.id}
                type="button"
                className={`${styles.filterPill} ${sectorFilter === sec.id ? styles.filterPillActive : ''}`}
                onClick={() => setSectorFilter(sec.id)}
              >
                {sec.shortLabel}
              </button>
            ))}
            <button type="button" className={styles.filterPill} style={{ color: '#fbbf24' }} onClick={() => setActiveTab('heatmap')}>
              🔥 ดู Heatmap →
            </button>
          </div>

          <div className={styles.screenerControls}>
            <div className={styles.controlGroup}>
              <label htmlFor="us-min-health"><span>Health ขั้นต่ำ</span><b>{minHealth}/100</b></label>
              <input id="us-min-health" type="range" min={0} max={90} step={5} value={minHealth} onChange={e => setMinHealth(Number(e.target.value))} />
            </div>
            <div className={styles.controlGroup}>
              <label htmlFor="us-max-risk"><span>จำกัด SL Risk</span><b>{maxRiskPct >= 100 ? 'ทั้งหมด' : `≤${maxRiskPct}%`}</b></label>
              <select id="us-max-risk" className={styles.controlSelect} value={maxRiskPct} onChange={e => setMaxRiskPct(Number(e.target.value))}>
                <option value={100}>ทั้งหมด</option>
                <option value={8}>≤ 8% (Minervini)</option>
                <option value={5}>≤ 5% (Tight)</option>
                <option value={4}>≤ 4% (Ultra-Tight)</option>
              </select>
            </div>
            <div className={styles.controlGroup}>
              <label htmlFor="us-sort-by"><span>เรียงตาม</span><b>{filteredScreener.length} ตัว</b></label>
              <select id="us-sort-by" className={styles.controlSelect} value={sortBy} onChange={e => setSortBy(e.target.value)}>
                <option value="score">Health Score สูงสุด</option>
                <option value="change">ราคาบวกแรงสุด</option>
                <option value="rs">RS Rating</option>
                <option value="rvol">RVOL วอลุ่มเข้า</option>
                <option value="risk">Stop Loss แคบสุด</option>
              </select>
            </div>
            <div className={styles.controlGroup} style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className={`${styles.filterPill} ${stage2Only ? styles.filterPillActive : ''}`}
                style={{ padding: '9px 12px', borderRadius: '10px' }}
                onClick={() => setStage2Only(v => !v)}
              >
                {stage2Only ? '✓ เฉพาะ Stage 2 Leaders' : 'กรองเฉพาะ Stage 2'}
              </button>
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table} aria-label="US Stock Screener">
              <thead>
                <tr>
                  <th>SYMBOL</th>
                  <th>SECTOR</th>
                  <th className={styles.numRight}>PRICE ($)</th>
                  <th className={styles.numRight}>CHANGE</th>
                  <th className={styles.numRight}>HEALTH</th>
                  <th className={styles.numRight}>ENTRY / SL</th>
                  <th className={styles.numRight}>TARGET 2R</th>
                  <th style={{ textAlign: 'center' }}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredScreener.map(row => (
                  <tr key={row.symbol}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <InstrumentLogo asset={{ market: 'us', symbol: row.symbol }} />
                        <div>
                          <b style={{ color: '#ffffff' }}>
                            {row.symbol}{' '}
                            {findThaiDrForUsSymbol(row.symbol) && <small style={{ color: '#d8b4fe' }}>· DR</small>}
                          </b>
                          <small style={{ display: 'block', color: '#64748b', fontSize: '10.5px' }}>{row.name}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <button type="button" className={styles.sectorLinkBtn} onClick={() => setSectorFilter(row.sectorId || 'all')}>
                        🔗 {row.sector}
                      </button>
                    </td>
                    <td className={styles.numRight}>
                      <b>${money(row.price)}</b>
                      {Number.isFinite(row.bid) && Number.isFinite(row.ask) && (
                        <small style={{ display: 'block', color: '#64748b', fontSize: '10px' }}>{money(row.bid)} / {money(row.ask)}</small>
                      )}
                    </td>
                    <td className={`${styles.numRight} ${row.isUp ? styles.up : styles.down}`}>
                      {row.isUp ? '+' : ''}{money(row.changePercent)}%
                    </td>
                    <td className={styles.numRight}>
                      <b>S{row.stage ?? '—'} · {row.healthScore ?? '—'}</b>
                    </td>
                    <td className={styles.numRight}>
                      <span>${money(row.entry)}</span>
                      <small style={{ display: 'block', color: '#fb7185', fontSize: '10px' }}>SL ${money(row.stopLoss)} (-{money(row.riskPercent, 1)}%)</small>
                    </td>
                    <td className={`${styles.numRight} ${styles.up}`}>${money(row.tp1)}</td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: '5px' }}>
                        <button type="button" className={styles.btnXray} style={{ padding: '6px 9px' }} onClick={() => setXrayRow(row)}>🔎</button>
                        <button type="button" className={styles.btnGhost} style={{ padding: '6px 9px' }} onClick={() => handleSendToSizing(row)}>📐</button>
                        <button type="button" className={styles.btnCompare} style={{ padding: '6px 9px' }} onClick={() => handleSendToCompare(row.symbol)}>⚔️</button>
                        <button type="button" className={styles.btnPrimary} style={{ padding: '6px 10px' }} onClick={() => handleSelectChart(row)}>กราฟ</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {activeTab === 'weekly' && (
        <WeeklyWrapupHub
          initialMarket="us"
          fixedMarket
          onSelect={handleSelectChart}
        />
      )}

      {activeTab === 'sizing' && (
        <UsSizingFxLab
          picks={rows}
          initialTicker={sizingPreset.ticker}
          initialEntry={sizingPreset.entry}
          initialStop={sizingPreset.stop}
          liveFxPrice={liveFxRate}
          onSelectChart={handleSelectChart}
        />
      )}

      <UsXrayDrawer
        row={xrayRow}
        liveFxRate={liveFxRate}
        onClose={() => setXrayRow(null)}
        onSendToSizing={handleSendToSizing}
        onSendToCompare={handleSendToCompare}
        onOpenChart={handleSelectChart}
      />
    </section>
  );
}
