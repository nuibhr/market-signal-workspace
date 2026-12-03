'use client';
import {useEffect,useRef,useState} from 'react';
import {Mic,Radio} from 'lucide-react';
import {browserId} from '../../../security/browser-id.mjs';
import s from './quay.module.css';

export default function GmStudio({rooms}){
  const [text,setText]=useState(''),[room,setRoom]=useState(''),[clip,setClip]=useState(null),[status,setStatus]=useState(''),[recording,setRecording]=useState(false),[busy,setBusy]=useState(false),[preview,setPreview]=useState('');
  const capture=useRef(null),mounted=useRef(true),timer=useRef(null),requestId=useRef(null);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;clearTimeout(timer.current);const r=capture.current;if(r&&r.state!=='inactive')r.stop();r?.stream.getTracks().forEach(t=>t.stop());};},[]);
  useEffect(()=>{if(!clip){setPreview('');return;}const url=URL.createObjectURL(clip);setPreview(url);return ()=>URL.revokeObjectURL(url);},[clip]);
  function attach(blob){requestId.current=null;if(blob?.size>262144){setClip(null);setStatus('เสียงยาวเกินไป กรุณาใช้ไฟล์ไม่เกิน 256 KB');}else{setClip(blob);setStatus('');}}
  async function record(){
    if(recording){capture.current?.stop();return;}
    try{
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){setStatus('เบราว์เซอร์นี้อัดเสียงไม่ได้ กรุณาแนบไฟล์เสียง');return;}
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!mounted.current){stream.getTracks().forEach(t=>t.stop());return;}
      let rec;
      try{rec=new MediaRecorder(stream,{audioBitsPerSecond:32000});}catch(e){stream.getTracks().forEach(t=>t.stop());throw e;}
      capture.current=rec;const chunks=[];
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      rec.onstop=()=>{clearTimeout(timer.current);stream.getTracks().forEach(t=>t.stop());if(mounted.current){setRecording(false);attach(new Blob(chunks,{type:rec.mimeType.split(';')[0]}));}};
      rec.start();setRecording(true);timer.current=setTimeout(()=>{if(rec.state==='recording')rec.stop();},25000);
    }catch{setStatus('เปิดไมโครโฟนไม่ได้ คุณยังแนบไฟล์หรือส่งข้อความได้');}
  }
  async function send(e){e.preventDefault();if(busy||recording)return;setBusy(true);setStatus('');
    try{
      const audio=clip?await new Promise((res,rej)=>{const reader=new FileReader();reader.onerror=rej;reader.onload=()=>res({mime:clip.type.split(';')[0],data:String(reader.result).split(',')[1]});reader.readAsDataURL(clip);}):null;
      requestId.current??=browserId();
      const response=await fetch('/api/community/broadcasts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:requestId.current,text,linkedRoom:room||null,clip:audio})});
      if(!response.ok)throw Error();setText('');setRoom('');attach(null);setStatus('ส่งประกาศแล้ว');window.dispatchEvent(new Event('nugaom:gm-broadcast-sent'));
    }catch{setStatus('ส่งไม่ได้ โปรดตรวจสิทธิ์ GM ห้องที่เลือก และรูปแบบไฟล์เสียง');}finally{setBusy(false);}
  }
  return <form className={s.citySection+' '+s.cityForm} onSubmit={send}><label>ประกาศถึงผู้เล่นทุกหน้า<textarea required maxLength={140} value={text} onChange={e=>{requestId.current=null;setText(e.target.value);}}/></label>
    <label>พาผู้เล่นไปยัง<select value={room} onChange={e=>{requestId.current=null;setRoom(e.target.value);}}><option value="">สภานักลงทุน</option>{rooms.filter(r=>!r.isPrivate).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
    <button type="button" className={s.secondary} onClick={record}><Mic size={16}/>{recording?'หยุดอัดเสียง':'อัดเสียง GM (สูงสุด 25 วินาที)'}</button>
    <label>หรือแนบเสียง (WebM, MP4, Ogg)<input type="file" accept="audio/webm,audio/mp4,audio/ogg" onChange={e=>attach(e.target.files?.[0]||null)}/></label>
    {preview&&<audio controls src={preview}/>}<button className={s.primary} disabled={!text.trim()||busy||recording}><Radio size={16}/>ส่งประกาศทั่วเว็บ</button>
    {status&&<p role="status">{status}</p>}</form>;
}
