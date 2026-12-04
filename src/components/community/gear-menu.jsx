'use client';
import {browserId} from '../../security/browser-id.mjs';

import { useRef, useState } from 'react';
import { canWearGear } from '../../community/appearance.mjs';
import { BOX_PRICE, availableGear, gear, gearById, gearOdds } from '../../community/gear.mjs';
import styles from './plaza.module.css';

const errorText = {
  INSUFFICIENT_COINS: 'เหรียญไม่พอสำหรับรายการนี้',
  COLLECTION_COMPLETE: 'สะสมครบทุกชิ้นแล้ว',
  ALREADY_OWNED: 'มีชิ้นนี้ในคลังแล้ว',
  DEMO_READ_ONLY: 'กรุณาเข้าสู่ระบบด้วยบัญชีสมาชิกเพื่อแลกอุปกรณ์',
};

export default function GearMenu({ draft, setDraft, viewer, onUnlocked }) {
  const [slot, setSlot] = useState('hat');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [reward, setReward] = useState(null);
  const inFlight = useRef(false);
  const pending = useRef(new Map());
  const owned = viewer.ownedItems || [];
  const remaining = availableGear(owned);
  const selected = gearById.get(draft[slot]);
  const byRole = Boolean(viewer.gmKind);
  const coins = viewer.coins || 0;

  async function redeem(source, itemId) {
    if (!viewer.authenticated || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    setReward(null);
    const key = ['plaza-gear', viewer.memberId, source, itemId || 'box'].join('/');
    try {
      let requestId = pending.current.get(key);
      try { requestId ||= sessionStorage.getItem(key); } catch {}
      requestId ||= browserId();
      pending.current.set(key, requestId);
      try { sessionStorage.setItem(key, requestId); } catch {}
      const response = await fetch('/api/community/economy', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'gear', source, itemId, requestId }),
      });
      const data = await response.json();
      if (response.ok || response.status < 500) {
        pending.current.delete(key);
        try { sessionStorage.removeItem(key); } catch {}
      }
      if (!response.ok) {
        setMessage(errorText[data.error] || 'แลกไม่สำเร็จ กรุณาลองอีกครั้ง');
        return;
      }
      const item = gearById.get(data.itemId);
      onUnlocked(data);
      setSlot(item.slot);
      setDraft(prev => ({ ...prev, [item.slot]: item.id }));
      setReward(item);
      setMessage('ได้รับ' + item.name + ' (' + item.tier.name + ') · กดบันทึกด้านล่างเพื่อสวมลงลาน');
    } catch {
      setMessage('ยังยืนยันผลไม่ได้ กดรายการเดิมอีกครั้งเพื่อตรวจผล');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <section className={styles.gearMenu} aria-label="หมวกและของถือ">
    <div className={styles.gearToolbar}>
      {['hat', 'hand'].map(type => <button type="button" key={type} aria-pressed={slot === type}
        className={slot === type ? styles.btnPrimary : styles.btnGhost} onClick={() => setSlot(type)}>
        {type === 'hat' ? 'หมวก' : 'ของถือ'}
      </button>)}
      <button type="button" className={styles.btnGhost} disabled={!selected} onClick={() => setDraft(prev => ({ ...prev, [slot]: 'none' }))}>
        ถอด{slot === 'hat' ? 'หมวก' : 'ของถือ'}
      </button>
    </div>
    <div className={styles.gearGrid}>
      {gear.filter(item => item.slot === slot && (!byRole || canWearGear(slot, item.id, viewer))).map(item => <button type="button" key={item.id}
        className={styles.gearTile} aria-pressed={draft[slot] === item.id}
        style={{ '--rarity': item.tier.color }} onClick={() => setDraft(prev => ({ ...prev, [slot]: item.id }))}>
        <img className={styles.gearGlow} data-tier={item.tier.id} width="48" height="48" src={item.image} alt="" />
        <strong>{item.name}</strong><small>{item.tier.name} · {byRole ? 'สวมได้' : owned.includes(item.key) ? 'มีแล้ว' : item.tier.price + ' 🪙'}</small>
      </button>)}
    </div>
    {!byRole && selected && !owned.includes(selected.key) && <button type="button" className={styles.btnPrimary}
      disabled={busy || !viewer.authenticated || coins < selected.tier.price} onClick={() => redeem('direct', selected.id)}>
      แลก{selected.name} · {selected.tier.price} เหรียญ
    </button>}
    {!byRole && <div className={styles.gearBox}>
      <strong>กล่องนักเดินทาง</strong>
      <p>ได้หมวกหรือของถือที่ยังไม่มี 1 ชิ้น · สะสมแล้ว {gear.length - remaining.length}/{gear.length}</p>
      {remaining.length > 0 && <p>โอกาสกล่องถัดไป<br />{gearOdds(owned).map(t => t.name + ' ' + Number(t.percent.toFixed(2)) + '%').join(' · ')}</p>}
      <button type="button" className={styles.btnPrimary}
        disabled={busy || !viewer.authenticated || !remaining.length || coins < BOX_PRICE} onClick={() => redeem('box')}>
        {busy ? 'กำลังแลก…' : remaining.length ? 'เปิดกล่อง · ' + BOX_PRICE + ' เหรียญ' : 'สะสมครบแล้ว'}
      </button>
      <div role="status" aria-live="polite" className={styles.gearReceipt}>
        {reward && <img className={styles.gearGlow} data-tier={reward.tier.id}
          style={{ '--rarity': reward.tier.color }} src={reward.image} width="60" height="60" alt="" />}
        {message}
      </div>
    </div>}
    {!viewer.authenticated && <small>ลองสวมได้ทุกชิ้น เข้าสู่ระบบ LINE เพื่อใช้เหรียญแลกและบันทึก</small>}
  </section>;
}
