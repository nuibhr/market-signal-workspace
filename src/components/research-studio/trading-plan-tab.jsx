'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, FilePlus2, FlaskConical, ShieldCheck } from 'lucide-react';
import { TRADING_STRATEGIES, runStrategyBacktest } from '../../research-studio/trading-plan-engine.mjs';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import styles from './research-studio.module.css';

export default function TradingPlanTab({
  instrument,
  bars,
  planInputs,
  planResult,
  uiLang = 'th',
  onPlanInputChange,
  onApplyQuickRR,
  onInsertPlanToPaper,
}) {
  const pCopy = getStudioCopy(uiLang).plan;
  const [btStrategy, setBtStrategy] = useState('EMA Trend');
  const [btSlPct, setBtSlPct] = useState(5);
  const [btTpPct, setBtTpPct] = useState(12);

  const backtest = useMemo(
    () =>
      runStrategyBacktest(bars, {
        strategy: btStrategy,
        feePct: planInputs.feePct,
        slippagePct: planInputs.slippagePct,
        initialCapital: planInputs.portfolioSize,
        stopLossPct: btSlPct,
        takeProfitPct: btTpPct,
      }),
    [bars, btStrategy, planInputs.feePct, planInputs.slippagePct, planInputs.portfolioSize, btSlPct, btTpPct]
  );

  const cur = instrument.currency;

  const equitySvg = useMemo(() => {
    if (!backtest.ready || !backtest.equityCurve.length) return null;
    const pts = backtest.equityCurve;
    const vals = pts.map((p) => p.equity);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const W = 540;
    const H = 150;
    const path = pts
      .map((p, i) => {
        const x = 10 + (i / Math.max(pts.length - 1, 1)) * (W - 20);
        const y = H - 14 - ((p.equity - min) / span) * (H - 28);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const oosIdx = pts.findIndex((p) => p.outOfSample);
    const splitX = oosIdx > 0 ? 10 + (oosIdx / Math.max(pts.length - 1, 1)) * (W - 20) : W * 0.7;
    return { path, splitX, W, H };
  }, [backtest]);

  return (
    <>
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>
              <ShieldCheck size={15} color="var(--rs-primary)" /> {pCopy.title}
            </h3>
            <span className={styles.cardSubtitle}>
              Board Lot: {instrument.boardLot} · Short: {instrument.shortable ? (uiLang === 'th' ? 'รองรับ' : 'Yes') : (uiLang === 'th' ? 'ไม่รองรับ' : 'No')} · {pCopy.subtitle}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className={styles.btn} onClick={() => onApplyQuickRR(2)}>{uiLang === 'th' ? 'ตั้งเป้า 1:2R' : 'Preset 1:2R'}</button>
            <button type="button" className={styles.btn} onClick={() => onApplyQuickRR(3)}>{uiLang === 'th' ? 'ตั้งเป้า 1:3R' : 'Preset 1:3R'}</button>
            <button type="button" className={styles.btnPrimary} disabled={!planResult.valid} onClick={onInsertPlanToPaper}>
              <FilePlus2 size={13} /> {pCopy.insertBtn}
            </button>
          </div>
        </div>

        <div className={styles.grid2}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div className={styles.segmented}>
                {['Long', 'Short'].map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    disabled={dir === 'Short' && !instrument.shortable}
                    className={`${styles.segItem} ${planInputs.direction === dir ? styles.segItemActive : ''}`}
                    onClick={() => onPlanInputChange('direction', dir)}
                  >
                    {dir}
                  </button>
                ))}
              </div>
              <select className={styles.selectInput} style={{ flex: 1 }} value={planInputs.strategy} onChange={(e) => onPlanInputChange('strategy', e.target.value)}>
                {TRADING_STRATEGIES.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>

            <div className={styles.grid2}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{pCopy.entry} ({cur})</label>
                <input type="number" step="0.05" className={`${styles.input} ${styles.num}`} value={planInputs.entry} onChange={(e) => onPlanInputChange('entry', Number(e.target.value))} />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{pCopy.sl} ({cur})</label>
                <input type="number" step="0.05" className={`${styles.input} ${styles.num}`} value={planInputs.stopLoss} onChange={(e) => onPlanInputChange('stopLoss', Number(e.target.value))} />
              </div>
            </div>

            <div className={styles.grid3}>
              <div className={styles.fieldGroup}><label className={styles.fieldLabel}>TP 1 ({cur})</label><input type="number" step="0.05" className={`${styles.input} ${styles.num}`} value={planInputs.tp1} onChange={(e) => onPlanInputChange('tp1', Number(e.target.value))} /></div>
              <div className={styles.fieldGroup}><label className={styles.fieldLabel}>TP 2 ({cur})</label><input type="number" step="0.05" className={`${styles.input} ${styles.num}`} value={planInputs.tp2} onChange={(e) => onPlanInputChange('tp2', Number(e.target.value))} /></div>
              <div className={styles.fieldGroup}><label className={styles.fieldLabel}>TP 3 ({cur})</label><input type="number" step="0.05" className={`${styles.input} ${styles.num}`} value={planInputs.tp3} onChange={(e) => onPlanInputChange('tp3', Number(e.target.value))} /></div>
            </div>

            <div className={styles.grid2}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{pCopy.portfolio}</label>
                <input type="number" step="10000" className={`${styles.input} ${styles.num}`} value={planInputs.portfolioSize} onChange={(e) => onPlanInputChange('portfolioSize', Number(e.target.value))} />
              </div>
              <div className={styles.fieldGroup}>
                <div className={styles.fieldLabel}><span>{pCopy.riskPerTrade}</span><strong className={styles.num}>{planInputs.riskPct}%</strong></div>
                <input type="range" min="0.25" max="5" step="0.25" className={styles.range} value={planInputs.riskPct} onChange={(e) => onPlanInputChange('riskPct', Number(e.target.value))} />
              </div>
            </div>

            <div className={styles.grid2}>
              <div className={styles.fieldGroup}><label className={styles.fieldLabel}>{pCopy.fee}</label><input type="number" step="0.01" className={`${styles.input} ${styles.num}`} value={planInputs.feePct} onChange={(e) => onPlanInputChange('feePct', Number(e.target.value))} /></div>
              <div className={styles.fieldGroup}><label className={styles.fieldLabel}>{pCopy.slippage}</label><input type="number" step="0.05" className={`${styles.input} ${styles.num}`} value={planInputs.slippagePct} onChange={(e) => onPlanInputChange('slippagePct', Number(e.target.value))} /></div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(planResult.warnings || []).map((w, i) => (
              <div key={i} className={styles.noticeBox} style={{ borderColor: 'rgba(217,119,6,0.35)', background: 'var(--rs-warning-soft)', color: 'var(--rs-warning)', display: 'flex', gap: 6 }}>
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{w}</span>
              </div>
            ))}

            <div className={styles.metricsGrid}>
              <div className={styles.metricBox}>
                <span className={styles.metricLabel}>{pCopy.posSize}</span>
                <span className={`${styles.metricValue} ${styles.num}`} style={{ color: 'var(--rs-primary)', fontSize: 16 }}>
                  {planResult.valid ? `${planResult.shares.toLocaleString()} ${uiLang === 'th' ? 'หุ้น' : 'shs'}` : '—'}
                </span>
              </div>
              <div className={styles.metricBox}>
                <span className={styles.metricLabel}>{pCopy.reqCap}</span>
                <span className={`${styles.metricValue} ${styles.num}`}>{planResult.valid ? `${planResult.requiredCapital.toLocaleString()} ${cur}` : '—'}</span>
                {planResult.valid && cur !== 'THB' && <span style={{ fontSize: 10, color: 'var(--rs-text-subtle)' }}>≈ ฿{planResult.requiredCapitalThb.toLocaleString()}</span>}
              </div>
              <div className={styles.metricBox}>
                <span className={styles.metricLabel}>{pCopy.maxRisk}</span>
                <span className={`${styles.metricValue} ${styles.num}`} style={{ color: 'var(--rs-negative)' }}>
                  {planResult.valid ? `${planResult.potentialLoss.toLocaleString()} ${cur} (${planResult.actualRiskPct}%)` : '—'}
                </span>
              </div>
              <div className={styles.metricBox}>
                <span className={styles.metricLabel}>{pCopy.exposure}</span>
                <span className={`${styles.metricValue} ${styles.num}`}>{planResult.valid ? `${planResult.portfolioExposurePct}%` : '—'}</span>
              </div>
            </div>

            {planResult.valid && (
              <div className={styles.tableWrap}>
                <table className={`${styles.table} ${styles.num}`}>
                  <thead>
                    <tr>
                      <th>{pCopy.targetCol}</th>
                      <th className={styles.textRight}>{pCopy.priceCol}</th>
                      <th className={styles.textRight}>{pCopy.rrCol}</th>
                      <th className={styles.textRight}>{pCopy.profitCol}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: 'TP 1', price: planResult.tp1, rr: planResult.rr1, profit: planResult.potentialProfit1 },
                      { label: 'TP 2', price: planResult.tp2, rr: planResult.rr2, profit: planResult.potentialProfit2 },
                      { label: 'TP 3', price: planResult.tp3, rr: planResult.rr3, profit: planResult.potentialProfit3 },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td><strong>{row.label}</strong></td>
                        <td className={styles.textRight}>{row.price} {cur}</td>
                        <td className={styles.textRight} style={{ color: (row.rr ?? 0) >= 2 ? 'var(--rs-positive)' : 'var(--rs-text)', fontWeight: 700 }}>{row.rr != null ? `1 : ${row.rr}` : '—'}</td>
                        <td className={styles.textRight} style={{ color: 'var(--rs-positive)', fontWeight: 700 }}>{row.profit != null ? `+${row.profit.toLocaleString()} ${cur}` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>
              <FlaskConical size={15} color="var(--rs-primary)" /> {pCopy.btTitle}
            </h3>
            <span className={styles.cardSubtitle}>{pCopy.btSub}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className={styles.segmented}>
              {['EMA Trend', 'Breakout', 'Pullback'].map((st) => (
                <button key={st} type="button" className={`${styles.segItem} ${btStrategy === st ? styles.segItemActive : ''}`} onClick={() => setBtStrategy(st)}>{st}</button>
              ))}
            </div>
            <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              SL% <input type="number" min="1" max="20" value={btSlPct} onChange={(e) => setBtSlPct(Number(e.target.value))} className={styles.input} style={{ width: 52, padding: '3px 6px' }} />
            </label>
            <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              TP% <input type="number" min="2" max="40" value={btTpPct} onChange={(e) => setBtTpPct(Number(e.target.value))} className={styles.input} style={{ width: 52, padding: '3px 6px' }} />
            </label>
          </div>
        </div>

        {backtest.ready ? (
          <>
            <div className={styles.metricsGrid} style={{ marginBottom: 12 }}>
              <div className={styles.metricBox}><span className={styles.metricLabel}>{pCopy.totalTrades}</span><span className={`${styles.metricValue} ${styles.num}`}>{backtest.totalTrades}</span></div>
              <div className={styles.metricBox}><span className={styles.metricLabel}>{pCopy.winRate}</span><span className={`${styles.metricValue} ${styles.num}`}>{backtest.winRate}%</span></div>
              <div className={styles.metricBox}><span className={styles.metricLabel}>{pCopy.pf}</span><span className={`${styles.metricValue} ${styles.num}`}>{backtest.profitFactor}</span></div>
              <div className={styles.metricBox}><span className={styles.metricLabel}>{pCopy.expectancy}</span><span className={`${styles.metricValue} ${styles.num}`}>{backtest.expectancyPct}%</span></div>
              <div className={styles.metricBox}><span className={styles.metricLabel}>{pCopy.maxDd}</span><span className={`${styles.metricValue} ${styles.num}`} style={{ color: 'var(--rs-negative)' }}>-{backtest.maxDrawdownPct}%</span></div>
              <div className={styles.metricBox}><span className={styles.metricLabel}>{pCopy.sharpe}</span><span className={`${styles.metricValue} ${styles.num}`}>{backtest.sharpeRatio} / {backtest.sortinoRatio}</span></div>
              <div className={styles.metricBox}><span className={styles.metricLabel}>{pCopy.exposureStreak}</span><span className={`${styles.metricValue} ${styles.num}`}>{backtest.exposurePct}% / {backtest.maxConsecutiveLosses}</span></div>
              <div className={styles.metricBox}><span className={styles.metricLabel}>{pCopy.oos}</span><span className={`${styles.metricValue} ${styles.num}`}>{backtest.outOfSampleTrades} ({backtest.outOfSampleWinRate ?? 'N/A'}%)</span></div>
            </div>

            {equitySvg && (
              <div className={styles.cardSurface} style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                  <strong>{pCopy.equityTitle}</strong>
                  <span className={styles.num} style={{ fontWeight: 700, color: backtest.totalReturnPct >= 0 ? 'var(--rs-positive)' : 'var(--rs-negative)' }}>
                    {pCopy.netReturn}: {backtest.totalReturnPct >= 0 ? '+' : ''}{backtest.totalReturnPct}%
                  </span>
                </div>
                <svg viewBox={`0 0 ${equitySvg.W} ${equitySvg.H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                  <rect x={equitySvg.splitX} y="6" width={equitySvg.W - equitySvg.splitX - 10} height={equitySvg.H - 16} fill="rgba(37, 99, 235, 0.06)" />
                  <line x1={equitySvg.splitX} y1="6" x2={equitySvg.splitX} y2={equitySvg.H - 10} stroke="var(--rs-primary)" strokeDasharray="4 3" />
                  <text x={equitySvg.splitX + 5} y="18" fontSize="9.5" fill="var(--rs-primary)" fontWeight="700">Out-of-Sample</text>
                  <polyline fill="none" stroke="#2563EB" strokeWidth="2" points={equitySvg.path} />
                </svg>
              </div>
            )}

            <div className={styles.noticeBox}>
              {backtest.methodologyNotes.map((n, i) => <div key={i}>• {n}</div>)}
            </div>
          </>
        ) : (
          <div className={styles.noticeBox}>{backtest.reason}</div>
        )}
      </div>
    </>
  );
}
