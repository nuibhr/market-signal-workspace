'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, FilePlus2, GitCompareArrows } from 'lucide-react';
import { calculateResearchScore } from '../../research-studio/scoring-engine.mjs';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import { InteractiveBarChart, NormalizedLineChart, ScoreRadarChart, SimpleScatterPlot } from './svg-charts.jsx';
import styles from './research-studio.module.css';

const PEER_COLORS = ['#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4'];

const PRESETS = [
  { label: 'US Tech (NVDA/AAPL/MSFT/GOOGL)', ids: ['NASDAQ:NVDA', 'NASDAQ:AAPL', 'NASDAQ:MSFT', 'NASDAQ:GOOGL'] },
  { label: 'SET Leaders (ADVANC/PTT/DELTA/KBANK)', ids: ['SET:ADVANC', 'SET:PTT', 'SET:DELTA', 'SET:KBANK'] },
  { label: 'Global (NVDA/TSM/0700/7203)', ids: ['NASDAQ:NVDA', 'NYSE:TSM', 'HKEX:0700', 'TSE:7203'] },
];

export default function PeerComparisonTab({
  allInstruments,
  selectedInstrument,
  peerIds,
  onPeerIdsChange,
  currencyMode,
  fxRates,
  uiLang = 'th',
  onInsertComparison,
}) {
  const pCopy = getStudioCopy(uiLang).peers;
  const [returnCurrency, setReturnCurrency] = useState(currencyMode);

  const selectedPeers = useMemo(() => {
    const ids = Array.from(new Set([selectedInstrument.id, ...peerIds])).slice(0, 6);
    return ids.map((id) => allInstruments.find((i) => i.id === id)).filter(Boolean);
  }, [allInstruments, selectedInstrument.id, peerIds]);

  const distinctSectors = useMemo(() => new Set(selectedPeers.map((p) => p.sectorModel)), [selectedPeers]);

  const peerRows = useMemo(
    () =>
      selectedPeers.map((inst, idx) => {
        const sc = calculateResearchScore(inst);
        return {
          inst,
          color: PEER_COLORS[idx % PEER_COLORS.length],
          score: sc,
          return1Y: inst.performance?.['1Y'] ?? inst.performance?.['1D'] ?? null,
        };
      }),
    [selectedPeers]
  );

  function togglePeer(id) {
    if (id === selectedInstrument.id) return;
    if (peerIds.includes(id)) {
      onPeerIdsChange(peerIds.filter((x) => x !== id));
    } else if (selectedPeers.length < 6) {
      onPeerIdsChange([...peerIds, id]);
    }
  }

  const normalizedSeries = useMemo(
    () =>
      peerRows.map((row) => {
        const arr = row.inst.sparkline?.length >= 2 ? row.inst.sparkline : [row.inst.quote.prevClose || row.inst.quote.price, row.inst.quote.price];
        const base = arr[0] || 1;
        return {
          id: row.inst.id,
          label: row.inst.symbol,
          color: row.color,
          points: arr.map((v, idx) => ({ x: idx, y: (v / base) * 100 })),
        };
      }),
    [peerRows]
  );

  const scatterPoints = useMemo(
    () =>
      peerRows
        .filter((r) => r.inst.metrics?.forwardPe != null && r.inst.metrics?.roe != null)
        .map((r) => ({
          label: r.inst.symbol,
          x: r.inst.metrics.forwardPe,
          y: r.inst.metrics.roe,
          color: r.color,
        })),
    [peerRows]
  );

  const barData = useMemo(
    () =>
      peerRows.map((r) => ({
        period: r.inst.symbol,
        roe: r.inst.metrics?.roe ?? 0,
        revGrowth: r.inst.metrics?.revenueGrowth ?? 0,
        score: r.score.overallScore,
      })),
    [peerRows]
  );

  const fmtCap = (inst) => {
    const raw = inst.metrics?.marketCap;
    if (raw == null) return 'N/A';
    const rate = returnCurrency === 'THB' ? (fxRates?.[inst.currency] ?? 1) : 1;
    const val = raw * rate;
    const sym = returnCurrency === 'THB' ? '฿' : inst.currency === 'USD' ? '$' : inst.currency === 'THB' ? '฿' : inst.currency === 'HKD' ? 'HK$' : '¥';
    if (val >= 1e12) return `${sym}${(val / 1e12).toFixed(2)}T`;
    return `${sym}${(val / 1e9).toFixed(1)}B`;
  };

  return (
    <>
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>
              <GitCompareArrows size={15} color="var(--rs-primary)" /> {pCopy.title}
            </h3>
            <span className={styles.cardSubtitle}>{pCopy.subtitle}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className={styles.segmented}>
              <button type="button" className={`${styles.segItem} ${returnCurrency === 'LOCAL' ? styles.segItemActive : ''}`} onClick={() => setReturnCurrency('LOCAL')}>{pCopy.localFx}</button>
              <button type="button" className={`${styles.segItem} ${returnCurrency === 'THB' ? styles.segItemActive : ''}`} onClick={() => setReturnCurrency('THB')}>{pCopy.thbFx}</button>
            </div>
            <button type="button" className={styles.btnPrimary} onClick={() => onInsertComparison(peerRows)}>
              <FilePlus2 size={13} /> {pCopy.insertBtn}
            </button>
          </div>
        </div>

        <div className={styles.chipRow} style={{ marginBottom: 8 }}>
          {PRESETS.map((p) => (
            <button key={p.label} type="button" className={styles.chip} onClick={() => onPeerIdsChange(p.ids.filter((id) => id !== selectedInstrument.id))}>
              {p.label}
            </button>
          ))}
        </div>

        <div className={styles.chipRow} style={{ marginBottom: 10 }}>
          {allInstruments.slice(0, 18).map((inst) => {
            const active = selectedPeers.some((p) => p.id === inst.id);
            const isPrimary = inst.id === selectedInstrument.id;
            return (
              <button
                key={inst.id}
                type="button"
                className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                onClick={() => togglePeer(inst.id)}
                disabled={isPrimary}
              >
                {inst.symbol} ({inst.exchange}){isPrimary ? (uiLang === 'th' ? ' · หลัก' : ' · Primary') : ''}
              </button>
            );
          })}
        </div>

        {distinctSectors.size > 1 && (
          <div className={styles.noticeBox} style={{ marginBottom: 12, borderColor: 'rgba(217,119,6,0.35)', background: 'var(--rs-warning-soft)', color: 'var(--rs-warning)', display: 'flex', gap: 7, alignItems: 'center' }}>
            <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            <span>{pCopy.mismatchWarn}</span>
          </div>
        )}

        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.num}`}>
            <thead>
              <tr>
                <th>{uiLang === 'th' ? 'หุ้น' : 'Symbol'}</th>
                <th>{uiLang === 'th' ? 'ตลาด' : 'Exchange'}</th>
                <th className={styles.textRight}>{uiLang === 'th' ? 'มูลค่าตลาด' : 'Market Cap'}</th>
                <th className={styles.textRight}>P/E</th>
                <th className={styles.textRight}>Fwd P/E</th>
                <th className={styles.textRight}>P/BV</th>
                <th className={styles.textRight}>EV/EBITDA</th>
                <th className={styles.textRight}>ROE%</th>
                <th className={styles.textRight}>{uiLang === 'th' ? 'ปันผล%' : 'Div%'}</th>
                <th className={styles.textRight}>{uiLang === 'th' ? 'เปลี่ยนแปลง' : 'Change'}</th>
                <th className={styles.textRight}>{uiLang === 'th' ? 'คะแนน' : 'Score'}</th>
              </tr>
            </thead>
            <tbody>
              {peerRows.map(({ inst, color, score }) => (
                <tr key={inst.id}>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 99, background: color }} />
                      {inst.symbol}
                    </span>
                  </td>
                  <td>{inst.exchange}</td>
                  <td className={styles.textRight}>{fmtCap(inst)}</td>
                  <td className={styles.textRight}>{inst.metrics?.pe ?? 'N/A'}</td>
                  <td className={styles.textRight}>{inst.metrics?.forwardPe ?? 'N/A'}</td>
                  <td className={styles.textRight}>{inst.metrics?.pbv ?? 'N/A'}</td>
                  <td className={styles.textRight}>{inst.metrics?.evEbitda ?? 'N/A'}</td>
                  <td className={styles.textRight}>{inst.metrics?.roe != null ? `${inst.metrics.roe}%` : 'N/A'}</td>
                  <td className={styles.textRight}>{inst.metrics?.dividendYield != null ? `${inst.metrics.dividendYield}%` : 'N/A'}</td>
                  <td className={styles.textRight} style={{ color: inst.quote.changePct >= 0 ? 'var(--rs-positive)' : 'var(--rs-negative)', fontWeight: 700 }}>
                    {inst.quote.changePct >= 0 ? '+' : ''}{inst.quote.changePct.toFixed(2)}%
                  </td>
                  <td className={styles.textRight}><strong>{score.overallScore}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={styles.grid2}>
        <div className={styles.card}>
          <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{pCopy.normTitle}</h3></div>
          <NormalizedLineChart series={normalizedSeries} />
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{pCopy.radarTitle}</h3></div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', flexWrap: 'wrap', gap: 10 }}>
            <ScoreRadarChart
              pillars={peerRows[0]?.score.pillars || []}
              size={200}
              comparisonSeries={peerRows.map((r) => ({
                label: r.inst.symbol,
                scores: r.score.pillars.map((p) => p.score),
                stroke: r.color,
                fill: `${r.color}18`,
              }))}
            />
            <div style={{ display: 'grid', gap: 5, fontSize: 12 }}>
              {peerRows.map((r) => (
                <div key={r.inst.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: r.color }} />
                  <strong>{r.inst.symbol}</strong>
                  <span className={styles.num} style={{ color: 'var(--rs-text-subtle)' }}>({r.score.overallScore}/100)</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{pCopy.barTitle}</h3></div>
          <InteractiveBarChart
            data={barData}
            series={[
              { key: 'roe', label: 'ROE %', color: '#2563EB' },
              { key: 'revGrowth', label: uiLang === 'th' ? 'รายได้โต %' : 'Rev Growth %', color: '#10B981' },
              { key: 'score', label: uiLang === 'th' ? 'คะแนน' : 'Score', color: '#F59E0B' },
            ]}
          />
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{pCopy.scatterTitle}</h3></div>
          {scatterPoints.length ? (
            <SimpleScatterPlot points={scatterPoints} xLabel="Forward P/E (x)" yLabel="ROE (%)" />
          ) : (
            <div className={styles.noticeBox}>{uiLang === 'th' ? 'คลิกเลือกหุ้นแต่ละตัวเพื่อโหลด ROE และ Forward P/E จริงครบถ้วน' : 'Select instruments to hydrate full Forward P/E & ROE metrics'}</div>
          )}
        </div>
      </div>
    </>
  );
}
