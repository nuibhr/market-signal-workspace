'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Headphones, MessageSquare, Send, Sparkles } from 'lucide-react';

const TEAM_OPTIONS = [
  ['marketing', '💳 บัญชี · การชำระเงิน · เปิดสิทธิ์ VIP'],
  ['analyst', '📊 การใช้งานสแกน · กราฟ · แผนเทรด'],
];

const STATUS_BADGE = {
  pending: { label: 'รับเรื่องแล้ว', color: '#fbbf24' },
  review: { label: 'ทีมงานกำลังตรวจ', color: '#38bdf8' },
  answered: { label: 'แอดมินตอบแล้ว', color: '#34d399' },
  closed: { label: 'ปิดเรื่องแล้ว', color: '#94a3b8' },
};

export default function QuickSupportCard({ account, rights, trial, onGoBilling }) {
  const [threads, setThreads] = useState([]);
  const [team, setTeam] = useState('marketing');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [openForm, setOpenForm] = useState(false);

  const isActive = rights?.tier === 'trial' || rights?.tier === 'subscriber';

  useEffect(() => {
    if (!account || account.demo) return undefined;
    const controller = new AbortController();
    fetch('/api/community?page=1', { cache: 'no-store', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!controller.signal.aborted && Array.isArray(d?.threads)) {
          setThreads(d.threads.slice(0, 4));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [account]);

  async function submitTicket(event) {
    event.preventDefault();
    if (busy || !subject.trim() || !body.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/community', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-thread',
          team,
          subject: subject.trim(),
          body: body.trim(),
          operationId: crypto.randomUUID(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'SEND_FAILED');
      setSubject('');
      setBody('');
      setOpenForm(false);
      setNotice('ส่งข้อความถึงทีมแอดมินแล้ว! ระบบแจ้งเตือนทีมงานทันที คุณสามารถติดตามคำตอบได้ที่นี่หรือในลานนักเทรด');
      const refresh = await fetch('/api/community?page=1', { cache: 'no-store' });
      if (refresh.ok) {
        const d = await refresh.json();
        if (Array.isArray(d?.threads)) setThreads(d.threads.slice(0, 4));
      }
    } catch {
      setError('ส่งข้อความไม่สำเร็จ กรุณาลองอีกครั้งในสักครู่');
    } finally {
      setBusy(false);
    }
  }

  if (!account) return null;

  return (
    <section className="account-card" aria-label="เริ่มต้นใช้งานและศูนย์ช่วยเหลือด่วน">
      <div className="account-section-heading">
        <div>
          <span className="account-kicker">QUICK START &amp; SUPPORT / เริ่มใช้งานง่ายใน 3 ขั้น</span>
          <h2>เริ่มต้นใช้งาน &amp; ติดต่อแอดมิน</h2>
          <p>เช็กความพร้อมบัญชีของคุณ และทักหาทีมงานได้โดยตรงจากหน้านี้โดยไม่ต้องสลับแอป</p>
        </div>
      </div>

      {/* 3-Step Onboarding Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '10px',
          marginBottom: '16px',
        }}
      >
        <div
          style={{
            padding: '12px 14px',
            borderRadius: '14px',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(52, 211, 153, 0.3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#34d399', fontSize: '12px', fontWeight: 800 }}>
            <CheckCircle2 size={15} /> ขั้นที่ 1 · เชื่อมบัญชี LINE แล้ว
          </div>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#cbd5e1' }}>
            บันทึกสิทธิ์, Watchlist และประวัติใช้งานซิงก์ครบทุกเครื่อง
          </p>
        </div>

        <div
          style={{
            padding: '12px 14px',
            borderRadius: '14px',
            background: isActive ? 'rgba(16, 185, 129, 0.1)' : 'rgba(56, 189, 248, 0.1)',
            border: `1px solid ${isActive ? 'rgba(52, 211, 153, 0.3)' : 'rgba(56, 189, 248, 0.35)'}`,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: isActive ? '#34d399' : '#38bdf8',
              fontSize: '12px',
              fontWeight: 800,
            }}
          >
            {isActive ? <CheckCircle2 size={15} /> : <Sparkles size={15} />} ขั้นที่ 2 · {isActive ? 'เปิดสิทธิ์ใช้งานแล้ว' : 'รับสิทธิ์ 7 วัน หรือสแกน QR'}
          </div>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#cbd5e1' }}>
            {isActive
              ? 'สามารถเปิดดูการ์ดเรดาร์ สแกนสูตร SMC และฟังเสียงแจ้งเตือนได้ทันที'
              : trial?.canStart
                ? 'กดปุ่ม "เริ่มทดลอง 7 วัน" ด้านบนฟรี หรือสแกน QR PromptPay ได้เลย'
                : 'สแกน QR PromptPay (฿159/฿399) หรือจ่ายบัตรด้านล่างเพื่อปลดล็อกทันที'}
          </p>
          {!isActive && (
            <button
              type="button"
              className="account-secondary"
              style={{ marginTop: '8px', padding: '6px 10px', fontSize: '11.5px' }}
              onClick={onGoBilling}
            >
              เลือกแพ็กเกจ / สแกน QR <ArrowRight size={13} />
            </button>
          )}
        </div>

        <div
          style={{
            padding: '12px 14px',
            borderRadius: '14px',
            background: 'rgba(15, 23, 42, 0.6)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#f8fafc', fontSize: '12px', fontWeight: 800 }}>
            <Sparkles size={15} color="#fbbf24" /> ขั้นที่ 3 · ลุยสแกนหุ้น &amp; โพยจริง
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
            <a href="/thai" className="account-secondary" style={{ padding: '5px 10px', fontSize: '11.5px', textDecoration: 'none' }}>
              🇹🇭 เรดาร์ไทย
            </a>
            <a href="/dr" className="account-secondary" style={{ padding: '5px 10px', fontSize: '11.5px', textDecoration: 'none' }}>
              🌏 DR80
            </a>
            <a href="/playbook" className="account-secondary" style={{ padding: '5px 10px', fontSize: '11.5px', textDecoration: 'none' }}>
              📡 โพยจริง
            </a>
          </div>
        </div>
      </div>

      {/* Quick Support Action Box */}
      <div
        style={{
          padding: '14px 16px',
          borderRadius: '16px',
          background: 'rgba(15, 23, 42, 0.72)',
          border: '1px solid rgba(56, 189, 248, 0.22)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Headphones size={20} color="#38bdf8" />
            <div>
              <strong style={{ display: 'block', fontSize: '14px', color: '#f8fafc' }}>
                ติดปัญหาการชำระเงิน / สิทธิ์ใช้งาน / วิธีใช้ระบบ?
              </strong>
              <small style={{ color: '#94a3b8', fontSize: '12px' }}>
                ส่งข้อความตรงถึงแอดมินที่นี่ ระบบแจ้งเตือนทีมงานทันทีพร้อมตอบกลับในระบบ
              </small>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {!account.demo && (
              <button
                type="button"
                className="account-primary"
                style={{ padding: '8px 14px', fontSize: '12.5px' }}
                onClick={() => {
                  setOpenForm((v) => !v);
                  setError('');
                  setNotice('');
                }}
              >
                <MessageSquare size={14} /> {openForm ? 'ซ่อนฟอร์ม' : 'ทักแอดมิน / แจ้งปัญหา'}
              </button>
            )}
            <a href="/community" className="account-secondary" style={{ padding: '8px 12px', fontSize: '12.5px', textDecoration: 'none' }}>
              ไปห้องชุมชน ↗
            </a>
          </div>
        </div>

        {notice && (
          <p className="account-alert success" role="status" style={{ marginTop: '12px', marginBottom: 0 }}>
            <Check size={15} /> {notice}
          </p>
        )}
        {error && (
          <p className="account-alert error" role="alert" style={{ marginTop: '12px', marginBottom: 0 }}>
            {error}
          </p>
        )}

        {openForm && !account.demo && (
          <form onSubmit={submitTicket} style={{ display: 'grid', gap: '10px', marginTop: '14px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              <label style={{ display: 'grid', gap: '4px', fontSize: '12px', color: '#cbd5e1' }}>
                เลือกหมวดที่ต้องการให้ช่วย
                <select
                  value={team}
                  onChange={(e) => setTeam(e.target.value)}
                  style={{
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: '#0b1424',
                    color: '#f8fafc',
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                  }}
                >
                  {TEAM_OPTIONS.map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'grid', gap: '4px', fontSize: '12px', color: '#cbd5e1' }}>
                หัวข้อสั้นๆ
                <input
                  required
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="เช่น สแกน QR แล้วอยากเช็กสิทธิ์ / สอบถามลิงก์ Telegram"
                  style={{
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: '#0b1424',
                    color: '#f8fafc',
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                  }}
                />
              </label>
            </div>
            <label style={{ display: 'grid', gap: '4px', fontSize: '12px', color: '#cbd5e1' }}>
              รายละเอียด
              <textarea
                required
                rows={3}
                maxLength={1200}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="พิมพ์รายละเอียดปัญหาหรือคำถามได้เลยครับ ทีมงานจะเห็นบัญชี LINE ของคุณอัตโนมัติ"
                style={{
                  padding: '9px 12px',
                  borderRadius: '10px',
                  background: '#0b1424',
                  color: '#f8fafc',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                  resize: 'vertical',
                }}
              />
            </label>
            <div>
              <button type="submit" className="account-primary" disabled={busy}>
                <Send size={14} /> {busy ? 'กำลังส่ง…' : 'ส่งข้อความถึงแอดมิน'}
              </button>
            </div>
          </form>
        )}

        {threads.length > 0 && (
          <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(148, 163, 184, 0.14)' }}>
            <small style={{ display: 'block', color: '#94a3b8', fontSize: '11.5px', marginBottom: '8px' }}>
              ประวัติคำถามล่าสุดของคุณ ({threads.length} รายการ)
            </small>
            <div style={{ display: 'grid', gap: '6px' }}>
              {threads.map((t) => {
                const st = STATUS_BADGE[t.status] || { label: t.status, color: '#94a3b8' };
                return (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '8px 10px',
                      borderRadius: '10px',
                      background: 'rgba(11, 20, 36, 0.72)',
                      fontSize: '12px',
                    }}
                  >
                    <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{t.subject}</span>
                    <span style={{ color: st.color, fontWeight: 700, whiteSpace: 'nowrap' }}>{st.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
