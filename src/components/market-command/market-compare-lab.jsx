'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import styles from './market-compare-lab.module.css';

const THAI_PRESETS = [
  { id: 'thai-tech', label: '⚡ เทค & สื่อสาร', symbols: ['DELTA', 'ADVANC', 'TRUE', 'HANA'] },
  { id: 'thai-banks', label: '🏦 แบงก์ใหญ่ปันผล', symbols: ['KBANK', 'SCB', 'BBL', 'KTB'] },
  { id: 'thai-energy', label: '⛽ พลังงาน & ไฟฟ้า', symbols: ['PTT', 'PTTEP', 'GULF', 'TOP'] },
  { id: 'thai-retail', label: '🏥 รพ. & ค้าปลีก', symbols: ['CPALL', 'BDMS', 'AOT', 'BH'] },
];

const DR_PRESETS = [
  { id: 'dr-ai', label: '🤖 AI Chips & Tech DR', symbols: ['NVDA80', 'AMD80', 'AVGO80', 'MSFT80'] },
  { id: 'dr-mag', label: '🗽 Big Tech Mag DR', symbols: ['AAPL80', 'META80', 'AMZN80', 'GOOG80'] },
  { id: 'dr-china', label: '🐉 China / HK DR', symbols: ['BABA80', 'TENCENT80', 'BYDCOM80', 'XIAOMI80'] },
  { id: 'dr-global', label: '🌏 Japan & Consumer DR', symbols: ['ASML01', 'SONY80', 'TOYOTA80', 'KO80'] },
];

const COLORS = ['#38bdf8', '#c084fc', '#34d399', '#fbbf24'];
const fmt = (v, d = 2) => (Number.isFinite(v) ? Number(v).toFixed(d) : '—');

function computePeerDimensions(row, market) {
  if (market === 'dr') {
    const score = Number.isFinite(row.scored?.totalScore) ? Math.round((row.scored.totalScore / 16) * 100) : 55;
    const spreadScore = row.bridge?.diffPct != null ? Math.round(Math.min(100, Math.max(20, 75 - row.bridge.diffPct * 8))) : 55;
    const momo = Number.isFinite(row.changePct) ? Math.round(Math.min(100, Math.max(15, 55 + row.changePct * 7))) : 50;
    const rr = Number.isFinite(row.scored?.riskReward) ? Math.round(Math.min(100, Math.max(20, row.scored.riskReward * 32))) : 60;
    const composite = Math.round(score * 0.4 + spreadScore * 0.25 + momo * 0.2 + rr * 0.15);
    return { score, spreadScore, momo, rr, composite };
  }
  const health = Number.isFinite(row.score) ? Math.round((row.score / 8) * 100) : 50;
  const rs = Number.isFinite(row.rs?.excessReturnPercent) ? Math.round(Math.min(100, Math.max(15, 55 + row.rs.excessReturnPercent * 2.5))) : 50;
  const vol = Number.isFinite(row.rvol) ? Math.round(Math.min(100, Math.max(20, row.rvol * 35))) : 50;
  const yieldScore = Number.isFinite(row.dividendPercent) ? Math.round(Math.min(100, Math.max(15, row.dividendPercent * 14))) : 45;
  const composite = Math.round(health * 0.35 + rs * 0.3 + vol * 0.2 + yieldScore * 0.15);
  return { health, rs, vol, yieldScore, composite };
}

export default function MarketCompareLab({
  market = 'thai',
  seedRows = [],
  initialSymbols = null,
  onOpenXray,
  onSelectSizing,
  onSelectChart,
}) {
  const presets = market === 'dr' ? DR_PRESETS : THAI_PRESETS;
  const [symbols, setSymbols] = useState(initialSymbols || presets[0].symbols);
  const [customInput, setCustomInput] = useState('');
  const [remoteRows, setRemoteRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (Array.isArray(initialSymbols) && initialSymbols.length > 0) {
      setSymbols(initialSymbols.slice(0, 4));
    }
  }, [initialSymbols]);

  const seedMap = useMemo(() => {
    const m = new Map();
    for (const r of seedRows || []) {
      if (r?.symbol) m.set(r.symbol.toUpperCase(), r);
    }
    return m;
  }, [seedRows]);

  useEffect(() => {
    if (!symbols.length) {
      setRemoteRows([]);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/stock-doctor?symbols=${encodeURIComponent(symbols.join(','))}&market=${market}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (!controller.signal.aborted && Array.isArray(j?.rows)) {
          setRemoteRows(j.rows);
        }
      })
      .catch(() => null)
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [symbols, market]);

  const rows = useMemo(() => {
    const remMap = new Map(remoteRows.map(r => [String(r.symbol).toUpperCase(), r]));
    return symbols.map((sym) => {
      const seed = seedMap.get(sym) || {};
      const rem = remMap.get(sym) || {};
      const price = rem.price ?? seed.currentDrPrice ?? seed.price ?? null;
      const changePct = rem.changePercent ?? seed.changePct ?? seed.changePercent ?? null;
      const merged = {
        ...seed,
        ...rem,
        symbol: sym,
        price,
        changePct,
      };
      return { ...merged, _dims: computePeerDimensions(merged, market) };
    });
  }, [symbols, remoteRows, seedMap, market]);

  const bestRow = useMemo(() => {
    return [...rows].sort((a, b) => (b._dims?.composite ?? 0) - (a._dims?.composite ?? 0))[0] || null;
  }, [rows]);

  function addSymbol(e) {
    e.preventDefault();
    const clean = customInput.trim().toUpperCase();
    if (!clean) return;
    if (!symbols.includes(clean)) {
      setSymbols(prev => [...prev.slice(0, 3), clean]);
    }
    setCustomInput('');
  }

  return (
    <section id={market === 'dr' ? 'dr-compare' : 'section-compare'} className={styles.wrap} aria-label="เทียบหุ้นเชิงลึกและ Arbitrage">
      <div className={styles.header}>
        <div>
          <h2>
            {market === 'dr'
              ? '⚔️ DR80 vs หุ้นแม่ Compare · เปรียบเทียบคะแนน & แต้มต่อ Arbitrage'
              : '⚔️ Thai Peer Compare & Dividend Radar · เทียบหุ้น SET 4 ตัวชนกัน'}
          </h2>
          <p>
            วางหุ้นเทียบข้างกันได้สูงสุด 4 ตัวในหน้าจอเดียว เห็นทั้งราคาจริง คะแนนเทคนิค และเปิด X-Ray / วางไม้ได้ทันที
          </p>
        </div>

        <form className={styles.addForm} onSubmit={addSymbol}>
          <input
            value={customInput}
            onChange={e => setCustomInput(e.target.value)}
            placeholder={market === 'dr' ? 'เพิ่ม DR เช่น TSLA80' : 'เพิ่มหุ้นไทย เช่น BDMS'}
            className={styles.input}
          />
          <button type="submit" className={styles.btn}>+ เพิ่มเทียบ</button>
        </form>
      </div>

      <div className={styles.presets}>
        {presets.map(p => (
          <button
            key={p.id}
            type="button"
            className={`${styles.presetBtn} ${symbols.join(',') === p.symbols.join(',') ? styles.presetActive : ''}`}
            onClick={() => setSymbols(p.symbols)}
          >
            {p.label}
          </button>
        ))}
        {loading && <span className={styles.loadingTag}>กำลังดึงราคาล่าสุด…</span>}
      </div>

      {bestRow && (
        <div className={styles.verdictStrip}>
          <span>🏆 ตัวที่โดดเด่นที่สุดในกลุ่มนี้:</span>
          <b>{bestRow.symbol}</b>
          <span>คะแนนรวม {bestRow._dims.composite}/100</span>
          {market === 'dr' && bestRow.bridge?.diffPct != null && (
            <span style={{ color: bestRow.bridge.diffPct < 0 ? '#34d399' : '#fbbf24' }}>
              (Spread {bestRow.bridge.diffPct > 0 ? '+' : ''}{bestRow.bridge.diffPct.toFixed(2)}%)
            </span>
          )}
        </div>
      )}

      <div className={styles.cardsGrid}>
        {rows.map((row, idx) => {
          const color = COLORS[idx % COLORS.length];
          const chg = Number(row.changePct);
          return (
            <article key={row.symbol} className={styles.card} style={{ '--card-color': color }}>
              <div className={styles.cardTop}>
                <div className={styles.ident}>
                  <InstrumentLogo asset={{ market, symbol: row.symbol }} />
                  <div>
                    <strong>{row.symbol}</strong>
                    <small>{row.name || row.symbol}</small>
                  </div>
                </div>
                {symbols.length > 2 && (
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => setSymbols(prev => prev.filter(s => s !== row.symbol))}
                    title={`นำ ${row.symbol} ออกจากการเทียบ`}
                    aria-label={`ลบ ${row.symbol} ออกจากการเปรียบเทียบ`}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className={styles.priceRow}>
                <b>฿{fmt(row.price)}</b>
                <span style={{ color: chg >= 0 ? '#34d399' : '#fb7185' }}>
                  {Number.isFinite(chg) ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%` : '—'}
                </span>
              </div>

              <div className={styles.scoreBarTrack} aria-label={`คะแนนความแข็งแกร่ง ${row._dims.composite}/100`}>
                <div
                  className={styles.scoreBarFill}
                  style={{
                    width: `${Math.max(8, Math.min(100, row._dims.composite || 0))}%`,
                    background: `linear-gradient(90deg, ${color}, #38bdf8)`,
                  }}
                />
              </div>

              {market === 'dr' && row.bridge && (
                <div className={styles.drPill}>
                  <span>หุ้นแม่ {fmt(row.underlyingUsd)} {row.currency || 'USD'}</span>
                  <b>Fair ฿{fmt(row.bridge.fairPriceThb)} ({row.bridge.diffPct > 0 ? '+' : ''}{row.bridge.diffPct.toFixed(2)}%)</b>
                </div>
              )}

              <div className={styles.metrics}>
                <div><span>คะแนนรวม</span><b>{row._dims.composite}/100</b></div>
                {market === 'dr' ? (
                  <>
                    <div><span>Confluence</span><b>{row.scored?.totalScore ?? '—'}/16</b></div>
                    <div><span>R:R เป้า 2R</span><b>{row.scored?.riskReward ? `1:${row.scored.riskReward.toFixed(1)}` : '—'}</b></div>
                  </>
                ) : (
                  <>
                    <div><span>Stage / Template</span><b>S{row.stage ?? '—'} · {row.score ?? '—'}/8</b></div>
                    <div><span>P/E · ปันผล</span><b>{fmt(row.pe, 1)}x · {fmt(row.dividendPercent)}%</b></div>
                  </>
                )}
              </div>

              <div className={styles.cardActions}>
                {onOpenXray && (
                  <button type="button" className={`${styles.actionBtn} ${styles.actionXray}`} onClick={() => onOpenXray(row)}>
                    🔎 X-Ray
                  </button>
                )}
                {onSelectSizing && (
                  <button type="button" className={styles.actionBtn} onClick={() => onSelectSizing(row)}>
                    🎒 วางไม้ 2R
                  </button>
                )}
                {onSelectChart && (
                  <button type="button" className={styles.actionPrimary} onClick={() => onSelectChart({ id: market, market, symbol: row.symbol, name: row.name })}>
                    📈 กราฟ
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
