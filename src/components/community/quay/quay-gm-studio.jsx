'use client';
import {useRef,useState} from 'react';
import {Radio} from 'lucide-react';
import {browserId} from '../../../security/browser-id.mjs';
import s from './quay.module.css';

export default function GmStudio({rooms}){
  const [text,setText]=useState(''),[room,setRoom]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
  const requestId=useRef(null);

  async function send(e){
    e.preventDefault();
    if(busy||!text.trim())return;
    setBusy(true);setStatus('');
    try{
      requestId.current??=browserId();
      const response=await fetch('/api/community/broadcasts',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({requestId:requestId.current,text:text.trim(),linkedRoom:room||null}),
      });
      if(!response.ok)throw Error();
      setText('');setRoom('');requestId.current=null;
      setStatus('ส่งประกาศแจ้งเตือนแล้ว (ระบบจะอ่านเสียงแจ้งเตือนอัตโนมัติทั่วเว็บ)');
      window.dispatchEvent(new Event('nugaom:gm-broadcast-sent'));
    }catch{
      setStatus('ส่งไม่ได้ โปรดตรวจสิทธิ์ GM และห้องที่เลือก');
    }finally{
      setBusy(false);
    }
  }

  return (
    <form className={s.citySection+' '+s.cityForm} onSubmit={send}>
      <label>
        ประกาศแจ้งเตือนถึงผู้เล่นทุกหน้า
        <textarea
          required
          maxLength={140}
          placeholder="พิมพ์ข้อความ — ระบบจะอ่านออกเสียงแจ้งเตือนอัตโนมัติ (จีเอ็มหนุ่ย บอกว่า ... พัก 0.5 วิ ... เนื้อหา)"
          value={text}
          onChange={e=>{requestId.current=null;setText(e.target.value);}}
        />
      </label>
      <label>
        พาผู้เล่นไปยังห้อง (ไม่บังคับ)
        <select value={room} onChange={e=>{requestId.current=null;setRoom(e.target.value);}}>
          <option value="">สภานักลงทุน</option>
          {rooms.filter(r=>!r.isPrivate).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}
        </select>
      </label>
      <button className={s.primary} disabled={!text.trim()||busy}>
        <Radio size={16}/>{busy?'กำลังส่งประกาศ…':'ส่งประกาศเสียงแจ้งเตือนทั่วเว็บ'}
      </button>
      {status&&<p role="status">{status}</p>}
    </form>
  );
}
