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
  if (n >= 0.6) return 'linear-gradient(145deg, rgba(16, 185, 129, 0.45), rgba(6, 78, 59, 0.72))';
  if (n > 0) return 'linear-gradient(145deg, rgba(16, 185, 129, 0.25), rgba(15, 23, 42, 0.88))';
  if (n <= -3.0) return 'linear-gradient(145deg, #9f1239, #881337)';
  if (n <= -0.6) return 'linear-gradient(145deg, rgba(244, 63, 94, 0.42), rgba(136, 19, 55, 0.68))';
  if (n < 0) return 'linear-gradient(145deg, rgba(244, 63, 94, 0.22), rgba(15, 23, 42, 0.88))';
  return 'linear-gradient(145deg, rgba(51, 65, 85, 0.62), rgba(15, 23, 42, 0.9))';
}

export default function MarketSectorHeatmap({
  market = 'thai',
  rows = [],
  onOpenXray,
  onSelectChart,
}) {
  const [selectedGroup, setSelectedGroup] = useState('all');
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
      };
      g.count += 1;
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
      }))
      .sort((a, b) => b.avgPct - a.avgPct || b.count - a.count);
  }, [normalizedRows]);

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

  return (
    <section id={market === 'dr' ? 'dr-heatmap' : 'section-heatmap'} className={styles.wrap} aria-label="แผนที่ความร้อน Sector Heatmap">
      <div className={styles.headCard}>
        <div>
          <h2>
            {market === 'dr'
              ? '🔥 Global DR Heatmap · ผังสีหุ้นโลกตามภูมิภาค & ธีมการลงทุน'
              : '🔥 SET Sector Heatmap · ผังสีกลุ่มอุตสาหกรรมหุ้นไทย'}
          </h2>
          <p>
            เห็นทันทีว่ากลุ่มไหนกำลังเขียวแข็งกว่าตลาด หรือย่อตัวแรง · คลิกกลุ่มเพื่อกรอง หรือกดที่หุ้นเพื่อเปิด X-Ray &amp; แผน 2R ทันที
          </p>
        </div>
        <div className={styles.legend}>
          <span className={styles.legendPill} style={{ background: '#059669', color: '#ffffff' }}>+3% นำตลาด</span>
          <span className={styles.legendPill} style={{ background: 'rgba(16,185,129,0.28)', color: '#6ee7b7' }}>บวก</span>
          <span className={styles.legendPill} style={{ background: 'rgba(244,63,94,0.28)', color: '#fda4af' }}>ย่อ</span>
          <span className={styles.legendPill} style={{ background: '#9f1239', color: '#ffffff' }}>-3% พักแรง</span>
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
              <b>ทั้งหมด ({normalizedRows.length})</b>
              <span style={{ color: '#38bdf8', fontWeight: 800, fontSize: '12px' }}>ALL</span>
            </div>
            <small style={{ color: '#94a3b8', fontSize: '11px' }}>ทุกกลุ่มที่มีราคาล่าสุด</small>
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
                {g.count} ตัว · บวก {g.adv}/{g.count}
              </small>
            </button>
          ))}
        </div>
      )}

      {visibleRows.length ? (
        <div className={styles.tileGrid}>
          {visibleRows.slice(0, 48).map((item) => {
            const diffPct = item.bridge?.diffPct;
            return (
              <button
                key={item.symbol}
                type="button"
                className={styles.tile}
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
                  <span>{item.groupLabel}</span>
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
                  <span>🔎 X-Ray</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className={styles.emptyBox}>
          กำลังโหลดข้อมูลราคาจริงของตลาด{market === 'dr' ? ' DR80 ' : 'หุ้นไทย '}สำหรับสร้างผังสี Heatmap…
        </div>
      )}
    </section>
  );
}
