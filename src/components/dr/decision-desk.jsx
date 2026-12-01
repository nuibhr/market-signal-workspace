'use client';
import {readApiJson} from '../../security/api-response.mjs';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import {DISCOVERY_INTERVAL_MS} from '../../signals/cadence.mjs';
import {useEffect,useState} from 'react';
import {useMonitor} from '../monitor/monitor-provider.jsx';
import {sizeReferencePlan,defaultDecisionLot} from '../../signals/decision-brief.mjs';
import {pollAfterCompletion} from '../../monitor/poll.mjs';
import styles from './decision-desk.module.css';
const n=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d}):'—';
const at=v=>v?new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
const MODE={breakout:'ทะลุกรอบ',pullback:'ย่อแล้วฟื้น'};
export function DecisionPlan({row,capital,riskBudget,lotSize,onCapital,onRisk,onLot}){
  const p=row.plan,sizing=sizeReferencePlan(p,{capital:Number(capital),riskBudget:Number(riskBudget),lotSize:Number(lotSize)});
  return <article className={styles.plan} aria-label={`แผนอ้างอิง ${row.symbol}`}>
    <div className={styles.planHeading}><div><span>SWING STANDARD · {MODE[row.mode]}</span><h3 className={styles.assetIdentity}><InstrumentLogo asset={row}/>{row.symbol}</h3><p>{row.name}</p></div><strong>{row.category==='ready'?'ผ่านสแกน · รอประกาศไม้':'รอเงื่อนไขครบ'}</strong></div>
    <p className={styles.timestamp}>ราคาแท่งปิด 4H {n(row.price,4)} บาท · {at(row.priceAt)} · ตรวจ {at(row.checkedAt)}</p>
    <ul className={styles.checks}>{row.checks.map(c=><li key={c.label} data-passed={c.passed}>{c.passed?'✓':'○'} {c.label}</li>)}</ul>
    <div className={styles.levels}>{[['ระดับเข้าแผน',p.entry],['Stop โครงสร้าง',p.stopLoss],['TP1 · ขาย 50%',p.minimumTarget]].map(([label,value])=><div key={label}><span>{label}</span><strong>{n(value,4)}</strong></div>)}</div>
    <p className={styles.condition}>{row.mode==='breakout'?`รอ 4H ปิดเหนือ ${n(row.trigger?.breakout,4)}`:`รอย่อหา EMA20 ${n(row.trigger?.pullback,4)} และแท่ง 4H ปิดกลับ`} · RVOL ตอนตรวจ {n(row.relativeVolume)}×</p>
    <p>ระดับและขนาดไม้ข้างล่างคำนวณจากราคาแผนตอนสแกน ยังไม่ใช่การยืนยันเข้า เมื่อเงื่อนไขครบ ระบบคำนวณแผนใหม่ก่อนประกาศ Entry</p>
    <p>Stop ห่าง {n(p.stopPercent)}% · TP1 2R สุทธิหลังต้นทุนสมมติ · ที่เหลือ 50% ตาม Stop คุ้มทุนและ trailing</p>
    <div className={styles.budget}><label>เงินที่จัดสรร (บาท)<input aria-label="เงินที่จัดสรร" type="number" min="1" step="100" value={capital} onChange={e=>onCapital(e.target.value)}/></label><label>ยอมเสี่ยงต่อไม้ (บาท)<input aria-label="งบเสี่ยงต่อไม้" type="number" min="1" step="50" value={riskBudget} onChange={e=>onRisk(e.target.value)}/></label><label>หน่วยต่อชุด (ปรับได้)<input aria-label="จำนวนหน่วยต่อชุด" type="number" min="1" step="1" value={lotSize} onChange={e=>onLot(e.target.value)}/></label></div>
    {row.market==='dr'&&<div className={styles.drAdvantage}><span>💡 สิทธิประโยชน์ DR: ซื้อขายขั้นต่ำเพียง 1 หน่วย (ไม่ต้องรอ 100 หุ้น) เริ่มต้นด้วยเงินหลักสิบถึงหลักร้อยบาท กระจายความเสี่ยงในหุ้นระดับโลก (Global Megatrends) ได้ตามงบเสี่ยงที่แท้จริง</span></div>}
    <div className={styles.sizing} aria-live="polite">{sizing?.quantity>0?<><strong>{n(sizing.quantity,0)} {row.market==='dr'?'หน่วย':'หุ้น'}</strong><span>ใช้เงินประมาณ {n(sizing.estimatedCapital)} บาท · เสี่ยงตามแผน {n(sizing.estimatedRisk)} บาท</span><small>แบ่ง TP1 {n(sizing.tp1Quantity,0)} / ตามเทรนด์ {n(sizing.runnerQuantity,0)} · คิดทีละ 2 ชุดเพื่อแบ่งครึ่ง</small></>:<span>{sizing?'งบยังไม่พอสำหรับ 2 ชุดที่แบ่งขายได้ ลองปรับเงินจัดสรร งบเสี่ยง หรือขนาดชุด':'ใส่เงินจัดสรรและงบเสี่ยงที่มากกว่า 0 โดยงบเสี่ยงไม่เกินเงินจัดสรร'}</span>}</div>
    <details className={styles.costs}><summary>ต้นทุนและกฎของแผนนี้</summary><p>คอม {n(p.friction?.assumptions?.commissionPercent,4)}% · ค่าธรรมเนียมตลาด {n(p.friction?.assumptions?.marketFeePercent,4)}% · VAT บนคอม {n(p.friction?.assumptions?.commissionVatPercent)}% · Slippage {n(p.friction?.assumptions?.slippagePercent,4)}% ต่อข้าง</p><p>ขนาดชุดเริ่มต้น DR 1 หน่วย / หุ้นไทย 100 หุ้น ปรับได้ตามเงื่อนไขหลักทรัพย์ · ความเสี่ยงเป็นประมาณการ Gap และต้นทุนจริงอาจทำให้เสียมากกว่างบ</p></details>
  </article>;
}
export default function DecisionDesk({initialMarket='thai',fixedMarket=false,favorites:initialFavorites=[],favoritesByMarket={},onToggleFavorite,onSelect,onResults,signalAccess=null}){
  const monitor=useMonitor(),[market,setMarket]=useState(initialMarket),[savedOnly,setSavedOnly]=useState(false),[query,setQuery]=useState(''),[selected,setSelected]=useState(null);
  const favorites=favoritesByMarket[market]??initialFavorites;
  const [capital,setCapital]=useState('20000'),[riskBudget,setRiskBudget]=useState('500'),[lotSize,setLotSize]=useState(()=>String(defaultDecisionLot(initialMarket))),[filtered,setFiltered]=useState(null),[failure,setFailure]=useState(''),[busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const favoriteKey=[...favorites].sort().join(','),custom=Boolean(query.trim()||savedOnly);
  useEffect(()=>{setMarket(initialMarket);setSelected(null);},[initialMarket]);
  useEffect(()=>{setLotSize(String(defaultDecisionLot(market)));},[market]);
  useEffect(()=>{
    if(!custom||signalAccess===false)return;
    const controller=new AbortController();setFiltered(null);setFailure('');setBusy(true);let stop;
    const timer=setTimeout(()=>{const params=new URLSearchParams({market,q:query.trim(),overview:'0'});if(savedOnly)params.set('favorites',favoriteKey);
      stop=pollAfterCompletion(async()=>{try{const response=await fetch(`/api/signals?${params}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});const value=await readApiJson(response);if(!response.ok)throw Error(response.status===403?'เข้าสู่ระบบสมาชิกเพื่ออ่านแผน':'ยังอ่านแผนไม่ได้ กำลังรอลองใหม่');if(!controller.signal.aborted){setFiltered(value);setFailure('');}}catch(e){if(!controller.signal.aborted){setFiltered(null);setFailure(e.message);}}finally{if(!controller.signal.aborted)setBusy(false);}},{intervalMs:DISCOVERY_INTERVAL_MS});
    },300);
    return()=>{clearTimeout(timer);stop?.();controller.abort();};
  },[market,query,savedOnly,favoriteKey,custom,signalAccess,revision]);
  const sourceError=custom?failure:monitor?.errors?.[`swing-${market}`];
  const feed=sourceError?null:custom?filtered:monitor?.swingSnapshots?.[market],brief=feed?.decisionBrief;
  const shortlist=brief?.items??[],chosen=shortlist.find(r=>`${r.symbol}:${r.mode}`===selected)||shortlist[0];
  const tracked=chosen&&feed?.signals?.find(s=>s.symbol===chosen.symbol&&s.mode===chosen.mode);
  useEffect(()=>{setSelected(null);},[market,query,savedOnly]);
  if(signalAccess===false||(signalAccess!==true&&(monitor?.errors?.[market]==='SIGN_IN_REQUIRED'||monitor?.snapshots?.[market]?.signalAccess===false)))return <section className={styles.desk} aria-label="แผนเฝ้าวันนี้"><h2>แผนเฝ้าวันนี้ · หุ้นไทยและ DR</h2><p>คัดแผน Swing พร้อมเหตุผลที่ต้องรอ คำนวณขนาดไม้ตามงบเสี่ยง และตรวจผลงาน Backtest 2R</p><a href="/account">เข้าสู่ระบบ / ตรวจสิทธิสมาชิกเพื่อเปิดแผน ↗</a></section>;
  return <section className={styles.desk} aria-label="แผนเฝ้าวันนี้">
    <header className={styles.heading}><div><span>วางแผนก่อนลงทุน</span><h2>วันนี้เฝ้าตัวไหน รออะไร เสี่ยงเท่าไร</h2><p>หุ้นไทยและ DR ใช้กฎ Swing รายวัน/4H เดียวกัน · แผนสแกนยังต้องรอการยืนยันเงื่อนไข</p></div><div className={styles.actions}><button type="button" disabled={busy} onClick={()=>{setRevision(v=>v+1);monitor?.refresh();}}>โหลดแผนล่าสุด</button><button type="button" onClick={()=>onResults?.(market)}>ดู Backtest &amp; ผลงาน 2R ↗</button></div></header>
    <p className={styles.caption}>ประเมินจากแท่งปิดรายวัน / 4H ตามรอบตลาด · คำนวณขนาดไม้ตามงบเสี่ยงของคุณเอง · ปุ่มโหลดแผนอ่านผลล่าสุดที่เซิร์ฟเวอร์มี</p>
    <div className={styles.controls}><label>ตลาด<select aria-label="ตลาดของแผนวันนี้" value={market} onChange={e=>setMarket(e.target.value)}>{(!fixedMarket||initialMarket==='thai')&&<option value="thai">หุ้นไทย</option>}{(!fixedMarket||initialMarket==='dr')&&<option value="dr">DR</option>}</select></label><label className={styles.search}>ค้นหาหุ้น / DR<input aria-label="ค้นหาแผนวันนี้" placeholder="เช่น PTT, AAPL80" value={query} onChange={e=>setQuery(e.target.value)}/></label><button type="button" aria-pressed={savedOnly} onClick={()=>setSavedOnly(v=>!v)}>★ {savedOnly?'หุ้นโปรดเท่านั้น':'ดูหุ้นโปรด'}</button></div>
    <div className={styles.counts}>{[['ผ่านสแกน','ready'],['รอจังหวะ','waiting'],['พักความเสี่ยง / เทรนด์','avoid'],['ข้อมูลไม่พร้อม','unavailable']].map(([label,key])=><div key={key}><span>{label}</span><strong>{brief?n(brief.counts[key],0):'—'}</strong></div>)}</div>
    <p className={styles.caption}>นับหุ้นไม่ซ้ำ {brief?.totalSymbols??'—'} ตัวในตัวกรอง · เลือกแผนที่ผ่านเงื่อนไขมากกว่าของ Breakout/Pullback · เด่นสูงสุด 5 ตัว · ไม่ใช่โอกาสชนะ</p>
    {sourceError?<p role="status" className={styles.empty}>ยังอ่านข้อมูลแผนไม่ได้ <a href="/account">ตรวจสิทธิสมาชิก ↗</a></p>:!brief?<p role="status" className={styles.empty}>{busy?'กำลังค้นหาแผน…':'กำลังอ่านผลสแกนจากเซิร์ฟเวอร์…'}</p>:!chosen?<div className={styles.empty}><strong>ยังไม่มีแผนที่เหมาะให้เฝ้าในตัวกรองนี้</strong><p>รอแนวโน้มและแผนความเสี่ยงผ่านก่อน ระบบไม่เติมตัวอย่างหุ้นแทนข้อมูล</p></div>:<div className={styles.layout}><div className={styles.shortlist} aria-label="แผนเฝ้าสูงสุด 5 ตัว">{shortlist.map(r=><article key={r.symbol} data-selected={chosen.symbol===r.symbol}><button type="button" aria-pressed={chosen.symbol===r.symbol} onClick={()=>setSelected(`${r.symbol}:${r.mode}`)}><span className={styles.assetIdentity}><InstrumentLogo asset={{market,symbol:r.symbol}}/><span>{r.symbol} <small>{MODE[r.mode]}</small></span></span><strong>{r.category==='ready'?'ผ่านสแกน':'รอยืนยัน'}</strong><small>{r.checks.filter(c=>c.passed).length}/4 เงื่อนไข · Stop {n(r.plan.stopPercent)}%</small></button><button className={styles.save} type="button" aria-label={`${favorites.includes(r.symbol)?'เลิกติดตาม':'ติดตาม'} ${r.symbol}`} aria-pressed={favorites.includes(r.symbol)} onClick={()=>onToggleFavorite?.(r.symbol,market)}>{favorites.includes(r.symbol)?'★ ติดตามแล้ว':'☆ เก็บไว้เฝ้า'}</button></article>)}</div><div><DecisionPlan row={chosen} capital={capital} riskBudget={riskBudget} lotSize={lotSize} onCapital={setCapital} onRisk={setRiskBudget} onLot={setLotSize}/><div className={styles.actions}><button type="button" onClick={()=>onSelect?.({symbol:chosen.symbol,market})}>เปิดกราฟ {chosen.symbol} ↗</button>{tracked?<button type="button" onClick={()=>monitor?.inspectTrade({ledger:'swing',market,tradeId:tracked.id})}>ดูไม้ที่ประกาศแล้ว · {tracked.status} ↗</button>:<button type="button" onClick={()=>onResults?.(market)}>ดู Backtest &amp; คิวติดตาม ↗</button>}</div><p className={styles.caption}>แผนข้างบนมาจากผลสแกนล่าสุด ไม้ที่ประกาศแล้วเก็บระดับเดิมตามรหัสไม้ กดดูไม้เพื่อตรวจระดับและเหตุการณ์ที่ใช้จริง</p></div></div>}
    {brief?.excluded?.length>0&&<details className={styles.excluded}><summary>ทำไมบางตัวยังไม่ควรเฝ้า</summary>{brief.excluded.map(r=><p key={r.symbol}><b>{r.symbol}</b> · {r.reason}</p>)}</details>}
    <p className={styles.marketNote}>{market==='dr'?'DR เพิ่มสิ่งที่ต้องตรวจ: ทิศทางหุ้นแม่ ค่าเงิน เวลาเปิดตลาดหุ้นแม่ และสภาพคล่อง DR · รูปแบบกราฟอย่างเดียวอธิบายความเสี่ยงทั้งหมดไม่ได้':'หุ้นไทยเพิ่มสิ่งที่ต้องตรวจ: ข่าวบริษัท วัน XD งบการเงิน และสภาพคล่อง · รายการนี้คัดเฉพาะเงื่อนไขเทคนิค'}</p>
  </section>;
}
