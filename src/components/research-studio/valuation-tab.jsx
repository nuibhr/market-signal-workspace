'use client';

import { Calculator, FilePlus2, RotateCcw } from 'lucide-react';
import { VALUATION_MODELS } from '../../research-studio/valuation-engine.mjs';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import styles from './research-studio.module.css';

export default function ValuationTab({
  instrument,
  model,
  inputs,
  result,
  uiLang = 'th',
  onModelChange,
  onInputChange,
  onResetDefaults,
  onInsertValuation,
}) {
  const v = getStudioCopy(uiLang).valuation;
  const cur = instrument.currency;
  const isUp = result.upsidePct >= 0;

  const gaugeMin = Math.min(result.bearCase, result.currentPrice) * 0.94;
  const gaugeMax = Math.max(result.bullCase, result.currentPrice) * 1.06;
  const pctPos = (val) => Math.max(2, Math.min(98, ((val - gaugeMin) / Math.max(gaugeMax - gaugeMin, 0.01)) * 100));

  return (
    <>
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>
              <Calculator size={15} color="var(--rs-primary)" /> {v.title}
            </h3>
            <span className={styles.cardSubtitle}>
              {v.recommended} {instrument.sector}: <strong>{result.recommendedModel}</strong> · {v.instantNote}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className={styles.btn} onClick={onResetDefaults}>
              <RotateCcw size={13} /> {v.reset}
            </button>
            <button type="button" className={styles.btnPrimary} onClick={onInsertValuation}>
              <FilePlus2 size={13} /> {v.insertBtn}
            </button>
          </div>
        </div>

        <div className={styles.chipRow} style={{ marginBottom: 14 }}>
          {VALUATION_MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`${styles.chip} ${model === m.id ? styles.chipActive : ''}`}
              onClick={() => onModelChange(m.id)}
              title={m.bestFor}
            >
              {m.id} {m.id === result.recommendedModel ? '★' : ''}
            </button>
          ))}
        </div>

        <div className={styles.grid3} style={{ marginBottom: 14 }}>
          <div className={styles.cardSurface}>
            <div className={styles.metricLabel}>{v.fairTitle} ({model})</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
              <span className={styles.num} style={{ fontSize: 22, fontWeight: 800, color: 'var(--rs-primary)' }}>
                {result.fairValue} {cur}
              </span>
              <span className={`${styles.priceChangeBadge} ${isUp ? styles.posBg : styles.negBg} ${styles.num}`}>
                {isUp ? '+' : ''}{result.upsidePct}%
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--rs-text-subtle)', marginTop: 2 }}>
              {v.marketPrice}: {result.currentPrice} {cur}
            </div>
          </div>

          <div className={styles.cardSurface}>
            <div className={styles.metricLabel}>{v.mosTitle} ({result.marginOfSafetyPct}%)</div>
            <div className={styles.num} style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>
              {result.marginOfSafetyPrice} {cur}
            </div>
            <div style={{ fontSize: 11, color: 'var(--rs-text-subtle)', marginTop: 2 }}>
              {result.currentPrice <= result.marginOfSafetyPrice ? v.mosBelow : v.mosAbove}
            </div>
          </div>

          <div className={styles.cardSurface}>
            <div className={styles.metricLabel}>{v.rangeTitle}</div>
            <div className={styles.num} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700, marginTop: 6 }}>
              <span style={{ color: 'var(--rs-negative)' }}>Bear {result.bearCase}</span>
              <span style={{ color: 'var(--rs-primary)' }}>Base {result.baseCase}</span>
              <span style={{ color: 'var(--rs-positive)' }}>Bull {result.bullCase}</span>
            </div>
            <div style={{ position: 'relative', height: 8, background: 'var(--rs-border)', borderRadius: 99, marginTop: 8 }}>
              <div
                style={{
                  position: 'absolute',
                  left: `${pctPos(result.bearCase)}%`,
                  width: `${Math.max(4, pctPos(result.bullCase) - pctPos(result.bearCase))}%`,
                  height: '100%',
                  background: 'var(--rs-primary-border)',
                  borderRadius: 99,
                }}
              />
              <div
                title={`${v.marketPrice} ${result.currentPrice}`}
                style={{
                  position: 'absolute',
                  left: `calc(${pctPos(result.currentPrice)}% - 5px)`,
                  top: -2,
                  width: 10,
                  height: 12,
                  borderRadius: 3,
                  background: 'var(--rs-text)',
                }}
              />
            </div>
          </div>
        </div>

        <div className={styles.grid2}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabel}><span>{v.revGrowth}</span><strong className={styles.num}>{inputs.revenueGrowth}%</strong></div>
              <input type="range" min="-10" max="45" step="0.5" className={styles.range} value={inputs.revenueGrowth} onChange={(e) => onInputChange('revenueGrowth', Number(e.target.value))} />
            </div>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabel}><span>{v.epsGrowth}</span><strong className={styles.num}>{inputs.epsGrowth}%</strong></div>
              <input type="range" min="-15" max="50" step="0.5" className={styles.range} value={inputs.epsGrowth} onChange={(e) => onInputChange('epsGrowth', Number(e.target.value))} />
            </div>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabel}><span>{v.netMargin}</span><strong className={styles.num}>{inputs.profitMargin}%</strong></div>
              <input type="range" min="2" max="65" step="0.5" className={styles.range} value={inputs.profitMargin} onChange={(e) => onInputChange('profitMargin', Number(e.target.value))} />
            </div>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabel}><span>{v.mos}</span><strong className={styles.num}>{inputs.marginOfSafety}%</strong></div>
              <input type="range" min="0" max="40" step="1" className={styles.range} value={inputs.marginOfSafety} onChange={(e) => onInputChange('marginOfSafety', Number(e.target.value))} />
            </div>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabel}><span>{v.wacc}</span><strong className={styles.num}>{inputs.wacc}%</strong></div>
              <input type="range" min="5" max="16" step="0.1" className={styles.range} value={inputs.wacc} onChange={(e) => onInputChange('wacc', Number(e.target.value))} />
            </div>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabel}><span>{v.termGrowth}</span><strong className={styles.num}>{inputs.terminalGrowth}%</strong></div>
              <input type="range" min="0.5" max="6" step="0.1" className={styles.range} value={inputs.terminalGrowth} onChange={(e) => onInputChange('terminalGrowth', Number(e.target.value))} />
            </div>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabel}>
                <span>{v.targetMult} ({model === 'P/BV' ? 'P/BV' : model === 'EV/EBITDA' ? 'EV/EBITDA' : 'P/E'})</span>
                <strong className={styles.num}>{inputs.targetMultiple}x</strong>
              </div>
              <input
                type="range"
                min={model === 'P/BV' || model === 'P/NAV' ? '0.4' : '2'}
                max={model === 'P/BV' || model === 'P/NAV' ? '5' : '70'}
                step={model === 'P/BV' || model === 'P/NAV' ? '0.05' : '0.5'}
                className={styles.range}
                value={inputs.targetMultiple}
                onChange={(e) => onInputChange('targetMultiple', Number(e.target.value))}
              />
            </div>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabel}><span>{v.forecastYrs}</span><strong className={styles.num}>{inputs.forecastYears} {uiLang === 'th' ? 'ปี' : 'Yrs'}</strong></div>
              <input type="range" min="3" max="10" step="1" className={styles.range} value={inputs.forecastYears} onChange={(e) => onInputChange('forecastYears', Number(e.target.value))} />
            </div>
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>{v.matrixTitle} ({model})</h3>
            <span className={styles.cardSubtitle}>
              {result.sensitivity.rowAxisLabel} × {result.sensitivity.colAxisLabel}
            </span>
          </div>
        </div>
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.num}`}>
            <thead>
              <tr>
                <th>{result.sensitivity.rowAxisLabel} \ {result.sensitivity.colAxisLabel}</th>
                {result.sensitivity.colValues.map((cv) => (
                  <th key={cv} className={styles.textRight}>{cv}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.sensitivity.matrix.map((row, ri) => (
                <tr key={ri}>
                  <td><strong>{result.sensitivity.rowValues[ri]}</strong></td>
                  {row.map((cell, ci) => {
                    const isCenter = ri === 2 && ci === 2;
                    const bg =
                      cell.upsidePct >= 15
                        ? 'rgba(16, 185, 129, 0.16)'
                        : cell.upsidePct >= 0
                          ? 'rgba(16, 185, 129, 0.07)'
                          : cell.upsidePct >= -12
                            ? 'rgba(239, 68, 68, 0.07)'
                            : 'rgba(239, 68, 68, 0.16)';
                    return (
                      <td key={ci} className={styles.textRight} style={{ background: bg, outline: isCenter ? '2px solid var(--rs-primary)' : undefined, fontWeight: isCenter ? 800 : 600 }}>
                        <div>{cell.fairValue}</div>
                        <div style={{ fontSize: 10, color: cell.upsidePct >= 0 ? 'var(--rs-positive)' : 'var(--rs-negative)' }}>
                          {cell.upsidePct >= 0 ? '+' : ''}{cell.upsidePct}%
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
