'use client';

import React, { useEffect, useMemo, useState } from 'react';
import styles from './us-sizing-fx-lab.module.css';

export const NUGAOM_SIZING_PROFILES = [
  { id: 'nugaom-fractional', name: '🎒 หนุ่มนักออม เศษหุ้น', feature: 'วางแผนจากงบเงินบาท · แบ่งสะสม Fractional ตามความเสี่ยงจริง' },
  { id: 'nugaom-risk2r', name: '🛡️ คุมเสี่ยง 1–2% (1.5R/2.5R)', feature: 'คุมความเสี่ยงไม่เกิน 1%–2% ต่อไม้ตามขนาดพอร์ตหลัก' },
  { id: 'nugaom-swing', name: '⚡ หนุ่มนักออม Swing 3 ไม้', feature: 'ทยอยแบ่งเข้า 3 ระดับ ไม่ใส่เต็มพอร์ตในไม้เดียว' },
];

export default function UsSizingFxLab({
  picks = [],
  initialTicker = 'NVDA',
  initialEntry = 149.3,
  initialStop = 140.0,
  liveFxPrice = 34.5,
  onSelectChart,
}) {
  const [selectedProfile, setSelectedProfile] = useState('nugaom-fractional');
  const [sizingMode, setSizingMode] = useState('fractional'); // fractional | whole
  const [ticker, setTicker] = useState(initialTicker);
  const [entry, setEntry] = useState(initialEntry);
  const [stopLoss, setStopLoss] = useState(initialStop);
  const [budgetThb, setBudgetThb] = useState(10000);
  const [portfolioUsd, setPortfolioUsd] = useState(10000);
  const [riskPct, setRiskPct] = useState(1.0);
  const [copied, setCopied] = useState(false);

  // FX Simulator State
  const [currentFx, setCurrentFx] = useState(liveFxPrice > 0 ? liveFxPrice : 34.5);
  const [entryFx, setEntryFx] = useState(35.5);
  const [stockReturnPct, setStockReturnPct] = useState(15.0);
  const [investUsd, setInvestUsd] = useState(5000);

  useEffect(() => {
    setTicker(initialTicker);
    if (Number.isFinite(initialEntry) && initialEntry > 0) setEntry(initialEntry);
    if (Number.isFinite(initialStop) && initialStop > 0) setStopLoss(initialStop);
  }, [initialTicker, initialEntry, initialStop]);

  useEffect(() => {
    if (liveFxPrice > 0) setCurrentFx(liveFxPrice);
  }, [liveFxPrice]);

  const calc = useMemo(() => {
    const safeEntry = Math.max(0.01, Number(entry) || 1);
    const safeStop = Math.min(safeEntry - 0.01, Number(stopLoss) || safeEntry * 0.94);
    const riskPerShare = Math.max(0.01, safeEntry - safeStop);
    const slPct = (riskPerShare / safeEntry) * 100;
    const tp1 = safeEntry + riskPerShare * 1.5;
    const tp2 = safeEntry + riskPerShare * 2.5;

    if (sizingMode === 'fractional') {
      const budgetUsd = budgetThb / Math.max(1, currentFx);
      const shares = Number((budgetUsd / safeEntry).toFixed(4));
      const lossUsd = shares * riskPerShare;
      const tp1Usd = shares * riskPerShare * 1.5;
      const tp2Usd = shares * riskPerShare * 2.5;
      return {
        shares,
        capitalUsd: budgetUsd,
        capitalThb: budgetThb,
        lossUsd,
        lossThb: lossUsd * currentFx,
        tp1,
        tp2,
        tp1Usd,
        tp1Thb: tp1Usd * currentFx,
        tp2Thb: tp2Usd * currentFx,
        slPct,
      };
    }

    const maxRiskUsd = (portfolioUsd * riskPct) / 100;
    const shares = Math.max(1, Math.floor(maxRiskUsd / riskPerShare));
    const capitalUsd = shares * safeEntry;
    const lossUsd = shares * riskPerShare;
    const tp1Usd = shares * riskPerShare * 1.5;
    const tp2Usd = shares * riskPerShare * 2.5;
    return {
      shares,
      capitalUsd,
      capitalThb: capitalUsd * currentFx,
      lossUsd,
      lossThb: lossUsd * currentFx,
      tp1,
      tp2,
      tp1Usd,
      tp1Thb: tp1Usd * currentFx,
      tp2Thb: tp2Usd * currentFx,
      slPct,
    };
  }, [entry, stopLoss, sizingMode, budgetThb, portfolioUsd, riskPct, currentFx]);

  const fxStats = useMemo(() => {
    const fxChangePct = ((currentFx - entryFx) / Math.max(1, entryFx)) * 100;
    const netThbPct = ((1 + stockReturnPct / 100) * (1 + fxChangePct / 100) - 1) * 100;
    const initThb = investUsd * entryFx;
    const unhedgedThb = investUsd * (1 + stockReturnPct / 100) * currentFx - initThb;
    const hedgedThb = investUsd * (1 + stockReturnPct / 100) * entryFx - initThb;
    return { fxChangePct, netThbPct, unhedgedThb, hedgedThb, dragThb: unhedgedThb - hedgedThb };
  }, [currentFx, entryFx, stockReturnPct, investUsd]);

  function copyOrder() {
    const profileName = NUGAOM_SIZING_PROFILES.find(b => b.id === selectedProfile)?.name || 'หนุ่มนักออม Plan';
    const text = `[Nugaom แผนเทรด 1.5R/2.5R · ${ticker} (${profileName})]\n` +
      `• จำนวนหุ้น: ${calc.shares} หุ้น (${Math.round(calc.capitalThb).toLocaleString('th-TH')} บาท)\n` +
      `• Entry: $${Number(entry).toFixed(2)}\n` +
      `• Stop Loss: $${Number(stopLoss).toFixed(2)} (-${calc.slPct.toFixed(1)}%)\n` +
      `• Target 1 (1.5R): $${calc.tp1.toFixed(2)} (+฿${Math.round(calc.tp1Thb).toLocaleString('th-TH')})\n` +
      `• Target 2 (2.5R): $${calc.tp2.toFixed(2)}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.grid}>
        <div className={styles.panel}>
          <div className={styles.title}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <img src="/nugaom-mascot.png" alt="หนุ่มนักออม" width={24} height={24} style={{ borderRadius: '8px', objectFit: 'cover' }} />
              คำนวณขนาดไม้ หนุ่มนักออม (1.5R / 2.5R) &amp; ค่าเงินบาท
            </span>
            <span style={{ fontSize: '11px', color: '#34d399' }}>FX: {currentFx.toFixed(2)} ฿/$</span>
          </div>

          <div className={styles.brokerRow}>
            {NUGAOM_SIZING_PROFILES.map(b => (
              <button
                key={b.id}
                type="button"
                className={`${styles.chip} ${selectedProfile === b.id ? styles.chipActive : ''}`}
                onClick={() => {
                  setSelectedProfile(b.id);
                  if (b.id === 'nugaom-risk2r') setSizingMode('whole');
                  else setSizingMode('fractional');
                }}
                title={b.feature}
              >
                {b.name}
              </button>
            ))}
          </div>

          {picks.length > 0 && (
            <div className={styles.tickerChips}>
              {picks.slice(0, 6).map(p => (
                <button
                  key={p.symbol}
                  type="button"
                  className={`${styles.chip} ${ticker === p.symbol ? styles.chipActive : ''}`}
                  onClick={() => {
                    setTicker(p.symbol);
                    if (p.entry > 0) setEntry(p.entry);
                    if (p.stopLoss > 0) setStopLoss(p.stopLoss);
                  }}
                >
                  {p.symbol} (${Number(p.price || p.entry).toFixed(2)})
                </button>
              ))}
            </div>
          )}

          <div className={styles.modeTabs}>
            <button
              type="button"
              className={`${styles.modeBtn} ${sizingMode === 'fractional' ? styles.modeBtnActive : ''}`}
              onClick={() => setSizingMode('fractional')}
            >
              🎒 งบเงินบาท / เศษหุ้น (หนุ่มนักออม)
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${sizingMode === 'whole' ? styles.modeBtnActive : ''}`}
              onClick={() => setSizingMode('whole')}
            >
              💵 พอร์ต USD / คุมความเสี่ยง %
            </button>
          </div>

          <div className={styles.inputsGrid}>
            <div className={styles.field}>
              <label>หุ้นที่วางแผน</label>
              <input value={ticker} onChange={e => setTicker(e.target.value.toUpperCase())} />
            </div>
            {sizingMode === 'fractional' ? (
              <div className={styles.field}>
                <label>งบลงทุน (บาท)</label>
                <input type="number" min={100} step={1000} value={budgetThb} onChange={e => setBudgetThb(Number(e.target.value) || 0)} />
              </div>
            ) : (
              <div className={styles.field}>
                <label>ขนาดพอร์ต ($ USD) / เสี่ยง %</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input type="number" style={{ width: '65%' }} value={portfolioUsd} onChange={e => setPortfolioUsd(Number(e.target.value) || 100)} />
                  <input type="number" step={0.25} style={{ width: '35%' }} value={riskPct} onChange={e => setRiskPct(Number(e.target.value) || 0.5)} />
                </div>
              </div>
            )}
            <div className={styles.field}>
              <label>ราคาเข้า Entry ($)</label>
              <input type="number" step={0.1} value={entry} onChange={e => setEntry(Number(e.target.value) || 0)} />
            </div>
            <div className={styles.field}>
              <label>จุดตัดขาดทุน Stop Loss ($)</label>
              <input type="number" step={0.1} value={stopLoss} onChange={e => setStopLoss(Number(e.target.value) || 0)} />
            </div>
          </div>
        </div>

        <div className={styles.panel}>
          <div className={styles.bigHero}>
            <span>จำนวนหุ้นที่เหมาะสม ({ticker})</span>
            <strong>{calc.shares} หุ้น</strong>
            <span>
              ใช้ทุน ${calc.capitalUsd.toFixed(2)} (≈ ฿{Math.round(calc.capitalThb).toLocaleString('th-TH')}) · SL -{calc.slPct.toFixed(1)}%
            </span>
          </div>

          <div className={styles.rows}>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>ความเสี่ยงถ้าชน Stop Loss (1R)</span>
              <b style={{ color: '#fb7185' }}>-${calc.lossUsd.toFixed(2)} (-฿{Math.round(calc.lossThb).toLocaleString('th-TH')})</b>
            </div>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>เป้าหมาย TP1 (1.5R · ${calc.tp1.toFixed(2)})</span>
              <b style={{ color: '#34d399' }}>+${calc.tp1Usd.toFixed(2)} (+฿{Math.round(calc.tp1Thb).toLocaleString('th-TH')})</b>
            </div>
            <div className={styles.rowItem}>
              <span style={{ color: '#94a3b8' }}>เป้าหมาย TP2 (2.5R · ${calc.tp2.toFixed(2)})</span>
              <b style={{ color: '#38bdf8' }}>+฿{Math.round(calc.tp2Thb).toLocaleString('th-TH')}</b>
            </div>
          </div>

          <div className={styles.btnRow}>
            <button type="button" className={styles.btnSecondary} onClick={copyOrder}>
              {copied ? '✓ คัดลอกโพยแล้ว!' : '📋 Copy โพยส่งแอป'}
            </button>
            <button type="button" className={styles.btnPrimary} onClick={() => onSelectChart?.({ symbol: ticker, name: ticker, id: 'us' })}>
              📈 เปิดกราฟ {ticker} →
            </button>
          </div>
        </div>
      </div>

      {/* Unified USD/THB FX Hedge Simulator */}
      <div className={styles.panel}>
        <div className={styles.title}>
          <span>💵 USD/THB FX Hedge Simulator (จำลองผลกระทบค่าเงินบาทต่อพอร์ตหุ้นเมกา)</span>
          <span style={{ fontSize: '11.5px', color: fxStats.netThbPct >= 0 ? '#34d399' : '#fb7185' }}>
            ผลตอบแทนสุทธิเป็นเงินบาท: {fxStats.netThbPct >= 0 ? '+' : ''}{fxStats.netThbPct.toFixed(2)}%
          </span>
        </div>

        <div className={styles.fxGrid}>
          <div className={styles.sliderRow}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>อัตราแลกเปลี่ยนปัจจุบัน (USD/THB)</span>
              <b>{currentFx.toFixed(2)} ฿</b>
            </div>
            <input type="range" min={30} max={38} step={0.1} value={currentFx} onChange={e => setCurrentFx(Number(e.target.value))} />
          </div>
          <div className={styles.sliderRow}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>เรทแลกตอนเข้าซื้อ (Entry FX)</span>
              <b>{entryFx.toFixed(2)} ฿</b>
            </div>
            <input type="range" min={30} max={38} step={0.1} value={entryFx} onChange={e => setEntryFx(Number(e.target.value))} />
          </div>
          <div className={styles.sliderRow}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>กำไร/ขาดทุนราคาหุ้น ($ USD)</span>
              <b>{stockReturnPct >= 0 ? '+' : ''}{stockReturnPct.toFixed(1)}%</b>
            </div>
            <input type="range" min={-30} max={50} step={1} value={stockReturnPct} onChange={e => setStockReturnPct(Number(e.target.value))} />
          </div>
        </div>

        <div className={styles.fxGrid}>
          <div className={styles.fxKpi}>
            <span>พอร์ต Unhedged (อิงเรทค่าเงินจริง)</span>
            <strong style={{ color: fxStats.unhedgedThb >= 0 ? '#34d399' : '#fb7185' }}>
              {fxStats.unhedgedThb >= 0 ? '+' : ''}฿{Math.round(fxStats.unhedgedThb).toLocaleString('th-TH')}
            </strong>
          </div>
          <div className={styles.fxKpi}>
            <span>พอร์ต Hedged (ล็อกเรท {entryFx.toFixed(2)} ฿)</span>
            <strong style={{ color: '#38bdf8' }}>
              {fxStats.hedgedThb >= 0 ? '+' : ''}฿{Math.round(fxStats.hedgedThb).toLocaleString('th-TH')}
            </strong>
          </div>
          <div className={styles.fxKpi}>
            <span>ส่วนต่างจากค่าเงินบาท (FX Impact)</span>
            <strong style={{ color: fxStats.dragThb >= 0 ? '#34d399' : '#fbbf24' }}>
              {fxStats.dragThb >= 0 ? '+' : ''}฿{Math.round(fxStats.dragThb).toLocaleString('th-TH')}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}
