'use client';

import React, { useEffect, useMemo, useState } from 'react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { resolveDrTheme, resolveThaiSector } from '../../markets/thai-dr-sectors.mjs';
import styles from './market-sector-heatmap.module.css';

const METRICS = [
  {
    id: '1d',
    label: '📅 วันนี้ (1D %)',
    shortLabel: '1D %',
    strongUp: 3.0,
    midUp: 0.6,
    midDown: -0.6,
    strongDown: -3.0,
    buckets: [
      { id: 'strong_up', label: '+3% นำตลาด', bg: '#059669', color: '#ffffff' },
      { id: 'up', label: 'บวก', bg: 'rgba(16,185,129,0.28)', color: '#6ee7b7' },
      { id: 'down', label: 'ย่อ', bg: 'rgba(244,63,94,0.28)', color: '#fda4af' },
      { id: 'strong_down', label: '-3% พักแรง', bg: '#9f1239', color: '#ffffff' },
    ],
  },
  {
    id: '5d',
    label: '📆 1 สัปดาห์ (5D %)',
    shortLabel: '5D %',
    strongUp: 6.0,
    midUp: 1.5,
    midDown: -1.5,
    strongDown: -6.0,
    buckets: [
      { id: 'strong_up', label: '+6% พุ่งแรง', bg: '#059669', color: '#ffffff' },
      { id: 'up', label: 'บวก 5 วัน', bg: 'rgba(16,185,129,0.28)', color: '#6ee7b7' },
      { id: 'down', label: 'ย่อ 5 วัน', bg: 'rgba(244,63,94,0.28)', color: '#fda4af' },
      { id: 'strong_down', label: '-6% ลงแรง', bg: '#9f1239', color: '#ffffff' },
    ],
  },
  {
    id: '20d',
    label: '🗓️ 1 เดือน (20D %)',
    shortLabel: '20D %',
    strongUp: 12.0,
    midUp: 3.0,
    midDown: -3.0,
    strongDown: -12.0,
    buckets: [
      { id: 'strong_up', label: '+12% ผู้นำเดือน', bg: '#059669', color: '#ffffff' },
      { id: 'up', label: 'ขาขึ้น 20D', bg: 'rgba(16,185,129,0.28)', color: '#6ee7b7' },
      { id: 'down', label: 'พักตัว 20D', bg: 'rgba(244,63,94,0.28)', color: '#fda4af' },
      { id: 'strong_down', label: '-12% อ่อนแรง', bg: '#9f1239', color: '#ffffff' },
    ],
  },
  {
    id: 'rvol',
    label: '🔥 วอลุ่มเข้า (RVOL)',
    shortLabel: 'RVOL',
    strongUp: 2.0,
    midUp: 1.25,
    midDown: 0.7,
    strongDown: 0.5,
    buckets: [
      { id: 'strong_up', label: '≥2.0x เงินเข้าแรง', bg: '#059669', color: '#ffffff' },
      { id: 'up', label: '1.25x+ เด่น', bg: 'rgba(16,185,129,0.28)', color: '#6ee7b7' },
      { id: 'down', label: '0.7–1.25x ปกติ', bg: 'rgba(148,163,184,0.24)', color: '#cbd5e1' },
      { id: 'strong_down', label: '<0.7x เบาบาง', bg: '#9f1239', color: '#ffffff' },
    ],
  },
];

function metricMeta(metricId) {
  return METRICS.find((m) => m.id === metricId) || METRICS[0];
}

function getMetricValue(item, metricId) {
  if (metricId === '5d') return Number.isFinite(item.change5dPct) ? item.change5dPct : null;
  if (metricId === '20d') return Number.isFinite(item.change20dPct) ? item.change20dPct : null;
  if (metricId === 'rvol') return Number.isFinite(item.rvol) ? item.rvol : null;
  return Number.isFinite(item.changePct) ? item.changePct : null;
}

function classifyBucket(val, metricId) {
  if (!Number.isFinite(val)) return 'flat';
  const cfg = metricMeta(metricId);
  if (metricId === 'rvol') {
    if (val >= cfg.strongUp) return 'strong_up';
    if (val >= cfg.midUp) return 'up';
    if (val < cfg.midDown) return 'strong_down';
    return 'down';
  }
  if (val >= cfg.strongUp) return 'strong_up';
  if (val > 0) return 'up';
  if (val <= cfg.strongDown) return 'strong_down';
  if (val < 0) return 'down';
  return 'flat';
}

function tileTone(val, metricId) {
  if (!Number.isFinite(val)) {
    return 'linear-gradient(145deg, rgba(30, 41, 59, 0.88), rgba(15, 23, 42, 0.94))';
  }
  const cfg = metricMeta(metricId);
  if (metricId === 'rvol') {
    if (val >= cfg.strongUp) return 'linear-gradient(145deg, #065f46, #047857)';
    if (val >= cfg.midUp) return 'linear-gradient(145deg, rgba(16, 185, 129, 0.45), rgba(6, 78, 59, 0.78))';
    if (val < cfg.midDown) return 'linear-gradient(145deg, rgba(159, 18, 57, 0.55), rgba(15, 23, 42, 0.92))';
    return 'linear-gradient(145deg, rgba(51, 65, 85, 0.65), rgba(15, 23, 42, 0.92))';
  }
  if (val >= cfg.strongUp) return 'linear-gradient(145deg, #065f46, #047857)';
  if (val >= cfg.midUp) return 'linear-gradient(145deg, rgba(16, 185, 129, 0.48), rgba(6, 78, 59, 0.78))';
  if (val > 0) return 'linear-gradient(145deg, rgba(16, 185, 129, 0.25), rgba(15, 23, 42, 0.9))';
  if (val <= cfg.strongDown) return 'linear-gradient(145deg, #9f1239, #881337)';
  if (val <= cfg.midDown) return 'linear-gradient(145deg, rgba(244, 63, 94, 0.45), rgba(136, 19, 55, 0.72))';
  if (val < 0) return 'linear-gradient(145deg, rgba(244, 63, 94, 0.22), rgba(15, 23, 42, 0.9))';
  return 'linear-gradient(145deg, rgba(51, 65, 85, 0.65), rgba(15, 23, 42, 0.92))';
}

function formatMetricVal(val, metricId) {
  if (!Number.isFinite(val)) return '—';
  if (metricId === 'rvol') return `${val.toFixed(2)}x`;
  return `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`;
}

function formatTurnoverShort(thb) {
  const n = Number(thb);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 1e9) return `฿${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `฿${(n / 1e6).toFixed(0)}M`;
  if (n >= 1e3) return `฿${(n / 1e3).toFixed(0)}K`;
  return `฿${Math.round(n)}`;
}

export default function MarketSectorHeatmap({
  market = 'thai',
  rows = [],
  onOpenXray,
  onSelectChart,
}) {
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [viewMode, setViewMode] = useState('zones'); // 'zones' | 'grid'
  const [metricId, setMetricId] = useState('1d'); // '1d' | '5d' | '20d' | 'rvol'
  const [bucketFilter, setBucketFilter] = useState('all'); // 'all' | 'strong_up' | 'up' | 'down' | 'strong_down'
  const [sortBy, setSortBy] = useState('metric'); // 'metric' | 'turnover'
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState({});
  const [universeState, setUniverseState] = useState({ status: 'idle', rows: [], asOf: null });

  useEffect(() => {
    setSelectedGroup('all');
    setBucketFilter('all');
    setSearchQuery('');
    setExpandedGroups({});
  }, [market]);

  useEffect(() => {
    if (!['thai', 'dr'].includes(market)) return undefined;
    const controller = new AbortController();
    setUniverseState((prev) => ({ ...prev, status: 'loading' }));
    fetch(`/api/sector-heatmap?market=${encodeURIComponent(market)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!controller.signal.aborted && Array.isArray(j?.rows)) {
          setUniverseState({ status: 'ready', rows: j.rows, asOf: j.asOf || null });
        } else if (!controller.signal.aborted) {
          setUniverseState((prev) => ({ ...prev, status: 'fallback' }));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setUniverseState((prev) => ({ ...prev, status: 'fallback' }));
        }
      });
    return () => controller.abort();
  }, [market]);

  const normalizedRows = useMemo(() => {
    const mergedBySym = new Map();
    // Base full universe first, then overlay live scan rows so scores/SMC/DR bridge remain intact
    for (const r of [...(universeState.rows || []), ...(rows || [])]) {
      const symbol = String(r?.symbol || '').trim().toUpperCase();
      if (!symbol) continue;
      const price = r.currentDrPrice ?? r.price ?? r.drPrice ?? null;
      if (!Number.isFinite(price) || price <= 0) continue;
      const prev = mergedBySym.get(symbol) || {};
      mergedBySym.set(symbol, {
        ...prev,
        ...r,
        symbol,
        price,
        changePct: Number.isFinite(r.changePct ?? r.changePercent) ? (r.changePct ?? r.changePercent) : (prev.changePct ?? null),
        change5dPct: Number.isFinite(r.change5dPct) ? r.change5dPct : (prev.change5dPct ?? null),
        change20dPct: Number.isFinite(r.change20dPct) ? r.change20dPct : (prev.change20dPct ?? null),
        rvol: Number.isFinite(r.rvol) ? r.rvol : (prev.rvol ?? null),
        turnover: Number.isFinite(r.turnover) && r.turnover > 0 ? r.turnover : (prev.turnover ?? 0),
      });
    }
    return [...mergedBySym.values()].map((r) => {
      const symbol = r.symbol;
      const group =
        market === 'dr'
          ? resolveDrTheme(symbol, r.name)
          : resolveThaiSector(symbol, r.sector, r.sectorLabel);
      const metricVal = getMetricValue(r, metricId);
      const bucket = classifyBucket(metricVal, metricId);
      return {
        ...r,
        symbol,
        groupId: group.id,
        groupLabel: group.shortLabel || group.label,
        scoreVal: r.scored?.totalScore ?? r.score ?? null,
        metricVal,
        bucket,
      };
    });
  }, [rows, universeState.rows, market, metricId]);

  const activeMetric = metricMeta(metricId);

  const bucketCounts = useMemo(() => {
    const counts = { all: normalizedRows.length, strong_up: 0, up: 0, down: 0, strong_down: 0 };
    for (const r of normalizedRows) {
      if (counts[r.bucket] != null) counts[r.bucket] += 1;
    }
    return counts;
  }, [normalizedRows]);

  const filteredBaseRows = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return normalizedRows.filter((r) => {
      if (bucketFilter !== 'all' && r.bucket !== bucketFilter) return false;
      if (q) {
        const hay = `${r.symbol} ${r.name || ''} ${r.groupLabel || ''}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [normalizedRows, bucketFilter, searchQuery]);

  const sortItems = (list) => {
    return [...list].sort((a, b) => {
      if (sortBy === 'turnover') {
        return (b.turnover ?? 0) - (a.turnover ?? 0) || (b.metricVal ?? -999) - (a.metricVal ?? -999);
      }
      return (b.metricVal ?? -999) - (a.metricVal ?? -999) || (b.turnover ?? 0) - (a.turnover ?? 0) || (b.scoreVal ?? -1) - (a.scoreVal ?? -1);
    });
  };

  const groups = useMemo(() => {
    const map = new Map();
    for (const r of filteredBaseRows) {
      const g = map.get(r.groupId) || {
        id: r.groupId,
        label: r.groupLabel,
        count: 0,
        sumVal: 0,
        pricedCount: 0,
        adv: 0,
        items: [],
      };
      g.count += 1;
      g.items.push(r);
      if (Number.isFinite(r.metricVal)) {
        g.sumVal += r.metricVal;
        g.pricedCount += 1;
        if (metricId === 'rvol' ? r.metricVal >= activeMetric.midUp : r.metricVal > 0) g.adv += 1;
      }
      map.set(r.groupId, g);
    }
    return [...map.values()]
      .map((g) => ({
        ...g,
        avgVal: g.pricedCount > 0 ? g.sumVal / g.pricedCount : 0,
        items: sortItems(g.items),
      }))
      .sort((a, b) => b.avgVal - a.avgVal || b.count - a.count);
  }, [filteredBaseRows, metricId, sortBy, activeMetric.midUp]);

  const breadth = useMemo(() => {
    let adv = 0;
    let dec = 0;
    for (const r of normalizedRows) {
      if (!Number.isFinite(r.metricVal)) continue;
      if (metricId === 'rvol') {
        if (r.metricVal >= activeMetric.midUp) adv += 1;
        else if (r.metricVal < activeMetric.midDown) dec += 1;
      } else {
        if (r.metricVal > 0) adv += 1;
        else if (r.metricVal < 0) dec += 1;
      }
    }
    const topMover = [...normalizedRows].sort((a, b) => (b.metricVal ?? -999) - (a.metricVal ?? -999))[0] || null;
    return { adv, dec, topGroup: groups[0] || null, topMover };
  }, [normalizedRows, groups, metricId, activeMetric.midUp, activeMetric.midDown]);

  const visibleRows = useMemo(() => {
    const list =
      selectedGroup === 'all'
        ? filteredBaseRows
        : filteredBaseRows.filter((r) => r.groupId === selectedGroup);
    return sortItems(list);
  }, [filteredBaseRows, selectedGroup, sortBy]);

  const hasActiveFilter = selectedGroup !== 'all' || bucketFilter !== 'all' || searchQuery.trim() !== '';

  const renderTile = (item, featured = false) => {
    const diffPct = item.bridge?.diffPct;
    const turnoverStr = formatTurnoverShort(item.turnover);
    const valColor =
      item.metricVal == null
        ? '#cbd5e1'
        : metricId === 'rvol'
          ? item.metricVal >= activeMetric.midUp
            ? '#a7f3d0'
            : item.metricVal < activeMetric.midDown
              ? '#fecdd3'
              : '#e2e8f0'
          : item.metricVal >= 0
            ? '#a7f3d0'
            : '#fecdd3';

    return (
      <button
        key={item.symbol}
        type="button"
        className={`${styles.tile} ${featured ? styles.tileFeatured : ''}`}
        style={{ background: tileTone(item.metricVal, metricId) }}
        onClick={() => (onOpenXray ? onOpenXray(item) : onSelectChart?.({ id: market, market, symbol: item.symbol, name: item.name }))}
      >
        <div className={styles.tileHead}>
          <span className={styles.tileIdent}>
            <InstrumentLogo asset={{ market, symbol: item.symbol }} />
            <span className={styles.tileSym}>{item.symbol}</span>
          </span>
          <span className={styles.tilePct} style={{ color: valColor }}>
            {formatMetricVal(item.metricVal, metricId)}
          </span>
        </div>

        <div className={styles.tileMeta}>
          <b>฿{item.price.toFixed(2)}</b>
          <span>
            {metricId === 'rvol' && Number.isFinite(item.changePct)
              ? `1D ${item.changePct >= 0 ? '+' : ''}${item.changePct.toFixed(2)}%`
              : item.smc?.primarySetup
                ? `⚡ ${item.smc.primarySetup}`
                : turnoverStr || item.groupLabel}
          </span>
        </div>

        <div className={styles.tileFoot}>
          {market === 'dr' && Number.isFinite(diffPct) ? (
            <span className={styles.badgeMini} style={{ color: diffPct < 0 ? '#6ee7b7' : '#fde68a' }}>
              {diffPct < 0 ? '🟢 Discount ' : '⚖️ '}{diffPct > 0 ? '+' : ''}{diffPct.toFixed(2)}%
            </span>
          ) : item.scoreVal != null ? (
            <span className={styles.badgeMini}>
              {market === 'dr' ? `${item.scoreVal}/16` : `S${item.stage || '—'} · ${item.scoreVal}/8`}
            </span>
          ) : Number.isFinite(item.rvol) && metricId !== 'rvol' ? (
            <span className={styles.badgeMini}>Vol {item.rvol.toFixed(1)}x</span>
          ) : (
            <span className={styles.badgeMini}>{item.groupLabel}</span>
          )}
          <span>🩺 X-Ray</span>
        </div>
      </button>
    );
  };

  return (
    <section id={market === 'dr' ? 'dr-heatmap' : 'section-heatmap'} className={styles.wrap} aria-label="แผนที่ความร้อน Sector Heatmap">
      <div className={styles.heroBanner}>
        <img src="/heatmap/sector-command-bg.jpg" alt="" className={styles.heroBg} />
        <div className={styles.heroOverlay}>
          <div className={styles.heroHead}>
            <div>
              <span className={styles.heroKicker}>
                FULL-MARKET HEATMAP · {normalizedRows.length} หลักทรัพย์จริง{universeState.asOf ? ` · อัปเดต ${universeState.asOf}` : ''}
              </span>
              <h2>
                {market === 'dr'
                  ? '🔥 Global DR Heatmap · ผังโซนหุ้นโลกครบทั้งตลาด'
                  : '🔥 SET Sector Heatmap · ผังโซนกลุ่มอุตสาหกรรมครบทั้งตลาด'}
              </h2>
              <p>
                วัดสีและจัดอันดับจากข้อมูลราคาปิดจริงทั้งจักรวาล · กดสลับเกณฑ์ 1D / 5D / 20D / RVOL หรือกดปุ่มช่วง % เพื่อกรองหุ้นทันที
              </p>
            </div>
            <div className={styles.heroActions}>
              <div className={styles.viewToggle} role="group" aria-label="มุมมอง Heatmap">
                <button
                  type="button"
                  aria-pressed={viewMode === 'zones'}
                  className={viewMode === 'zones' ? styles.viewBtnActive : styles.viewBtn}
                  onClick={() => setViewMode('zones')}
                >
                  🗺️ โซนกลุ่ม (Zones)
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'grid'}
                  className={viewMode === 'grid' ? styles.viewBtnActive : styles.viewBtn}
                  onClick={() => setViewMode('grid')}
                >
                  🧱 เรียงรวม ({visibleRows.length})
                </button>
              </div>
              <div className={styles.legend} role="group" aria-label="กรองตามช่วงเปอร์เซ็นต์หรือความแรง">
                <button
                  type="button"
                  aria-pressed={bucketFilter === 'all'}
                  className={`${styles.legendBtn} ${bucketFilter === 'all' ? styles.legendBtnActive : ''}`}
                  style={{ background: 'rgba(15,23,42,0.85)', color: '#e2e8f0' }}
                  onClick={() => setBucketFilter('all')}
                >
                  ทั้งหมด ({bucketCounts.all})
                </button>
                {activeMetric.buckets.map((b) => {
                  const active = bucketFilter === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={active}
                      className={`${styles.legendBtn} ${active ? styles.legendBtnActive : ''}`}
                      style={{ background: b.bg, color: b.color }}
                      onClick={() => setBucketFilter((cur) => (cur === b.id ? 'all' : b.id))}
                    >
                      {b.label} ({bucketCounts[b.id] ?? 0})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className={styles.controlToolbar}>
            <div className={styles.metricGroup} role="group" aria-label="เลือกเกณฑ์วัดสีของ Heatmap">
              {METRICS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={metricId === m.id}
                  className={metricId === m.id ? styles.metricBtnActive : styles.metricBtn}
                  onClick={() => {
                    setMetricId(m.id);
                    setBucketFilter('all');
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className={styles.searchSortGroup}>
              <input
                type="search"
                className={styles.searchInput}
                aria-label="ค้นหาหุ้นใน Heatmap"
                placeholder="🔍 ค้นหาหุ้นหรือกลุ่ม เช่น PTT, DELTA…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button
                type="button"
                className={styles.sortBtn}
                onClick={() => setSortBy((s) => (s === 'metric' ? 'turnover' : 'metric'))}
                title="สลับการเรียงลำดับ"
              >
                {sortBy === 'metric' ? `⇅ เรียงตาม ${activeMetric.shortLabel}` : '⇅ เรียงตามมูลค่าซื้อขาย'}
              </button>
              {hasActiveFilter && (
                <button
                  type="button"
                  className={styles.resetBtn}
                  onClick={() => {
                    setSelectedGroup('all');
                    setBucketFilter('all');
                    setSearchQuery('');
                  }}
                >
                  ล้างตัวกรอง
                </button>
              )}
            </div>
          </div>

          {normalizedRows.length > 0 && (
            <div className={styles.kpiStrip}>
              <div className={styles.kpiBox}>
                <span>{metricId === 'rvol' ? 'สภาวะวอลุ่มทั้งตลาด' : `ความกว้างตลาด (${activeMetric.shortLabel})`}</span>
                <strong style={{ color: breadth.adv >= breadth.dec ? '#6ee7b7' : '#fda4af' }}>
                  {metricId === 'rvol'
                    ? `วอลุ่มเข้า ${breadth.adv} / เบาบาง ${breadth.dec} ตัว`
                    : `เขียว ${breadth.adv} / แดง ${breadth.dec} ตัว (จาก ${normalizedRows.length})`}
                </strong>
              </div>
              {breadth.topGroup && (
                <div className={styles.kpiBox}>
                  <span>กลุ่มนำตลาดอันดับ 1 ({activeMetric.shortLabel})</span>
                  <strong style={{ color: breadth.topGroup.avgVal >= 0 ? '#6ee7b7' : '#fbbf24' }}>
                    {breadth.topGroup.label} ({formatMetricVal(breadth.topGroup.avgVal, metricId)})
                  </strong>
                </div>
              )}
              {breadth.topMover && (
                <div className={styles.kpiBox}>
                  <span>หุ้นเด่นอันดับ 1 ({activeMetric.shortLabel})</span>
                  <strong style={{ color: '#7dd3fc' }}>
                    {breadth.topMover.symbol} {formatMetricVal(breadth.topMover.metricVal, metricId)}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {groups.length > 0 && (
        <div className={styles.sectorStrip} role="tablist" aria-label="กรองตามกลุ่ม">
          <button
            type="button"
            className={`${styles.sectorBtn} ${selectedGroup === 'all' ? styles.sectorBtnActive : ''}`}
            onClick={() => setSelectedGroup('all')}
          >
            <div className={styles.sectorTop}>
              <b>ทุกโซน ({filteredBaseRows.length})</b>
              <span style={{ color: '#38bdf8', fontWeight: 800, fontSize: '12px' }}>ALL</span>
            </div>
            <small style={{ color: '#94a3b8', fontSize: '11px' }}>แสดงแยกโซนทุกกลุ่ม</small>
          </button>

          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`${styles.sectorBtn} ${selectedGroup === g.id ? styles.sectorBtnActive : ''}`}
              onClick={() => setSelectedGroup((cur) => (cur === g.id ? 'all' : g.id))}
            >
              <div className={styles.sectorTop}>
                <b>{g.label}</b>
                <span
                  style={{
                    color: (metricId === 'rvol' ? g.avgVal >= activeMetric.midUp : g.avgVal >= 0) ? '#34d399' : '#fb7185',
                    fontWeight: 800,
                    fontSize: '12px',
                  }}
                >
                  {formatMetricVal(g.avgVal, metricId)}
                </span>
              </div>
              <small style={{ color: '#94a3b8', fontSize: '11px' }}>
                {g.count} ตัว · {metricId === 'rvol' ? `วอลุ่มเด่น ${g.adv}/${g.count}` : `เขียว ${g.adv}/${g.count}`}
              </small>
            </button>
          ))}
        </div>
      )}

      {visibleRows.length ? (
        viewMode === 'zones' && selectedGroup === 'all' ? (
          <div className={styles.zoneBoard}>
            {groups.map((group) => {
              const isExpanded = Boolean(expandedGroups[group.id]) || bucketFilter !== 'all' || searchQuery.trim() !== '';
              const limit = isExpanded ? group.items.length : 12;
              return (
                <article key={group.id} className={styles.zoneCard}>
                  <header className={styles.zoneCardHead}>
                    <div>
                      <strong>{group.label}</strong>
                      <small>
                        {group.count} หลักทรัพย์ · {metricId === 'rvol' ? `วอลุ่มเด่น ${group.adv}/${group.count}` : `เขียว ${group.adv}/${group.count}`}
                      </small>
                    </div>
                    <button
                      type="button"
                      className={styles.zonePctPill}
                      data-positive={(metricId === 'rvol' ? group.avgVal >= activeMetric.midUp : group.avgVal >= 0) ? 'true' : 'false'}
                      onClick={() => setSelectedGroup(group.id)}
                      title={`กดซูมดูเฉพาะกลุ่ม ${group.label}`}
                    >
                      {formatMetricVal(group.avgVal, metricId)} ↗
                    </button>
                  </header>
                  <div className={styles.zoneTiles}>
                    {group.items.slice(0, limit).map((item, idx) => renderTile(item, idx === 0 && group.items.length >= 3))}
                  </div>
                  {group.items.length > 12 && bucketFilter === 'all' && !searchQuery.trim() && (
                    <div className={styles.zoneFooterRow}>
                      <button
                        type="button"
                        className={styles.zoneMoreBtn}
                        onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
                      >
                        {isExpanded ? 'ย่อเหลือ 12 ตัวแรก' : `ขยายดูครบทั้ง ${group.items.length} ตัวในโซนนี้ ↓`}
                      </button>
                      <button
                        type="button"
                        className={styles.zoneZoomBtn}
                        onClick={() => setSelectedGroup(group.id)}
                      >
                        โฟกัสกลุ่มนี้ →
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className={styles.gridSection}>
            <div className={styles.gridStatusBar}>
              <span>
                แสดงครบ <b>{visibleRows.length}</b> หลักทรัพย์
                {selectedGroup !== 'all' ? ` ในกลุ่ม ${groups.find((g) => g.id === selectedGroup)?.label || selectedGroup}` : ''}
                {bucketFilter !== 'all' ? ` · ตัวกรอง ${activeMetric.buckets.find((b) => b.id === bucketFilter)?.label || ''}` : ''}
              </span>
              {selectedGroup !== 'all' && (
                <button type="button" className={styles.resetBtn} onClick={() => setSelectedGroup('all')}>
                  ← กลับดูทุกโซน
                </button>
              )}
            </div>
            <div className={styles.tileGrid}>
              {visibleRows.map((item) => renderTile(item, false))}
            </div>
          </div>
        )
      ) : (
        <div className={styles.emptyBox}>
          {hasActiveFilter ? (
            <>
              ไม่พบหุ้นที่ตรงกับตัวกรองนี้ในรอบปัจจุบัน{' '}
              <button
                type="button"
                className={styles.resetBtn}
                style={{ marginLeft: '8px' }}
                onClick={() => {
                  setSelectedGroup('all');
                  setBucketFilter('all');
                  setSearchQuery('');
                }}
              >
                ล้างตัวกรอง
              </button>
            </>
          ) : (
            `กำลังโหลดข้อมูลราคาจริงของตลาด${market === 'dr' ? ' DR80 ' : 'หุ้นไทย '}สำหรับสร้างผังสี Heatmap…`
          )}
        </div>
      )}
    </section>
  );
}
