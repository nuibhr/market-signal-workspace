'use client';

import { useEffect, useState } from 'react';
import CandlestickChart from '../workspace/candlestick-chart.jsx';
import styles from './plaza.module.css';

const statusLabels = {
  active: 'กำลังติดตาม',
  hit_tp: 'ถึงเป้าหมาย',
  hit_sl: 'แตะจุดตัดขาดทุน',
  closed: 'ครบกำหนด',
};
const dataLabels = { missing: 'รอตรวจข้อมูลราคา', unverified: 'ยืนยันผลไม่ได้' };
const chartIndicators = { volume: true };
const thaiTime = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short',
});

function EvidenceChart({ evidence, status }) {
  const priceLines = [
    { price: evidence.entryPrice, title: 'จุดเข้า', color: '#60a5fa' },
    { price: evidence.stopLoss, title: 'จุดตัดขาดทุน', color: '#f87171' },
    { price: evidence.targetPrice, title: 'เป้าหมาย', color: '#6ee7b7' },
  ];
  const decisionBar = evidence.bars.find(bar => bar.time === evidence.decisionTime);
  const markers = [];
  if (evidence.entryTime !== null && evidence.entryTime !== evidence.decisionTime) {
    markers.push({ time: evidence.entryTime, position: 'belowBar', shape: 'arrowUp', color: '#60a5fa', text: 'จุดเข้า' });
  }
  if (decisionBar) {
    markers.push({
      time: decisionBar.time, position: 'aboveBar', shape: 'circle',
      color: status === 'hit_tp' ? '#6ee7b7' : '#f87171',
      text: statusLabels[status],
    });
  }
  return (
    <div className={styles.weeklyEvidence}>
      <p className={styles.sectionSub}>กราฟ 15 นาที · {evidence.source} · เวลาไทย</p>
      {decisionBar && (
        <p className={styles.sectionSub}>
          แท่งที่ใช้ตัดสิน {thaiTime.format(decisionBar.time * 1000)} · เปิด {decisionBar.open} · สูง {decisionBar.high}
          {' · '}ต่ำ {decisionBar.low} · ปิด {decisionBar.close}
        </p>
      )}
      <CandlestickChart symbol={evidence.symbol} timeframe="15m" bars={evidence.bars}
        source={evidence.source} indicators={chartIndicators} priceLines={priceLines}
        markers={markers} pricePrecision={4} chartRange="all" />
    </div>
  );
}

export default function Weekly2RResults({ fallbackPlans, authenticated, submittedId }) {
  const [response, setResponse] = useState(null);
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const [ownOnly, setOwnOnly] = useState(false);
  const [selected, setSelected] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [evidenceError, setEvidenceError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch('/api/community/weekly-2r', { signal: controller.signal })
      .then(res => { if (!res.ok) throw Error(); return res.json(); })
      .then(data => { if (!controller.signal.aborted) setResponse(data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [revision, submittedId]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    fetch(`/api/community/weekly-2r?idea=${encodeURIComponent(selected)}`, { signal: controller.signal })
      .then(res => {
        if (res.status === 403) throw Error('กราฟนี้อยู่นอกสิทธิ์ข้อมูลราคาของสมาชิก');
        if (!res.ok) throw Error('เปิดกราฟที่ใช้ตัดสินไม่ได้ กรุณาลองอีกครั้ง');
        return res.json();
      })
      .then(data => { if (!controller.signal.aborted) setEvidence(data); })
      .catch(err => { if (!controller.signal.aborted) setEvidenceError(err.message); });
    return () => controller.abort();
  }, [selected]);

  function select(id) {
    setEvidence(null);
    setEvidenceError('');
    setSelected(id === selected ? null : id);
  }

  const plans = ownOnly ? response?.ownPlans ?? [] : response?.plans ?? fallbackPlans;
  const accuracy = response?.accuracy;
  return (
    <section className={styles.weeklyResults}>
      <div className={styles.weeklyResultsHeader}>
        <h4>อันดับความแม่นประจำสัปดาห์</h4>
        <button type="button" className={styles.btnGhost} onClick={() => setRevision(value => value + 1)}>อัปเดตผล</button>
      </div>
      {failed && <p role="status" className={styles.sectionSub}>โหลดผลล่าสุดไม่ได้ กรุณากดอัปเดตผลอีกครั้ง</p>}
      {accuracy && (
        <>
          <p className={styles.sectionSub}>
            คิดจากแผนที่ถึงเป้าหารด้วยแผนที่ถึงเป้าหรือตัดขาดทุนในสัปดาห์นี้
            {' · '}ขั้นต่ำ {accuracy.minPlans} สัญลักษณ์ โดยนับแผนแรกที่ยืนยันผลได้ต่อสัญลักษณ์
          </p>
          {accuracy.rows.length ? (
            <ol className={styles.weeklyAccuracy}>
              {accuracy.rows.map((row, index) => (
                <li key={index}>
                  <span>{index + 1}. {row.name}</span>
                  <strong>{(100 * row.wins / row.decided).toLocaleString('th-TH', { maximumFractionDigits: 1 })}% ({row.wins}/{row.decided})</strong>
                </li>
              ))}
            </ol>
          ) : <p className={styles.sectionSub}>ยังไม่มีผู้เข้าเกณฑ์จัดอันดับสัปดาห์นี้</p>}
        </>
      )}
      <div className={styles.weeklyResultsHeader}>
        <h4>{ownOnly ? 'แผนของฉัน' : 'แผนล่าสุด'}</h4>
        {authenticated && response && (
          <button type="button" className={styles.btnGhost} aria-pressed={ownOnly}
            onClick={() => { select(null); setOwnOnly(value => !value); }}>
            {ownOnly ? 'ดูทุกแผนล่าสุด' : 'ดูแผนของฉัน'}
          </button>
        )}
      </div>
      {plans.map(plan => (
        <div key={plan.id} className={styles.weeklyPlan}>
          <div className={styles.weeklyResultsHeader}>
            <div className={styles.weeklyPlanAuthor}>
              <img src={plan.authorSprite} alt="" width="32" height="42" />
              <div><strong>{plan.symbol} · {plan.direction} · 1:{plan.rr}</strong><br /><small>{plan.authorName}</small></div>
            </div>
            <div className={styles.weeklyPlanActions}>
              <span className={styles.optionBadge}>{dataLabels[plan.dataState] ?? statusLabels[plan.status] ?? 'จบแผน'}</span>
              {plan.hasEvidence && authenticated && (
                <button type="button" className={styles.btnGhost} aria-expanded={selected === plan.id} onClick={() => select(plan.id)}>
                  {selected === plan.id ? 'ปิดกราฟ' : 'ดูกราฟผล'}
                </button>
              )}
            </div>
          </div>
          {selected === plan.id && (evidence ? <EvidenceChart evidence={evidence} status={plan.status} />
            : <p role="status" className={styles.sectionSub}>{evidenceError || 'กำลังโหลดกราฟผล'}</p>)}
        </div>
      ))}
      {!plans.length && <p className={styles.sectionSub}>{ownOnly ? 'คุณยังไม่ได้ส่งแผนใน 21 วันที่ผ่านมา' : 'ยังไม่มีแผนใน 21 วันที่ผ่านมา'}</p>}
    </section>
  );
}
