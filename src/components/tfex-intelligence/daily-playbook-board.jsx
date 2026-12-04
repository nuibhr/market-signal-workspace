'use client';

import { useMemo, useState } from 'react';
import { Copy, Download, RefreshCw, Send } from 'lucide-react';
import {
  buildDailyTfexPlaybook,
  formatTfexDailyPlaybookForLine,
  renderTfexPlaybookPosterPng,
} from '../../tfex-intelligence/daily-playbook.mjs';
import styles from './daily-playbook-board.module.css';

function fmtP(v, dec = 1) {
  if (!Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function AnnotatedZoneChart({ pb }) {
  const bars = pb?.chartBars || [];
  const kl = pb?.keyLevels;
  const d = pb?.decimals ?? 1;

  const geometry = useMemo(() => {
    if (!bars.length || !kl) return null;
    const W = 680;
    const H = 370;
    const padL = 14;
    const padR = 76;
    const padT = 18;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const allVals = [
      ...bars.flatMap((b) => [b.high, b.low]),
      kl.resistance[1],
      kl.support2[0],
      pb.price,
    ].filter(Number.isFinite);
    const minP = Math.min(...allVals);
    const maxP = Math.max(...allVals);
    const padP = Math.max((maxP - minP) * 0.1, 0.4);
    const loY = minP - padP;
    const hiY = maxP + padP;
    const toY = (p) => padT + ((hiY - p) / (hiY - loY)) * plotH;

    const usableW = plotW * 0.84;
    const stepX = bars.length > 1 ? usableW / bars.length : 12;
    const bodyW = Math.max(4, Math.min(10, stepX * 0.62));
    const toX = (i) => padL + 10 + i * stepX;

    const lastX = toX(bars.length - 1);
    const lastY = toY(pb.price);
    const arrowMidX = lastX + (padL + plotW - 14 - lastX) * 0.36;
    const arrowEndX = padL + plotW - 14;
    const pbMidY = toY((kl.pullback[0] + kl.pullback[1]) / 2);

    const yTicks = Array.from({ length: 6 }, (_, i) => {
      const val = loY + ((hiY - loY) * i) / 5;
      return { val, y: toY(val) };
    });

    return {
      W,
      H,
      padL,
      padR,
      padT,
      plotW,
      plotH,
      toX,
      toY,
      bodyW,
      lastX,
      lastY,
      arrowMidX,
      arrowEndX,
      pbMidY,
      yTicks,
    };
  }, [bars, kl, pb?.price]);

  if (!geometry) {
    return <div className={styles.chartFallback}>กำลังเตรียมกราฟโซนแผนประจำวัน…</div>;
  }

  const g = geometry;
  const zoneRect = (low, high) => {
    const y1 = g.toY(high);
    const y2 = g.toY(low);
    return { y: Math.min(y1, y2), h: Math.max(12, Math.abs(y2 - y1)) };
  };

  const resBox = zoneRect(kl.resistance[0], kl.resistance[1]);
  const pbBox = zoneRect(kl.pullback[0], kl.pullback[1]);
  const sup1Box = zoneRect(kl.support1[0], kl.support1[1]);
  const sup2Box = zoneRect(kl.support2[0], kl.support2[1]);

  return (
    <svg
      className={styles.zoneSvg}
      viewBox={`0 0 ${g.W} ${g.H}`}
      role="img"
      aria-label={`กราฟโซนแผนการเทรด ${pb.symbol}`}
    >
      <defs>
        <marker id="tfexArrowGreen" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 z" fill="#34d399" />
        </marker>
        <marker id="tfexArrowRed" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 z" fill="#fb7185" />
        </marker>
      </defs>

      {/* Grid & Y-axis */}
      {g.yTicks.map((t, idx) => (
        <g key={idx}>
          <line x1={g.padL} y1={t.y} x2={g.padL + g.plotW} y2={t.y} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
          <text x={g.padL + g.plotW + 8} y={t.y + 4} fill="#94a3b8" fontSize="11" fontWeight="600">
            {fmtP(t.val, d)}
          </text>
        </g>
      ))}

      {/* Shaded Key Zones */}
      <rect x={g.padL} y={resBox.y} width={g.plotW} height={resBox.h} rx="4" fill="rgba(251, 146, 60, 0.24)" stroke="rgba(251, 146, 60, 0.45)" strokeWidth="1" />
      <text x={g.padL + 10} y={resBox.y + Math.min(resBox.h - 4, 15)} fill="#fed7aa" fontSize="11.5" fontWeight="800">
        แนวต้าน {fmtP(kl.resistance[0], d)}–{fmtP(kl.resistance[1], d)}
      </text>

      <rect x={g.padL} y={pbBox.y} width={g.plotW} height={pbBox.h} rx="4" fill="rgba(250, 204, 21, 0.18)" stroke="rgba(250, 204, 21, 0.4)" strokeWidth="1" />
      <text x={g.padL + g.plotW - 148} y={pbBox.y + Math.min(pbBox.h - 3, 14)} fill="#fef08a" fontSize="11" fontWeight="800">
        โซนย่อรับ {fmtP(kl.pullback[0], d)}–{fmtP(kl.pullback[1], d)}
      </text>

      <rect x={g.padL} y={sup1Box.y} width={g.plotW} height={sup1Box.h} rx="4" fill="rgba(16, 185, 129, 0.22)" stroke="rgba(52, 211, 153, 0.42)" strokeWidth="1" />
      <text x={g.padL + 10} y={sup1Box.y + Math.min(sup1Box.h - 4, 15)} fill="#a7f3d0" fontSize="11.5" fontWeight="800">
        แนวรับ {fmtP(kl.support1[0], d)}–{fmtP(kl.support1[1], d)}
      </text>

      <rect x={g.padL} y={sup2Box.y} width={g.plotW} height={sup2Box.h} rx="4" fill="rgba(16, 185, 129, 0.11)" />
      <text x={g.padL + 10} y={sup2Box.y + Math.min(sup2Box.h - 3, 13)} fill="#6ee7b7" fontSize="10.5" fontWeight="700">
        แนวรับถัดไป {fmtP(kl.support2[0], d)}–{fmtP(kl.support2[1], d)}
      </text>

      {/* Channel Trendlines if detected */}
      {pb.channel && (
        <g opacity="0.48">
          <line
            x1={g.toX(pb.channel.upper.x1)}
            y1={g.toY(pb.channel.upper.y1)}
            x2={g.toX(pb.channel.upper.x2)}
            y2={g.toY(pb.channel.upper.y2)}
            stroke="#fb7185"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <line
            x1={g.toX(pb.channel.lower.x1)}
            y1={g.toY(pb.channel.lower.y1)}
            x2={g.toX(pb.channel.lower.x2)}
            y2={g.toY(pb.channel.lower.y2)}
            stroke="#34d399"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
        </g>
      )}

      {/* Candlesticks */}
      {bars.map((b, i) => {
        const cx = g.toX(i);
        const up = b.close >= b.open;
        const col = up ? '#10b981' : '#f43f5e';
        const yO = g.toY(b.open);
        const yC = g.toY(b.close);
        return (
          <g key={b.time ?? i}>
            <line x1={cx} y1={g.toY(b.high)} x2={cx} y2={g.toY(b.low)} stroke={col} strokeWidth="1.4" />
            <rect x={cx - g.bodyW / 2} y={Math.min(yO, yC)} width={g.bodyW} height={Math.max(2, Math.abs(yC - yO))} fill={col} rx="1" />
          </g>
        );
      })}

      {/* Bullish & Bearish Scenario Dashed Projection Arrows */}
      <polyline
        fill="none"
        stroke="#34d399"
        strokeWidth="2.4"
        strokeDasharray="6 4"
        markerEnd="url(#tfexArrowGreen)"
        points={`${g.lastX.toFixed(1)},${g.lastY.toFixed(1)} ${g.arrowMidX.toFixed(1)},${g.pbMidY.toFixed(1)} ${g.arrowEndX.toFixed(1)},${g.toY(kl.resistance[0]).toFixed(1)}`}
      />
      <line
        x1={g.arrowMidX}
        y1={g.pbMidY}
        x2={g.arrowEndX}
        y2={g.toY(kl.support1[0])}
        stroke="#fb7185"
        strokeWidth="2.2"
        strokeDasharray="6 4"
        markerEnd="url(#tfexArrowRed)"
      />

      {/* Current Price Tag */}
      <line x1={g.padL} y1={g.lastY} x2={g.padL + g.plotW} y2={g.lastY} stroke="rgba(56,189,248,0.45)" strokeDasharray="2 3" />
      <rect
        x={g.padL + g.plotW + 4}
        y={g.lastY - 11}
        width={68}
        height={22}
        rx="5"
        fill={pb.regime === 'BEAR' ? '#e11d48' : '#059669'}
      />
      <text x={g.padL + g.plotW + 38} y={g.lastY + 4} textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="800">
        {fmtP(pb.price, d)}
      </text>
    </svg>
  );
}

export default function TfexDailyPlaybookBoard({ snapshot, loading = false, onRefresh, canSendTelegram = false, onSendTelegram = null }) {
  const [copied, setCopied] = useState(false);
  const [savedPng, setSavedPng] = useState(false);
  const [tgState, setTgState] = useState('idle');

  const playbook = useMemo(() => {
    if (snapshot?.dailyPlaybook) return snapshot.dailyPlaybook;
    if (!snapshot?.quote?.price) return null;
    return buildDailyTfexPlaybook({
      contract: snapshot.contract,
      quote: snapshot.quote,
      frames: snapshot.frames,
      overlays: snapshot.scan?.overlays,
      bias: snapshot.scan?.bias || snapshot.scan?.side || 'WAIT',
      source: snapshot.source,
    });
  }, [snapshot]);

  if (!playbook) {
    return (
      <section className={styles.board} aria-label="แผนการเทรด TFEX ประจำวัน">
        <div className={styles.loadingState}>
          {loading ? 'กำลังสร้างรายงานแผนการเทรด TFEX ประจำวันจากข้อมูลตลาดจริง…' : 'ยังไม่มีข้อมูลราคาสำหรับสร้างแผนประจำวัน กรุณากดอัปเดต'}
        </div>
      </section>
    );
  }

  const d = playbook.decimals ?? 1;
  const kl = playbook.keyLevels;

  function handleCopyLine() {
    const origin =
      typeof window !== 'undefined' && !/127\.0\.0\.1|localhost/.test(window.location.origin)
        ? window.location.origin
        : 'https://nugaom.io';
    const text = formatTfexDailyPlaybookForLine(playbook, { appOrigin: origin });
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  function handleDownloadPng() {
    const dataUrl = renderTfexPlaybookPosterPng(playbook);
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `nugaom-tfex-plan-${playbook.symbol.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    setSavedPng(true);
    setTimeout(() => setSavedPng(false), 2400);
  }

  async function handleSendTelegram() {
    if (!onSendTelegram || tgState === 'sending') return;
    setTgState('sending');
    try {
      const res = await onSendTelegram();
      setTgState(res?.throttled ? 'throttled' : 'sent');
    } catch {
      setTgState('error');
    }
    setTimeout(() => setTgState('idle'), 3000);
  }

  return (
    <section className={styles.board} aria-label={`รายงานแผนการเทรดประจำวัน ${playbook.symbol}`}>
      {/* Header Banner */}
      <header className={styles.heroHeader}>
        <div className={styles.heroTopActions}>
          <span className={styles.dateRibbon}>
            แผนการเทรดระหว่างวัน · {playbook.dateLabel} · {playbook.source}
          </span>
          <div className={styles.actionBtns}>
            <button type="button" className={styles.copyBtn} onClick={handleCopyLine}>
              <Copy size={13} />
              <span>{copied ? '✓ คัดลอกแผนส่ง Telegram แล้ว!' : '📋 Copy แผนส่ง Telegram'}</span>
            </button>
            {canSendTelegram && onSendTelegram && (
              <button
                type="button"
                className={styles.tgBtn}
                disabled={tgState === 'sending'}
                onClick={handleSendTelegram}
              >
                <Send size={13} />
                <span>
                  {tgState === 'sending'
                    ? 'กำลังส่ง…'
                    : tgState === 'sent'
                      ? '✓ ส่งเข้า Telegram แล้ว!'
                      : tgState === 'throttled'
                        ? 'รอ 45 วิ ก่อนส่งซ้ำ'
                        : tgState === 'error'
                          ? 'ส่งไม่สำเร็จ ลองใหม่'
                          : '📨 ส่งเข้า Telegram'}
                </span>
              </button>
            )}
            <button type="button" className={styles.pngBtn} onClick={handleDownloadPng}>
              <Download size={13} />
              <span>{savedPng ? '✓ โหลดการ์ด PNG แล้ว!' : '🖼️ โหลดการ์ดแผน PNG'}</span>
            </button>
            {onRefresh && (
              <button type="button" className={styles.refreshBtn} onClick={onRefresh} title="รีเฟรชข้อมูลล่าสุด">
                <RefreshCw size={13} />
              </button>
            )}
          </div>
        </div>

        <h2 className={styles.headline}>{playbook.headline}</h2>
        <p className={styles.subheadline}>{playbook.subheadline}</p>
      </header>

      {/* 3-Column War Room Body */}
      <div className={styles.threeCol}>
        {/* Left: สรุปภาพรวมวันนี้ */}
        <article className={styles.colCard}>
          <div className={styles.colHead}>📊 สรุปภาพรวมวันนี้</div>
          <ul className={styles.bulletList}>
            {playbook.bullets.map((b, idx) => (
              <li key={idx}>{b}</li>
            ))}
          </ul>
          <div className={styles.miniMetrics}>
            <div><span>EMA20</span><b>{fmtP(kl.ema20, d)}</b></div>
            <div><span>EMA50</span><b>{fmtP(kl.ema50, d)}</b></div>
            <div><span>VWAP</span><b>{fmtP(kl.vwap, d)}</b></div>
            <div><span>RSI14</span><b>{kl.rsi14 ?? '—'}</b></div>
          </div>
        </article>

        {/* Center: กราฟพร้อมโซนแผนล่าสุด */}
        <article className={styles.colCard}>
          <div className={styles.colHeadRow}>
            <span>📈 กราฟ {playbook.symbol} (อัปเดตแผนล่าสุด)</span>
            <a href="#tfex-chart" className={styles.chartJump}>เปิดกราฟ Pro เต็มจอ ↓</a>
          </div>
          <div className={styles.chartStage}>
            <AnnotatedZoneChart pb={playbook} />
          </div>
          <div className={styles.zoneLegend}>
            <span className={styles.zRes}>■ แนวต้าน {fmtP(kl.resistance[0], d)}–{fmtP(kl.resistance[1], d)}</span>
            <span className={styles.zPb}>■ โซนย่อรับ {fmtP(kl.pullback[0], d)}–{fmtP(kl.pullback[1], d)}</span>
            <span className={styles.zSup}>■ แนวรับ {fmtP(kl.support1[0], d)}–{fmtP(kl.support1[1], d)}</span>
          </div>
        </article>

        {/* Right: Key Levels + 4 Tactical Plan Cards */}
        <div className={styles.rightStack}>
          <article className={styles.colCard}>
            <div className={styles.colHead}>🎯 Key Levels</div>
            <div className={styles.levelsList}>
              <div className={styles.levelRow}>
                <span className={styles.dotGreen} />
                <span>แนวรับ:</span>
                <strong className={styles.toneGreen}>{fmtP(kl.support1[0], d)}–{fmtP(kl.support1[1], d)}</strong>
              </div>
              <div className={styles.levelRow}>
                <span className={styles.dotOrange} />
                <span>แนวต้าน:</span>
                <strong className={styles.toneOrange}>{fmtP(kl.resistance[0], d)}–{fmtP(kl.resistance[1], d)}</strong>
              </div>
            </div>
          </article>

          <article className={styles.colCard}>
            <div className={styles.colHead}>🎯 Tactical Plan (แผนพร้อมเทรดวันนี้)</div>
            <div className={styles.tacticalStack}>
              <div className={styles.planBox} data-variant="main">
                <div className={styles.planBoxHead}>⚡ Main Plan</div>
                <p>{playbook.tactical.mainPlan}</p>
              </div>
              <div className={styles.planBox} data-variant="wait">
                <div className={styles.planBoxHead}>↔ Wait &amp; See</div>
                <p>{playbook.tactical.waitAndSee}</p>
              </div>
              <div className={styles.planBox} data-variant="bull">
                <div className={styles.planBoxHead}>↗ Bullish Plan</div>
                <p>{playbook.tactical.bullishPlan}</p>
              </div>
              <div className={styles.planBox} data-variant="bear">
                <div className={styles.planBoxHead}>↘ Bearish Plan</div>
                <p>{playbook.tactical.bearishPlan}</p>
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* Bottom Summary & Trader Notes */}
      <div className={styles.bottomStrip}>
        <div className={styles.summaryStrip}>
          <span className={styles.stripTag}>📋 สรุปสั้นๆ</span>
          <p>{playbook.shortSummary}</p>
        </div>
        <div className={styles.noteStrip}>
          <span className={styles.noteTag}>✏️ Trader Note:</span>
          <div className={styles.noteItems}>
            {playbook.traderNotes.map((n, i) => (
              <span key={i} className={styles.noteItem}>
                <b>{i + 1}</b> {n}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
