'use client';
import {browserId} from '../../security/browser-id.mjs';

import { useEffect, useRef, useState } from 'react';
import styles from './plaza.module.css';

export function BroadcastRibbon({ announcement, onFinished, onSpeak }) {
  const ribbon = useRef(null);
  useEffect(() => {
    const box = ribbon.current;
    const text = box.firstElementChild;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let animation;
    let timer;
    function play() {
      animation?.cancel();
      clearTimeout(timer);
      if (motion.matches) {
        timer = setTimeout(onFinished, Math.max(12000, text.textContent.length * 220));
        return;
      }
      const distance = box.clientWidth + text.offsetWidth;
      animation = text.animate([
        { transform: 'translateX(' + box.clientWidth + 'px)' },
        { transform: 'translateX(-100%)' },
      ], { duration: Math.max(14000, distance / 48 * 1000), iterations: 2, easing: 'linear', fill: 'both' });
      animation.onfinish = onFinished;
    }
    play();
    motion.addEventListener('change', play);
    return () => {
      motion.removeEventListener('change', play);
      animation?.cancel();
      clearTimeout(timer);
    };
  }, [announcement.seq, onFinished]);

  return <div ref={ribbon} className={styles.broadcastRibbon} role="status">
    <span>📣 {announcement.cost === 0 ? 'GM' : 'สมาชิก'} {announcement.alias} · {announcement.body}</span>
    {onSpeak && (
      <button
        type="button"
        onClick={() => onSpeak(announcement)}
        style={{
          position: 'absolute',
          right: '8px',
          top: '50%',
          transform: 'translateY(-50%)',
          zIndex: 5,
          padding: '3px 9px',
          borderRadius: '999px',
          border: '1px solid rgba(251, 191, 36, 0.55)',
          background: 'rgba(15, 23, 42, 0.92)',
          color: '#fde68a',
          fontSize: '11px',
          fontWeight: 700,
          cursor: 'pointer',
        }}
        title="กดฟังเสียงประกาศจาก GM"
      >
        🔊 ฟังเสียง
      </button>
    )}
  </div>;
}

export default function BroadcastComposer({ viewer, onBalance }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const intent = useRef(null);
  const sending = useRef(false);
  const cost = viewer.isGm ? 0 : 2;

  async function send(event) {
    event.preventDefault();
    const body = text.trim();
    if (!body || sending.current) return;
    if (intent.current?.text !== body) intent.current = { requestId: browserId(), text: body };
    sending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/community/economy', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'broadcast', expectedCost: cost, ...intent.current }),
      });
      const result = await response.json();
      if (!response.ok) {
        const errors = { INSUFFICIENT_COINS: 'ต้องมีอย่างน้อย 2 เหรียญจึงจะประกาศได้', DEMO_READ_ONLY: 'ใช้บัญชีสมาชิกจริงเพื่อประกาศ',
          LOGIN_REQUIRED: 'กรุณาเข้าสู่ระบบอีกครั้ง', PRICE_CHANGED: 'สิทธิ์ประกาศเปลี่ยน กรุณารีเฟรชเพื่อตรวจราคา' };
        setMessage(errors[result.error] || 'ส่งไม่สำเร็จ ลองอีกครั้ง');
        return;
      }
      onBalance(result.balance);
      setText('');
      intent.current = null;
      setMessage(cost ? 'ส่งประกาศแล้ว ใช้ 2 เหรียญ' : 'ส่งประกาศเสียง GM แล้ว');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nugaom:gm-broadcast-sent', { detail: { body, isGm: cost === 0 } }));
      }
    } catch {
      setMessage('ยังยืนยันผลไม่ได้ กดส่งข้อความเดิมซ้ำเพื่อตรวจสอบ');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <div className={styles.broadcastComposer}>
    <button type="button" className={styles.btnGhost} aria-expanded={open} onClick={() => setOpen(!open)}>
      {cost ? '📣 ประกาศทั่วลาน · 2 เหรียญ' : '📣 ประกาศเสียง + ตัววิ่ง (GM ฟรี · ได้ยินทุกหน้า)'}
    </button>
    {open && (viewer.authenticated ? <form onSubmit={send} className={styles.quickSayBar}>
      <input className={styles.quickSayInput} aria-label="ข้อความประกาศทั่วลาน" placeholder={cost ? 'ข้อความที่จะวิ่งผ่านหน้าจอทุกคนในลาน' : 'พิมพ์ประกาศ — ระบบจะอ่านออกเสียงและแจ้งเตือนทุกคนทุกหน้า'}
        maxLength={140} disabled={busy} value={text} onChange={e => { setText(e.target.value); setMessage(''); }} />
      <button type="submit" className={styles.btnPrimary} disabled={busy || !text.trim()}>{busy ? 'กำลังส่ง…' : cost ? 'ประกาศ 2 เหรียญ' : 'ประกาศเสียง GM'}</button>
    </form> : <a className={styles.btnLine} href="/api/auth/line/start?returnTo=%2Fcommunity">เข้า LINE เพื่อประกาศ</a>)}
    {message && <span role="status">{message}</span>}
  </div>;
}
