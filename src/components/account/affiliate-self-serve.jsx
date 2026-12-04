'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Gift, Save, Share2, Sparkles, Wallet } from 'lucide-react';

const ERRORS = {
  INVALID_REFERRAL_CODE: 'รหัสแนะนำต้องเป็นภาษาอังกฤษ/ตัวเลข 3–24 ตัวอักษร (เช่น NUGAOM88)',
  REFERRAL_CODE_TAKEN: 'รหัสแนะนำนี้มีผู้ใช้งานแล้ว กรุณาลองเปลี่ยนรหัสใหม่',
  DEMO_READ_ONLY: 'บัญชี Demo เปิดลิงก์ Affiliate ไม่ได้ กรุณาเข้าสู่ระบบ LINE จริง',
};

const thb = (v) => `฿${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export default function AffiliateSelfServeCard({ account }) {
  const [data, setData] = useState(null);
  const [customCode, setCustomCode] = useState('');
  const [payoutNote, setPayoutNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copiedType, setCopiedType] = useState('');

  useEffect(() => {
    if (!account || account.demo) return undefined;
    const controller = new AbortController();
    fetch('/api/referral/self', { cache: 'no-store', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!controller.signal.aborted && d) {
          setData(d);
          setPayoutNote(d.partner?.payout_note || '');
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [account]);

  if (!account || account.demo) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://nugaom.io';
  const refCode = data?.partner?.code || '';
  const refLink = refCode ? `${origin}/?ref=${refCode}` : '';
  const minPayout = data?.minPayoutThb || 500;
  const pendingThb = Number(data?.stats?.pendingThb || 0);
  const pct = Math.min(100, Math.round((pendingThb / minPayout) * 100));

  async function saveAffiliate(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/referral/self', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: refCode ? undefined : customCode.trim(),
          payoutNote: payoutNote.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'SAVE_FAILED');
      setData(json);
      setPayoutNote(json.partner?.payout_note || '');
      setNotice(refCode ? 'บันทึกข้อมูลบัญชีรับโอนค่าคอมฯ เรียบร้อยแล้ว ✓' : 'เปิดลิงก์ Affiliate 30% ของคุณเรียบร้อยแล้ว! แชร์ให้เพื่อนได้เลย');
    } catch (err) {
      setError(ERRORS[err.message] || 'ทำรายการไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  }

  function copyText(text, type) {
    navigator.clipboard?.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType((prev) => (prev === type ? '' : prev)), 2000);
  }

  return (
    <section className="account-card" id="affiliate-program" aria-label="โปรแกรมแนะนำเพื่อน Affiliate 30%">
      <div className="account-section-heading">
        <div>
          <span className="account-kicker">AFFILIATE 30% · แชร์ลิงก์รับรายได้ทุกบิล</span>
          <h2><Gift size={18} style={{ verticalAlign: '-3px', marginRight: '6px', color: '#fbbf24' }} />โปรแกรมแนะนำเพื่อนรับค่าคอมฯ 30%</h2>
          <p>
            แชร์ลิงก์ส่วนตัวให้เพื่อนสมัครใช้งานผ่าน Stripe / PromptPay รับส่วนแบ่ง <strong>30% ทุกบิล</strong> · โอนรวมทุกวันที่ <strong>5 ของเดือน</strong> เมื่อสะสมครบ <strong>{thb(minPayout)}</strong> (ยอดไม่ถึงทบเดือนถัดไปอัตโนมัติ)
          </p>
        </div>
      </div>

      {error && <p className="account-alert error" role="alert">{error}</p>}
      {notice && <p className="account-alert success" role="status"><Check size={15} /> {notice}</p>}

      {!data?.enrolled ? (
        <form onSubmit={saveAffiliate} style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <label style={{ display: 'grid', gap: '4px', fontSize: '12px', color: '#cbd5e1' }}>
              ตั้งรหัสแนะนำส่วนตัว (ไม่บังคับ · ระบบสุ่มให้ได้)
              <input
                maxLength={24}
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                placeholder="เช่น TRADER88 (ว่างไว้เพื่อสุ่มอัตโนมัติ)"
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: '#0b1424',
                  color: '#f8fafc',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                }}
              />
            </label>
            <label style={{ display: 'grid', gap: '4px', fontSize: '12px', color: '#cbd5e1' }}>
              พร้อมเพย์ / เลขบัญชีรับโอนค่าคอมฯ (กรอกทีหลังได้)
              <input
                maxLength={180}
                value={payoutNote}
                onChange={(e) => setPayoutNote(e.target.value)}
                placeholder="เช่น พร้อมเพย์ 08X-XXX-XXXX ชื่อ-สกุล"
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: '#0b1424',
                  color: '#f8fafc',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                }}
              />
            </label>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button type="submit" className="account-primary" disabled={busy}>
              <Sparkles size={15} /> {busy ? 'กำลังสร้างลิงก์…' : 'เปิดลิงก์ Affiliate 30% ของฉันทันที'}
            </button>
            <small style={{ color: '#94a3b8', fontSize: '12px' }}>
              1 บัญชี LINE เปิดได้ 1 รหัส · ระบบป้องกันการสมัครผ่านลิงก์ตัวเองอัตโนมัติ
            </small>
          </div>
        </form>
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          <div
            style={{
              padding: '14px 16px',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(56, 189, 248, 0.12))',
              border: '1px solid rgba(52, 211, 153, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#34d399', display: 'block' }}>
                🔗 ลิงก์แนะนำส่วนตัวของคุณ (ส่วนแบ่ง {data.partner?.commission_rate_pct ?? 30}%)
              </span>
              <code style={{ fontSize: '14px', fontWeight: 800, color: '#f8fafc', wordBreak: 'break-all' }}>{refLink}</code>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="account-primary" style={{ padding: '8px 14px', fontSize: '12.5px' }} onClick={() => copyText(refLink, 'link')}>
                {copiedType === 'link' ? <Check size={14} /> : <Copy size={14} />} {copiedType === 'link' ? 'คัดลอกลิงก์แล้ว!' : 'คัดลอกลิงก์'}
              </button>
              <button
                type="button"
                className="account-secondary"
                style={{ padding: '8px 12px', fontSize: '12.5px' }}
                onClick={() =>
                  copyText(
                    `📊 แนะนำเว็บสแกนหุ้นไทย · DR80 · หุ้นสหรัฐฯ พร้อมแผน Stop กระชับ + สูตร SMC และน้องออม AI ลองใช้ฟรี 7 วันเต็มสิทธิ์ผ่านลิงก์นี้ได้เลยครับ 👉 ${refLink}`,
                    'promo'
                  )
                }
              >
                <Share2 size={14} /> {copiedType === 'promo' ? 'คัดลอกข้อความแล้ว!' : 'คัดลอกข้อความชวนเพื่อน'}
              </button>
            </div>
          </div>

          <div className="account-metrics account-metrics-4">
            <div><span>เพื่อนที่สมัครผ่านลิงก์</span><strong>{data.stats?.referredCount ?? 0} คน</strong><small>นับจากลิงก์ ?ref={refCode}</small></div>
            <div><span>เพื่อนที่สมัครแพ็กเกจแล้ว</span><strong>{data.stats?.paidSubscribers ?? 0} คน</strong><small>ยอดขายรวม {thb(data.stats?.totalGrossThb)}</small></div>
            <div><span>ค่าคอมฯ 30% รอโอน</span><strong style={{ color: '#fbbf24' }}>{thb(pendingThb)}</strong><small>{pendingThb >= minPayout ? '✅ ถึงเกณฑ์โอนรอบวันที่ 5' : `อีก ${thb(minPayout - pendingThb)} ครบขั้นต่ำ`}</small></div>
            <div><span>รับโอนแล้วสะสม</span><strong style={{ color: '#34d399' }}>{thb(data.stats?.paidThb)}</strong><small>โอนทุกวันที่ 5 ของเดือน</small></div>
          </div>

          {/* Payout threshold bar */}
          <div style={{ padding: '10px 14px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.72)', border: '1px solid rgba(148, 163, 184, 0.16)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
              <span style={{ color: '#cbd5e1', fontWeight: 700 }}><Wallet size={13} style={{ verticalAlign: '-2px', marginRight: '5px' }} />ความคืบหน้าเกณฑ์โอนรอบวันที่ 5</span>
              <span style={{ color: pendingThb >= minPayout ? '#34d399' : '#fbbf24', fontWeight: 800 }}>
                {thb(pendingThb)} / {thb(minPayout)} ({pct}%)
              </span>
            </div>
            <div style={{ height: '7px', borderRadius: '999px', background: 'rgba(30, 41, 59, 0.9)', overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', borderRadius: '999px', background: pendingThb >= minPayout ? 'linear-gradient(90deg, #10b981, #34d399)' : 'linear-gradient(90deg, #f59e0b, #38bdf8)' }} />
            </div>
          </div>

          <form onSubmit={saveAffiliate} style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label style={{ flex: '1 1 260px', display: 'grid', gap: '4px', fontSize: '12px', color: '#cbd5e1' }}>
              พร้อมเพย์ / เลขบัญชีรับโอนค่าคอมมิชชัน
              <input
                maxLength={180}
                value={payoutNote}
                onChange={(e) => setPayoutNote(e.target.value)}
                placeholder="เช่น พร้อมเพย์ 08X-XXX-XXXX ชื่อบัญชี ..."
                style={{
                  padding: '9px 12px',
                  borderRadius: '10px',
                  background: '#0b1424',
                  color: '#f8fafc',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                }}
              />
            </label>
            <button type="submit" className="account-secondary" disabled={busy} style={{ minHeight: '40px' }}>
              <Save size={14} /> {busy ? 'กำลังบันทึก…' : 'บันทึกบัญชีรับโอน'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
