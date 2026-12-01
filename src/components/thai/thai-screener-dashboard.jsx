'use client';
import Link from 'next/link';
import { playbookHref } from '../../playbook/links.mjs';
import AccessNotice from '../account/access-notice.jsx';
import { lineLoginHref } from '../../membership/return-path.mjs';
import { readPublicScanSample } from '../../market-data/public-scan-client.mjs';
import {readApiJson} from '../../security/api-response.mjs';
import {useEffect,useMemo,useRef,useState} from 'react';
import {pollAfterCompletion} from '../../monitor/poll.mjs';
import {DISCOVERY_INTERVAL_MS} from '../../signals/cadence.mjs';
import {sizeReferencePlan} from '../../signals/decision-brief.mjs';
import {
  createSignalSpeaker,
  buildStockSupportResistanceSpeech,
  buildMorningBriefSpeech,
  buildEveningHomeworkSpeech,
  isEveningHomeworkUnlocked,
  claimScheduledBriefSlot,
  morningBriefPicks,
  stopAllSignalSpeech,
} from '../../auto-pick/speech.mjs';
import { soundPreference, subscribeSoundPreference, SOUND_PREFERENCE_KEY } from '../../monitor/preferences.mjs';
import { formatProLineTradePlan } from '../../market-data/line-share.mjs';
import { THAI_SECTOR_GROUPS, resolveThaiSector } from '../../markets/thai-dr-sectors.mjs';
import { useMonitor } from '../monitor/monitor-provider.jsx';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import StockRadarCard from '../market-command/stock-radar-card.jsx';
import styles from './thai-screener.module.css';

const n=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d}):'—';
const stageNames={1:'Stage 1 · สะสมฐาน',2:'Stage 2 · ขาขึ้น',3:'Stage 3 · เริ่มอ่อน',4:'Stage 4 · ขาลง'};



const presets = [
  ['all', '✨ หุ้นทั้งหมด (SET100)'],
  ['buyzone', '🎯 อยู่ใน Buy Zone พร้อมเข้า'],
  ['smc-bos', '⚡ SMC โครงสร้างขาขึ้น (BOS/CHoCH)'],
  ['smc-zone', '🧲 SMC ย่อโซนรับ (OB / FVG)'],
  ['smc-sweep', '💧 SMC กวาดสภาพคล่อง (Sweep)'],
  ['stage2', '🚀 หุ้นต้นน้ำรอบใหญ่ (Stage 2)'],
  ['breakout', '🔥 หุ้นซิ่งจ่อเบรกไฮ (Breakout)'],
  ['dividend', '💎 หุ้นปลอดภัย ปันผลแกร่ง (3%+)'],
  ['pullback', '📈 ย่อรับแนวรับ (Pullback EMA)'],
];

const PRESET_TIPS = {
  all: 'แสดงภาพรวมหุ้นทั้งหมดในจักรวาล SET100 + mai พร้อมคะแนน Composite Score และแผน Stop กระชับ 1.5R / 2.5R',
  buyzone: '🎯 พร้อมเทรดทันที: คัดเฉพาะหุ้นที่ราคาล่าสุดกำลังย่ออยู่ในโซนรับ Entry และยังไม่หลุด Stop Loss',
  'smc-bos': '⚡ สาย Smart Money: คัดหุ้นที่ปิดแท่งทะลุ Swing High เดิม (BOS) หรือเปลี่ยนเทรนด์เป็นขาขึ้น (CHoCH) ล่าสุด',
  'smc-zone': '🧲 สายดักโซนสถาบัน: คัดหุ้นที่กำลังย่อลงมาทดสอบโซน Bullish Order Block (OB) หรือช่องว่าง Fair Value Gap (FVG)',
  'smc-sweep': '💧 สายจับจุดกลับตัวไว: คัดหุ้นที่ไส้เทียนแทงกวาด Stop Low แล้วดึงปิดกลับยืนเหนือแนวรับเดิมได้ในแท่งเดียว (Liquidity Sweep)',
  breakout: '🔥 สำหรับสายเก็งกำไร 1–3 วัน: คัดหุ้นวอลุ่มเข้าผิดปกติ (RVOL > 1.5×) กราฟสะสมจ่อทะลุแนวต้าน',
  stage2: '🚀 สำหรับสายถือรันเทรนด์ 2–4 สัปดาห์: คัดหุ้นโครงสร้างขาขึ้นเต็มตัว ยืนเหนือ EMA ทุกเส้น และแข็งแกร่งกว่าดัชนี SET',
  dividend: '💎 สำหรับพนักงานประจำ / สายนอนหลับสบาย: คัดหุ้น SET100 พื้นฐานแกร่ง P/E ต่ำ ปันผลสม่ำเสมอ ≥3% ความเสี่ยงต่ำ',
  pullback: '📈 สำหรับสายรอจังหวะได้เปรียบ: หุ้นขาขึ้นที่ย่อตัวลงมาแตะแนวรับ EMA20 หรือ EMA50 จุด Stop Loss แคบ',
};

export function getDoctorAnalysis(row) {
  if (!row) return null;
  const p = row.price;
  const hasPlan = Boolean(row.plan && Number.isFinite(row.plan.entry));
  const support = hasPlan ? row.plan.entry : p ? Number((p * 0.975).toFixed(2)) : null;
  const stop = hasPlan ? row.plan.stopLoss : p ? Number((p * 0.94).toFixed(2)) : null;
  const stopPct = hasPlan ? row.plan.stopPercent : 6.0;
  const target1 = hasPlan ? row.plan.minimumTarget : p ? Number((p * 1.08).toFixed(2)) : null;
  const target1Pct = hasPlan && support > 0 && target1 > 0
    ? Number((((target1 - support) / support) * 100).toFixed(1))
    : hasPlan
      ? Number((row.plan.stopPercent * 2).toFixed(1))
      : 8.0;
  const target2 = hasPlan
    ? Number((row.plan.target2 ?? (row.plan.entry + (row.plan.entry - row.plan.stopLoss) * 3)).toFixed(2))
    : p
      ? Number((p * 1.15).toFixed(2))
      : null;
  const target2Pct = hasPlan && support > 0 && target2 > 0
    ? Number((((target2 - support) / support) * 100).toFixed(1))
    : hasPlan
      ? Number((row.plan.stopPercent * 3).toFixed(1))
      : 15.0;

  let tone = 'neutral', title = '⚪ กำลังประมวลผลข้อมูลทางเทคนิค', advice = 'วางแผนตามกรอบความเสี่ยงมาตรฐาน และกำหนดจุด Stop Loss เสมอ';
  if (row.stage === 2 && row.templatePass) {
    tone = 'green';
    title = '🟢 หุ้นผู้นำขาขึ้นแข็งแกร่ง (Stage 2 Leader)';
    advice = 'โครงสร้างราคาสวย ยืนเหนือเส้นค่าเฉลี่ยทุกเส้น และชนะดัชนี SET พร้อมวิ่งตามกรอบ 2R แนะนำรอจังหวะย่อในโซนรับปลอดภัย ไม่ควรไล่ราคา';
  } else if (row.stage === 2) {
    tone = 'green';
    title = '🟢 หุ้นฟื้นตัวขาขึ้น (Stage 2 Rebound)';
    advice = 'ราคาเริ่มยก Low และกำลังฟื้นตัวทดสอบแนวต้าน ให้เกียรติจุด Stop Loss อย่างเคร่งครัด';
  } else if (row.stage === 1) {
    tone = 'yellow';
    title = '🟡 หุ้นสะสมพลังกรอบล่าง (Stage 1 Accumulation)';
    advice = 'ราคากำลังสร้างฐานในกรอบ ยังไม่มีสัญญาณเบรกเอาท์ แนะนำเฝ้าดู รอแท่งคอนเฟิร์มก่อนใส่ไม้ใหญ่';
  } else if (row.stage === 3) {
    tone = 'orange';
    title = '🟠 ระวังแรงขายตึงตัว (Stage 3 Distribution)';
    advice = 'ราคาเริ่มตึงตัว มีการกระจายของขาย ไม่แนะนำให้ไล่ราคาโซนนี้ เสี่ยงติดดอยระยะสั้น';
  } else if (row.stage === 4) {
    tone = 'red';
    title = '🔴 เตือนภัย! ทรงแนวโน้มขาลง (Stage 4 Downtrend)';
    advice = 'ห้ามถัวเฉลี่ยเด็ดขาด! ราคาอยู่ใต้เส้นค่าเฉลี่ยทุกเส้น เสี่ยงขาดทุนสะสม ควรรอให้เกิดโครงสร้างกลับตัวก่อน';
  }

  return { support, stop, stopPct, target1, target1Pct, target2, target2Pct, tone, title, advice };
}

export function filterThaiRows(rows,{preset='all',query='',savedOnly=false,favorites=[],sector='all',sectorGroup='all',peMax=80,rsiMin=0,rsiMax=100,sort='quality'}={}){
 const result=rows.filter(r=>(preset==='all'||!['stale','unavailable'].includes(r.status))&&(!query||`${r.symbol} ${r.name}`.toLowerCase().includes(query.toLowerCase()))&&(!savedOnly||favorites.includes(r.symbol))&&
  (sector==='all'||(sector==='unknown'?!r.sector:r.sector===sector))&&
  (sectorGroup==='all'||resolveThaiSector(r.symbol,r.sector,r.sectorLabel).id===sectorGroup)&&
  (peMax===80||Number.isFinite(r.pe)&&r.pe<=peMax)&&
  (rsiMin===0&&rsiMax===100||Number.isFinite(r.rsi)&&r.rsi>=rsiMin&&r.rsi<=rsiMax)&&
  (preset==='all'||preset==='buyzone'&&Boolean(r.plan&&Number.isFinite(r.price)&&r.price<=r.plan.entry*1.015&&r.price>=r.plan.stopLoss)||preset==='stage2'&&r.templatePass||preset==='breakout'&&r.volumeBreakout||preset==='pullback'&&r.pullback||preset==='dividend'&&r.pe>0&&r.pe<=15&&r.dividendPercent>=3||preset==='smc-bos'&&Boolean(r.smc?.recentBos||r.smc?.recentChoch)||preset==='smc-zone'&&Boolean(r.smc?.obRetest||r.smc?.fvgRetest)||preset==='smc-sweep'&&Boolean(r.smc?.sweep)));
 const value=r=>sort==='rvol'?r.rvol:sort==='rs'?r.rs?.excessReturnPercent:sort==='change'?r.changePercent:r.score;
 return result.sort((a,b)=>sort==='symbol'?a.symbol.localeCompare(b.symbol):(Number.isFinite(value(b))?value(b):-Infinity)-(Number.isFinite(value(a))?value(a):-Infinity)||a.symbol.localeCompare(b.symbol));
}

export function ThaiScreenerTable({rows,favorites=[],selectedSymbol,onSelect,onToggleFavorite,onSpeakRow,onOpenXray,showMetrics=true}){
 const [copiedSym,setCopiedSym]=useState('');
 const copyLine=r=>{
  const text=formatProLineTradePlan({
   market:'thai',
   symbol:r.symbol,
   name:r.name,
   section:r.section,
   price:r.price,
   changePct:r.changePercent,
   entry:r.plan?.entry,
   stopLoss:r.plan?.stopLoss,
   tp1:r.plan?.minimumTarget,
   tp2:r.plan?.target2,
   stage:r.stage,
   score:r.score,
   rvol:r.rvol,
   smcTags:r.smc?.tags||[],
   criteriaPassed:(r.criteria||[]).filter(c=>c.passed).map(c=>c.label),
  });
  navigator.clipboard?.writeText(text);
  setCopiedSym(r.symbol);
  setTimeout(()=>setCopiedSym(prev=>prev===r.symbol?'':prev),1800);
 };
 return <div className={styles.tableScroll}><table className={`${styles.table} table-zebra table-pin-rows`} data-detailed={showMetrics}><thead><tr><th>หุ้น / กลุ่ม</th><th>ราคาปิด D1 / %Chg</th><th>EMA Template</th><th>Stage / SMC</th>{showMetrics&&<><th>RSI14</th><th>P/E / Div%</th><th>RVOL / RS vs SET</th></>}<th>แผน 2R · Entry / SL / TP1</th><th>กราฟ &amp; แชร์</th></tr></thead><tbody>{rows.map(r=><tr key={r.symbol} data-selected={r.symbol===selectedSymbol}>
  <th><div className={styles.identity}><button type="button" className={styles.star} aria-label={`${favorites.includes(r.symbol)?'เลิกติดตาม':'ติดตาม'} ${r.symbol}`} aria-pressed={favorites.includes(r.symbol)} onClick={()=>onToggleFavorite?.(r.symbol,'thai')}>{favorites.includes(r.symbol)?'★':'☆'}</button><InstrumentLogo asset={{market:'thai',symbol:r.symbol}}/><span><b>{r.symbol}</b><small title={r.sectorLabel??'ยังไม่มีข้อมูลกลุ่ม'}>{r.sector??'—'} · {r.section==='SET100'?'SET100':r.section==='MAI_INITIAL'?'mai':'—'}</small></span></div></th>
  <td><b>{n(r.price)}</b><small data-tone={r.changePercent>0?'up':r.changePercent<0?'down':'neutral'}>{r.changePercent>0?'+':''}{n(r.changePercent)}% · {r.priceDay??'รอข้อมูล'}</small><small>{r.source??'ยังไม่มีแหล่งข้อมูล'}</small></td>
  <td><details className={styles.criteria}><summary><span className={styles.badge} data-tone={r.templatePass?'up':'neutral'}>{r.score===null?'—':`${r.score}/8`}</span></summary><ul>{r.criteria.map(c=><li key={c.id} data-tone={c.passed===true?'up':c.passed===false?'down':'neutral'}>{c.passed===true?'✓':c.passed===false?'×':'—'} {c.label}</li>)}</ul>{!r.criteria.length&&<p>รอประวัติ D1 อย่างน้อย 220 วัน</p>}</details></td>
  <td><span className={styles.badge} data-tone={r.stage===2?'up':r.stage===4?'down':'neutral'}>{r.preview?'ตัวอย่าง':stageNames[r.stage]??'ประวัติไม่ครบ'}</span>{r.smc?.primarySetup&&<small data-tone="up">⚡ {r.smc.primarySetup}</small>}<small>{r.status==='stale'?'ข้อมูลเก่า':r.preview?'ผลสแกนสาธารณะ':r.status==='partial'?'รอ RS / ประวัติ 52 สัปดาห์':r.status==='unavailable'?'รอตรวจข้อมูล':r.templatePass?'ผ่านคัดกรอง · ยังไม่ใช่ Entry':'แผนเฝ้า · รอเงื่อนไข'}</small></td>
  {showMetrics&&<><td>{n(r.rsi,1)}</td><td>{n(r.pe)}<small>Div {n(r.dividendPercent)}%</small></td>
  <td><b>{n(r.rvol)}×</b><small data-tone={r.rs?.outperforming?'up':'neutral'}>RS {r.rs?.excessReturnPercent>0?'+':''}{n(r.rs?.excessReturnPercent)}%</small></td></>}
  <td>{r.plan?<><b>{n(r.plan.entry)} / {n(r.plan.stopLoss)} / {n(r.plan.minimumTarget)}</b><small>{r.planFrame} · SL -{n(r.plan.stopPercent)}% · เป้า {r.plan.targetR1??1.5}R{r.plan.waitPullback?' · รอย่อเข้าโซน':''}</small></>:<small>{r.preview?'แผนเต็มตามสิทธิ์สมาชิก':'ยังไม่มีแผนผ่าน Stop ≤5%'}</small>}</td>
  <td><div style={{display:'flex',gap:'6px',alignItems:'center',flexWrap:'wrap'}}><button type="button" className={styles.chartButton} onClick={()=>onSelect?.(r.symbol)} aria-label={`ดูกราฟ ${r.symbol}`}>ดูกราฟ ↗</button>{onOpenXray&&<button type="button" className={styles.chartButton} onClick={()=>onOpenXray(r)} aria-label={`X-Ray ${r.symbol}`} title={`เจาะลึก X-Ray ${r.symbol}`}>🩺</button>}{r.plan&&<button type="button" className={styles.chartButton} onClick={()=>copyLine(r)} aria-label={`Copy แผน ${r.symbol} ส่งกลุ่ม LINE`} title="Copy แผนเทรดส่งกลุ่ม LINE">{copiedSym===r.symbol?'✓ LINE':'📲 LINE'}</button>}{onSpeakRow&&r.plan&&<button type="button" className={styles.chartButton} onClick={()=>onSpeakRow(r)} aria-label={`ฟังแผนแนวรับแนวต้าน ${r.symbol}`} title={`ฟังเสียงแนวรับ-แนวต้าน ${r.symbol}`}>🔊</button>}</div></td>
 </tr>)}</tbody></table></div>;
}

export default function ThaiScreenerDashboard({apiUrl='/api/thai-screener',ownerPreview=false,signalAccess=null,authenticated=false,voiceAccess=null,telegramVipAccess=null,favorites=[],onToggleFavorite,onSelect,selectedSymbol,favoritesRequest=0,onOpenStyleScanner,onResults,onOpenHeatmap=null,compact=false,visible=true,onRowsLoaded=null,onOpenXray=null,onSendToSizing=null}){
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0),[fetchCycle,setFetchCycle]=useState(0);
 const [preset,setPreset]=useState('all'),[query,setQuery]=useState(''),[savedOnly,setSavedOnly]=useState(false),[sector,setSector]=useState('all'),[sectorGroup,setSectorGroup]=useState('all'),[batchOffset,setBatchOffset]=useState(0),[peMax,setPeMax]=useState(80),[rsiMin,setRsiMin]=useState(0),[rsiMax,setRsiMax]=useState(100),[sort,setSort]=useState('quality'),[page,setPage]=useState(1);
 const [viewMode,setViewMode]=useState('cards'); // 'cards' | 'table'
 const [liveQuoteMap,setLiveQuoteMap]=useState({});
 const [showMetrics,setShowMetrics]=useState(!compact);
 const [capital,setCapital]=useState('20000'),[risk,setRisk]=useState('500');

 /* ─── Instant Stock Doctor State ─── */
 const [doctorInput,setDoctorInput]=useState('DELTA');
 const [doctorResult,setDoctorResult]=useState(null);
 const [doctorBusy,setDoctorBusy]=useState(false);
 const [doctorUsed,setDoctorUsed]=useState(0);
 const [quotaExceeded,setQuotaExceeded]=useState(false);

 /* ─── Thai Retail Trader 3 Daily Rounds (09:30 / 13:30 / 17:30) & Voice Briefing State ─── */
 const [retailTab,setRetailTab]=useState(()=>{
  const bkkNow=new Date(Date.now()+7*3600*1000);
  const mins=bkkNow.getUTCHours()*60+bkkNow.getUTCMinutes();
  if(mins>=16*60+30||mins<6*60)return 'evening';
  return 'morning';
 });
 const monitor=useMonitor();
 const [voiceEnabled,setVoiceEnabled]=useState(true);
 const [speechState,setSpeechState]=useState('idle');
 const [lastSpokenText,setLastSpokenText]=useState('');
 const [toastData,setToastData]=useState(null);
 const [fullBacktest,setFullBacktest]=useState(null);
 const speakerRef=useRef(null);
 const autoAnnouncedRef=useRef(false);

 useEffect(()=>{
  if(toastData){
   const timer=setTimeout(()=>setToastData(null),4000);
   return ()=>clearTimeout(timer);
  }
 },[toastData]);

 useEffect(()=>{
  if(!visible){
   speakerRef.current?.stop();
  }
 },[visible]);

 useEffect(()=>{
  if(typeof window==='undefined')return undefined;
  let storage;try{storage=window.localStorage;}catch(_e){}
  const pref=soundPreference(storage);
  setVoiceEnabled(pref);
  speakerRef.current=createSignalSpeaker(window,state=>{
   setSpeechState(state);
  });
  const unsubscribe=subscribeSoundPreference(next=>{
   setVoiceEnabled(next);
   if(!next){
    speakerRef.current?.stop();
    stopAllSignalSpeech(window);
   }
  });
  const onFirstInteraction=()=>{
   speakerRef.current?.unlock?.();
  };
  document.addEventListener('pointerdown',onFirstInteraction,{once:true,passive:true});
  return()=>{
   unsubscribe();
   document.removeEventListener('pointerdown',onFirstInteraction);
   speakerRef.current?.stop();
  };
 },[]);

 useEffect(()=>{
  if(monitor&&typeof monitor.enabled==='boolean'){
   setVoiceEnabled(monitor.enabled);
   if(!monitor.enabled){
    speakerRef.current?.stop();
    stopAllSignalSpeech(window);
   }
  }
 },[monitor?.enabled]);

 function speakText(text){
  if(voiceAccess===false){
   setToastData({
    title:'🔒 เสียงพากย์สดสำหรับสมาชิกแพ็กเกจ BASIC ฿159+ / ทดลอง 7 วัน',
    desc:'เข้าสู่ระบบ LINE เพื่อเปิดสิทธิ์เสียงแจ้งเตือนน้องนักออม AI (/account#membership-plans)',
   });
   return;
  }
  let storage;try{storage=window.localStorage;}catch(_e){}
  const isSoundOn=monitor?monitor.enabled:(voiceEnabled&&soundPreference(storage));
  if(!text||!speakerRef.current||!isSoundOn){
   if(!isSoundOn&&text){
    setToastData({
     title:'🔇 ปิดเสียงแจ้งเตือนอยู่',
     desc:'หากต้องการฟังเสียง กรุณากดเปิดเสียงที่มุมบนขวา ↗ ก่อนนะคะ',
    });
   }
   return;
  }
  setLastSpokenText(text);
  speakerRef.current.unlock?.();
  speakerRef.current.play(text);
 }

 useEffect(()=>{
  if(typeof window!=='undefined'){
   try{
    const today=new Date().toISOString().slice(0,10);
    const stored=Number(localStorage.getItem(`doctor_quota_${today}`)||0);
    setDoctorUsed(stored);
   }catch(_e){}
  }
 },[]);

 useEffect(()=>{if(favoritesRequest){setSavedOnly(true);setPreset('all');setBatchOffset(0);}},[favoritesRequest]);
 useEffect(()=>{setBatchOffset(0);},[preset,sectorGroup]);
 useEffect(()=>{
  if(signalAccess!==true){setData(null);setError('');setBusy(false);return;}
  if(!visible&&data){setBusy(false);return;}
  if(!data){setData(null);setError('');}
  const controller=new AbortController();
  const isStrategyApi=apiUrl==='/api/thai-screener'&&!ownerPreview;
  const requestUrl=isStrategyApi?`${apiUrl}?preset=${encodeURIComponent(preset)}&sectorGroup=${encodeURIComponent(sectorGroup)}&offset=${batchOffset}`:apiUrl;
  const stop=pollAfterCompletion(async()=>{setBusy(true);try{const r=await fetch(requestUrl,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])}),value=await readApiJson(r);if(!r.ok)throw Error(value.code||value.error||'SOURCE_UNAVAILABLE');if(!controller.signal.aborted){setData(value);onRowsLoaded?.(value?.rows??[]);setFetchCycle(v=>v+1);setError('');}}catch(e){if(!controller.signal.aborted){setData(null);setError(e.message);}}finally{if(!controller.signal.aborted)setBusy(false);}},{intervalMs:DISCOVERY_INTERVAL_MS});
  return()=>{stop();controller.abort();};
 },[signalAccess,revision,visible,apiUrl,ownerPreview,preset,sectorGroup,batchOffset]);

 useEffect(()=>{
  if(!visible||signalAccess!==true)return undefined;
  const controller=new AbortController();
  fetch('/api/backtest?market=thai',{cache:'no-store',signal:controller.signal})
   .then(async r=>{const b=await readApiJson(r);if(r.ok&&b?.trackRecord&&!controller.signal.aborted)setFullBacktest(b.trackRecord);})
   .catch(()=>{});
  return()=>controller.abort();
 },[signalAccess,visible,revision]);

 const isUnlocked=signalAccess===true||ownerPreview;
 const rawRows=data?.rows??[],rows=isUnlocked?rawRows:[],stats=data?.stats,scanSummary=data?.scanSummary;
 const [sample, setSample] = useState(null);
 useEffect(() => {
  if (signalAccess !== false || !visible || ownerPreview) return;
  const controller = new AbortController();
  readPublicScanSample('thai', controller.signal).then(row => {
   if (!controller.signal.aborted) setSample(row);
  }).catch(() => { if (!controller.signal.aborted) setSample(null); });
  return () => controller.abort();
 }, [signalAccess, visible, ownerPreview]);
 const rawDisplayRows=useMemo(() => isUnlocked ? data?.rows ?? [] : sample ? [{
  symbol: sample.instrument.symbol, changePercent: sample.data?.changePct, score: null, criteria: [],
  priceDay: sample.timestamps?.dataAsOf?.slice(0,10), source: sample.source?.providerId,
  status: sample.status.freshness === 'STALE' ? 'stale' : 'preview', preview: true,
 }] : [], [isUnlocked, data, sample]);
 const displayRows=useMemo(()=>rawDisplayRows.map(r=>{
  const lq=liveQuoteMap[r.symbol];
  return lq && Number.isFinite(lq.price) ? { ...r, price: lq.price, changePercent: lq.changePercent ?? r.changePercent } : r;
 }),[rawDisplayRows,liveQuoteMap]);
 const pageSize=viewMode==='cards'?8:8;
 const isServerStrategy=Boolean(data?.strategyScreener);
 const filtered=useMemo(()=>filterThaiRows(displayRows,{preset:isServerStrategy?'all':preset,query,savedOnly,favorites,sector,sectorGroup:isServerStrategy?'all':sectorGroup,peMax,rsiMin,rsiMax,sort}),[displayRows,isServerStrategy,preset,query,savedOnly,favorites,sector,sectorGroup,peMax,rsiMin,rsiMax,sort]);
 useEffect(()=>setPage(1),[preset,query,savedOnly,sector,sectorGroup,peMax,rsiMin,rsiMax,sort,viewMode,batchOffset]);
 const pages=Math.max(1,Math.ceil(filtered.length/pageSize)),current=Math.min(page,pages),selected=displayRows.find(r=>r.symbol===selectedSymbol)||displayRows[0],sizing=isUnlocked&&selected?.plan?sizeReferencePlan(selected.plan,{capital:Number(capital),riskBudget:Number(risk),lotSize:100}):null;
 const sectors=[...new Set(displayRows.map(r=>r.sector).filter(Boolean))].sort(),hasPe=displayRows.some(r=>Number.isFinite(r.pe));
 const presetCounts=useMemo(()=>{
  if(data?.presetCounts)return data.presetCounts;
  const map={};
  for(const [id] of presets){
   map[id]=filterThaiRows(displayRows,{preset:id,sectorGroup}).length;
  }
  return map;
 },[data?.presetCounts,displayRows,sectorGroup]);
 const sectorMapStats=useMemo(()=>{
  if(Array.isArray(data?.sectorStats)&&data.sectorStats.length)return data.sectorStats;
  return THAI_SECTOR_GROUPS.map(g=>{
   const items=displayRows.filter(r=>resolveThaiSector(r.symbol,r.sector,r.sectorLabel).id===g.id);
   if(!items.length)return null;
   const advancing=items.filter(r=>(r.changePercent??0)>0).length;
   const inBuyZone=items.filter(r=>r.plan&&Number.isFinite(r.price)&&r.price<=r.plan.entry*1.015&&r.price>=r.plan.stopLoss).length;
   return {id:g.id,shortLabel:g.shortLabel,total:items.length,advancing,inBuyZone};
  }).filter(Boolean);
 },[data?.sectorStats,displayRows]);
 const regime=stats?.index&&stats.index.trend!=='unknown'&&stats.observed>=stats.expected*.8?(stats.index.trend==='up'&&stats.advance>stats.decline?'ตลาดเอื้อ':stats.index.trend==='down'?'ระวังขาลง':'ตลาดผสม'):'รอข้อมูลดัชนี SET';
 const reset=()=>{setPreset('all');setQuery('');setSavedOnly(false);setSector('all');setSectorGroup('all');setBatchOffset(0);setPeMax(80);setRsiMin(0);setRsiMax(100);};
 const refreshKey=data?[...new Set([selectedSymbol,...filtered.slice((current-1)*pageSize,current*pageSize).map(r=>r.symbol)])].filter(Boolean).slice(0,8).join(','):'';

 useEffect(()=>{
  if(ownerPreview||signalAccess!==true||!visible||!refreshKey||data?.strategyScreener)return;
  const controller=new AbortController();setBusy(true);
  fetch('/api/thai-screener',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbols:refreshKey.split(',')}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)])})
   .then(async r=>{const value=await readApiJson(r);if(!r.ok)throw Error(value.code||value.error||'SOURCE_UNAVAILABLE');if(!controller.signal.aborted){setData(value);setError('');}})
   .catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return()=>controller.abort();
 },[signalAccess,visible,refreshKey,revision,fetchCycle,ownerPreview]);

 useEffect(()=>{
  if(ownerPreview||!isUnlocked||!visible||!refreshKey)return undefined;
  let disposed=false;
  const controller=new AbortController();
  const pollVisibleQuotes=async()=>{
   if(disposed||controller.signal.aborted||document.visibilityState!=='visible')return;
   try{
    const res=await fetch(`/api/stock-doctor?symbols=${encodeURIComponent(refreshKey)}&market=thai`,{cache:'no-store',signal:controller.signal});
    if(!res.ok||disposed)return;
    const payload=await readApiJson(res);
    if(Array.isArray(payload?.rows)){
     setLiveQuoteMap(prev=>{
      const next={...prev};
      for(const r of payload.rows){
       if(r?.symbol&&Number.isFinite(r.price))next[r.symbol]={price:r.price,changePercent:r.changePercent??null};
      }
      return next;
     });
    }
   }catch{}
  };
  const id=window.setInterval(pollVisibleQuotes,90_000);
  return()=>{disposed=true;controller.abort();window.clearInterval(id);};
 },[isUnlocked,visible,refreshKey,ownerPreview]);

 const topFocus=useMemo(()=>{
  const candidates=rows.filter(r=>(r.templatePass||r.stage===2)&&r.plan&&!['unavailable','stale'].includes(r.status));
  return candidates.sort((a,b)=>((b.score??0)-(a.score??0))||((b.rs?.excessReturnPercent??-999)-(a.rs?.excessReturnPercent??-999))||((b.rvol??0)-(a.rvol??0))).slice(0,3);
 },[rows]);

 const morningPicks=useMemo(()=>morningBriefPicks(rows),[rows]);

 const morningSymbols=useMemo(()=>new Set(morningPicks.map(p=>p.symbol)),[morningPicks]);
 const eveningTimeStatus=useMemo(()=>isEveningHomeworkUnlocked(),[fetchCycle]);

 const eveningHomework=useMemo(()=>{
  const valid=rows.filter(r=>r.plan&&Number.isFinite(r.price)&&!['unavailable','stale'].includes(r.status));
  const pool=valid.filter(r=>!morningSymbols.has(r.symbol));
  const candidatePool=pool.length>0?pool:valid;
  const stage2Pick=candidatePool.find(r=>r.stage===2&&r.templatePass)||candidatePool[0]||null;
  const pullbackPick=candidatePool.find(r=>r.pullback&&r.symbol!==stage2Pick?.symbol)||candidatePool.find(r=>r.symbol!==stage2Pick?.symbol)||null;
  const breakoutPick=candidatePool.find(r=>r.volumeBreakout&&r.symbol!==stage2Pick?.symbol&&r.symbol!==pullbackPick?.symbol)||candidatePool.find(r=>r.symbol!==stage2Pick?.symbol&&r.symbol!==pullbackPick?.symbol)||null;
  return [
   stage2Pick?{bucket:'🚀 การบ้านสายต้นน้ำ (Stage 2 Leader)',desc:'โครงสร้างขาขึ้นแข็งแกร่ง ยืนเหนือ EMA ทุกเส้น ชนะตลาด SET (ชุดใหม่ไม่ซ้ำเช้า)',row:stage2Pick}:null,
   pullbackPick?{bucket:'🎯 การบ้านสายย่อรับแนวรับ (Pullback EMA)',desc:'ย่อตัวใกล้โซนแนวรับปลอดภัย จุด Stop Loss แคบ ไม่ต้องไล่ราคา (ชุดใหม่ไม่ซ้ำเช้า)',row:pullbackPick}:null,
   breakoutPick?{bucket:'🔥 การบ้านสายวอลุ่มเข้าจ่อเบรก (Volume Surge)',desc:'วอลุ่มสะสมเข้าผิดปกติ เฝ้าจังหวะเปิดตลาดพรุ่งนี้เช้า (ชุดใหม่ไม่ซ้ำเช้า)',row:breakoutPick}:null,
  ].filter(Boolean);
 },[rows,morningSymbols]);

 /* ─── Scheduled-only Voice Briefing (fires ONCE per scheduled time window: 09:30 / 17:30, never on tab click) ─── */
 useEffect(()=>{
  if(!isUnlocked||!visible||!morningPicks.length)return undefined;
  const checkScheduledBrief=()=>{
   const timeGate=isEveningHomeworkUnlocked();
   const preparedText=timeGate.unlocked
    ?buildEveningHomeworkSpeech(rows,regime,{morningPicks})
    :buildMorningBriefSpeech(rows,regime);
   if(!autoAnnouncedRef.current){
    autoAnnouncedRef.current=true;
    setLastSpokenText(preparedText);
   }
   if(voiceAccess===false)return;
   let ls;try{ls=window.localStorage;}catch(_e){}
   const isSoundOn=monitor?monitor.enabled:(voiceEnabled&&soundPreference(ls));
   if(!isSoundOn||!speakerRef.current)return;
   const claimed=claimScheduledBriefSlot('thai',new Date(),ls);
   if(!claimed)return;
   const text=claimed.slot==='evening'
    ?buildEveningHomeworkSpeech(rows,regime,{morningPicks})
    :buildMorningBriefSpeech(rows,regime);
   setLastSpokenText(text);
   speakerRef.current.play(text);
  };
  checkScheduledBrief();
  const timer=setInterval(checkScheduledBrief,60000);
  return()=>clearInterval(timer);
 },[isUnlocked,visible,morningPicks,rows,regime,voiceAccess,voiceEnabled,monitor]);

 const avoidedCount=useMemo(()=>{
  if(!isUnlocked)return null;
  const weak=rows.filter(r=>r.stage===4||(r.stage===3&&!r.templatePass)).length;
  return rows.some(r=>r.stage!==null)?weak:null;
 },[isUnlocked,rows,stats]);

 async function handleRunDoctor(sym,{speak=true,countQuota=true}={}){
  const target=(sym||doctorInput||'').trim().toUpperCase().replace(/\.BK$/i,'');
  if(!target)return;
  const isVip=signalAccess===true||ownerPreview;
  if(!isVip&&countQuota&&doctorUsed>=3){
   setQuotaExceeded(true);
   return;
  }
  const matchInRows=rows.find(r=>r.symbol===target&&Number.isFinite(r.price)&&r.price>0);
  if(matchInRows){
   setDoctorResult(matchInRows);
   setQuotaExceeded(false);
  }
  setDoctorBusy(true);
  let resolvedRow=matchInRows||null;
  try{
   const res=await fetch(`/api/stock-doctor?symbol=${encodeURIComponent(target)}&market=thai`,{cache:'no-store'});
   const payload=await readApiJson(res);
   if(res.ok&&payload?.row&&Number.isFinite(payload.row.price)){
    resolvedRow=payload.row;
   }
  }catch(_e){
   // fallback to matchInRows if available
  }finally{
   setDoctorBusy(false);
  }
  if(resolvedRow){
   setDoctorResult(resolvedRow);
   setQuotaExceeded(false);
   if(speak&&voiceEnabled){
    const analysis=getDoctorAnalysis(resolvedRow);
    speakText(buildStockSupportResistanceSpeech({...resolvedRow,...analysis}));
   }
   if(!isVip&&countQuota){
    const today=new Date().toISOString().slice(0,10);
    const nextUsed=doctorUsed+1;
    setDoctorUsed(nextUsed);
    try{localStorage.setItem(`doctor_quota_${today}`,String(nextUsed));}catch(_e){}
   }
  }else{
   setDoctorResult({
    symbol:target,
    name:`${target} (SET)`,
    price:null,
    notInList:true,
   });
   setQuotaExceeded(false);
  }
 }

 useEffect(()=>{
  let cancelled=false;
  setDoctorBusy(true);
  fetch('/api/stock-doctor?symbol=DELTA&market=thai',{cache:'no-store'})
   .then(async res=>{
    const payload=await readApiJson(res);
    if(!cancelled&&res.ok&&payload?.row&&Number.isFinite(payload.row.price)){
     setDoctorResult(prev=>prev??payload.row);
    }
   })
   .catch(()=>{})
   .finally(()=>{if(!cancelled)setDoctorBusy(false);});
  return()=>{cancelled=true;};
 },[]);

 const doctorAnalysis=doctorResult&&!doctorResult.notInList?getDoctorAnalysis(doctorResult):null;

 const scanControls = <>
   {sectorMapStats.length>0&&(
    <div className={styles.scanMapCard} aria-label="แผนที่คัดสแกนรายกลุ่ม">
     <div className={styles.scanMapHead}>
      <div>
       <strong>🗺️ แผนที่คัดสแกนรายกลุ่ม (คลิกโซนเพื่อกรองการ์ดทันที)</strong>
       <small>กดเลือกอุตสาหกรรมเพื่อโฟกัสหุ้นเด่น &amp; หุ้นใน Buy Zone พร้อมรีเฟรชราคาล่าสุดอัตโนมัติ</small>
      </div>
      {onOpenHeatmap&&(
       <button type="button" className={styles.scanMapBtn} onClick={onOpenHeatmap}>
        🗺️ ขยาย Sector Heatmap เต็มจอ ↗
       </button>
      )}
     </div>
     <div className={styles.scanMapPills}>
      <button type="button" className={`${styles.scanZonePill} ${sectorGroup==='all'?styles.scanZonePillActive:''}`} onClick={()=>setSectorGroup('all')}>
       <span className={styles.scanZoneTitle}><span>🌐 ทุกกลุ่ม SET</span><span>{data?.universeTotal??displayRows.length}</span></span>
       <span className={styles.scanZoneMeta}>ดูทั้งหมด</span>
      </button>
      {sectorMapStats.map(z=>(
       <button key={z.id} type="button" className={`${styles.scanZonePill} ${sectorGroup===z.id?styles.scanZonePillActive:''}`} onClick={()=>setSectorGroup(prev=>prev===z.id?'all':z.id)}>
        <span className={styles.scanZoneTitle}><span>{z.shortLabel}</span><span>{z.total}</span></span>
        <span className={styles.scanZoneMeta}>
         <span style={{color:'#34d399'}}>🟢 {z.advancing}</span>
         {z.inBuyZone>0&&<span style={{color:'#38bdf8'}}>🎯 {z.inBuyZone} Buy Zone</span>}
        </span>
       </button>
      ))}
     </div>
    </div>
   )}

   <nav className={styles.presets} aria-label="สูตรคัดสแกนหุ้น">
    {presets.map(([id,label])=><button key={id} type="button" aria-pressed={preset===id} onClick={()=>setPreset(id)}>{label}{presetCounts[id]>0?` (${presetCounts[id]})`:''}</button>)}
   </nav>

   {PRESET_TIPS[preset]&&<div className={styles.presetGuidance}>
    <span>💡 <strong>สูตรนี้คัดอะไร:</strong> {PRESET_TIPS[preset]}</span>
   </div>}

   <div className={styles.viewSwitchRow}>
    <div style={{display:'flex',gap:'8px',alignItems:'center',flexWrap:'wrap'}}>
     <div className={styles.viewSwitchGroup} role="group" aria-label="สลับมุมมองการ์ดหรือตาราง">
      <button type="button" className={`${styles.viewSwitchBtn} ${viewMode==='cards'?styles.viewSwitchBtnActive:''}`} onClick={()=>setViewMode('cards')}>🃏 การ์ดเรดาร์ (แนะนำ)</button>
      <button type="button" className={`${styles.viewSwitchBtn} ${viewMode==='table'?styles.viewSwitchBtnActive:''}`} onClick={()=>setViewMode('table')}>📋 ตารางไว</button>
     </div>
     {isServerStrategy&&data?.hasMore&&(
      <button
       type="button"
       className={styles.scanMapBtn}
       disabled={busy}
       onClick={()=>setBatchOffset(prev=>prev+(data.limit||8))}
       title="สลับดูหุ้นชุดถัดไปจากทั้งจักรวาลที่ผ่านสูตรนี้"
      >
       {busy?'กำลังสลับชุด…':`🎲 สลับชุดหุ้นถัดไป (${Math.floor((data.offset||0)/(data.limit||8))+1}/${Math.max(1,Math.ceil((data.totalMatched||1)/(data.limit||8)))})`}
      </button>
     )}
    </div>
    <div className={styles.filters} style={{margin:0}}><label className={styles.search}>ค้นหาหุ้น<input aria-label="ค้นหาหุ้นไทยในตาราง" value={query} placeholder="ชื่อย่อ / บริษัท เช่น PTT" onChange={e=>setQuery(e.target.value)}/></label><details className={styles.advancedFilters}><summary>ตัวกรองเพิ่ม{[sector!=='all',sectorGroup!=='all',peMax!==80,rsiMin!==0||rsiMax!==100,sort!=='quality'].filter(Boolean).length>0?' · ใช้อยู่ '+[sector!=='all',sectorGroup!=='all',peMax!==80,rsiMin!==0||rsiMax!==100,sort!=='quality'].filter(Boolean).length:''}</summary><div className={styles.advancedControls}><label>Sector · provider<select aria-label="กรองกลุ่มหุ้น" value={sector} onChange={e=>setSector(e.target.value)}><option value="all">ทุกกลุ่ม</option>{sectors.map(s=><option key={s}>{s}</option>)}<option value="unknown">ข้อมูลกลุ่มไม่พร้อม</option></select></label><label>P/E ≤ {peMax===80?'ทั้งหมด':peMax}<input type="range" aria-label="P/E สูงสุด" min="1" max="80" value={peMax} disabled={!hasPe} onChange={e=>setPeMax(Number(e.target.value))}/>{!hasPe&&<small>กำลังรอข้อมูล P/E</small>}</label><label>RSI {rsiMin}–{rsiMax}<div className={styles.ranges}><input type="range" aria-label="RSI ต่ำสุด" min="0" max="100" value={rsiMin} onChange={e=>setRsiMin(Math.min(Number(e.target.value),rsiMax))}/><input type="range" aria-label="RSI สูงสุด" min="0" max="100" value={rsiMax} onChange={e=>setRsiMax(Math.max(Number(e.target.value),rsiMin))}/></div></label><label>เรียงตาม<select aria-label="เรียงหุ้นไทย" value={sort} onChange={e=>setSort(e.target.value)}><option value="quality">คะแนน &amp; EMA</option><option value="rvol">RVOL</option><option value="rs">RS vs SET</option><option value="change">% เปลี่ยนแปลง</option><option value="symbol">ชื่อย่อ</option></select></label></div></details><button type="button" aria-pressed={savedOnly} onClick={()=>setSavedOnly(v=>!v)}>★ หุ้นโปรด {favorites.length}</button>{viewMode==='table'&&<button type="button" aria-pressed={showMetrics} onClick={()=>setShowMetrics(v=>!v)}>{showMetrics?'ซ่อน RSI / P/E / RVOL':'แสดง RSI / P/E / RVOL'}</button>}<button type="button" onClick={reset}>ล้างตัวกรอง</button></div>
   </div>
   {preset==='dividend'&&<p className={styles.notice}>คัดจากหุ้นปันผลแกร่งกลุ่ม SETHD และหุ้นที่ผ่านเกณฑ์ Dividend ≥3% · P/E ≤15 (คัดกรองไม่ให้ติดหุ้นขาลง Stage 4)</p>}
 </>;
 const pageRows=filtered.slice((current-1)*pageSize,current*pageSize);
 const scanResults = <section id="thai-scan-results" aria-label="ผลสแกนหุ้นไทย">
   <Link className="playbook-shortcut" href={playbookHref('thai')}>ติดตามโพยที่ส่งจริง ↗</Link>
   {scanControls}
   {error&&error!=='MEMBERSHIP_REQUIRED'&&<p role="alert" className={styles.notice}>ยังอ่านข้อมูลไม่ได้ กรุณาลองโหลดผลล่าสุด · {error}</p>}
  {(signalAccess===false||error==='MEMBERSHIP_REQUIRED')&&<div role="status" className={styles.message}><b>ตัวอย่างการ์ดเรดาร์ &amp; สแกนแผน 1.5R/2.5R</b><p>ตารางและสูตรสแกนเต็มใช้สิทธิ์ทดลอง 7 วัน หรือแพ็กเกจสมาชิก</p><a href={authenticated ? '/account' : lineLoginHref('/thai')}>{authenticated ? 'ตรวจสิทธิ์สมาชิก' : 'เข้าสู่ระบบ LINE'} ↗</a></div>}
   {viewMode==='cards'?(
    <div className={styles.radarCardsGrid}>
     {pageRows.map((r,idx)=>(
      <StockRadarCard
       key={r.symbol}
       row={r}
       rank={(current-1)*pageSize+idx+1}
       market="thai"
       selected={r.symbol===selectedSymbol}
       isWatched={favorites.includes(r.symbol)}
       sectorLabel={resolveThaiSector(r.symbol,r.sector,r.sectorLabel).shortLabel}
       onToggleWatchlist={row=>{
        onToggleFavorite?.(row.symbol,'thai');
        monitor?.watchSymbol?.(row.symbol);
       }}
       onOpenXray={onOpenXray}
       onSpeak={row=>speakText(buildStockSupportResistanceSpeech(row))}
       onSelectChart={sym=>onSelect?.(sym)}
      />
     ))}
    </div>
   ):(
    <ThaiScreenerTable showMetrics={showMetrics} rows={pageRows} favorites={favorites} selectedSymbol={selectedSymbol} onSelect={onSelect} onToggleFavorite={onToggleFavorite} onOpenXray={onOpenXray} onSpeakRow={row=>speakText(buildStockSupportResistanceSpeech(row))}/>
   )}

   {!filtered.length&&<p role="status" className={styles.message}>ยังไม่มีหุ้นผ่านตัวกรองนี้ ลองล้างตัวกรองหรือสลับสูตรด้านบน</p>}
   <footer className={styles.pagination}>
    <span>
     {isServerStrategy
      ? `แสดง ${filtered.length} ตัว จากหุ้นผ่านสูตรทั้งหมด ${data.totalMatched} ตัว (สแกนครบ ${data.universeTotal} ตัวทั้ง SET100+mai) · รีเฟรชราคาสดอัตโนมัติ`
      : `${filtered.length}/${displayRows.length} ตัว · หน้าละ ${pageSize} · ${!isUnlocked?'โหมดตัวอย่างผู้เยี่ยมชม (ปลดล็อกแผนด้วยสิทธิ์สมาชิก)':rawRows.length?(data?.dataMode==='daily-snapshot'?'ผลส่วนกลางรอบรายวัน + รีเฟรชราคาสด':'คัดใหม่รายตัวทุก 10 นาที + รีเฟรชราคาสด'):'ชุดอ้างอิง SET100 พร้อมโลโก้และแผนเทรด'}`}
    </span>
    <div>
     {isServerStrategy&&data?.hasMore?(
      <>
       <button disabled={busy||(data.offset||0)===0} onClick={()=>setBatchOffset(prev=>Math.max(0,prev-(data.limit||8)))}>ชุดก่อนหน้า</button>
       <span>ชุด {Math.floor((data.offset||0)/(data.limit||8))+1}/{Math.max(1,Math.ceil((data.totalMatched||1)/(data.limit||8)))}</span>
       <button disabled={busy} onClick={()=>setBatchOffset(prev=>prev+(data.limit||8))}>ชุดถัดไป 🎲</button>
      </>
     ):(
      <>
       <button disabled={current===1} onClick={()=>setPage(current-1)}>ก่อนหน้า</button>
       <span>{current}/{pages}</span>
       <button disabled={current===pages} onClick={()=>setPage(current+1)}>ถัดไป</button>
      </>
     )}
    </div>
   </footer>
 </section>;

 return <section id="section-auto-pick" className={`${styles.dashboard} ${compact?styles.compact:''}`} aria-label="Thai Stock Screener">
  {compact?<header className={styles.compactHeader}><div><h2>ผลสแกนหุ้นไทย</h2><p>วิเคราะห์ Trend Template · กรอบความเสี่ยง 2R · {scanSummary?`สแกนครบ ${scanSummary.evaluatedTotal}/${scanSummary.catalogTotal} หุ้น · คัดเฉพาะ ${rawRows.length} ตัวเด่นแบบไม่ซ้ำรอบก่อน`:'คัดเฉพาะหุ้นที่ความได้เปรียบสูง'}</p></div><button type="button" disabled={busy||signalAccess!==true} onClick={()=>setRevision(v=>v+1)}>{busy?'กำลังโหลด…':'↻ โหลดข้อมูลล่าสุด'}</button></header>:<>  <header className={styles.header}><div><span className={styles.eyebrow}>THAI EQUITIES / SET100 + mai</span><h1>ตลาดหุ้นไทย <span>Decision Terminal</span></h1><p>คัดหุ้น · เก็บไว้เฝ้า · เปิดกราฟ · ติดตามผล ในหน้าเดียว{scanSummary?` · สแกนครบ ${scanSummary.evaluatedTotal}/${scanSummary.catalogTotal} หุ้น คัดออก ${rawRows.length} ตัว (ไม่ซ้ำ)`:''}</p></div><div className={styles.actions}><button type="button" onClick={onOpenStyleScanner}>สแกนตามสไตล์ (Multi-Strategy) ↗</button><a href="#section-radar">Strategy Radar ↓</a><a href="#chart-panel">กราฟ {selectedSymbol} ↓</a><a href="#section-results" onClick={event=>{if(onResults){event.preventDefault();onResults();}}}>Trade Ledger (100 ไม้)</a><button type="button" disabled={busy||signalAccess!==true} onClick={()=>setRevision(v=>v+1)}>{busy?'กำลังโหลด…':'↻ โหลดผลล่าสุด'}</button></div></header></>}

  {compact && scanResults}

  {/* ─── 0. ศูนย์ตอบโจทย์นักลงทุนไทย 3 รอบประจำวัน (09:30 / 13:30 / 17:30) + เช็คแนวรับแนวต้าน + เสียงแจ้งเตือน ─── */}
  <section className={styles.retailBriefSection} aria-label="โพยเสียงหุ้นไทย 09:30 เช้า 13:30 บ่าย และ 17:30 การบ้านหุ้นเย็นนี้">
   <div className={styles.retailBriefHead}>
    <div>
     <span className={styles.scoreboardPill}>🔊 THAI VOICE BRIEFING · ตารางโพยประจำวัน (09:30 · 17:30 น.)</span>
     <h3>09:30 เช้านี้เล่นอะไรดี? · 17:30 หุ้นการบ้านเย็นนี้ · แนวรับแนวต้านเท่าไหร่?</h3>
     <p>ระบบคัดหุ้นเข้าแผน 2R · กดสลับแถบได้เงียบไม่รบกวน และแจ้งเตือนเสียงอัตโนมัติครั้งเดียวตามรอบเวลา 09:30 / 17:30 น. (หรือกดปุ่มฟังเองได้ตลอด)</p>
    </div>
    <div className={styles.retailVoiceControls}>
     {isUnlocked&&voiceAccess!==false&&<button
      type="button"
      className={styles.voicePlayPrimary}
      onClick={()=>{
       const txt=retailTab==='evening'
        ?buildEveningHomeworkSpeech(rows,regime,{morningPicks})
        :buildMorningBriefSpeech(rows,regime);
       speakText(txt);
      }}
     >
      {speechState==='speaking'?'🔊 กำลังอ่านโพยหุ้น…':'🔊 กดฟังเสียงสรุปโพยหุ้นในแผน'}
     </button>}
     {isUnlocked&&voiceAccess===false&&<a href="/account#membership-plans" className={styles.voicePlayPrimary} style={{textDecoration:'none'}}>🔒 เสียงพากย์สดสำหรับสมาชิก (Starter ฿159+)</a>}
     {speechState==='speaking'&&(
      <button
       type="button"
       className={styles.voiceStopBtn}
       onClick={()=>speakerRef.current?.stop()}
      >
       ⏹ หยุดเสียง
      </button>
     )}
    </div>
   </div>

   {lastSpokenText&&(
    <div className={styles.spokenTranscriptBar} role="status" aria-live="polite">
     <span>🎙️ <strong>สคริปต์เสียงแจ้งเตือนล่าสุด:</strong> {lastSpokenText}</span>
     <button type="button" onClick={()=>speakText(lastSpokenText)}>ฟังซ้ำ ↻</button>
    </div>
   )}

   {toastData&&(
    <div style={{ background: 'rgba(15,23,42,0.92)', border: '1px solid rgba(245,158,11,0.4)', borderRadius: '12px', padding: '10px 16px', margin: '10px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', color: '#f8fafc', fontSize: '13px' }} role="status">
     <div>
      <strong style={{ color: '#f59e0b', display: 'block' }}>{toastData.title}</strong>
      <span style={{ color: '#cbd5e1', fontSize: '12px' }}>{toastData.desc}</span>
     </div>
     <button type="button" className={styles.toastCloseBtn} onClick={()=>setToastData(null)} aria-label="ปิดแจ้งเตือน">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
     </button>
    </div>
   )}

   <div className={styles.retailTabs} role="tablist" aria-label="เลือกรอบเวลาโพยหุ้นประจำวัน">
    <button
     type="button"
     role="tab"
     aria-selected={retailTab==='morning'}
     className={retailTab==='morning'?styles.retailTabActive:styles.retailTab}
     onClick={()=>{
      setRetailTab('morning');
     }}
    >
     🌅 09:30 น. เช้านี้เล่นอะไรดี? <small>โพยเปิดตลาดเช้า 3 หุ้นเด่น · แจ้งเสียงรอบ 09:30 น.</small>
    </button>
    <button
     type="button"
     role="tab"
     aria-selected={retailTab==='evening'}
     className={retailTab==='evening'?styles.retailTabActive:styles.retailTab}
     onClick={()=>{
      setRetailTab('evening');
     }}
    >
     🌙 17:30 น. หุ้นการบ้านเย็นนี้ <small>{eveningTimeStatus.unlocked?'การบ้าน 3 สไตล์ไม่ซ้ำรอบเช้า · แจ้งเสียงรอบ 17:30 น.':'🔒 สแกนอัตโนมัติ 17:30 น. หลังตลาดปิด'}</small>
    </button>
    <button
     type="button"
     role="tab"
     aria-selected={retailTab==='levels'}
     className={retailTab==='levels'?styles.retailTabActive:styles.retailTab}
     onClick={()=>{
      setRetailTab('levels');
      const targetRow=doctorResult&&!doctorResult.notInList?doctorResult:(selected||morningPicks[0]||rows[0]);
      if(targetRow){
       setDoctorInput(targetRow.symbol);
       handleRunDoctor(targetRow.symbol,{speak:false});
      }
      document.getElementById('thai-stock-doctor')?.scrollIntoView({behavior:'smooth'});
     }}
    >
     🎯 แนวรับแนวต้านเท่าไหร่? <small>เช็คแนวรับ-แนวต้าน-จุดคัทรายตัว (กดปุ่มลำโพงเมื่อต้องการฟัง)</small>
    </button>
   </div>

   {!isUnlocked && signalAccess !== null && (retailTab === 'morning' || retailTab === 'evening') && (
    <AccessNotice kind={authenticated ? 'member' : 'line'} feature="โพยและแผน 2R"
      returnTo={`/thai${selectedSymbol ? `?symbol=${encodeURIComponent(selectedSymbol)}` : ''}#section-auto-pick`} />
   )}

   {isUnlocked&&retailTab==='morning'&&(
    <div className={styles.retailCardsGrid}>
     {morningPicks.map((item,idx)=>{
      const analysis=getDoctorAnalysis(item);
      return (
       <article key={item.symbol} className={styles.retailCard}>
        <div className={styles.retailCardTop}>
         <span className={styles.retailRankBadge}>🌅 โพยเช้า 09:30 #{idx+1}</span>
         <div className={styles.retailAssetTitle}>
          <InstrumentLogo asset={{market:'thai',symbol:item.symbol}}/>
          <div>
           <strong>{item.symbol} · ฿{n(item.price)}</strong>
           <small>{item.name} · {item.volumeBreakout?'🔥 วอลุ่มเข้าจ่อเบรก':item.templatePass?'🚀 Stage 2 ขาขึ้น':'🎯 เข้าแผน 2R'}</small>
          </div>
         </div>
         <button
          type="button"
          className={styles.retailSpeakChip}
          onClick={()=>speakText(buildStockSupportResistanceSpeech({...item,...analysis}))}
         >
          🔊 ฟังแผน {item.symbol}
         </button>
        </div>
        <div className={styles.retailLevelPills}>
         <div><span>🟢 แนวรับ/จุดเข้า</span><strong>฿{n(item.plan?.entry)}</strong></div>
         <div><span>🎯 แนวต้าน TP1</span><strong className={styles.targetText}>฿{n(item.plan?.minimumTarget)}</strong></div>
         <div><span>🚀 แนวต้าน TP2</span><strong className={styles.targetText}>฿{n(analysis?.target2)}</strong></div>
         <div><span>🔴 จุดคัท SL</span><strong className={styles.stopLossText}>฿{n(item.plan?.stopLoss)}</strong></div>
        </div>
        <div className={styles.retailCardFoot}>
         <small>ความเสี่ยงต่อไม้ {n(item.plan?.stopPercent)}% · กรอบกำไร 2R สุทธิ</small>
         <button type="button" onClick={()=>onSelect?.(item.symbol)}>เปิดกราฟ &amp; คำนวณไม้ ↗</button>
        </div>
       </article>
      );
     })}
    </div>
   )}



   {isUnlocked&&retailTab==='evening'&&(!eveningTimeStatus.unlocked?(
    <div style={{ padding: '28px 20px', borderRadius: '18px', background: 'linear-gradient(135deg, rgba(15,23,42,0.88), rgba(30,41,59,0.72))', border: '1px solid rgba(56,189,248,0.22)', textAlign: 'center', margin: '14px 0', backdropFilter: 'blur(16px)' }}>
     <div style={{ fontSize: '34px', marginBottom: '8px' }}>⏳</div>
     <strong style={{ fontSize: '16px', color: '#f8fafc', display: 'block' }}>ตลาดกำลังเปิดทำการ · การบ้านหุ้นรอบเย็นจะเริ่มประมวลผลเวลา 17:30 น.</strong>
     <p style={{ color: '#94a3b8', fontSize: '13px', margin: '8px auto 16px', maxWidth: '620px', lineHeight: 1.6 }}>
      ระบบจะสแกนและประมวลผลอัตโนมัติหลังตลาดปิดตามราคาปิดจริง เพื่อคัดหุ้น 3 สไตล์ที่ไม่ซ้ำกับรอบเช้า 09:30 น. (สายต้นน้ำผู้นำ Stage 2 · สายย่อรับแนวรับ · สายวอลุ่มเบรก)
     </p>
     <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
      <button type="button" onClick={()=>{setRetailTab('morning');}} style={{ background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)', color: '#fff', border: 'none', padding: '9px 18px', borderRadius: '10px', cursor: 'pointer', fontWeight: 600, fontSize: '13px' }}>
       🌅 ดูโพยเช้า 09:30 น. ระหว่างรอ
      </button>
      <button type="button" onClick={()=>{setRetailTab('levels');document.getElementById('thai-stock-doctor')?.scrollIntoView({behavior:'smooth'});}} style={{ background: 'rgba(255,255,255,0.08)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.18)', padding: '9px 18px', borderRadius: '10px', cursor: 'pointer', fontSize: '13px' }}>
       🩺 ตรวจแนวรับ-แนวต้านรายตัว
      </button>
     </div>
    </div>
   ):(
    <div className={styles.retailCardsGrid}>
     {eveningHomework.map(({bucket,desc,row:item})=>{
      const analysis=getDoctorAnalysis(item);
      return (
       <article key={`${bucket}-${item.symbol}`} className={styles.retailCard}>
        <div className={styles.retailCardTop}>
         <span className={styles.retailHomeworkBadge}>🌙 17:30 · {bucket}</span>
         <div className={styles.retailAssetTitle}>
          <InstrumentLogo asset={{market:'thai',symbol:item.symbol}}/>
          <div>
           <strong>{item.symbol} · ฿{n(item.price)}</strong>
           <small>{desc}</small>
          </div>
         </div>
         <button
          type="button"
          className={styles.retailSpeakChip}
          onClick={()=>speakText(buildStockSupportResistanceSpeech({...item,...analysis}))}
         >
          🔊 ฟังการบ้าน {item.symbol}
         </button>
        </div>
        <div className={styles.retailLevelPills}>
         <div><span>🟢 แนวรับเฝ้ารับ</span><strong>฿{n(item.plan?.entry)}</strong></div>
         <div><span>🎯 แนวต้านแรก</span><strong className={styles.targetText}>฿{n(item.plan?.minimumTarget)}</strong></div>
         <div><span>🚀 แนวต้านถัดไป</span><strong className={styles.targetText}>฿{n(analysis?.target2)}</strong></div>
         <div><span>🔴 จุดหนีตาย (SL)</span><strong className={styles.stopLossText}>฿{n(item.plan?.stopLoss)}</strong></div>
        </div>
        <div className={styles.retailCardFoot}>
         <small>ราคาปิดอ้างอิง {item.priceDay??'ล่าสุด'} · คัดชุดใหม่ไม่ซ้ำรอบเช้า</small>
         <button type="button" onClick={()=>onSelect?.(item.symbol)}>เปิดกราฟทำการบ้าน ↗</button>
        </div>
       </article>
      );
     })}
    </div>
   ))}
  </section>

  {/* ─── 1. Backtest & Track Record Scoreboard ─── */}
  {(() => {
   const tr = fullBacktest || stats?.trackRecord;
   const hasBacktest = Boolean(tr && tr.closed > 0);
   const isValidatedForward = Boolean(tr?.validated);
   return (
  <section className={styles.scoreboardSection} aria-label="Backtest & Signal Track Record">
   <div className={styles.scoreboardHeader}>
    <div className={styles.scoreboardTitleGroup}>
     <span className={styles.scoreboardPill}>
      {isValidatedForward
       ? '🏆 VERIFIED FORWARD TRACK RECORD · บันทึกเดินหน้าจริง'
       : hasBacktest
        ? `📊 HISTORICAL EOD BACKTEST กฎ 2R · หักต้นทุน ${n(tr.costPct, 1)}%`
        : '📊 BACKTEST กฎ 2R · รอข้อมูลแท่งปิดรายวัน'}
     </span>
     <h3>
      {isValidatedForward
       ? 'บันทึกผลงานสัญญาณระบบ 2R · โปร่งใส ตรวจสอบได้ทุกไม้'
       : 'ผลทดสอบย้อนหลังกฎ 2R จากแท่งปิด EOD จริง · ตรวจสอบได้ทุกไม้'}
     </h3>
     <p>
      {isValidatedForward
       ? 'คัดกรองเฉพาะหุ้นที่มีโครงสร้างความได้เปรียบสูง บันทึก Entry / SL / TP ชัดเจน'
       : 'เข้าที่ราคาเปิดวันถัดไป (Next-Open) · แท่งกำกวมนับ SL ก่อน · หักค่าคอม/Slippage จริง · เป็นผลทดสอบย้อนหลัง ไม่ใช่การรับประกันผลในอนาคต'}
     </p>
    </div>
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
     <button type="button" className={styles.ledgerButton} onClick={()=>{if(onResults)onResults();}}>
      📊 เปิด Backtest &amp; ตรวจรายไม้ ↗
     </button>
    </div>
   </div>

   <div className={styles.scoreboardMetrics}>
    <div className={styles.scoreMetricCard} data-accent="green">
     <span className={styles.scoreMetricLabel}>🎯 Win Rate ({isValidatedForward ? 'Forward' : 'Backtest'})</span>
     <strong className={styles.scoreMetricValue}>{hasBacktest?`${tr.winRate.toFixed(1)}%`:'—'}</strong>
     <small className={styles.scoreMetricSub}>{hasBacktest?`ชนะ ${tr.wins} / แพ้ ${tr.losses} (${tr.closed} ไม้จากแท่งปิด ${tr.symbols ?? '—'} หุ้น)`:'เข้าสู่ระบบสมาชิกเพื่อดูผลทดสอบย้อนหลัง'}</small>
    </div>
    <div className={styles.scoreMetricCard} data-accent="cyan">
     <span className={styles.scoreMetricLabel}>💰 กำไรเฉลี่ยเมื่อชนะ</span>
     <strong className={styles.scoreMetricValue}>{hasBacktest && Number.isFinite(tr.avgWinPct)?`+${tr.avgWinPct.toFixed(2)}%`:'—'}</strong>
     <small className={styles.scoreMetricSub}>หลังถึง TP1 (1.8R) รัน Trailing 10D Low ถึง 4.8R (หลังต้นทุน)</small>
    </div>
    <div className={styles.scoreMetricCard} data-accent="red">
     <span className={styles.scoreMetricLabel}>🛡️ ขาดทุนเฉลี่ยเมื่อคัท (SL)</span>
     <strong className={styles.scoreMetricValue}>{hasBacktest && Number.isFinite(tr.avgLossPct)?`-${Math.abs(tr.avgLossPct).toFixed(2)}%`:'—'}</strong>
     <small className={styles.scoreMetricSub}>คุมจุดคัทแคบ ≤ {n(tr?.stopCapPct ?? 3.8, 1)}% ตาม ATR + โครงสร้าง</small>
    </div>
    <div className={styles.scoreMetricCard} data-accent="gold">
     <span className={styles.scoreMetricLabel}>⚖️ Profit Factor &amp; Net R</span>
     <strong className={styles.scoreMetricValue}>{hasBacktest && Number.isFinite(tr.profitFactor)?`${tr.profitFactor.toFixed(2)}`:'—'}</strong>
     <small className={styles.scoreMetricSub}>{hasBacktest?`สุทธิ ${tr.netReturnR >= 0 ? '+' : ''}${tr.netReturnR}R · Max DD -${tr.maxDrawdownR}R · R:R ${tr.netRr ? `1:${tr.netRr.toFixed(1)}` : '—'}`:'แสดงเมื่อโหลดแท่งปิดรายวันสำเร็จ'}</small>
    </div>
   </div>

   <div className={styles.recentWinnersBox}>
    <div className={styles.recentWinnersTitle}>
     <span>⚡ หุ้นไทยเด่นพร้อมแผน 2R จากราคาปิดจริงล่าสุด (Live Settrade EOD)</span>
    </div>
    <div className={styles.winnerCardsGrid}>
     {(topFocus.length ? topFocus : rows.filter(r => r.price > 0)).slice(0, 3).map(item => {
      const entry = item.plan?.entry ?? Number((item.price * 0.985).toFixed(2));
      const tp1 = item.plan?.minimumTarget ?? Number((entry * 1.06).toFixed(2));
      const gainPct = entry > 0 ? (((tp1 - entry) / entry) * 100).toFixed(1) : '6.0';
      return (
       <div key={item.symbol} className={styles.winnerCard} onClick={() => onSelect?.(item.symbol)} style={{ cursor: 'pointer' }}>
        <div className={styles.winnerCardHead}>
         <InstrumentLogo asset={{market:'thai',symbol:item.symbol}}/>
         <div>
          <strong>{item.symbol} · ฿{n(item.price)}</strong>
          <small>{item.name} · {item.section==='SET100'?'SET100':'SET'}</small>
         </div>
         <span className={styles.winnerBadge}>เป้า +{gainPct}% 🎯</span>
        </div>
        <div className={styles.winnerDetails}>
         <span>แผนรับ ฿{n(entry)} ➔ เป้า 2R ฿{n(tp1)}</span>
         <small>ราคาปิดจริง · {item.priceDay ?? 'ล่าสุด'}</small>
        </div>
       </div>
      );
     })}
    </div>
   </div>
  </section>
   );
  })()}

  {/* ─── 2. Instant Stock Doctor (เช็คแนวรับ-แนวต้านด่วน 3 บรรทัด) ─── */}
  <section id="thai-stock-doctor" className={styles.doctorSection} aria-label="ตรวจแนวรับแนวต้านด่วน 3 บรรทัด">
   <div className={styles.doctorHead}>
    <div className={styles.doctorTitleGroup}>
     <span className={styles.doctorPill}>🩺 INSTANT STOCK DOCTOR · เช็คแนวรับ-แนวต้านด่วน + เสียงพูด</span>
     <h3>พิมพ์ชื่อหุ้น หรือคลิกชื่อหุ้น · รู้แนวรับ แนวต้าน จุดคัท พร้อมฟังเสียงทันที</h3>
     <p>ตอบคำถาม "แนวรับแนวต้านเท่าไหร่?" ทันทีใน 3 วินาที คำนวณโซนรับปลอดภัย เป้าต้าน TP1/TP2 และจุดคัทลอสตามโครงสร้างจริง</p>
    </div>
    <div className={styles.doctorQuotaBadge}>
     {signalAccess===true||ownerPreview?(
      <span className={styles.quotaVip}>👑 สมาชิก PRO VIP: ตรวจได้ไม่จำกัด</span>
     ):(
      <span className={styles.quotaFree}>โควตาฟรีวันนี้: {Math.max(0,3-doctorUsed)}/3 ตัว</span>
     )}
    </div>
   </div>

   <div className={styles.doctorSearchRow}>
    <div className={styles.doctorInputWrap}>
     <input
      type="text"
      className={styles.doctorInput}
      placeholder="พิมพ์ชื่อหุ้นไทย เช่น DELTA, AOT, GULF, CPALL, BDMS..."
      value={doctorInput}
      onChange={e=>setDoctorInput(e.target.value.toUpperCase())}
      onKeyDown={e=>{if(e.key==='Enter')handleRunDoctor(doctorInput);}}
     />
     <button
      type="button"
      className={styles.doctorSubmitBtn}
      disabled={doctorBusy}
      onClick={()=>handleRunDoctor(doctorInput)}
     >
      {doctorBusy?'กำลังดึงราคาจริง…':'ตรวจจุดซื้อ-ขาย ↗'}
     </button>
    </div>
    <div className={styles.doctorQuickPills}>
     <span>หุ้นยอดนิยม:</span>
     {['DELTA','ADVANC','GULF','CPALL','BDMS','KBANK','PTT','SCB'].map(sym=>(
      <button
       key={sym}
       type="button"
       className={styles.quickPillBtn}
       disabled={doctorBusy}
       onClick={()=>{setDoctorInput(sym);handleRunDoctor(sym);}}
      >
       {sym}
      </button>
     ))}
    </div>
   </div>

   {quotaExceeded&&<div className={styles.quotaAlertBox}>
    <div className={styles.quotaAlertHead}>
     <span className={styles.quotaAlertIcon}>🔒</span>
     <div>
      <strong>คุณใช้สิทธิ์ตรวจหุ้นฟรีครบ 3 ตัวสำหรับวันนี้แล้ว</strong>
      <p>ปลดล็อกการตรวจแนวรับ-แนวต้านไม่จำกัดตัว + รับการบ้านหุ้นเด่นส่งตรงเข้า LINE ทุกเย็น 17:00 น.</p>
     </div>
    </div>
    <a href="/account" className={styles.quotaUpgradeBtn}>
     สมัคร PRO VIP เพียง 399 บ./เดือน ↗
    </a>
   </div>}

   {doctorBusy&&!doctorResult&&!quotaExceeded&&(
    <article className={styles.doctorCard}>
     <div className={styles.doctorDiagnosis} data-tone="neutral">
      <strong>⏳ กำลังดึงราคาตลาดจริงและคำนวณแนวรับ-แนวต้าน ({doctorInput})…</strong>
      <p>ซิงค์ราคาล่าสุดจากตลาดหลักทรัพย์ (SET) พร้อมคำนวณโครงสร้าง EMA / ATR / กรอบ 2R</p>
     </div>
    </article>
   )}

   {doctorResult&&!quotaExceeded&&(
    <article className={styles.doctorCard}>
     {doctorResult.notInList?(
      <div className={styles.doctorDiagnosis} data-tone="yellow">
       <strong>⚠️ ไม่พบข้อมูลหุ้น "{doctorResult.symbol}" ในตลาดหลักทรัพย์</strong>
       <p>กรุณาตรวจสอบตัวสะกดชื่อย่อหุ้นไทย (เช่น DELTA, AOT, CPALL, GULF, BDMS, KBANK, PTT, TRUE, BBL)</p>
      </div>
     ):(
      <>
       <div className={styles.doctorCardHead}>
        <div className={styles.doctorStockInfo}>
         <InstrumentLogo asset={{market:'thai',symbol:doctorResult.symbol}}/>
         <div>
          <strong>{doctorResult.symbol} · {doctorResult.name}</strong>
          <small>{doctorResult.sectorLabel??doctorResult.sector??'SET'} · {doctorResult.section==='SET100'?'SET100':doctorResult.section==='MAI_INITIAL'?'mai':'หุ้นไทย'}{doctorResult.priceDay?` · ราคาจริง ${doctorResult.priceDay}`:''}</small>
         </div>
        </div>
        <div className={styles.doctorPricePill}>
         <strong>฿{n(doctorResult.price)}</strong>
         <small data-tone={doctorResult.changePercent>0?'up':doctorResult.changePercent<0?'down':'neutral'}>
          {doctorResult.changePercent>0?'+':''}{n(doctorResult.changePercent)}%
         </small>
        </div>
       </div>

       <div className={styles.doctorLevelsGrid}>
        <div className={styles.doctorLevelItem} data-tone="green">
         <span>🟢 แนวรับ (โซนซื้อปลอดภัย)</span>
         <strong>฿{n(doctorAnalysis?.support)}</strong>
         <small>แนวรับสะสม ไม่ควรไล่ราคา</small>
        </div>
        <div className={styles.doctorLevelItem} data-tone="target">
         <span>🎯 แนวต้าน 1 (เป้า 2R TP1)</span>
         <strong>฿{n(doctorAnalysis?.target1)}</strong>
         <small>แบ่งขายล็อคกำไร 50% (+{n(doctorAnalysis?.target1Pct)}%)</small>
        </div>
        <div className={styles.doctorLevelItem} data-tone="target">
         <span>🚀 แนวต้าน 2 (เป้ารันเทรนด์ TP2)</span>
         <strong>฿{n(doctorAnalysis?.target2)}</strong>
         <small>แนวต้านใหญ่ถัดไป (+{n(doctorAnalysis?.target2Pct)}%)</small>
        </div>
        <div className={styles.doctorLevelItem} data-tone="red">
         <span>🔴 จุดตัดขาดทุน (SL ห้ามต่อรอง)</span>
         <strong>หลุด ฿{n(doctorAnalysis?.stop)}</strong>
         <small>คัททันทีตามวินัย (-{n(doctorAnalysis?.stopPct)}%)</small>
        </div>
       </div>

       <div className={styles.doctorDiagnosis} data-tone={doctorAnalysis?.tone}>
        <strong>{doctorAnalysis?.title}</strong>
        <p>{doctorAnalysis?.advice}</p>
       </div>

       <div className={styles.doctorActions}>
        <button
         type="button"
         className={styles.voicePlayPrimary}
         onClick={()=>speakText(buildStockSupportResistanceSpeech({...doctorResult,...doctorAnalysis}))}
        >
         🔊 ฟังเสียงแนวรับ-แนวต้าน {doctorResult.symbol}
        </button>
        <button
         type="button"
         className={styles.secondaryActionBtn}
         onClick={()=>{
          onSelect?.(doctorResult.symbol);
          document.getElementById('section-auto-pick')?.scrollIntoView({behavior:'smooth'});
         }}
        >
         คำนวณจำนวนหุ้น &amp; เงินลงทุน (2R) ↓
        </button>
        <button
         type="button"
         className={styles.primaryActionBtn}
         onClick={()=>onSelect?.(doctorResult.symbol)}
        >
         เปิดดูกราฟเทคนิค {doctorResult.symbol} ↗
        </button>
       </div>
      </>
     )}
    </article>
   )}
  </section>

  <div className={`${styles.stats} stats shadow`}>
   <article className={styles.stat}><small>Market Regime · SET</small><strong>{regime}</strong><p>{stats?.index?`${n(stats.index.price)} · D1 ${stats.index.day}`:'ดัชนียังไม่พร้อม'}</p><small>ขึ้น {stats?.advance??'—'} / ลง {stats?.decline??'—'} / คงที่ {stats?.flat??'—'} · ชุดที่มีข้อมูล {stats?.observed??'—'}/{stats?.expected??'—'}</small></article>
   <article className={styles.stat}><small>Stage 2 Superperformance</small><strong>{stats?stats.stage2:'—'} <em>ตัว</em></strong><p>ผ่าน 7–8/8 และ RS &gt; SET</p><small>คะแนนคัดกรอง ไม่ใช่โอกาสชนะ</small></article>
   <article className={styles.stat}><small>Volume Surge</small><strong>{stats?stats.surge:'—'} <em>ตัว</em></strong><p>RVOL &gt; 1.5×</p><small>เทียบ 20 วันก่อนหน้า ไม่รวมวันปัจจุบัน</small></article>
   <article className={styles.stat}><small>RS Momentum Leaders · 63 วัน</small><div className={styles.leaders}>{stats?.rsLeaders?.length?stats.rsLeaders.map(r=><button key={r.symbol} type="button" onClick={()=>onSelect?.(r.symbol)}>{r.symbol}<span>+{n(r.excessReturnPercent)}%</span></button>):<p>รอข้อมูลหุ้นและ SET ที่ตรงวันกัน</p>}</div></article>
  </div>

  <aside className={styles.capitalGuard} aria-label="เกราะคุ้มครองเงินต้น">
   <div className={styles.guardIcon} aria-hidden="true">🛡️</div>
   <div className={styles.guardContent}>
    <strong>ระบบเกราะคุ้มครองเงินต้น (Capital Protection Guard)</strong>
    <p>พบหุ้น Stage 4 หรือ Stage 3 ที่ไม่ผ่าน Template จากข้อมูลที่โหลด <b>{avoidedCount??'—'} ตัว</b> (จากจักรวาลสแกน {stats?.observed??'—'} ตัวที่มีข้อมูล) เพื่อปกป้องพอร์ตของคุณจากการติดดอยเรื้อรัง โฟกัสเฉพาะหุ้นผู้นำที่มีโครงสร้างพร้อมวิ่ง</p>
   </div>
  </aside>


  <>
   {isUnlocked&&topFocus.length>0&&<section className={styles.focusSection} aria-label="Top 3 High Conviction Stage 2 Focus Picks">
    <div className={styles.focusHeader}>
     <span className={styles.focusBadge}>⭐ Daily High Conviction</span>
     <h3>Top 3 หุ้นทรงพลัง Stage 2 (พร้อมกรอบราคา 2R)</h3>
     <p>คัดกรองหุ้นที่มีโครงสร้างแข็งแกร่งที่สุด พร้อมคำนวณจุดเข้า จุดตัดขาดทุน (≤8%) และเป้าหมาย 2R ทันที</p>
    </div>
    <div className={styles.focusGrid}>
     {topFocus.map(item=><article key={item.symbol} className={styles.focusCard} data-selected={item.symbol===selectedSymbol}>
      <div className={styles.focusCardHead}>
       <div className={styles.focusAsset}>
        <InstrumentLogo asset={{market:'thai',symbol:item.symbol}}/>
        <div>
         <strong>{item.symbol}</strong>
         <small>{item.sector??'—'} · {item.section==='SET100'?'SET100':item.section==='MAI_INITIAL'?'mai':'—'}</small>
        </div>
       </div>
       <span className={styles.scorePill}>Score {item.score===null?'—':`${item.score}/8`}</span>
      </div>
      <div className={styles.focusLevels}>
       <div><span>จุดเข้า (Entry)</span><strong>{n(item.plan?.entry)}</strong></div>
       <div><span>Stop Loss</span><strong className={styles.stopLossText}>{n(item.plan?.stopLoss)} <small>({n(item.plan?.stopPercent)}%)</small></strong></div>
       <div><span>เป้า TP1 (2R)</span><strong className={styles.targetText}>{n(item.plan?.minimumTarget)}</strong></div>
      </div>
      <div className={styles.focusFoot}>
       <span className={styles.rsHighlight}>{item.rs?.excessReturnPercent?`RS ชนะ SET +${n(item.rs.excessReturnPercent)}%`:'Stage 2 Leader'}</span>
       <div className={styles.focusActions}>
        <button type="button" onClick={()=>speakText(buildStockSupportResistanceSpeech(item))}>🔊 ฟังแผน</button>
        {onOpenXray && <button type="button" onClick={()=>onOpenXray(item)}>🔎 X-Ray</button>}
        <button type="button" onClick={()=>onSendToSizing ? onSendToSizing(item) : onSelect?.(item.symbol)}>🎒 คำนวณไม้</button>
        <button type="button" onClick={()=>onSelect?.(item.symbol)} aria-label={`ดูกราฟ ${item.symbol}`}>ดูกราฟ ↗</button>
       </div>
      </div>
     </article>)}
    </div>
   </section>}

   {!compact && scanResults}

   <div className={styles.elevatedSizing} aria-label="โต๊ะคำนวณขนาดไม้ 2R Position Sizing">
    <div className={styles.sizingHead}>
     <strong>🎯 โต๊ะคำนวณขนาดไม้ 2R Position Sizing · {selectedSymbol}</strong>
     <small>{selected?.plan?`แผน ${selected.planFrame||'D1/4H'} · Stop ${n(selected.plan.stopPercent)}% (ควบคุมไม่เกิน 8%)`:'เลือกหุ้นจากตารางหรือ Top 3 ด้านบนเพื่อคำนวณไม้'}</small>
    </div>
    <div className={styles.sizingInputs}>
     <label>เงินจัดสรร (พอร์ต/งบต่อไม้)<input type="number" aria-label="เงินจัดสรรหุ้นไทย" min="1" value={capital} onChange={e=>setCapital(e.target.value)}/></label>
     <label>ยอมเสี่ยงต่อไม้ (Max Risk Budget)<input type="number" aria-label="งบเสี่ยงหุ้นไทย" min="1" value={risk} onChange={e=>setRisk(e.target.value)}/></label>
    </div>
    {sizing?.quantity?<div className={styles.sizingMetrics} aria-live="polite">
     <div className={styles.sizingMetric} data-accent="cyan"><span>จำนวนหุ้นที่ควรซื้อ</span><strong>{n(sizing.quantity,0)} หุ้น</strong><small>Board Lot 100 หุ้น</small></div>
     <div className={styles.sizingMetric}><span>เงินลงทุนที่ต้องใช้</span><strong>≈ ฿{n(sizing.estimatedCapital)}</strong><small>{Number(capital)>0?`${n((sizing.estimatedCapital/Number(capital))*100,1)}% ของงบจัดสรร`:'ตามสัดส่วน'}</small></div>
     <div className={styles.sizingMetric} data-accent="red"><span>ความเสี่ยงตามแผน (1R)</span><strong className={styles.stopLossText}>≈ ฿{n(sizing.estimatedRisk)}</strong><small>หากหลุดจุด Stop Loss</small></div>
     <div className={styles.sizingMetric} data-accent="green"><span>กำไรเป้าหมาย 2R (TP1)</span><strong className={styles.targetText}>+฿{n(sizing.estimatedRisk*2)}</strong><small>ขาย 50% แล้วยก Stop</small></div>
    </div>:<div className={styles.sizingNotice}>
     <span>{selected?.plan?'⚠️ เงินจัดสรรหรือความเสี่ยงที่กรอกยังไม่พอซื้อ 1 Lot (100 หุ้น) หรือตัวเลขไม่ถูกต้อง':'💡 คลิกเลือกหุ้นจาก Top 3 หรือในตารางด้านบนที่มีแผน 2R เพื่อให้ระบบคำนวณไม้ที่ปลอดภัยให้ทันที'}</span>
    </div>}
   </div>
  </>
  <details className={styles.method}><summary>ℹ เกณฑ์คัดกรอง 2R และข้อจำกัดข้อมูล (Proprietary AI Engine)</summary><p>ประมวลผลจากแท่งปิด Timeframe หลักตามรอบตลาด (SET100+mai ที่ข้อมูลครบ) · คำนวณ Stop โครงสร้างและเป้าหมายสุทธิ 2R อัตโนมัติ · ข้อมูลช่วยประกอบการตัดสินใจ ไม่ใช่คำแนะนำชักชวนลงทุน</p></details>
 </section>;
}
