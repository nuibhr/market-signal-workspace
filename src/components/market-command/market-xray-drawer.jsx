'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { useMonitor } from '../monitor/monitor-provider.jsx';
import styles from '../us/us-xray-drawer.module.css';

const fmt = (v, d = 2) => (Number.isFinite(v) ? Number(v).toFixed(d) : '—');

export default function MarketXrayDrawer({
  market = 'thai',
  row,
  onClose,
  onSendToSizing,
  onSendToCompare,
  onOpenChart,
}) {
  const [budgetThb, setBudgetThb] = useState(20000);
  const [copied, setCopied] = useState(false);
  const [watchedFeedback, setWatchedFeedback] = useState('');
  const [liveRow, setLiveRow] = useState(null);
  const monitor = useMonitor();

  const active = useMemo(() => {
    if (!row) return null;
    const extra = liveRow && liveRow.symbol === row.symbol ? liveRow : {};
    const price = extra.price ?? row.currentDrPrice ?? row.price ?? row.drPrice ?? null;
    const entry = extra.plan?.entry ?? row.plan?.entry ?? row.scored?.entry ?? (price ? Number((price * 0.985).toFixed(2)) : null);
    const stopLoss = extra.plan?.stopLoss ?? row.plan?.stopLoss ?? row.scored?.sl ?? (entry ? Number((entry * 0.94).toFixed(2)) : null);
    const risk = entry && stopLoss ? Math.max(0.01, entry - stopLoss) : 0;
    const tp1 = extra.plan?.minimumTarget ?? row.plan?.minimumTarget ?? row.scored?.tp1 ?? (entry ? Number((entry + risk * 2).toFixed(2)) : null);
    const tp2 = extra.plan?.target2 ?? row.plan?.target2 ?? row.scored?.tp2 ?? (entry ? Number((entry + risk * 3).toFixed(2)) : null);
    return {
      ...row,
      ...extra,
      symbol: row.symbol,
      price,
      changePct: extra.changePercent ?? row.changePct ?? row.changePercent ?? null,
      entry,
      stopLoss,
      tp1,
      tp2,
    };
  }, [row, liveRow]);

  useEffect(() => {
    setWatchedFeedback('');
    if (!row?.symbol) {
      setLiveRow(null);
      return undefined;
    }
    const controller = new AbortController();
    fetch(`/api/stock-doctor?symbol=${encodeURIComponent(row.symbol)}&market=${market}`, { cache: 'no-store', signal: controller.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (!controller.signal.aborted && j?.row) setLiveRow(j.row);
      })
      .catch(() => null);

    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      controller.abort();
      window.removeEventListener('keydown', onKey);
    };
  }, [row?.symbol, market, onClose]);

  const sim = useMemo(() => {
    if (!active || !Number.isFinite(active.entry) || !Number.isFinite(active.stopLoss) || active.entry <= 0) return null;
    const lotStep = market === 'dr' ? 1 : 100;
    const rawUnits = Math.floor(budgetThb / active.entry);
    const units = Math.max(0, Math.floor(rawUnits / lotStep) * lotStep);
    const riskPerUnit = Math.max(0.01, active.entry - active.stopLoss);
    return {
      units,
      unitLabel: market === 'dr' ? 'หน่วย' : 'หุ้น',
      capital: Math.round(units * active.entry).toLocaleString('th-TH'),
      lossThb: Math.round(units * riskPerUnit).toLocaleString('th-TH'),
      tp1Thb: Math.round(units * riskPerUnit * 2).toLocaleString('th-TH'),
    };
  }, [active, budgetThb, market]);

  if (!active) return null;

  const sl = Number(active.stopLoss) || 0;
  const entry = Number(active.entry) || 0;
  const cur = Number(active.price) || 0;
  const tp2 = Number(active.tp2) || 0;
  const span = tp2 > sl ? tp2 - sl : 1;
  const entryPct = Math.max(4, Math.min(96, ((entry - sl) / span) * 100));
  const nowPct = Math.max(4, Math.min(96, ((cur - sl) / span) * 100));
  const bridge = active.bridge || null;

  function copyPlan() {
    const text = `[Nugaom หนุ่มนักออม 2R · ${active.symbol}]\n` +
      `• ราคาปัจจุบัน: ฿${fmt(active.price)} (${active.changePct >= 0 ? '+' : ''}${fmt(active.changePct)}%)\n` +
      `• งบลงทุนหนุ่มนักออม: ฿${Number(budgetThb).toLocaleString('th-TH')} (${sim?.units ?? '—'} ${sim?.unitLabel || 'หน่วย'})\n` +
      `• Entry: ฿${fmt(active.entry)} | Stop Loss: ฿${fmt(active.stopLoss)}\n` +
      `• TP1 (2R): ฿${fmt(active.tp1)} | TP2 (3R): ฿${fmt(active.tp2)}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function watchAndAlert() {
    const sym = String(active.symbol || '').toUpperCase();
    if (!sym) return;
    monitor?.watchSymbol?.(sym);
    fetch('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ market, symbol: sym, saved: true }),
    }).catch(() => null);
    if (monitor?.enabled) {
      monitor?.speak?.(`เพิ่ม ${sym} เข้าระบบเฝ้าระวังระหว่างวันแล้ว`);
    }
    setWatchedFeedback('✓ เฝ้า & แจ้งเตือนแล้ว');
    setTimeout(() => setWatchedFeedback(''), 2500);
  }

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      role="dialog"
      aria-modal="true"
      aria-label={`Live X-Ray สำหรับ ${active.symbol}`}
    >
      <div className={styles.drawer}>
        <div className={styles.head}>
          <div className={styles.identity}>
            <InstrumentLogo asset={{ market, symbol: active.symbol }} />
            <div>
              <h2>
                {active.symbol}{' '}
                <span className={styles.pill} style={{ fontSize: '10px', verticalAlign: 'middle' }}>
                  {market === 'dr' ? 'DR80 / หุ้นโลก' : 'SET / หุ้นไทย'}
                </span>
              </h2>
              <small>{active.name || active.symbol}</small>
            </div>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="ปิดหน้าต่าง X-Ray">
            <X size={16} />
          </button>
        </div>

        <div className={styles.priceHero}>
          <div>
            <div className={styles.priceBig}>฿{fmt(active.price)}</div>
            <span
              className={styles.sourcePill}
              style={{ color: Number(active.changePct) >= 0 ? '#34d399' : '#fb7185' }}
            >
              ● {Number(active.changePct) >= 0 ? '+' : ''}{fmt(active.changePct)}% {active.source ? `· ${active.source}` : ''}
            </span>
          </div>
          <div className={styles.badges}>
            {active.stage != null && <span className={styles.pill}>Stage {active.stage}</span>}
            {active.scored?.totalScore != null && <span className={styles.pill}>Score {active.scored.totalScore}/16</span>}
            {active.score != null && active.scored?.totalScore == null && <span className={styles.pill}>Score {active.score}/8</span>}
          </div>
        </div>

        {market === 'dr' && (bridge || Number.isFinite(active.underlyingUsd)) && (
          <div className={styles.bookGrid}>
            <div className={styles.bookCell}>
              <span>หุ้นแม่ต่างประเทศ</span>
              <strong style={{ color: '#38bdf8' }}>
                {Number.isFinite(active.underlyingUsd) ? `${fmt(active.underlyingUsd)} ${active.currency || 'USD'}` : '—'}
              </strong>
            </div>
            <div className={styles.bookCell}>
              <span>Fair Value (iNAV)</span>
              <strong style={{ color: '#fbbf24' }}>
                {bridge?.fairPriceThb ? `฿${fmt(bridge.fairPriceThb)}` : '—'}
              </strong>
            </div>
            <div className={styles.bookCell}>
              <span>สเปรด Arbitrage</span>
              <strong style={{ color: (bridge?.diffPct ?? 0) < 0 ? '#34d399' : '#fbbf24' }}>
                {bridge?.diffPct != null ? `${bridge.diffPct > 0 ? '+' : ''}${bridge.diffPct.toFixed(2)}%` : '—'}
              </strong>
            </div>
          </div>
        )}

        {market === 'thai' && (
          <div className={styles.bookGrid}>
            <div className={styles.bookCell}>
              <span>P/E Ratio</span>
              <strong>{Number.isFinite(active.pe) ? `${fmt(active.pe, 1)}x` : '—'}</strong>
            </div>
            <div className={styles.bookCell}>
              <span>ปันผล Div%</span>
              <strong style={{ color: '#34d399' }}>{Number.isFinite(active.dividendPercent) ? `${fmt(active.dividendPercent)}%` : '—'}</strong>
            </div>
            <div className={styles.bookCell}>
              <span>วอลุ่ม RVOL</span>
              <strong style={{ color: '#38bdf8' }}>{Number.isFinite(active.rvol) ? `${fmt(active.rvol)}×` : '—'}</strong>
            </div>
          </div>
        )}

        <div className={styles.ladderCard}>
          <div className={styles.sectionTitle}>
            <span>🎯 ระยะราคาแผน 2R</span>
            <span style={{ color: '#38bdf8', fontSize: '11px' }}>Entry / SL / TP1 / TP2</span>
          </div>
          {tp2 > sl && (
            <div className={styles.ladderTrack}>
              <div className={styles.ladderPinEntry} style={{ left: `${entryPct}%` }} title={`Entry ฿${fmt(entry)}`} />
              <div className={styles.ladderPinNow} style={{ left: `${nowPct}%` }} title={`Now ฿${fmt(cur)}`} />
            </div>
          )}
          <div className={styles.ladderCols}>
            <div className={styles.ladderCol}>
              <span>STOP LOSS</span>
              <b style={{ color: '#fb7185' }}>฿{fmt(active.stopLoss)}</b>
            </div>
            <div className={styles.ladderCol}>
              <span>ENTRY</span>
              <b style={{ color: '#38bdf8' }}>฿{fmt(active.entry)}</b>
            </div>
            <div className={styles.ladderCol}>
              <span>TP1 (2R)</span>
              <b style={{ color: '#34d399' }}>฿{fmt(active.tp1)}</b>
            </div>
            <div className={styles.ladderCol}>
              <span>TP2 (3R)</span>
              <b style={{ color: '#34d399' }}>฿{fmt(active.tp2)}</b>
            </div>
          </div>
        </div>

        <div className={styles.simCard}>
          <div className={styles.sectionTitle}>
            <span>🎒 คำนวณงบไว (หนุ่มนักออม 2R)</span>
            <span style={{ color: '#94a3b8', fontSize: '11px' }}>
              {market === 'dr' ? 'ขั้นต่ำ 1 หน่วย' : 'ขั้นต่ำ 100 หุ้น (Board Lot)'}
            </span>
          </div>
          <div className={styles.budgetRow}>
            <span style={{ fontSize: '12px', color: '#cbd5e1' }}>งบลงทุน (บาท):</span>
            <input
              type="number"
              min={500}
              step={1000}
              value={budgetThb}
              onChange={(e) => setBudgetThb(Math.max(500, Number(e.target.value) || 0))}
              className={styles.budgetInput}
            />
          </div>
          {sim && (
            <div className={styles.simOutputs}>
              <div className={styles.bookCell}>
                <span>ซื้อได้ ({sim.unitLabel})</span>
                <strong>{sim.units.toLocaleString('th-TH')}</strong>
              </div>
              <div className={styles.bookCell}>
                <span>เสี่ยงถ้าหลุด SL</span>
                <strong style={{ color: '#fb7185' }}>-฿{sim.lossThb}</strong>
              </div>
              <div className={styles.bookCell}>
                <span>กำไรถ้าชน TP1</span>
                <strong style={{ color: '#34d399' }}>+฿{sim.tp1Thb}</strong>
              </div>
            </div>
          )}
        </div>

        <div className={styles.actionsFooter}>
          <button type="button" className={styles.btnPrimary} onClick={() => { onSendToSizing?.(active); onClose?.(); }}>
            🎒 เปิด Lab คำนวณไม้ หนุ่มนักออม
          </button>
          <button type="button" className={styles.btnSecondary} onClick={copyPlan}>
            {copied ? '✓ คัดลอกแผนแล้ว!' : '📋 Copy แผนเทรด'}
          </button>
          <button type="button" className={styles.btnSecondary} onClick={watchAndAlert}>
            {watchedFeedback || '🔔 เฝ้า & พูดเตือน'}
          </button>
          {onSendToCompare && (
            <button type="button" className={styles.btnGhost} onClick={() => { onSendToCompare?.(active.symbol); onClose?.(); }}>
              ⚔️ ส่งเข้าเทียบหุ้น
            </button>
          )}
          <button type="button" className={styles.btnGhost} onClick={() => { onOpenChart?.({ id: market, market, symbol: active.symbol, name: active.name }); onClose?.(); }}>
            📈 เปิดกราฟแท่งเทียน {active.symbol} เต็มจอ →
          </button>
        </div>
      </div>
    </div>
  );
}
