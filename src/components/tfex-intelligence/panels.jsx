'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Bell, Check, Copy, Plus, Send, Timer, Trash2, Volume2 } from 'lucide-react';
import { contractSize } from '../../tfex-intelligence/risk.mjs';
import { createSignalSpeaker } from '../../auto-pick/speech.mjs';
import styles from './intelligence.module.css';

const thb = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 });
const price = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const time = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
const dateTime = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' });
export const fmt = value => Number.isFinite(value) ? price.format(value) : '—';
export const money = value => Number.isFinite(value) ? thb.format(value) + ' ฿' : '—';
export const stamp = value => Number.isFinite(value) ? dateTime.format(new Date(value * 1000)) + ' ICT' : '—';
const clock = value => Number.isFinite(value) ? time.format(new Date(value * 1000)) + ' น.' : '—';
const scores = { trend: ['แนวโน้ม', 25], pivot: ['แนวบรรจบ Pivot', 20], priceAction: ['พฤติกรรมราคา', 20], rr: ['ผลตอบแทนต่อความเสี่ยง', 15], volume: ['ปริมาณซื้อขาย', 10], volatility: ['ความผันผวน', 10] };
export const lifecycle = { WAITING:'รอแตะโซน', ENTRY_TOUCHED:'แตะโซนแล้ว', CONFIRMED:'แท่งยืนยันแล้ว', ACTIVE:'เริ่มติดตามสถานะจำลอง', TP1:'ถึงเป้าแรก', TP2:'ถึงเป้าที่สอง', STOP_LOSS:'ถึงจุดตัดขาดทุน', EXPIRED:'หมดอายุ', INVALIDATED:'ยกเลิกแผน' };
const strategies = { BREAKOUT: 'ทะลุกรอบและทดสอบซ้ำ', PULLBACK: 'ย่อตามแนวโน้ม', REVERSAL: 'กลับตัวที่แนวสำคัญ' };
const reasons = {
  STALE_DATA:'ราคาเก่าหรือมีช่วงข้อมูลขาด ระบบพักแผนจนกว่าจะตรวจฟีดได้',
  DELAYED_DATA:'ข้อมูลหน่วง ใช้ดูกราฟและระดับราคาอ้างอิงได้',
  METADATA_OR_SESSION:'รอต้นทุนที่ยืนยันแล้วหรือรอบซื้อขายถัดไป',
  INSUFFICIENT_HISTORY:'ต้องมีแท่งปิดและราคาของวันซื้อขายก่อนหน้าครบ',
  INSUFFICIENT_SESSION:'ยังมีแท่งปิดในรอบซื้อขายไม่พอ',
  NO_PATTERN:'ยังไม่มีรูปแบบเข้าตามเงื่อนไข',
  NO_TRADE_ZONE:'คะแนนหรือความผันผวนยังไม่ผ่านเกณฑ์',
  SPREAD_TOO_WIDE:'ส่วนต่างราคาเสนอซื้อและขายกว้างเกินเกณฑ์',
  MARKET_CLOSED:'ตลาดรอบนี้ปิดแล้ว — แสดงราคาปิดจริงและแนวรับ–แนวต้านสำคัญสำหรับเตรียมวางแผนรอบถัดไป',
  NO_HIGH_SCORE_SETUP:'ตลาดเปิดอยู่ แต่ยังไม่พบสัญญาณที่ผ่านเกณฑ์ 80+ คะแนน — แนะนำรอราคาทดสอบแนวสำคัญด้านล่าง',
};
export function DataBadge({ quality }) {
  return <span className={styles.badge} data-quality={quality ?? 'STALE'}>{quality ?? 'รอตรวจข้อมูล'}</span>;
}
export function ModuleTitle({ children }) {
  return <div className={styles.moduleTitle}><h2>{children}</h2></div>;
}

function tradeText(snapshot, setup, decision) {
  const { contract, signal, quality } = snapshot;
  return [
    `NUGAOM TFEX · ${quality} · ${contract.symbol} ${decision === 'WAIT' ? 'รอยืนยัน ' + setup.side : setup.side}`,
    `กลยุทธ์ ${strategies[setup.type]} · คะแนน ${setup.score}/100`,
    `สถานะ ${signal ? lifecycle[signal.status] : 'รอแตะโซนและแท่งยืนยัน'} · เวลา ${stamp(snapshot.observedAt)}`,
    `รอแตะโซนและแท่ง 5 นาทีถัดไปปิด${setup.side === 'LONG' ? 'เหนือ' : 'ต่ำกว่า'} ${fmt(setup.trigger)}`,
    `เข้าเฉพาะ ${setup.zone.map(fmt).join('–')} ${contract.priceUnit} หลังยืนยัน · ไม่ไล่ราคานอกโซน`,
    `จุดตัดขาดทุน/ยกเลิก ${fmt(setup.stop)} · TP1 ${fmt(setup.tp1)} · TP2 ${fmt(setup.tp2)}`,
    `RR หลังต้นทุน ${setup.rr.tp1.toFixed(2)}R / ${setup.rr.tp2.toFixed(2)}R · เสี่ยงตามแบบจำลอง ${money(setup.risk)}/สัญญา`,
    `สิ้นสุดเวลาเปิด ${stamp(setup.expiresAt)} · ${signal ? 'แผน ' + signal.id : 'แผนตัวอย่าง/เฝ้าดู'}`,
  ].join('\n');
}

export function SetupPanel({ snapshot, setup, decision, canCopy, quoteHint }) {
  const [copy, setCopy] = useState({ key: null, text: '', manual: false });
  const [speaking, setSpeaking] = useState(false);
  const speakerRef = useRef(null);
  const { scan, signal, quality } = snapshot;
  const demo = quality === 'DEMO';
  const key = (signal?.id ?? setup?.createdAt) + '/' + snapshot.contract?.symbol;
  const state = copy.key === key ? copy : { text: '', manual: false };
  const text = setup ? tradeText(snapshot, setup, decision) : '';

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    speakerRef.current = createSignalSpeaker(window, (st) => setSpeaking(st === 'speaking'));
    return () => speakerRef.current?.stop();
  }, []);

  function speakSetup() {
    if (!setup || !speakerRef.current) return;
    if (speaking) {
      speakerRef.current.stop();
      return;
    }
    const sym = snapshot.contract?.symbol || 'TFEX';
    const sideTh = setup.side === 'LONG' ? 'ฝั่งซื้อ ลอง' : 'ฝั่งขาย ชอร์ต';
    const speech = `แผนเทรดทีเฟ็กซ์ ${sym} ${sideTh} คะแนน ${setup.score} เต็ม 100 โซนเข้า ${setup.zone.map(fmt).join(' ถึง ')} จุดตัดขาดทุน ${fmt(setup.stop)} เป้าหมายแรก ${fmt(setup.tp1)} และเป้าหมายที่สอง ${fmt(setup.tp2)} ค่ะ`;
    speakerRef.current.unlock?.();
    speakerRef.current.play(speech);
  }

  async function copyPlan() {
    try {
      await navigator.clipboard.writeText(text);
      setCopy({ key, text: 'คัดลอกแผนแล้ว', manual: false });
    } catch {
      setCopy({ key, text: 'เลือกและคัดลอกข้อความแผนด้านล่าง', manual: true });
    }
  }
  const awards = setup?.awards ?? scan?.awards;
  const context = setup?.reasons ?? scan?.reasons;
  return <section id="tfex-setup" className={`${styles.panel} ${styles.setup}`} aria-labelledby="tfex-setup-label">
    <div className={styles.moduleTitle}><h2 id="tfex-setup-label">แผนเทรด</h2></div>
    <div className={styles.decision}><span data-side={decision}>{decision === 'LONG' ? <ArrowUpRight size={19}/> : decision === 'SHORT' ? <ArrowDownRight size={19}/> : <Timer size={17}/>} {decision}</span>
      {Number.isFinite(setup?.score ?? scan?.score) && <strong aria-label="คะแนนตรวจตามเกณฑ์">{setup?.score ?? scan.score}<small>/100</small></strong>}
    </div>
    {setup ? <>
      <h3>{strategies[setup.type]}</h3>
      <p className={styles.small}>{signal ? lifecycle[signal.status] : demo ? 'ตัวอย่างแผนรอแท่งยืนยัน' : 'รอยืนยันเพิ่มตามเงื่อนไข'}</p>
      <div className={styles.condition}><b>เงื่อนไขเข้า</b><p>รอราคาแตะโซน แล้วให้แท่ง 5 นาทีถัดไปปิด{setup.side === 'LONG' ? 'เหนือ' : 'ต่ำกว่า'} {fmt(setup.trigger)} ก่อนพิจารณาเข้าในโซน</p></div>
      <dl className={styles.prices}>
        <div><dt>โซนเข้า</dt><dd>{setup.zone.map(fmt).join('–')}</dd></div>
        <div><dt>ตัดขาดทุน</dt><dd>{fmt(setup.stop)}</dd></div>
        <div><dt>เป้าแรก (TP1)</dt><dd>{fmt(setup.tp1)}</dd></div>
        <div><dt>เป้าที่สอง (TP2)</dt><dd>{fmt(setup.tp2)}</dd></div>
      </dl>
      <div className={styles.setupInfo}><span>RR หลังต้นทุน</span><b>{setup.rr.tp1.toFixed(2)}R / {setup.rr.tp2.toFixed(2)}R</b></div>
      <div className={styles.setupInfo}><span>ยกเลิกก่อนเข้า</span><b>แตะ {fmt(setup.invalidation)} หรือเลย {clock(setup.expiresAt)}</b></div>
      <p className={styles.small}>{quoteHint ?? 'ใช้ปลายโซนที่เสียเปรียบและต้นทุนต่อสัญญาในการคำนวณ'}</p>
      <button className={styles.primary} type="button" disabled={!canCopy} onClick={copyPlan}>
        {state.text && !state.manual ? <Check size={17}/> : <Copy size={17}/>}
        {decision === 'WAIT' ? 'คัดลอกแผนรอ' : 'คัดลอกแผนส่ง Telegram'}
      </button>
      <button className={styles.voiceBtn} type="button" onClick={speakSetup}>
        <Volume2 size={16}/> {speaking ? '⏹ หยุดเสียงน้องนักออม' : '🔊 ฟังเสียงแผน TFEX'}
      </button>
      <p className={styles.copyStatus} role="status">{state.text}</p>
      {state.manual && <textarea readOnly value={text} onFocus={event => event.target.select()} aria-label="ข้อความแผนเทรด"/>}
    </> : <>
      <div className={styles.emptyState}>{reasons[scan?.reason] ?? 'กำลังเฝ้ารอสัญญาณยืนยัน 80+ คะแนน — แสดงกรอบแนวสำคัญและแผนอ้างอิงสด'}</div>
      {scan?.referencePlan && (
        <>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#38bdf8', marginTop: '10px' }}>
            แผนอ้างอิงตามโครงสร้าง ({scan.referencePlan.side} · 1.8R / 2.8R)
          </div>
          <dl className={styles.prices} style={{ marginTop: '6px' }}>
            <div><dt>แนวเข้าอ้างอิง</dt><dd>{fmt(scan.referencePlan.entry)}</dd></div>
            <div><dt>ตัดขาดทุน (SL)</dt><dd>{fmt(scan.referencePlan.stop)}</dd></div>
            <div><dt>เป้าแรก (TP1)</dt><dd>{fmt(scan.referencePlan.tp1)}</dd></div>
            <div><dt>เป้าที่สอง (TP2)</dt><dd>{fmt(scan.referencePlan.tp2)}</dd></div>
          </dl>
        </>
      )}
      {scan?.overlays && (
        <dl className={styles.prices} style={{ marginTop: '10px' }}>
          <div><dt>แนวต้าน (R1 / H4)</dt><dd>{fmt(scan.overlays.R1 ?? scan.overlays.H4)}</dd></div>
          <div><dt>แนวรับ (S1 / L4)</dt><dd>{fmt(scan.overlays.S1 ?? scan.overlays.L4)}</dd></div>
          <div><dt>จุดหมุน Pivot (PP)</dt><dd>{fmt(scan.overlays.PP)}</dd></div>
          <div><dt>ต้นทุนเฉลี่ย VWAP</dt><dd>{fmt(scan.overlays.VWAP)}</dd></div>
        </dl>
      )}
      {scan?.overlays && Number.isFinite(scan.overlays.EMA20) && (
        <div className={styles.setupInfo}><span>EMA20 / EMA50 (15m)</span><b>{fmt(scan.overlays.EMA20)} / {fmt(scan.overlays.EMA50)}</b></div>
      )}
      {scan?.overlays && Number.isFinite(scan.overlays.ATR15) && (
        <div className={styles.setupInfo}><span>กรอบสวิงเฉลี่ย ATR(15m)</span><b>±{fmt(scan.overlays.ATR15)} {snapshot.contract?.priceUnit ?? 'จุด'}</b></div>
      )}
    </>}
    {awards && <details className={styles.details}><summary>ดูเหตุผลที่ได้คะแนน</summary>
      <ul>{Object.entries(scores).map(([name, [label, max]]) => <li key={name}><b>{label} · {awards[name]}/{max}</b><p>{context[name]}</p></li>)}</ul>
    </details>}
    {!!signal?.events?.length && <details className={styles.details}><summary>ประวัติแผน {signal.id.slice(0, 8)}</summary>
      <ul>{signal.events.map(event => <li key={event.status}><b>{lifecycle[event.status]} · {stamp(event.at)}</b>{event.detail?.includes('ORDER_UNKNOWN') && <p>แท่งเดียวแตะทั้งเป้าและคัท ใช้ผลคัทในแบบจำลอง</p>}</li>)}</ul>
    </details>}
  </section>;
}

export function RiskPanel({ snapshot, setup }) {
  const [capital, setCapital] = useState('100000');
  const [pct, setPct] = useState('1');
  const contract = snapshot?.contract;
  const result = contractSize({ capital: Number(capital), riskPct: Number(pct), setup }, contract);
  return <section id="tfex-risk" className={styles.panel}>
    <ModuleTitle demo={snapshot?.quality === 'DEMO'}>คำนวณขนาดสัญญา</ModuleTitle>
    <div className={styles.formGrid}>
      <label>เงินทุน (บาท)<input inputMode="decimal" type="number" min="0" value={capital} onChange={event => setCapital(event.target.value)}/></label>
      <label>ความเสี่ยงต่อแผน (%)<input inputMode="decimal" type="number" step=".1" min=".1" max="100" value={pct} onChange={event => setPct(event.target.value)}/></label>
    </div>
    <dl className={styles.riskNumbers}><div><dt>จำนวนตามงบ</dt><dd>{result ? result.contracts + ' สัญญา' : '—'}</dd></div>
      <div><dt>งบความเสี่ยง</dt><dd>{money(result?.budget)}</dd></div>
      <div><dt>ผลขาดทุนรวมตามแบบจำลอง</dt><dd>{money(result?.modeledLoss)}</dd></div></dl>
    <p className={styles.small}>{contract ? `หลักประกัน ${money(contract.margin)}/สัญญา · ค่าธรรมเนียม ${money(contract.feePerSide)}/ขา · เผื่อ ${contract.slippageTicks} tick/ขา` : 'รอต้นทุนและหลักประกันที่ยืนยันแล้ว'}</p>
    <p className={styles.small}>{result ? 'ผลจริงอาจเปลี่ยนตามราคาที่จับคู่และช่องว่างราคา' : 'ต้องมีแผนและงบที่ใช้คำนวณได้'}</p>
  </section>;
}

const alertRoots = [
  { key: 'S50', label: 'SET50' },
  { key: 'GO', label: 'ทองคำ' },
  { key: 'SVF', label: 'เงิน' },
  { key: 'USD', label: 'ดอลลาร์' },
];
const alertEvents = {
  DAILY_BRIEF: 'แผนประจำรอบ',
  PULLBACK_ZONE: 'แตะโซนย่อรับ',
  RESISTANCE_TEST: 'ชนแนวต้าน',
  BREAKOUT_UP: 'ทะลุแนวต้าน',
  BREAKDOWN_CUT: 'หลุดแนวรับ/Cut',
  CUSTOM_PRICE: 'เป้าที่ตั้งเอง',
};
const defaultAlertPrefs = {
  web: true,
  telegram: true,
  roots: ['S50', 'GO', 'SVF', 'USD'],
  events: Object.keys(alertEvents),
};

export function AlertsPanel({
  demo,
  allowed,
  payload,
  activeProduct = 'S50',
  currentPrice = null,
  save,
  addPriceAlert,
  deletePriceAlert,
  sendTelegramNow,
  login,
  loading,
  error,
}) {
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState('');
  const [sendState, setSendState] = useState('');
  const [sendingTg, setSendingTg] = useState(false);
  const [paRoot, setPaRoot] = useState(activeProduct || 'S50');
  const [paDir, setPaDir] = useState('ABOVE');
  const [paPrice, setPaPrice] = useState('');
  const [paNote, setPaNote] = useState('');
  const [paBusy, setPaBusy] = useState(false);

  useEffect(() => {
    if (activeProduct) setPaRoot(activeProduct);
  }, [activeProduct]);

  const effectiveAllowed = demo || Boolean(payload?.allowed ?? allowed);
  const telegramReady = Boolean(payload?.telegramConfigured);
  const canSendNow = !demo && Boolean(payload?.canSendTelegramNow && telegramReady);
  const current = draft ?? payload?.preferences ?? defaultAlertPrefs;
  const priceAlerts = Array.isArray(payload?.priceAlerts) ? payload.priceAlerts : [];
  const eventRows = Array.isArray(payload?.events) ? payload.events : [];

  async function handleSavePrefs() {
    if (!draft) return;
    setState('กำลังบันทึก…');
    try {
      await save(draft);
      setDraft(null);
      setState(demo ? 'บันทึกการตั้งค่าทดลองแล้ว' : 'บันทึกการแจ้งเตือนแล้ว ✓');
    } catch {
      setState('บันทึกไม่สำเร็จ กรุณาลองใหม่');
    }
  }

  async function handleAddPriceAlert(e) {
    e.preventDefault();
    const num = Number(paPrice);
    if (!Number.isFinite(num) || num <= 0) {
      setState('กรุณากรอกราคาเป้าหมายให้ถูกต้อง');
      return;
    }
    setPaBusy(true);
    setState('');
    try {
      await addPriceAlert?.({ root: paRoot, direction: paDir, targetPrice: num, note: paNote.trim() });
      setPaPrice('');
      setPaNote('');
      setState(`ตั้งเตือน ${paRoot} ${paDir === 'ABOVE' ? '≥' : '≤'} ${num} แล้ว ✓`);
    } catch (err) {
      setState(err?.message === 'ALERT_LIMIT_REACHED' ? 'ตั้งเตือนครบสูงสุด 12 รายการแล้ว' : 'ตั้งเตือนราคาไม่สำเร็จ');
    } finally {
      setPaBusy(false);
    }
  }

  async function handleSendTelegramNow() {
    if (!sendTelegramNow || sendingTg) return;
    setSendingTg(true);
    setSendState('กำลังส่งแผนเข้า Telegram…');
    try {
      const res = await sendTelegramNow(activeProduct);
      if (res?.throttled) {
        setSendState('เพิ่งส่งแผนนี้ไปเมื่อครู่ รอ 45 วินาทีก่อนส่งซ้ำ');
      } else {
        setSendState(`ส่งแผน ${res?.symbol || activeProduct} เข้า Telegram แล้ว ✓`);
      }
    } catch {
      setSendState('ส่งเข้า Telegram ไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setSendingTg(false);
    }
  }

  return (
    <section id="tfex-alerts" className={styles.panel}>
      <div className={styles.alertHeaderRow}>
        <ModuleTitle demo={demo}>ศูนย์แจ้งเตือน · Telegram</ModuleTitle>
        <span className={telegramReady ? styles.tgPillLive : styles.tgPillMuted}>
          {telegramReady ? '● Telegram ฟรี · พร้อมส่ง' : demo ? 'โหมด DEMO' : 'Telegram รอเชื่อมต่อ'}
        </span>
      </div>

      <div className={styles.tgBanner}>
        <span>ส่งแจ้งเตือนทุกอย่างผ่าน <b>Telegram ฟรี 100%</b> (ไม่ใช้ LINE Broadcast)</span>
        <a href="/account" className={styles.tgRoomLink}>เข้าห้อง Telegram VIP ↗</a>
      </div>

      {!effectiveAllowed ? (
        <div className={styles.alertGateBox}>
          <p className={styles.small}>
            เข้าสู่ระบบเพื่อบันทึกตัวกรองและตั้งเตือนราคาส่วนตัวบนเว็บ + รับแผนสดทาง Telegram{' '}
            <a href={login} className={styles.tgRoomLink}>เข้าสู่ระบบ / ตรวจสิทธิ์ ↗</a>
          </p>
        </div>
      ) : (
        <>
          <div className={styles.prefGroup}>
            <span className={styles.prefGroupLabel}>ช่องทาง</span>
            <div className={styles.prefs}>
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(current.web)}
                  onChange={e => setDraft({ ...current, web: e.target.checked })}
                />{' '}
                แจ้งบนเว็บ
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(current.telegram)}
                  onChange={e => setDraft({ ...current, telegram: e.target.checked })}
                />{' '}
                แจ้งผ่าน Telegram
              </label>
            </div>
          </div>

          <div className={styles.prefGroup}>
            <span className={styles.prefGroupLabel}>สินค้า TFEX</span>
            <div className={styles.prefs}>
              {alertRoots.map(item => (
                <label key={item.key}>
                  <input
                    type="checkbox"
                    checked={current.roots.includes(item.key)}
                    onChange={e =>
                      setDraft({
                        ...current,
                        roots: e.target.checked
                          ? [...current.roots, item.key]
                          : current.roots.filter(value => value !== item.key),
                      })
                    }
                  />{' '}
                  {item.label}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.prefGroup}>
            <span className={styles.prefGroupLabel}>เหตุการณ์แจ้งเตือน</span>
            <div className={styles.prefs}>
              {Object.entries(alertEvents).map(([name, label]) => (
                <label key={name}>
                  <input
                    type="checkbox"
                    checked={current.events.includes(name)}
                    onChange={e =>
                      setDraft({
                        ...current,
                        events: e.target.checked
                          ? [...current.events, name]
                          : current.events.filter(event => event !== name),
                      })
                    }
                  />{' '}
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.alertActionsRow}>
            <button
              className={styles.outline}
              type="button"
              disabled={!draft || loading}
              onClick={handleSavePrefs}
            >
              <Bell size={15} /> บันทึกการแจ้งเตือน
            </button>
            {canSendNow && (
              <button
                className={styles.tgSendBtn}
                type="button"
                disabled={sendingTg}
                onClick={handleSendTelegramNow}
              >
                <Send size={14} /> {sendingTg ? 'กำลังส่ง…' : `ส่งแผน ${activeProduct} เข้า Telegram`}
              </button>
            )}
          </div>

          {/* Custom Price Alert Builder */}
          <form className={styles.priceAlertForm} onSubmit={handleAddPriceAlert}>
            <div className={styles.priceAlertTitle}>ตั้งเตือนราคาเอง (แจ้งเว็บ + Telegram)</div>
            <div className={styles.priceAlertGrid}>
              <div className={styles.priceAlertRow}>
                <select value={paRoot} onChange={e => setPaRoot(e.target.value)} aria-label="สินค้า TFEX">
                  {alertRoots.map(r => (
                    <option key={r.key} value={r.key}>{r.key} · {r.label}</option>
                  ))}
                </select>
                <select value={paDir} onChange={e => setPaDir(e.target.value)} aria-label="เงื่อนไขราคา">
                  <option value="ABOVE">ราคา ≥</option>
                  <option value="BELOW">ราคา ≤</option>
                </select>
              </div>
              <div className={styles.priceAlertRowAction}>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder={Number.isFinite(currentPrice) && paRoot === activeProduct ? `เช่น ${currentPrice}` : 'กรอกราคาเป้าหมาย'}
                  value={paPrice}
                  onChange={e => setPaPrice(e.target.value)}
                  aria-label="ราคาเป้าหมาย"
                />
                <button type="submit" className={styles.priceAlertAddBtn} disabled={paBusy || !paPrice}>
                  <Plus size={14} /> เพิ่ม
                </button>
              </div>
            </div>
            {priceAlerts.length > 0 && (
              <ul className={styles.priceAlertList}>
                {priceAlerts.map(item => (
                  <li key={item.id} data-status={item.status}>
                    <span>
                      <b>{item.symbol}</b> {item.direction === 'ABOVE' ? '≥' : '≤'}{' '}
                      <code>{fmt(item.targetPrice)}</code>
                      {item.status === 'TRIGGERED' && <em className={styles.triggeredTag}>ถึงเป้าแล้ว</em>}
                    </span>
                    <button
                      type="button"
                      className={styles.priceAlertDel}
                      title="ลบการแจ้งเตือนนี้"
                      onClick={async () => {
                        await deletePriceAlert?.(item.id);
                        setState('ลบรายการเตือนราคาแล้ว');
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </form>
        </>
      )}

      {(state || sendState || error) && (
        <p className={styles.small} role="status">{sendState || state || error}</p>
      )}

      <p className={styles.scheduleNote}>
        รอบส่งอัตโนมัติ Telegram: เช้า 09:30 (S50/GO) · บ่าย 14:05 (S50/USD) · ค่ำ 18:45 (GO/SVF) + แจ้งเมื่อแตะโซนสำคัญ
      </p>

      <ul className={styles.alerts}>
        {eventRows.map(event => (
          <li key={event.id}>
            <div className={styles.alertEventTop}>
              <b>{event.title || `${event.symbol} · ${alertEvents[event.kind] || event.kind}`}</b>
              {event.telegramSent && <span className={styles.tgSentTag}>✓ Telegram</span>}
            </div>
            {event.detail && <p className={styles.alertEventDetail}>{event.detail}</p>}
            <span>{stamp(event.at)}</span>
          </li>
        ))}
      </ul>
      {!eventRows.length && (
        <p className={styles.emptyState}>
          {loading ? 'กำลังโหลดประวัติแจ้งเตือน…' : 'ยังไม่มีเหตุการณ์แจ้งเตือนใน 7 วันล่าสุด — ระบบเฝ้าโซนและรอบส่ง Telegram อัตโนมัติทำงานอยู่'}
        </p>
      )}
    </section>
  );
}

export function BacktestPanel({ demo, report, entitled, login, error }) {
  const metrics = report?.metrics;
  return <section id="tfex-backtest" className={styles.panel}>
    <ModuleTitle demo={demo}>ผลทดสอบย้อนหลัง</ModuleTitle>
    {metrics ? <><p className={styles.small}>{report.symbol} · {stamp(report.from)} – {stamp(report.to)}</p>
      <dl className={styles.report}>{[
        ['จำนวนตัวอย่าง', metrics.sampleSize], ['Win rate', (metrics.winRate * 100).toFixed(1) + '%'],
        ['Expectancy ต่อสัญญา', money(metrics.expectancy)], ['Profit factor', metrics.profitFactor?.toFixed(2) ?? '—'],
        ['Max drawdown', money(metrics.maxDrawdown)], ['กำไรขาดทุนสุทธิ', money(metrics.netPnl)],
      ].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <p className={styles.small}>Walk-forward นอกช่วงฝึก · แหล่งข้อมูล {report.source} · ต้นทุน {report.costs}</p></>
      : <p className={styles.emptyState}>{error ?? 'ยังไม่มีผล Walk-forward จากข้อมูลและต้นทุนที่ตรวจสอบแล้ว'}</p>}
    {!demo && !entitled && <a className={styles.textLink} href={login}>ตรวจสิทธิ์ PRO</a>}
  </section>;
}
