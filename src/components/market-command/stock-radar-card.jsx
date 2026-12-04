'use client';

import React, { useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Volume2 } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { buildRadarCardView } from '../../market-data/radar-card-score.mjs';
import styles from '../dr/dr-strategy.module.css';

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');

function PricePositionBar({ sl, entry, current, tp2, currency = '฿' }) {
  if (!Number.isFinite(sl) || !Number.isFinite(entry) || !Number.isFinite(current) || !Number.isFinite(tp2) || tp2 <= sl) {
    return null;
  }
  const range = tp2 - sl;
  const nowPct = Math.max(3, Math.min(97, ((current - sl) / range) * 100));
  const entryPct = Math.max(3, Math.min(97, ((entry - sl) / range) * 100));
  const inBuyZone = current <= entry * 1.015 && current >= sl;
  const statusText = inBuyZone
    ? 'อยู่ใน Buy Zone (โซนน่าสะสม)'
    : current > entry
      ? 'ราคาสูงกว่าจุดเข้า (รอรับย่อตัว)'
      : 'หลุดจุดเข้า (เฝ้าระวัง SL)';

  return (
    <div className={styles.priceProgressWrap}>
      <div className={styles.priceProgressLabelsTop}>
        <span>SL ({fmt(sl)})</span>
        <span>Entry ({fmt(entry)})</span>
        <span className={styles.nowLabel}>Now ({fmt(current)})</span>
        <span>TP2 ({fmt(tp2)})</span>
      </div>
      <div className={styles.priceProgressTrack}>
        <div className={styles.priceProgressGradient} />
        <div className={styles.priceProgressEntryDot} style={{ left: `${entryPct}%` }} title={`Entry ${currency}${fmt(entry)}`} />
        <div className={styles.priceProgressNowDot} style={{ left: `${nowPct}%` }} title={`Now ${currency}${fmt(current)}`} />
      </div>
      <div className={styles.priceProgressSubLabels}>
        <span>ตำแหน่งราคา: {nowPct.toFixed(0)}% ของกรอบ</span>
        <span style={{ color: inBuyZone ? '#10b981' : current < sl ? '#fb7185' : '#f59e0b', fontWeight: 600 }}>
          {statusText}
        </span>
      </div>
    </div>
  );
}

export default function StockRadarCard({
  row,
  rank = 1,
  market = 'thai',
  selected = false,
  isWatched = false,
  sectorLabel = null,
  onToggleWatchlist,
  onOpenXray,
  onSpeak,
  onSelectChart,
}) {
  const [expanded, setExpanded] = useState(false);
  const card = buildRadarCardView(row, market);
  if (!card) return null;

  const unit = market === 'us' ? '$' : '฿';
  const scoreColor = card.totalScore >= 11 ? '#10b981' : card.totalScore >= 7 ? '#f59e0b' : '#ef4444';

  return (
    <article
      className={styles.card}
      style={selected ? { boxShadow: '0 0 0 1.5px rgba(56, 189, 248, 0.7), 0 12px 28px rgba(2, 6, 23, 0.45)' } : undefined}
    >
      <div className={styles.cardHeader}>
        <div className={styles.symbolGroup}>
          <div
            className={styles.avatarBox}
            style={{ background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2) 0%, rgba(16, 185, 129, 0.2) 100%)' }}
          >
            <InstrumentLogo asset={{ market, symbol: card.symbol }} />
            <small>#{rank}</small>
          </div>
          <div>
            <div className={styles.titleLine}>
              <h3 className={styles.symbolText}>{card.symbol}</h3>
              {card.emaAligned && <span className={styles.tagEma}>ขาขึ้นแข็งแกร่ง ✓</span>}
              {card.smc?.primarySetup && (
                <span
                  className={styles.tagPicked}
                  style={{ background: 'rgba(168, 85, 247, 0.18)', color: '#d8b4fe' }}
                >
                  ⚡ {card.smc.primarySetup}
                </span>
              )}
              {Number.isFinite(card.dividendPercent) && card.dividendPercent >= 3 && (
                <span
                  className={styles.tagEma}
                  style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#7dd3fc' }}
                >
                  💎 Div {card.dividendPercent.toFixed(1)}%
                </span>
              )}
              {isWatched && <span className={styles.tagPicked}>Watchlist ★</span>}
            </div>
            <p className={styles.nameText}>
              {card.name} · {sectorLabel || card.sector || card.section}
            </p>
          </div>
        </div>

        <div className={styles.priceGroup}>
          <span className={styles.priceVal}>
            {Number.isFinite(card.price) ? `${fmt(card.price)} ${unit}` : '—'}
          </span>
          <span className={`${styles.changeVal} ${card.changePercent >= 0 ? styles.pos : styles.neg}`}>
            {card.changePercent >= 0 ? '+' : ''}
            {fmt(card.changePercent)}%
          </span>
        </div>
      </div>

      {/* 16-Point Composite Score Bar */}
      <div className={styles.scoreSection}>
        <div className={styles.scoreRow}>
          <span className={styles.scoreLabel}>คะแนนความแข็งแกร่ง (Composite Score)</span>
          <strong className={styles.scoreRatio}>
            {card.preview ? '—' : card.totalScore} <span>/ 16</span>
          </strong>
        </div>
        <div className={styles.progressTrack}>
          <div
            className={styles.progressBar}
            style={{
              width: `${card.preview ? 0 : (card.totalScore / 16) * 100}%`,
              backgroundColor: scoreColor,
            }}
          />
        </div>
        <div className={styles.subScores}>
          <span>Trend: {card.emaScore}/3</span>
          <span>Price Zone: {card.camScore}/4</span>
          <span>Momentum: {card.rsiScore}/3</span>
          <span>Flow/SMC: {card.macdScore}/3</span>
        </div>
      </div>

      {/* Tight Stop + 1.5R / 2.5R Plan Grid */}
      <div className={styles.planBox}>
        {card.entry && card.sl ? (
          <>
            <div className={styles.planGrid}>
              <div className={styles.planCol}>
                <span className={styles.planHead}>จุดรอรับ (Entry)</span>
                <strong className={styles.entryVal}>{fmt(card.entry)}</strong>
              </div>
              <div className={styles.planCol}>
                <span className={styles.planHead}>เป้า TP1 (1.5R)</span>
                <strong className={styles.tp1Val}>{fmt(card.tp1)}</strong>
              </div>
              <div className={styles.planCol}>
                <span className={styles.planHead}>เป้า TP2 (2.5R)</span>
                <strong className={styles.tp2Val}>{fmt(card.tp2)}</strong>
              </div>
              <div className={styles.planCol}>
                <span className={styles.planHead}>ตัดขาดทุน (SL)</span>
                <strong className={styles.slVal}>{fmt(card.sl)}</strong>
              </div>
            </div>
            <div className={styles.planFooter}>
              <span className={styles.rrText}>
                Risk / Reward: <b>1 : {fmt(card.riskReward ?? 1.5)}</b>
                {card.stopPercent ? ` · SL -${fmt(card.stopPercent, 1)}%` : ''}
              </span>
              <span className={styles.reasonPill} title={card.reason}>
                {card.reason}
              </span>
            </div>
          </>
        ) : (
          <div className={styles.planFooter} style={{ paddingTop: 0 }}>
            <span className={styles.rrText}>
              {card.preview ? '🔒 ปลดล็อกแผนเทรดเต็มด้วยสิทธิ์สมาชิก' : 'ยังไม่มีแผนผ่านเกณฑ์ Stop กระชับ ≤ 5%'}
            </span>
          </div>
        )}
      </div>

      {/* Interactive Price Position Slider */}
      <PricePositionBar sl={card.sl} entry={card.entry} current={card.price} tp2={card.tp2} currency={unit} />

      {/* Expandable Multi-Factor Breakdown */}
      <div className={styles.detailsToggle}>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className={styles.toggleBtn}
        >
          <span>
            {expanded
              ? 'ซ่อนการประเมินปัจจัยเชิงปริมาณ'
              : 'ดูการประเมินปัจจัยเชิงปริมาณ (Multi-Factor + SMC)'}
          </span>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {expanded && (
        <div className={styles.camarillaDrawer}>
          <div className={styles.camGrid}>
            <div className={styles.camItem}>
              <span className={styles.camS}>RSI14</span>
              <b>{Number.isFinite(card.rsi) ? card.rsi.toFixed(1) : '—'}</b>
            </div>
            <div className={styles.camItem}>
              <span className={styles.camP}>RVOL · RS</span>
              <b>
                {Number.isFinite(card.rvol) ? `${card.rvol.toFixed(2)}×` : '—'}
                {Number.isFinite(card.rsExcess) ? ` (${card.rsExcess >= 0 ? '+' : ''}${card.rsExcess.toFixed(1)}%)` : ''}
              </b>
            </div>
            <div className={styles.camItem}>
              <span className={styles.camR}>P/E · Div%</span>
              <b>
                {Number.isFinite(card.pe) ? card.pe.toFixed(1) : '—'} · {Number.isFinite(card.dividendPercent) ? `${card.dividendPercent.toFixed(1)}%` : '—'}
              </b>
            </div>
          </div>
          {card.criteria.length > 0 && (
            <div className={styles.techNote}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4, color: '#cbd5e1', fontWeight: 700 }}>
                <Activity size={12} /> เกณฑ์โครงสร้าง &amp; SMC:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px' }}>
                {card.criteria.slice(0, 6).map((c) => (
                  <span key={c.id} style={{ color: c.passed === true ? '#6ee7b7' : '#94a3b8' }}>
                    {c.passed === true ? '✓' : '·'} {c.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4 Card Action Buttons */}
      <div className={styles.cardActions}>
        <button
          type="button"
          onClick={() => onToggleWatchlist?.(row)}
          className={`${styles.actionBtn} ${isWatched ? styles.actionBtnPicked : styles.actionBtnSecondary}`}
          title="บันทึกเข้า Watchlist + รับแจ้งเตือนบนกระดิ่ง 🔔"
        >
          {isWatched ? '★ เฝ้าดูแล้ว' : '☆ Watchlist'}
        </button>
        {onOpenXray && (
          <button
            type="button"
            onClick={() => onOpenXray(row)}
            className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
            title="เปิด X-Ray คำนวณไม้ + Copy ส่งกลุ่ม LINE"
          >
            🔎 X-Ray
          </button>
        )}
        {onSpeak && card.entry && (
          <button
            type="button"
            onClick={() => onSpeak(row)}
            className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
            title="ฟังเสียงสรุปแผนเทรด"
          >
            <Volume2 size={14} /> ฟัง
          </button>
        )}
        <button
          type="button"
          onClick={() => onSelectChart?.(card.symbol)}
          className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
        >
          ดูกราฟ ↗
        </button>
      </div>
    </article>
  );
}
