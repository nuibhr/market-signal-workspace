'use client';

import React, { useEffect, useMemo, useState } from 'react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { US_SECTOR_GROUPS } from '../../markets/us-sectors.mjs';
import { findThaiDrForUsSymbol } from './us-dr-map.mjs';
import styles from './us-sector-heatmap.module.css';

const ALL_HEATMAP_SYMBOLS = [...new Set(US_SECTOR_GROUPS.flatMap(g => g.symbols))];

function heatClass(changePercent) {
  if (!Number.isFinite(changePercent)) return styles.heatFlat;
  if (changePercent >= 3) return styles.heatStrongUp;
  if (changePercent >= 1) return styles.heatUp;
  if (changePercent > 0.05) return styles.heatMildUp;
  if (changePercent <= -3) return styles.heatStrongDown;
  if (changePercent <= -1) return styles.heatDown;
  if (changePercent < -0.05) return styles.heatMildDown;
  return styles.heatFlat;
}

export default function UsSectorHeatmap({
  existingRows = [],
  onSelectTile,
  onJumpToSectorScanner,
}) {
  const [quotesBySymbol, setQuotesBySymbol] = useState({});
  const [webullSectors, setWebullSectors] = useState([]);
  const [selectedSectorId, setSelectedSectorId] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    // Fetch live quotes in chunks of 25 from /api/us-watch (backed by Webull Production)
    const chunks = [];
    for (let i = 0; i < ALL_HEATMAP_SYMBOLS.length; i += 25) {
      chunks.push(ALL_HEATMAP_SYMBOLS.slice(i, i + 25));
    }

    Promise.all([
      ...chunks.map(chunk =>
        fetch(`/api/us-watch?symbols=${encodeURIComponent(chunk.join(','))}`, {
          cache: 'no-store',
          signal: controller.signal,
        })
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null)
      ),
      fetch('/api/us/intel?view=sectors', { cache: 'no-store', signal: controller.signal })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(results => {
        if (controller.signal.aborted) return;
        const sectorRes = results.pop();
        if (Array.isArray(sectorRes?.sectors)) {
          setWebullSectors(sectorRes.sectors.slice(0, 10));
        }
        const merged = {};
        for (const res of results) {
          if (!Array.isArray(res?.quotes)) continue;
          for (const q of res.quotes) {
            if (q?.symbol && Number.isFinite(q.price)) {
              merged[q.symbol] = q;
            }
          }
        }
        setQuotesBySymbol(merged);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const rowBySymbol = useMemo(() => {
    const map = {};
    for (const r of existingRows) {
      if (r?.symbol) map[r.symbol] = r;
    }
    return map;
  }, [existingRows]);

  const visibleGroups = useMemo(() => {
    return US_SECTOR_GROUPS.filter(g => selectedSectorId === 'all' || g.id === selectedSectorId);
  }, [selectedSectorId]);

  function handleTileClick(symbol, group) {
    const live = quotesBySymbol[symbol];
    const existing = rowBySymbol[symbol];
    const merged = {
      ...(existing || {}),
      ...(live || {}),
      symbol,
      sector: group.label,
      price: live?.price ?? existing?.price ?? null,
      changePercent: live?.changePercent ?? existing?.changePercent ?? null,
      entry: existing?.entry ?? live?.price ?? null,
      stopLoss: existing?.stopLoss ?? (live?.price ? Number((live.price * 0.94).toFixed(2)) : null),
      tp1: existing?.tp1 ?? (live?.price ? Number((live.price * 1.12).toFixed(2)) : null),
      tp2: existing?.tp2 ?? (live?.price ? Number((live.price * 1.18).toFixed(2)) : null),
      riskPercent: existing?.riskPercent ?? 6.0,
    };
    onSelectTile?.(merged);
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.headerPanel}>
        <div className={styles.topRow}>
          <div>
            <h3>🔥 US Sector Live Heatmap (พร้อมโลโก้ &amp; เชื่อมกลุ่มธุรกิจ)</h3>
            <p>
              ดูภาพรวมตลาดหุ้นสหรัฐฯ แบบสีเขียว-แดงเรียลไทม์ · คลิกที่ตัวหุ้นเพื่อเปิด X-Ray หรือคลิกชื่อกลุ่มเพื่อไปสแกนเจาะลึก
            </p>
          </div>
          <div className={styles.legendStrip}>
            <span className={styles.legendSwatch} style={{ background: '#991b1b' }}>≤ -3%</span>
            <span className={styles.legendSwatch} style={{ background: '#be123c' }}>-1%</span>
            <span className={styles.legendSwatch} style={{ background: '#334155' }}>0%</span>
            <span className={styles.legendSwatch} style={{ background: '#059669' }}>+1%</span>
            <span className={styles.legendSwatch} style={{ background: '#047857' }}>≥ +3%</span>
          </div>
        </div>

        {webullSectors.length > 0 && (
          <div className={styles.webullSectorsRibbon} aria-label="ภาพรวมกลุ่มอุตสาหกรรมสด">
            {webullSectors.map(sec => {
              const up = (sec.changePercent ?? 0) >= 0;
              return (
                <div key={sec.id} className={styles.webullSectorChip}>
                  <strong title={sec.name}>{sec.name}</strong>
                  <div className={styles.webullSectorMeta}>
                    <span style={{ color: up ? '#34d399' : '#fb7185', fontWeight: 800 }}>
                      {Number.isFinite(sec.changePercent) ? `${up ? '+' : ''}${sec.changePercent.toFixed(2)}%` : '—'}
                    </span>
                    <span style={{ color: '#94a3b8' }}>
                      <b style={{ color: '#34d399' }}>{sec.advanced}↑</b> / <b style={{ color: '#fb7185' }}>{sec.declined}↓</b>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className={styles.filterBar}>
          <div className={styles.sectorPills}>
            <button
              type="button"
              className={`${styles.sectorPill} ${selectedSectorId === 'all' ? styles.sectorPillActive : ''}`}
              onClick={() => setSelectedSectorId('all')}
            >
              🌐 ทุก Sector ({ALL_HEATMAP_SYMBOLS.length})
            </button>
            {US_SECTOR_GROUPS.map(g => (
              <button
                key={g.id}
                type="button"
                className={`${styles.sectorPill} ${selectedSectorId === g.id ? styles.sectorPillActive : ''}`}
                onClick={() => setSelectedSectorId(g.id)}
              >
                {g.shortLabel}
              </button>
            ))}
          </div>
          {loading && <span style={{ fontSize: '11.5px', color: '#38bdf8' }}>กำลังอัปเดตสี Heatmap สด…</span>}
        </div>
      </div>

      <div className={styles.heatmapGrid}>
        {visibleGroups.map(group => {
          const changes = group.symbols
            .map(s => quotesBySymbol[s]?.changePercent ?? rowBySymbol[s]?.changePercent)
            .filter(Number.isFinite);
          const avgChg = changes.length ? changes.reduce((a, b) => a + b, 0) / changes.length : null;
          const avgUp = (avgChg ?? 0) >= 0;

          return (
            <section key={group.id} className={styles.sectorBox} aria-label={group.label}>
              <div className={styles.sectorHeader}>
                <div className={styles.sectorTitleGroup}>
                  <h4>{group.label}</h4>
                  {avgChg !== null && (
                    <span
                      className={styles.sectorAvgPill}
                      style={{
                        background: avgUp ? 'rgba(16, 185, 129, 0.18)' : 'rgba(244, 63, 94, 0.18)',
                        color: avgUp ? '#34d399' : '#fb7185',
                      }}
                    >
                      เฉลี่ย {avgUp ? '+' : ''}{avgChg.toFixed(2)}%
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className={styles.sectorLinkBtn}
                  onClick={() => onJumpToSectorScanner?.(group.id)}
                >
                  สแกนกลุ่มนี้ใน Scanner →
                </button>
              </div>

              <div className={styles.tilesGrid}>
                {group.symbols.map((symbol, idx) => {
                  const q = quotesBySymbol[symbol] || rowBySymbol[symbol];
                  const price = q?.price;
                  const chg = q?.changePercent;
                  const dr = findThaiDrForUsSymbol(symbol);
                  const isLeader = idx < 2;

                  return (
                    <button
                      key={symbol}
                      type="button"
                      className={`${styles.tile} ${heatClass(chg)} ${isLeader ? styles.tileLarge : ''}`}
                      onClick={() => handleTileClick(symbol, group)}
                      title={`${symbol}${Number.isFinite(price) ? ` · $${price.toFixed(2)}` : ''}${Number.isFinite(chg) ? ` (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)` : ''}`}
                    >
                      <div className={styles.tileTop}>
                        <div className={styles.tileLogoWrap}>
                          <span className={styles.tileLogoScale}>
                            <InstrumentLogo asset={{ market: 'us', symbol }} />
                          </span>
                          <span className={styles.tileTicker}>{symbol}</span>
                        </div>
                        {dr && <span className={styles.tileDrTag}>DR</span>}
                      </div>
                      <div className={styles.tileBottom}>
                        <span className={styles.tileChange}>
                          {Number.isFinite(chg) ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%` : '—'}
                        </span>
                        <span className={styles.tilePrice}>
                          {Number.isFinite(price) ? `$${price.toFixed(2)}` : '…'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
