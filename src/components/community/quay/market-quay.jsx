'use client';
import { useEffect,useRef,useState } from 'react';
import { Anchor, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Backpack, Bell, ChartCandlestick, Check, ChevronRight, Compass, Footprints, Gift, Hammer, Hand, House, Landmark, Map, MessagesSquare, Minus, Plus, ScrollText, Settings2, Signpost, Swords, UserRound, Users, Volume2, VolumeX, X } from 'lucide-react';
import { jobMeta } from '../../../community/progression.mjs';
import { atlasRoot,distance } from '../../../community/quay/terrain.mjs';
import { items,itemImage,missions,restSpot,station,workshops,cityZones,otherZone,researchDesk } from '../../../community/quay/catalog.mjs';
import QuayRpg,{LuckyCatWidget,useQuayRpg} from './quay-rpg.jsx';
import QuayCharacter from './quay-character.jsx';
import QuayMarketDesk from './quay-market-desk.jsx';
import {browserId} from '../../../security/browser-id.mjs';
import HarborHeader from './harbor-header.jsx';
import QuaySocial,{useCityRooms} from './quay-social.jsx';
import GmStudio from './quay-gm-studio.jsx';
import QuayScene from './quay-scene.jsx';
import useDistrict from './use-district.js';
import { fieldRank, upgradeable } from '../../../community/quay/progress.mjs';
import { QuayAnnouncements, QuayInvestment, QuayRewards, useQuayBroadcasts } from './quay-activities.jsx';
import {useMonitor} from '../../monitor/monitor-provider.jsx';
import s from './quay.module.css';

const panels={rpg:'อุปกรณ์นักลงทุน',missions:'สมุดภารกิจ',bag:'กระเป๋าภาคสนาม',character:'ตัวละครและคู่หู',map:'แผนที่และสถานที่',station:'โต๊ะนายทะเบียน',bench:'ม้านั่งริมน้ำ',settings:'เมนูเมือง',social:'สภานักลงทุน',rewards:'รางวัลและเลเวล',invest:'หอฝึกลงทุน',workshop:'โรงช่างของสะสม',gm:'ประกาศ GM',marketBoard:'กระดานสแกนตลาด'};
const nav=[['missions','ภารกิจ',ScrollText],['bag','กระเป๋า',Backpack],['character','ตัวละคร',UserRound],['map','แผนที่',Map],['invest','ลงทุน',ChartCandlestick]];
const iconsFor={rpg:Swords,missions:ScrollText,bag:Backpack,character:UserRound,map:Map,station:Landmark,bench:Footprints,settings:Settings2,social:Users,rewards:Gift,invest:ChartCandlestick,workshop:Hammer,gm:Bell,marketBoard:ChartCandlestick};
function Dialog({panel,onClose,children}){
  const ref=useRef(null);
  useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close();},[]);
  const Icon=iconsFor[panel], monitor=useMonitor(), note=monitor?.gmToast;
  return <dialog ref={ref} className={s.dialog} onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose();}} aria-labelledby="quay-dialog-title">
    <div className={s.sheet}><HarborHeader title={panels[panel]} Icon={Icon} onClose={onClose} radio={panel==='gm'}/>
      {note&&<aside className={s.radioFlash} role="status"><Bell size={16}/><div><strong>GM {note.alias}</strong><p>{note.body}</p><a href={note.href}>เปิดประกาศ ↗</a> <button onClick={()=>monitor.playGm(note)}>ฟังเสียง</button></div><button aria-label="ปิดแจ้งเตือน GM" onClick={monitor.dismissToast}><X size={17}/></button></aside>}
      {children}</div>
  </dialog>;
}
function Dpad({scene}){
  return <div className={s.dpad} aria-label="ปุ่มเดิน">{[[0,-1,'เดินขึ้น',ArrowUp],[-1,0,'เดินซ้าย',ArrowLeft],[1,0,'เดินขวา',ArrowRight],[0,1,'เดินลง',ArrowDown]].map(([dx,dy,label,Icon],i)=><button key={label} className={s['d'+i]} aria-label={label}
    onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);scene.current.direction(dx,dy);}}
    onPointerUp={()=>scene.current.release()} onLostPointerCapture={()=>scene.current.release()} onClick={e=>{if(e.detail===0)scene.current.step(dx,dy);}}><Icon size={16}/></button>)}</div>;
}
export default function MarketQuay({snapshot,initialArea,initialRoom,initialMarket,initialSymbol,autoScan=false}) {
  const [viewer,setViewer]=useState(snapshot.viewer),[pet,setPet]=useState(snapshot.petCompanion);
  const {world,live,clock,send,connection,notice,setNotice}=useDistrict(viewer);
  const announcements=useQuayBroadcasts();
  const directory=useCityRooms(connection==='ready');
  const [roomId,setRoomId]=useState(initialRoom||''),[socialTab,setSocialTab]=useState(['stalls','research'].includes(initialArea)?initialArea:'rooms');
  function city(tab='rooms',id=''){setRoomId(id);setSocialTab(tab);setPanel('social');}
  const zone=cityZones[world.district]||cityZones.quay, atMarket=zone.id==='market';
  const destination=otherZone(zone.id);
  const travel=()=>go(zone.gate,{kind:'travel',district:destination.id});
  const desk=()=>go(researchDesk,{kind:'marketBoard'});
  const initialRpg=initialArea==='rpg'||initialArea==='arena';
  const [rpgTab,setRpgTab]=useState(initialArea==='arena'?'arena':'loadout');
  const [launchScan,setLaunchScan]=useState(autoScan);
  const [panel,setPanel]=useState(initialRpg?'rpg':['social','research','stalls'].includes(initialArea)?'social':initialArea?'character':''),[selected,setSelected]=useState('risk'),[marked,setMarked]=useState(''),[target,setTarget]=useState(null),[bagId,setBagId]=useState(null);
  const [characterArea,setCharacterArea]=useState(initialRpg?undefined:initialArea);
  const [busy,setBusy]=useState(false),working=useRef(false),scene=useRef(null);
  const [muted,setMuted]=useState(true),[zoom,setZoom]=useState(1),[answerMsg,setAnswerMsg]=useState('');
  const [dpad,setDpad]=useState(false);
  useEffect(()=>{try{setMuted(localStorage.getItem('quay.audio')!=='on');setDpad(localStorage.getItem('quay.pad')==='on');}catch{}},[]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),5000);return ()=>clearTimeout(t);},[notice,setNotice]);
  const appearance=world.self.look, job=jobMeta(appearance.job), guest=world.guest, contract=id=>world.contracts.find(m=>m.id===id);
  const done=world.contracts.filter(m=>m.completed).length;
  const claimable=done-(world.boxes?.length||0);
  const rank=fieldRank(done);
  const active=missions.find(m=>m.id===marked&&!contract(m.id)?.completed)||missions.find(m=>contract(m.id)&&!contract(m.id).completed)||missions.find(m=>!contract(m.id)?.completed);
  const hasClue=m=>world.bag.some(i=>i.bound&&i.kind===m.kind);
  const clue=m=>world.ground.find(i=>i.bound&&i.kind===m.kind);
  const nextPlace=active&&contract(active.id)?(hasClue(active)?station:clue(active)||active.point):null;
  const currentMission=missions.find(m=>m.id===selected)||missions[0];
  const selectedItem=world.bag.find(i=>i.id===bagId)||world.bag[0];
  const localNotice=text=>setNotice(text);
  function open(name){setAnswerMsg('');if(name==='missions'&&atMarket){desk();return;}if(name==='missions'&&active)setSelected(active.id);setPanel(name);}
  function openCareer(){setCharacterArea('class');open('character');}
  function go(point,action){setPanel('');setTarget(point);scene.current.walk(point,action);}
  async function act(payload,success){
    if(working.current)return false;
    working.current=true;setBusy(true);
    try{const ok=await send(payload);if(ok&&success)localNotice(success);return ok;}
    finally{working.current=false;setBusy(false);}
  }
  async function accept(m){
    if(await act({type:'accept',mission:m.id},'รับงานแล้ว · ตามเครื่องหมายไปเก็บหลักฐาน')){setMarked(m.id);setSelected(m.id);setPanel('');setTarget(m.point);}
  }
  function guideTo(m){
    setMarked(m.id);setSelected(m.id);
    if(hasClue(m)){go(station,{kind:'station',mission:m.id});return;}
    const ground=clue(m);
    if(ground) go(ground,{kind:'item',item:ground});
    else localNotice('กำลังค้นหาตำแหน่งหลักฐาน');
  }
  function interact(action){
    setTarget(null);
    if(action.kind==='item'){void act({type:'pickup',item:action.item.id,version:action.item.version},'เก็บ'+items[action.item.kind].name+'เข้ากระเป๋าแล้ว');return;}
    if(action.kind==='travel'){void act({type:'travel',district:action.district});return;}
    if(action.kind==='station'){setSelected(action.mission||missions.find(m=>contract(m.id)&&!contract(m.id).completed&&hasClue(m))?.id||active?.id||'risk');}
    setAnswerMsg('');setPanel(action.kind);
  }
  function nearest(here){
    const landmarks=atMarket?[{point:researchDesk,action:{kind:'marketBoard'}}]:[
      {point:station,action:{kind:'station'}},{point:restSpot,action:{kind:'bench'}},...workshops.map(point=>({point,action:{kind:point.id}})),
    ];
    const choices=[...live.current.ground.map(item=>({point:item,action:{kind:'item',item}})),...landmarks,
      {point:zone.gate,action:{kind:'travel',district:destination.id}}];
    choices.sort((a,b)=>distance(here,a.point)-distance(here,b.point));
    const nearest=choices[0];if(distance(here,nearest.point)>180){localNotice('แตะวัตถุบนพื้นหรือเลือกจุดหมายจากแผนที่');return;}
    go(nearest.point,nearest.action);
  }
  async function submit(m,index){
    const ok=await act({type:'submit',mission:m.id,answer:index});
    if(ok){setAnswerMsg(m.explain);localNotice('ส่งงานสำเร็จ · ได้รับ'+items[m.reward].name);setMarked('');}
    else if(index!==m.correct)setAnswerMsg(m.hint);
  }
  async function memberRequest(url,method,body){
    const response=await fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json();if(!response.ok)throw Error(data.error);return data;
  }
  async function accountAction(fn){
    if(working.current)return;working.current=true;setBusy(true);
    try{await fn();}catch{localNotice('บันทึกไม่ได้ โปรดตรวจสิทธิ์ ยอดเหรียญ และการเชื่อมต่อ');}
    finally{working.current=false;setBusy(false);}
  }
  const reloadAccount=async()=>{
    const res=await fetch('/api/community/plaza',{cache:'no-store'});if(!res.ok)return;
    const data=await res.json();const snap=data.snapshot||data;
    if(snap.viewer)setViewer(snap.viewer);if(snap.petCompanion)setPet(snap.petCompanion);
  };
  function saveLook(draft){return accountAction(async()=>{
    if(!guest)await memberRequest('/api/community/appearance','PUT',draft);
    if(await send({type:'look',look:draft})){localNotice('บันทึกตัวละครแล้ว');setPanel('');if(!guest)await reloadAccount();}
  });}
  function care(petAction,petName){return accountAction(async()=>{
    const r=await memberRequest('/api/community/economy','POST',{action:'pet_care',petAction,petName});if(r.pet)setPet(r.pet);localNotice(r.feedback||'ดูแลคู่หูแล้ว');await reloadAccount();
  });}
  function buy(itemType,itemId){return accountAction(async()=>{
    await memberRequest('/api/community/economy','POST',{action:'buy',itemType,itemId});await reloadAccount();localNotice('เพิ่มของที่ปลดล็อกในคลังแล้ว');
  });}
  const gearIntent=useRef(null);
  function gearPurchase(source,itemId){return accountAction(async()=>{
    const operation=source+':'+(itemId||'');
    if(gearIntent.current?.operation!==operation)gearIntent.current={operation,id:browserId()};
    const result=await memberRequest('/api/community/economy','POST',{action:'gear',source,itemId,requestId:gearIntent.current.id});
    gearIntent.current=null;
    await reloadAccount();
    localNotice(result.item?.name?'ปลดล็อก '+result.item.name+' แล้ว':'เพิ่มอุปกรณ์ในคลังแล้ว');
  });}
  function toggleSound(){const next=!muted;setMuted(next);try{localStorage.setItem('quay.audio',next?'off':'on');}catch{}}
  function togglePad(){setDpad(v=>{try{localStorage.setItem('quay.pad',v?'off':'on');}catch{}return !v;});}
  const career=world.self.progress?.career;
  const fieldPerks={technical:'momentum',risk:'momentum',news:'markets',value:'portfolio',income:'portfolio',business:'portfolio'};
  const hasPerk=id=>fieldPerks[career?.path]===id||job.path===id||job.id==='portfolio_commander';
  const allow=connection==='ready';
  const rpg=useQuayRpg(allow);
  const avatar=atlasRoot+'face-'+(appearance.character==='short'?'hero-'+rank.id:appearance.character)+'.webp';
  function openRpg(tab='loadout',scan=false){setRpgTab(tab);setLaunchScan(scan);open('rpg');}
  return <main className={s.game} data-quay-game data-district={zone.id} data-ready={allow}>
    <QuayScene key={zone.id} ref={scene} world={world} live={live} clock={clock} send={send} onInteract={interact} onNearest={nearest} blocked={!!panel||!allow}
      rooms={directory.data?.rooms||[]} onRoom={id=>city('rooms',id)} target={target} guide={atMarket?researchDesk:nextPlace} atlasSkill={hasPerk('markets')} zoom={zoom} muted={muted}/>
    <div className={s.vignette} aria-hidden="true"/>
    <header className={s.top}><div className={s.brand}><div className={s.brandIcon}>{atMarket?<ChartCandlestick/>:<Anchor/>}</div>
      <div><span>NUGAOM WORLD</span><h1>{zone.name}</h1></div></div>
      <div className={s.topControls}><button className={s.online} aria-label="เปิดสภานักลงทุน" onClick={()=>city()}><MessagesSquare size={18}/><span>{guest?'สภานักลงทุน':'สภา · '+world.districtCount+' คน'}</span></button>
        <button className={s.icon} data-indicator={announcements.length>0} onClick={()=>open('gm')} aria-label="ประกาศ GM"><Bell/></button>
        <button className={s.icon+' '+s.rpgShortcut} onClick={()=>openRpg()} aria-label="คลัง RPG" title="คลัง RPG"><Swords/></button>
        <button className={s.icon} onClick={()=>open('settings')} aria-label="เมนูเมือง"><Settings2/></button></div></header>
    {atMarket?<aside className={s.taskHud}><header><ChartCandlestick size={16}/> กระดานรายวัน</header><strong>ภารกิจตลาดหุ้นไทย</strong><p>เลือกสองหุ้น เทียบข้อมูล เขียนแผนเอง</p><button disabled={!allow||busy} onClick={desk}>เดินไปกระดานสแกน <ChevronRight size={15}/></button></aside>:active?<aside className={s.taskHud}><header><ScrollText size={16}/><span>ภารกิจภาคสนาม</span><small>{done}/{missions.length}</small></header>
      <strong>{active.title}</strong><p>{!contract(active.id)?'งานฝึกลงทุนจากสมาคมท่าเรือ':hasClue(active)?'นำหลักฐานไปตรวจที่โต๊ะนายทะเบียน':'ตามหา'+items[active.kind].name}</p>
      <button disabled={!allow||busy} onClick={()=>contract(active.id)?guideTo(active):accept(active)}>{!contract(active.id)?'รับภารกิจ':hasClue(active)?'เดินไปส่งงาน':'เดินไปเก็บหลักฐาน'}<ChevronRight size={15}/></button>
    </aside>:<aside className={s.taskHud}><header><Check size={16}/>สมุดภาคสนาม</header><strong>ส่งครบทั้งสามภารกิจ</strong><button onClick={()=>open('missions')}>ดูบันทึกของคุณ <ChevronRight size={16}/></button></aside>}
    <div className={s.zoom}><button aria-label="ซูมเข้า" disabled={zoom>=1.55} onClick={()=>setZoom(v=>Math.min(1.55,v+.18))}><Plus/></button><button aria-label="ซูมออก" disabled={zoom<=.82} onClick={()=>setZoom(v=>Math.max(.82,v-.18))}><Minus/></button></div>
    <div className={s.underHud}><button className={s.profile} onClick={()=>open('character')} aria-label="ดูตัวละครของฉัน"><img src={atlasRoot+'face-'+(appearance.character==='short'?'hero-'+rank.id:appearance.character)+'.webp'} alt=""/>
      <span><small>{career?.prestige||career?.title||'Retail Investor'}</small><strong>{appearance.alias||viewer.displayName||'นักเดินทาง'}</strong></span></button>
      <div className={s.quick}>{rpg.data?.profile?.weapon&&<button className={s.icon+' '+s.rpgShortcut} onClick={()=>openRpg('loadout',true)} aria-label="สแกนด้วยไอเทม" title="สแกนด้วยไอเทม"><Swords size={18}/></button>}<a className={s.interact} href="/thai" data-scan-link aria-label="เปิดหน้าสแกนหุ้นไทย"><ChartCandlestick size={17}/><span>สแกนหุ้น</span></a><button className={s.icon} aria-label="โบกมือ" disabled={!allow} onClick={()=>act({type:'emote',mood:'wave'},'โบกมือทักทายแล้ว')}><Hand/></button>
      <button className={s.interact} disabled={!allow} onClick={()=>scene.current.nearest()}><Hand size={17}/>โต้ตอบ <kbd>E</kbd></button></div></div>
    <nav className={s.dock} aria-label="เมนูเกม">{nav.map(([id,title,Icon])=><button data-nav={id} key={id} onClick={()=>id==='invest'&&atMarket?city('research'):open(id)}><Icon size={20}/><span>{title}</span>{id==='bag'&&world.bag.length>0&&<b>{world.bag.length}</b>}</button>)}</nav>
    <LuckyCatWidget rpg={rpg} open={()=>openRpg()} notify={localNotice}/>
    {dpad&&<Dpad scene={scene}/>}
    {connection!=='ready'&&<div className={s.connection} role="status">{connection==='joining'?'กำลังเปิดท่าเรือ…':'ขาดการเชื่อมต่อ · กำลังกลับเข้าลาน'}</div>}
    {notice&&!panel&&<div className={s.toast} role="status">{notice}</div>}
    {panel&&<Dialog key={panel} panel={panel} onClose={()=>setPanel('')}>
      {notice&&<p role="status" className={s.message}>{notice}</p>}
      {panel==='rpg'&&<QuayRpg rpg={rpg} initialTab={rpgTab} autoScan={launchScan} avatar={avatar} alias={appearance.alias||viewer.displayName||'นักเดินทาง'} guest={guest}/>}
      {panel==='missions'&&<div className={s.panelBody}><div className={s.sectionIntro}><span>บันทึกนักเดินทาง</span><strong>{done} / {missions.length} ภารกิจสำเร็จ</strong></div>
        <div className={s.missionCards}>{missions.map(m=>{const c=contract(m.id);return <button data-contract={m.id} key={m.id} aria-pressed={selected===m.id} onClick={()=>setSelected(m.id)}>
          <img src={itemImage(m.kind)} alt=""/><span><small>{c?.completed?'ส่งงานแล้ว':c?'กำลังสำรวจ':'พร้อมรับงาน'}</small><strong>{m.title}</strong></span><ChevronRight/></button>;})}</div>
        <div className={s.detail}><span className={s.kicker}>โจทย์ลงทุนจำลอง</span><h3>{currentMission.title}</h3><p>{currentMission.brief}</p>
        <div className={s.reward}><img alt="" src={itemImage(currentMission.reward)}/>รางวัล · {items[currentMission.reward].name}</div>
        {contract(selected)?.completed?<p className={s.success}><Check/>{currentMission.explain}</p>:<button className={s.primary} disabled={!allow||busy} onClick={()=>contract(selected)?guideTo(currentMission):accept(currentMission)}>{contract(selected)?hasClue(currentMission)?'เดินไปส่งงาน':'เดินไปเก็บหลักฐาน':'รับงานนี้'}<ArrowRight size={16}/></button>}</div>
      </div>}
      {panel==='bag'&&<div className={s.panelBody}><div className={s.sectionIntro}><span>สิ่งของที่เก็บมา</span><strong>{world.bag.filter(i=>!i.bound).length} / 24 ช่องทั่วไป</strong></div>
        <button className={s.secondary} onClick={()=>city('stalls')}>ร้านผู้เล่น</button> <button className={s.secondary} onClick={()=>openRpg()}><Swords size={18}/>ร้านไอเทมและอุปกรณ์สแกน</button> <button className={s.secondary} onClick={()=>open('rewards')}><Gift size={18}/>กล่องรางวัล{claimable>0?' · '+claimable+' กล่อง':''}</button>
        {!selectedItem?<div className={s.empty}><Backpack size={38}/><h3>กระเป๋ายังว่าง</h3><p>แตะของที่ส่องแสงบนพื้น ตัวละครจะเดินไปเก็บให้</p><button className={s.primary} disabled={!world.ground.length} onClick={()=>go(world.ground[0],{kind:'item',item:world.ground[0]})}>เดินไปเก็บของ</button></div>:<>
          <div className={s.bagGrid}>{world.bag.map(it=><button key={it.id} data-bag={it.kind} aria-pressed={it.id===selectedItem.id} onClick={()=>setBagId(it.id)}><img src={itemImage(it.kind)} alt=""/><span>{items[it.kind].name}{it.itemLevel?' +'+it.itemLevel:''}</span></button>)}</div>
          <div className={s.detail}><span className={s.kicker}>{items[selectedItem.kind].group}</span><h3>{items[selectedItem.kind].name}</h3><p>{items[selectedItem.kind].detail}</p>
          <small>{selectedItem.bound?'หลักฐานส่วนตัว · คุณเก็บกลับได้เมื่อวางบนพื้น':guest?'ของในลานฝึกส่วนตัวของคุณ':'เมื่อวางลงพื้น ผู้เล่นใกล้เคียงเก็บต่อได้'}</small>
          {upgradeable(selectedItem.kind)&&<div className={s.row}>
            <button className={s.primary} disabled={busy||!allow} onClick={()=>act({type:'equip',item:world.equipped?.id===selectedItem.id?null:selectedItem.id})}>{world.equipped?.id===selectedItem.id?'ถอดของประดับ':'สวมเป็นของประดับ'}</button>
            <button className={s.secondary} disabled={busy||!allow||selectedItem.itemLevel>=2||!world.bag.some(i=>i.kind==='lens'&&!i.bound)} onClick={()=>act({type:'upgrade',item:selectedItem.id,version:selectedItem.version},'อัปเกรดสำเร็จ')}>{selectedItem.itemLevel>=2?'ระดับสูงสุด +2':'อัปเกรดเป็น +'+(selectedItem.itemLevel+1)+' · ใช้แว่น 1 ชิ้น'}</button>
          </div>}
          <button className={s.secondary} disabled={busy||!allow} onClick={async()=>{if(await act({type:'drop',item:selectedItem.id,version:selectedItem.version},'วาง'+items[selectedItem.kind].name+'ลงพื้นแล้ว'))setPanel('');}}><ArrowDown size={16}/>วางของลงพื้น</button></div></>}
      </div>}
      {panel==='rewards'&&<QuayRewards world={world} completed={done} act={act} busy={busy||!allow}/>}
      {panel==='invest'&&<><div className={s.marketPortal}><button className={s.secondary} onClick={()=>city('research')}>ภารกิจหุ้นไทย · DR · สหรัฐฯ</button> <button className={s.primary} disabled={!allow||busy} onClick={travel}><Signpost size={18}/> เดินไปย่านตลาดหุ้น</button> <button className={s.secondary} onClick={()=>openRpg('arena')}>Daily Pick</button></div><QuayInvestment world={world} busy={busy||!allow} act={act} onMissions={()=>open('missions')}/></>}
      {panel==='marketBoard'&&<QuayMarketDesk onCareer={openCareer}/>}
      {panel==='workshop'&&<div className={s.panelBody}>
        <button className={s.secondary} onClick={()=>openRpg('refine')}><Hammer size={18}/>โรงตีบวกนักสแกน +10</button>
        <p>เข็มทิศและเข็มกลัดอัปเกรดได้ถึง +2 แต่ละขั้นใช้แว่นส่องตราพ่อค้าหนึ่งชิ้น</p>
        <div className={s.destinations}>{world.bag.filter(item=>upgradeable(item.kind)).map(item=><button key={item.id} onClick={()=>{setBagId(item.id);open('bag');}}>
          <img src={itemImage(item.kind)} alt=""/><span>{items[item.kind].name}{item.itemLevel?' +'+item.itemLevel:''}<small>เปิดช่องสวมใส่และอัปเกรด</small></span><ChevronRight/>
        </button>)}</div>
        {!world.bag.some(item=>upgradeable(item.kind))&&<button className={s.primary} onClick={()=>open('missions')}>ดูภารกิจที่ให้ของสะสม <ChevronRight size={17}/></button>}
      </div>}
      {panel==='gm'&&<>{viewer.gmKind==='super_admin'&&<GmStudio rooms={directory.data?.rooms||[]}/>}<QuayAnnouncements announcements={announcements}/></>}
      {panel==='station'&&<div className={s.panelBody}><div className={s.registrar}><img src={atlasRoot+'guild-portfolio.webp'} alt="นายทะเบียน"/><div><span className={s.kicker}>สมาคมพ่อค้าริมคลอง</span><h3>ครูอรรณพ</h3><p>{contract(selected)?.completed?'ข้าลงตราให้แล้ว เก็บบทเรียนนี้ไว้ใช้ในงานหน้า':hasClue(currentMission)?'มาช่วยกันตรวจหลักฐานที่เจอเถอะ':'หลักฐานหนึ่งชิ้นช่วยให้เราตรวจแผนได้รอบคอบขึ้น'}</p></div></div>
        {contract(selected)?.completed?<div className={s.detail}><h3>ส่งงานสำเร็จ</h3><p>{currentMission.explain}</p><div className={s.reward}><img alt="" src={itemImage(currentMission.reward)}/>{items[currentMission.reward].name}</div><button className={s.primary} onClick={()=>open('missions')}>เปิดสมุดภารกิจ</button></div>
        :hasClue(currentMission)?<div className={s.detail}><span className={s.kicker}>สถานการณ์จำลอง</span><h3>{currentMission.title}</h3><p>{currentMission.question}</p>
        {hasPerk(currentMission.id==='allocation'?'portfolio':currentMission.guild)&&<p className={s.paperNote}>บันทึกจากคลาส · {currentMission.hint}</p>}
        <div className={s.answers}>{currentMission.choices.map((choice,i)=><button key={choice} disabled={busy} onClick={()=>submit(currentMission,i)}>{choice}<ChevronRight size={16}/></button>)}</div>{answerMsg&&<p role="status">{answerMsg}</p>}</div>
        :<button className={s.primary} onClick={()=>open('missions')}>ดูงานและหลักฐานที่ต้องหา</button>}</div>}
      {panel==='character'&&<div className={s.panelBody}><button className={s.secondary} onClick={()=>openRpg()}><Swords size={17}/>คลังและคลาสนักสแกน RPG</button><QuayCharacter viewer={viewer} look={appearance} pet={pet} rank={rank} progress={world.self.progress?.market} initialArea={characterArea} career={career} onMarket={atMarket?desk:travel} guest={guest} busy={busy} ready={allow} onSave={saveLook} onCare={care} onBuy={buy} onGear={gearPurchase} onRewards={()=>open("rewards")}/></div>}
      {panel==='map'&&<div className={s.panelBody}>
        <div className={s.sectionIntro}><span>เมืองนักลงทุน</span><strong>{zone.name}</strong></div>
        <div className={s.mapCard}><img src={atlasRoot+(atMarket?'market-mobile.webp':'district-mobile.webp')} alt={'แผนที่'+zone.name}/>
          {[{...zone.gate,id:'travel',name:destination.name},...(atMarket?[{...researchDesk,id:'marketBoard'}]:[...workshops,{...station,id:'station'}])].map(place=>{
            const Icon=place.id==='travel'?Signpost:iconsFor[place.id];
            const follow=place.id==='travel'?travel:()=>go(place,{kind:place.id});
            return <button key={place.id} aria-label={'เดินไป'+place.name} style={{left:place.x/15+'%',top:Math.min(92,place.y/10)+'%'}} onClick={follow}><Icon size={17}/></button>;
          })}</div>
        <div className={s.destinations}>
          <button disabled={!allow||busy} onClick={travel}><Signpost/><span>{destination.name}<small>{atMarket?'กลับท่าเรือและภารกิจภาคสนาม':'เลือกหุ้นจากผลสแกนและเขียนแผนของคุณ'}</small></span><ChevronRight/></button>
          {atMarket?<button onClick={desk}><ChartCandlestick/><span>กระดานสแกนตลาด<small>ภารกิจรายวันและสมุดแผน</small></span><ChevronRight/></button>:<>
            {workshops.map(place=>{const Icon=iconsFor[place.id];return <button key={place.id} onClick={()=>go(place,{kind:place.id})}><Icon/><span>{place.name}<small>{place.description}</small></span><ChevronRight/></button>;})}
            <button onClick={()=>go(station,{kind:'station'})}><Landmark/><span>โต๊ะนายทะเบียน<small>ตรวจหลักฐานและส่งภารกิจ</small></span><ChevronRight/></button>
            <button onClick={()=>go(restSpot,{kind:'bench'})}><Footprints/><span>ม้านั่งริมน้ำ<small>นั่งพักหรือนอนดูท้องฟ้า</small></span><ChevronRight/></button>
          </>}
          <a href="/thai"><ChartCandlestick/><span>เปิดหน้าสแกนหุ้นไทย</span><ArrowRight/></a>
        </div>
      </div>}
      {panel==='bench'&&<div className={s.panelBody}><h3>พักที่ม้านั่งริมน้ำ</h3><p>เลือกท่าพัก แล้วแตะพื้นเมื่อต้องการออกเดิน</p><div className={s.row}>{[['seated','นั่งพัก'],['sleeping','นอนพัก']].map(([pose,label])=><button key={pose} className={s.primary} onClick={async()=>{if(await act({type:'rest',pose}))setPanel('');}}>{label}</button>)}</div></div>}
      {panel==='social'&&<QuaySocial initialMarket={initialMarket} initialSymbol={initialSymbol} directory={directory} roomId={roomId} openRoom={setRoomId} initialTab={socialTab} world={world} viewer={viewer} ready={allow}><div className={s.panelBody}><div className={s.sectionIntro}><span>{guest?'ลานฝึกส่วนตัว':'ท่าเรือส่วนกลาง'}</span><strong>{world.districtCount} คน</strong></div>
        <div className={s.socialList}>{[world.self,...world.peers].map(p=><div key={p.id}><img src={atlasRoot+'face-'+p.look.character+'.webp'} alt=""/><span>{p.look.alias||'นักเดินทาง'}<small>{p.progress?.career?.prestige||p.progress?.career?.title||'Retail Investor'}</small></span></div>)}</div>
        {guest?<a className={s.primary} href="/api/auth/line/start?returnTo=%2Fcommunity">เข้า LINE เพื่อพบเพื่อนในท่าเรือ</a>:<div className={s.row}>{[['wave','โบกมือ'],['heart','ส่งหัวใจ'],['idea','แชร์ไอเดีย']].map(([m,l])=><button key={m} onClick={async()=>{await act({type:'emote',mood:m});setPanel('');}}>{l}</button>)}</div>}</div></QuaySocial>}
      {panel==='settings'&&<div className={s.panelBody}><div className={s.destinations}><button onClick={toggleSound}>{muted?<VolumeX/>:<Volume2/>}<span>เสียงฝีเท้าและเก็บของ<small>{muted?'ปิดอยู่':'เปิดอยู่'}</small></span></button>
        <button onClick={togglePad}><Footprints/><span>แผงปุ่มเดินสี่ทิศ<small>{dpad?'เปิดอยู่':'ปิดอยู่'}</small></span></button>
        <a href="/community?view=services"><House/><span>ห้องสนทนาและบริการชุมชน</span><ChevronRight/></a>
        <a href="/thai"><Compass/><span>สแกนหุ้นไทย</span><ChevronRight/></a><a href="/"><ArrowLeft/><span>กลับหน้าแรก NUGAOM</span></a></div>
        <div className={s.paperNote}><strong>การเดินทาง</strong><p>แตะพื้นเพื่อเดินอ้อมสิ่งกีดขวาง บนคอมกดลูกศรหรือ WASD สั้น ๆ เพื่อเดินหนึ่งก้าว กดค้างเพื่อเดินต่อ กด E เพื่อโต้ตอบกับของใกล้ตัว</p>
        {guest&&<p>ของและภารกิจในลานฝึกผูกกับเบราว์เซอร์นี้ 7 วันนับจากเข้าใช้งาน ลานสมาชิกมีคลังประจำบัญชีแยกต่างหาก</p>}</div></div>}
    </Dialog>}
  </main>;
}
