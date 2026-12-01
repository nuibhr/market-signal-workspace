'use client';

import React, { useEffect, useMemo, useState } from 'react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { resolveDrTheme, resolveThaiSector } from '../../markets/thai-dr-sectors.mjs';
import styles from './market-sector-heatmap.module.css';

const CORE_HEATMAP_SYMBOLS = {
  thai: ['PTT', 'PTTEP', 'GULF', 'ADVANC', 'TRUE', 'DELTA', 'KBANK', 'SCB', 'KTB', 'BBL', 'CPALL', 'BDMS', 'AOT', 'BH', 'WHA', 'CPF'],
  dr: ['NVDA80', 'AAPL80', 'MSFT80', 'TSLA80', 'GOOG80', 'META80', 'AMZN80', 'AMD80', 'AVGO80', 'NFLX80', 'BABA80', 'TENCENT80', 'BYDCOM80', 'XIAOMI80', 'ASML01', 'SONY80'],
};

function tileTone(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n)) {
    return 'linear-gradient(145deg, rgba(30, 41, 59, 0.88), rgba(15, 23, 42, 0.94))';
  }
  if (n >= 3.0) return 'linear-gradient(145deg, #065f46, #047857)';
  if (n >= 0.6) return 'linear-gradient(145deg, rgba(16, 185, 129, 0.48), rgba(6, 78, 59, 0.78))';
  if (n > 0) return 'linear-gradient(145deg, rgba(16, 185, 129, 0.25), rgba(15, 23, 42, 0.9))';
  if (n <= -3.0) return 'linear-gradient(145deg, #9f1239, #881337)';
  if (n <= -0.6) return 'linear-gradient(145deg, rgba(244, 63, 94, 0.45), rgba(136, 19, 55, 0.72))';
  if (n < 0) return 'linear-gradient(145deg, rgba(244, 63, 94, 0.22), rgba(15, 23, 42, 0.9))';
  return 'linear-gradient(145deg, rgba(51, 65, 85, 0.65), rgba(15, 23, 42, 0.92))';
}

export default function MarketSectorHeatmap({
  market = 'thai',
  rows = [],
  onOpenXray,
  onSelectChart,
}) {
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [viewMode, setViewMode] = useState('zones'); // 'zones' | 'grid'
  const [supplementRows, setSupplementRows] = useState([]);

  const pricedInputCount = useMemo(() => {
    return (rows || []).filter((r) => Number.isFinite(r?.currentDrPrice ?? r?.price ?? r?.drPrice) && (r?.currentDrPrice ?? r?.price ?? r?.drPrice) > 0).length;
  }, [rows]);

  useEffect(() => {
    if (pricedInputCount >= 14) return undefined;
    const list = CORE_HEATMAP_SYMBOLS[market] || [];
    if (!list.length) return undefined;
    const controller = new AbortController();
    fetch(`/api/stock-doctor?symbols=${encodeURIComponent(list.join(','))}&market=${market}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!controller.signal.aborted && Array.isArray(j?.rows)) {
          setSupplementRows(j.rows);
        }
      })
      .catch(() => null);
    return () => controller.abort();
  }, [market, pricedInputCount]);

  const normalizedRows = useMemo(() => {
    const mergedBySym = new Map();
    for (const r of [...supplementRows, ...(rows || [])]) {
      const symbol = String(r?.symbol || '').trim().toUpperCase();
      if (!symbol) continue;
      const price = r.currentDrPrice ?? r.price ?? r.drPrice ?? null;
      if (!Number.isFinite(price) || price <= 0) continue;
      const prev = mergedBySym.get(symbol) || {};
      mergedBySym.set(symbol, { ...prev, ...r, symbol, price });
    }
    return [...mergedBySym.values()]
      .map((r) => {
        const symbol = r.symbol;
        const price = r.price;
        const changePct = r.changePct ?? r.changePercent ?? null;
        const group =
          market === 'dr'
            ? resolveDrTheme(symbol, r.name)
            : resolveThaiSector(symbol, r.sector, r.sectorLabel);
        return {
          ...r,
          symbol,
          price,
          changePct: Number.isFinite(changePct) ? changePct : null,
          groupId: group.id,
          groupLabel: group.shortLabel || group.label,
          scoreVal: r.scored?.totalScore ?? r.score ?? null,
        };
      });
  }, [rows, supplementRows, market]);

  const groups = useMemo(() => {
    const map = new Map();
    for (const r of normalizedRows) {
      const g = map.get(r.groupId) || {
        id: r.groupId,
        label: r.groupLabel,
        count: 0,
        sumPct: 0,
        pricedCount: 0,
        adv: 0,
        items: [],
      };
      g.count += 1;
      g.items.push(r);
      if (Number.isFinite(r.changePct)) {
        g.sumPct += r.changePct;
        g.pricedCount += 1;
        if (r.changePct > 0) g.adv += 1;
      }
      map.set(r.groupId, g);
    }
    return [...map.values()]
      .map((g) => ({
        ...g,
        avgPct: g.pricedCount > 0 ? g.sumPct / g.pricedCount : 0,
        items: [...g.items].sort((a, b) => (b.changePct ?? -999) - (a.changePct ?? -999) || (b.scoreVal ?? -1) - (a.scoreVal ?? -1)),
      }))
      .sort((a, b) => b.avgPct - a.avgPct || b.count - a.count);
  }, [normalizedRows]);

  const breadth = useMemo(() => {
    let adv = 0;
    let dec = 0;
    for (const r of normalizedRows) {
      if ((r.changePct ?? 0) > 0) adv += 1;
      else if ((r.changePct ?? 0) < 0) dec += 1;
    }
    const topMover = [...normalizedRows].sort((a, b) => (b.changePct ?? -999) - (a.changePct ?? -999))[0] || null;
    return { adv, dec, topGroup: groups[0] || null, topMover };
  }, [normalizedRows, groups]);

  const visibleRows = useMemo(() => {
    const list =
      selectedGroup === 'all'
        ? normalizedRows
        : normalizedRows.filter((r) => r.groupId === selectedGroup);
    return [...list].sort(
      (a, b) =>
        (b.changePct ?? -999) - (a.changePct ?? -999) ||
        (b.scoreVal ?? -1) - (a.scoreVal ?? -1)
    );
  }, [normalizedRows, selectedGroup]);

  const renderTile = (item, featured = false) => {
    const diffPct = item.bridge?.diffPct;
    return (
      <button
        key={item.symbol}
        type="button"
        className={`${styles.tile} ${featured ? styles.tileFeatured : ''}`}
        style={{ background: tileTone(item.changePct) }}
        onClick={() => (onOpenXray ? onOpenXray(item) : onSelectChart?.({ id: market, market, symbol: item.symbol, name: item.name }))}
      >
        <div className={styles.tileHead}>
          <span className={styles.tileIdent}>
            <InstrumentLogo asset={{ market, symbol: item.symbol }} />
            <span className={styles.tileSym}>{item.symbol}</span>
          </span>
          <span
            className={styles.tilePct}
            style={{ color: item.changePct == null ? '#cbd5e1' : item.changePct >= 0 ? '#a7f3d0' : '#fecdd3' }}
          >
            {item.changePct == null ? '—' : `${item.changePct >= 0 ? '+' : ''}${item.changePct.toFixed(2)}%`}
          </span>
        </div>

        <div className={styles.tileMeta}>
          <b>฿{item.price.toFixed(2)}</b>
          <span>{item.smc?.primarySetup ? `⚡ ${item.smc.primarySetup}` : item.groupLabel}</span>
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
          ) : (
            <span className={styles.badgeMini}>แตะดู X-Ray</span>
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
              <span className={styles.heroKicker}>SECTOR COMMAND ZONE · เปิดใช้งานตั้งแต่แพ็กเกจ Starter</span>
              <h2>
                {market === 'dr'
                  ? '🔥 Global DR Heatmap · ผังโซนหุ้นโลก & ธีมนำตลาด'
                  : '🔥 SET Sector Heatmap · ผังโซนกลุ่มอุตสาหกรรมหุ้นไทย'}
              </h2>
              <p>
                เห็นทันทีว่าเงินไหลเข้ากลุ่มไหน ตัวนำตลาดคือตัวใด และแตะเพื่อเปิด X-Ray &amp; แผน SL แคบ 1.5R ได้ทันที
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
                  🧱 เรียงรวม (Grid)
                </button>
              </div>
              <div className={styles.legend}>
                <span className={styles.legendPill} style={{ background: '#059669', color: '#ffffff' }}>+3% นำตลาด</span>
                <span className={styles.legendPill} style={{ background: 'rgba(16,185,129,0.28)', color: '#6ee7b7' }}>บวก</span>
                <span className={styles.legendPill} style={{ background: 'rgba(244,63,94,0.28)', color: '#fda4af' }}>ย่อ</span>
                <span className={styles.legendPill} style={{ background: '#9f1239', color: '#ffffff' }}>-3% พักแรง</span>
              </div>
            </div>
          </div>

          {normalizedRows.length > 0 && (
            <div className={styles.kpiStrip}>
              <div className={styles.kpiBox}>
                <span>ความกว้างตลาด (Breadth)</span>
                <strong style={{ color: breadth.adv >= breadth.dec ? '#6ee7b7' : '#fda4af' }}>
                  เขียว {breadth.adv} / แดง {breadth.dec} ตัว
                </strong>
              </div>
              {breadth.topGroup && (
                <div className={styles.kpiBox}>
                  <span>กลุ่มนำตลาดอันดับ 1</span>
                  <strong style={{ color: breadth.topGroup.avgPct >= 0 ? '#6ee7b7' : '#fbbf24' }}>
                    {breadth.topGroup.label} ({breadth.topGroup.avgPct >= 0 ? '+' : ''}{breadth.topGroup.avgPct.toFixed(2)}%)
                  </strong>
                </div>
              )}
              {breadth.topMover && (
                <div className={styles.kpiBox}>
                  <span>หุ้นเด่นประจำรอบ</span>
                  <strong style={{ color: '#7dd3fc' }}>
                    {breadth.topMover.symbol} {breadth.topMover.changePct != null ? `${breadth.topMover.changePct >= 0 ? '+' : ''}${breadth.topMover.changePct.toFixed(2)}%` : ''}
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
              <b>ทุกโซน ({normalizedRows.length})</b>
              <span style={{ color: '#38bdf8', fontWeight: 800, fontSize: '12px' }}>ALL</span>
            </div>
            <small style={{ color: '#94a3b8', fontSize: '11px' }}>แสดงแยกโซนทุกกลุ่ม</small>
          </button>

          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`${styles.sectorBtn} ${selectedGroup === g.id ? styles.sectorBtnActive : ''}`}
              onClick={() => setSelectedGroup(g.id)}
            >
              <div className={styles.sectorTop}>
                <b>{g.label}</b>
                <span style={{ color: g.avgPct >= 0 ? '#34d399' : '#fb7185', fontWeight: 800, fontSize: '12px' }}>
                  {g.avgPct >= 0 ? '+' : ''}{g.avgPct.toFixed(2)}%
                </span>
              </div>
              <small style={{ color: '#94a3b8', fontSize: '11px' }}>
                {g.count} ตัว · เขียว {g.adv}/{g.count}
              </small>
            </button>
          ))}
        </div>
      )}

      {visibleRows.length ? (
        viewMode === 'zones' && selectedGroup === 'all' ? (
          <div className={styles.zoneBoard}>
            {groups.map((group) => (
              <article key={group.id} className={styles.zoneCard}>
                <header className={styles.zoneCardHead}>
                  <div>
                    <strong>{group.label}</strong>
                    <small>{group.count} หลักทรัพย์ · เขียว {group.adv}/{group.count}</small>
                  </div>
                  <span
                    className={styles.zonePctPill}
                    data-positive={group.avgPct >= 0 ? 'true' : 'false'}
                  >
                    {group.avgPct >= 0 ? '+' : ''}{group.avgPct.toFixed(2)}%
                  </span>
                </header>
                <div className={styles.zoneTiles}>
                  {group.items.slice(0, 6).map((item, idx) => renderTile(item, idx === 0 && group.items.length >= 3))}
                </div>
                {group.items.length > 6 && (
                  <button
                    type="button"
                    className={styles.zoneMoreBtn}
                    onClick={() => setSelectedGroup(group.id)}
                  >
                    ดูครบทั้ง {group.items.length} ตัวในกลุ่มนี้ →
                  </button>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className={styles.tileGrid}>
            {visibleRows.slice(0, 48).map((item) => renderTile(item, false))}
          </div>
        )
      ) : (
        <div className={styles.emptyBox}>
          กำลังโหลดข้อมูลราคาจริงของตลาด{market === 'dr' ? ' DR80 ' : 'หุ้นไทย '}สำหรับสร้างผังสี Heatmap…
        </div>
      )}
    </section>
  );
}
