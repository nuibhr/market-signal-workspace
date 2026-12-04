'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { marketPage } from '../../markets/market-pages.mjs';
import { PLAYBOOK_ROUNDS, playbookHref } from '../../playbook/links.mjs';
import {
  buildSentPlaybookSpeech,
  formatPlaybookPrice,
  formatPlaybookProofForLine,
  formatPlaybookTime,
  renderPlaybookProofCardPng,
  summarizePlaybookProof,
} from '../../playbook/share-proof.mjs';
import { createSignalSpeaker, stopAllSignalSpeech } from '../../auto-pick/speech.mjs';
import styles from './sent-playbook-banner.module.css';

const pctFmt = new Intl.NumberFormat('th-TH', { signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2 });

const STATUS_SHORT = {
  WAITING: '⏳ รอเข้า',
  ENTERED: '⚡ เข้าแผน',
  TARGET: '🎯 ถึงเป้า',
  STOP: '🛑 คัท SL',
  REVIEW: '🔍 รอตรวจ',
  EXPIRED: '⌛ หมดรอบ',
  ENDED: '✓ จบรอบ',
};

function getEntryZoneMeta(pick) {
  if (!pick || !['WAITING', 'ENTERED'].includes(pick.status)) return null;
  const entry = Number(pick.entry);
  const price = Number(pick.latestPrice ?? pick.referencePrice);
  const sl = Number(pick.sl);
  if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(price) || price <= 0) return null;
  if (Number.isFinite(sl) && sl > 0 && price <= sl) {
    return { tone: 'stop', label: '🔴 หลุดแนวคัท' };
  }
  const diffPct = ((price - entry) / entry) * 100;
  if (diffPct <= 2.0) {
    return { tone: 'ok', label: '🟢 ในโซนเข้าได้' };
  }
  if (diffPct <= 5.0) {
    return { tone: 'chase', label: `🟡 เลยโซน (+${diffPct.toFixed(1)}%) ห้ามไล่` };
  }
  return { tone: 'far', label: `🟠 วิ่งไกล (+${diffPct.toFixed(1)}%) รอย่อ` };
}

export default function SentPlaybookBanner({ market, enabled = true, onSelectSymbol }) {
  const [state, setState] = useState({ status: 'loading', posts: [] });
  const [viewMode, setViewMode] = useState('latest'); // 'latest' | 'proof'
  const [copiedMode, setCopiedMode] = useState('');
  const [pngSaved, setPngSaved] = useState(false);
  const [speechState, setSpeechState] = useState('idle');
  const speakerRef = useRef(null);

  const page = marketPage(market);
  const href = playbookHref(market);
  const accentStyle = { '--pb-accent': page.accent, '--pb-rgb': page.rgb };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    speakerRef.current = createSignalSpeaker(window, setSpeechState);
    return () => {
      speakerRef.current?.stop();
      stopAllSignalSpeech(window);
    };
  }, []);

  useEffect(() => {
    if (!['thai', 'dr', 'us'].includes(market)) return undefined;
    if (!enabled) {
      setState({ status: 'locked', posts: [] });
      return undefined;
    }
    const controller = new AbortController();
    fetch(`/api/playbook?market=${encodeURIComponent(market)}`, { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        if (controller.signal.aborted) return;
        if (res.status === 403) {
          setState({ status: 'locked', posts: [] });
          return;
        }
        if (!res.ok) {
          setState({ status: 'empty', posts: [] });
          return;
        }
        const data = await res.json();
        const posts = Array.isArray(data?.posts) ? data.posts : [];
        setState({ status: posts.length ? 'ready' : 'empty', posts });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'empty', posts: [] });
      });
    return () => controller.abort();
  }, [market, enabled]);

  const summary = useMemo(() => summarizePlaybookProof(state.posts), [state.posts]);
  const latest = summary.latestPost;

  function handleCopyLine(mode) {
    if (!state.posts.length) return;
    const text = formatPlaybookProofForLine({
      market,
      posts: state.posts,
      mode,
      appOrigin: typeof window !== 'undefined' && !/127\.0\.0\.1|localhost/.test(window.location.origin)
        ? window.location.origin
        : 'https://nugaom.io',
    });
    navigator.clipboard?.writeText(text);
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode((cur) => (cur === mode ? '' : cur)), 2200);
  }

  function handleDownloadPng(mode) {
    if (!state.posts.length) return;
    const dataUrl = renderPlaybookProofCardPng({ market, posts: state.posts, mode });
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `nugaom-${market}-${mode}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    setPngSaved(true);
    setTimeout(() => setPngSaved(false), 2400);
  }

  function handleSpeakLatest() {
    if (!latest || !speakerRef.current) return;
    if (speechState === 'speaking') {
      speakerRef.current.stop();
      return;
    }
    speakerRef.current.unlock?.();
    speakerRef.current.play(buildSentPlaybookSpeech({ market, post: latest }));
  }

  if (state.status === 'locked') {
    return (
      <section className={styles.banner} style={accentStyle} aria-label={`โพยที่ส่งจริง ${page.label}`}>
        <div className={styles.compactRow}>
          <div className={styles.titleGroup}>
            <div className={styles.eyebrowRow}>
              <span className={styles.liveBadge}><span className={styles.liveDot} /> โพยที่ส่งจริง &amp; ผลงานพิสูจน์ได้ · {page.label}</span>
              <span className={styles.sentTime}>บันทึกเวลาส่งจริงจากแท่งปิด 15 นาที</span>
            </div>
            <h2 className={styles.title}>ติดตามโพยหลักที่ระบบส่งจริง + สรุปผลงาน ({page.label})</h2>
            <p className={styles.subtitle}>
              ชุดโพยที่ส่งเข้ากลุ่มจะล็อกจุดเข้า เป้า TP1 และจุดคัท SL ไว้ชัดเจน ตรงกันระหว่างหน้าหลัก หน้าติดตามโพยจริง และการ์ดแชร์กลุ่ม LINE
            </p>
          </div>
          <div className={styles.actions}>
            <Link className={styles.quantLink} href={`/backtest?market=${encodeURIComponent(market)}`}>
              📊 Quant Backtest ↗
            </Link>
            <Link className={`${styles.ctaLink} playbook-shortcut`} href={href}>
              ติดตามโพยที่ส่งจริง ↗
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (state.status === 'loading') {
    return (
      <section className={styles.banner} style={accentStyle} aria-label={`กำลังโหลดโพยที่ส่งจริง ${page.label}`}>
        <div className={styles.compactRow}>
          <div className={styles.titleGroup}>
            <span className={styles.liveBadge}><span className={styles.liveDot} /> กำลังเชื่อมโพยที่ส่งจริงและสรุปผลงาน ({page.label})…</span>
          </div>
          <div className={styles.actions}>
            <Link className={styles.quantLink} href={`/backtest?market=${encodeURIComponent(market)}`}>
              📊 Quant Backtest ↗
            </Link>
            <Link className={`${styles.ctaLink} playbook-shortcut`} href={href}>
              ติดตามโพยที่ส่งจริง ↗
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (state.status === 'empty' || !latest?.picks?.length) {
    return (
      <section className={styles.banner} style={accentStyle} aria-label={`โพยที่ส่งจริง ${page.label}`}>
        <div className={styles.compactRow}>
          <div className={styles.titleGroup}>
            <div className={styles.eyebrowRow}>
              <span className={styles.liveBadge}><span className={styles.liveDot} /> โพยที่ส่งจริง · {page.label}</span>
              <span className={styles.sentTime}>
                {market === 'us' ? 'รอบคัด 19:30 น. · ติดตาม 21:30 น. / 06:00 น.' : 'รอบคัด 09:30 น. · 13:30 น. · 17:30 น.'}
              </span>
            </div>
            <p className={styles.subtitle}>
              เมื่อระบบส่งโพยรอบถัดไป รายชื่อหุ้นชุดหลักพร้อมจุดเข้า-เป้า-คัทและการ์ดแชร์กลุ่ม LINE จะแสดงที่นี่ตรงกับหน้าติดตามโพยจริงทันที
            </p>
          </div>
          <div className={styles.actions}>
            <Link className={styles.quantLink} href={`/backtest?market=${encodeURIComponent(market)}`}>
              📊 Quant Backtest ↗
            </Link>
            <Link className={`${styles.ctaLink} playbook-shortcut`} href={href}>
              ติดตามโพยที่ส่งจริง ↗
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const roundLabel = PLAYBOOK_ROUNDS[latest.round] || latest.round;
  const activePicks = viewMode === 'proof' ? summary.featured : latest.picks;

  return (
    <section className={styles.banner} style={accentStyle} aria-label={`ศูนย์โพยจริงและผลงาน ${page.label}`}>
      {/* Mode Switcher + Quick Share Actions */}
      <div className={styles.topBar}>
        <div className={styles.modeTabs} role="tablist" aria-label="สลับมุมมองโพยล่าสุดหรือสรุปผลงาน">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'latest'}
            className={`${styles.modeTab} ${viewMode === 'latest' ? styles.modeTabActive : ''}`}
            onClick={() => setViewMode('latest')}
          >
            📡 โพยรอบล่าสุด ({latest.picks.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'proof'}
            className={`${styles.modeTab} ${viewMode === 'proof' ? styles.modeTabActive : ''}`}
            onClick={() => setViewMode('proof')}
          >
            🏆 ผลงานจริง &amp; แชร์ LINE {summary.targetCount > 0 ? `(${summary.targetCount} TP1)` : `(${summary.totalPlans})`}
          </button>
        </div>

        <div className={styles.actions}>
          {viewMode === 'latest' && (
            <button type="button" className={styles.actionBtn} onClick={handleSpeakLatest}>
              {speechState === 'speaking' ? '⏹ หยุดเสียง' : '🔊 ฟังเสียงโพยนี้'}
            </button>
          )}
          <button type="button" className={styles.copyBtn} onClick={() => handleCopyLine(viewMode)}>
            {copiedMode === viewMode
              ? '✓ คัดลอกพร้อมส่ง LINE แล้ว!'
              : viewMode === 'proof'
                ? '📲 Copy สรุปผลงานส่ง LINE'
                : '📲 Copy โพยส่ง LINE'}
          </button>
          <button type="button" className={styles.pngBtn} onClick={() => handleDownloadPng(viewMode)}>
            {pngSaved ? '✓ บันทึกรูป PNG แล้ว!' : '🖼️ โหลดการ์ด PNG'}
          </button>
          <Link className={styles.quantLink} href={`/backtest?market=${encodeURIComponent(market)}`}>
            📊 Quant Backtest ↗
          </Link>
          <Link className={`${styles.ctaLink} playbook-shortcut`} href={href}>
            ติดตามโพยทั้งหมด ↗
          </Link>
        </div>
      </div>

      {/* Header Copy */}
      <div className={styles.header}>
        {viewMode === 'latest' ? (
          <div className={styles.titleGroup}>
            <div className={styles.eyebrowRow}>
              <span className={styles.liveBadge}>
                <span className={styles.liveDot} />
                โพยหลักที่ส่งจริง (โฟกัสชุดนี้ก่อน)
              </span>
              <span className={styles.roundPill}>{roundLabel}</span>
              <span className={styles.sentTime}>ส่งเมื่อ {formatPlaybookTime(latest.publishedAt)}</span>
            </div>
            <h2 className={styles.title}>
              {page.label} · {latest.picks.length} แผนหลักที่ล็อกเวลาส่งจริง (ตรงกับ Telegram &amp; หน้าติดตามโพย 100%)
            </h2>
            <p className={styles.subtitle}>
              คลิกการ์ดเพื่อเปิดกราฟตรวจแผนได้ทันที · ด้านล่างคือเรดาร์สแกนเพิ่มเติมตามสูตร และหมอเช็กแนวรับ–แนวต้านรายตัว
            </p>
          </div>
        ) : (
          <div className={styles.titleGroup}>
            <div className={styles.eyebrowRow}>
              <span className={styles.liveBadge}>
                <span className={styles.liveDot} />
                VERIFIED PROOF · หลักฐานผลงานจากโพยที่ส่งจริง
              </span>
              <span className={styles.sentTime}>รวม {summary.totalRounds} รอบส่งล่าสุด · ล็อกเวลาแก้ไขย้อนหลังไม่ได้</span>
            </div>
            <h2 className={styles.title}>
              สรุปผลงานจริง {page.label} · พร้อมส่งโชว์กลุ่ม LINE ใน 1 คลิก
            </h2>
            <p className={styles.subtitle}>
              กด <b>🖼️ โหลดการ์ด PNG</b> หรือ <b>📲 Copy สรุปผลงานส่ง LINE</b> เพื่อส่งผลจริงพร้อมลิงก์ตรวจสอบย้อนหลังเข้าห้องกลุ่มได้ทันที
            </p>
          </div>
        )}
      </div>

      {/* KPI Strip in Proof Mode */}
      {viewMode === 'proof' && (
        <div className={styles.proofKpiStrip}>
          <div className={styles.proofKpi}>
            <span>🎯 ถึงเป้า TP1 แล้ว</span>
            <strong className={styles.toneGreen}>{summary.targetCount} ตัว</strong>
            <small>{summary.winRatePct != null ? `ปิดเป้า ${summary.winRatePct}% (${summary.targetCount}/${summary.decidedCount})` : 'รอปิดไม้เพิ่ม'}</small>
          </div>
          <div className={styles.proofKpi}>
            <span>⚡ เข้าแผน / กำลังบวก</span>
            <strong style={{ color: '#38bdf8' }}>{Math.max(summary.enteredCount, summary.positiveCount)} ตัว</strong>
            <small>ตรวจจากแท่งปิด 15 นาที</small>
          </div>
          <div className={styles.proofKpi}>
            <span>🏆 ตัวเด่นจากโพยจริง</span>
            <strong className={summary.bestPick?.changePct >= 0 ? styles.toneGreen : ''}>
              {summary.bestPick
                ? `${summary.bestPick.symbol}${Number.isFinite(summary.bestPick.changePct) ? ` ${pctFmt.format(summary.bestPick.changePct)}%` : ''}`
                : '—'}
            </strong>
            <small>{summary.bestPick ? `ส่ง ${formatPlaybookTime(summary.bestPick.publishedAt)}` : 'รอแท่งปิด 15m'}</small>
          </div>
          <div className={styles.proofKpi}>
            <span>📡 โพยที่ติดตามทั้งหมด</span>
            <strong>{summary.totalPlans} แผน</strong>
            <small>รอเข้า {summary.waitingCount} · คัท SL {summary.stopCount}</small>
          </div>
        </div>
      )}

      {/* Interactive Pick Cards */}
      <div className={styles.picksGrid}>
        {activePicks.map((pick) => {
          const zone = getEntryZoneMeta(pick);
          return (
          <button
            key={`${viewMode}-${pick.symbol}`}
            type="button"
            className={`${styles.pickCard} ${pick.status === 'TARGET' ? styles.pickCardWin : ''}`}
            onClick={() => onSelectSymbol?.(pick.symbol)}
            title={`เปิดกราฟ ${pick.symbol}`}
          >
            <div className={styles.pickTop}>
              <div className={styles.pickId}>
                <InstrumentLogo asset={{ market, symbol: pick.symbol }} />
                <span className={styles.pickSymbol}>{pick.symbol}</span>
              </div>
              <span className={styles.statusPill} data-status={pick.status}>
                {STATUS_SHORT[pick.status] || pick.status}
              </span>
            </div>

            {zone && (
              <div className={styles.zoneBadge} data-tone={zone.tone}>
                {zone.label}
              </div>
            )}

            <div className={styles.pickLevels}>
              <div>
                <small>เข้า Entry</small>
                <strong>{formatPlaybookPrice(market, pick.entry)}</strong>
              </div>
              <div>
                <small>เป้า TP1</small>
                <strong className={styles.toneGreen}>{formatPlaybookPrice(market, pick.tp1)}</strong>
              </div>
              <div>
                <small>คัท SL</small>
                <strong className={styles.toneRed}>{formatPlaybookPrice(market, pick.sl)}</strong>
              </div>
            </div>

            <div className={styles.pickBottom}>
              <span>
                {pick.changePct == null ? (
                  `ตอนส่ง ${formatPlaybookPrice(market, pick.referencePrice ?? pick.entry)}`
                ) : (
                  <span className={pick.changePct >= 0 ? styles.movePos : styles.moveNeg}>
                    {pctFmt.format(pick.changePct)}% {pick.latestPrice != null ? `(${formatPlaybookPrice(market, pick.latestPrice)})` : ''}
                  </span>
                )}
              </span>
              <span className={styles.chartHint}>
                {viewMode === 'proof' && pick.publishedAt ? formatPlaybookTime(pick.publishedAt) : 'ดูกราฟ →'}
              </span>
            </div>
          </button>
          );
        })}
      </div>
    </section>
  );
}
