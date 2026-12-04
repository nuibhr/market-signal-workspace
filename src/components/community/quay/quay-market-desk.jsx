'use client';
import {useCallback,useEffect,useState} from 'react';
import {ChartCandlestick,ExternalLink,Medal,NotebookPen,Volume2} from 'lucide-react';
import {marketMilestone,validateMarketPlan} from '../../../community/quay/market-exercise.mjs';
import {useMonitor} from '../../monitor/monitor-provider.jsx';
import s from './quay.module.css';

const endpoint='/api/community/quay/market';
const number=(value,digits=2)=>value==null?'—':Number(value).toLocaleString('th-TH',{maximumFractionDigits:digits});
const errors={
  CHOOSE_TWO:'เลือกหุ้นสองตัว แล้วเลือกหนึ่งตัวที่จะเขียนแผน',
  INVALID_PLAN:'กรอกตัวเลขให้ครบและมากกว่าศูนย์',
  INVALID_LEVELS:'วางจุดตัดขาดทุนต่ำกว่าราคาเข้า เป้าสูงกว่าราคาเข้า และเสี่ยงไม่เกิน 5%',
  EXPLAIN_CHOICE:'อธิบายเหตุผลและเงื่อนไขเข้า 12–240 ตัวอักษร',
  INSUFFICIENT_LOT:'ทุนและงบเสี่ยงยังรองรับไม่ถึง 100 หุ้น ลองปรับแผน',
  BOARD_CHANGED:'รอบสแกนเปลี่ยนแล้ว เปิดกระดานใหม่ก่อนส่งแผน',
  VISIT_MARKET_BOARD:'เดินไปใกล้กระดานสแกนก่อน',
  MARKET_ENTITLEMENT_REQUIRED:'เข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์ดูผลสแกนหุ้นไทย',
};
const emptyDraft={capital:'100000',riskPercent:'1',entry:'',stop:'',target:'',reason:''};

export default function QuayMarketDesk({onCareer}){
  const monitor=useMonitor();
  const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [pair,setPair]=useState([]),[symbol,setSymbol]=useState(''),[draft,setDraft]=useState(emptyDraft);
  const update=useCallback(async signal=>{
    setError('');
    try{
      const response=await fetch(endpoint,{signal,cache:'no-store'});
      const json=await response.json();
      if(!response.ok) throw Error(json.error);
      if(!signal?.aborted)setData(json);
    }catch(cause){if(!signal?.aborted)setError(errors[cause.message]||'เปิดกระดานไม่ได้ ลองใหม่อีกครั้ง');}
  },[]);
  useEffect(()=>{const controller=new AbortController();void update(controller.signal);return()=>controller.abort();},[update]);
  const today=data?.journal?.find(row=>row.day===data.day);
  const board=data?.board,rows=board?.rows||[];
  const comparison=rows.filter(row=>pair.includes(row.symbol));
  const payload={...draft,pair,symbol,board:board?.id};
  for(const key of ['capital','riskPercent','entry','stop','target'])payload[key]=Number(draft[key]);
  const check=validateMarketPlan(payload,rows);
  function toggle(ticker){
    if(pair.includes(ticker)){
      setPair(pair.filter(item=>item!==ticker));
      if(symbol===ticker)setSymbol('');
    }else if(pair.length<2)setPair([...pair,ticker]);
  }
  function choose(ticker){
    setSymbol(ticker);
    if(symbol!==ticker)setDraft(previous=>({...previous,entry:'',stop:'',target:''}));
  }
  async function submit(event){
    event.preventDefault();
    if(check.error||busy){setError(errors[check.error]||'กำลังบันทึก');return;}
    setBusy(true);setError('');
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      setData(current=>({...current,...result}));
    }catch(cause){setError(errors[cause.message]||'บันทึกแผนไม่ได้ ลองอีกครั้ง');}
    finally{setBusy(false);}
  }
  function speak(){
    const leading=rows.slice(0,3).map(row=>row.symbol+' ปิด '+number(row.price)+' บาท เปลี่ยนแปลง '+number(row.changePct)+' เปอร์เซ็นต์');
    monitor?.speak?.('รายงานกระดานหุ้นไทย จากราคาปิด '+new Date(board.asOf).toLocaleDateString('th-TH')+' '+leading.join(' · '),undefined,()=>true,'city-market:'+board.id);
  }
  return <div className={s.panelBody}>
    <div className={s.sectionIntro}><button className={s.secondary} onClick={onCareer}>สถาบันอาชีพ</button><a className={s.scanLink} href="/thai"><ExternalLink size={15}/> เปิดหน้าสแกน</a></div>
    <p className={s.questWhy}><strong>ทำไมต้องเทียบหุ้น 2 ตัว:</strong> จับคู่เทียบราคาและวอลุ่มจริงเพื่อคัดตัวที่ชัดกว่าก่อนลงเงิน · <strong>รางวัลเมื่อส่งแผน:</strong> +100 แต้มตลาด (อัปร่างคู่หูและโอนเป็น XP สายอาชีพ) + 25 เหรียญรวม</p>
    {!data&&!error&&<p role="status">กำลังเปิดกระดานสแกน…</p>}
    {error&&<p role="alert" className={s.paperNote}>{error}{!data&&<button className={s.textButton} onClick={()=>update()}>ลองอีกครั้ง</button>}</p>}
    {data?.status==='LOCKED'&&<div className={s.empty}><ChartCandlestick/><p>ใช้บัญชี LINE ที่มีสิทธิ์ดูสแกนหุ้นไทยเพื่อเทียบหุ้นและส่งแผนของคุณ</p><a className={s.primary} href="/api/auth/line/start?returnTo=%2Fcommunity">เข้าสู่ระบบ LINE</a></div>}
    {data?.status==='UNAVAILABLE'&&<div className={s.empty}><ChartCandlestick/><p>ยังไม่มีข้อมูลจากรอบเดียวกันอย่างน้อยสองหุ้นที่บัญชีนี้มีสิทธิ์ดู</p><button className={s.secondary} onClick={()=>update()}>ตรวจรอบใหม่</button></div>}
    {data&&<div className={s.marketProgress}><Medal size={19}/><strong>{marketMilestone(data.progress.points).title}</strong><span>{data.progress.points} แต้ม</span></div>}
    {today&&<section className={s.detail} aria-label="แผนที่ส่งแล้ว"><p className={s.success}>วันนี้ส่งแผนแล้ว · +{today.points} แต้มตลาด{data.coinsEarned?' · +'+data.coinsEarned+' เหรียญรวม':''}</p>
      <h3>{today.plan.symbol} · เทียบ {today.plan.pair.join(' กับ ')}</h3>
      <p>เข้า {number(today.plan.entry)} · คัท {number(today.plan.stop)} · เป้า {number(today.plan.target)} · {today.plan.rr} · {number(today.plan.units,0)} หุ้น</p>
      <p>{today.plan.reason}</p><a className={s.scanLink} href={'/thai?symbol='+encodeURIComponent(today.plan.symbol)+'#chart-panel'}>ดูกราฟ {today.plan.symbol} <ExternalLink size={15}/></a>
    </section>}
    {board&&!today&&<>
      <section className={s.marketBoard}>
        <span className={s.kicker}>{board.mode==='archive'?'ผลสแกนย้อนหลังจากตลาดจริง':'ผลสแกนรอบล่าสุด'} · EOD</span>
        <h3>{data.task.title}</h3><p>{data.task.prompt}</p>
        <div className={s.marketRound}><time dateTime={board.asOf}>ราคาปิด {new Date(board.asOf).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'})}</time>
          <button className={s.secondary} onClick={speak}><Volume2 size={17}/> ฟังผลสแกน</button></div>
        <div className={s.stockChoices} aria-label="เลือกหุ้นสองตัว">{rows.map(row=><button data-market-symbol={row.symbol} key={row.symbol} aria-pressed={pair.includes(row.symbol)}
          disabled={pair.length===2&&!pair.includes(row.symbol)} onClick={()=>toggle(row.symbol)}><strong>{row.symbol}</strong><span>{number(row.price)} บาท</span></button>)}</div>
      </section>
      {!!comparison.length&&<div className={s.comparison}>{comparison.map(row=><article key={row.symbol}>
        <h3>{row.symbol}</h3><dl><div><dt>ราคาปิด</dt><dd>{number(row.price)}</dd></div><div><dt>เทียบวันก่อน</dt><dd>{number(row.changePct)}%</dd></div>
          <div><dt>วอลุ่ม / เฉลี่ย 20 วัน</dt><dd>{number(row.relativeVolume)}×</dd></div></dl><small>{row.source==='settrade'?'Settrade':'Yahoo Finance'}</small>
        {comparison.length===2&&<button aria-pressed={symbol===row.symbol} className={s.secondary} onClick={()=>choose(row.symbol)}>วางแผน {row.symbol}</button>}
      </article>)}</div>}
      {symbol&&<form className={s.detail} onSubmit={submit} aria-label="สมุดแผนส่วนตัว">
        <h3>แผนของคุณ · {symbol}</h3><div className={s.planFields}>{[['capital','ทุนจำลอง (บาท)'],['riskPercent','งบเสี่ยง (%)'],['entry','ราคาเข้า'],['stop','จุดตัดขาดทุน'],['target','ราคาเป้าหมาย']].map(([key,label])=>
          <label className={s.label} key={key}>{label}<input required type="number" step=".01" min=".01" inputMode="decimal" value={draft[key]} onChange={e=>setDraft(old=>({...old,[key]:e.target.value}))}/></label>)}</div>
        <label className={s.label}>เหตุผลและเงื่อนไขเข้าของคุณ<textarea required minLength={12} maxLength={240} value={draft.reason} onChange={e=>setDraft(old=>({...old,reason:e.target.value}))}/></label>
        {check.plan&&<p role="status">{number(check.plan.units,0)} หุ้น · ขาดทุนตามแผน {number(check.plan.expectedLoss)} บาท · RR {check.plan.rr}</p>}
        <button className={s.primary} disabled={busy}><NotebookPen size={18}/> บันทึกแผนและส่งภารกิจ</button>
      </form>}
    </>}
    {!!data?.journal?.length&&<details className={s.detail}><summary>สมุดภารกิจล่าสุด</summary>
      {data.journal.map(row=><p key={row.day}>{row.day} · {row.plan.symbol} · {row.points} แต้ม</p>)}</details>}
  </div>;
}
