'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { US_STOCKS, US_ETFS } from '../../markets/catalog.mjs';
import { calcDrIndicativeThb, findThaiDrForUsSymbol } from './us-dr-map.mjs';
import styles from './us-compare-lab.module.css';

const COMPARE_COLORS = ['#22d3ee', '#a855f7', '#10b981', '#f59e0b'];

const PRESET_MATCHUPS = [
  { id: 'ai-chips', label: '🔥 AI & Chips', symbols: ['NVDA', 'AMD', 'AVGO', 'TSM'] },
  { id: 'mag7', label: '⚡ Mag 7 Giants', symbols: ['AAPL', 'MSFT', 'META', 'AMZN'] },
  { id: 'dr-popular', label: '🇹🇭 หุ้นแม่ DR80', symbols: ['NVDA', 'AAPL', 'TSLA', 'GOOGL'] },
  { id: 'etfs', label: '🌐 Index & Semi ETFs', symbols: ['SPY', 'QQQ', 'SMH', 'SOXX'] },
];

const AXES = [
  { key: 'momentum', label: 'Momentum (RS)', anchor: 'middle', dx: 0, dy: -6 },
  { key: 'health', label: 'Stage Health', anchor: 'start', dx: 8, dy: 0 },
  { key: 'range52w', label: '52W Strength', anchor: 'start', dx: 6, dy: 10 },
  { key: 'rr', label: 'R:R Plan', anchor: 'end', dx: -6, dy: 10 },
  { key: 'liquidity', label: 'Spread Quality', anchor: 'end', dx: -8, dy: 0 },
];

const fmt = (n, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : '—');

function computeDimensions(row) {
  const health = Number.isFinite(row.healthScore) ? Math.min(100, Math.max(10, row.healthScore)) : 50;
  const rs = Number.isFinite(row.rsRating) ? Math.min(100, Math.max(15, row.rsRating)) : 55;
  const low52 = Number.isFinite(row.fiftyTwoWeekLow) ? row.fiftyTwoWeekLow : null;
  const high52 = Number.isFinite(row.fiftyTwoWeekHigh) ? row.fiftyTwoWeekHigh : null;
  let range52w = 60;
  if (low52 && high52 && high52 > low52 && Number.isFinite(row.price)) {
    range52w = Math.round(Math.min(100, Math.max(5, ((row.price - low52) / (high52 - low52)) * 100)));
  } else if (Number.isFinite(row.proximityHigh)) {
    range52w = Math.round(Math.min(100, Math.max(5, 100 - row.proximityHigh)));
  }
  const riskPct = Number.isFinite(row.riskPercent) ? row.riskPercent : 6;
  const rr = Math.round(Math.min(100, Math.max(20, 110 - riskPct * 8)));
  const spread = Number.isFinite(row.spreadPercent) ? row.spreadPercent : 0.12;
  const liquidity = Math.round(Math.min(100, Math.max(25, 100 - spread * 120)));
  const composite = Math.round((health * 0.3) + (rs * 0.25) + (range52w * 0.2) + (rr * 0.15) + (liquidity * 0.1));
  return { momentum: rs, health, range52w, rr, liquidity, composite };
}

function RadarSvg({ rows, activeHighlight, onHighlight }) {
  const width = 390;
  const height = 315;
  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = 74;
  const levels = [25, 50, 75, 100];

  const pointAt = (axisIdx, pct) => {
    const angle = (-Math.PI / 2) + (axisIdx * (2 * Math.PI)) / AXES.length;
    const r = (pct / 100) * radius;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  return (
    <svg className={styles.radarSvg} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="กราฟเรดาร์เปรียบเทียบหุ้นสหรัฐฯ 5 มิติ">
      {levels.map(lv => {
        const pts = AXES.map((_, idx) => pointAt(idx, lv).join(',')).join(' ');
        return (
          <polygon
            key={lv}
            points={pts}
            fill="none"
            stroke="rgba(148, 163, 184, 0.18)"
            strokeWidth="1"
          />
        );
      })}
      {AXES.map((axis, idx) => {
        const [x2, y2] = pointAt(idx, 100);
        const [lx, ly] = pointAt(idx, 120);
        return (
          <g key={axis.key}>
            <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="rgba(148, 163, 184, 0.22)" strokeWidth="1" />
            <text
              x={lx + (axis.dx || 0)}
              y={ly + (axis.dy || 0)}
              textAnchor={axis.anchor || 'middle'}
              dominantBaseline="middle"
              fill="#cbd5e1"
              fontSize="10.5"
              fontWeight="700"
            >
              {axis.label}
            </text>
          </g>
        );
      })}
      {rows.map((row, idx) => {
        const color = COMPARE_COLORS[idx % COMPARE_COLORS.length];
        const dims = row._dims;
        const pts = AXES.map((a, aIdx) => pointAt(aIdx, dims[a.key]).join(',')).join(' ');
        const dimmed = activeHighlight && activeHighlight !== row.symbol;
        return (
          <polygon
            key={row.symbol}
            points={pts}
            fill={color}
            fillOpacity={dimmed ? 0.05 : 0.22}
            stroke={color}
            strokeWidth={activeHighlight === row.symbol ? 3 : 2}
            strokeOpacity={dimmed ? 0.35 : 0.95}
            style={{ cursor: 'pointer', transition: 'all 0.2s ease' }}
            onMouseEnter={() => onHighlight(row.symbol)}
            onMouseLeave={() => onHighlight(null)}
            onClick={() => onHighlight(activeHighlight === row.symbol ? null : row.symbol)}
          />
        );
      })}
    </svg>
  );
}

export default function UsCompareLab({
  initialSymbols,
  initialRows = [],
  liveFxRate = 34.5,
  onOpenSizing,
  onSelectChart,
  onOpenXray,
}) {
  const [symbols, setSymbols] = useState(
    Array.isArray(initialSymbols) && initialSymbols.length >= 2
      ? initialSymbols.slice(0, 4)
      : PRESET_MATCHUPS[0].symbols
  );
  const [inputSymbol, setInputSymbol] = useState('');
  const [rows, setRows] = useState(() => (Array.isArray(initialRows) ? initialRows : []));
  const [liveProvider, setLiveProvider] = useState(null);
  const [loading, setLoading] = useState(() => !(Array.isArray(initialRows) && initialRows.length > 0));
  const [highlightSymbol, setHighlightSymbol] = useState(null);

  useEffect(() => {
    if (Array.isArray(initialSymbols) && initialSymbols.length >= 2) {
      setSymbols(initialSymbols.slice(0, 4));
    }
  }, [initialSymbols]);

  useEffect(() => {
    if (!symbols.length) return undefined;
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/us/desk?view=compare&symbols=${encodeURIComponent(symbols.join(','))}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(r => r.json())
      .then(data => {
        if (controller.signal.aborted) return;
        setRows(Array.isArray(data?.rows) ? data.rows : []);
        setLiveProvider(data?.liveProvider || null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRows([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [symbols]);

  const enrichedRows = useMemo(
    () => rows.map(row => ({ ...row, _dims: computeDimensions(row) })),
    [rows]
  );

  const leaders = useMemo(() => {
    if (!enrichedRows.length) return null;
    const byComposite = [...enrichedRows].sort((a, b) => b._dims.composite - a._dims.composite)[0];
    const byTightRisk = [...enrichedRows]
      .filter(r => Number.isFinite(r.riskPercent))
      .sort((a, b) => a.riskPercent - b.riskPercent)[0];
    const byMomentum = [...enrichedRows]
      .filter(r => Number.isFinite(r.changePercent))
      .sort((a, b) => b.changePercent - a.changePercent)[0];
    return { byComposite, byTightRisk, byMomentum };
  }, [enrichedRows]);

  const catalogSuggestions = useMemo(
    () => [...US_STOCKS, ...US_ETFS].map(a => a.symbol),
    []
  );

  function handleAddSymbol(event) {
    event.preventDefault();
    const clean = inputSymbol.trim().toUpperCase();
    if (!clean || !/^[A-Z][A-Z0-9.-]{0,11}$/.test(clean)) return;
    if (symbols.includes(clean)) {
      setInputSymbol('');
      return;
    }
    const next = symbols.length >= 4 ? [...symbols.slice(1), clean] : [...symbols, clean];
    setSymbols(next);
    setInputSymbol('');
  }

  function removeSymbol(sym) {
    if (symbols.length <= 2) return;
    setSymbols(symbols.filter(s => s !== sym));
  }

  const activePreset = PRESET_MATCHUPS.find(
    p => p.symbols.length === symbols.length && p.symbols.every((s, idx) => s === symbols[idx])
  )?.id;

  const isWebullActive = liveProvider?.activePrimary === 'webull-prod' || enrichedRows.some(r => r.provider === 'webull');

  return (
    <div className={styles.wrap}>
      <div className={styles.topBar}>
        <div className={styles.headerRow}>
          <div className={styles.titleBlock}>
            <h3>
              <span>⚔️ US Head-to-Head &amp; DR80 Comparator</span>
            </h3>
            <p>
              เปรียบเทียบหุ้นสหรัฐฯ พร้อมกันสูงสุด 4 ตัว ทั้งความแกร่ง Stage 2, Bid/Ask Spread สด, Valuation และลิงก์หุ้น DR80 ในไทย
            </p>
          </div>
          <span className={styles.liveTag}>
            <span className={styles.liveDot} />
            {isWebullActive ? 'Nugaom Live Quote · Real-Time' : 'Live Market Feed'}
          </span>
        </div>

        <div className={styles.controlsRow}>
          <div className={styles.presetGroup}>
            {PRESET_MATCHUPS.map(preset => (
              <button
                key={preset.id}
                type="button"
                className={`${styles.presetBtn} ${activePreset === preset.id ? styles.presetBtnActive : ''}`}
                onClick={() => setSymbols(preset.symbols)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <form className={styles.addForm} onSubmit={handleAddSymbol}>
            <input
              list="us-compare-symbols"
              className={styles.addInput}
              placeholder="เพิ่มหุ้น เช่น PLTR"
              value={inputSymbol}
              onChange={e => setInputSymbol(e.target.value)}
            />
            <datalist id="us-compare-symbols">
              {catalogSuggestions.map(sym => <option key={sym} value={sym} />)}
            </datalist>
            <button type="submit" className={styles.addBtn} disabled={!inputSymbol.trim()}>
              + เทียบ
            </button>
          </form>
        </div>

        <div className={styles.activeChips}>
          {symbols.map((sym, idx) => (
            <div
              key={sym}
              className={styles.symbolChip}
              onMouseEnter={() => setHighlightSymbol(sym)}
              onMouseLeave={() => setHighlightSymbol(null)}
            >
              <span className={styles.chipColorDot} style={{ background: COMPARE_COLORS[idx % COMPARE_COLORS.length] }} />
              <span>{sym}</span>
              {symbols.length > 2 && (
                <button
                  type="button"
                  className={styles.chipRemove}
                  onClick={() => removeSymbol(sym)}
                  aria-label={`ลบ ${sym} ออกจากการเปรียบเทียบ`}
                >
                  <X size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {loading && !enrichedRows.length ? (
        <div className={styles.loadingNote}>กำลังดึงราคาสดและคำนวณคะแนนเปรียบเทียบ 5 มิติจากกระดาน…</div>
      ) : (
        <>
          <div className={styles.visualGrid}>
            <div className={styles.radarCard}>
              <div className={styles.sectionHeading}>
                <h4>5-Dimension Trader Radar</h4>
                <span>ชี้หรือคลิกเพื่อโฟกัสแต่ละหุ้น</span>
              </div>
              <div className={styles.radarWrap}>
                <RadarSvg
                  rows={enrichedRows}
                  activeHighlight={highlightSymbol}
                  onHighlight={setHighlightSymbol}
                />
                <div className={styles.radarLegend}>
                  {enrichedRows.map((row, idx) => (
                    <button
                      key={row.symbol}
                      type="button"
                      className={`${styles.legendPill} ${highlightSymbol === row.symbol ? styles.legendPillActive : ''}`}
                      onClick={() => setHighlightSymbol(highlightSymbol === row.symbol ? null : row.symbol)}
                    >
                      <span className={styles.chipColorDot} style={{ background: COMPARE_COLORS[idx % COMPARE_COLORS.length] }} />
                      <span>{row.symbol} ({row._dims.composite})</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className={styles.winnersCard}>
              <div className={styles.sectionHeading}>
                <h4>สรุปผู้ชนะแต่ละมิติ (Live Leader)</h4>
                <span>เรียงตามคะแนนรวม &amp; ความคุ้มเสี่ยง</span>
              </div>

              {leaders && (
                <div className={styles.winnersList}>
                  {leaders.byComposite && (
                    <div className={styles.winnerItem}>
                      <div className={styles.winnerTitle}>
                        <strong>🏆 คะแนนรวมแกร่งสุด (Composite Leader)</strong>
                        <small>Stage Health {leaders.byComposite.healthScore ?? '—'}/100 · RS {leaders.byComposite.rsRating ?? '—'}</small>
                      </div>
                      <span className={styles.winnerBadge}>{leaders.byComposite.symbol} · {leaders.byComposite._dims.composite}/100</span>
                    </div>
                  )}
                  {leaders.byTightRisk && (
                    <div className={styles.winnerItem}>
                      <div className={styles.winnerTitle}>
                        <strong>🛡️ ระยะ Stop Loss แคบสุด (Tightest Risk)</strong>
                        <small>คุมความเสี่ยงง่าย · SL ${fmt(leaders.byTightRisk.stopLoss)}</small>
                      </div>
                      <span className={styles.winnerBadge}>{leaders.byTightRisk.symbol} · -{fmt(leaders.byTightRisk.riskPercent, 1)}%</span>
                    </div>
                  )}
                  {leaders.byMomentum && (
                    <div className={styles.winnerItem}>
                      <div className={styles.winnerTitle}>
                        <strong>⚡ โมเมนตัมราคาสดเด่นสุด (Top Mover)</strong>
                        <small>ราคาปัจจุบัน ${fmt(leaders.byMomentum.price)}</small>
                      </div>
                      <span className={styles.winnerBadge}>
                        {leaders.byMomentum.symbol} · {leaders.byMomentum.changePercent >= 0 ? '+' : ''}{fmt(leaders.byMomentum.changePercent)}%
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className={styles.scoreBars}>
                {enrichedRows.map((row, idx) => (
                  <div key={row.symbol} className={styles.scoreBarRow}>
                    <b style={{ color: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}>{row.symbol}</b>
                    <div className={styles.scoreTrack}>
                      <div
                        className={styles.scoreFill}
                        style={{
                          width: `${row._dims.composite}%`,
                          background: COMPARE_COLORS[idx % COMPARE_COLORS.length],
                        }}
                      />
                    </div>
                    <b style={{ textAlign: 'right', color: '#f8fafc' }}>{row._dims.composite}</b>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.cardsGrid}>
            {enrichedRows.map((row, idx) => {
              const color = COMPARE_COLORS[idx % COMPARE_COLORS.length];
              const dr = findThaiDrForUsSymbol(row.symbol);
              const drFairThb = dr ? calcDrIndicativeThb(row.price, liveFxRate, dr.ratio) : null;
              const low52 = Number.isFinite(row.fiftyTwoWeekLow) ? row.fiftyTwoWeekLow : null;
              const high52 = Number.isFinite(row.fiftyTwoWeekHigh) ? row.fiftyTwoWeekHigh : null;
              const pin52 = low52 && high52 && high52 > low52 && Number.isFinite(row.price)
                ? Math.max(4, Math.min(96, ((row.price - low52) / (high52 - low52)) * 100))
                : 50;

              return (
                <article key={row.symbol} className={styles.compareCard} style={{ borderTopColor: color }}>
                  <div className={styles.cardTop}>
                    <div className={styles.cardIdentity}>
                      <InstrumentLogo asset={{ market: 'us', symbol: row.symbol }} />
                      <div>
                        <h5>{row.symbol}</h5>
                        <small title={row.name}>{row.name}</small>
                      </div>
                    </div>
                    <div className={styles.cardPriceBlock}>
                      <strong>${fmt(row.price)}</strong>
                      <span className={row.changePercent >= 0 ? styles.up : styles.down}>
                        {row.changePercent >= 0 ? '+' : ''}{fmt(row.changePercent)}%
                      </span>
                    </div>
                  </div>

                  <div className={styles.bookStrip}>
                    <span className={styles.bidText}>Bid ${fmt(row.bid)} {row.bidSize ? `×${row.bidSize}` : ''}</span>
                    <span className={styles.spreadBadge}>
                      {Number.isFinite(row.spreadPercent) ? `${row.spreadPercent.toFixed(2)}%` : 'Spread —'}
                    </span>
                    <span className={styles.askText}>Ask ${fmt(row.ask)} {row.askSize ? `×${row.askSize}` : ''}</span>
                  </div>

                  {low52 && high52 && (
                    <div className={styles.rangeBox}>
                      <div className={styles.rangeLabels}>
                        <span>52W Low ${fmt(low52)}</span>
                        <span>52W High ${fmt(high52)}</span>
                      </div>
                      <div className={styles.rangeTrack}>
                        <span className={styles.rangePin} style={{ left: `${pin52}%` }} />
                      </div>
                    </div>
                  )}

                  <div className={styles.metricsMini}>
                    <div className={styles.metricCell}>
                      <span>STAGE / HEALTH</span>
                      <b>Stage {row.stage ?? '—'} · {row.healthScore ?? '—'}/100</b>
                    </div>
                    <div className={styles.metricCell}>
                      <span>2R ENTRY / SL</span>
                      <b>${fmt(row.entry)} / ${fmt(row.stopLoss)}</b>
                    </div>
                    <div className={styles.metricCell}>
                      <span>P/E · P/B</span>
                      <b>{fmt(row.pe, 1)} · {fmt(row.pb, 1)}</b>
                    </div>
                    <div className={styles.metricCell}>
                      <span>YIELD · EPS</span>
                      <b>{Number.isFinite(row.dividendPercent) ? `${row.dividendPercent.toFixed(2)}%` : '—'} · {fmt(row.epsTtm, 2)}</b>
                    </div>
                  </div>

                  {dr && (
                    <a href={`/dr?symbol=${encodeURIComponent(dr.drSymbol)}`} className={styles.drBridgePill}>
                      <span>
                        🇹🇭 {dr.drSymbol}: {row.drBridge ? `฿${row.drBridge.drPriceThb.toFixed(2)}` : dr.label}
                      </span>
                      <span>
                        {row.drBridge
                          ? `Fair ฿${row.drBridge.fairValueThb.toFixed(2)} (${row.drBridge.diffPct >= 0 ? '+' : ''}${row.drBridge.diffPct.toFixed(2)}%) ↗`
                          : drFairThb
                            ? `≈ ฿${drFairThb.toFixed(2)} ↗`
                            : 'ดู DR ↗'}
                      </span>
                    </a>
                  )}

                  <div className={styles.cardActions}>
                    <button
                      type="button"
                      className={styles.btnPrimary}
                      onClick={() => onOpenSizing?.(row)}
                    >
                      📐 คำนวณไซส์ 2R
                    </button>
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={() => onOpenXray ? onOpenXray(row) : onSelectChart?.(row)}
                    >
                      🔎 X-Ray &amp; แผนเทรด
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
