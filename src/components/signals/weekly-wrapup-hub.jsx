'use client';

import React, { useEffect, useState } from 'react';
import { CalendarDays, Compass, Newspaper, RefreshCw, Sparkles, TrendingDown, TrendingUp, Volume2 } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { useMonitor } from '../monitor/monitor-provider.jsx';
import styles from './weekly-wrapup-hub.module.css';

const MARKET_TABS = [
  { id: 'all', label: '🌐 รวมทุกตลาด' },
  { id: 'thai', label: '🇹🇭 หุ้นไทย SET' },
  { id: 'dr', label: '🟡 DR80 หุ้นโลก' },
  { id: 'us', label: '🇺🇸 หุ้นสหรัฐฯ' },
];

const fmt = (n, d = 2) => (Number.isFinite(n) ? Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
const fmtPct = (n) => (Number.isFinite(n) ? `${n >= 0 ? '+' : ''}${Number(n).toFixed(2)}%` : '—');

export default function WeeklyWrapupHub({
  initialMarket = 'all',
  fixedMarket = false,
  onSelect,
}) {
  const [market, setMarket] = useState(initialMarket);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nonce, setNonce] = useState(0);
  const monitor = useMonitor();

  useEffect(() => {
    setMarket(initialMarket);
  }, [initialMarket]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({ market });
    if (nonce > 0) qs.set('refresh', '1');
    fetch(`/api/weekly-review?${qs.toString()}`, { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || body?.code || 'WEEKLY_REVIEW_UNAVAILABLE');
        if (!controller.signal.aborted) {
          setData(body);
          setError('');
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.name !== 'AbortError') {
          setError(err?.message || 'โหลดสรุปสัปดาห์ไม่สำเร็จ');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [market, nonce]);

  const handleSpeakSummary = () => {
    if (!data?.speechText) return;
    monitor?.speak?.(data.speechText);
  };

  return (
    <section id="section-weekly" className={styles.wrap} aria-label="สรุปผลสัปดาห์ที่ผ่านมาและ Guidance">
      <div className={styles.hero}>
        <div className={styles.heroTitle}>
          <span className={styles.eyebrow}>
            <CalendarDays size={13} /> WEEKLY WRAP-UP · GUIDANCE &amp; OPPORTUNITY REPLAY
          </span>
          <h2>📅 สรุปหุ้น &amp; แนวทาง (Guidance) ประจำสัปดาห์ที่ผ่านมา</h2>
          <p>
            รีวิวผลงาน 5 วันทำการล่าสุดจากแท่งปิดจริงในระบบ ดูตัวที่วิ่งแรง (&ldquo;ถ้าเข้า 5 วันก่อน&rdquo;),
            กลุ่มอุตสาหกรรมนำตลาด, ไม้ที่ปิดกำไร/คัทตามกฎ 2R และหุ้นจ่อทรงสวยสำหรับสัปดาห์หน้า
          </p>
        </div>

        <div className={styles.controls}>
          {data?.speechText && (
            <button type="button" className={styles.actionBtn} onClick={handleSpeakSummary}>
              <Volume2 size={14} />
              <span>ฟังสรุปสัปดาห์นี้</span>
            </button>
          )}
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => setNonce(v => v + 1)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? 'กำลังสรุป…' : 'อัปเดตข้อมูล'}</span>
          </button>
        </div>
      </div>

      {!fixedMarket && (
        <div className={styles.pills} role="tablist" aria-label="เลือกตลาดสรุปรายสัปดาห์">
          {MARKET_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={market === t.id}
              className={`${styles.pill} ${market === t.id ? styles.pillActive : ''}`}
              onClick={() => setMarket(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className={styles.emptyNote} role="status">
          ⚠️ {error} {error.includes('PRO VIP') && <a href="/account#membership-plans" style={{ color: '#38bdf8', fontWeight: 700, marginLeft: '6px' }}>อัปเกรดสิทธิ์ PRO VIP ↗</a>}
        </div>
      )}

      {!loading && !error && data?.usLocked && (
        <div className={styles.emptyNote} role="note">
          ℹ️ แสดงสรุปตลาดหุ้นไทยและ DR80 (ส่วนสรุปตลาดสหรัฐฯ เฉพาะสมาชิก PRO VIP · <a href="/account#membership-plans" style={{ color: '#38bdf8', fontWeight: 700 }}>เปิดสิทธิ์ ↗</a>)
        </div>
      )}

      {!loading && !error && (data?.markets || []).map((m) => (
        <article key={m.market} className={styles.marketCard}>
          <div className={styles.marketHeader}>
            <div>
              <h3>{m.label}</h3>
              <small>
                อ้างอิงแท่งปิด {m.summary.dateRange.from || '—'} → {m.summary.dateRange.to || '—'} · ตรวจ {m.summary.universeChecked} หลักทรัพย์จริง
              </small>
            </div>
            {m.summary.dateRange.to && (
              <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#38bdf8' }}>
                5D Market Breadth: {m.summary.advancers} ขึ้น / {m.summary.decliners} ลง
              </span>
            )}
          </div>

          <div className={styles.kpiStrip}>
            <div className={styles.kpi}>
              <span>ผลเฉลี่ยรอบ 5 วันทั้งตลาด</span>
              <strong className={Number(m.summary.avgReturn5dPct) >= 0 ? styles.pos : styles.neg}>
                {fmtPct(m.summary.avgReturn5dPct)}
              </strong>
            </div>
            <div className={styles.kpi}>
              <span>หุ้นบวก / หุ้นพักตัว</span>
              <strong>{m.summary.advancers} / {m.summary.decliners}</strong>
            </div>
            <div className={styles.kpi}>
              <span>Win Rate (Backtest 2R)</span>
              <strong style={{ color: '#c084fc' }}>
                {m.summary.backtestWinRate != null ? `${fmt(m.summary.backtestWinRate, 1)}%` : 'รอสถิติ'}
              </strong>
            </div>
            <div className={styles.kpi}>
              <span>กำไรสะสม (Net R · Profit Factor)</span>
              <strong style={{ color: '#38bdf8' }}>
                {m.summary.netReturnR != null
                  ? `${m.summary.netReturnR >= 0 ? '+' : ''}${fmt(m.summary.netReturnR)}R (${fmt(m.summary.profitFactor)}x)`
                  : 'รอปิดไม้'}
              </strong>
            </div>
          </div>

          {(m.summary.regimeLabel || m.summary.winRateContext) && (
            <div className={styles.regimeNotice} role="note">
              <span>
                <strong>⚖️ {m.summary.regimeLabel || 'ภาพรวมตลาด 5 วัน'}:</strong>{' '}
                {m.summary.winRateContext}
              </span>
            </div>
          )}

          <div className={styles.columns}>
            {/* 1. Missed Movers ("What if entered 5 days ago") */}
            <div className={styles.panel}>
              <div className={styles.panelTitle}>
                <span>🚀 ถ้าเข้า 5 วันก่อน · ตัววิ่งแรงที่อาจพลาด</span>
                <TrendingUp size={15} color="#34d399" />
              </div>
              {m.missedMovers.length ? (
                <div className={styles.rowList}>
                  {m.missedMovers.map((row) => (
                    <div key={row.symbol} className={styles.moverRow}>
                      <div className={styles.moverLeft}>
                        <InstrumentLogo asset={{ market: m.market, symbol: row.symbol }} />
                        <div className={styles.moverMeta}>
                          <b>{row.symbol} <small style={{ fontWeight: 500 }}>({row.sectorLabel})</small></b>
                          <small>
                            {m.currency}{fmt(row.startPrice)} → {m.currency}{fmt(row.endPrice)} · RVOL {fmt(row.rvol5d)}× · {row.lesson}
                          </small>
                          {row.analysisNote && <span className={styles.analysisNote}>{row.analysisNote}</span>}
                        </div>
                      </div>
                      <div className={styles.moverRight}>
                        <span className={row.return5dPct >= 0 ? styles.pos : styles.neg}>
                          {fmtPct(row.return5dPct)}
                        </span>
                        {onSelect && (
                          <button
                            type="button"
                            className={styles.chartBtn}
                            onClick={() => onSelect({ id: m.market, market: m.market, symbol: row.symbol, name: row.name })}
                          >
                            กราฟ ↗
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={styles.emptyNote}>ยังไม่มีแท่งราคารายวันครบ 6 วันสำหรับคำนวณรอบ 5 วัน</p>
              )}
            </div>

            {/* 2. Next Week Guidance & Watchlist */}
            <div className={styles.panel}>
              <div className={styles.panelTitle}>
                <span>🧭 Guidance สัปดาห์หน้า · จ่อโซนรับ/เบรก</span>
                <Compass size={15} color="#38bdf8" />
              </div>
              {m.nextWeekGuidance.length ? (
                <div className={styles.rowList}>
                  {m.nextWeekGuidance.map((row) => (
                    <div key={row.symbol} className={styles.moverRow}>
                      <div className={styles.moverLeft}>
                        <InstrumentLogo asset={{ market: m.market, symbol: row.symbol }} />
                        <div className={styles.moverMeta}>
                          <b>{row.symbol} {row.nearSupport ? '· 🟢 โซนรับ EMA20' : '· 🔵 แนวโน้มขึ้น'}</b>
                          <small>
                            เข้า {m.currency}{fmt(row.entry)} · SL {m.currency}{fmt(row.stopLoss)}{row.riskPct != null ? ` (-${fmt(row.riskPct, 1)}%)` : ''} · TP1 {m.currency}{fmt(row.tp1)}{row.rrRatio != null ? ` (1:${fmt(row.rrRatio, 1)})` : ''}
                          </small>
                          {(row.guidanceNote || row.analysisNote) && (
                            <span className={styles.analysisNote}>{row.guidanceNote || row.analysisNote}</span>
                          )}
                        </div>
                      </div>
                      <div className={styles.moverRight}>
                        <span className={row.return5dPct >= 0 ? styles.pos : styles.neg}>
                          5D {fmtPct(row.return5dPct)}
                        </span>
                        {onSelect && (
                          <button
                            type="button"
                            className={styles.chartBtn}
                            onClick={() => onSelect({ id: m.market, market: m.market, symbol: row.symbol, name: row.name })}
                          >
                            กราฟ ↗
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={styles.emptyNote}>ยังไม่มีหุ้นเข้าเกณฑ์ทรงขาขึ้นใกล้จุดรับในรอบนี้ — เน้นถือเงินสดรอดูความชัดเจน</p>
              )}
            </div>
          </div>

          <div className={styles.columns}>
            {/* 3. Sector Leadership */}
            <div className={styles.panel}>
              <div className={styles.panelTitle}>
                <span>🔥 Sector &amp; Theme Rotation รอบสัปดาห์</span>
                <Sparkles size={15} color="#fbbf24" />
              </div>
              {m.sectorLeadership.length ? (
                <div className={styles.sectorBars}>
                  {m.sectorLeadership.slice(0, 6).map((sec) => {
                    const pct = Number(sec.avgReturn5dPct) || 0;
                    const width = Math.min(100, Math.max(8, Math.abs(pct) * 14));
                    return (
                      <div key={sec.id} className={styles.sectorRow}>
                        <div className={styles.sectorTop}>
                          <span>
                            <b>{sec.label}</b>{' '}
                            {sec.leader && <small style={{ color: '#94a3b8' }}>· นำโดย {sec.leader.symbol} ({fmtPct(sec.leader.return5dPct)})</small>}
                          </span>
                          <b className={pct >= 0 ? styles.pos : styles.neg}>{fmtPct(pct)}</b>
                        </div>
                        <div className={styles.barTrack}>
                          <div
                            className={styles.barFill}
                            style={{
                              width: `${width}%`,
                              background: pct >= 0 ? 'linear-gradient(90deg, #10b981, #38bdf8)' : 'linear-gradient(90deg, #f43f5e, #f59e0b)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className={styles.emptyNote}>รอข้อมูลกลุ่มอุตสาหกรรม</p>
              )}
            </div>

            {/* 4. Real Backtest Hits + Dip Pullbacks */}
            <div className={styles.panel}>
              <div className={styles.panelTitle}>
                <span>🛡️ สรุปไม้ระบบ &amp; หุ้นพักฐานรอดู</span>
                <TrendingDown size={15} color="#fb7185" />
              </div>
              <div className={styles.rowList}>
                {m.triggeredWinners.slice(0, 3).map((t, i) => (
                  <div key={`${t.symbol}-win-${i}`} className={styles.moverRow}>
                    <div className={styles.moverLeft}>
                      <InstrumentLogo asset={{ market: m.market, symbol: t.symbol }} />
                      <div className={styles.moverMeta}>
                        <b>✅ {t.symbol} · ชนเป้าตามระบบ 2R</b>
                        <small>เข้า {fmt(t.entry)} → ออก {fmt(t.exit)} ({t.exitedAt?.slice(0, 10) || 'ล่าสุด'})</small>
                        {(t.analysisNote || t.outcomeNote) && (
                          <span className={styles.analysisNote}>
                            {t.analysisNote}{t.outcomeNote ? ` · ${t.outcomeNote}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className={styles.moverRight}>
                      <span className={styles.pos}>+{fmt(t.netR)}R ({fmtPct(t.returnPct)})</span>
                      {onSelect && (
                        <button
                          type="button"
                          className={styles.chartBtn}
                          onClick={() => onSelect({ id: m.market, market: m.market, symbol: t.symbol, name: t.symbol })}
                        >
                          กราฟ ↗
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {m.protectedStops.slice(0, 2).map((t, i) => (
                  <div key={`${t.symbol}-loss-${i}`} className={styles.moverRow}>
                    <div className={styles.moverLeft}>
                      <InstrumentLogo asset={{ market: m.market, symbol: t.symbol }} />
                      <div className={styles.moverMeta}>
                        <b>🛑 {t.symbol} · ตัดขาดทุนคุมเสี่ยงตามวินัย</b>
                        <small>เข้า {fmt(t.entry)} → คัท {fmt(t.exit)} ({t.exitedAt?.slice(0, 10) || 'ล่าสุด'})</small>
                        {(t.analysisNote || t.outcomeNote) && (
                          <span className={styles.analysisNote}>
                            {t.analysisNote}{t.outcomeNote ? ` · ${t.outcomeNote}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className={styles.moverRight}>
                      <span className={styles.neg}>{fmt(t.netR)}R ({fmtPct(t.returnPct)})</span>
                      {onSelect && (
                        <button
                          type="button"
                          className={styles.chartBtn}
                          onClick={() => onSelect({ id: m.market, market: m.market, symbol: t.symbol, name: t.symbol })}
                        >
                          กราฟ ↗
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {!m.triggeredWinners.length && !m.protectedStops.length && m.dipPullbacks.slice(0, 3).map((row) => (
                  <div key={row.symbol} className={styles.moverRow}>
                    <div className={styles.moverLeft}>
                      <InstrumentLogo asset={{ market: m.market, symbol: row.symbol }} />
                      <div className={styles.moverMeta}>
                        <b>📉 {row.symbol} ({row.sectorLabel})</b>
                        <small>{row.lesson}</small>
                        {row.analysisNote && <span className={styles.analysisNote}>{row.analysisNote}</span>}
                      </div>
                    </div>
                    <div className={styles.moverRight}>
                      <span className={styles.neg}>{fmtPct(row.return5dPct)}</span>
                      {onSelect && (
                        <button
                          type="button"
                          className={styles.chartBtn}
                          onClick={() => onSelect({ id: m.market, market: m.market, symbol: row.symbol, name: row.name })}
                        >
                          กราฟ ↗
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </article>
      ))}

      {Array.isArray(data?.headlines) && data.headlines.length > 0 && (
        <div className={styles.panel}>
          <div className={styles.panelTitle}>
            <span>📰 ข่าวเด่นขับเคลื่อนตลาดสัปดาห์นี้ (จากแหล่งข่าวจริง)</span>
            <Newspaper size={15} color="#38bdf8" />
          </div>
          <div className={styles.newsGrid}>
            {data.headlines.slice(0, 6).map((item, idx) => (
              <a
                key={`${item.url}-${idx}`}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.newsCard}
              >
                <small>{item.market === 'thai' ? '🇹🇭 ตลาดไทย' : '🇺🇸 ตลาดโลก'} · {item.source}</small>
                <strong>{item.title} ↗</strong>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
