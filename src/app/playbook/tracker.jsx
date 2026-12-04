'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { marketHref, marketPage, scanDeskHref } from '../../markets/market-pages.mjs';
import { PLAYBOOK_ROUNDS, playbookHref } from '../../playbook/links.mjs';
import { formatPlaybookProofForLine, renderPlaybookProofCardPng } from '../../playbook/share-proof.mjs';
import { formatPlaybookLineSummary } from '../../market-data/line-share.mjs';
import { pollAfterCompletion } from '../../monitor/poll.mjs';
import InstrumentLogo from '../../components/monitor/instrument-logo.jsx';
import styles from './playbook.module.css';

const number = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 4 });
const percentage = new Intl.NumberFormat('th-TH', { signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' });

const statusLabels = {
  WAITING: '⏳ รอเข้าโซน',
  ENTERED: '⚡ เข้าแผนแล้ว',
  TARGET: '🎯 ถึงเป้า TP1',
  STOP: '🛑 แตะจุดคัท SL',
  REVIEW: '🔍 รอตรวจสอบ',
  EXPIRED: '⌛ หมดอายุ · ยังไม่เข้า',
  ENDED: '✓ ครบเวลาติดตาม',
};

const dataLabels = {
  PENDING: 'รอแท่งปิด 15 นาทีหลังส่งโพย',
  GAP: 'ข้อมูลแท่งขาดช่วง · รอตรวจสถานะ',
  UNAVAILABLE: 'แหล่งราคายังไม่พร้อม',
  CALENDAR_UNKNOWN: 'รอยืนยันปฏิทินตลาด',
};

function time(value) {
  return value == null ? '—' : date.format(new Date(value));
}

function PriceTrackBar({ sl, entry, current, tp1 }) {
  const slN = Number(sl);
  const entryN = Number(entry);
  const tpN = Number(tp1);
  const curN = Number(current);
  if (![slN, entryN, tpN, curN].every(Number.isFinite) || tpN <= slN) return null;

  const span = tpN - slN;
  const entryPct = Math.max(4, Math.min(96, ((entryN - slN) / span) * 100));
  const nowPct = Math.max(3, Math.min(97, ((curN - slN) / span) * 100));

  return (
    <div className={styles.rangeWrap}>
      <div className={styles.rangeLabels}>
        <span>SL {number.format(slN)}</span>
        <span>Entry {number.format(entryN)}</span>
        <span className={styles.rangeNow}>ล่าสุด {number.format(curN)}</span>
        <span>TP1 {number.format(tpN)}</span>
      </div>
      <div className={styles.rangeTrack}>
        <div className={styles.rangeGradient} />
        <span className={styles.rangeEntryDot} style={{ left: `${entryPct}%` }} title={`จุดเข้า ${number.format(entryN)}`} />
        <span className={styles.rangeNowDot} style={{ left: `${nowPct}%` }} title={`ราคาล่าสุด ${number.format(curN)}`} />
      </div>
    </div>
  );
}

function getTrackerZoneMeta(pick) {
  if (!pick || !['WAITING', 'ENTERED'].includes(pick.status)) return null;
  const entry = Number(pick.entry);
  const price = Number(pick.latestPrice ?? pick.referencePrice);
  const sl = Number(pick.sl);
  if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(price) || price <= 0) return null;
  if (Number.isFinite(sl) && sl > 0 && price <= sl) {
    return { tone: 'stop', label: '🔴 หลุดแนวคัท SL · ไม่เข้าเพิ่ม' };
  }
  const diffPct = ((price - entry) / entry) * 100;
  if (diffPct <= 2.0) {
    return { tone: 'ok', label: '🟢 อยู่ในโซนเข้าได้ (ห่าง Entry ไม่เกิน +2%)' };
  }
  if (diffPct <= 5.0) {
    return { tone: 'chase', label: `🟡 เลยโซน (+${diffPct.toFixed(1)}%) ห้ามไล่ราคา รอย่อ` };
  }
  return { tone: 'far', label: `🟠 วิ่งไกลแล้ว (+${diffPct.toFixed(1)}%) รอย่อตามแผน` };
}

function Plan({ market, pick }) {
  const currency = market === 'us' ? 'USD' : '฿';
  const formatPrice = (value) => (value == null ? '—' : market === 'us' ? `$${number.format(value)}` : `฿${number.format(value)}`);
  const currentRef = pick.latestPrice ?? pick.referencePrice;
  const zone = getTrackerZoneMeta(pick);

  return (
    <article className={styles.plan} data-status={pick.status}>
      <div className={styles.planHeader}>
        <div className={styles.planIdentity}>
          <InstrumentLogo asset={{ market, symbol: pick.symbol }} />
          <div>
            <Link className={styles.symbolLink} href={marketHref(market, pick.symbol) + '#chart-panel'}>
              <strong>{pick.symbol}</strong>
              <span className={styles.kind} data-kind={pick.kind}>
                {pick.kind === 'continued' ? 'เฝ้าต่อ' : 'แผนใหม่'}
              </span>
            </Link>
            <small className={styles.refMeta}>
              อ้างอิงตอนส่ง {formatPrice(pick.referencePrice)}
            </small>
          </div>
        </div>
        <span className={styles.status} data-status={pick.status}>
          {statusLabels[pick.status] || pick.status}
        </span>
      </div>

      {zone && (
        <div className={styles.entryZonePill} data-tone={zone.tone}>
          {zone.label}
        </div>
      )}

      <div className={styles.move}>
        <div>
          <small>เปลี่ยนแปลงจากตอนส่งโพย</small>
          <strong data-direction={Math.sign(pick.changePct ?? 0)}>
            {pick.changePct == null ? '—' : `${percentage.format(pick.changePct)}%`}
          </strong>
        </div>
        <div className={styles.latestReadout}>
          <small>ปิดแท่งล่าสุด</small>
          <b>{formatPrice(pick.latestPrice)}</b>
        </div>
      </div>

      <div className={styles.priceBox}>
        <div>
          <span>🟢 จุดเข้า Entry</span>
          <strong>{formatPrice(pick.entry)}</strong>
        </div>
        <div>
          <span>🎯 เป้า TP1</span>
          <strong className={styles.toneGreen}>{formatPrice(pick.tp1)}</strong>
        </div>
        <div>
          <span>🔴 จุดคัท SL</span>
          <strong className={styles.toneRed}>{formatPrice(pick.sl)}</strong>
        </div>
      </div>

      <PriceTrackBar sl={pick.sl} entry={pick.entry} current={currentRef} tp1={pick.tp1} />

      <div className={styles.times}>
        {pick.referenceAt && (
          <span>📌 แท่งอ้างอิง ({pick.referenceFrame === '15m' ? '15 นาที' : 'ผลสแกน'}): {time(pick.referenceAt)}</span>
        )}
        {pick.latestAt && <span>🕒 ปิดแท่ง 15 นาทีล่าสุด: {time(pick.latestAt)}</span>}
        {pick.kind === 'continued' && <span>🔄 เริ่มติดตามแผน: {time(pick.startedAt)}</span>}
        {pick.enteredAt && <span>⚡ ตรวจพบจุดเข้า: {time(pick.enteredAt)}</span>}
        {pick.outcomeAt && <span>🏁 อัปเดตสถานะ: {time(pick.outcomeAt)}</span>}
        {['WAITING', 'ENTERED'].includes(pick.status) && pick.expiresAt && (
          <span>⏳ ติดตามถึง: {time(pick.expiresAt)}</span>
        )}
        {pick.status === 'REVIEW' && <span>⚠️ แท่งเดียวแตะหลายระดับ จึงยังสรุปลำดับไม่ได้</span>}
        {dataLabels[pick.dataState] && <span>ℹ️ {dataLabels[pick.dataState]}</span>}
      </div>

      <div className={styles.planFooter}>
        <span className={styles.currencyHint}>หน่วย: {currency}</span>
        <Link className={styles.chartCta} href={marketHref(market, pick.symbol) + '#chart-panel'}>
          เปิดกราฟตรวจแผน ↗
        </Link>
      </div>
    </article>
  );
}

export default function PlaybookTracker({ market, post, initialPosts, initialScorecard = null }) {
  const [posts, setPosts] = useState(initialPosts);
  const [scorecard, setScorecard] = useState(initialScorecard);
  const [problem, setProblem] = useState('');
  const [copiedPostId, setCopiedPostId] = useState('');
  const [copiedProof, setCopiedProof] = useState(false);
  const [savedPng, setSavedPng] = useState(false);

  const stats = posts.reduce(
    (acc, item) => {
      for (const p of item.picks || []) {
        acc.total += 1;
        if (p.status === 'TARGET') acc.target += 1;
        else if (p.status === 'ENTERED') acc.entered += 1;
        else if (p.status === 'WAITING') acc.waiting += 1;
        else if (p.status === 'STOP') acc.stop += 1;
      }
      return acc;
    },
    { total: 0, target: 0, entered: 0, waiting: 0, stop: 0 }
  );

  const closedDecided = stats.target + stats.stop;
  const winRate = closedDecided > 0 ? `${((stats.target / closedDecided) * 100).toFixed(0)}%` : 'รอปิดไม้';

  const copyPostToLine = (item) => {
    const text = formatPlaybookLineSummary({
      market,
      roundLabel: PLAYBOOK_ROUNDS[item.round] || item.round,
      picks: item.picks || [],
      postId: item.id,
    });
    navigator.clipboard?.writeText(text);
    setCopiedPostId(item.id);
    setTimeout(() => setCopiedPostId((prev) => (prev === item.id ? '' : prev)), 2000);
  };

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ market });
    if (post) query.set('post', post);
    async function refresh() {
      try {
        const response = await fetch('/api/playbook?' + query, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          cache: 'no-store',
        });
        if (response.status === 403) {
          setPosts([]);
          setProblem('สิทธิ์ดูโพยหมดอายุ กรุณาตรวจสิทธิ์สมาชิก');
          return;
        }
        if (!response.ok) throw Error('PLAYBOOK_REFRESH_FAILED');
        const data = await response.json();
        setPosts(data.posts);
        if (data.scorecard) setScorecard(data.scorecard);
        setProblem('');
      } catch (error) {
        if (error.name !== 'AbortError') setProblem('รออัปเดตข้อมูล · แสดงสถานะจากรอบล่าสุดที่อ่านได้');
      }
    }
    const stop = pollAfterCompletion(refresh);
    return () => {
      stop();
      controller.abort();
    };
  }, [market, post]);

  return (
    <div className={styles.trackerWrap}>
      <div className={styles.intro}>
        <span>🕒 อัปเดตอัตโนมัติจากแท่งปิด 15 นาที (หน่วง ≥ 15 นาที · เวลาไทย)</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {posts.length > 0 && (
            <>
              <button
                type="button"
                className={styles.copyLineBtn}
                onClick={() => {
                  const text = formatPlaybookProofForLine({
                    market,
                    posts,
                    mode: 'proof',
                    appOrigin: typeof window !== 'undefined' && !/127\.0\.0\.1|localhost/.test(window.location.origin) ? window.location.origin : 'https://nugaom.io',
                  });
                  navigator.clipboard?.writeText(text);
                  setCopiedProof(true);
                  setTimeout(() => setCopiedProof(false), 2200);
                }}
              >
                {copiedProof ? '✓ คัดลอกสรุปผลงานส่ง Telegram แล้ว!' : '📋 Copy สรุปผลงานส่ง Telegram'}
              </button>
              <button
                type="button"
                className={styles.openRoundLink}
                style={{ cursor: 'pointer', background: 'rgba(242,190,98,0.14)', border: '1px solid rgba(242,190,98,0.42)', color: '#f8d48b' }}
                onClick={() => {
                  const url = renderPlaybookProofCardPng({ market, posts, mode: 'proof' });
                  if (!url) return;
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `nugaom-${market}-proof-${new Date().toISOString().slice(0, 10)}.png`;
                  a.click();
                  setSavedPng(true);
                  setTimeout(() => setSavedPng(false), 2200);
                }}
              >
                {savedPng ? '✓ โหลดรูป PNG แล้ว!' : '🖼️ โหลดการ์ดอวดผลงาน PNG'}
              </button>
            </>
          )}
          {post && (
            <Link className={styles.viewAllLink} href={playbookHref(market)}>
              ← ดูโพยรอบล่าสุดทั้งหมด
            </Link>
          )}
        </div>
      </div>

      {scorecard && scorecard.totalPlans > 0 && (
        <section className={styles.scorecardBox} aria-label="สถิติสะสมทั้งหมดและรายเดือนของโพยที่ส่งจริง">
          <div className={styles.scorecardHead}>
            <div>
              <span className={styles.scorecardEyebrow}>ALL-TIME &amp; MONTHLY FORWARD SCORECARD</span>
              <h2>📊 สถิติสะสมทั้งหมดของโพยจริง ({marketPage(market).label})</h2>
            </div>
            <span className={styles.scorecardMeta}>
              ส่งแล้ว {scorecard.totalPosts} รอบ · รวม {scorecard.totalPlans} แผนหุ้น
            </span>
          </div>

          <div className={styles.scorecardStats}>
            <div className={styles.scorecardCell}>
              <span>Win Rate จริง (ปิดแล้ว {scorecard.resolved})</span>
              <strong style={{ color: (scorecard.winRatePct ?? 0) >= 55 ? '#34d399' : '#f8fafc' }}>
                {scorecard.winRatePct == null ? 'รอปิดไม้แรก' : `${scorecard.winRatePct}%`}
              </strong>
              <small>TP1 {scorecard.target} · SL {scorecard.stop}</small>
            </div>
            <div className={styles.scorecardCell}>
              <span>ผลตอบแทนเฉลี่ย (ไม้ที่เข้าแผน)</span>
              <strong style={{ color: (scorecard.avgReturnPct ?? 0) >= 0 ? '#34d399' : '#fb7185' }}>
                {scorecard.avgReturnPct == null ? '—' : `${scorecard.avgReturnPct >= 0 ? '+' : ''}${scorecard.avgReturnPct}%`}
              </strong>
              <small>เทียบราคา Entry จริง</small>
            </div>
            <div className={styles.scorecardCell}>
              <span>กำลังรันตามแผน (Entered)</span>
              <strong style={{ color: '#38bdf8' }}>{scorecard.entered}</strong>
              <small>รอแตะโซนเข้า {scorecard.waiting} ตัว</small>
            </div>
            <div className={styles.scorecardCell}>
              <span>หมดอายุ / ครบเวลา</span>
              <strong>{scorecard.expired + scorecard.ended}</strong>
              <small>ไม่เข้า {scorecard.expired} · ครบเวลา {scorecard.ended}</small>
            </div>
          </div>

          {scorecard.monthly?.length > 0 && (
            <div className={styles.monthlyWrap}>
              <table className={styles.monthlyTable} aria-label="สถิติโพยรายเดือน">
                <thead>
                  <tr>
                    <th>เดือน</th>
                    <th>รอบที่ส่ง</th>
                    <th>จำนวนแผน</th>
                    <th>เข้าแผนแล้ว</th>
                    <th>🎯 ชนะ TP1</th>
                    <th>🛑 คัท SL</th>
                    <th>Win Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {scorecard.monthly.map((m) => (
                    <tr key={m.key}>
                      <td><b>{m.label}</b></td>
                      <td>{m.posts} รอบ</td>
                      <td>{m.plans}</td>
                      <td style={{ color: '#38bdf8' }}>{m.entered}</td>
                      <td style={{ color: '#34d399', fontWeight: 700 }}>{m.target}</td>
                      <td style={{ color: '#fb7185' }}>{m.stop}</td>
                      <td><b>{m.winRatePct == null ? '—' : `${m.winRatePct}%`}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {stats.total > 0 && (
        <section className={styles.kpiGrid} aria-label="สรุปสถานะโพยที่แสดง">
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>โพยที่กำลังติดตาม</span>
            <strong className={styles.kpiVal}>{stats.total}</strong>
            <small>รอเข้า {stats.waiting} ตัว</small>
          </div>
          <div className={`${styles.kpiCard} ${styles.kpiGreen}`}>
            <span className={styles.kpiLabel}>🎯 ถึงเป้า TP1</span>
            <strong className={styles.kpiVal}>{stats.target}</strong>
            <small>Win Rate: {winRate}</small>
          </div>
          <div className={`${styles.kpiCard} ${styles.kpiBlue}`}>
            <span className={styles.kpiLabel}>⚡ เข้าแผนแล้ว</span>
            <strong className={styles.kpiVal}>{stats.entered}</strong>
            <small>กำลังรันตามแผน</small>
          </div>
          <div className={`${styles.kpiCard} ${styles.kpiRed}`}>
            <span className={styles.kpiLabel}>🛑 แตะจุดคัท SL</span>
            <strong className={styles.kpiVal}>{stats.stop}</strong>
            <small>คุมความเสี่ยงตามกรอบ</small>
          </div>
        </section>
      )}

      {problem && (
        <p role="status" className={styles.problemBanner}>
          ⚠️ {problem}
        </p>
      )}

      {!posts.length && !problem && (
        <section className={styles.emptyCard} aria-label="สถานะรอบส่งโพยอัตโนมัติ">
          <div className={styles.emptyIconWrap}>
            <span className={styles.emptyRadarPulse} aria-hidden="true" />
            <span className={styles.emptyIcon}>📡</span>
          </div>
          <h2>ยังไม่พบโพยที่ส่งสำเร็จ{post ? 'สำหรับลิงก์นี้' : `ในตลาด${marketPage(market).label}`}</h2>
          <p className={styles.emptyDesc}>
            ระบบส่งโพยอัตโนมัติทำงานทุกวันจันทร์–ศุกร์ (เวลาไทย) เมื่อถึงรอบ ระบบจะบันทึกหุ้นที่เข้าแผนพร้อมราคาอ้างอิงและอัปเดตผลจริงไว้ที่หน้านี้ทันที
          </p>

          <div className={styles.emptyTimeline}>
            {market === 'us' ? (
              <>
                <div className={styles.timelineItem}>
                  <b>🌙 19:30 น.</b>
                  <span>คัดหุ้น US ก่อนเปิดตลาด</span>
                </div>
                <div className={styles.timelineItem}>
                  <b>🇺🇸 21:30 น.</b>
                  <span>ตรวจแท่ง 15 นาทีหลังเปิดจริง</span>
                </div>
                <div className={styles.timelineItem}>
                  <b>☀️ 06:00 น.</b>
                  <span>บันทึกสรุปผลปิดตลาดสหรัฐ</span>
                </div>
              </>
            ) : (
              <>
                <div className={styles.timelineItem}>
                  <b>🌅 09:30 น.</b>
                  <span>ส่งโพยเปิดตลาดเช้า (3 ตัวเด่น)</span>
                </div>
                <div className={styles.timelineItem}>
                  <b>☀️ 13:30 น.</b>
                  <span>อัปเดตโพยและเช็คสถานะรอบบ่าย</span>
                </div>
                <div className={styles.timelineItem}>
                  <b>🌙 17:30 น.</b>
                  <span>ส่งโพยการบ้านหลังตลาดปิด</span>
                </div>
              </>
            )}
          </div>

          <div className={styles.emptyActions}>
            <Link className={styles.emptyPrimaryBtn} href={scanDeskHref(market)}>
              🎯 ไปดูการ์ดเรดาร์ &amp; สแกนสด{marketPage(market).label} ตอนนี้ ↗
            </Link>
            <Link className={styles.emptySecondaryBtn} href="/thai">
              🇹🇭 เรดาร์หุ้นไทย
            </Link>
            <Link className={styles.emptySecondaryBtn} href="/dr">
              🌏 เรดาร์ DR80
            </Link>
            <Link className={styles.emptySecondaryBtn} href="/us">
              🇺🇸 เรดาร์หุ้นสหรัฐฯ
            </Link>
          </div>
        </section>
      )}

      {posts.map((item) => (
        <section key={item.id} className={styles.post}>
          <div className={styles.postHeader}>
            <div className={styles.postTitleGroup}>
              <span className={styles.roundBadge}>📡 {PLAYBOOK_ROUNDS[item.round] || item.round}</span>
              <h2>โพยที่ส่งจริง · {item.picks?.length || 0} แผน</h2>
              <span className={styles.publishedAt}>ส่งเมื่อ {time(item.publishedAt)}</span>
            </div>
            <div className={styles.postActions}>
              <button type="button" className={styles.copyLineBtn} onClick={() => copyPostToLine(item)}>
                {copiedPostId === item.id ? '✓ คัดลอกโพยส่ง Telegram แล้ว!' : '📋 Copy โพยส่ง Telegram'}
              </button>
              {!post && (
                <Link className={styles.openRoundLink} href={playbookHref(market, item.id)}>
                  ลิงก์โพยรอบนี้ ↗
                </Link>
              )}
            </div>
          </div>
          <div className={styles.plans}>
            {item.picks.map((pick) => (
              <Plan key={pick.symbol} market={market} pick={pick} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
