'use client';

import { useState } from 'react';
import { characters, costumes, spritePath } from '../../community/appearance.mjs';
import styles from './plaza.module.css';

export default function Plaza({ rooms, onEnter, appearance, days, onEquipped }) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const current = draft ?? appearance;
  const level = 1 + Math.floor(days / 3);

  async function equip(event) {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    setNotice('');
    try {
      const response = await fetch('/api/community/appearance', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft)
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      setDraft(null);
      setNotice('บันทึกชุดของคุณแล้ว');
      onEquipped(result.appearance);
    } catch { setNotice('ยังบันทึกชุดไม่ได้ ลองกดสวมชุดอีกครั้ง'); }
    finally { setSaving(false); }
  }

  return <section className={styles.plaza} aria-labelledby="plaza-title">
    <header><div><p>พากันไปTrade</p><h2 id="plaza-title">ลานนักเทรด</h2></div>
      <button disabled={!!draft} onClick={() => { setNotice(''); setDraft({...appearance}); }}>แต่งตัวละคร</button>
    </header>
    <div className={styles.scene}>
      <div className={styles.actor}>
        <span>Lv.{level} · {current.alias || 'นักเดินทาง'}</span>
        <img src={spritePath(current)} alt={costumes.find(c => c.id === current.costume).name} width="200" height="232"/>
      </div>
    </div>
    <div className={styles.progress}><b>Lv.{level}</b><progress value={days % 3} max="3" aria-label="ความคืบหน้าไปเลเวลถัดไป"/>
      <span>สแกนสำเร็จสะสม {days} วัน · อีก {3 - days % 3} วันถึงเลเวลถัดไป</span></div>
    {draft && <form onSubmit={equip}><fieldset disabled={saving}><legend>ตู้เสื้อผ้า</legend>
      <div className={styles.inputs}>
        <label>นามแฝงในลาน<input maxLength={24} value={draft.alias} onChange={e => setDraft({...draft, alias:e.target.value})}/></label>
        <label>ตัวละคร<select value={draft.character} onChange={e=>setDraft({...draft,character:e.target.value})}>{characters.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
        <label>ท่าทาง<select value={draft.pose} onChange={e=>setDraft({...draft,pose:e.target.value})}><option value="standing">ยืน</option><option value="seated">นั่งพัก</option></select></label>
      </div>
      <div className={styles.rail}>{costumes.map(c=><button type="button" key={c.id} aria-pressed={draft.costume===c.id} onClick={()=>setDraft({...draft,costume:c.id})}>
        <img src={spritePath({...draft,costume:c.id})} width="100" height="116" alt=""/><b>{c.name}</b><small>{c.detail}</small>
      </button>)}</div>
      <div className={styles.actions}><button type="submit">{saving?'กำลังบันทึก…':'สวมชุดและบันทึก'}</button><button type="button" onClick={()=>{setDraft(null);setNotice('');}}>ยกเลิก</button></div>
    </fieldset></form>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    <div className={styles.market}>{rooms.map(room=><button key={room.id} className={styles.stall} disabled={saving} onClick={()=>onEnter(room.id)}>
      <strong>{room.name}</strong><span>{room.description}</span>{room.locked&&<small>เปิดอ่าน · พักการส่ง</small>}{room.unread>0&&<small>ยังไม่อ่าน {room.unread}</small>}
    </button>)}</div>
    {!rooms.length && <p className={styles.notice}>ยังไม่มีห้องเปิดในลาน</p>}
  </section>;
}
