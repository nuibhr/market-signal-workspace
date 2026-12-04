'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { formatPersonalTradePlan, formatProLineTradePlan } from '../../market-data/line-share.mjs';
import { computeLotAwareSizing, readSizingProfile, saveSizingProfile } from '../../market-data/sizing-profile.mjs';
import styles from '../us/us-sizing-fx-lab.module.css';

const THAI_PROFILES = [
  { id: 'thai-2r', name: '🛡️ คุมเสี่ยงพอร์ต 2R (จำค่าพอร์ตอัตโนมัติ)', feature: 'คำนวณขนาดไม้ปัดเป็น 100 หุ้นตาม % เสี่ยงของพอร์ต' },
  { id: 'thai-budget', name: '🎒 งบคงที่ต่อไม้ (Budget)', feature: 'กำหนดงบต่อไม้เป็นบาท ปัดเข้า Board Lot 100 หุ้นทันที' },
];

const DR_PROFILES = [
  { id: 'dr-fractional', name: '🎒 หนุ่มนักออม DR (ขั้นต่ำ 1 หน่วย)', feature: 'ซื้อขาย DR บนกระดานไทยเริ่มต้น 1 หน่วย แบ่งไม้ย่อยได้แม่นยำ' },
  { id: 'dr-risk2r', name: '🛡️ คุมเสี่ยงพอร์ต 2R (Risk %)', feature: 'คุมความเสี่ยงไม่เกิน 1%–2% ของพอร์ตรวมทั้งพอร์ต' },
];

export default function NugaomSizingLab({
  market = 'thai',
  picks = [],
  initialTicker = null,
  initialEntry = null,
  initialStop = null,
  onSelectChart,
}) {
  const profiles = market === 'dr' ? DR_PROFILES : THAI_PROFILES;
  const defaultSym = initialTicker || (market === 'dr' ? 'NVDA80' : 'PTT');
  const [savedProfile, setSavedProfile] = useState(() => readSizingProfile());
  const [selectedProfile, setSelectedProfile] = useState(() => {
    const mode = readSizingProfile().mode;
    if (market === 'dr') return mode === 'budget' ? 'dr-fractional' : 'dr-risk2r';
    return mode === 'budget' ? 'thai-budget' : 'thai-2r';
  });
  const [sizingMode, setSizingMode] = useState(() => (market === 'dr' ? readSizingProfile().mode : readSizingProfile().mode));
  const [ticker, setTicker] = useState(defaultSym);
  const [entry, setEntry] = useState(initialEntry || (market === 'dr' ? 25.3 : 32.5));
  const [stopLoss, setStopLoss] = useState(initialStop || (market === 'dr' ? 23.2 : 30.75));
  const [copiedMode, setCopiedMode] = useState('');

  const updateProfile = (patch) => {
    setSavedProfile((prev) => saveSizingProfile({ ...prev, ...patch }));
  };

  useEffect(() => {
    setSavedProfile(readSizingProfile());
  }, []);

  useEffect(() => {
    if (initialTicker) setTicker(initialTicker);
    if (Number.isFinite(initialEntry) && initialEntry > 0) setEntry(initialEntry);
    if (Number.isFinite(initialStop) && initialStop > 0) setStopLoss(initialStop);
  }, [initialTicker, initialEntry, initialStop]);

  const calc = useMemo(() => {
    return computeLotAwareSizing({
      market,
      entry,
      stopLoss,
      mode: sizingMode,
      portfolioThb: savedProfile.portfolioThb,
      riskPct: savedProfile.riskPct,
      budgetThb: savedProfile.budgetThb,
    });
  }, [market, entry, stopLoss, sizingMode, savedProfile]);

  const activePick = useMemo(
    () => picks.find((p) => p.symbol === ticker) || null,
    [picks, ticker]
  );

  function copyProLine() {
    const text = formatProLineTradePlan({
      market,
      symbol: ticker,
      name: activePick?.name,
      section: activePick?.section,
      price: activePick?.currentDrPrice ?? activePick?.price ?? calc.safeEntry,
      changePct: activePick?.changePercent ?? activePick?.changePct,
      entry: calc.safeEntry,
      stopLoss: calc.safeStop,
      tp1: calc.tp1,
      tp2: calc.tp2,
      stage: activePick?.stage,
      score: activePick?.score,
      rvol: activePick?.rvol,
      smcTags: activePick?.smc?.tags || [],
    });
    navigator.clipboard?.writeText(text);
    setCopiedMode('line');
    setTimeout(() => setCopiedMode(''), 2000);
  }

  function copyPersonal() {
    const text = formatPersonalTradePlan({
      market,
      symbol: ticker,
      price: activePick?.currentDrPrice ?? activePick?.price ?? calc.safeEntry,
      entry: calc.safeEntry,
      stopLoss: calc.safeStop,
      tp1: calc.tp1,
      tp2: calc.tp2,
      units: calc.units,
      unitLabel: calc.unitLabel,
      capitalThb: calc.capitalThb,
      riskThb: calc.riskThb,
      tp1Thb: calc.tp1Thb,
      modeLabel: sizingMode === 'budget'
        ? `งบ ฿${savedProfile.budgetThb.toLocaleString('th-TH')}`
        : `พอร์ต ฿${savedProfile.portfolioThb.toLocaleString('th-TH')} · เสี่ยง ${savedProfile.riskPct}%`,
    });
    navigator.clipboard?.writeText(text);
    setCopiedMode('personal');
    setTimeout(() => setCopiedMode(''), 2000);
  }

  return (
    <section id={market === 'dr' ? 'dr-sizing' : 'section-sizing'} className={styles.wrap} aria-label="คำนวณไม้และแบ่งไม้ 2R">
      <div className={styles.grid}>
        <div className={styles.panel}>
          <div className={styles.title}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <img src="/nugaom-mascot.png" alt="หนุ่มนักออม" width={24} height={24} style={{ borderRadius: '8px', objectFit: 'cover' }} />
              {market === 'dr'
                ? 'แบ่งไม้ & คุมเสี่ยง DR80 (จำค่าพอร์ตอัตโนมัติ)'
                : 'แบ่งไม้ & คุมเสี่ยงหุ้นไทย SET (จำค่าพอร์ต + ปัด Tick)'}
            </span>
            <span style={{ fontSize: '11px', color: '#34d399' }}>
              {market === 'dr' ? '1 Unit Min' : 'SET Tick + 2-Tranche'}
            </span>
          </div>

          <div className={styles.brokerRow}>
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`${styles.chip} ${selectedProfile === p.id ? styles.chipActive : ''}`}
                onClick={() => {
                  const nextMode = p.id.includes('budget') || p.id.includes('fractional') ? 'budget' : 'risk';
                  setSelectedProfile(p.id);
                  setSizingMode(nextMode);
                  updateProfile({ mode: nextMode });
                }}
                title={p.feature}
              >
                {p.name}
              </button>
            ))}
          </div>

          {picks.length > 0 && (
            <div className={styles.tickerChips}>
              {picks.slice(0, 6).map((p) => {
                const pPrice = p.currentDrPrice ?? p.price ?? p.plan?.entry;
                const pEntry = p.plan?.entry ?? p.scored?.entry ?? pPrice;
                const pStop = p.plan?.stopLoss ?? p.scored?.sl ?? (pEntry ? Number((pEntry * 0.94).toFixed(2)) : null);
                return (
                  <button
                    key={p.symbol}
                    type="button"
                    className={`${styles.chip} ${ticker === p.symbol ? styles.chipActive : ''}`}
                    onClick={() => {
                      setTicker(p.symbol);
                      if (Number.isFinite(pEntry) && pEntry > 0) setEntry(Number(pEntry.toFixed(2)));
                      if (Number.isFinite(pStop) && pStop > 0) setStopLoss(Number(pStop.toFixed(2)));
                    }}
                  >
                    {p.symbol} {Number.isFinite(pPrice) ? `(฿${Number(pPrice).toFixed(2)})` : ''}
                  </button>
                );
              })}
            </div>
          )}

          <div className={styles.modeTabs}>
            <button
              type="button"
              className={`${styles.modeBtn} ${sizingMode === 'risk' ? styles.modeBtnActive : ''}`}
              onClick={() => { setSizingMode('risk'); updateProfile({ mode: 'risk' }); }}
            >
              🛡️ คุมเสี่ยงจากพอร์ต (%)
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${sizingMode === 'budget' ? styles.modeBtnActive : ''}`}
              onClick={() => { setSizingMode('budget'); updateProfile({ mode: 'budget' }); }}
            >
              🎒 กำหนดงบต่อไม้ (฿)
            </button>
          </div>

          <div className={styles.inputsGrid}>
            <div className={styles.field}>
              <label>หุ้นที่วางแผน</label>
              <input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} />
            </div>
            {sizingMode === 'budget' ? (
              <div className={styles.field}>
                <label>งบต่อไม้ (บาท · จำอัตโนมัติ)</label>
                <input
                  type="number"
                  min={500}
                  step={1000}
                  value={savedProfile.budgetThb}
                  onChange={(e) => updateProfile({ budgetThb: Math.max(500, Number(e.target.value) || 0) })}
                />
              </div>
            ) : (
              <div className={styles.field}>
                <label>พอร์ตรวม (฿) / เสี่ยง % (จำอัตโนมัติ)</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="number"
                    style={{ width: '65%' }}
                    value={savedProfile.portfolioThb}
                    onChange={(e) => updateProfile({ portfolioThb: Math.max(1000, Number(e.target.value) || 1000) })}
                  />
                  <input
                    type="number"
                    step={0.25}
                    min={0.25}
                    max={5}
                    style={{ width: '35%' }}
                    value={savedProfile.riskPct}
                    onChange={(e) => updateProfile({ riskPct: Math.max(0.25, Math.min(5, Number(e.target.value) || 0.5)) })}
                  />
                </div>
              </div>
            )}
            <div className={styles.field}>
              <label>ราคาเข้า Entry (฿)</label>
              <input type="number" step={0.05} value={entry} onChange={(e) => setEntry(Number(e.target.value) || 0)} />
            </div>
            <div className={styles.field}>
              <label>จุดตัดขาดทุน SL (฿)</label>
              <input type="number" step={0.05} value={stopLoss} onChange={(e) => setStopLoss(Number(e.target.value) || 0)} />
            </div>
          </div>
        </div>

        <div className={styles.panel}>
          <div className={styles.bigHero}>
            <span>จำนวนซื้อที่เหมาะสม ({ticker})</span>
            <strong>{calc.units.toLocaleString('th-TH')} {calc.unitLabel}</strong>
            <span>
              ใช้เงิน ฿{Math.round(calc.capitalThb).toLocaleString('th-TH')} · Entry ฿{calc.safeEntry.toFixed(2)} · SL -{calc.slPct.toFixed(1)}%
            </span>
          </div>

          {calc.lotWarning && (
            <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(251, 191, 36, 0.35)', color: '#fde68a', fontSize: '12px', marginBottom: '10px' }}>
              ⚠️ {calc.lotWarning}
            </div>
          )}

          <div className={styles.rows}>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>ความเสี่ยงถ้าชน Stop Loss (1R · ฿{calc.safeStop.toFixed(2)})</span>
              <b style={{ color: '#fb7185' }}>-฿{Math.round(calc.riskThb).toLocaleString('th-TH')}</b>
            </div>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>เป้าหมาย TP1 (1.5R · ฿{calc.tp1.toFixed(2)})</span>
              <b style={{ color: '#34d399' }}>+฿{Math.round(calc.tp1Thb).toLocaleString('th-TH')}</b>
            </div>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>เป้าหมาย TP2 (2.5R · ฿{calc.tp2.toFixed(2)})</span>
              <b style={{ color: '#38bdf8' }}>+฿{Math.round(calc.tp2Thb).toLocaleString('th-TH')}</b>
            </div>
            {calc.splitPlan && (
              <div className={styles.rowItem}>
                <span style={{ color: '#94a3b8' }}>⚖️ แนะนำแบ่งเข้า 2 ไม้</span>
                <b style={{ color: '#fde68a' }}>
                  ไม้ 1: {calc.splitPlan.tranche1Units.toLocaleString('th-TH')} @฿{calc.splitPlan.tranche1Price.toFixed(2)} · ไม้ 2: {calc.splitPlan.tranche2Units.toLocaleString('th-TH')} @฿{calc.splitPlan.tranche2Price.toFixed(2)}
                </b>
              </div>
            )}
          </div>

          <div className={styles.btnRow}>
            <button type="button" className={styles.btnSecondary} onClick={copyProLine}>
              {copiedMode === 'line' ? '✓ คัดลอกส่ง LINE แล้ว!' : '📲 Copy ส่งกลุ่ม LINE'}
            </button>
            <button type="button" className={styles.btnSecondary} onClick={copyPersonal}>
              {copiedMode === 'personal' ? '✓ คัดลอกแผนส่วนตัวแล้ว!' : '📝 Copy แผนส่วนตัว'}
            </button>
            {onSelectChart && (
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => onSelectChart({ id: market, market, symbol: ticker, name: ticker })}
              >
                📈 เปิดกราฟ {ticker} →
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
