'use client';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import {pollAfterCompletion} from '../../monitor/poll.mjs';
import {UI_POLL_INTERVAL_MS} from '../../signals/cadence.mjs';
import SignalPerformance from './signal-performance.jsx';
import {resultOutcome} from '../../monitor/results.mjs';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Activity, Bell, CalendarDays, CheckCircle2, ChevronDown, ChevronUp, Copy, ExternalLink, Layers, Sparkles, TrendingUp, X, Zap } from 'lucide-react';

const MARKETS = [
  ['thai', 'หุ้นไทย (SET/mai)'],
  ['dr', 'DR80 หุ้นโลก'],
  ['us', 'หุ้นสหรัฐฯ (US Equity)'],
  ['tfex', 'TFEX (S50)'],
  ['forex', 'Forex & Gold'],
];

const STRATEGIES = [
  { id: 'all', label: 'ทุกระบบสัญญาณ', icon: Layers, desc: 'แสดงสัญญาณและประวัติผลงานรวมจากทุกโมเดลที่เปิดใช้งาน' },
  { id: 'swing', label: 'Swing Standard (4H/1D)', icon: TrendingUp, desc: 'รอบสวิง 2-5 วัน · โครงสร้างแนวโน้ม D1/4H · TP1 2R สุทธิ + Breakeven Runner' },
  { id: 'eod', label: 'US EOD ปิดวัน', icon: CalendarDays, desc: 'สแกนแท่งปิดวันหลังตลาดสหรัฐฯ ปิด · คัด Breakout และ Volume สะสม 500 ตัว' },
];

const STATUSES=[['all','ทุกสถานะ'],['WAITING','รอเข้า'],['OPEN','เข้าแล้ว'],['RUNNER','ปิดบางส่วน'],['CLOSED','ปิดครบ'],['STOP','ปิดที่ Stop'],['EXPIRED','ไม่เข้า'],['REVIEW','พักตรวจ']];
const STATUS_LABEL=Object.fromEntries(STATUSES);
const SCOPES=[['waiting','รอเข้า'],['tracking','กำลังติดตาม'],['closed','100 ไม้ที่ปิดล่าสุด'],['review','หมดอายุ / พักตรวจ'],['history','ประวัติทั้งหมด']];

const EVENT_LABEL = {
  PICK_READY: 'พบแผน',
  ENTRY: 'ยืนยันเข้า',
  TARGET: 'ถึงเป้า',
  STOP: 'แตะจุดตัดขาดทุน',
  EXIT: 'ออกตามกติกา',
  EXPIRED: 'หมดเวลารอ',
  ENTRY_SKIPPED: 'ข้ามจุดเข้า',
  DATA_GAP: 'ข้อมูลขาดช่วง',
  AMBIGUOUS: 'ต้องตรวจลำดับราคา',
  SESSION_END: 'จบรอบติดตาม',
};

const at = value => {
  if (!value) return '—';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('th-TH', {
    timeZone: dateOnly ? 'UTC' : 'Asia/Bangkok',
    day: '2-digit',
    month: 'short',
    ...(dateOnly ? {} : { hour: '2-digit', minute: '2-digit', hour12: false }),
  });
};

const eventTime = event =>
  event.barDay
    ? `แท่งวัน ${at(event.barDay)}`
    : Number.isFinite(event.barTime)
    ? `แท่งเริ่ม ${at(new Date(event.barTime * 1000).toISOString())}`
    : `บันทึก ${at(event.createdAt)}`;

const price = (value, market) =>
  Number.isFinite(value)
    ? `${market === 'us' ? '$' : ''}${value.toLocaleString('en-US', {
        maximumFractionDigits: value < 1 ? 5 : 2,
      })}`
    : '—';

const percent = value =>
  Number.isFinite(value) ? `${value >= 0 ? '+' : ''}${value.toFixed(2)}%` : '—';

function getSignalTag(row) {
 const tags={swing:['Swing 4H','tag-swing'],scalp:['Daytrade 15m','tag-daytrade'],orb:['15m ORB','tag-orb'],eod:['US EOD','tag-eod']};
 const [label,className]=tags[row.strategy]??['Legacy','tag-daytrade'];return {label,className};
}

export default function SignalResults({
  onSelect,
  loginHref = '/account',
  fixedMarket = null,
  sectionId = 'section-results',
  isModal = false,
  onClose = null,
  initialScope = 'closed',
  viewRequest = null,
  onSnapshot = null,
}) {
  const [strategy, setStrategy] = useState('all');
  const [selectedMarket, setMarket] = useState(fixedMarket ?? 'thai');
  const market=fixedMarket??selectedMarket;
  const [status, setStatus] = useState('all');
  const [scope, setScope] = useState(initialScope);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [copied, setCopied] = useState(false);
  const [tradeFocus,setTradeFocus]=useState(null);
  const pendingFocus=useRef(null);
  useEffect(()=>{if(expanded)document.getElementById(`${sectionId}-trade-${expanded}`)?.scrollIntoView({behavior:'smooth',block:'nearest'});},[expanded,sectionId]);
  function resetSelection(){setTradeFocus(null);pendingFocus.current=null;setExpanded(null);setPage(1);}
  useEffect(()=>{
    if(!viewRequest)return;
    setScope(viewRequest.scope??'closed');setStatus('all');resetSelection();setRevision(v=>v+1);
  },[viewRequest]);

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const queryParams = new URLSearchParams({
          market,
          status,
          scope,
          strategy,
          page: String(page),
        });
        if(tradeFocus&&scope==='closed')queryParams.set('trade',tradeFocus);
        const response = await fetch(`/api/trade-results?${queryParams.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = await response.json();
        if (!controller.signal.aborted) {
          setData(payload);
          setError(!response.ok);
          onSnapshot?.({...payload,market,strategy});
          if(pendingFocus.current&&payload.selectedKey===pendingFocus.current){setExpanded(payload.selectedKey);pendingFocus.current=null;}
        }
      } catch {
        if (!controller.signal.aborted){setData(null);setError(true);onSnapshot?.({status:'unavailable',market,strategy});}
      } finally {
        loading = false;
      }
    }
    setData(null);
    setError(false);
    setExpanded(null);
    setCopied(false);
    onSnapshot?.({status:'loading',market,strategy});
    const stop=pollAfterCompletion(refresh,{intervalMs:UI_POLL_INTERVAL_MS});
    return () => {
      controller.abort();
      stop();
    };
  }, [market, status, scope, strategy, page, revision,tradeFocus,onSnapshot]);

  const summary = data?.summary;
  const rows = data?.signals ?? [];
  const closed = summary?.closed ?? 0;
  const currentStrategyObj = STRATEGIES.find(s => s.id === strategy) || STRATEGIES[0];
  function inspectRecordedTrade(row){
    pendingFocus.current=row.key;setTradeFocus(row.key);setScope('closed');setStatus('all');setPage(1);setRevision(v=>v+1);
  }

  async function copyActualResults() {
    const text = `Nugaom AI Pick · ผลสัญญาณ 100 ไม้ที่ปิดล่าสุด\nระบบ/สไตล์: ${currentStrategyObj.label}\nตลาด: ${
      MARKETS.find(([id]) => id === market)?.[1]
    }\nช่วงปิดผล ${summary.from ? at(summary.from) : '—'} – ${
      summary.to ? at(summary.to) : '—'
    }\nมีผลบันทึก ${summary.closed}/100 ไม้ · ชนะ ${summary.wins} · แพ้ ${summary.losses} · เสมอ ${
      summary.flat
    }\nอัตราชนะ ${closed ? `${summary.winRate.toFixed(1)}%` : 'ยังไม่มีผลปิด'} · ผลเฉลี่ยต่อไม้ ${percent(
      summary.averageReturnPercent
    )}\nราคาอ้างอิงจากแท่งที่ระบบตรวจพบ ตามต้นทุนอ้างอิงของแต่ละระบบ (Legacy ก่อนต้นทุน) · ไม่ใช่ผลซื้อขายลูกค้า`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      id={sectionId}
      className={`performance-section signal-results ${isModal ? 'is-modal-view' : ''}`}
      aria-labelledby={`${sectionId}-title`}
    >
      <div className="section-heading">
        <div>
          <div className="eyebrow">VERIFIED FORWARD LEDGER</div>
          <h2 id={`${sectionId}-title`}>Trade Ledger · บันทึกผลงานสัญญาณ 100 ไม้ล่าสุด</h2>
          <p>
            รอเข้า → กำลังติดตาม → ปิดครบ · ใช้รหัสไม้และบันทึกชุดเดียวกัน กดช่องผลเพื่อดูเหตุการณ์ของไม้นั้น
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button className="results-refresh" onClick={() => setRevision(value => value + 1)}>
            โหลดล่าสุด ↻
          </button>
          {isModal && onClose && (
            <button className="modal-close" onClick={onClose} aria-label="ปิดหน้าต่าง">
              ×
            </button>
          )}
        </div>
      </div>

      {/* STRATEGY SELECTOR TABS */}
      <div className="ng-strategy-tabs-bar" role="tablist" aria-label="เลือกสไตล์สัญญาณเพื่อดูประวัติ">
        {STRATEGIES.map(item => {
          const Icon = item.icon;
          const active = strategy === item.id;
          return (
            <button
              key={item.id}
              role="tab"
              aria-selected={active}
              className={`ng-strategy-tab-btn ${active ? 'is-active' : ''}`}
              onClick={() => {
                setStrategy(item.id);
                resetSelection();
              }}
            >
              <Icon size={16} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Strategy Detail Banner */}
      <div className="ng-strategy-desc-banner">
        <Sparkles size={16} style={{ color: '#0284c7', flexShrink: 0 }} />
        <div>
          <strong>{currentStrategyObj.label}</strong>: {currentStrategyObj.desc}
        </div>
      </div>

      {error && (
        <div className="results-message" role="status">
          <strong>ยังไม่มีบันทึกไม้เดินหน้า (Forward Ledger) ที่ปิดครบในตลาดนี้</strong>
          <p style={{ marginTop: '6px', opacity: 0.85 }}>
            ระบบจะไม่สร้างผลย้อนหลังปลอมลงในบัญชี Forward · คุณสามารถสลับไปแท็บ <b>&quot;Backtest ย้อนหลัง 2R (EOD จริง)&quot;</b> เพื่อตรวจสอบตรรกะและรายการไม้ย้อนหลังจากแท่งปิดจริงทุกไม้ได้ทันที
          </p>
        </div>
      )}
      {!data && !error && <div className="results-message" role="status">กำลังอ่านผลสัญญาณ…</div>}

      {data?.status === 'unavailable' && !error && (
        <div className="results-message" role="status">
          <strong>ยังไม่มีไม้ปิดจริงใน Forward Ledger ของตลาดนี้</strong>
          <p style={{ marginTop: '6px', opacity: 0.85 }}>
            เมื่อระบบประกาศสัญญาณเดินหน้าและปิดไม้ครบตามกติกา ผลจริงจะถูกบันทึกไว้ที่นี่โดยอัตโนมัติ (ระหว่างนี้ตรวจสอบสถิติกฎ 2R ได้จากแท็บ Backtest ย้อนหลัง)
          </p>
        </div>
      )}

      {data?.status === 'membership-required' && (
        <div className="results-message">
          <strong>ผลสัญญาณสำหรับสมาชิก</strong>
          <p>เข้าสู่ระบบ LINE เพื่อดูราคาเข้า ราคาออก แผน Stop Loss / Take Profit และผลย้อนหลังครบ 100 ไม้</p>
          <a href={loginHref} className="feature-primary" style={{ display: 'inline-block', marginTop: '10px' }}>
            เข้าสู่ระบบ LINE / รับสิทธิทดลอง 14 วัน ↗
          </a>
        </div>
      )}

      {data?.sources?.some(s=>s.status!=='available')&&<p role="status" className="results-message">Daytrade ยังไม่พร้อมในสภาพแวดล้อมนี้ · ผลจากระบบอื่นยังแสดงตาม ledger ที่เข้าถึงได้</p>}
      {data?.status === 'available' && (
        <>
          <p className="results-period">
            {MARKETS.find(([id])=>id===market)?.[1]} · {currentStrategyObj.label} · ผลปิด {closed}/100 ไม้ ·{' '}
            {summary.from ? at(summary.from) : 'ยังไม่มีผลปิด'}
            {summary.to ? ` – ${at(summary.to)}` : ''}
          </p>

          <div className="stats-grid">
            <article className="panel stat-card">
              <span className="stat-label">ชนะ / แพ้</span>
              <strong className="stat-value">
                {summary.wins} / {summary.losses}
              </strong>
              <span className="stat-note">รวมการออกตามกติกาที่มีกำไรหรือขาดทุน</span>
            </article>

            <article className="panel stat-card">
              <span className="stat-label">เข้าและปิดผลแล้ว</span>
              <strong className="stat-value">{closed}</strong>
              <span className="stat-note">
                ชนะ {summary.wins} · แพ้ {summary.losses} · เสมอ {summary.flat}
              </span>
            </article>

            <article className="panel stat-card">
              <span className="stat-label">อัตราชนะจากไม้ปิด</span>
              <strong className="stat-value accent">{closed ? `${summary.winRate.toFixed(1)}%` : '—'}</strong>
              <span className="stat-note">
                {closed ? `อ้างอิง ${closed} ไม้ที่มีผลปิดสมบูรณ์` : 'ยังไม่มีไม้ที่เข้าและปิดผล'}
              </span>
            </article>

            <article className="panel stat-card">
              <span className="stat-label">ผลเฉลี่ยต่อไม้</span>
              <strong className={`stat-value ${summary.averageReturnPercent < 0 ? 'negative' : ''}`}>
                {percent(summary.averageReturnPercent)}
              </strong>
              <span className="stat-note">
                {Number.isFinite(summary.averageR)
                  ? `${summary.averageR.toFixed(2)}R เฉลี่ย`
                  : 'ยังไม่มีระยะความเสี่ยงที่คำนวณ R ได้'}{' '}
                · ต้นทุนตามป้ายของแต่ละระบบ
              </span>
            </article>
          </div>

          <div className="results-share">
            <button className="results-refresh" disabled={!closed} onClick={copyActualResults}>
              {copied ? 'คัดลอกผลงานแล้ว ✓' : 'คัดลอกผลงานไปแชร์'}
            </button>
          </div>

          <SignalPerformance summary={summary} trades={data.recentTrades} onSelect={onSelect} onInspect={inspectRecordedTrade} selectedKey={expanded} />

          <div className="panel history-panel">
            <div className="history-heading">
              <div>
                  <h2>{SCOPES.find(([id])=>id===scope)?.[1]} · {currentStrategyObj.label}</h2>
                <p>
                  หน้าละ 7 รายการ · เข้าแล้วทั้งหมด {summary.entered} · เปิดอยู่ {data.counts?.OPEN ?? 0} · รอเข้า{' '}
                  {data.counts?.WAITING ?? 0} · ตัวกรองสถานะเปลี่ยนเฉพาะรายการ สรุปยังอิงไม้ปิดชุดเดียวกัน
                </p>
              </div>
              <div className="results-filters">
                <select
                  hidden={Boolean(fixedMarket)}
                  value={market}
                  aria-label="เลือกตลาด"
                  onChange={event => {
                    setMarket(event.target.value);
                    resetSelection();
                    setCopied(false);
                  }}
                >
                  {MARKETS.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  value={status}
                  aria-label="เลือกสถานะ"
                  onChange={event => {
                    setStatus(event.target.value);
                    resetSelection();
                  }}
                >
                  {STATUSES.filter(
                    ([id]) => scope==='history'||id==='all'||({closed:['CLOSED','STOP'],waiting:['WAITING'],tracking:['OPEN','RUNNER'],review:['EXPIRED','REVIEW']})[scope]?.includes(id)
                  ).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="results-scope" aria-label="ชุดประวัติสัญญาณ">
              {SCOPES.map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={scope === id}
                  onClick={() => {
                    setScope(id);
                    setStatus('all');
                    resetSelection();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>กลยุทธ์</th>
                    <th>สถานะ</th>
                    <th>สินทรัพย์</th>
                    <th>แผนรอเข้า</th>
                    <th>ราคาเข้า</th>
                    <th>ราคาออก</th>
                    <th>ผลอ้างอิง</th>
                    <th>เข้า / ออก</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => {
                    const outcome = resultOutcome(row);
                    const complete = outcome !== null;
                    const change = outcome?.returnPercent ?? null;
                    const rMultiple = outcome?.rMultiple ?? null;
                    const tag = getSignalTag(row);

                    return (
                      <Fragment key={row.key}>
                        <tr>
                          <td>
                            <span className={`ng-mini-tag ${tag.className}`}>{tag.label}</span>
                          </td>
                          <td>
                            <span
                              className={`result-pill ${
                                complete
                                  ? change > 0
                                    ? 'win'
                                    : change < 0
                                    ? 'loss'
                                    : 'pending'
                                  : 'pending'
                              }`}
                            >
                              <i />
                              {STATUS_LABEL[row.status] ?? row.status}
                            </span>
                          </td>
                          <td>
                            <button className="results-symbol" onClick={() => onSelect?.(row.symbol,row.market)}>
                              <InstrumentLogo asset={{market:row.market,symbol:row.symbol}}/> {row.symbol} ↗
                            </button>
                            <span className="asset-market">
                              {MARKETS.find(([id]) => id === row.market)?.[1] ?? row.market}
                            </span>
                            <button
                              className="results-events-toggle"
                              aria-expanded={expanded === row.key}
                              onClick={() => setExpanded(current => (current === row.key ? null : row.key))}
                            >
                              {expanded === row.key ? 'ซ่อนเหตุการณ์' : `เหตุการณ์ ${row.events?.length ?? 0} ครั้ง`}
                            </button>
                          </td>
                          <td data-label="แผนรอเข้า">{price(row.plan?.entry, row.market)}</td>
                          <td data-label="ราคาเข้า">{price(row.entryPrice, row.market)}</td>
                          <td data-label="ราคาออก">{price(row.exitPrice, row.market)}</td>
                          <td
                            data-label="ผลอ้างอิง"
                            className={complete ? (change > 0 ? 'positive' : change < 0 ? 'negative' : '') : 'muted-cell'}
                          >
                            {complete ? (
                              <>
                                {percent(change)}
                                {Number.isFinite(rMultiple) && (
                                  <small className="results-source">{rMultiple.toFixed(2)}R</small>
                                )}
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td data-label="เข้า / ออก" className="muted-cell">
                            {at(row.enteredAt)} / {at(row.exitedAt)}
                          </td>
                        </tr>
                        {expanded === row.key && (
                          <tr className="results-events-row" id={`${sectionId}-trade-${row.key}`}>
                            <td colSpan={8}>
                              <div className="results-events">
                                <strong>เส้นทางสัญญาณ · {row.symbol}</strong>
                                <span>รหัสไม้ {row.key} · {row.costBasis==='before-costs'?'Legacy · ก่อนต้นทุน':'ผลหลังต้นทุนอ้างอิงตามแผน'}</span>
                                <span>เผยแพร่ {at(row.publishedAt)}</span>
                                {row.events?.length ? (
                                  <ol>
                                    {row.events.map((event, index) => (
                                      <li key={`${event.type}-${event.createdAt}-${index}`}>
                                        <b>{EVENT_LABEL[event.type] ?? event.type}</b>
                                        <span>
                                          {eventTime(event)} · ราคาอ้างอิง {price(event.price, row.market)}
                                        </span>
                                      </li>
                                    ))}
                                  </ol>
                                ) : (
                                  <p>ยังไม่มีเหตุการณ์บันทึกสำหรับสัญญาณนี้</p>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              {rows.length === 0 && <div className="results-message">ยังไม่มีสัญญาณในตัวกรองนี้</div>}
            </div>

            <div className="history-footnote results-footer">
              <span>
                พบ {data.total} สัญญาณ · หน้า {data.page} / {Math.max(1, Math.ceil(data.total / data.pageSize))} ·
                คำนวณจากราคาอ้างอิงและต้นทุนอ้างอิงของแต่ละระบบ (Legacy ก่อนต้นทุน)
              </span>
              <div>
                <button disabled={data.page <= 1} onClick={() => {setTradeFocus(null);pendingFocus.current=null;setPage(data.page-1);}}>
                  ก่อนหน้า
                </button>
                <button
                  disabled={data.page * data.pageSize >= data.total}
                  onClick={() => {setTradeFocus(null);pendingFocus.current=null;setPage(data.page+1);}}
                >
                  ถัดไป
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
