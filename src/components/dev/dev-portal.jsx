'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Terminal,
  ShieldCheck,
  Users,
  ArrowUpRight,
  LogOut,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';

const QUICK_ROUTES = [
  { href: '/admin', label: 'หลังบ้าน (/admin)' },
  { href: '/account', label: 'บัญชี & จ่ายเงิน (/account)' },
  { href: '/markets', label: 'ศูนย์รวมตลาด (/markets)' },
  { href: '/thai', label: 'สแกนหุ้นไทย (/thai)' },
  { href: '/dr', label: 'DR80 (/dr)' },
  { href: '/us', label: 'US Stocks (/us)' },
  { href: '/tfex', label: 'TFEX (/tfex)' },
  { href: '/open-account', label: 'เปิดพอร์ต VIP (/open-account)' },
  { href: '/community', label: 'Community (/community)' },
];

export default function DevPortal({ initialSession, profiles = [] }) {
  const [session, setSession] = useState(initialSession);
  const [autoRedirect, setAutoRedirect] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const adminProfiles = profiles.filter((p) => p.group === 'admin');
  const customerProfiles = profiles.filter((p) => p.group === 'customer');

  const switchProfile = async (profile) => {
    if (busyId) return;
    setBusyId(profile.id);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/auth/dev', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: profile.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'สลับสิทธิ์ไม่สำเร็จ');
      }
      if (autoRedirect && data.redirect) {
        window.location.href = data.redirect;
        return;
      }
      setNotice(`เข้าสู่ระบบเป็น "${data.displayName}" แล้ว`);
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setBusyId('');
    }
  };

  const handleLogout = async () => {
    if (busyId) return;
    setBusyId('logout');
    setError('');
    try {
      await fetch('/api/auth/dev', { method: 'DELETE' });
      setSession(null);
      setNotice('ออกจากระบบแล้ว');
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setBusyId('');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at top, #0f172a 0%, #020617 70%)',
        color: '#f8fafc',
        padding: '32px 20px 64px',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            marginBottom: '24px',
            paddingBottom: '20px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
          }}
        >
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.06em',
                color: '#38bdf8',
                background: 'rgba(56, 189, 248, 0.12)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                padding: '4px 10px',
                borderRadius: '999px',
                marginBottom: '8px',
              }}
            >
              <Terminal size={13} /> LOCAL DEVELOPER PORTAL · LOOPBACK ONLY
            </div>
            <h1 style={{ margin: 0, fontSize: '26px', fontWeight: 700 }}>
              โหมดพัฒนา Nugaom (เข้าดูระบบจริงได้ทุกสิทธิ์)
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: '14px', color: '#94a3b8' }}>
              หน้านี้แยกจากหน้าหลักลูกค้า (<code>/</code>) และจะถูกปิดเป็น 404 อัตโนมัติบนเซิร์ฟเวอร์จริง (HTTPS / D1)
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13px',
                color: '#cbd5e1',
                background: 'rgba(30, 41, 59, 0.8)',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                padding: '8px 12px',
                borderRadius: '10px',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={autoRedirect}
                onChange={(e) => setAutoRedirect(e.target.checked)}
              />
              เด้งเข้าหน้าเป้าหมายทันทีหลังคลิก
            </label>
            <Link
              href="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '13px',
                color: '#cbd5e1',
                textDecoration: 'none',
                padding: '8px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                background: 'rgba(15, 23, 42, 0.7)',
              }}
            >
              ดูหน้าแรกลูกค้า (/) <ExternalLink size={13} />
            </Link>
          </div>
        </header>

        {/* Current Active Session Banner */}
        <section
          style={{
            background: session
              ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(15, 23, 42, 0.9))'
              : 'rgba(15, 23, 42, 0.85)',
            border: session ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(148, 163, 184, 0.2)',
            borderRadius: '16px',
            padding: '18px 20px',
            marginBottom: '24px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: session ? '#34d399' : '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
              {session ? 'SESSION ปัจจุบัน (nugaom_session จริง)' : 'ยังไม่ได้เข้าสู่ระบบในเครื่องนี้'}
            </div>
            {session ? (
              <div style={{ fontSize: '15px', color: '#f8fafc' }}>
                <strong>{session.displayName}</strong>{' '}
                <span style={{ color: '#94a3b8', fontSize: '13px' }}>
                  · ระดับสิทธิ์: <b style={{ color: '#38bdf8' }}>{session.roleSummary}</b> · Tier:{' '}
                  <b>{session.tier}</b>
                  {session.marketsCount > 0 ? ` (${session.marketsCount} ตลาด)` : ''}
                </span>
              </div>
            ) : (
              <div style={{ fontSize: '14px', color: '#cbd5e1' }}>
                คลิกเลือกบทบาทด้านล่าง 1 ครั้งเพื่อสร้าง session จริงใน SQLite แล้วเข้าดูระบบได้ทันที
              </div>
            )}
          </div>

          {session && (
            <button
              type="button"
              onClick={handleLogout}
              disabled={Boolean(busyId)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 14px',
                borderRadius: '10px',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                background: 'rgba(239, 68, 68, 0.14)',
                color: '#fca5a5',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '13px',
              }}
            >
              <LogOut size={14} /> ออกจากระบบ
            </button>
          )}
        </section>

        {error && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 16px',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#fca5a5',
              marginBottom: '18px',
              fontSize: '14px',
            }}
          >
            <AlertCircle size={16} /> {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 16px',
              borderRadius: '12px',
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#6ee7b7',
              marginBottom: '18px',
              fontSize: '14px',
            }}
          >
            <CheckCircle2 size={16} /> {notice}
          </div>
        )}

        {/* Quick Jump Links */}
        <section style={{ marginBottom: '28px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#94a3b8', marginBottom: '10px', letterSpacing: '0.04em' }}>
            ทางลัดเปิดหน้าจริงในระบบ:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {QUICK_ROUTES.map((r) => (
              <Link
                key={r.href}
                href={r.href}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 12px',
                  borderRadius: '8px',
                  background: 'rgba(30, 41, 59, 0.75)',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  color: '#e2e8f0',
                  textDecoration: 'none',
                  fontSize: '13px',
                  fontWeight: 500,
                }}
              >
                {r.label} <ArrowUpRight size={13} />
              </Link>
            ))}
          </div>
        </section>

        {/* Admin & Staff Roles */}
        <section style={{ marginBottom: '30px' }}>
          <h2
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '17px',
              margin: '0 0 14px',
              color: '#f8fafc',
            }}
          >
            <ShieldCheck size={18} color="#38bdf8" /> 1. บทบาทหลังบ้าน &amp; ทีมโบรกเกอร์ (/admin)
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: '12px',
            }}
          >
            {adminProfiles.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => switchProfile(p)}
                style={{
                  textAlign: 'left',
                  padding: '16px',
                  borderRadius: '14px',
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(56, 189, 248, 0.22)',
                  color: '#f8fafc',
                  cursor: busyId ? 'wait' : 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '15px' }}>{p.label}</strong>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '6px',
                      background: 'rgba(56, 189, 248, 0.14)',
                      color: '#38bdf8',
                    }}
                  >
                    {p.badge}
                  </span>
                </div>
                <span style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.45 }}>{p.description}</span>
                <span style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  {busyId === p.id ? <><RefreshCw size={12} /> กำลังเข้าสู่ระบบ…</> : <>เข้าใช้งานสิทธิ์นี้ <ArrowUpRight size={13} /></>}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Real Customer Profiles */}
        <section>
          <h2
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '17px',
              margin: '0 0 14px',
              color: '#f8fafc',
            }}
          >
            <Users size={18} color="#34d399" /> 2. บัญชีลูกค้าจริงใน SQLite (ทดสอบสแกน &amp; Stripe Test Mode)
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: '12px',
            }}
          >
            {customerProfiles.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => switchProfile(p)}
                style={{
                  textAlign: 'left',
                  padding: '16px',
                  borderRadius: '14px',
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(52, 211, 153, 0.22)',
                  color: '#f8fafc',
                  cursor: busyId ? 'wait' : 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '15px' }}>{p.label}</strong>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '6px',
                      background: 'rgba(52, 211, 153, 0.14)',
                      color: '#34d399',
                    }}
                  >
                    {p.badge}
                  </span>
                </div>
                <span style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.45 }}>{p.description}</span>
                <span style={{ fontSize: '12px', color: '#34d399', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  {busyId === p.id ? <><RefreshCw size={12} /> กำลังเข้าสู่ระบบ…</> : <>เข้าใช้งานบัญชีนี้ <ArrowUpRight size={13} /></>}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
