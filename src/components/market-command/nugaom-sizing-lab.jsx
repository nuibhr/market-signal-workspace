'use client';

import React, { useEffect, useMemo, useState } from 'react';
import styles from '../us/us-sizing-fx-lab.module.css';

const THAI_PROFILES = [
  { id: 'thai-2r', name: '🎒 หนุ่มนักออม Risk 2R (คุมเสี่ยง %)', feature: 'คำนวณขนาดไม้ปัดเป็น 100 หุ้นอัตโนมัติ ตามงบเสี่ยง 1%–2%' },
  { id: 'thai-budget', name: '💰 งบต่อไม้ (หนุ่มนักออม Budget)', feature: 'กำหนดงบต่อไม้เป็นบาท ปัดเข้า Board Lot 100 หุ้นทันที' },
];

const DR_PROFILES = [
  { id: 'dr-fractional', name: '🎒 หนุ่มนักออม DR (ขั้นต่ำ 1 หน่วย)', feature: 'ซื้อขาย DR บนกระดานไทยเริ่มต้นเพียง 1 หน่วย แบ่งไม้ย่อยได้แม่นยำ' },
  { id: 'dr-risk2r', name: '🛡️ โควตาเสี่ยง 2R (Risk %)', feature: 'คุมความเสี่ยงไม่เกิน 1%–2% ของพอร์ตรวมทั้งพอร์ต' },
];

function snapThaiTick(price) {
  if (!Number.isFinite(price) || price <= 0) return 0;
  let tick = 0.01;
  if (price >= 400) tick = 2;
  else if (price >= 200) tick = 1;
  else if (price >= 100) tick = 0.5;
  else if (price >= 25) tick = 0.25;
  else if (price >= 10) tick = 0.1;
  else if (price >= 5) tick = 0.05;
  else if (price >= 2) tick = 0.02;
  return Number((Math.round(price / tick) * tick).toFixed(2));
}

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
  const [selectedProfile, setSelectedProfile] = useState(profiles[0].id);
  const [sizingMode, setSizingMode] = useState(market === 'dr' ? 'budget' : 'risk');
  const [ticker, setTicker] = useState(defaultSym);
  const [entry, setEntry] = useState(initialEntry || (market === 'dr' ? 25.3 : 32.5));
  const [stopLoss, setStopLoss] = useState(initialStop || (market === 'dr' ? 23.2 : 30.75));
  const [portfolioThb, setPortfolioThb] = useState(100000);
  const [riskPct, setRiskPct] = useState(1.0);
  const [budgetThb, setBudgetThb] = useState(20000);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialTicker) setTicker(initialTicker);
    if (Number.isFinite(initialEntry) && initialEntry > 0) setEntry(initialEntry);
    if (Number.isFinite(initialStop) && initialStop > 0) setStopLoss(initialStop);
  }, [initialTicker, initialEntry, initialStop]);

  const calc = useMemo(() => {
    const lotStep = market === 'dr' ? 1 : 100;
    const rawEntry = Math.max(0.01, Number(entry) || 1);
    const safeEntry = market === 'thai' ? snapThaiTick(rawEntry) : rawEntry;
    const rawStop = Math.min(safeEntry - 0.01, Number(stopLoss) || safeEntry * 0.94);
    const safeStop = market === 'thai' ? Math.min(safeEntry - 0.01, snapThaiTick(rawStop)) : rawStop;
    const riskPerUnit = Math.max(0.01, safeEntry - safeStop);
    const slPct = (riskPerUnit / safeEntry) * 100;
    const tp1 = market === 'thai' ? snapThaiTick(safeEntry + riskPerUnit * 2) : Number((safeEntry + riskPerUnit * 2).toFixed(2));
    const tp2 = market === 'thai' ? snapThaiTick(safeEntry + riskPerUnit * 3) : Number((safeEntry + riskPerUnit * 3).toFixed(2));

    let units = 0;
    if (sizingMode === 'budget') {
      const maxUnits = Math.floor(budgetThb / safeEntry);
      units = Math.max(0, Math.floor(maxUnits / lotStep) * lotStep);
    } else {
      const riskBudget = (portfolioThb * riskPct) / 100;
      const byRisk = Math.floor(riskBudget / riskPerUnit);
      const byCap = Math.floor(portfolioThb / safeEntry);
      units = Math.max(0, Math.floor(Math.min(byRisk, byCap) / lotStep) * lotStep);
    }

    const capitalThb = units * safeEntry;
    const lossThb = units * riskPerUnit;
    const tp1Thb = units * (tp1 - safeEntry);
    const tp2Thb = units * (tp2 - safeEntry);

    return {
      lotStep,
      unitLabel: market === 'dr' ? 'หน่วย' : 'หุ้น',
      safeEntry,
      safeStop,
      units,
      capitalThb,
      lossThb,
      tp1,
      tp2,
      tp1Thb,
      tp2Thb,
      slPct,
    };
  }, [market, entry, stopLoss, sizingMode, portfolioThb, riskPct, budgetThb]);

  function copyOrder() {
    const profileName = profiles.find(p => p.id === selectedProfile)?.name || 'หนุ่มนักออม 2R';
    const text = `[Nugaom หนุ่มนักออม 2R · ${ticker} (${profileName})]\n` +
      `• จำนวนซื้อ: ${calc.units.toLocaleString('th-TH')} ${calc.unitLabel} (ใช้เงิน ฿${Math.round(calc.capitalThb).toLocaleString('th-TH')})\n` +
      `• Entry: ฿${calc.safeEntry.toFixed(2)} | Stop Loss: ฿${calc.safeStop.toFixed(2)} (-${calc.slPct.toFixed(1)}%)\n` +
      `• TP1 (2R): ฿${calc.tp1.toFixed(2)} (+฿${Math.round(calc.tp1Thb).toLocaleString('th-TH')})\n` +
      `• TP2 (3R): ฿${calc.tp2.toFixed(2)} (+฿${Math.round(calc.tp2Thb).toLocaleString('th-TH')})`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section id={market === 'dr' ? 'dr-sizing' : 'section-sizing'} className={styles.wrap} aria-label="คำนวณไม้ หนุ่มนักออม 2R">
      <div className={styles.grid}>
        <div className={styles.panel}>
          <div className={styles.title}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <img src="/nugaom-mascot.png" alt="หนุ่มนักออม" width={24} height={24} style={{ borderRadius: '8px', objectFit: 'cover' }} />
              {market === 'dr'
                ? 'คำนวณไม้ DR80 · หนุ่มนักออม 2R (ขั้นต่ำ 1 หน่วย)'
                : 'คำนวณไม้หุ้นไทย SET · หนุ่มนักออม 2R (Board Lot 100 หุ้น + Tick)'}
            </span>
            <span style={{ fontSize: '11px', color: '#34d399' }}>
              {market === 'dr' ? '1 Unit Min' : 'SET Tick Snap'}
            </span>
          </div>

          <div className={styles.brokerRow}>
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`${styles.chip} ${selectedProfile === p.id ? styles.chipActive : ''}`}
                onClick={() => {
                  setSelectedProfile(p.id);
                  setSizingMode(p.id.includes('budget') || p.id.includes('fractional') ? 'budget' : 'risk');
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
              onClick={() => setSizingMode('risk')}
            >
              🛡️ คุมเสี่ยงจากขนาดพอร์ต (Risk %)
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${sizingMode === 'budget' ? styles.modeBtnActive : ''}`}
              onClick={() => setSizingMode('budget')}
            >
              🎒 กำหนดงบต่อไม้ (หนุ่มนักออม)
            </button>
          </div>

          <div className={styles.inputsGrid}>
            <div className={styles.field}>
              <label>หุ้นที่วางแผน</label>
              <input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} />
            </div>
            {sizingMode === 'budget' ? (
              <div className={styles.field}>
                <label>งบต่อไม้ (บาท)</label>
                <input type="number" min={500} step={1000} value={budgetThb} onChange={(e) => setBudgetThb(Number(e.target.value) || 0)} />
              </div>
            ) : (
              <div className={styles.field}>
                <label>พอร์ตรวม (บาท) / เสี่ยง %</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input type="number" style={{ width: '65%' }} value={portfolioThb} onChange={(e) => setPortfolioThb(Number(e.target.value) || 1000)} />
                  <input type="number" step={0.25} style={{ width: '35%' }} value={riskPct} onChange={(e) => setRiskPct(Number(e.target.value) || 0.5)} />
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

          <div className={styles.rows}>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>ความเสี่ยงถ้าชน Stop Loss (1R · ฿{calc.safeStop.toFixed(2)})</span>
              <b style={{ color: '#fb7185' }}>-฿{Math.round(calc.lossThb).toLocaleString('th-TH')}</b>
            </div>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>เป้าหมาย TP1 (2R · ฿{calc.tp1.toFixed(2)})</span>
              <b style={{ color: '#34d399' }}>+฿{Math.round(calc.tp1Thb).toLocaleString('th-TH')}</b>
            </div>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>เป้าหมาย TP2 (3R · ฿{calc.tp2.toFixed(2)})</span>
              <b style={{ color: '#38bdf8' }}>+฿{Math.round(calc.tp2Thb).toLocaleString('th-TH')}</b>
            </div>
          </div>

          <div className={styles.btnRow}>
            <button type="button" className={styles.btnSecondary} onClick={copyOrder}>
              {copied ? '✓ คัดลอกแผนหนุ่มนักออมแล้ว!' : '📋 Copy แผนเทรด'}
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
