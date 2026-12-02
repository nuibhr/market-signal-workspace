'use client';

import { useState } from 'react';
import { Calendar, Database, ExternalLink, Newspaper } from 'lucide-react';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import styles from './research-studio.module.css';

export default function NewsEarningsTab({ instrument, uiLang = 'th' }) {
  const nCopy = getStudioCopy(uiLang).news;
  const [sentimentFilter, setSentimentFilter] = useState('ALL');
  const news = (instrument.news || []).filter((n) => sentimentFilter === 'ALL' || n.sentiment === sentimentFilter);

  const filterOpts = [
    { id: 'ALL', label: nCopy.all },
    { id: 'Positive', label: nCopy.positive },
    { id: 'Neutral', label: nCopy.neutral },
    { id: 'Negative', label: nCopy.negative },
  ];

  return (
    <>
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>
              <Newspaper size={15} color="var(--rs-primary)" /> {nCopy.title}
            </h3>
            <span className={styles.cardSubtitle}>{nCopy.subtitle}</span>
          </div>
          <div className={styles.segmented}>
            {filterOpts.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`${styles.segItem} ${sentimentFilter === s.id ? styles.segItemActive : ''}`}
                onClick={() => setSentimentFilter(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {news.length === 0 ? (
          <div className={styles.noticeBox} style={{ textAlign: 'center', padding: 20 }}>{nCopy.empty}</div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {news.map((item) => {
              const badgeCls =
                item.sentiment === 'Positive' ? styles.badgeGreen : item.sentiment === 'Negative' ? styles.badgeRed : styles.badgeAmber;
              return (
                <article key={item.id} className={styles.cardSurface} style={{ display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13.5, lineHeight: 1.4 }}>{item.headline}</strong>
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      <span className={`${styles.badge} ${badgeCls}`}>{item.sentiment}</span>
                      <span className={`${styles.badge} ${styles.badgeBlue}`}>{item.impact}</span>
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--rs-text-subtle)' }}>
                    {uiLang === 'th' ? 'แหล่งข่าว' : 'Source'}: <strong>{item.source}</strong> · {item.publishedAt}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--rs-text)', lineHeight: 1.55 }}>
                    <span className={styles.badge} style={{ background: 'var(--rs-surface-2)', marginRight: 6 }}>{uiLang === 'th' ? 'ข้อเท็จจริง' : 'FACT'}</span>
                    {item.fact}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--rs-text-muted)', lineHeight: 1.55 }}>
                    <span className={`${styles.badge} ${styles.badgeBlue}`} style={{ marginRight: 6 }}>{uiLang === 'th' ? 'การตีความ' : 'INTERPRETATION'}</span>
                    {item.interpretation}
                  </div>
                  <div>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: 'var(--rs-primary)', textDecoration: 'none', fontWeight: 600 }}
                    >
                      {nCopy.sourceLink} <ExternalLink size={12} />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className={styles.grid2}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>
                <Calendar size={15} color="var(--rs-primary)" /> {nCopy.earningsTitle}
              </h3>
              <span className={styles.cardSubtitle}>{nCopy.nextDate}: {instrument.metrics?.earningsDate || 'N/A'}</span>
            </div>
          </div>
          {!instrument.earnings?.length ? (
            <div className={styles.noticeBox}>{nCopy.noEarnings}</div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={`${styles.table} ${styles.num}`}>
                <thead>
                  <tr>
                    <th>{uiLang === 'th' ? 'งวด' : 'Quarter'}</th>
                    <th className={styles.textRight}>{uiLang === 'th' ? 'คาดการณ์' : 'Est. EPS'}</th>
                    <th className={styles.textRight}>{uiLang === 'th' ? 'ทำได้จริง' : 'Actual'}</th>
                    <th className={styles.textRight}>Surprise</th>
                  </tr>
                </thead>
                <tbody>
                  {instrument.earnings.map((e, i) => (
                    <tr key={`${e.quarter}-${i}`}>
                      <td><strong>{e.quarter}</strong><div style={{ fontSize: 10, color: 'var(--rs-text-subtle)' }}>{e.date}</div></td>
                      <td className={styles.textRight}>{e.epsEst ?? 'N/A'}</td>
                      <td className={styles.textRight}><strong>{e.epsAct ?? 'N/A'}</strong></td>
                      <td className={styles.textRight} style={{ color: (e.surprisePct ?? 0) >= 0 ? 'var(--rs-positive)' : 'var(--rs-negative)', fontWeight: 700 }}>
                        {e.surprisePct != null ? `${e.surprisePct >= 0 ? '+' : ''}${e.surprisePct}%` : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>
              <Database size={15} color="var(--rs-primary)" /> {nCopy.actionsTitle}
            </h3>
          </div>
          <div style={{ display: 'grid', gap: 7 }}>
            {(instrument.dataProvenance?.sources || []).map((s, idx) => (
              <div key={idx} className={styles.cardSurface} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--rs-text-subtle)' }}>{uiLang === 'th' ? s.category : s.categoryEn}</div>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>{s.provider}</div>
                </div>
                <span className={styles.exchangeBadge}>{s.ticker}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
