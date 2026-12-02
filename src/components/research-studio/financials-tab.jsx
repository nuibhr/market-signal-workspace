'use client';

import { useState } from 'react';
import { AlertCircle, BarChart3, FilePlus2 } from 'lucide-react';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import { InteractiveBarChart } from './svg-charts.jsx';
import styles from './research-studio.module.css';

export default function FinancialsTab({ instrument, currencyMode, fxRates, uiLang = 'th', onInsertFinancials }) {
  const copy = getStudioCopy(uiLang);
  const f = copy.financials;
  const [periodMode, setPeriodMode] = useState('annual');
  const [statementTab, setStatementTab] = useState('income');

  const fin = instrument.financials || {};
  const rawRows =
    periodMode === 'annual'
      ? fin.annual || []
      : periodMode === 'quarterly'
        ? fin.quarterly || []
        : fin.ttm
          ? [fin.ttm]
          : [];

  const fxScale = currencyMode === 'THB' && instrument.currency !== 'THB' ? (fxRates?.[instrument.currency] ?? 1) : 1;
  const rows = rawRows.map((r) => ({
    ...r,
    revenueAdj: r.revenue != null ? Math.round(r.revenue * fxScale) : null,
    grossProfitAdj: r.grossProfit != null ? Math.round(r.grossProfit * fxScale) : null,
    operatingProfitAdj: r.operatingProfit != null ? Math.round(r.operatingProfit * fxScale) : null,
    netProfitAdj: r.netProfit != null ? Math.round(r.netProfit * fxScale) : null,
    fcfAdj: r.fcf != null ? Math.round(r.fcf * fxScale) : null,
    totalDebtAdj: r.totalDebt != null ? Math.round(r.totalDebt * fxScale) : null,
    cashAdj: r.cash != null ? Math.round(r.cash * fxScale) : null,
  }));

  const unitLabel =
    currencyMode === 'THB' && instrument.currency !== 'THB'
      ? `${fin.unit || instrument.currency} → THB`
      : fin.unit || instrument.currency;

  const fmtCell = (v, suffix = '') => (v == null || !Number.isFinite(v) ? 'N/A' : `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}${suffix}`);

  return (
    <>
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>
              <BarChart3 size={15} color="var(--rs-primary)" /> {f.title}
            </h3>
            <span className={styles.cardSubtitle}>
              {uiLang === 'th' ? 'มาตรฐานบัญชี' : 'Standard'}: {fin.accountingStandard || 'N/A'} · {uiLang === 'th' ? 'หน่วย' : 'Unit'}: {unitLabel} · {instrument.dataSource}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className={styles.segmented}>
              {[
                { id: 'annual', label: f.annual },
                { id: 'quarterly', label: f.quarterly },
                { id: 'ttm', label: f.ttm },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`${styles.segItem} ${periodMode === m.id ? styles.segItemActive : ''}`}
                  onClick={() => setPeriodMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button type="button" className={styles.btn} onClick={onInsertFinancials}>
              <FilePlus2 size={13} /> {f.insertBtn}
            </button>
          </div>
        </div>

        {(fin.missingNotes || []).map((note, idx) => (
          <div key={idx} className={styles.noticeBox} style={{ marginBottom: 10, display: 'flex', gap: 6 }}>
            <AlertCircle size={14} style={{ flexShrink: 0, color: 'var(--rs-warning)', marginTop: 1 }} />
            <span>{note}</span>
          </div>
        ))}

        {rows.length === 0 ? (
          <div className={styles.noticeBox} style={{ textAlign: 'center', padding: 24 }}>{f.empty}</div>
        ) : (
          <div className={styles.grid2}>
            <div className={styles.cardSurface}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{f.revChart}</div>
              <InteractiveBarChart
                data={rows}
                series={[
                  { key: 'revenueAdj', label: uiLang === 'th' ? 'รายได้' : 'Revenue', color: '#2563EB' },
                  { key: 'operatingProfitAdj', label: uiLang === 'th' ? 'กำไรดำเนินงาน' : 'Operating', color: '#6366F1' },
                  { key: 'netProfitAdj', label: uiLang === 'th' ? 'กำไรสุทธิ' : 'Net Profit', color: '#10B981' },
                ]}
              />
            </div>

            <div className={styles.cardSurface}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{f.marginChart}</div>
              <InteractiveBarChart
                data={rows}
                unit="%"
                series={[
                  { key: 'grossMargin', label: 'Gross %', color: '#0EA5E9' },
                  { key: 'operatingMargin', label: 'Operating %', color: '#F59E0B' },
                  { key: 'netMargin', label: 'Net %', color: '#10B981' },
                  { key: 'roe', label: 'ROE %', color: '#8B5CF6' },
                ]}
              />
            </div>

            <div className={styles.cardSurface}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{f.fcfChart}</div>
              <InteractiveBarChart
                data={rows}
                series={[
                  { key: 'fcfAdj', label: 'FCF', color: '#10B981' },
                  { key: 'cashAdj', label: uiLang === 'th' ? 'เงินสด' : 'Cash', color: '#2563EB' },
                  { key: 'totalDebtAdj', label: uiLang === 'th' ? 'หนี้สินรวม' : 'Total Debt', color: '#EF4444' },
                ]}
              />
            </div>

            <div className={styles.cardSurface}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{f.epsChart}</div>
              <InteractiveBarChart
                data={rows}
                series={[
                  { key: 'eps', label: 'EPS', color: '#2563EB' },
                  { key: 'dividend', label: 'DPS', color: '#10B981' },
                ]}
              />
            </div>
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.segmented}>
              {[
                { id: 'income', label: f.income },
                { id: 'balance', label: f.balance },
                { id: 'cashflow', label: f.cashflow },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`${styles.segItem} ${statementTab === t.id ? styles.segItemActive : ''}`}
                  onClick={() => setStatementTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span className={styles.cardSubtitle}>{uiLang === 'th' ? 'หน่วย' : 'Unit'}: {unitLabel}</span>
          </div>

          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.num}`}>
              <thead>
                <tr>
                  <th>{f.metricCol}</th>
                  {rows.map((r) => (
                    <th key={r.period} className={styles.textRight}>{r.period}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {statementTab === 'income' && (
                  <>
                    <tr><td>{f.rows.revenue}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.revenueAdj)}</td>)}</tr>
                    <tr><td>{f.rows.grossProfit}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.grossProfitAdj)}</td>)}</tr>
                    <tr><td>{f.rows.operatingProfit}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.operatingProfitAdj)}</td>)}</tr>
                    <tr><td><strong>{f.rows.netProfit}</strong></td>{rows.map((r) => <td key={r.period} className={styles.textRight}><strong>{fmtCell(r.netProfitAdj)}</strong></td>)}</tr>
                    <tr><td>{f.rows.eps} ({instrument.currency})</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.eps)}</td>)}</tr>
                    <tr><td>{f.rows.grossMargin}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.grossMargin, '%')}</td>)}</tr>
                    <tr><td>{f.rows.operatingMargin}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.operatingMargin, '%')}</td>)}</tr>
                    <tr><td>{f.rows.netMargin}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.netMargin, '%')}</td>)}</tr>
                  </>
                )}
                {statementTab === 'balance' && (
                  <>
                    <tr><td>{f.rows.cash}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.cashAdj)}</td>)}</tr>
                    <tr><td>{f.rows.totalDebt}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.totalDebtAdj)}</td>)}</tr>
                    <tr><td>{f.rows.roe}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.roe, '%')}</td>)}</tr>
                    <tr><td>{f.rows.roic}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.roic, '%')}</td>)}</tr>
                    <tr><td>{f.rows.shares}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.shares)}</td>)}</tr>
                  </>
                )}
                {statementTab === 'cashflow' && (
                  <>
                    <tr><td>{f.rows.fcf}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.fcfAdj)}</td>)}</tr>
                    <tr><td>{f.rows.dividend} ({instrument.currency})</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{fmtCell(r.dividend)}</td>)}</tr>
                    <tr><td>{f.rows.fcfConv}</td>{rows.map((r) => <td key={r.period} className={styles.textRight}>{r.fcf != null && r.netProfit ? `${((r.fcf / r.netProfit) * 100).toFixed(0)}%` : 'N/A'}</td>)}</tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
