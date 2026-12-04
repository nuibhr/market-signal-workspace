'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { useMonitor } from '../monitor/monitor-provider.jsx';
import { calcDrIndicativeThb, findThaiDrForUsSymbol } from './us-dr-map.mjs';
import { formatPersonalTradePlan, formatProLineTradePlan } from '../../market-data/line-share.mjs';
import { readSizingProfile, saveSizingProfile } from '../../market-data/sizing-profile.mjs';
import styles from './us-xray-drawer.module.css';

const fmt = (n, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : '—');

export default function UsXrayDrawer({
  row,
  liveFxRate = 34.5,
  onClose,
  onSendToSizing,
  onSendToCompare,
  onOpenChart,
}) {
  const [budgetThb, setBudgetThb] = useState(() => readSizingProfile().budgetThb);
  const [copiedMode, setCopiedMode] = useState('');
  const [watchedFeedback, setWatchedFeedback] = useState('');
  const [intel, setIntel] = useState(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [hydratedRow, setHydratedRow] = useState(null);
  const monitor = useMonitor();

  const activeRow = hydratedRow && hydratedRow.symbol === row?.symbol ? { ...row, ...hydratedRow } : row;

  useEffect(() => {
    if (!row) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [row, onClose]);

  useEffect(() => {
    setWatchedFeedback('');
    if (!row?.symbol) {
      setIntel(null);
      setHydratedRow(null);
      return undefined;
    }
    const controller = new AbortController();
    setIntelLoading(true);
    setIntel(null);
    setHydratedRow(null);

    const needsQuoteHydration = !Number.isFinite(row.price) || !Number.isFinite(row.entry);
    Promise.all([
      fetch(`/api/us/intel?symbol=${encodeURIComponent(row.symbol)}`, { cache: 'no-store', signal: controller.signal })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null),
      needsQuoteHydration
        ? fetch(`/api/us/desk?view=compare&symbols=${encodeURIComponent(row.symbol)}`, { cache: 'no-store', signal: controller.signal })
            .then(r => (r.ok ? r.json() : null))
            .catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([intelData, quoteData]) => {
        if (controller.signal.aborted) return;
        setIntel(intelData?.intel || null);
        if (Array.isArray(quoteData?.rows) && quoteData.rows[0]) {
          setHydratedRow(quoteData.rows[0]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIntelLoading(false);
      });
    return () => controller.abort();
  }, [row?.symbol, row?.price, row?.entry]);

  const sim = useMemo(() => {
    if (!activeRow || !Number.isFinite(activeRow.entry) || !Number.isFinite(activeRow.stopLoss) || !liveFxRate) return null;
    const budgetUsd = budgetThb / liveFxRate;
    const shares = budgetUsd / Math.max(0.01, activeRow.entry);
    const riskPerShare = Math.max(0.01, activeRow.entry - activeRow.stopLoss);
    const lossThb = shares * riskPerShare * liveFxRate;
    const tp1Delta = Number.isFinite(activeRow.tp1) && activeRow.tp1 > activeRow.entry
      ? activeRow.tp1 - activeRow.entry
      : riskPerShare * 1.5;
    const tp1Thb = shares * tp1Delta * liveFxRate;
    return {
      shares: shares.toFixed(4),
      budgetUsd: budgetUsd.toFixed(2),
      lossThb: Math.round(lossThb).toLocaleString('th-TH'),
      tp1Thb: Math.round(tp1Thb).toLocaleString('th-TH'),
    };
  }, [activeRow, budgetThb, liveFxRate]);

  if (!activeRow) return null;

  const sl = Number(activeRow.stopLoss) || 0;
  const entry = Number(activeRow.entry) || 0;
  const cur = Number(activeRow.price) || 0;
  const tp2 = Number(activeRow.tp2) || 0;
  const span = tp2 > sl ? tp2 - sl : 1;
  const entryPct = Math.max(4, Math.min(96, ((entry - sl) / span) * 100));
  const nowPct = Math.max(4, Math.min(96, ((cur - sl) / span) * 100));
  const dr = findThaiDrForUsSymbol(activeRow.symbol);
  const drPriceThb = dr ? calcDrIndicativeThb(cur, liveFxRate, dr.ratio) : null;

  function copyProLine() {
    const text = formatProLineTradePlan({
      market: 'us',
      symbol: activeRow.symbol,
      name: activeRow.name,
      price: activeRow.price,
      changePct: activeRow.changePercent,
      entry: activeRow.entry,
      stopLoss: activeRow.stopLoss,
      tp1: activeRow.tp1,
      tp2: activeRow.tp2,
      stage: activeRow.stage,
      score: activeRow.score,
      rvol: activeRow.rvol,
      smcTags: activeRow.smc?.tags || [],
      criteriaPassed: dr ? [`มี DR ในไทย: ${dr.drSymbol}`] : [],
    });
    navigator.clipboard?.writeText(text);
    setCopiedMode('line');
    setTimeout(() => setCopiedMode(''), 2000);
  }

  function copyPersonal() {
    const text = formatPersonalTradePlan({
      market: 'us',
      symbol: activeRow.symbol,
      price: activeRow.price,
      entry: activeRow.entry,
      stopLoss: activeRow.stopLoss,
      tp1: activeRow.tp1,
      tp2: activeRow.tp2,
      units: sim?.shares ?? 0,
      unitLabel: 'หุ้น',
      capitalThb: budgetThb,
      riskThb: Number(String(sim?.lossThb || '0').replace(/,/g, '')),
      tp1Thb: Number(String(sim?.tp1Thb || '0').replace(/,/g, '')),
      modeLabel: `งบ ฿${Number(budgetThb).toLocaleString('th-TH')}`,
    });
    navigator.clipboard?.writeText(text);
    setCopiedMode('personal');
    setTimeout(() => setCopiedMode(''), 2000);
  }

  function watchAndAlert() {
    const sym = String(activeRow?.symbol || '').toUpperCase();
    if (!sym) return;
    monitor?.watchSymbol?.(sym);
    fetch('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ market: 'us', symbol: sym, saved: true }),
    }).catch(() => null);
    if (monitor?.enabled) {
      monitor?.speak?.(`เพิ่ม ${sym} เข้าระบบเฝ้าระวังระหว่างวันแล้ว`);
    }
    setWatchedFeedback('✓ เฝ้า & แจ้งเตือนแล้ว');
    setTimeout(() => setWatchedFeedback(''), 2500);
  }

  const drawerNode = (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Live X-Ray สำหรับ ${activeRow.symbol}`}
    >
      <div className={styles.drawer}>
        <div className={styles.head}>
          <div className={styles.identity}>
            <InstrumentLogo asset={{ market: 'us', symbol: activeRow.symbol }} />
            <div>
              <h3>{activeRow.symbol} · {activeRow.stageLabel || `Stage ${activeRow.stage ?? '—'}`}</h3>
              <p>{activeRow.name} · {activeRow.sector}</p>
            </div>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="ปิดหน้าต่าง X-Ray">
            <X size={16} />
          </button>
        </div>

        <div className={styles.priceHero}>
          <div>
            <div className={styles.priceBig}>${fmt(activeRow.price)}</div>
            <span className={styles.sourcePill}>
              ● {String(activeRow.source || (activeRow.provider === 'webull' ? 'Nugaom Real-Time Quote' : 'Live Quote')).replace(/webull\s*(openapi|production|live)?/gi, 'Nugaom Live').trim()}
              {activeRow.tradeStatus ? ` (${activeRow.tradeStatus})` : ''}
            </span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <strong style={{ fontSize: '18px', color: (activeRow.changePercent ?? 0) >= 0 ? '#34d399' : '#fb7185' }}>
              {(activeRow.changePercent ?? 0) >= 0 ? '+' : ''}{fmt(activeRow.changePercent)}%
            </strong>
            <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '4px' }}>
              Health {activeRow.healthScore ?? '—'}/100 · RS {activeRow.rsRating ?? '—'}
            </div>
          </div>
        </div>

        <div className={styles.bookGrid}>
          <div className={styles.bookCell}>
            <span>BID (รับซื้อ)</span>
            <strong style={{ color: '#34d399' }}>
              ${fmt(activeRow.bid)} {activeRow.bidSize ? `× ${activeRow.bidSize}` : ''}
            </strong>
          </div>
          <div className={styles.bookCell}>
            <span>ASK (เสนอขาย)</span>
            <strong style={{ color: '#fb7185' }}>
              ${fmt(activeRow.ask)} {activeRow.askSize ? `× ${activeRow.askSize}` : ''}
            </strong>
          </div>
          <div className={styles.bookCell}>
            <span>SPREAD %</span>
            <strong>{Number.isFinite(activeRow.spreadPercent) ? `${activeRow.spreadPercent.toFixed(3)}%` : '—'}</strong>
          </div>
        </div>

        <div className={styles.ladderCard}>
          <div className={styles.sectionTitle}>
            <span>🎯 แผนเทรด 1.5R / 2.5R (ตำแหน่งราคาเทียบแผน)</span>
            <span style={{ color: '#38bdf8', fontSize: '11px' }}>Risk -{fmt(activeRow.riskPercent, 1)}%</span>
          </div>
          {tp2 > sl && (
            <div className={styles.ladderTrack}>
              <span className={styles.ladderPinEntry} style={{ left: `${entryPct}%` }} title={`Entry $${fmt(entry)}`} />
              <span className={styles.ladderPinNow} style={{ left: `${nowPct}%` }} title={`Now $${fmt(cur)}`} />
            </div>
          )}
          <div className={styles.ladderCols}>
            <div className={styles.ladderCol}>
              <span>STOP LOSS</span>
              <b style={{ color: '#fb7185' }}>${fmt(activeRow.stopLoss)}</b>
            </div>
            <div className={styles.ladderCol}>
              <span>ENTRY</span>
              <b style={{ color: '#38bdf8' }}>${fmt(activeRow.entry)}</b>
            </div>
            <div className={styles.ladderCol}>
              <span>TP1 (1.5R)</span>
              <b style={{ color: '#34d399' }}>${fmt(activeRow.tp1)}</b>
            </div>
            <div className={styles.ladderCol}>
              <span>TP2 (2.5R)</span>
              <b style={{ color: '#34d399' }}>${fmt(activeRow.tp2)}</b>
            </div>
          </div>
        </div>

        <div className={styles.simCard}>
          <div className={styles.sectionTitle}>
            <span>🎒 คำนวณงบไว (หนุ่มนักออม)</span>
            <span style={{ color: '#94a3b8', fontSize: '11px' }}>FX {liveFxRate.toFixed(2)} ฿/$</span>
          </div>
          <div className={styles.budgetRow}>
            <span style={{ fontSize: '12px', color: '#cbd5e1' }}>งบลงทุน (บาท):</span>
            <input
              type="number"
              min={100}
              step={1000}
              value={budgetThb}
              onChange={(e) => {
                const v = Math.max(100, Number(e.target.value) || 0);
                setBudgetThb(v);
                saveSizingProfile({ budgetThb: v });
              }}
              className={styles.budgetInput}
            />
          </div>
          {sim && (
            <div className={styles.simOutputs}>
              <div className={styles.bookCell}>
                <span>ได้จำนวนหุ้น</span>
                <strong>{sim.shares}</strong>
              </div>
              <div className={styles.bookCell}>
                <span>เสี่ยงถ้าหลุด SL</span>
                <strong style={{ color: '#fb7185' }}>-฿{sim.lossThb}</strong>
              </div>
              <div className={styles.bookCell}>
                <span>เป้ากำไร TP1 (1.5R)</span>
                <strong style={{ color: '#34d399' }}>+฿{sim.tp1Thb}</strong>
              </div>
            </div>
          )}
        </div>

        <div className={styles.fundCard}>
          <div className={styles.sectionTitle}>
            <span>📊 Fundamentals &amp; 52-Week Range</span>
            {dr && (
              <span style={{ color: '#c084fc', fontSize: '11px' }}>
                {activeRow.drBridge
                  ? `🇹🇭 ${dr.drSymbol}: ฿${activeRow.drBridge.drPriceThb.toFixed(2)} vs Fair ฿${activeRow.drBridge.fairValueThb.toFixed(2)} (${activeRow.drBridge.diffPct >= 0 ? '+' : ''}${activeRow.drBridge.diffPct.toFixed(2)}%)`
                  : `DR: ${dr.drSymbol} ${drPriceThb ? `≈ ฿${drPriceThb.toFixed(2)}` : ''}`}
              </span>
            )}
          </div>
          <div className={styles.fundGrid}>
            <div className={styles.bookCell}>
              <span>P/E · P/B</span>
              <strong>{fmt(activeRow.pe, 1)} · {fmt(activeRow.pb, 1)}</strong>
            </div>
            <div className={styles.bookCell}>
              <span>YIELD · EPS</span>
              <strong>{Number.isFinite(activeRow.dividendPercent) ? `${activeRow.dividendPercent.toFixed(2)}%` : '—'} · {fmt(activeRow.epsTtm, 2)}</strong>
            </div>
            <div className={styles.bookCell}>
              <span>52W RANGE</span>
              <strong>${fmt(activeRow.fiftyTwoWeekLow, 0)}–${fmt(activeRow.fiftyTwoWeekHigh, 0)}</strong>
            </div>
          </div>
        </div>

        {(intelLoading || intel) && (
          <div className={styles.fundCard}>
            <div className={styles.sectionTitle}>
              <span>🧠 Smart Money Flow &amp; Wall Street</span>
              <span style={{ color: '#38bdf8', fontSize: '11px' }}>
                {intelLoading ? 'กำลังดึง Intel…' : intel?.industryName || 'Production Intel'}
              </span>
            </div>
            {intel && (
              <div className={styles.fundGrid}>
                <div className={styles.bookCell}>
                  <span>ANALYSTS ({intel.analystRating?.total ?? '—'})</span>
                  <strong style={{ color: '#34d399' }}>
                    {intel.analystRating
                      ? `${intel.analystRating.strongBuy + intel.analystRating.buy} Buy · ${intel.analystRating.hold} Hold`
                      : '—'}
                  </strong>
                </div>
                <div className={styles.bookCell}>
                  <span>TARGET MEAN / HIGH</span>
                  <strong>
                    {intel.targetPrice?.mean ? `$${fmt(intel.targetPrice.mean, 0)} / $${fmt(intel.targetPrice.high, 0)}` : '—'}
                  </strong>
                </div>
                <div className={styles.bookCell}>
                  <span>LARGE FLOW (5D)</span>
                  {(() => {
                    const val = Number.isFinite(intel.largeNet5d) ? intel.largeNet5d : intel.capitalFlow?.at(-1)?.largeNet;
                    if (!Number.isFinite(val)) return <strong>—</strong>;
                    const netM = val / 1_000_000;
                    return (
                      <strong style={{ color: netM >= 0 ? '#34d399' : '#fb7185' }}>
                        {netM >= 0 ? '+' : ''}{netM.toFixed(1)}M$
                      </strong>
                    );
                  })()}
                </div>
              </div>
            )}
            {intel?.earnings && (
              <div style={{ marginTop: '8px', fontSize: '11.5px', color: '#cbd5e1' }}>
                📅 งบถัดไป/ล่าสุด ({intel.earnings.expectedDate || '—'}): EPS จริง{' '}
                <b>{fmt(intel.earnings.epsActual)}</b> vs คาด <b>{fmt(intel.earnings.epsEst)}</b>
              </div>
            )}
          </div>
        )}

        <div className={styles.actionsFooter}>
          <button type="button" className={styles.btnSecondary} onClick={copyProLine}>
            {copiedMode === 'line' ? '✓ คัดลอกส่ง LINE แล้ว!' : '📲 Copy ส่งกลุ่ม LINE'}
          </button>
          <button type="button" className={styles.btnPrimary} onClick={copyPersonal}>
            {copiedMode === 'personal' ? '✓ คัดลอกแผนส่วนตัวแล้ว!' : '📝 Copy แผนส่วนตัว'}
          </button>
          <button type="button" className={styles.btnGhost} style={{ gridColumn: 'span 1' }} onClick={watchAndAlert}>
            {watchedFeedback || '🔔 เฝ้า & พูดเตือน'}
          </button>
          <button type="button" className={styles.btnGhost} style={{ gridColumn: 'span 1' }} onClick={() => { onSendToSizing?.(activeRow); onClose?.(); }}>
            ⚖️ แบ่งไม้ &amp; เทียบ FX
          </button>
          <button type="button" className={styles.btnGhost} onClick={() => { onSendToCompare?.(activeRow.symbol); onClose?.(); }}>
            ⚔️ ส่งเข้าเทียบหุ้น (Head-to-Head Compare)
          </button>
          <button type="button" className={styles.btnGhost} onClick={() => { onOpenChart?.(activeRow); onClose?.(); }}>
            📈 เปิดกราฟแท่งเทียน {activeRow.symbol} เต็มจอ →
          </button>
        </div>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(drawerNode, document.body) : drawerNode;
}
