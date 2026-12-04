'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,ChartNoAxesCombined,ChevronRight,Coins,DoorOpen,LockKeyhole,MessagesSquare,Plus,Send,Store} from 'lucide-react';
import {browserId} from '../../../security/browser-id.mjs';
import {items,itemImage} from '../../../community/quay/catalog.mjs';
import s from './quay.module.css';

const roomsUrl='/api/community/ro-rooms',cityUrl='/api/community/quay/city';
const labels={thai:'หุ้นไทย',dr:'DR',us:'หุ้นสหรัฐฯ',general:'คุยทั่วไป',tfex:'TFEX',open_account:'เปิดพอร์ต'};
const clock=value=>new Date(value).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const errors={MEMBERSHIP_REQUIRED:'บัญชีนี้ยังไม่มีสิทธิ์เปิดห้อง',LOGIN_REQUIRED:'เข้าสู่ระบบ LINE เพื่อใช้รายการนี้',TOO_MANY_OPEN_ROOMS:'คุณเปิดได้สองห้อง กรุณาปิดห้องเดิมก่อน',ITEM_UNAVAILABLE:'ของชิ้นนี้เปลี่ยนสถานะแล้ว',TRADE_UNAVAILABLE:'ซื้อขายไม่ได้ โปรดตรวจเหรียญ ช่องเก็บของ และสถานะร้าน',BOARD_CHANGED:'ข้อมูลสแกนเปลี่ยนแล้ว กรุณาเลือกอีกครั้ง',FORBIDDEN:'ห้องนี้จำกัดสิทธิ์การเข้าถึง',ROOM_NOT_FOUND:'ไม่พบห้องนี้'};
async function request(url,body,signal){
  const response=await fetch(url,{cache:'no-store',signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const result=await response.json();if(!response.ok)throw Error(errors[result.error]||'ทำรายการไม่สำเร็จ ลองอีกครั้ง');return result;
}
export function useCityFeed(url,interval=0){
  const [entry,setEntry]=useState(null),[version,setVersion]=useState(0);
  useEffect(()=>{
    if(!url)return;
    const controller=new AbortController();let timer,flight=false;
    async function update(){
      if(flight||controller.signal.aborted)return;
      clearTimeout(timer);
      if(!document.hidden){
        flight=true;
        try{const data=await request(url,null,controller.signal);if(!controller.signal.aborted)setEntry({url,data});}
        catch(e){if(!controller.signal.aborted)setEntry({url,error:e.message});}
        finally{flight=false;}
      }
      if(interval&&!controller.signal.aborted)timer=setTimeout(update,interval);
    }
    update();document.addEventListener('visibilitychange',update);
    return ()=>{controller.abort();clearTimeout(timer);document.removeEventListener('visibilitychange',update);};
  },[url,interval,version]);
  return {data:entry?.url===url?entry.data:null,error:entry?.url===url?entry.error:null,refresh:()=>setVersion(v=>v+1)};
}
export function useCityRooms(enabled){return useCityFeed(enabled?roomsUrl:null,12000);}
function useAction(){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function run(fn){if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}}
  return {run,busy,error};
}
function Feedback({error}){return error?<p role="alert" className={s.cityError}>{error}</p>:null;}
function Login({target='/community?panel=social'}){return <a className={s.primary} href={'/api/auth/line/start?returnTo='+encodeURIComponent(target)}>เข้าสู่ระบบ LINE</a>;}
function Loading({error,retry}){return error?<div role="alert">{error} <button className={s.secondary} onClick={retry}>ลองอีกครั้ง</button></div>:<p role="status">กำลังโหลด…</p>;}
const PROMPT_STARTERS = [
  { tag: 'thai', title: 'เช็กแนวรับ-จุดคัทหุ้นไทยตัวนี้หน่อยครับ: ' },
  { tag: 'thai', title: 'ตัวนี้ปันผลและงบปีนี้น่าเก็บ DCA ไหม? ' },
  { tag: 'us', title: 'ขอความเห็นแผนเทรดหุ้น US 2R: ' },
  { tag: 'general', title: 'มือใหม่ขอคำแนะนำการจัดพอร์ต: ' },
];

export function CityRooms({directory,roomId,openRoom,guest,gm,initialDraft,onDraftUsed,ownerGm}){
  const detail=useCityFeed(roomId?roomsUrl+'?id='+encodeURIComponent(roomId):null,4500);
  const [compose,setCompose]=useState(!!initialDraft);
  const [title,setTitle]=useState(initialDraft?.title||'');
  const [tag,setTag]=useState(initialDraft?.market||'thai');
  const [filterTag,setFilterTag]=useState('all');
  const [privateRoom,setPrivate]=useState(false);
  const [firstBody,setFirstBody]=useState('');
  const [message,setMessage]=useState('');
  const [pinned,setPinned]=useState('');
  const {run,busy,error}=useAction(),room=detail.data?.room;
  const [share,setShare]=useState(false);
  const log=useRef(null),follow=useRef(true);
  const lastMessage=detail.data?.messages.at(-1)?.id;
  const roomPath='/community?panel=social&room='+encodeURIComponent(roomId);
  useEffect(()=>{follow.current=true;setShare(false);},[roomId]);
  useEffect(()=>{if(follow.current&&log.current)log.current.scrollTop=log.current.scrollHeight;},[lastMessage]);
  async function act(action){
    const result=await request(roomsUrl,{action,roomId,title:title.trim(),tag,isPrivate:privateRoom,body:message.trim()});
    if(action==='create'){
      const newRoomId=result.roomId;
      if(firstBody.trim()&&newRoomId){
        try{await request(roomsUrl,{action:'reply',roomId:newRoomId,body:firstBody.trim()});}catch{}
      }
      setCompose(false);setTitle('');setFirstBody('');onDraftUsed();openRoom(newRoomId);
    }
    if(action==='close')openRoom('');
    if(action==='reply')follow.current=true;
    setMessage('');directory.refresh();detail.refresh();
  }
  const allRooms=directory.data?.rooms||[];
  const visibleRooms=filterTag==='all'?allRooms:allRooms.filter(r=>r.tag===filterTag);
  return <section className={s.citySection}><Feedback error={error}/>
    {roomId?<><button type="button" className={s.cityBack} onClick={()=>openRoom('')}><ArrowLeft size={15}/>กลับหน้ารวมกระทู้</button>
      {!room?<Loading error={detail.error} retry={detail.refresh}/>:<>
        <div className={s.channelHead}><span className={s.forumTagPill}>{room.tagLabel}</span> <small>โดย {room.ownerName}{room.isPrivate?' · ห้องส่วนตัว':''}</small><h3 style={{marginTop:6}}>{room.title}</h3>
        {!room.isPrivate&&<button type="button" className={s.cityBack} onClick={()=>setShare(v=>!v)} aria-expanded={share}>แชร์ลิงก์กระทู้</button>}
        {share&&<input className={s.shareRoom} aria-label="ลิงก์ห้องสนทนา" readOnly value={location.origin+roomPath} onFocus={e=>e.target.select()}/>}</div>
        <ol ref={log} className={s.chatLog} aria-label="ข้อความในห้อง" onScroll={e=>{const el=e.currentTarget;follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<32;}}>{detail.data.messages.map(m=><li key={m.id} data-own={m.own}><small>{m.senderName} · {m.senderBadge||'สมาชิก'}</small><p>{m.body}</p></li>)}</ol>
        {!detail.data.messages.length&&<p>ยังไม่มีคำตอบ พิมพ์รายละเอียดเพิ่มเติมหรือคำถามแรกด้านล่างได้เลยครับ</p>}
        {guest?<Login target={roomPath}/>:room.status!=='closed'&&<form className={s.cityForm} onSubmit={e=>{e.preventDefault();run(()=>act('reply'));}}><label>ตอบกลับในกระทู้<input value={message} maxLength={1200} required onChange={e=>setMessage(e.target.value)} placeholder="พิมพ์คำตอบหรือความคิดเห็นของคุณ…"/></label><button type="submit" className={s.primary} disabled={busy||!message.trim()}><Send size={16}/>ส่งข้อความ</button></form>}
        <div className={s.row}>{ownerGm&&!room.isPrivate&&room.status!=='closed'&&['thai','us','dr'].includes(room.tag)&&<button type="button" disabled={busy||pinned===roomId} onClick={()=>run(async()=>{await request(cityUrl,{action:'pin',roomId});setPinned(roomId);})}>{pinned===roomId?'ปักเป็นโจทย์วันนี้แล้ว':'ปักเป็นโจทย์ลงทุนวันนี้'}</button>}{gm&&room.status==='waiting'&&<button type="button" disabled={busy} onClick={()=>run(()=>act('knock'))}>GM เข้าห้อง</button>}{(room.own||gm)&&room.status!=='closed'&&<button type="button" disabled={busy} onClick={()=>run(()=>act('close'))}>ปิดกระทู้นี้</button>}</div></>}
    </>:<>
      {/* 1-Step Easy Q&A Thread Composer */}
      {!guest&&<div className={s.forumComposer}>
        <div className={s.cityLine}>
          <div>
            <strong>💬 ตั้งกระทู้ถามเรื่องหุ้น / แชร์แผนเทรด</strong>
            <small style={{display:'block',color:'#9fc0cf',fontSize:12}}>เลือกหมวด + พิมพ์คำถาม กดส่งทีเดียวเปิดกระทู้พร้อมคำถามทันที</small>
          </div>
          {!compose&&<button type="button" className={s.primary} onClick={()=>setCompose(true)}><Plus size={15}/>ตั้งกระทู้ถาม</button>}
        </div>
        {compose&&<form className={s.cityForm} style={{margin:'4px 0 0'}} onSubmit={e=>{e.preventDefault();run(()=>act('create'));}}>
          <div className={s.magicSegments} role="group" aria-label="เลือกหมวดหมู่กระทู้">
            {[['thai','🇹🇭 หุ้นไทย'],['dr','🌐 DR'],['us','🇺🇸 สหรัฐฯ'],['tfex','⚡ TFEX'],['general','💬 คุยทั่วไป']].map(([id,name])=>(
              <button key={id} type="button" aria-pressed={tag===id} onClick={()=>setTag(id)}>{name}</button>
            ))}
          </div>
          <div className={s.tickerChips} aria-label="หัวข้อสำเร็จรูป">
            {PROMPT_STARTERS.map(st=>(
              <button key={st.title} type="button" className={s.tickerChip} onClick={()=>{setTag(st.tag);setTitle(st.title);}}>✨ {st.title.slice(0,26)}…</button>
            ))}
          </div>
          <label>หัวข้อคำถาม (แสดงบนกระทู้ &amp; เหนือหัว)
            <input autoFocus value={title} minLength={3} maxLength={90} required onChange={e=>setTitle(e.target.value)} placeholder="เช่น PTT แนวรับ 34 บาท น่าทยอยเก็บไหมครับ?"/>
          </label>
          <label>รายละเอียดเพิ่มเติม (ไม่บังคับ — ส่งเป็นข้อความแรกให้อัตโนมัติ)
            <textarea value={firstBody} maxLength={1200} onChange={e=>setFirstBody(e.target.value)} placeholder="เช่น ทุนเดิมอยู่ 36 บาท ตั้งจุดคัทไว้ 33.50 ขอความเห็นเพื่อนๆ หรือ GM ครับ"/>
          </label>
          <label className={s.checkLine}><input type="checkbox" checked={privateRoom} onChange={e=>setPrivate(e.target.checked)}/>ถามแบบส่วนตัว (เห็นเฉพาะคุณกับ GM)</label>
          <div className={s.row}>
            <button type="submit" className={s.primary} style={{flex:1}} disabled={busy||title.trim().length<3}><Send size={15}/>ส่งคำถาม / ตั้งกระทู้เลย</button>
            <button type="button" className={s.secondary} onClick={()=>{setCompose(false);onDraftUsed();}}>ยกเลิก</button>
          </div>
        </form>}
      </div>}

      <div className={s.magicSegments} role="group" aria-label="กรองกระทู้ตามตลาด">
        {[['all',`ทั้งหมด (${allRooms.length})`],['thai','🇹🇭 หุ้นไทย'],['us','🇺🇸 US'],['dr','🌐 DR'],['general','💬 ทั่วไป']].map(([id,name])=>(
          <button key={id} type="button" aria-pressed={filterTag===id} onClick={()=>setFilterTag(id)}>{name}</button>
        ))}
      </div>

      {directory.data?visibleRooms.length?<div>{visibleRooms.map(r=>(
        <button type="button" className={s.forumCard} key={r.id} onClick={()=>openRoom(r.id)}>
          <div className={s.forumCardHead}>
            <span className={s.forumTagPill}>{r.isPrivate?'🔒 ส่วนตัว · ':''}{r.tagLabel}</span>
            <span className={s.forumReplyPill}><MessagesSquare size={12}/>{r.replyCount} ข้อความ</span>
          </div>
          <strong style={{fontSize:14.5,color:'#f4fbff'}}>{r.title}</strong>
          <small style={{fontSize:11.5,color:'#9ebbc9'}}>โดย {r.ownerName} · แตะเพื่อเข้าอ่านและตอบกลับ</small>
        </button>
      ))}</div>:<p className={s.cityEmpty}>ยังไม่มีกระทู้ในหมวดนี้ — กด “ตั้งกระทู้ถาม” ด้านบนเพื่อเริ่มคุยกับเพื่อนๆ ได้เลยครับ!</p>:<Loading error={directory.error} retry={directory.refresh}/>}
      {guest&&<Login/>}</>}
  </section>;
}

function MarketResearch({guest,discuss,initialMarket,selectRoom}){
  const [market,setMarket]=useState(initialMarket||'thai'),[first,setFirst]=useState(''),[second,setSecond]=useState(''),[thesis,setThesis]=useState(''),[rewardMsg,setRewardMsg]=useState('');
  const feed=useCityFeed(cityUrl+'?market='+market),{run,busy,error}=useAction(),board=feed.data;
  const rows=board?.rows||[],chosen=rows.find(r=>r.symbol===first)||rows[0],compared=rows.find(r=>r.symbol===second&&r.symbol!==chosen?.symbol)||rows.find(r=>r!==chosen);
  function choose(m){setMarket(m);setFirst('');setSecond('');setThesis('');setRewardMsg('');}
  return <section className={s.citySection}><div className={s.marketSwitch}>{['thai','dr','us'].map(id=><button key={id} aria-pressed={market===id} onClick={()=>choose(id)}>{labels[id]}</button>)}</div>
    <div className={s.cityLine}><h3>ภารกิจคัดหุ้นคู่เทียบ</h3><a href={'/'+market}>เปิดสแกน <ArrowUpRight size={16}/></a></div>
    <p className={s.questWhy}><strong>ทำไมต้องเทียบ 2 ตัว:</strong> ฝึกคัดตัวที่แข็งแกร่งกว่าจากผลสแกนจริงแทนการเข้าซื้อตามกระแส · <strong>รางวัล:</strong> รับ <strong>+15 เหรียญรวม</strong> (วันละ 1 ครั้ง/ตลาด) พร้อมบันทึกไว้นำไปคุยในสภา</p>
    {rewardMsg&&<p role="status" className={s.success}>{rewardMsg}</p>}
    {!board?<Loading error={feed.error} retry={feed.refresh}/>:<>
      {board.tasks?.map(task=><button className={s.secondary} key={task.id} onClick={()=>selectRoom(task.id)}>โจทย์ GM · {task.title}</button>)}
      {board.note&&<div className={s.savedNote}><strong>แผนวันนี้ · {board.note.chosen} ชนะ {board.note.compared}</strong><p>{board.note.thesis}</p></div>}
      {!rows.length?<div className={s.cityEmpty}>{board.status==='LOCKED'?'บัญชีนี้ยังไม่มีสิทธิ์ดูผลสแกนตลาดนี้':'ยังไม่มีผลสแกนที่มีราคาและสิทธิ์แสดงผลสำหรับตลาดนี้'}{guest&&<Login target={'/community?panel=research&market='+market}/>}</div>:<>
        {!board.note&&compared&&<form className={s.cityForm} onSubmit={e=>{e.preventDefault();run(async()=>{const res=await request(cityUrl,{action:'research',market,chosen:chosen.symbol,compared:compared.symbol,asOf:chosen.asOf,comparedAsOf:compared.asOf,thesis});if(res?.coinsEarned)setRewardMsg('บันทึกแผนแล้ว · รับ +'+res.coinsEarned+' เหรียญรวมเข้ากระเป๋าหลัก');feed.refresh();});}}>
          <div className={s.cityPair}>{[['หุ้นที่เลือกเฝ้า',chosen,setFirst],['คู่เทียบที่ตัดออก',compared,setSecond]].map(([label,sel,set],i)=><label key={label}>{label}<select value={sel.symbol} onChange={e=>set(e.target.value)}>{rows.filter(r=>!i||r!==chosen).map(r=><option key={r.symbol} value={r.symbol}>{r.symbol} · {r.price.toLocaleString('th-TH')}</option>)}</select></label>)}</div>
          <small>ข้อมูล {chosen.symbol} ณ {clock(chosen.asOf)} · {compared.symbol} ณ {clock(compared.asOf)}</small>
          <label>เหตุผลที่เลือก {chosen.symbol} เหนือ {compared.symbol} (อย่างน้อย 12 ตัวอักษร)<textarea value={thesis} minLength={12} maxLength={500} required onChange={e=>setThesis(e.target.value)} placeholder="เช่น ราคาเบรกกรอบพร้อมวอลุ่มสูงกว่าอีกตัวและมีแนวรับชัดเจน"/></label><button className={s.primary} disabled={busy}>บันทึกแผน &amp; รับ +15 เหรียญ</button></form>}
        <details className={s.researchResults}><summary>ดูผลสแกนทั้งหมด ({rows.length})</summary>
        <div className={s.cityList}>{rows.map(r=><div key={r.symbol}><ChartNoAxesCombined/><span><strong><a href={'/'+market+'?symbol='+encodeURIComponent(r.symbol)}>{r.symbol} ↗</a> · {r.price.toLocaleString('th-TH')} {market==='us'?'USD':'บาท'}</strong><small>{r.mode} · {r.source} · {clock(r.asOf)} · {r.freshness==='FRESH'?'ข้อมูลล่าสุด':'ข้อมูลย้อนหลัง'}</small></span>{!guest&&<button className={s.cityBack} onClick={()=>discuss(market,r.symbol)}>ตั้งห้อง</button>}</div>)}</div>
        </details>
      </>}<Feedback error={error}/></>}</section>;
}
function PlayerStalls({world,guest}){
  const feed=useCityFeed(cityUrl,10000),{busy,error,run}=useAction();
  const [itemId,setItem]=useState(''),[price,setPrice]=useState(10),[selling,setSelling]=useState(false);
  const [receipt,setReceipt]=useState(''),[buying,setBuying]=useState(null);
  const available=world.bag.filter(i=>!i.bound&&i.id!==world.equipped?.id),item=available.find(i=>i.id===itemId)||available[0];
  function trade(action,id){run(async()=>{await request(cityUrl,{action,operationId:browserId(),listing:id,item:item?.id,version:item?.version,price:Number(price)});feed.refresh();setSelling(false);setBuying(null);setReceipt(action==='list'?'วางขายแล้ว':action==='purchase'?'ซื้อสำเร็จ ของอยู่ในกระเป๋าแล้ว':'รับของคืนแล้ว');});}
  return <section className={s.citySection}><div className={s.cityLine}><h3>ร้านของผู้เล่น</h3>{!guest&&<button className={s.primary} onClick={()=>setSelling(!selling)}><Store size={16}/>ตั้งร้าน</button>}</div>
    {!guest&&feed.data&&<small className={s.coinCount}><Coins size={14}/>{feed.data.coins} เหรียญรวม</small>}
    {selling&&<form className={s.cityForm} onSubmit={e=>{e.preventDefault();trade('list');}}>
      {item?<><label>ของในกระเป๋า<select value={item.id} onChange={e=>setItem(e.target.value)}>{available.map(i=><option key={i.id} value={i.id}>{items[i.kind]?.name}{i.itemLevel?' +'+i.itemLevel:''}</option>)}</select></label>
      <label>ราคาขาย (เหรียญรวม)<input type="number" min="1" max="9999" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
      <button className={s.primary} disabled={busy}>ยืนยันวางขาย</button></>:<p>เก็บของจากพื้น หรือถอดของที่สวมอยู่ก่อนตั้งขาย</p>}</form>}
    <Feedback error={error}/>{receipt&&<p role="status">{receipt}</p>}
    {buying&&<div className={s.savedNote}><p>ซื้อ {items[buying.kind]?.name}{buying.level?' +'+buying.level:''} ด้วย {buying.price} เหรียญรวม</p><div className={s.row}><button disabled={busy} onClick={()=>trade('purchase',buying.id)}>ยืนยันซื้อ</button><button disabled={busy} onClick={()=>setBuying(null)}>ยกเลิก</button></div></div>}
    {!feed.data?<Loading error={feed.error} retry={feed.refresh}/>:feed.data.rows.length?<div className={s.cityList}>{feed.data.rows.map(r=><div key={r.id}><img src={itemImage(r.kind)} alt=""/><span><strong>{items[r.kind]?.name}{r.level?' +'+r.level:''}</strong><small>{r.alias} · {r.price} เหรียญ</small></span>{!guest&&<button className={s.secondary} disabled={busy||(!r.own&&r.price>feed.data.coins)} onClick={()=>r.own?trade('cancel',r.id):setBuying(r)}>{r.own?'เก็บคืน':'ซื้อ '+r.price}</button>}</div>)}</div>:<p className={s.cityEmpty}>ยังไม่มีของวางขาย ของที่ผู้เล่นนำมาตั้งร้านจะปรากฏที่นี่</p>}{guest&&<Login/>}</section>;
}
export default function QuaySocial({directory,roomId,openRoom,initialTab='rooms',initialMarket,initialSymbol,world,viewer,ready,children}){
  const [tab,setTab]=useState(initialTab==='stalls'||initialTab==='people'?initialTab:'rooms'),[draft,setDraft]=useState(initialSymbol?{market:initialMarket,symbol:initialSymbol,title:'คุยแผน '+initialSymbol}:null);
  const tabs=[['rooms','ห้องคุย',MessagesSquare],['stalls','ร้านผู้เล่น',Store],['people','คนในลาน',DoorOpen]];
  return <><nav className={s.cityTabs} aria-label="กิจกรรมเมือง">{tabs.map(([id,label,Icon])=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}><Icon size={17}/>{label}</button>)}</nav>
    {!ready?<p className={s.citySection}>กำลังเข้าเมือง…</p>:tab==='rooms'?<CityRooms directory={directory} roomId={roomId} openRoom={openRoom} guest={!viewer.authenticated} gm={false} ownerGm={false} initialDraft={draft} onDraftUsed={()=>setDraft(null)}/>:tab==='stalls'?<PlayerStalls world={world} guest={!viewer.authenticated}/>:children}</>;
}
