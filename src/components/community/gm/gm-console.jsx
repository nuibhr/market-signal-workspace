'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  Activity, ArrowLeft, Bell, Building2, Check, Gift, MessagesSquare,
  Pin, RefreshCw, Send, Shield, Trophy, Users, X, Zap,
} from 'lucide-react';
import { browserId } from '../../../security/browser-id.mjs';

const API = '/api/gm/console';

const styles = {
  page: { minHeight: '100vh', background: '#0b1620', color: '#ecf5fa', padding: '24px 18px 48px', fontFamily: 'inherit' },
  wrap: { maxWidth: 1120, margin: '0 auto', display: 'grid', gap: 18 },
  header: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingBottom: 14, borderBottom: '1px solid #223847' },
  titleRow: { display: 'flex', alignItems: 'center', gap: 10 },
  badge: { padding: '4px 10px', borderRadius: 999, background: '#1a3a45', border: '1px solid #66d9c6', color: '#9cf7e6', fontSize: 12, fontWeight: 700 },
  statGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 },
  statCard: { padding: '14px 16px', borderRadius: 14, background: '#122431', border: '1px solid #264050', display: 'grid', gap: 4 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 16 },
  card: { padding: 18, borderRadius: 16, background: '#11222f', border: '1px solid #294354', display: 'grid', gap: 12, alignContent: 'start' },
  input: { width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #355466', background: '#0b1822', color: '#f3f9fc', font: 'inherit' },
  btnPrimary: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '10px 15px', borderRadius: 10, border: 0, background: '#7ee6d4', color: '#0d2429', fontWeight: 700, cursor: 'pointer' },
  btnSec: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px 12px', borderRadius: 9, border: '1px solid #3a596c', background: '#193242', color: '#e4f2f8', fontWeight: 600, cursor: 'pointer', fontSize: 13 },
  roomItem: { padding: '10px 12px', borderRadius: 11, background: '#0e1d28', border: '1px solid #233b4b', display: 'grid', gap: 6 },
};

export default function GmConsole({ gmName }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [broadcastBody, setBroadcastBody] = useState('');
  const [linkedRoom, setLinkedRoom] = useState('');

  const [flash, setFlash] = useState({
    symbol: 'SET',
    question: '',
    opt0: '',
    opt1: '',
    opt2: '',
    correctIndex: 0,
    rewardCoins: 30,
    explain: '',
    hours: 4,
  });

  const [bonus, setBonus] = useState({ memberId: '', coins: 100, scrolls: 1, reason: 'gm-event' });

  const load = useCallback(async () => {
    try {
      const res = await fetch(API, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw Error(json.error || 'LOAD_FAILED');
      setData(json);
      setError('');
    } catch (e) {
      setError('โหลดข้อมูล GM Console ไม่สำเร็จ: ' + e.message);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 30_000);
    return () => clearInterval(timer);
  }, [load]);

  async function runAction(payload) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw Error(json.error || 'ACTION_FAILED');
      if (json.snapshot) setData(json.snapshot);
      if (json.message) setNotice(json.message);
      return true;
    } catch (e) {
      setError('ดำเนินการไม่สำเร็จ: ' + e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submitBroadcast(e) {
    e.preventDefault();
    const ok = await runAction({ action: 'broadcast', body: broadcastBody, linkedRoom: linkedRoom || null, requestId: browserId() });
    if (ok) { setBroadcastBody(''); setLinkedRoom(''); }
  }

  async function submitFlash(e) {
    e.preventDefault();
    const options = [flash.opt0, flash.opt1, flash.opt2].map((x) => x.trim()).filter(Boolean);
    const ok = await runAction({
      action: 'launchFlash',
      symbol: flash.symbol,
      question: flash.question,
      options,
      correctIndex: Number(flash.correctIndex),
      rewardCoins: Number(flash.rewardCoins),
      explain: flash.explain,
      hours: Number(flash.hours),
    });
    if (ok) setFlash({ symbol: 'SET', question: '', opt0: '', opt1: '', opt2: '', correctIndex: 0, rewardCoins: 30, explain: '', hours: 4 });
  }

  async function submitBonus(e) {
    e.preventDefault();
    const ok = await runAction({
      action: 'grantBonus',
      memberId: bonus.memberId,
      coins: Number(bonus.coins),
      scrolls: Number(bonus.scrolls),
      reason: bonus.reason,
    });
    if (ok) setBonus({ memberId: '', coins: 100, scrolls: 1, reason: 'gm-event' });
  }

  const stats = data?.stats || { activeWalkers: 0, totalBusinesses: 0, questsClaimedToday: 0, trackedHoldings: 0, scansToday: 0 };

  return (
    <div style={styles.page}>
      <div style={styles.wrap}>
        <header style={styles.header}>
          <div style={styles.titleRow}>
            <Shield size={24} color="#7ee6d4" />
            <div>
              <h1 style={{ margin: 0, fontSize: 22 }}>NUGAOM GM Console</h1>
              <small style={{ color: '#9ab6c6' }}>ห้องควบคุมแยกขาดจากหน้าผู้เล่น · เข้าใช้งานโดย {gmName}</small>
            </div>
            <span style={styles.badge}>GM ONLY</span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={styles.btnSec} onClick={load} disabled={busy}><RefreshCw size={14} /> รีเฟรชสด</button>
            <a href="/community" style={{ ...styles.btnSec, textDecoration: 'none' }}><ArrowLeft size={14} /> ดูลานผู้เล่น (/community)</a>
          </div>
        </header>

        {error && <p role="alert" style={{ margin: 0, padding: '10px 14px', borderRadius: 10, background: '#3a1a20', border: '1px solid #ff8787', color: '#ffdede' }}>{error}</p>}
        {notice && <p role="status" style={{ margin: 0, padding: '10px 14px', borderRadius: 10, background: '#14382c', border: '1px solid #6fe3ba', color: '#d8ffef' }}><Check size={15} style={{ verticalAlign: 'middle' }} /> {notice}</p>}

        {/* Live Telemetry */}
        <section style={styles.statGrid} aria-label="สถิติลานสด">
          <div style={styles.statCard}><small style={{ color: '#9ab6c6' }}><Users size={14} /> ออนไลน์ในลาน (15 นาที)</small><strong style={{ fontSize: 24 }}>{stats.activeWalkers}</strong></div>
          <div style={styles.statCard}><small style={{ color: '#9ab6c6' }}><Building2 size={14} /> กิจการ Idle ที่เปิดแล้ว</small><strong style={{ fontSize: 24 }}>{stats.totalBusinesses}</strong></div>
          <div style={styles.statCard}><small style={{ color: '#9ab6c6' }}><Activity size={14} /> เควสที่รับรางวัลวันนี้</small><strong style={{ fontSize: 24 }}>{stats.questsClaimedToday}</strong></div>
          <div style={styles.statCard}><small style={{ color: '#9ab6c6' }}><Shield size={14} /> หุ้นที่ซิงก์เฝ้าพอร์ต</small><strong style={{ fontSize: 24 }}>{stats.trackedHoldings}</strong></div>
          <div style={styles.statCard}><small style={{ color: '#9ab6c6' }}><Trophy size={14} /> สแกนด้วยอาวุธวันนี้</small><strong style={{ fontSize: 24 }}>{stats.scansToday}</strong></div>
        </section>

        <div style={styles.grid}>
          {/* 1. GM Voice Broadcast (TTS 0.5s pause) */}
          <section style={styles.card}>
            <div style={styles.titleRow}><Bell size={18} color="#f5cf84" /><h2 style={{ margin: 0, fontSize: 17 }}>ประกาศเสียง GM หนุ่ย (TTS)</h2></div>
            <p style={{ margin: 0, fontSize: 13, color: '#adc3d0' }}>
              หลังส่งข้อความ ระบบจะอ่านแจ้งเตือนอัตโนมัติทั่วเมือง: &ldquo;จีเอ็มหนุ่ย บอกว่า&rdquo; → หยุด 0.5 วิ → เนื้อหาประกาศ
            </p>
            <form onSubmit={submitBroadcast} style={{ display: 'grid', gap: 10 }}>
              <textarea
                required
                minLength={3}
                maxLength={140}
                rows={3}
                style={styles.input}
                value={broadcastBody}
                onChange={(e) => setBroadcastBody(e.target.value)}
                placeholder="พิมพ์ข้อความประกาศข่าวตลาดหรือเรียกเข้าห้อง…"
              />
              <select style={styles.input} value={linkedRoom} onChange={(e) => setLinkedRoom(e.target.value)}>
                <option value="">ไม่ต้องแนบลิงก์ห้อง</option>
                {(data?.rooms || []).filter((r) => !r.isPrivate).map((r) => (
                  <option key={r.id} value={r.id}>แนบห้อง: {r.title}</option>
                ))}
              </select>
              <button type="submit" style={styles.btnPrimary} disabled={busy || !broadcastBody.trim()}>
                <Send size={15} /> ส่งประกาศเสียงทั่วเมือง
              </button>
            </form>
            {!!data?.broadcasts?.length && (
              <div style={{ display: 'grid', gap: 6, marginTop: 4 }}>
                <small style={{ color: '#9cb7c7' }}>ประกาศล่าสุด</small>
                {data.broadcasts.slice(0, 5).map((b) => (
                  <div key={b.seq} style={styles.roomItem}>
                    <small style={{ color: '#f1d08e' }}>#{b.seq} · {b.alias}</small>
                    <span style={{ fontSize: 13 }}>{b.body}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Chat Rooms & Head Sign Moderation */}
          <section style={styles.card}>
            <div style={styles.titleRow}><MessagesSquare size={18} color="#7ee6d4" /><h2 style={{ margin: 0, fontSize: 17 }}>จัดการห้องคุย &amp; ป้ายคำถามบนหัว ({data?.rooms?.length || 0})</h2></div>
            {!data?.rooms?.length ? (
              <p style={{ margin: 0, fontSize: 13, color: '#9bb3c2' }}>ยังไม่มีห้องที่เปิดอยู่บนลานในขณะนี้</p>
            ) : (
              <div style={{ display: 'grid', gap: 8, maxHeight: 420, overflow: 'auto' }}>
                {data.rooms.map((r) => (
                  <article key={r.id} style={styles.roomItem}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{r.priority > 0 ? '📌 ' : ''}{r.title}</strong>
                      <small style={{ color: '#9de5d7' }}>{r.status}</small>
                    </div>
                    <small style={{ color: '#9eb6c5' }}>โดย {r.ownerName || 'สมาชิก'} · หมวด {r.tag} · {r.replyCount} ข้อความ</small>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {r.status === 'waiting' && (
                        <button type="button" style={styles.btnSec} disabled={busy} onClick={() => runAction({ action: 'knockRoom', roomId: r.id })}>
                          GM เข้าดูแล
                        </button>
                      )}
                      <button type="button" style={styles.btnSec} disabled={busy} onClick={() => runAction({ action: 'pinRoom', roomId: r.id })}>
                        <Pin size={13} /> {r.priority > 0 ? 'ถอดหมุด' : 'ปักหมุด'}
                      </button>
                      <button type="button" style={styles.btnSec} disabled={busy} onClick={() => runAction({ action: 'closeRoom', roomId: r.id })}>
                        <X size={13} /> ปิดห้อง
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 3. Launch Live Flash Mini-Quest */}
          <section style={styles.card}>
            <div style={styles.titleRow}><Zap size={18} color="#f5cf84" /><h2 style={{ margin: 0, fontSize: 17 }}>ปล่อยมินิเควสทายสัญญาณสด (1 คลิก)</h2></div>
            {data?.activeFlash && (
              <div style={styles.roomItem}>
                <small style={{ color: '#9ef2e0' }}>โจทย์ที่กำลังเปิดอยู่ (+{data.activeFlash.rewardCoins} 🪙)</small>
                <strong>{data.activeFlash.question}</strong>
              </div>
            )}
            <form onSubmit={submitFlash} style={{ display: 'grid', gap: 8 }}>
              <input style={styles.input} placeholder="คำถาม เช่น PTT เบรก 38.5 พร้อมวอลุ่ม 2x หมายถึงอะไร?" required minLength={8} value={flash.question} onChange={(e) => setFlash((f) => ({ ...f, question: e.target.value }))} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input style={styles.input} placeholder="หุ้น/หัวข้อ (เช่น SET)" value={flash.symbol} onChange={(e) => setFlash((f) => ({ ...f, symbol: e.target.value.toUpperCase() }))} />
                <input style={styles.input} type="number" min={10} max={200} placeholder="รางวัลเหรียญ" value={flash.rewardCoins} onChange={(e) => setFlash((f) => ({ ...f, rewardCoins: e.target.value }))} />
              </div>
              <input style={styles.input} required placeholder="ตัวเลือกที่ 1 (index 0)" value={flash.opt0} onChange={(e) => setFlash((f) => ({ ...f, opt0: e.target.value }))} />
              <input style={styles.input} required placeholder="ตัวเลือกที่ 2 (index 1)" value={flash.opt1} onChange={(e) => setFlash((f) => ({ ...f, opt1: e.target.value }))} />
              <input style={styles.input} placeholder="ตัวเลือกที่ 3 (ไม่บังคับ)" value={flash.opt2} onChange={(e) => setFlash((f) => ({ ...f, opt2: e.target.value }))} />
              <select style={styles.input} value={flash.correctIndex} onChange={(e) => setFlash((f) => ({ ...f, correctIndex: Number(e.target.value) }))}>
                <option value={0}>เฉลย: ตัวเลือกที่ 1</option>
                <option value={1}>เฉลย: ตัวเลือกที่ 2</option>
                <option value={2}>เฉลย: ตัวเลือกที่ 3</option>
              </select>
              <input style={styles.input} placeholder="คำอธิบายสั้นๆ หลังผู้เล่นกดตอบ" value={flash.explain} onChange={(e) => setFlash((f) => ({ ...f, explain: e.target.value }))} />
              <button type="submit" style={styles.btnPrimary} disabled={busy}><Zap size={15} /> ปล่อยมินิเควสเข้าลานทันที</button>
            </form>
          </section>

          {/* 4. Arena Settlement & Bonus Grant */}
          <section style={styles.card}>
            <div style={styles.titleRow}><Gift size={18} color="#9cf7e6" /><h2 style={{ margin: 0, fontSize: 17 }}>แจกโบนัส &amp; ปิดรอบ Daily Pick</h2></div>
            <button type="button" style={styles.btnSec} disabled={busy} onClick={() => runAction({ action: 'settleArena' })}>
              <Trophy size={15} /> สั่งตรวจและปิดรอบ Daily Pick ทันที
            </button>
            <form onSubmit={submitBonus} style={{ display: 'grid', gap: 8, paddingTop: 8, borderTop: '1px solid #243b4a' }}>
              <small style={{ color: '#a5becd' }}>แจก NUGA Coin / ใบกันแตก (ลงบัญชี Ledger ฝั่ง Server อัตโนมัติ)</small>
              <input style={styles.input} required placeholder="Member ID หรือ LINE ID ของสมาชิก" value={bonus.memberId} onChange={(e) => setBonus((b) => ({ ...b, memberId: e.target.value }))} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input style={styles.input} type="number" min={0} max={2000} placeholder="NUGA Coin" value={bonus.coins} onChange={(e) => setBonus((b) => ({ ...b, coins: e.target.value }))} />
                <input style={styles.input} type="number" min={0} max={10} placeholder="ใบกันแตก" value={bonus.scrolls} onChange={(e) => setBonus((b) => ({ ...b, scrolls: e.target.value }))} />
              </div>
              <input style={styles.input} placeholder="หมายเหตุกิจกรรม" value={bonus.reason} onChange={(e) => setBonus((b) => ({ ...b, reason: e.target.value }))} />
              <button type="submit" style={styles.btnPrimary} disabled={busy || !bonus.memberId.trim()}>
                <Gift size={15} /> มอบโบนัสให้สมาชิก
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
