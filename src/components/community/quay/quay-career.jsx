'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Activity,BookOpen,Building2,ChartCandlestick,Coins,FlaskConical,LockKeyhole,Medal,Radio,RotateCcw,Sparkles,Users,Zap} from 'lucide-react';
import {browserId} from '../../../security/browser-id.mjs';
import {careers,careerFor,CAREER_XP,CLASS_CAPITAL,REBIRTH_CAPITAL,deals,perks,makeSpecialties} from '../../../community/quay/career-catalog.mjs';
import s from './quay.module.css';

const url='/api/community/quay/career';
const glyphs={chart:ChartCandlestick,book:BookOpen,coins:Coins,bolt:Zap,signal:Radio,building:Building2};
const tabs=[['tracks','สายอาชีพ',Medal],['events','รอบตลาด',Activity],['research','วิจัย',FlaskConical],['fund','กองทุน',Users]];
const errorText={
  CHECK_ANSWER:'ลองคำนวณหรือทบทวนอีกครั้ง',LESSON_CLOSED:'บทฝึกรอบนี้เสร็จแล้ว ลองเปิดสมุดใหม่',
  CAREER_LOCKED:'เรียนพื้นฐานและผ่านเงื่อนไขก่อนเลือกสาย',TRAINING_REQUIRED:'ทำบทเรียนพื้นฐานก่อนเริ่มกิจกรรม',
  EVENT_CLOSED:'คุณเล่นรอบนี้แล้ว หรือหมดเวลาย้อนเล่น',EVENT_MODE_LOCKED:'รูปแบบนี้ต้องปลดล็อกสายเก็งกำไร',
  NO_MARKET_XP:'สมุดแผนยังไม่มีแต้มใหม่ให้รับ',INCOME_LOCKED:'ร่วมรอบตลาดวันนี้ก่อนรับดอกผล',
  RESEARCH_LOCKED:'เลือกสายอาชีพและเตรียมข้อมูลวิจัยก่อน',RESEARCH_WAITING:'งานวิจัยยังไม่เสร็จ',
  REBIRTH_LOCKED:'ทบทวนเงื่อนไขจุติและความสามารถที่เลือก',CAREER_CHANGED:'สถานะเพิ่งเปลี่ยน กำลังโหลดข้อมูลล่าสุด',
  FUND_LOGIN_REQUIRED:'เข้าสู่ระบบเพื่อเล่นกองทุนกับเพื่อน',FUND_CODE_INVALID:'ระบุรหัสเชิญ 10 ตัวให้ครบ',
  FUND_NAME_INVALID:'ตั้งชื่อกองทุน 2–28 ตัวอักษร',FUND_UNAVAILABLE:'รหัสเชิญนี้ใช้ไม่ได้ หรืออยู่ในกองทุนแล้ว',
  ALREADY_IN_FUND:'คุณมีกองทุนอยู่แล้ว',FUND_BALANCE_LOW:'ทุนจำลองไม่ถึง 1,000 เครดิต',
  FUND_OWNER_REQUIRED:'เจ้าของกองทุนเป็นผู้ปิดดีล',FUND_QUORUM_REQUIRED:'ดีลต้องมีผู้เห็นชอบอย่างน้อยสองบัญชีและทุนกองเพียงพอ',
  FUND_VOTE_CLOSED:'รอบโหวตนี้ปิดแล้ว หรือคุณลงคะแนนไว้แล้ว',
};
const count=value=>Number(value||0).toLocaleString('th-TH');
const time=value=>value?new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'}).format(value):'—';

export default function QuayCareer({onMarket}){
  const [tab,setTab]=useState('tracks'),[data,setData]=useState(null),[error,setError]=useState('');
  const [feedback,setFeedback]=useState(''),[busy,setBusy]=useState(false),[selection,setSelection]=useState(null);
  const [policy,setPolicy]=useState({}),[name,setName]=useState(''),[invite,setInvite]=useState(''),[confirmed,setConfirmed]=useState(false);
  const [now,setNow]=useState(Date.now);
  const intent=useRef(null);
  const dataRequest=useRef(null);
  const inFlight=useRef(false);
  const refresh=useCallback(async()=>{
    dataRequest.current?.abort();
    const controller=new AbortController();
    dataRequest.current=controller;
    try{
      const response=await fetch(url,{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('UNAVAILABLE');
      const next=await response.json();
      if(!controller.signal.aborted){setData(next);setError('');setNow(next.career.serverTime);}
    }catch(cause){
      if(!controller.signal.aborted)setError('โหลดสมุดอาชีพไม่ได้ ลองเปิดใหม่อีกครั้ง');
    }
  },[]);
  useEffect(()=>{void refresh();return()=>dataRequest.current?.abort();},[refresh]);
  const research=data?.career?.research;
  useEffect(()=>{
    if(!research||!data?.career?.serverTime)return;
    const offset=data.career.serverTime-Date.now();
    const timer=setInterval(()=>setNow(Date.now()+offset),1000);
    return()=>clearInterval(timer);
  },[research,data?.career?.serverTime]);
  async function send(payload){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setError('');setFeedback('');
    const key=JSON.stringify(payload);
    if(intent.current?.key!==key)intent.current={key,operation:browserId()};
    try{
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,operation:intent.current.operation})});
      const next=await response.json();
      if(!response.ok){
        intent.current=null;
        if(next.error==='CAREER_CHANGED'){await refresh();}
        setError(errorText[next.error]||'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง');
        return;
      }
      intent.current=null;setData(next);setNow(next.career.serverTime);setFeedback(next.message);
      if(payload.type==='rebirth'){setConfirmed(false);setSelection(null);}
    }catch{setError('การเชื่อมต่อขัดข้อง กดปุ่มเดิมเพื่อตรวจรายการอีกครั้ง');}
    finally{inFlight.current=false;setBusy(false);}
  }
  if(!data)return <section className={s.detail}><p role="status">{error||'กำลังเปิดสถาบันอาชีพ…'}</p>{error&&<button className={s.secondary} onClick={refresh}>ลองอีกครั้ง</button>}</section>;
  const {career,fund,guest}=data;
  const selected=careerFor(selection||career.path)||careers[0];
  const progressMax=career.nextXp||CAREER_XP.at(-1);
  const seconds=Math.max(0,Math.ceil((research?.readyAt-now)/1000));
  return <section className={s.careerHall} aria-label="สถาบันอาชีพ">
    <div className={s.careerBanner}>
      <div><span>สถาบันอาชีพ NUGAOM</span><h3>{career.title}</h3>{career.prestige&&<small><Sparkles size={14}/> {career.prestige} · จุติ {career.rebirths} รอบ</small>}</div>
      <div className={s.careerBalance}><small>ทุนจำลอง</small><strong>{count(career.balance)}</strong><span>เครดิต</span></div>
      <label className={s.careerXp}><progress max={progressMax} value={Math.min(career.xp,progressMax)}/><span>{count(career.xp)} XP{career.nextXp?' / '+count(career.nextXp):' · ขั้นสูงสุด'}</span></label>
    </div>
    <nav className={s.tabs} aria-label="กิจกรรมอาชีพ">{tabs.map(([id,label,Icon])=><button key={id} aria-pressed={tab===id} onClick={()=>{setTab(id);setError('');setFeedback('');}}><Icon size={15}/> {label}</button>)}</nav>
    {error&&<p role="alert" className={s.paperNote}>{error}</p>}
    {feedback&&<p role="status" className={s.paperNote}>{feedback}</p>}
    {tab==='tracks'&&<>
      {career.lesson&&<div className={s.detail}>
        <span className={s.kicker}>{career.trained?'บทเรียนสายอาชีพ · วันละครั้ง':'บทเรียนเริ่มต้น · 80 XP'}</span>
        <h3>{career.lesson.question}</h3>
        <div className={s.answers}>{career.lesson.options.map((answer,index)=><button key={answer} disabled={busy} onClick={()=>send({type:'lesson',lesson:career.lesson.id,answer:index})}>{answer}</button>)}</div>
      </div>}
      <div className={s.careerGrid}>{careers.map(track=>{
        const Icon=glyphs[track.icon];
        return <button key={track.id} data-career={track.id} aria-pressed={selected.id===track.id} onClick={()=>setSelection(track.id)} style={{'--track-accent':track.accent}}>
          <Icon size={19}/><span><strong>{track.label}</strong><small>{track.titles[0]}</small></span>{career.path===track.id&&<Medal size={14}/>}
        </button>;
      })}</div>
      <div className={s.careerTrack}>
        <h3>{selected.label}</h3><p>{selected.focus}</p><small>{selected.skill}</small>
        <ol>{selected.titles.map((title,index)=><li key={title} data-current={career.path===selected.id&&career.rank===index+1}>
          <span>{index+1}</span><strong>{title}</strong><small>{count(CAREER_XP[index])} XP</small>
        </li>)}</ol>
        {!career.path?<button disabled={!career.canChoose||busy} className={s.primary} onClick={()=>send({type:'choose',path:selected.id})}>เลือก {selected.titles[0]}</button>:
          career.path===selected.id?<small>สายที่กำลังเล่น</small>:<small><LockKeyhole size={13}/> เลือกสายใหม่ได้หลังจุติ</small>}
        {!career.path&&!career.canChoose&&<p>ทำบทเรียนให้ครบ 60 XP และมีทุนจำลองอย่างน้อย {count(CLASS_CAPITAL)} เครดิต</p>}
      </div>
      <div className={s.row}>
        {career.unclaimedXp>0&&<button className={s.secondary} disabled={busy||!career.trained} onClick={()=>send({type:'importXp'})}>รับ {count(career.unclaimedXp)} XP จากสมุดแผน</button>}
        <button className={s.secondary} onClick={onMarket}>ไปภารกิจหุ้นจริง</button>
      </div>
      <details className={s.detail}><summary>จุติและเริ่มพอร์ตใหม่</summary>
        <p>จุติได้เมื่อถึงอาชีพขั้น 4 พร้อมทุน {count(REBIRTH_CAPITAL)} เครดิต หรือเมื่อพอร์ตจำลองหมดและมีอย่างน้อย 220 XP รับฉายาเดิมในรูปแบบจุติและเลือกสกิลถาวรในเกม</p>
        <p>รอบใหม่เริ่มด้วย 100,000 เครดิตและ XP 0 รายงานวิจัยและสมุดแผนหุ้นจริงยังเปิดดูได้</p>
        {career.canRebirth?<><label className={s.careerConfirm}><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/> ยืนยันเริ่มพอร์ตและอาชีพรอบใหม่</label>
          <div className={s.row}>{perks.map(perk=><button key={perk.id} title={perk.description} disabled={!confirmed||busy||career.perks[perk.id]>=3}
            className={s.primary} onClick={()=>send({type:'rebirth',perk:perk.id})}><RotateCcw size={16}/> จุติ · {perk.name}</button>)}
            {career.perksMastered&&<button className={s.primary} disabled={!confirmed||busy} onClick={()=>send({type:'rebirth',perk:'honor'})}>จุติรอบเกียรติยศ</button>}
          </div></>:
          <small>{research?'รับรายงานวิจัยที่ค้างอยู่ก่อนจุติ':'ทำเงื่อนไขอาชีพและทุนเพื่อปลดล็อก'}</small>}
      </details>
    </>}
    {tab==='events'&&<div className={s.careerStack}>
      <p>รอบจำลองถัดไป {time(career.nextRoundAt)} ย้อนเล่นได้ 48 ชั่วโมง ผลของแต่ละรอบจะเข้าพอร์ตเมื่อคุณเลือกส่งแผนในเกม</p>
      {career.incomeReady&&<button className={s.primary} disabled={busy} onClick={()=>send({type:'income'})}><Coins size={17}/> รับดอกผลจำลองวันนี้</button>}
      {career.rounds.map(round=>{
        const result=career.events.find(item=>item.id===round.id);
        const mode=policy[round.id]||'reserve';
        return <article className={s.detail} key={round.id}>
          <span className={s.kicker}>เหตุการณ์สมมุติ · {time(round.at)}</span><h3>{round.name}</h3><p>{round.detail}</p>
          {result?<p>ส่งแผนแล้ว · {result.delta>0?'+':''}{count(result.delta)} เครดิต · 35 XP</p>:<>
            <div className={s.choiceList}>{makeSpecialties.map(option=><div key={option.id}><button disabled={option.id==='leverage'&&career.path!=='risk'} aria-pressed={mode===option.id}
              onClick={()=>setPolicy(old=>({...old,[round.id]:option.id}))}><span><strong>{option.name}</strong><small>{option.detail}</small></span></button></div>)}</div>
            <button className={s.primary} disabled={!career.trained||busy} onClick={()=>send({type:'event',round:round.id,mode})}>ทดลองกับพอร์ตจำลอง</button>
          </>}
        </article>;
      })}
    </div>}
    {tab==='research'&&<div className={s.careerStack}>
      <div className={s.detail}><h3>สถานีวิจัย</h3><p>ข้อมูล {count(career.fragments)} ชิ้น · เริ่มงานใช้ 1 ชิ้นจากบทเรียนหรือรอบตลาด</p>
      {research?<><p>วารสาร {careerFor(research.path)?.label} · {seconds?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'พร้อมรับ'}</p>
        <button disabled={seconds>0||busy} className={s.primary} onClick={()=>send({type:'collect'})}>รับบทวิเคราะห์ {research.quality}</button></>:
        <button disabled={!career.path||career.fragments<1||busy} className={s.primary} onClick={()=>send({type:'research'})}>เริ่มวิจัย</button>}
      </div>
      {career.reports.map(report=><details key={report.claimedAt} className={s.detail}><summary>{report.quality} · {careerFor(report.path)?.label}</summary><p>{report.question}</p><p>{report.insight}</p></details>)}
    </div>}
    {tab==='fund'&&<div className={s.careerStack}>
      <p>กองทุนเพื่อนสูงสุด 8 คน ใช้เครดิตจำลองและดีลบริษัทสมมุติ</p>
      {guest?<a className={s.primary} href="/api/auth/line/start?returnTo=%2Fcommunity">เข้าสู่ระบบ LINE เพื่อเล่นกับเพื่อน</a>:!fund?<>
        <div className={s.detail}><h3>ตั้งกองทุน</h3><label className={s.label}>ชื่อกองทุน<input maxLength={28} value={name} onChange={event=>setName(event.target.value)}/></label>
          <button className={s.primary} disabled={!career.path||busy||name.trim().length<2} onClick={()=>send({type:'fundCreate',name})}>ตั้งกองทุนจำลอง</button></div>
        <div className={s.detail}><h3>เข้ากองทุนเพื่อน</h3><label className={s.label}>รหัสเชิญ<input maxLength={10} value={invite} onChange={event=>setInvite(event.target.value.toUpperCase())}/></label>
          <button className={s.secondary} disabled={!career.path||busy||invite.trim().length!==10} onClick={()=>send({type:'fundJoin',invite})}>เข้าร่วมกองทุน</button></div>
      </>:<>
        <div className={s.detail}><h3>{fund.name}</h3><p>รหัสเชิญ <strong>{fund.invite}</strong> · สมาชิก {fund.members}/8</p><p>ทุนกอง {count(fund.balance)} เครดิต</p><button className={s.secondary} disabled={busy} onClick={refresh}>อัปเดตผลโหวต</button></div>
        {fund.settled&&<p role="status" className={s.paperNote}>ปิดดีลวันนี้แล้ว · {deals.find(deal=>deal.id===fund.settled.deal)?.name}</p>}
        {deals.map(deal=>{
          const tally=fund.tally.find(item=>item.deal===deal.id);
          return <article className={s.detail} key={deal.id}><h3>{deal.name}</h3><p>{deal.description}</p><small>ใช้ทุนกอง {count(deal.cost)} เครดิต · {count(tally?.votes)} โหวต</small>
            <div className={s.row}><button className={s.secondary} disabled={busy||!!fund.own||!!fund.settled||career.balance<1000}
              onClick={()=>send({type:'fundVote',day:career.day,deal:deal.id})}>{fund.own===deal.id?'โหวตแล้ว':'โหวตและสมทบ 1,000'}</button>
              {fund.owner&&<button className={s.primary} disabled={busy||!!fund.settled||(tally?.votes||0)<2||fund.balance<deal.cost}
                onClick={()=>send({type:'fundSettle',day:career.day,deal:deal.id})}>ปิดดีล</button>}
            </div>
          </article>;
        })}
      </>}
    </div>}
  </section>;
}
