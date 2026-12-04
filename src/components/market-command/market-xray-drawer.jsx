'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { useMonitor } from '../monitor/monitor-provider.jsx';
import { formatPersonalTradePlan, formatProLineTradePlan } from '../../market-data/line-share.mjs';
import { computeLotAwareSizing, readSizingProfile, saveSizingProfile } from '../../market-data/sizing-profile.mjs';
import styles from '../us/us-xray-drawer.module.css';

const fmt = (v, d = 2) => (Number.isFinite(Number(v)) ? Number(v).toFixed(d) : '—');
const pctDiff = (base, target) => {
  const b = Number(base);
  const t = Number(target);
  if (!Number.isFinite(b) || !Number.isFinite(t) || b <= 0) return '';
  const p = ((t - b) / b) * 100;
  return `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`;
};

export default function MarketXrayDrawer({
  market = 'thai',
  row,
  onClose,
  onSendToSizing,
  onSendToCompare,
  onOpenChart,
}) {
  const [profile, setProfile] = useState(() => readSizingProfile());
  const [copiedMode, setCopiedMode] = useState('');
  const [watchedFeedback, setWatchedFeedback] = useState('');
  const [liveRow, setLiveRow] = useState(null);
  const monitor = useMonitor();

  useEffect(() => {
    setProfile(readSizingProfile());
  }, [row?.symbol]);

  const updateProfile = (patch) => {
    setProfile((prev) => saveSizingProfile({ ...prev, ...patch }));
  };

  const active = useMemo(() => {
    if (!row) return null;
    const extra = liveRow && liveRow.symbol === row.symbol ? liveRow : {};
    const price = extra.price ?? row.currentDrPrice ?? row.price ?? row.drPrice ?? null;
    const entry = extra.plan?.entry ?? row.plan?.entry ?? row.scored?.entry ?? (price ? Number((price * 0.985).toFixed(2)) : null);
    const stopLoss = extra.plan?.stopLoss ?? row.plan?.stopLoss ?? row.scored?.sl ?? (entry ? Number((entry * 0.94).toFixed(2)) : null);
    const risk = entry && stopLoss ? Math.max(0.01, entry - stopLoss) : 0;
    const tp1 = extra.plan?.minimumTarget ?? row.plan?.minimumTarget ?? row.scored?.tp1 ?? (entry ? Number((entry + risk * 1.5).toFixed(2)) : null);
    const tp2 = extra.plan?.target2 ?? row.plan?.target2 ?? row.scored?.tp2 ?? (entry ? Number((entry + risk * 2.5).toFixed(2)) : null);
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
    setCopiedMode('');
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
    if (!active || !Number.isFinite(Number(active.entry)) || !Number.isFinite(Number(active.stopLoss)) || Number(active.entry) <= 0) {
      return null;
    }
    return computeLotAwareSizing({
      market,
      entry: active.entry,
      stopLoss: active.stopLoss,
      mode: profile.mode,
      portfolioThb: profile.portfolioThb,
      riskPct: profile.riskPct,
      budgetThb: profile.budgetThb,
    });
  }, [active, market, profile]);

  if (!active) return null;

  const sl = Number(active.stopLoss) || 0;
  const entry = Number(active.entry) || 0;
  const cur = Number(active.price) || 0;
  const tp2 = Number(active.tp2) || 0;
  const span = tp2 > sl ? tp2 - sl : 1;
  const entryPct = Math.max(4, Math.min(96, ((entry - sl) / span) * 100));
  const nowPct = Math.max(4, Math.min(96, ((cur - sl) / span) * 100));
  const bridge = active.bridge || null;
  const smcTags = active.smc?.tags || [];
  const passedCriteria = (active.criteria || []).filter(c => c.passed).map(c => c.label);

  function copyProLine() {
    const text = formatProLineTradePlan({
      market,
      symbol: active.symbol,
      name: active.name,
      section: active.section,
      price: active.price,
      changePct: active.changePct,
      entry: active.entry,
      stopLoss: active.stopLoss,
      tp1: active.tp1,
      tp2: active.tp2,
      stage: active.stage,
      score: active.score ?? (active.scored?.totalScore != null ? Math.round(active.scored.totalScore / 2) : null),
      rvol: active.rvol,
      smcTags,
      criteriaPassed: passedCriteria,
    });
    navigator.clipboard?.writeText(text);
    setCopiedMode('line');
    setTimeout(() => setCopiedMode(''), 2000);
  }

  function copyPersonal() {
    const text = formatPersonalTradePlan({
      market,
      symbol: active.symbol,
      price: active.price,
      entry: sim?.safeEntry ?? active.entry,
      stopLoss: sim?.safeStop ?? active.stopLoss,
      tp1: sim?.tp1 ?? active.tp1,
      tp2: sim?.tp2 ?? active.tp2,
      units: sim?.units ?? 0,
      unitLabel: sim?.unitLabel || (market === 'dr' ? 'หน่วย' : 'หุ้น'),
      capitalThb: sim?.capitalThb ?? 0,
      riskThb: sim?.riskThb ?? 0,
      tp1Thb: sim?.tp1Thb ?? 0,
      modeLabel: profile.mode === 'budget' ? `งบ ฿${profile.budgetThb.toLocaleString('th-TH')}` : `คุมเสี่ยง ${profile.riskPct}% พอร์ต`,
    });
    navigator.clipboard?.writeText(text);
    setCopiedMode('personal');
    setTimeout(() => setCopiedMode(''), 2000);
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

  const drawerNode = (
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
                  {market === 'dr' ? 'DR80 / หุ้นโลก' : active.section === 'MAI_INITIAL' ? 'mai' : 'SET / หุ้นไทย'}
                </span>
              </h2>
              <small>{active.name || active.symbol}{active.sector ? ` · ${active.sector}` : ''}</small>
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

        {(smcTags.length > 0 || active.smc?.activeOb || active.smc?.activeFvg) && (
          <div className={styles.smcRow} aria-label="สถานะ Smart Money Concepts">
            {smcTags.map((tag) => (
              <span key={tag} className={styles.smcBadge}>⚡ {tag}</span>
            ))}
            {active.smc?.activeOb && (
              <span className={styles.smcBadge}>OB ฿{fmt(active.smc.activeOb.bottom)}–฿{fmt(active.smc.activeOb.top)}</span>
            )}
            {active.smc?.activeFvg && (
              <span className={styles.smcBadge}>FVG ฿{fmt(active.smc.activeFvg.bottom)}–฿{fmt(active.smc.activeFvg.top)}</span>
            )}
          </div>
        )}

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
            <span>🎯 แผน SL แคบ · TP1 (1.5R) / TP2 (2.5R)</span>
            <span style={{ color: '#38bdf8', fontSize: '11px' }}>
              SL {pctDiff(entry, sl)} · TP1 {pctDiff(entry, active.tp1)}
            </span>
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
              <span>{pctDiff(entry, sl)}</span>
            </div>
            <div className={styles.ladderCol}>
              <span>ENTRY</span>
              <b style={{ color: '#38bdf8' }}>฿{fmt(active.entry)}</b>
              <span>จุดรับ</span>
            </div>
            <div className={styles.ladderCol}>
              <span>TP1 (1.5R)</span>
              <b style={{ color: '#34d399' }}>฿{fmt(active.tp1)}</b>
              <span>{pctDiff(entry, active.tp1)}</span>
            </div>
            <div className={styles.ladderCol}>
              <span>TP2 (2.5R)</span>
              <b style={{ color: '#34d399' }}>฿{fmt(active.tp2)}</b>
              <span>{pctDiff(entry, active.tp2)}</span>
            </div>
          </div>

          {Array.isArray(active.criteria) && active.criteria.length > 0 && (
            <div className={styles.criteriaList}>
              {active.criteria.slice(0, 6).map((c) => (
                <div key={c.id || c.label} className={styles.criteriaChip} data-pass={c.passed ? 'true' : 'false'} title={c.label}>
                  {c.passed ? '✓' : '·'} {c.label}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={styles.simCard}>
          <div className={styles.sectionTitle}>
            <span>🛡️ ขนาดไม้ส่วนตัว (จำค่าพอร์ตอัตโนมัติ)</span>
            <span style={{ color: '#94a3b8', fontSize: '11px' }}>
              {market === 'dr' ? 'ขั้นต่ำ 1 หน่วย' : 'ปัด 100 หุ้น'}
            </span>
          </div>
          <div className={styles.modeSwitch}>
            <button
              type="button"
              className={styles.modePill}
              aria-pressed={profile.mode === 'risk'}
              onClick={() => updateProfile({ mode: 'risk' })}
            >
              🛡️ คุมเสี่ยงพอร์ต ({profile.riskPct}%)
            </button>
            <button
              type="button"
              className={styles.modePill}
              aria-pressed={profile.mode === 'budget'}
              onClick={() => updateProfile({ mode: 'budget' })}
            >
              🎒 งบต่อไม้ (฿)
            </button>
          </div>

          {profile.mode === 'risk' ? (
            <div className={styles.budgetRow}>
              <span style={{ fontSize: '12px', color: '#cbd5e1' }}>พอร์ตรวม (฿) / เสี่ยง %:</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="number"
                  min={5000}
                  step={10000}
                  value={profile.portfolioThb}
                  onChange={(e) => updateProfile({ portfolioThb: Math.max(1000, Number(e.target.value) || 10000) })}
                  className={styles.budgetInput}
                  style={{ width: '105px' }}
                  aria-label="พอร์ตรวมบาท"
                />
                <input
                  type="number"
                  min={0.25}
                  max={5}
                  step={0.25}
                  value={profile.riskPct}
                  onChange={(e) => updateProfile({ riskPct: Math.max(0.25, Math.min(5, Number(e.target.value) || 1)) })}
                  className={styles.budgetInput}
                  style={{ width: '64px' }}
                  aria-label="เปอร์เซ็นต์เสี่ยงต่อไม้"
                />
              </div>
            </div>
          ) : (
            <div className={styles.budgetRow}>
              <span style={{ fontSize: '12px', color: '#cbd5e1' }}>งบต่อไม้ (บาท):</span>
              <input
                type="number"
                min={500}
                step={1000}
                value={profile.budgetThb}
                onChange={(e) => updateProfile({ budgetThb: Math.max(500, Number(e.target.value) || 0) })}
                className={styles.budgetInput}
              />
            </div>
          )}

          {sim && (
            <>
              <div className={styles.simOutputs}>
                <div className={styles.bookCell}>
                  <span>ซื้อได้ ({sim.unitLabel})</span>
                  <strong>{sim.units.toLocaleString('th-TH')}</strong>
                </div>
                <div className={styles.bookCell}>
                  <span>เสี่ยง 1R (SL)</span>
                  <strong style={{ color: '#fb7185' }}>-฿{Math.round(sim.riskThb).toLocaleString('th-TH')}</strong>
                </div>
                <div className={styles.bookCell}>
                  <span>เป้า TP1 (1.5R)</span>
                  <strong style={{ color: '#34d399' }}>+฿{Math.round(sim.tp1Thb).toLocaleString('th-TH')}</strong>
                </div>
              </div>
              {sim.lotWarning && <div className={styles.lotWarn}>⚠️ {sim.lotWarning}</div>}
            </>
          )}
        </div>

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
          <button type="button" className={styles.btnGhost} style={{ gridColumn: 'span 1' }} onClick={() => { onSendToSizing?.(active); onClose?.(); }}>
            ⚖️ แบ่งไม้เข้า (Scale-in)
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
  return typeof document !== 'undefined' ? createPortal(drawerNode, document.body) : drawerNode;
}
