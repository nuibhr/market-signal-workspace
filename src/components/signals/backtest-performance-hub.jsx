'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, FileSpreadsheet, RefreshCw, ShieldCheck, TrendingUp } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import SignalResults from './signal-results.jsx';
import styles from './backtest-performance-hub.module.css';

const BACKTEST_MARKETS = [
  { id: 'thai', label: '🇹🇭 หุ้นไทย (SET100 + mai)', endpoint: '/api/backtest?market=thai', currency: '฿', costLabel: '0.60% ไป-กลับ' },
  { id: 'dr', label: '🌐 DR80 หุ้นโลก', endpoint: '/api/backtest?market=dr', currency: '฿', costLabel: '0.80% ไป-กลับ' },
  { id: 'us', label: '🇺🇸 หุ้นสหรัฐฯ (S&P 500)', endpoint: '/api/backtest?market=us', currency: '$', costLabel: '0.20% ไป-กลับ' },
];

const STRATEGY_MODES = [
  { id: 'balanced', label: 'ก · สมดุล' },
  { id: 'pullback', label: 'ข · ย่อรับเทรนด์' },
  { id: 'momentum', label: 'ค · เบรกตัวนำ' },
];

const RR_MODES = [
  { id: 'standard', label: 'เป้ามาตรฐาน' },
  { id: 'steady', label: 'ล็อกกำไรไว' },
  { id: 'runner', label: 'ปล่อยรันคำใหญ่' },
];

const STAGE_LABELS = {
  TP2_RUNNER: 'ชนเป้าหลัก (TP2)',
  TP2_2R: 'ชนเป้า TP2 (+2R)',
  TP1_RUNNER: 'Trailing Stop (หลัง TP1)',
  BE_LOCK: 'ล็อกกำไรบังทุน',
  SL_HIT: 'ตัดขาดทุน (SL)',
  TIME_EXIT: 'ออกตามกรอบเวลา',
};

const PAGE_SIZE = 10;

const fmt = (value, digits = 2) =>
  typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';

const fmtSigned = (value, suffix = '', digits = 2) =>
  typeof value === 'number' && Number.isFinite(value)
    ? `${value > 0 ? '+' : ''}${fmt(value, digits)}${suffix}`
    : '—';

const fmtDay = (value) => {
  if (!value) return '—';
  const str = String(value).slice(0, 10);
  const d = new Date(`${str}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString('th-TH', { timeZone: 'UTC', day: '2-digit', month: 'short', year: '2-digit' });
};

function EquityCurveSvg({ trades }) {
  const chronological = useMemo(() => [...(trades || [])].reverse(), [trades]);
  if (chronological.length < 2) return null;

  let acc = 0;
  const series = [{ idx: 0, r: 0, date: chronological[0]?.enteredAt }];
  for (let i = 0; i < chronological.length; i++) {
    acc += Number(chronological[i].netR || 0);
    series.push({ idx: i + 1, r: Number(acc.toFixed(2)), date: chronological[i].exitedAt });
  }

  const width = 820;
  const height = 170;
  const padX = 44;
  const padY = 18;
  const values = series.map(p => p.r);
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(1, ...values);
  const spanY = Math.max(1, maxVal - minVal);
  const spanX = Math.max(1, series.length - 1);

  const toX = idx => padX + (idx / spanX) * (width - padX * 2);
  const toY = val => padY + ((maxVal - val) / spanY) * (height - padY * 2);
  const zeroY = toY(0);
  const points = series.map(p => `${toX(p.idx).toFixed(1)},${toY(p.r).toFixed(1)}`).join(' ');
  const area = `${padX},${zeroY.toFixed(1)} ${points} ${toX(series.length - 1).toFixed(1)},${zeroY.toFixed(1)}`;
  const finalR = series.at(-1)?.r ?? 0;
  const stroke = finalR >= 0 ? '#34d399' : '#fb7185';

  return (
    <div className={styles.curveCard}>
      <div className={styles.curveHead}>
        <h3>📈 เส้นผลตอบแทนสะสม (Cumulative R Equity Curve · 1R คงที่ต่อไม้)</h3>
        <small>เรียงตามวันปิดไม้ {fmtDay(series[0].date)} – {fmtDay(series.at(-1)?.date)} · รวม {chronological.length} ไม้</small>
      </div>
      <svg className={styles.curveSvg} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="กราฟผลตอบแทนสะสมหน่วย R จาก Backtest">
        <defs>
          <linearGradient id="btCurveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={zeroY} x2={width - padX} y2={zeroY} stroke="rgba(148,163,184,0.4)" strokeDasharray="4 4" strokeWidth="1" />
        <polygon points={area} fill="url(#btCurveFill)" />
        <polyline fill="none" stroke={stroke} strokeWidth="2.4" points={points} />
        <text x={8} y={padY + 6} fill="#34d399" fontSize="11" fontWeight="700">{fmtSigned(maxVal, 'R', 1)}</text>
        <text x={8} y={zeroY + 4} fill="#94a3b8" fontSize="11">0R</text>
        {minVal < 0 && <text x={8} y={height - padY + 4} fill="#fb7185" fontSize="11">{fmtSigned(minVal, 'R', 1)}</text>}
        <text x={width - padX} y={padY + 6} fill={stroke} fontSize="12" fontWeight="800" textAnchor="end">
          สุทธิ {fmtSigned(finalR, 'R', 2)}
        </text>
      </svg>
    </div>
  );
}

export default function BacktestPerformanceHub({
  fixedMarket = null,
  initialMarket = 'thai',
  initialTrackRecord = null,
  onSelect = null,
  loginHref = '/account',
  sectionId = 'section-results',
  viewRequest = null,
  onSnapshot = null,
  standalone = false,
}) {
  const defaultMarket = ['thai', 'dr', 'us'].includes(fixedMarket ?? initialMarket) ? (fixedMarket ?? initialMarket) : 'thai';
  const [market, setMarket] = useState(defaultMarket);
  const [strategyId, setStrategyId] = useState('balanced');
  const [rrMode, setRrMode] = useState('standard');
  const [activeMode, setActiveMode] = useState('backtest'); // 'backtest' | 'forward'
  const [trackRecord, setTrackRecord] = useState(initialTrackRecord);
  const [loading, setLoading] = useState(!initialTrackRecord);
  const [errorCode, setErrorCode] = useState('');
  const [revision, setRevision] = useState(0);

  // Table filters
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'WIN' | 'LOSS'
  const [setupFilter, setSetupFilter] = useState('all'); // 'all' | 'BREAKOUT' | 'PULLBACK'
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (fixedMarket && ['thai', 'dr', 'us'].includes(fixedMarket)) {
      setMarket(fixedMarket);
    }
  }, [fixedMarket]);

  useEffect(() => {
    if (initialTrackRecord && market === defaultMarket && strategyId === 'balanced' && rrMode === 'standard' && revision === 0) {
      setTrackRecord(initialTrackRecord);
      setLoading(false);
      setErrorCode('');
    }
  }, [initialTrackRecord, market, defaultMarket, strategyId, rrMode, revision]);

  useEffect(() => {
    if (initialTrackRecord && market === defaultMarket && strategyId === 'balanced' && rrMode === 'standard' && revision === 0) return undefined;
    const marketMeta = BACKTEST_MARKETS.find(m => m.id === market) ?? BACKTEST_MARKETS[0];
    const params = new URLSearchParams({ strategy: strategyId, rr: rrMode });
    if (revision > 0) params.set('refresh', '1');
    const url = `${marketMeta.endpoint}&${params.toString()}`;
    const controller = new AbortController();
    setLoading(true);
    setErrorCode('');

    fetch(url, { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body?.code || body?.error || (res.status === 403 ? 'MEMBERSHIP_REQUIRED' : 'SOURCE_UNAVAILABLE'));
        }
        const extracted = body?.trackRecord ?? (market === 'thai' ? body?.stats?.trackRecord : null);
        if (!controller.signal.aborted) {
          setTrackRecord(extracted ?? null);
          setErrorCode('');
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setTrackRecord(null);
          setErrorCode(err?.message || 'SOURCE_UNAVAILABLE');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [market, strategyId, rrMode, revision, initialTrackRecord, defaultMarket]);

  useEffect(() => {
    setPage(1);
  }, [market, strategyId, rrMode, query, statusFilter, setupFilter]);

  const marketMeta = BACKTEST_MARKETS.find(m => m.id === market) ?? BACKTEST_MARKETS[0];
  const trades = trackRecord?.trades ?? [];
  const filteredTrades = useMemo(() => {
    const q = query.trim().toUpperCase();
    return trades.filter((t) => {
      if (q && !String(t.symbol || '').toUpperCase().includes(q)) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (setupFilter !== 'all' && t.setup !== setupFilter) return false;
      return true;
    });
  }, [trades, query, statusFilter, setupFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTrades.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredTrades.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function handleSymbolClick(symbol, targetMarket = market) {
    if (onSelect) {
      onSelect(symbol, targetMarket);
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.href = `/${targetMarket}?symbol=${encodeURIComponent(symbol)}#chart-panel`;
    }
  }

  return (
    <section id={sectionId} className={styles.hub} aria-labelledby={`${sectionId}-hub-title`}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>
            <ShieldCheck size={13} /> BACKTEST &amp; PERFORMANCE AUDIT HUB
          </span>
          <h2 id={`${sectionId}-hub-title`}>ศูนย์ตรวจสอบ Backtest กฎ 2R &amp; บันทึกผลงานเดินหน้า</h2>
          <p>
            รวมผลทดสอบย้อนหลังบนแท่งปิดรายวันจริง (EOD Historical Backtest) และบัญชีบันทึกสัญญาณเดินหน้า (Forward Ledger) ไว้ในหน้าเดียว
            แยกป้ายกำกับชัดเจนเพื่อความโปร่งใส ตรวจสอบได้ทุกไม้
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => setRevision(v => v + 1)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>คำนวณล่าสุด</span>
          </button>
          {!standalone && (
            <a href={`/backtest?market=${market}&from=${encodeURIComponent(`/${market}`)}`} className={styles.actionBtn}>
              <BarChart3 size={14} />
              <span>เปิดหน้า Backtest เต็มจอ ↗</span>
            </a>
          )}
        </div>
      </div>

      <div className={styles.modeBar}>
        <div className={styles.tabGroup} role="tablist" aria-label="สลับโหมด Backtest และ Forward Ledger">
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'backtest'}
            className={`${styles.tabBtn} ${activeMode === 'backtest' ? styles.tabBtnActive : ''}`}
            onClick={() => setActiveMode('backtest')}
          >
            <TrendingUp size={15} />
            <span>Backtest ย้อนหลังกฎ 2R (EOD จริง)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'forward'}
            className={`${styles.tabBtn} ${activeMode === 'forward' ? styles.tabBtnActive : ''}`}
            onClick={() => setActiveMode('forward')}
          >
            <FileSpreadsheet size={15} />
            <span>บันทึกเดินหน้า (Forward Ledger)</span>
          </button>
        </div>

        {!fixedMarket && (
          <div className={styles.marketPills} role="group" aria-label="เลือกตลาดที่ทดสอบ">
            {BACKTEST_MARKETS.map(m => (
              <button
                key={m.id}
                type="button"
                className={`${styles.marketPill} ${market === m.id ? styles.marketPillActive : ''}`}
                aria-pressed={market === m.id}
                onClick={() => setMarket(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeMode === 'backtest' ? (
        <>
          <div className={styles.strategyBar}>
            <div className={styles.strategyGroup} role="group" aria-label="เลือกสไตล์กลยุทธ์ ก ข ค">
              <span className={styles.strategyGroupLabel}>กลยุทธ์:</span>
              {STRATEGY_MODES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={strategyId === s.id}
                  className={`${styles.strategyChip} ${strategyId === s.id ? styles.strategyChipActive : ''}`}
                  onClick={() => setStrategyId(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className={styles.strategyGroup} role="group" aria-label="ปรับเป้าหมายทำกำไร">
              <span className={styles.strategyGroupLabel}>เป้า R:R:</span>
              {RR_MODES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={rrMode === r.id}
                  className={`${styles.strategyChip} ${rrMode === r.id ? styles.strategyChipActive : ''}`}
                  onClick={() => setRrMode(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.auditBar} role="note">
            <div className={styles.auditBarMain}>
              <CheckCircle2 size={16} style={{ color: '#38bdf8', flexShrink: 0 }} />
              <span>
                <strong>ผลทดสอบย้อนหลังกฎ 2R</strong> จากราคาตลาดจริง (หักค่าธรรมเนียมแล้ว · ไม่ใช่ผลเทรดจริงในอนาคต)
              </span>
            </div>
            <details className={styles.methodDetails}>
              <summary>วิธีประเมินผล</summary>
              <div className={styles.methodPopover}>
                <span>• คำนวณตามลำดับแท่งปิดรายวันจริง ไม่ดึงข้อมูลอนาคตมาปน</span>
                <span>• จำลองเข้าวันถัดไป + ประเมินจุดคัทขาดทุนก่อนเป้าเสมอ</span>
                <span>• หักต้นทุนซื้อขายจริง ({marketMeta.costLabel}) และแยกจากบัญชีเดินหน้า</span>
                {trackRecord?.strategyNote && <span>• {trackRecord.strategyNote}</span>}
              </div>
            </details>
          </div>

          {loading && (
            <div className={styles.stateBox} role="status">
              <strong>กำลังคำนวณ Backtest จากแท่งปิดรายวันจริง…</strong>
              <p>ระบบกำลังประมวลผลโครงสร้าง EMA20/50, RSI, ATR และจำลองแผน 2R หักต้นทุนจริง</p>
            </div>
          )}

          {!loading && errorCode === 'MEMBERSHIP_REQUIRED' && (
            <div className={styles.stateBox} role="status">
              <strong>🔒 Backtest เต็มรูปแบบสำหรับสมาชิก</strong>
              <p>เข้าสู่ระบบ LINE (หรือทดลองใช้งานฟรี 7 วันเต็มสิทธิ์บนเว็บ) เพื่อดูสถิติ Backtest กฎ 2R, Equity Curve และรายการตรวจสอบทุกไม้ครบทุกตลาด</p>
              <a href={loginHref} className={styles.primaryLink}>เข้าสู่ระบบ LINE / ตรวจสิทธิ์สมาชิก ↗</a>
            </div>
          )}

          {!loading && errorCode === 'PRO_REQUIRED' && (
            <div className={styles.stateBox} role="status">
              <strong>👑 Backtest ตลาดหุ้นสหรัฐฯ สงวนสิทธิ์สำหรับสมาชิก PRO VIP หรือช่วงทดลอง 7 วัน</strong>
              <p>แพ็กเกจ BASIC สามารถดู Backtest หุ้นไทย (SET100+mai) และ DR80 หุ้นโลกได้ครบทุกตัว — อัปเกรดเป็น PRO VIP เพื่อปลดล็อกตลาดสหรัฐฯ</p>
              <a href={`${loginHref}#membership-plans`} className={styles.primaryLink}>ดูแพ็กเกจ PRO VIP ↗</a>
            </div>
          )}

          {!loading && errorCode && !['MEMBERSHIP_REQUIRED', 'PRO_REQUIRED'].includes(errorCode) && (
            <div className={styles.stateBox} role="status">
              <strong>ยังโหลดข้อมูลแท่งปิดเพื่อคำนวณ Backtest ไม่ได้ ({errorCode})</strong>
              <p>ข้อมูล EOD ของตลาดนี้อาจอยู่ระหว่างซิงก์หรือต้องใช้สิทธิ์ระดับ PRO VIP (สำหรับตลาดหุ้นสหรัฐฯ)</p>
              <a href={loginHref} className={styles.primaryLink}>ตรวจสอบสิทธิ์สมาชิก ↗</a>
            </div>
          )}

          {!loading && !errorCode && !trackRecord?.closed && (
            <div className={styles.stateBox} role="status">
              <strong>ยังไม่มีไม้ปิดในชุดข้อมูล EOD ของตลาดนี้</strong>
              <p>ระบบจะคำนวณ Backtest เมื่อมีแท่งปิดรายวันจริงครบอย่างน้อย 40 แท่งต่อหุ้น — ไม่สร้างตัวเลขสมมติขึ้นแทน</p>
            </div>
          )}

          {!loading && !errorCode && trackRecord?.closed > 0 && (
            <>
              <div className={styles.kpiGrid}>
                <article className={styles.kpiCard} data-tone="green">
                  <span className={styles.kpiLabel}>🎯 Win Rate (Backtest)</span>
                  <strong className={`${styles.kpiValue} ${trackRecord.winRate >= 45 ? styles.positive : ''}`}>
                    {fmt(trackRecord.winRate, 1)}%
                  </strong>
                  <span className={styles.kpiSub}>
                    ชนะ {trackRecord.wins} ไม้ · แพ้ {trackRecord.losses} ไม้ (รวม {trackRecord.closed} ไม้)
                  </span>
                </article>

                <article className={styles.kpiCard} data-tone="cyan">
                  <span className={styles.kpiLabel}>⚖️ Profit Factor &amp; Expectancy</span>
                  <strong className={styles.kpiValue}>{fmt(trackRecord.profitFactor, 2)}</strong>
                  <span className={styles.kpiSub}>
                    Expectancy {fmtSigned(trackRecord.expectancyR, 'R', 3)} / ไม้ · Net R:R {trackRecord.netRr ? `1 : ${fmt(trackRecord.netRr, 2)}` : '—'}
                  </span>
                </article>

                <article className={styles.kpiCard} data-tone="gold">
                  <span className={styles.kpiLabel}>📈 ผลรวมสุทธิ (1R/ไม้)</span>
                  <strong className={`${styles.kpiValue} ${trackRecord.netReturnR >= 0 ? styles.positive : styles.negative}`}>
                    {fmtSigned(trackRecord.netReturnR, 'R', 2)}
                  </strong>
                  <span className={styles.kpiSub}>
                    Max Drawdown -{fmt(trackRecord.maxDrawdownR, 2)}R · เฉลี่ย {fmtSigned(trackRecord.avgReturnPct, '%', 2)}/ไม้
                  </span>
                </article>

                <article className={styles.kpiCard} data-tone="green">
                  <span className={styles.kpiLabel}>💰 กำไรเฉลี่ยเมื่อชนะ</span>
                  <strong className={`${styles.kpiValue} ${styles.positive}`}>
                    +{fmt(trackRecord.avgWinPct, 2)}%
                  </strong>
                  <span className={styles.kpiSub}>หลังหักต้นทุน {fmt(trackRecord.costPct, 2)}% ไป-กลับแล้ว</span>
                </article>

                <article className={styles.kpiCard} data-tone="red">
                  <span className={styles.kpiLabel}>🛡️ ขาดทุนเฉลี่ยเมื่อคัท</span>
                  <strong className={`${styles.kpiValue} ${styles.negative}`}>
                    -{fmt(Math.abs(trackRecord.avgLossPct ?? 0), 2)}%
                  </strong>
                  <span className={styles.kpiSub}>คุม Stop Loss แคบ ≤ {fmt(trackRecord.stopCapPct ?? 3.8, 1)}% ตามโครงสร้าง</span>
                </article>

                <article className={styles.kpiCard}>
                  <span className={styles.kpiLabel}>🗓️ ขอบเขตข้อมูลทดสอบ</span>
                  <strong className={styles.kpiValue} style={{ fontSize: '18px' }}>
                    {trackRecord.symbols} หุ้น
                  </strong>
                  <span className={styles.kpiSub}>
                    {fmtDay(trackRecord.from)} – {fmtDay(trackRecord.to)} · แท่งปิด 1D จริง
                  </span>
                </article>
              </div>

              <EquityCurveSvg trades={trades} />

              <div className={styles.tableCard}>
                <div className={styles.tableToolbar}>
                  <div>
                    <h3>🔍 ตารางตรวจสอบย้อนหลังทุกไม้ ({filteredTrades.length} รายการ)</h3>
                    <span className={styles.muted}>คลิกชื่อหุ้นเพื่อเปิดดูกราฟแท่งเทียนจริงย้อนหลัง</span>
                  </div>
                  <div className={styles.filters}>
                    <input
                      type="search"
                      aria-label="ค้นหาชื่อหุ้นใน Backtest"
                      placeholder="ค้นหา Symbol เช่น PTT…"
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                    />
                    <select aria-label="กรองรูปแบบสัญญาณ" value={setupFilter} onChange={e => setSetupFilter(e.target.value)}>
                      <option value="all">ทุก Setup</option>
                      <option value="BREAKOUT">Breakout</option>
                      <option value="PULLBACK">Pullback</option>
                    </select>
                    <select aria-label="กรองผลแพ้ชนะ" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                      <option value="all">ทั้งหมด (ชนะ/แพ้)</option>
                      <option value="WIN">เฉพาะไม้ชนะ</option>
                      <option value="LOSS">เฉพาะไม้แพ้</option>
                    </select>
                  </div>
                </div>

                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>หุ้น / Setup</th>
                        <th>วันสัญญาณ → เข้า</th>
                        <th>Entry</th>
                        <th>SL / TP1 / TP2</th>
                        <th>ราคาออก / วันออก</th>
                        <th>รูปแบบการออก</th>
                        <th>ผลสุทธิ (หลังต้นทุน)</th>
                        <th>แนววิเคราะห์</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems.map((row, idx) => (
                        <tr key={`${row.symbol}-${row.enteredAt}-${idx}`}>
                          <td>
                            <button
                              type="button"
                              className={styles.symbolBtn}
                              onClick={() => handleSymbolClick(row.symbol, row.market || market)}
                            >
                              <InstrumentLogo asset={{ market: row.market || market, symbol: row.symbol }} />
                              <span>{row.symbol} ↗</span>
                            </button>
                            <span className={styles.setupBadge}>{row.setup}</span>
                          </td>
                          <td>
                            {fmtDay(row.signalAt)} → <b>{fmtDay(row.enteredAt)}</b>
                          </td>
                          <td><b>{marketMeta.currency}{fmt(row.entry)}</b></td>
                          <td>
                            <span>SL {fmt(row.sl)}</span>
                            <span className={styles.muted}>TP1 {fmt(row.tp1)} · TP2 {fmt(row.tp2)}</span>
                          </td>
                          <td>
                            <b>{marketMeta.currency}{fmt(row.exit)}</b>
                            <span className={styles.muted}>{fmtDay(row.exitedAt)}</span>
                          </td>
                          <td>
                            <span className={`${styles.outcomePill} ${row.status === 'WIN' ? styles.outcomeWin : styles.outcomeLoss}`}>
                              {STAGE_LABELS[row.stage] || row.stage}
                            </span>
                          </td>
                          <td className={row.netR >= 0 ? styles.positive : styles.negative}>
                            <b>{fmtSigned(row.returnPct, '%', 2)}</b>
                            <span className={styles.muted}>{fmtSigned(row.netR, 'R', 2)}</span>
                          </td>
                          <td className={styles.analysisCell}>
                            <span>{row.analysisNote || `${row.setup || 'STAGE 2'} · คุมความเสี่ยง SL ตามโครงสร้างราคา`}</span>
                            {row.outcomeNote && <small className={styles.analysisOutcome}>{row.outcomeNote}</small>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!pageItems.length && (
                    <div className={styles.stateBox} style={{ marginTop: '12px' }}>
                      <strong>ไม่พบรายการไม้ตามตัวกรองนี้</strong>
                    </div>
                  )}
                </div>

                <div className={styles.mobileTradeCards}>
                  {pageItems.map((row, idx) => (
                    <article key={`mb-${row.symbol}-${row.enteredAt}-${idx}`} className={styles.mobileTradeCard}>
                      <div className={styles.mobileTradeHead}>
                        <button
                          type="button"
                          className={styles.symbolBtn}
                          onClick={() => handleSymbolClick(row.symbol, row.market || market)}
                        >
                          <InstrumentLogo asset={{ market: row.market || market, symbol: row.symbol }} />
                          <span>{row.symbol} ↗</span>
                        </button>
                        <span className={styles.setupBadge}>{row.setup}</span>
                        <span className={`${styles.outcomePill} ${row.status === 'WIN' ? styles.outcomeWin : styles.outcomeLoss}`} style={{ marginLeft: 'auto' }}>
                          {fmtSigned(row.netR, 'R', 2)} ({fmtSigned(row.returnPct, '%', 1)})
                        </span>
                      </div>
                      <div className={styles.mobileTradeGrid}>
                        <div><small>Entry → Exit</small><b>{marketMeta.currency}{fmt(row.entry)} → {marketMeta.currency}{fmt(row.exit)}</b></div>
                        <div><small>SL / TP1 / TP2</small><b>{fmt(row.sl)} / {fmt(row.tp1)} / {fmt(row.tp2)}</b></div>
                      </div>
                      {(row.analysisNote || row.outcomeNote) && (
                        <div className={styles.mobileAnalysis}>
                          {row.analysisNote && <span>📌 {row.analysisNote}</span>}
                          {row.outcomeNote && <small>{row.outcomeNote}</small>}
                        </div>
                      )}
                      <div className={styles.mobileTradeFoot}>
                        <span>{fmtDay(row.enteredAt)} → {fmtDay(row.exitedAt)}</span>
                        <span>{STAGE_LABELS[row.stage] || row.stage}</span>
                      </div>
                    </article>
                  ))}
                  {!pageItems.length && (
                    <div className={styles.stateBox}>
                      <strong>ไม่พบรายการไม้ตามตัวกรองนี้</strong>
                    </div>
                  )}
                </div>

                <div className={styles.pager}>
                  <span>แสดงหน้า {safePage} / {totalPages} · ทั้งหมด {filteredTrades.length} ไม้ (หน้าละ {PAGE_SIZE} รายการ)</span>
                  <div className={styles.pagerBtns}>
                    <button type="button" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>ก่อนหน้า</button>
                    <button type="button" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>ถัดไป</button>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      ) : (
        <SignalResults
          fixedMarket={market}
          onSelect={(symbol, targetMarket) => handleSymbolClick(symbol, targetMarket || market)}
          loginHref={loginHref}
          sectionId={`${sectionId}-forward`}
          initialScope="closed"
          viewRequest={viewRequest}
          onSnapshot={onSnapshot}
        />
      )}
    </section>
  );
}
