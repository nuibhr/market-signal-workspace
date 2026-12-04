'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { makeTravel,spawn,travelAt } from '../../../community/quay/terrain.mjs';

const url='/api/community/quay';
const messages={TOO_FAR:'เดินเข้าใกล้ของอีกนิด',ALREADY_TAKEN:'มีคนเก็บชิ้นนี้ไปแล้ว',ITEM_CHANGED_OR_BAG_FULL:'ของถูกย้ายแล้ว หรือกระเป๋าส่วนกลางเต็ม 24 ช่อง',
  VISIT_REGISTRAR:'เดินไปที่โต๊ะนายทะเบียนก่อน',NEED_EVIDENCE:'เก็บหลักฐานของภารกิจนี้ก่อนส่ง',TRY_ANSWER:'คำตอบยังไม่ตรง ลองตรวจตัวเลขอีกครั้ง',
  ITEM_CHANGED:'ของชิ้นนี้ย้ายไปแล้ว',VISIT_BENCH:'เดินไปใกล้ม้านั่งก่อนพัก',RATE_LIMITED:'พักสักครู่ แล้วลองอีกครั้ง',DISTRICT_FULL:'ลานนี้เต็มแล้ว ลองเข้าอีกครั้งภายหลัง',
  VISIT_CITY_GATE:'เดินไปที่ประตูเมืองก่อน', BOX_UNAVAILABLE:'ส่งภารกิจหรือจัดพื้นที่ในกระเป๋าก่อนเปิดกล่อง',NEED_MATERIAL:'ต้องมีแว่นขยายจากพื้นหนึ่งชิ้น',UPGRADE_UNAVAILABLE:'ชิ้นนี้อัปเกรดไม่ได้หรือถูกย้ายแล้ว',EQUIP_UNAVAILABLE:'เก็บของชิ้นนี้เข้ากระเป๋าก่อน'};
async function request(payload,version='') {
  const response=await fetch(payload ? url : url+'?v='+encodeURIComponent(version),payload
    ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'}
    : {cache:'no-store'});
  const data=await response.json();
  if(!response.ok) throw Error(data.error || 'CONNECTION');
  return data;
}
export default function useDistrict(viewer) {
  const [initial]=useState(()=>({district:'quay',districtCount:1,self:{id:'local',look:viewer.appearance,pose:'standing',mood:'',route:makeTravel(spawn,spawn,0)},peers:[],ground:[],bag:[],contracts:[],guest:!viewer.authenticated||viewer.cityReadOnly}));
  const [world,setWorld]=useState(initial),[connection,setConnection]=useState('joining'),[notice,setNotice]=useState('');
  const live=useRef(initial),clock=useRef(0),version=useRef(''),lastSig=useRef(''),serial=useRef(Promise.resolve()),pending=useRef(0),generation=useRef(0),active=useRef(false),attempt=useRef(0);
  const publish=useCallback((data,sent,applySelf=true)=>{
    clock.current=data.serverTime+(Date.now()-sent)/2-Date.now();
    const next={...live.current,...data};
    if(!applySelf) next.self=live.current.self;
    if(data.ground) version.current=data.version;
    live.current=next;
    setConnection('ready');
    // Skip full React re-render on idle background polls when world snapshot is unchanged
    const sig=JSON.stringify([
      next.version,next.district,next.channel,next.districtCount,
      next.self?.pose,next.self?.mood,next.self?.route?.start,next.self?.look,
      next.peers?.length,(next.peers||[]).map(p=>[p.id,p.pose,p.mood,p.route?.start,p.look?.hat,p.look?.hand]),
      next.channels?.map(c=>c.count),
    ]);
    if(sig!==lastSig.current){lastSig.current=sig;setWorld(next);}
  },[]);
  useEffect(()=>{
    let disposed=false,reading=false;
    active.current=false;
    async function sync() {
      if(disposed||document.hidden||reading||pending.current) return;
      reading=true;
      const epoch=generation.current, sent=Date.now();
      try {
        const data=await request(active.current?null:{type:'enter'},version.current);
        if(!disposed&&epoch===generation.current){active.current=true;publish(data,sent);}
      } catch(err){
        if(!disposed&&epoch===generation.current){if(err.message==='REJOIN'){active.current=false;version.current='';}setConnection('offline');}
      } finally {reading=false;}
    }
    sync();const timer=setInterval(sync,4500);
    window.addEventListener('online',sync);document.addEventListener('visibilitychange',sync);
    return ()=>{disposed=true;active.current=false;clearInterval(timer);window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',sync);};
  },[publish]);
  const send=useCallback((payload)=>{
    if(!active.current){setNotice('กำลังเชื่อมต่อลาน ลองอีกครั้งเมื่อพร้อม');return Promise.resolve(false);}
    generation.current++;pending.current++;
    const number=++attempt.current;
    if(payload.type==='move'||payload.type==='stop'){
      const current=live.current, now=Date.now()+clock.current, pos=travelAt(current.self.route,now);
      const start={x:pos.x,y:pos.y};
      const self={...current.self,pose:'standing',route:makeTravel(start,payload.type==='move'?payload:start,now,{dx:pos.dx,dy:pos.dy},current.district)};
      live.current={...current,self};setWorld(live.current);
    }
    const perform=async()=>{
      let sent=Date.now();
      try{
        let data;
        try {data=await request(payload);}
        catch(error){if(error.message!=='REJOIN') throw error;await request({type:'enter'});sent=Date.now();data=await request(payload);}
        if(active.current) publish(data,sent,number===attempt.current);
        return true;
      } catch(error){
        if(active.current){
          setNotice(messages[error.message] || 'เชื่อมต่อลานไม่ได้ กำลังตรวจสถานะอีกครั้ง');
          try {const at=Date.now();const data=await request(null,'');publish(data,at,number===attempt.current);}
          catch{setConnection('offline');}
        }
        return false;
      } finally {pending.current--;}
    };
    const task=serial.current.then(perform,perform);
    serial.current=task.catch(()=>{});return task;
  },[publish]);
  return {world,live,clock,send,connection,notice,setNotice};
}
