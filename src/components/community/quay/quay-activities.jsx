'use client';
import { useEffect,useState } from 'react';
import { Bell, ChartCandlestick, ChevronRight, ExternalLink, Gift, Landmark, NotebookPen, Shield } from 'lucide-react';
import { itemImage,items,missions } from '../../../community/quay/catalog.mjs';
import { boxPool,fieldRank,fieldRanks,marketLessons } from '../../../community/quay/progress.mjs';
import { atlasRoot } from '../../../community/quay/terrain.mjs';
import { calculatePositionSize } from '../../../risk/calculator.mjs';
import { useMonitor } from '../../monitor/monitor-provider.jsx';
import s from './quay.module.css';

export function useQuayBroadcasts(){
  const [announcements,setAnnouncements]=useState([]);
  useEffect(()=>{
    let active=true, pending=false;
    async function refresh(){
      if(document.hidden||pending)return;
      pending=true;
      try{
        const response=await fetch('/api/community/broadcasts',{cache:'no-store'});
        if(response.ok){const update=await response.json();if(active)setAnnouncements(update.broadcasts||[]);}
      }catch{}finally{pending=false;}
    }
    refresh();
    const timer=setInterval(refresh,18000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
  },[]);
  return announcements;
}

export function QuayRewards({world,completed,act,busy}){
  const rank=fieldRank(completed);
  return <div className={s.panelBody}>
    <div className={s.rankSteps} aria-label="การเติบโตของนักเดินทาง">{fieldRanks.map(step=><div key={step.id} data-current={step.id===rank.id}>
      <img src={atlasRoot+'face-hero-'+step.id+'.webp'} alt=""/>
      <strong>{step.name}</strong><small>{step.minimum ? 'ส่ง '+step.minimum+' ภารกิจ' : 'พร้อมเล่น'}</small>
    </div>)}</div>
    <h3>กล่องรางวัลภาคสนาม</h3>
    <p>ส่งภารกิจสำเร็จเพื่อเปิดกล่องฟรี ภารกิจละหนึ่งครั้ง</p>
    <div className={s.rewardOdds}>{boxPool.map(item=><span key={item.kind}><img src={itemImage(item.kind)} alt=""/>{item.label} {item.percent}%</span>)}</div>
    <div className={s.destinations}>{missions.map(mission=>{
      const completed=world.contracts.some(contract=>contract.id===mission.id&&contract.completed);
      const opened=world.boxes?.find(box=>box.mission===mission.id);
      return <button type="button" key={mission.id} disabled={busy||!completed||!!opened} data-box={mission.id} onClick={()=>act({type:'openBox',mission:mission.id},'เปิดกล่องแล้ว · ดูของที่ได้รับในกระเป๋า')}>
        <Gift/><span>{mission.title}<small>{opened?'ได้รับ '+items[opened.kind].name:completed?'เปิดกล่องฟรี':'ส่งภารกิจเพื่อปลดล็อก'}</small></span><ChevronRight/>
      </button>;
    })}</div>
  </div>;
}

const links=[
  ['/thai','สแกนหุ้นไทย','หาหุ้นสำหรับศึกษาต่อ',ChartCandlestick],
  ['/tfex','TFEX Intelligence','ดูกราฟและสมุดแผน TFEX',Landmark],
  ['/risk','คำนวณขนาดสถานะ','ตรวจวงเงินและความเสี่ยงก่อนวางแผน',Shield],
];
function FieldPlan(){
  const [plan,setPlan]=useState({capital:'10000',riskPercent:'1',entryPrice:'28.00',stopLossPrice:'27.60'});
  const size=calculatePositionSize({...plan,market:'thai'});
  return <details className={s.detail}>
    <summary>ลองวางแผนหุ้นไทยในเกม</summary>
    <div className={s.planFields}>{[['capital','เงินทุนจำลอง'],['riskPercent','เสี่ยงต่อแผน (%)'],['entryPrice','ราคาเข้า (บาท)'],['stopLossPrice','จุดตัดขาดทุน (บาท)']].map(([key,label])=>
      <label className={s.label} key={key}>{label}<input type="number" min="0.01" step="0.01" inputMode="decimal" value={plan[key]}
        onChange={event=>setPlan(previous=>({...previous,[key]:event.target.value}))}/></label>)}</div>
    {size.isValid?<p role="status">ขนาดสถานะ {size.units.toLocaleString('th-TH')} หุ้น · งบเสี่ยง {size.riskAmount.toLocaleString('th-TH')} บาท · เป้า 2R ที่ {size.targetPrice.toLocaleString('th-TH')} บาท</p>:<p role="status">{size.error}</p>}
    <small>ตัวอย่างคำนวณใช้ล็อต 100 หุ้นและค่าธรรมเนียมประมาณ 0.157% ต่อฝั่ง</small>
  </details>;
}
export function QuayInvestment({world,busy,act,onMissions}){
  return <div className={s.panelBody}>
    <div className={s.destinations}>
      <button onClick={onMissions}><NotebookPen/><span>ลงมือทำภารกิจลงทุน<small>ฝึกขนาดสถานะ วอลุ่ม และการจัดสัดส่วน</small></span><ChevronRight/></button>
      {links.map(([href,label,sub,Icon])=><a href={href} key={href}><Icon/><span>{label}<small>{sub}</small></span><ExternalLink/></a>)}
    </div>
    <FieldPlan/>
    <section className={s.detail} aria-label="ทายเลขท้ายตลาด">
      <span className={s.kicker}>ตลาดจำลอง · เล่นฟรี</span><h3>ทายเลขท้ายตลาด</h3>
      <p>เลือกหลักสุดท้ายของทศนิยมสองตำแหน่ง รับผลจำลองทันที เลือกได้หนึ่งครั้งต่อรอบต่อวัน</p>
      {marketLessons.map(lesson=>{
        const pick=world.picks?.find(item=>item.round===lesson.id);
        return <section key={lesson.id} data-prediction={lesson.id} className={s.predictionRound}>
          <h4>{lesson.name} · {lesson.index}</h4>
          {pick?<p role="status">ปิดจำลอง {(pick.closingCents/100).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2})} · คุณเลือก {pick.digit} · {pick.closingCents%10===pick.digit?'ทายถูก':'ลองอีกรอบพรุ่งนี้'}</p>:
          <div className={s.digits}>{Array.from({length:10},(_,digit)=><button aria-label={lesson.name+' เลข '+digit} key={digit} disabled={busy} onClick={()=>act({type:'guess',round:lesson.id,digit})}>{digit}</button>)}</div>}
        </section>;
      })}
    </section>
  </div>;
}
export function QuayAnnouncements({announcements}){
  const monitor=useMonitor();
  return <div className={s.panelBody}>
    {announcements.length ? <div className={s.announcementList}>{[...announcements].reverse().map(note=>
      <article key={note.id}><header><Bell size={16}/><strong>GM {note.alias}</strong><time dateTime={note.createdAt}>{new Date(note.createdAt).toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'})}</time></header><p>{note.body}</p><button className={s.secondary} onClick={()=>monitor?.speak?.('ประกาศจากจีเอ็ม '+note.alias+' '+note.body,undefined,()=>true,'city-gm-replay:'+note.id)}>ฟังประกาศ</button></article>)}</div>:
      <p className={s.empty}>ยังไม่มีประกาศ GM ในช่วง 15 นาทีล่าสุด</p>}
  </div>;
}
