'use client';

import {
  AlertCircle,
  Award,
  Building2,
  Database,
  FilePlus2,
  Globe2,
  Info,
  Target,
} from 'lucide-react';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import { ScoreRadarChart } from './svg-charts.jsx';
import styles from './research-studio.module.css';

function fmtLarge(val, currency, currencyMode, fxRates) {
  if (val == null || !Number.isFinite(val)) return 'N/A';
  const rate = currencyMode === 'THB' ? (fxRates?.[currency] ?? 1) : 1;
  const v = val * rate;
  const sym = currencyMode === 'THB' ? '฿' : currency === 'THB' ? '฿' : currency === 'USD' ? '$' : currency === 'HKD' ? 'HK$' : '¥';
  const abs = Math.abs(v);
  if (abs >= 1e12) return `${sym}${(v / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sym}${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sym}${(v / 1e6).toFixed(1)}M`;
  return `${sym}${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function fmtNum(val, suffix = '') {
  if (val == null || !Number.isFinite(val)) return 'N/A';
  return `${val.toLocaleString('en-US', { maximumFractionDigits: 2 })}${suffix}`;
}

export default function OverviewTab({
  instrument,
  score,
  valuation,
  currencyMode,
  fxRates,
  uiLang = 'th',
  onInsertScore,
  onInsertMetrics,
  onOpenSources,
}) {
  const copy = getStudioCopy(uiLang);
  const ov = copy.overview;
  const m = instrument.metrics || {};
  const cur = instrument.currency;
  const pricePos =
    m.week52High > m.week52Low
      ? Math.max(0, Math.min(100, ((instrument.quote.price - m.week52Low) / (m.week52High - m.week52Low)) * 100))
      : 50;

  const keyMetrics = [
    { label: ov.metrics.marketCap, value: fmtLarge(m.marketCap, cur, currencyMode, fxRates) },
    { label: ov.metrics.ev, value: fmtLarge(m.enterpriseValue, cur, currencyMode, fxRates) },
    { label: ov.metrics.pe, value: fmtNum(m.pe, 'x') },
    { label: ov.metrics.fwdPe, value: fmtNum(m.forwardPe, 'x') },
    { label: ov.metrics.pbv, value: fmtNum(m.pbv, 'x') },
    { label: ov.metrics.evEbitda, value: fmtNum(m.evEbitda, 'x') },
    { label: ov.metrics.eps, value: fmtNum(m.eps, ` ${cur}`) },
    { label: ov.metrics.epsGrowth, value: m.epsGrowth != null ? `${m.epsGrowth >= 0 ? '+' : ''}${m.epsGrowth}%` : 'N/A', tone: m.epsGrowth },
    { label: ov.metrics.revGrowth, value: m.revenueGrowth != null ? `${m.revenueGrowth >= 0 ? '+' : ''}${m.revenueGrowth}%` : 'N/A', tone: m.revenueGrowth },
    { label: ov.metrics.roe, value: fmtNum(m.roe, '%') },
    { label: ov.metrics.roic, value: fmtNum(m.roic, '%') },
    { label: ov.metrics.divYield, value: fmtNum(m.dividendYield, '%') },
    { label: ov.metrics.fcf, value: fmtLarge(m.fcf, cur, currencyMode, fxRates) },
    { label: ov.metrics.de, value: fmtNum(m.debtToEquity, 'x') },
    { label: ov.metrics.avgVol, value: m.avgVolume ? `${(m.avgVolume / 1e6).toFixed(2)}M` : 'N/A' },
    { label: ov.metrics.beta, value: fmtNum(m.beta) },
    { label: ov.metrics.nextEarnings, value: m.earningsDate || 'N/A' },
    { label: ov.metrics.fairValue, value: valuation ? `${valuation.fairValue} ${cur}` : 'N/A', tone: valuation?.upsidePct },
  ];

  const perfPeriods = ['1D', '1W', '1M', '3M', 'YTD', '1Y', '3Y', '5Y'];
  const consensus = instrument.analystConsensus;

  return (
    <>
      {/* DR Specific Breakdown Card */}
      {instrument.drInfo && (
        <div className={styles.card} style={{ borderColor: 'var(--rs-primary-border)', background: 'var(--rs-primary-soft)' }}>
          <div className={styles.cardHeader} style={{ marginBottom: 6 }}>
            <h3 className={styles.cardTitle}>
              <Globe2 size={15} color="var(--rs-primary)" />{' '}
              {uiLang === 'th'
                ? `ข้อมูลเฉพาะตราสาร DR — แยกจากหุ้นอ้างอิง (${instrument.drInfo.underlyingExchange}:${instrument.drInfo.underlyingSymbol})`
                : `DR Instrument Breakdown — Separated from Underlying (${instrument.drInfo.underlyingExchange}:${instrument.drInfo.underlyingSymbol})`}
            </h3>
            <span className={`${styles.badge} ${styles.badgeBlue}`}>{instrument.drInfo.issuer}</span>
          </div>
          <div className={styles.metricsGrid}>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{uiLang === 'th' ? 'ราคาหุ้นแม่ (Underlying)' : 'Underlying Price'}</span>
              <span className={`${styles.metricValue} ${styles.num}`}>{instrument.drInfo.underlyingPriceUsd != null ? `$${instrument.drInfo.underlyingPriceUsd}` : 'N/A'}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{uiLang === 'th' ? 'อัตราแปลงสภาพ' : 'Conversion Ratio'}</span>
              <span className={styles.metricValue} style={{ fontSize: 12 }}>{instrument.drInfo.conversionRatio}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{uiLang === 'th' ? 'มูลค่าเหมาะสม DR (บาท)' : 'DR Fair Value (THB)'}</span>
              <span className={`${styles.metricValue} ${styles.num}`}>{instrument.drInfo.fairValueThb != null ? `฿${instrument.drInfo.fairValueThb}` : 'N/A'}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{uiLang === 'th' ? 'ส่วนต่างเทียบหุ้นแม่' : 'Tracking Difference'}</span>
              <span className={`${styles.metricValue} ${styles.num}`}>
                {instrument.drInfo.trackingDiffPct != null ? `${instrument.drInfo.trackingDiffPct >= 0 ? '+' : ''}${instrument.drInfo.trackingDiffPct}%` : 'N/A'}
              </span>
            </div>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 11.5, color: 'var(--rs-text-muted)' }}>
            <strong>FX Exposure:</strong> {instrument.drInfo.fxExposure} (USD/THB {instrument.drInfo.fxRateUsdThb})
          </p>
        </div>
      )}

      {/* Real Analyst Consensus Strip (when reported upstream) */}
      {consensus && (
        <div className={styles.card}>
          <div className={styles.cardHeader} style={{ marginBottom: 8 }}>
            <div>
              <h3 className={styles.cardTitle}>
                <Target size={15} color="var(--rs-primary)" /> {ov.consensusTitle}
              </h3>
              <span className={styles.cardSubtitle}>{consensus.source}</span>
            </div>
            {onOpenSources && (
              <button type="button" className={styles.btnGhost} onClick={onOpenSources} style={{ fontSize: 11.5 }}>
                <Database size={12} /> {copy.sourcesBtn}
              </button>
            )}
          </div>
          <div className={styles.metricsGrid}>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{ov.consensusMean}</span>
              <span className={`${styles.metricValue} ${styles.num}`} style={{ color: 'var(--rs-primary)' }}>
                {consensus.targetMean != null ? `${consensus.targetMean} ${cur}` : 'N/A'}
              </span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{ov.consensusRange}</span>
              <span className={`${styles.metricValue} ${styles.num}`} style={{ fontSize: 12.5 }}>
                {consensus.targetLow ?? '—'} – {consensus.targetHigh ?? '—'} {cur}
              </span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{ov.consensusAnalysts}</span>
              <span className={`${styles.metricValue} ${styles.num}`}>{consensus.analystCount || 'N/A'}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{ov.consensusView}</span>
              <span className={styles.metricValue} style={{ fontSize: 12 }}>
                {consensus.counts
                  ? `${uiLang === 'th' ? 'ซื้อ' : 'Buy'} ${consensus.counts.buy} · ${uiLang === 'th' ? 'ถือ' : 'Hold'} ${consensus.counts.hold} · ${uiLang === 'th' ? 'ขาย' : 'Sell'} ${consensus.counts.sell}`
                  : consensus.recommendationKey || 'N/A'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 30-Second Executive Snapshot + 52W Range */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>{ov.keyMetrics}</h3>
            <span className={styles.cardSubtitle}>
              {uiLang === 'th' ? 'แหล่งข้อมูล' : 'Source'}: {instrument.dataSource} · {instrument.dataDelayLabel} · {instrument.updatedAt.slice(0, 16).replace('T', ' ')}
            </span>
          </div>
          <button type="button" className={styles.btn} onClick={onInsertMetrics}>
            <FilePlus2 size={13} /> {ov.insertMetrics}
          </button>
        </div>

        {/* 52-Week Range Bar */}
        <div className={styles.cardSurface} style={{ marginBottom: 10, padding: '8px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--rs-text-muted)', marginBottom: 5, gap: 6, flexWrap: 'wrap' }}>
            <span className={styles.num}>{ov.low52}: <strong>{m.week52Low ?? 'N/A'} {cur}</strong></span>
            <span className={styles.num}>{ov.current}: <strong style={{ color: 'var(--rs-primary)' }}>{instrument.quote.price} {cur}</strong></span>
            <span className={styles.num}>{ov.high52}: <strong>{m.week52High ?? 'N/A'} {cur}</strong></span>
          </div>
          <div style={{ position: 'relative', height: 6, borderRadius: 99, background: 'var(--rs-border)' }}>
            <div style={{ position: 'absolute', left: 0, width: `${pricePos}%`, height: '100%', borderRadius: 99, background: 'var(--rs-primary)' }} />
            <div
              style={{
                position: 'absolute',
                left: `calc(${pricePos}% - 5px)`,
                top: -2,
                width: 10,
                height: 10,
                borderRadius: 99,
                background: 'var(--rs-bg)',
                border: '2px solid var(--rs-primary)',
              }}
            />
          </div>
        </div>

        <div className={styles.metricsGrid}>
          {keyMetrics.map((item) => (
            <div key={item.label} className={styles.metricBox}>
              <span className={styles.metricLabel}>{item.label}</span>
              <span
                className={`${styles.metricValue} ${styles.num}`}
                style={{
                  color:
                    item.value === 'N/A'
                      ? 'var(--rs-text-subtle)'
                      : item.tone != null
                        ? item.tone >= 0
                          ? 'var(--rs-positive)'
                          : 'var(--rs-negative)'
                        : 'var(--rs-text)',
                }}
              >
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Price Performance Cards */}
      <div className={styles.card}>
        <div className={styles.cardHeader} style={{ marginBottom: 8 }}>
          <h3 className={styles.cardTitle}>{ov.pricePerf} ({instrument.currency})</h3>
          <span className={styles.cardSubtitle}>{ov.pricePerfSub}</span>
        </div>
        <div className={styles.perfGrid}>
          {perfPeriods.map((p) => {
            const val = instrument.performance?.[p];
            const isPos = val != null && val >= 0;
            return (
              <div key={p} className={styles.perfCard}>
                <div style={{ fontSize: 10.5, color: 'var(--rs-text-subtle)', fontWeight: 600 }}>{p}</div>
                <div
                  className={styles.num}
                  style={{
                    fontSize: 13.5,
                    fontWeight: 800,
                    marginTop: 2,
                    color: val == null ? 'var(--rs-text-subtle)' : isPos ? 'var(--rs-positive)' : 'var(--rs-negative)',
                  }}
                >
                  {val == null ? 'N/A' : `${isPos ? '+' : ''}${val.toFixed(1)}%`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* NUGAOM Research Score + Company Profile */}
      <div className={styles.grid2}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>
                <Award size={15} color="var(--rs-primary)" /> {ov.scoreTitle}
              </h3>
              <span className={styles.cardSubtitle}>
                {ov.scoreSub}: {score.sectorModel.toUpperCase()} · {ov.coverage} {score.dataCoveragePct}%
              </span>
            </div>
            <button type="button" className={styles.btn} onClick={onInsertScore}>
              <FilePlus2 size={13} /> {ov.insertScore}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                className={styles.num}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 12,
                  background: `${score.grade.color}18`,
                  border: `2px solid ${score.grade.color}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  fontWeight: 800,
                  color: score.grade.color,
                }}
              >
                {score.overallScore}
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: score.grade.color }}>{score.grade.label}</div>
                <div style={{ fontSize: 11, color: 'var(--rs-text-subtle)' }}>{ov.scaleHint}</div>
              </div>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <ScoreRadarChart pillars={score.pillars} size={150} />
            </div>
          </div>

          <div style={{ display: 'grid', gap: 7 }}>
            {score.pillars.map((p) => (
              <div key={p.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 3 }}>
                  <span style={{ fontWeight: 600 }}>
                    {p.label} <span style={{ color: 'var(--rs-text-subtle)' }}>({p.weightPct}%)</span>
                  </span>
                  <strong className={styles.num}>{p.score}/100</strong>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: 'var(--rs-surface-2)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${p.score}%`,
                      height: '100%',
                      borderRadius: 99,
                      background: p.score >= 75 ? '#10B981' : p.score >= 55 ? '#2563EB' : p.score >= 40 ? '#D97706' : '#EF4444',
                    }}
                  />
                </div>
                {p.reasons[0] && <div style={{ fontSize: 10.5, color: 'var(--rs-text-subtle)', marginTop: 2 }}>{p.reasons.join(' · ')}</div>}
              </div>
            ))}
          </div>

          {score.missingFields.length > 0 && (
            <div className={styles.noticeBox} style={{ marginTop: 10, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
              <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1, color: 'var(--rs-warning)' }} />
              <span>{ov.missingPrefix} ({score.missingFields.length}): {score.missingFields.join(', ')}</span>
            </div>
          )}
          <div style={{ marginTop: 8, fontSize: 10.5, color: 'var(--rs-text-subtle)', display: 'flex', gap: 5 }}>
            <Info size={12} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{score.disclaimer}</span>
          </div>
        </div>

        {/* Company Profile & Source Lineage */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>
              <Building2 size={15} color="var(--rs-primary)" /> {ov.profileTitle}
            </h3>
            <span className={`${styles.badge} ${styles.badgeBlue}`}>{instrument.sector}</span>
          </div>
          <p style={{ margin: '0 0 10px', fontSize: 12.5, lineHeight: 1.65, color: 'var(--rs-text-muted)' }}>
            {instrument.profile?.summary || 'N/A'}
          </p>

          <div className={styles.metricsGrid} style={{ marginBottom: 12 }}>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{ov.ceo}</span>
              <span className={styles.metricValue} style={{ fontSize: 12 }}>{instrument.profile?.ceo || 'N/A'}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{ov.hq}</span>
              <span className={styles.metricValue} style={{ fontSize: 12 }}>{instrument.profile?.hq || instrument.exchange}</span>
            </div>
            <div className={styles.metricBox}>
              <span className={styles.metricLabel}>{ov.session}</span>
              <span className={styles.metricValue} style={{ fontSize: 11 }}>{instrument.tradingSession || '—'}</span>
            </div>
          </div>

          {instrument.dataProvenance?.sources?.length > 0 && (
            <div className={styles.cardSurface} style={{ display: 'grid', gap: 5 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Database size={13} color="var(--rs-primary)" /> {copy.sourcesTitle}
              </div>
              {instrument.dataProvenance.sources.map((s, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11, color: 'var(--rs-text-muted)' }}>
                  <span>{uiLang === 'th' ? s.category : s.categoryEn}</span>
                  <strong style={{ color: 'var(--rs-text)', textAlign: 'right' }}>{s.provider}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
