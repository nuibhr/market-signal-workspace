'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { marketHref } from '../../markets/market-pages.mjs';
import { PLAYBOOK_ROUNDS, playbookHref } from '../../playbook/links.mjs';
import { formatPlaybookLineSummary } from '../../market-data/line-share.mjs';
import { pollAfterCompletion } from '../../monitor/poll.mjs';
import styles from './playbook.module.css';

const number = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 4 });
const percentage = new Intl.NumberFormat('th-TH', { signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' });
const statusLabels = {
  WAITING: 'รอเข้า',
  ENTERED: 'เข้าแล้ว',
  TARGET: 'ถึงเป้า',
  STOP: 'โดนคัท',
  REVIEW: 'รอตรวจสอบ',
  EXPIRED: 'หมดอายุ · ยังไม่เข้า',
  ENDED: 'ครบเวลาติดตาม',
};
const dataLabels = {
  PENDING: 'รอแท่งปิดหลังส่งโพย',
  GAP: 'ข้อมูลแท่งขาดช่วง · รอตรวจสถานะ',
  UNAVAILABLE: 'แหล่งราคายังไม่พร้อม',
  CALENDAR_UNKNOWN: 'รอยืนยันปฏิทินตลาด',
};

function time(value) {
  return value == null ? '—' : date.format(new Date(value));
}

function Plan({ market, pick }) {
  const currency = market === 'us' ? 'USD' : '฿';
  function price(value) {
    return value == null ? '—' : number.format(value) + ' ' + currency;
  }
  return <article className={styles.plan}>
    <div className={styles.planHeader}>
      <Link href={marketHref(market, pick.symbol) + '#chart-panel'}>{pick.symbol}<span className={styles.chartLink}>ดูกราฟ ↗</span></Link>
      <span className={styles.kind} data-kind={pick.kind}>{pick.kind === 'continued' ? 'เฝ้าต่อ' : 'แผนใหม่'}</span>
    </div>
    <div className={styles.move}>
      <div><small>เปลี่ยนจากราคาอ้างอิง</small>
        <strong data-direction={Math.sign(pick.changePct ?? 0)}>{pick.changePct == null ? '—' : percentage.format(pick.changePct) + '%'}</strong>
      </div>
      <span className={styles.status} data-status={pick.status}>{statusLabels[pick.status]}</span>
    </div>
    <dl className={styles.prices}>
      <div><dt>อ้างอิงตอนส่ง</dt><dd>{price(pick.referencePrice)}</dd></div>
      <div><dt>ปิดแท่งล่าสุดที่ตรวจ</dt><dd>{price(pick.latestPrice)}</dd></div>
      <div><dt>จุดเข้า</dt><dd>{price(pick.entry)}</dd></div>
      <div><dt>เป้าแรก</dt><dd>{price(pick.tp1)}</dd></div>
      <div><dt>คัท</dt><dd>{price(pick.sl)}</dd></div>
    </dl>
    <div className={styles.times}>
      {pick.referenceAt && <span>แท่งอ้างอิง {pick.referenceFrame === '15m' ? '15 นาที' : 'จากผลสแกน'} {time(pick.referenceAt)}</span>}
      {pick.latestAt && <span>ปิดแท่ง 15 นาที {time(pick.latestAt)}</span>}
      {pick.kind === 'continued' && <span>เริ่มแผน {time(pick.startedAt)}</span>}
      {pick.enteredAt && <span>ตรวจพบจุดเข้า {time(pick.enteredAt)}</span>}
      {pick.outcomeAt && <span>อัปเดตสถานะ {time(pick.outcomeAt)}</span>}
      {['WAITING', 'ENTERED'].includes(pick.status) && pick.expiresAt && <span>ติดตามถึง {time(pick.expiresAt)}</span>}
      {pick.status === 'REVIEW' && <span>แท่งเดียวแตะหลายระดับ จึงยังสรุปลำดับไม่ได้</span>}
      {dataLabels[pick.dataState] && <span>{dataLabels[pick.dataState]}</span>}
    </div>
  </article>;
}

export default function PlaybookTracker({ market, post, initialPosts }) {
  const [posts, setPosts] = useState(initialPosts);
  const [problem, setProblem] = useState('');
  const [copiedPostId, setCopiedPostId] = useState('');
  const stats = posts.reduce((acc, item) => {
    for (const p of item.picks || []) {
      acc.total += 1;
      if (p.status === 'TARGET') acc.target += 1;
      else if (p.status === 'ENTERED') acc.entered += 1;
      else if (p.status === 'WAITING') acc.waiting += 1;
      else if (p.status === 'STOP') acc.stop += 1;
    }
    return acc;
  }, { total: 0, target: 0, entered: 0, waiting: 0, stop: 0 });
  const copyPostToLine = (item) => {
    const text = formatPlaybookLineSummary({
      market,
      roundLabel: PLAYBOOK_ROUNDS[item.round] || item.round,
      picks: item.picks || [],
      postId: item.id,
    });
    navigator.clipboard?.writeText(text);
    setCopiedPostId(item.id);
    setTimeout(() => setCopiedPostId(prev => prev === item.id ? '' : prev), 2000);
  };
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ market });
    if (post) query.set('post', post);
    async function refresh() {
      try {
        const response = await fetch('/api/playbook?' + query, { signal: controller.signal, cache: 'no-store' });
        if (response.status === 403) {
          setPosts([]);
          setProblem('สิทธิ์ดูโพยหมดอายุ กรุณาตรวจสิทธิ์สมาชิก');
          return;
        }
        if (!response.ok) throw Error('PLAYBOOK_REFRESH_FAILED');
        const data = await response.json();
        setPosts(data.posts);
        setProblem('');
      } catch (error) {
        if (error.name !== 'AbortError') setProblem('รออัปเดตข้อมูล · แสดงสถานะจากรอบล่าสุดที่อ่านได้');
      }
    }
    const stop = pollAfterCompletion(refresh);
    return () => { stop(); controller.abort(); };
  }, [market, post]);

  return <>
    <div className={styles.intro}>
      <p>อัปเดตจากแท่งปิด 15 นาทีที่หน่วงอย่างน้อย 15 นาที · เวลาไทย</p>
      {post && <Link href={playbookHref(market)}>ดูโพยล่าสุด</Link>}
    </div>
    {stats.total > 0 && (
      <div className={styles.summaryStrip} aria-label="สรุปสถานะโพยที่แสดง">
        <span>ทั้งหมด <b>{stats.total}</b></span>
        <span data-tone="target">ถึงเป้า 🎯 <b>{stats.target}</b></span>
        <span data-tone="entered">เข้าแล้ว <b>{stats.entered}</b></span>
        <span>รอเข้า <b>{stats.waiting}</b></span>
        <span data-tone="stop">โดนคัท <b>{stats.stop}</b></span>
      </div>
    )}
    {problem && <p role="status">{problem}</p>}
    {!posts.length && !problem && <p className={styles.empty}>ยังไม่พบโพยที่ส่งสำเร็จ{post ? 'สำหรับลิงก์นี้' : 'ในตลาดนี้'}</p>}
    {posts.map(item => <section key={item.id} className={styles.post}>
      <div className={styles.postHeader}>
        <h2>{PLAYBOOK_ROUNDS[item.round]}</h2>
        <span>ส่ง {time(item.publishedAt)}</span>
        <button type="button" className={styles.copyLineBtn} onClick={() => copyPostToLine(item)}>
          {copiedPostId === item.id ? '✓ คัดลอกโพยส่ง LINE แล้ว!' : '📲 Copy โพยส่ง LINE'}
        </button>
        {!post && <Link href={playbookHref(market, item.id)}>เปิดโพยรอบนี้ ↗</Link>}
      </div>
      <div className={styles.plans}>{item.picks.map(pick => <Plan key={pick.symbol} market={market} pick={pick} />)}</div>
    </section>)}
  </>;
}
