'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PlazaName } from './plaza-nameplate.jsx';
import TickerMessageBody from './ticker-message.jsx';
import styles from './plaza.module.css';

const TAGS = [
  ['thai', 'หุ้นไทย (SET / mai)'],
  ['dr', 'DR หุ้นโลก'],
  ['tfex', 'TFEX (S50 / ทองคำ)'],
  ['us', 'หุ้นสหรัฐฯ & ETF'],
  ['open_account', 'เปิดพอร์ต VIP 3 โบรก'],
  ['general', 'คุยทั่วไป / ปรึกษาแผน'],
];

const STATUS_BADGE = {
  waiting: { text: '🟠 รอ GM เคาะห้อง', color: '#fbbf24' },
  claimed: { text: '🔵 GM กำลังดูแล', color: '#38bdf8' },
  answered: { text: '🟢 GM ตอบแล้ว', color: '#34d399' },
  closed: { text: '🔒 ปิดห้องแล้ว', color: '#94a3b8' },
};

const fmtTime = v => new Date(v).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });

export default function RoRoomModal({
  mode = 'view', // 'create' | 'view'
  roomId = null,
  initialDetail = null,
  viewer,
  priorityPasses = 0,
  playerPos,
  onClose,
  onChanged,
  onGmWalkToRoom,
}) {
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('thai');
  const [firstBody, setFirstBody] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [usePriority, setUsePriority] = useState(false);

  const [detail, setDetail] = useState(initialDetail);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [loadError, setLoadError] = useState('');
  const activeId = detail?.room?.id || roomId;

  useEffect(() => {
    if (!activeId) return;
    let alive = true;
    let pending = false;
    const load = async () => {
      if (pending) return;
      pending = true;
      try {
        const res = await fetch(`/api/community/ro-rooms?id=${encodeURIComponent(activeId)}`, { cache: 'no-store' });
        if (!res.ok) {
          if (alive) {
            if (res.status === 403 || res.status === 404) setDetail(null);
            setLoadError(res.status === 404 ? 'ไม่พบห้องนี้ในลาน' : res.status === 403 ? 'ห้องนี้เปิดให้เฉพาะเจ้าของและทีม GM' : 'โหลดห้องไม่สำเร็จ กำลังลองใหม่');
          }
          return;
        }
        const next = await res.json();
        if (alive) { setDetail(next); setLoadError(''); }
      } catch {
        if (alive) setLoadError('การเชื่อมต่อขัดข้อง กำลังโหลดห้องใหม่');
      } finally {
        pending = false;
      }
    };
    if (!detail || detail.room?.id !== activeId) load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [mode, activeId]);

  async function handleCreate(e) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/community/ro-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          title,
          tag,
          body: firstBody,
          isPrivate,
          usePriority: usePriority && priorityPasses > 0,
          x: playerPos?.x ?? 50,
          y: playerPos?.y ?? 68,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error === 'TOO_MANY_OPEN_ROOMS'
            ? 'คุณมีห้องที่เปิดค้างอยู่แล้ว 2 ห้อง กรุณาปิดห้องเดิมก่อนตั้งห้องใหม่'
            : data.error === 'NO_PRIORITY_PASS'
              ? 'บัตรคิวพิเศษ GM หมดแล้ว — แลกเพิ่มได้ที่บอร์ดกิจกรรมกลางลาน (150 🪙)'
              : data.error === 'DEMO_READ_ONLY'
                ? 'โหมด Demo ไม่สามารถตั้งห้องได้ กรุณาเข้า LINE จริง'
                : 'เปิดห้องไม่สำเร็จ กรุณาตรวจสอบข้อความ'
        );
        return;
      }
      setDetail(data.detail);
      onChanged?.();
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleKnock() {
    if (!activeId || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/community/ro-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'knock', roomId: activeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError('ไม่สามารถเคาะห้องได้');
        return;
      }
      if (data.detail) {
        setDetail(data.detail);
        onGmWalkToRoom?.(data.detail.room);
      }
      onChanged?.();
    } catch {
      setError('เชื่อมต่อไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleReply(e) {
    e.preventDefault();
    if (!activeId || !reply.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/community/ro-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reply', roomId: activeId, body: reply }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error === 'ROOM_CLOSED' ? 'ห้องนี้ปิดแล้ว' : 'ส่งข้อความไม่สำเร็จ');
        return;
      }
      setReply('');
      if (data.detail) setDetail(data.detail);
      onChanged?.();
    } catch {
      setError('เชื่อมต่อไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleThank(messageId) {
    if (!activeId || !messageId || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/community/ro-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'thank', roomId: activeId, messageId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error === 'DAILY_THANK_LIMIT_REACHED' ? 'ส่งคำขอบคุณ +5 🪙 ครบโควต้า 3 ครั้ง/วันแล้วครับ' : 'กดขอบคุณไม่สำเร็จ');
        return;
      }
      if (data.detail) setDetail(data.detail);
      onChanged?.();
    } catch {
      setError('เชื่อมต่อไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleAiAssist() {
    if (!activeId || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/community/ro-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ai-assist', roomId: activeId, prompt: reply }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error === 'INSUFFICIENT_AI_CREDITS'
            ? 'เครดิตถามน้องออม AI ไม่พอ — นำเหรียญนักออม 100 🪙 ไปแลก +3 เครดิตได้ที่บอร์ดกิจกรรมกลางลานครับ!'
            : 'เรียกน้องออม AI ไม่สำเร็จ กรุณาลองใหม่'
        );
        return;
      }
      setReply('');
      if (data.detail) setDetail(data.detail);
      onChanged?.();
    } catch {
      setError('เชื่อมต่อไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseRoom() {
    if (!activeId || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/community/ro-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close', roomId: activeId }),
      });
      if (res.ok) {
        onChanged?.();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }

  // Create mode before room exists
  if (mode === 'create' && !detail) {
    return (
      <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="ตั้งห้องถามบนหัว">
        <div className={styles.modalCard} style={{ maxWidth: 540 }}>
          <div className={styles.modalHeader}>
            <div>
              <h3>💬 ตั้งป้ายห้องถามบนหัว</h3>
              <p className={styles.sectionSub}>ป้ายคำถามจะลอยบนหัวตัวละครของคุณกลางลาน แล้วทีม GM / พาร์ทเนอร์จะเดินมาเคาะห้องตอบให้ทันที</p>
            </div>
            <button type="button" className={styles.closeBtn} onClick={onClose}>×</button>
          </div>

          {!viewer.authenticated ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <p style={{ margin: 0, color: '#cbd5e1', fontSize: 14 }}>
                เข้าสู่ระบบด้วย LINE 1 คลิกเพื่อตั้งป้ายถามทีม GM หนุ่ย &amp; พาร์ทเนอร์ได้เลย (รับสิทธิ์ทดลองฟรี 7 วัน!)
              </p>
              <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>
                💚 เข้า LINE ตั้งห้องถาม GM ฟรี 7 วัน →
              </a>
            </div>
          ) : (
            <form className={styles.formGrid} onSubmit={handleCreate}>
              {error && <div className={styles.errorBanner}>{error}</div>}
              <label className={styles.field}>
                ข้อความบนป้ายห้อง (จะแสดงบนหัวตัวละครในลาน · สูงสุด 90 ตัวอักษร)
                <input
                  required
                  minLength={3}
                  maxLength={90}
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="เช่น KTB หลุดแนวรับ ดูอะไรต่อดี? / สนใจเปิดพอร์ต บล.พาย"
                />
              </label>
              <label className={styles.field}>
                หมวดหมู่คำถาม
                <select value={tag} onChange={e => setTag(e.target.value)}>
                  {TAGS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className={styles.field}>
                รายละเอียดเพิ่มเติม (ไม่บังคับ)
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={firstBody}
                  onChange={e => setFirstBody(e.target.value)}
                  placeholder="พิมพ์ต้นทุน แนวรับที่ดูอยู่ หรือคำถามที่อยากให้ GM ช่วยดู..."
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#cbd5e1', cursor: 'pointer' }}>
                <input type="checkbox" checked={isPrivate} onChange={e => setIsPrivate(e.target.checked)} />
                <span>ตั้งเป็นห้องส่วนตัว (เห็นเฉพาะคุณกับทีม GM · เหมาะสำหรับถามเรื่องพอร์ต/บัญชี)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: priorityPasses > 0 ? '#fde68a' : '#64748b', cursor: priorityPasses > 0 ? 'pointer' : 'not-allowed', padding: '8px 10px', borderRadius: 10, background: priorityPasses > 0 ? 'rgba(245,194,107,0.12)' : 'rgba(15,23,42,0.5)', border: '1px solid rgba(245,194,107,0.28)' }}>
                <input
                  type="checkbox"
                  disabled={priorityPasses < 1}
                  checked={usePriority && priorityPasses > 0}
                  onChange={e => setUsePriority(e.target.checked)}
                />
                <span>
                  ⚡ ใช้บัตรคิวพิเศษ GM ดันห้องขึ้นบนสุดของคิว (มีอยู่ {priorityPasses} ใบ · แลกได้ที่ร้านเหรียญ 150 🪙)
                </span>
              </label>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="submit" className={styles.btnPrimary} disabled={busy || title.trim().length < 3}>
                  {busy ? 'กำลังตั้งป้าย…' : '🏮 ตั้งป้ายห้องกลางลานทันที'}
                </button>
                <button type="button" className={styles.btnGhost} onClick={onClose}>ยกเลิก</button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  const room = detail?.room;
  const messages = detail?.messages || [];
  const badge = STATUS_BADGE[room?.status || 'waiting'] || STATUS_BADGE.waiting;

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label={room?.title || 'ห้องถาม GM'}>
      <div className={styles.modalCard} style={{ maxWidth: 660 }}>
        <div className={styles.modalHeader}>
          <div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
              <span className={styles.optionBadge} style={{ color: badge.color }}>{badge.text}</span>
              {room?.priority && <span className={styles.optionBadge} style={{ background: 'rgba(245,194,107,0.22)', color: '#fde68a', borderColor: '#f59e0b' }}>⚡ คิวพิเศษ GM</span>}
              {room?.tagLabel && <span className={styles.lvTag}>{room.tagLabel}</span>}
              {room?.isPrivate && <span className={styles.optionBadge}>🔒 ส่วนตัว</span>}
            </div>
            <h3>{room?.title || (loadError ? 'ห้องคำถาม' : 'กำลังโหลดห้อง…')}</h3>
            {room && (
              <p className={styles.sectionSub}>
                ตั้งห้องโดย {room.ownerName} (Lv.{room.ownerLevel})
                {room.claimedByLabel ? ` · ดูแลโดย ${room.claimedByLabel}` : ' · รอทีม GM เคาะเข้ามาตอบ'}
              </p>
            )}
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose}>×</button>
        </div>

        {error && <div className={styles.errorBanner}>{error}</div>}

        {loadError && <div role="status" className={styles.errorBanner}>{loadError}</div>}

        {/* GM Knock CTA right inside the room */}
        {viewer.isGm && room && room.status === 'waiting' && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: 12, borderRadius: 14, background: 'rgba(245, 194, 107, 0.14)', border: '1px solid rgba(245, 194, 107, 0.45)' }}>
            <span style={{ fontSize: 13.5, color: '#fef3c7', fontWeight: 700 }}>
              🧙 คุณล็อกอินในสิทธิ์ {viewer.gmBadge} — เคาะห้องเพื่อรับเรื่องและแจ้งเจ้าของห้องได้เลย!
            </span>
            <button type="button" className={styles.btnPrimary} disabled={busy} onClick={handleKnock}>
              🚪 เคาะห้องรับเรื่อง
            </button>
          </div>
        )}

        {/* Messages */}
        <div className={styles.chatMessages} style={{ maxHeight: 360 }}>
          {messages.map(m =>
            m.senderRole === 'system' ? (
              <div
                key={m.id}
                style={{
                  textAlign: 'center',
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'rgba(245, 194, 107, 0.14)',
                  border: '1px dashed rgba(245, 194, 107, 0.4)',
                  color: '#fde68a',
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                {m.body}
              </div>
            ) : (
              <article key={m.id} className={`${styles.chatItem} ${m.senderRole === 'gm' ? styles.chatItemOwn : ''}`}>
                <div className={`${styles.miniAvatar} ${m.senderRole === 'gm' ? styles.miniAvatarVip : ''}`}>
                  <img src={m.senderSprite} alt="" />
                </div>
                <div className={styles.chatBody}>
                  <div className={styles.chatMeta}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong><PlazaName name={m.senderName} isGm={m.senderRole === 'gm' && m.senderBadge !== '🤖 น้องออม AI'} /></strong>
                      <span className={styles.optionBadge}>{m.senderRole === 'gm' && m.senderBadge !== '🤖 น้องออม AI' ? m.senderTitle : m.senderBadge}</span>
                    </div>
                    <time style={{ color: '#94a3b8', fontSize: 11 }}>{fmtTime(m.createdAt)}</time>
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.65, color: '#e2e8f0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    <TickerMessageBody text={m.body} />
                  </div>
                  {m.canThank && (
                    <div style={{ marginTop: 6 }}>
                      <button
                        type="button"
                        className={styles.btnGhost}
                        style={{ padding: '4px 10px', fontSize: 11.5, borderColor: 'rgba(245,194,107,0.45)', color: '#fde68a' }}
                        disabled={busy}
                        onClick={() => handleThank(m.id)}
                      >
                        🙏 ขอบคุณคนตอบ (+5 🪙)
                      </button>
                    </div>
                  )}
                  {m.thanked && (
                    <span className={styles.optionBadge} style={{ marginTop: 4, color: '#fde68a', display: 'inline-block' }}>
                      🙏 เจ้าของห้องขอบคุณแล้ว (+5 🪙)
                    </span>
                  )}
                </div>
              </article>
            )
          )}
          {room && !messages.length && (
            <p className={styles.sectionSub} style={{ textAlign: 'center', padding: '18px 0' }}>
              รอทีม GM เคาะห้องเข้ามาตอบครับ — เจ้าของห้องสามารถพิมพ์รายละเอียดเพิ่มได้ทันที
            </p>
          )}
        </div>

        {/* Reply Box */}
        {room && room.status !== 'closed' ? (
          viewer.authenticated ? (
            <form className={styles.formGrid} onSubmit={handleReply}>
              <label className={styles.field}>
                {viewer.isGm ? `ตอบในฐานะ ${viewer.gmLabel} (${viewer.gmBadge}) · พิมพ์ $PTT หรือ #NVDA80 เพื่อแนบการ์ดหุ้นได้` : 'พิมพ์ข้อความในห้องนี้ (พิมพ์ $PTT หรือ #NVDA80 เพื่อแนบการ์ดกราฟสดอัตโนมัติ)'}
                <textarea
                  rows={2}
                  maxLength={1600}
                  value={reply}
                  onChange={e => setReply(e.target.value)}
                  disabled={busy}
                  placeholder={viewer.isGm ? 'พิมพ์คำตอบหรือแนวทางให้สมาชิก เช่น ดูแนวรับ $PTT ที่...' : 'พิมพ์ถามต่อ เช่น $NVDA80 แนวรับอยู่ตรงไหนครับ?'}
                />
              </label>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {(viewer.isGm || room.own) && (
                    <button
                      type="button"
                      className={styles.btnGhost}
                      style={{ borderColor: 'rgba(56,189,248,0.45)', color: '#bae6fd' }}
                      disabled={busy}
                      onClick={handleAiAssist}
                      title="เรียกน้องออม AI ช่วยสรุปกรอบเช็กเบื้องต้นในห้องนี้ (สมาชิกหัก 1 เครดิต AI)"
                    >
                      🤖 เรียก @น้องออม AI ช่วยตอบก่อน
                    </button>
                  )}
                  {(viewer.isGm || room.own) && (
                    <button type="button" className={styles.btnGhost} disabled={busy} onClick={handleCloseRoom}>
                      ✓ ปิดจบห้องนี้
                    </button>
                  )}
                </div>
                <button type="submit" className={styles.btnPrimary} disabled={busy || !reply.trim()}>
                  {busy ? 'กำลังส่ง…' : viewer.isGm ? '🧙 ส่งคำตอบ GM →' : 'ส่งข้อความ →'}
                </button>
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: 12, borderRadius: 12, background: 'rgba(6,199,85,0.1)', border: '1px solid rgba(6,199,85,0.35)' }}>
              <span style={{ fontSize: 13, color: '#d1fae5' }}>อยากตั้งห้องถาม GM หรือคุยต่อในห้องนี้? เข้า LINE ทดลองฟรี 7 วันได้เลย</span>
              <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>💚 เข้า LINE ฟรี 7 วัน</a>
            </div>
          )
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {room?.status === 'closed' && <small className={styles.sectionSub}>ห้องนี้ปิดจบเรียบร้อยแล้ว</small>}
            <Link href="/open-account" className={styles.btnVip}>👑 สนใจเปิดพอร์ต VIP 3 โบรก →</Link>
          </div>
        )}
      </div>
    </div>
  );
}
