'use client';

import React, { useEffect, useMemo, useState } from 'react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { findThaiDrForUsSymbol } from './us-dr-map.mjs';
import styles from './us-smart-money-hub.module.css';

const ETF_LIST = [
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF', theme: 'ดัชนี S&P 500 หลัก' },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust', theme: 'NASDAQ 100 เทคโนโลยี' },
  { symbol: 'SMH', name: 'VanEck Semiconductor', theme: 'หุ้นชิป & AI ผู้นำ' },
  { symbol: 'SOXX', name: 'iShares Semiconductor', theme: 'เซมิคอนดักเตอร์สหรัฐฯ' },
  { symbol: 'XLK', name: 'Tech Select Sector', theme: 'ซอฟต์แวร์ & ฮาร์ดแวร์' },
  { symbol: 'XLE', name: 'Energy Select Sector', theme: 'พลังงาน & น้ำมัน' },
  { symbol: 'XLV', name: 'Health Care Select', theme: 'ยา & การแพทย์' },
  { symbol: 'IWM', name: 'iShares Russell 2000', theme: 'หุ้นเล็ก Small-Cap' },
];

const fmt = (n, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : '—');

export default function UsSmartMoneyHub({
  etfRotationRows = [],
  onOpenXray,
  onSendToSizing,
  onSendToCompare,
  onSelectChart,
}) {
  const [section, setSection] = useState('radar'); // radar | etf
  const [radarRows, setRadarRows] = useState([]);
  const [radarLoading, setRadarLoading] = useState(true);
  const [filterMode, setFilterMode] = useState('all'); // all | inflow | upside | dr

  const [selectedEtf, setSelectedEtf] = useState('SPY');
  const [etfData, setEtfData] = useState(null);
  const [etfLoading, setEtfLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setRadarLoading(true);
    fetch('/api/us/intel?view=radar', { cache: 'no-store', signal: controller.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!controller.signal.aborted && Array.isArray(data?.rows)) {
          setRadarRows(data.rows);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setRadarLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (section !== 'etf') return undefined;
    const controller = new AbortController();
    setEtfLoading(true);
    fetch(`/api/us/intel?view=etf&symbol=${encodeURIComponent(selectedEtf)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!controller.signal.aborted) setEtfData(data?.etf || null);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setEtfLoading(false);
      });
    return () => controller.abort();
  }, [section, selectedEtf]);

  const filteredRadar = useMemo(() => {
    return radarRows.filter(row => {
      if (filterMode === 'inflow') return Number.isFinite(row.largeNet5d) && row.largeNet5d > 0;
      if (filterMode === 'upside') return Number.isFinite(row.upsidePct) && row.upsidePct >= 15;
      if (filterMode === 'dr') return Boolean(findThaiDrForUsSymbol(row.symbol));
      return true;
    });
  }, [radarRows, filterMode]);

  return (
    <div className={styles.wrap}>
      <div className={styles.banner}>
        <div className={styles.bannerTop}>
          <div>
            <h3>🏛️ Smart Money Flow &amp; ETF X-Ray (Live Institutional Intel)</h3>
            <p>
              ตามรอยกระแสเงินรายใหญ่ (Large Capital Flow) 5 วันล่าสุด เทียบราคาเป้าหมาย Wall Street, วันประกาศงบ และเจาะไส้ใน ETF ชั้นนำ
            </p>
          </div>
          <div className={styles.subSwitch}>
            <button
              type="button"
              className={`${styles.subBtn} ${section === 'radar' ? styles.subBtnActive : ''}`}
              onClick={() => setSection('radar')}
            >
              💰 Smart Money &amp; Upside
            </button>
            <button
              type="button"
              className={`${styles.subBtn} ${section === 'etf' ? styles.subBtnActive : ''}`}
              onClick={() => setSection('etf')}
            >
              🌐 ETF Holdings X-Ray
            </button>
          </div>
        </div>

        {section === 'radar' && (
          <div className={styles.filterRow}>
            <div className={styles.pills}>
              <button type="button" className={`${styles.pill} ${filterMode === 'all' ? styles.pillActive : ''}`} onClick={() => setFilterMode('all')}>
                ทั้งหมด ({radarRows.length})
              </button>
              <button type="button" className={`${styles.pill} ${filterMode === 'inflow' ? styles.pillActive : ''}`} onClick={() => setFilterMode('inflow')}>
                🟢 รายใหญ่เก็บสุทธิ 5 วัน
              </button>
              <button type="button" className={`${styles.pill} ${filterMode === 'upside' ? styles.pillActive : ''}`} onClick={() => setFilterMode('upside')}>
                🎯 Upside เป้าหมาย ≥ 15%
              </button>
              <button type="button" className={`${styles.pill} ${filterMode === 'dr' ? styles.pillActive : ''}`} onClick={() => setFilterMode('dr')}>
                🇹🇭 มี DR80 เทรดในไทย
              </button>
            </div>
            {radarLoading && <span style={{ fontSize: '11.5px', color: '#38bdf8' }}>กำลังดึงกระแสเงิน &amp; เป้า Wall Street…</span>}
          </div>
        )}
      </div>

      {section === 'radar' ? (
        <div className={styles.cardsGrid}>
          {filteredRadar.map(row => {
            const dr = findThaiDrForUsSymbol(row.symbol);
            const cf = Array.isArray(row.capitalFlow) ? row.capitalFlow : [];
            const maxAbs = Math.max(1, ...cf.map(d => Math.abs(d.largeNet || 0)));
            const large5dM = Number.isFinite(row.largeNet5d) ? row.largeNet5d / 1_000_000 : null;
            const rate = row.analystRating;
            const buyTotal = rate ? (rate.strongBuy || 0) + (rate.buy || 0) : 0;
            const buyPct = rate?.total ? Math.round((buyTotal / rate.total) * 100) : 0;
            const holdPct = rate?.total ? Math.round(((rate.hold || 0) / rate.total) * 100) : 0;

            return (
              <article key={row.symbol} className={styles.card}>
                <div className={styles.cardTop}>
                  <div className={styles.identity}>
                    <InstrumentLogo asset={{ market: 'us', symbol: row.symbol }} />
                    <div>
                      <h4>
                        <span>{row.symbol}</span>
                        {dr && (
                          <span style={{ fontSize: '10px', padding: '2px 7px', borderRadius: '9999px', background: 'rgba(168,85,247,0.2)', color: '#d8b4fe' }}>
                            {dr.drSymbol}
                          </span>
                        )}
                      </h4>
                      <small>{row.industryName || 'US Equities'} · {row.label || `Score ${row.score ?? '—'}`}</small>
                    </div>
                  </div>
                  <div className={styles.priceRight}>
                    <strong>${fmt(row.price)}</strong>
                    <span style={{ fontSize: '12px', fontWeight: 750, color: (row.changePercent ?? 0) >= 0 ? '#34d399' : '#fb7185' }}>
                      {(row.changePercent ?? 0) >= 0 ? '+' : ''}{fmt(row.changePercent)}%
                    </span>
                  </div>
                </div>

                <div className={styles.flowBox}>
                  <div className={styles.flowHead}>
                    <span style={{ color: '#cbd5e1', fontWeight: 700 }}>Smart Money 5D (Large Flow)</span>
                    <b style={{ color: (large5dM ?? 0) >= 0 ? '#34d399' : '#fb7185' }}>
                      {large5dM !== null ? `${large5dM >= 0 ? '+' : ''}${large5dM.toFixed(1)}M$` : '—'}
                    </b>
                  </div>
                  {cf.length > 0 && (
                    <div className={styles.flowBars}>
                      {cf.map(day => {
                        const hPct = Math.max(12, Math.round((Math.abs(day.largeNet || 0) / maxAbs) * 100));
                        const pos = (day.largeNet || 0) >= 0;
                        return (
                          <div key={day.date} className={styles.flowCol} title={`${day.date}: ${(day.largeNet / 1_000_000).toFixed(1)}M$`}>
                            <div
                              className={styles.flowBar}
                              style={{
                                height: `${hPct}%`,
                                background: pos ? 'linear-gradient(180deg, #34d399, #059669)' : 'linear-gradient(180deg, #fb7185, #be123c)',
                              }}
                            />
                            <span className={styles.flowDate}>{day.date.slice(4)}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className={styles.targetBox}>
                  <div className={styles.targetRow}>
                    <span style={{ color: '#94a3b8' }}>Wall Street ({rate?.total ?? '—'} นักวิเคราะห์)</span>
                    <b style={{ color: (row.upsidePct ?? 0) >= 0 ? '#34d399' : '#fb7185' }}>
                      เป้า ${fmt(row.targetPrice?.mean, 0)} {Number.isFinite(row.upsidePct) ? `(${row.upsidePct >= 0 ? '+' : ''}${row.upsidePct}%)` : ''}
                    </b>
                  </div>
                  {rate?.total > 0 && (
                    <div className={styles.consensusTrack} title={`Buy ${buyPct}% · Hold ${holdPct}%`}>
                      <div style={{ width: `${buyPct}%`, background: '#10b981' }} />
                      <div style={{ width: `${holdPct}%`, background: '#f59e0b' }} />
                      <div style={{ width: `${Math.max(0, 100 - buyPct - holdPct)}%`, background: '#f43f5e' }} />
                    </div>
                  )}
                  {row.earnings && (
                    <div className={styles.targetRow}>
                      <span style={{ color: '#94a3b8' }}>📅 งบ ({row.earnings.expectedDate || '—'})</span>
                      <span style={{ color: '#e2e8f0' }}>
                        EPS <b>{fmt(row.earnings.epsActual)}</b> vs คาด {fmt(row.earnings.epsEst)}
                      </span>
                    </div>
                  )}
                </div>

                <div className={styles.actions}>
                  <button type="button" className={styles.btnGhost} onClick={() => onOpenXray?.(row)}>🔎 X-Ray</button>
                  <button type="button" className={styles.btnGhost} onClick={() => onSendToCompare?.(row.symbol)}>⚔️ เทียบ</button>
                  <button type="button" className={styles.btnPrimary} onClick={() => onSendToSizing?.(row)}>📐 ไซส์ 2R</button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className={styles.etfLayout}>
          <div className={styles.etfPanel}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, fontSize: '14px', color: '#f8fafc' }}>เลือกกองทุน ETF ยอดนิยม</h4>
              <span style={{ fontSize: '11px', color: '#94a3b8' }}>คลิกเพื่อดูไส้ในหุ้นถือครอง</span>
            </div>
            <div className={styles.etfChipGrid}>
              {ETF_LIST.map(item => (
                <button
                  key={item.symbol}
                  type="button"
                  className={`${styles.etfPickBtn} ${selectedEtf === item.symbol ? styles.etfPickBtnActive : ''}`}
                  onClick={() => setSelectedEtf(item.symbol)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b>{item.symbol}</b>
                    {findThaiDrForUsSymbol(item.symbol) && (
                      <small style={{ color: '#d8b4fe', fontSize: '10px' }}>{findThaiDrForUsSymbol(item.symbol).drSymbol}</small>
                    )}
                  </div>
                  <small style={{ fontSize: '11px', color: '#94a3b8' }}>{item.theme}</small>
                </button>
              ))}
            </div>
            {etfRotationRows.length > 0 && (
              <div style={{ marginTop: '6px' }}>
                <small style={{ display: 'block', marginBottom: '8px', color: '#94a3b8', fontWeight: 700 }}>
                  สถานะ ETF Rotation ล่าสุด (คลิกดูกราฟ):
                </small>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {etfRotationRows.slice(0, 8).map(etf => (
                    <button
                      key={etf.symbol}
                      type="button"
                      className={styles.pill}
                      onClick={() => onSelectChart?.({ symbol: etf.symbol, name: etf.name, id: 'us' })}
                    >
                      {etf.symbol} · {etf.quadrant?.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className={styles.etfPanel}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
                  📦 ไส้ในพอร์ต {selectedEtf} (Top Holdings)
                </h4>
                {etfData?.allocation && (
                  <small style={{ color: '#94a3b8', fontSize: '11px' }}>
                    AUM: ${etfData.allocation.aum ? `${(etfData.allocation.aum / 1_000_000_000).toFixed(1)}B` : '—'} ·
                    หุ้น {fmt(etfData.allocation.stockRatio, 1)}% · เงินสด {fmt(etfData.allocation.cashRatio, 2)}%
                  </small>
                )}
              </div>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => onSelectChart?.({ symbol: selectedEtf, name: selectedEtf, id: 'us' })}
              >
                เปิดกราฟ {selectedEtf} →
              </button>
            </div>

            {etfLoading ? (
              <p style={{ color: '#38bdf8', fontSize: '12.5px' }}>กำลังดึงรายการหุ้นที่ {selectedEtf} ถือครอง…</p>
            ) : !etfData?.holdings?.length ? (
              <p style={{ color: '#94a3b8', fontSize: '12.5px' }}>ยังไม่มีข้อมูลสัดส่วนการถือครองของ {selectedEtf} ในระบบ</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {etfData.holdings.map(h => (
                  <button
                    key={`${h.symbol}-${h.name}`}
                    type="button"
                    className={styles.holdingRow}
                    onClick={() => h.symbol && onOpenXray?.({ symbol: h.symbol, name: h.name, sector: `${selectedEtf} Holding` })}
                  >
                    <InstrumentLogo asset={{ market: 'us', symbol: h.symbol || 'SPY' }} />
                    <div>
                      <b style={{ fontSize: '12.5px', color: '#ffffff' }}>{h.symbol || '—'}</b>
                      <small style={{ display: 'block', fontSize: '10.5px', color: '#94a3b8' }}>{h.name}</small>
                    </div>
                    <div className={styles.weightTrack}>
                      <div className={styles.weightFill} style={{ width: `${Math.min(100, (h.weightPct || 0) * 6)}%` }} />
                    </div>
                    <b style={{ textAlign: 'right', fontSize: '12px', color: '#38bdf8' }}>
                      {Number.isFinite(h.weightPct) ? `${h.weightPct.toFixed(2)}%` : '—'}
                    </b>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
