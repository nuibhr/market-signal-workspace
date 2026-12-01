'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, BadgeCheck, BarChart3, CalendarClock, Check, CircleAlert, Clock3, Fingerprint, Globe2, LayoutDashboard, LockKeyhole, LogOut, Radio, ShieldCheck, Sparkles, TrendingUp, UserRound, Users, ExternalLink, Copy } from 'lucide-react';
import { lineLoginHref } from '../../membership/return-path.mjs';
import BillingPanel from './billing-panel.jsx';
import MemberAvatar from './member-avatar.jsx';
import AmbientLiquidGlass from '../landing/ambient-liquid-glass.jsx';
import { AiCreditsPanel } from '../assistant/ai-credits-panel.jsx';
import MarketNavigation from '../layout/market-navigation.jsx';
import SoundMonitorPill from '../monitor/sound-monitor-pill.jsx';

const NAV = [['overview', 'ภาพรวม', LayoutDashboard], ['ai-credits', 'โควตา AI / เครดิต', Sparkles], ['renewal', 'แพ็กเกจ / ต่ออายุ', CalendarClock], ['profile', 'โปรไฟล์', UserRound]];
const MARKET_LABELS = { thai: 'ไทย', dr: 'DR', us: 'US', tfex: 'TFEX', forex: 'Forex' };
const DEMO_LABELS = {
  trial: '🎁 ทดลองใช้ฟรี 7 วัน (เต็มสิทธิ์บนเว็บ · 5 ตลาด · 8 หุ้น)',
  starter: '🟢 BASIC (159฿/ด.)',
  pro: '🔥 PRO VIP (399฿/ด.)',
  onboarding: '👤 สมาชิกใหม่ (Guest)',
  expired: '🔒 สิทธิหมดอายุ',
};
const MESSAGES = {
  TRIAL_ENROLLMENT_CLOSED:'ยังไม่เปิดรับสิทธิทดลองใหม่ กรุณาตรวจอีกครั้งเมื่อเปิดบริการ',
  TRIAL_ALREADY_USED:'บัญชีนี้เริ่มทดลองไปแล้ว ไม่สามารถเริ่มระยะใหม่ได้',
  TRIAL_NOT_AVAILABLE:'บัญชีนี้ไม่เข้าเงื่อนไขเริ่มทดลองใหม่',
  INVALID_PORTFOLIO: 'เลขพอร์ตต้องมีอักษรหรือตัวเลข 5–24 ตัว', INVALID_BROKER: 'กรุณาระบุชื่อโบรกเกอร์',
  PORTFOLIO_ALREADY_USED: 'เลขพอร์ตนี้ถูกผูกกับบัญชีอื่นแล้ว', PORTFOLIO_CHANGE_REQUIRES_ADMIN: 'เปลี่ยนเลขพอร์ตที่แจ้งแล้วต้องให้แอดมินดำเนินการ',
  PORTFOLIO_NOT_VERIFIED: 'แอดมินยังไม่ยืนยันบัญชีหุ้นนี้', PORTFOLIO_MISMATCH: 'เลขพอร์ตไม่ตรงกับที่สมาชิกแจ้ง',
  CODE_UNAVAILABLE: 'โค้ดไม่ถูกต้อง หมดอายุ หรือถูกใช้แล้ว', INVALID_CODE: 'รูปแบบโค้ดไม่ถูกต้อง',
  REQUEST_UNAVAILABLE: 'รายการนี้ถูกจัดการไปแล้ว กรุณารีเฟรชข้อมูล',
  INVALID_CREDIT_AMOUNT: 'จำนวนเครดิตต้องเป็นจำนวนเต็ม 1–1,000',
  LOGIN_REQUIRED: 'กรุณาเข้าสู่ระบบ LINE อีกครั้ง', FORBIDDEN: 'บัญชีนี้ไม่มีสิทธิแอดมิน',
  DEMO_READ_ONLY:'โหมด Demo ใช้ดูสิทธิสมาชิก กรุณาเข้าสู่ระบบ LINE เพื่อจัดการบัญชีจริง',
};
function date(value) { return value ? new Date(value).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }) : '—'; }
function daysLeft(value) { return value ? Math.max(0, Math.ceil((Date.parse(value) - Date.now()) / 86_400_000)) : 0; }
function notice(error) { return MESSAGES[error] || 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่'; }

export default function AccountPage({initialData=null, returnTo=null}) {
  const [section, setSection] = useState('overview');
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [code, setCode] = useState('');
  const [telegramInvite, setTelegramInvite] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [telegramLoading, setTelegramLoading] = useState(false);

  const requestTelegramInvite = async () => {
    if (telegramLoading) return;
    setTelegramLoading(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/alerts/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create-invite' }),
      });
      const resData = await res.json();
      if (resData.ok && resData.inviteLink) {
        setTelegramInvite(resData.inviteLink);
        setMessage('สร้างลิงก์เข้ากลุ่ม Telegram VIP เฉพาะคุณสำเร็จแล้ว (1 สิทธิ์)');
      } else if (resData.error === 'MEMBERSHIP_REQUIRED') {
        setError('สิทธิ์สมาชิกหมดอายุแล้ว กรุณาต่ออายุแพ็กเกจเพื่อรับลิงก์');
      } else {
        setError(resData.error || 'ขอลิงก์เข้ากลุ่มไม่สำเร็จ');
      }
    } catch {
      setError('เชื่อมต่อระบบขอลิงก์ไม่สำเร็จ');
    } finally {
      setTelegramLoading(false);
    }
  };
  const refresh = useCallback(async () => {
    const response = await fetch('/api/account', { cache: 'no-store' });
    const payload = await response.json();
    setData(payload);
    setLoading(false);
    return payload;
  }, []);
  useEffect(() => { refresh().catch(() => { setError('โหลดข้อมูลบัญชีไม่ได้'); setLoading(false); }); }, [refresh]);
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('auth');
    if (status === 'cancelled') setMessage('ยกเลิกการเข้าสู่ระบบ LINE แล้ว');
    if (status === 'unavailable') setError('การเข้าสู่ระบบ LINE ยังไม่พร้อมใช้งาน กรุณาลองใหม่ภายหลัง');
    if (status === 'failed') setError('เข้าสู่ระบบ LINE ไม่สำเร็จ กรุณาลองใหม่');
    if (status === 'ok' && data?.account) setMessage('เข้าสู่ระบบ LINE สำเร็จ');
  }, [data?.account?.id]);
  async function action(path, body, success) {
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) { setError(notice(payload.error)); return; }
      setData(payload);
      setMessage(success);
      if (body.action === 'redeem') setCode('');
      if (body.action === 'start-trial' && payload.rights?.tier === 'trial' && returnTo) {
        window.location.assign(returnTo);
      }
    } catch { setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true); setError('');
    try {
      const response=await fetch(data?.account?.demo?'/api/auth/demo':'/api/auth/logout', { method:data?.account?.demo?'DELETE':'POST' });
      if(!response.ok)throw Error('LOGOUT_FAILED');
      window.location.href = '/account';
    } catch { setError('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่'); setBusy(false); }
  }
  const account = data?.account;
  const loginHref = lineLoginHref(returnTo);
  async function changeDemo(role){
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/auth/demo',{method:role?'POST':'DELETE',headers:{'Content-Type':'application/json'},...(role?{body:JSON.stringify({role})}:{})});
      if(!response.ok)throw Error('DEMO_UNAVAILABLE');
      window.location.assign('/account');
    }catch{setError('เปิด Demo ไม่สำเร็จ กรุณาลองใหม่');setBusy(false);}
  }
  const rights = data?.rights;
  const trial = data?.trialEnrollment;
  const active = rights?.tier === 'trial' || rights?.tier === 'subscriber';
  const scanCap=rights?.tier==='trial'?(rights.limits?.dailyScanSymbols??8):rights?.tier==='subscriber'?({starter:3,pro:8}[rights.planId]??(!rights.planId?(rights.limits?.dailyScanSymbols??8):0)):0;
  const unlockedMarketsText = Array.isArray(rights?.markets) && rights.markets.length
    ? rights.markets.map(m => MARKET_LABELS[m] || m).join(' · ')
    : 'ยังไม่ได้เปิดตลาด';
  const nav = NAV;
  const tierCode = rights?.planId === 'starter' ? 'BASIC' : rights?.planId === 'pro' || (rights?.tier === 'subscriber' && !rights?.planId) ? 'PRO VIP' : (rights?.tier || 'guest').toUpperCase();
  const proSuiteTools = [
    { href: '/risk', icon: BarChart3, color: '#14b8a6', title: 'บริหารความเสี่ยง & 2R Risk', desc: 'คำนวณขนาดไม้และจุดคัทลอส' },
    { href: '/thai', icon: BadgeCheck, color: '#10b981', title: 'สแกนหุ้นขาขึ้น (Stage 2)', desc: 'หุ้นไทย SET100 + mai คัดรอบใหญ่' },
    { href: '/dr', icon: Globe2, color: '#38bdf8', title: 'โต๊ะ DR Strategy & Fair Value', desc: 'เช็กส่วนต่าง Arbitrage และหุ้นโลก' },
    { href: '/us', icon: Sparkles, color: '#818cf8', title: 'สแกนหุ้นสหรัฐฯ (S&P 500)', desc: 'Stage 2 & Momentum หุ้นเมกา' },
    { href: '/backtest', icon: TrendingUp, color: '#f59e0b', title: 'Backtest กฎ 2R & ผลงาน', desc: 'ตรวจสถิติย้อนหลัง EOD รายไม้' },
    { href: '/calendar', icon: CalendarClock, color: '#fb923c', title: 'ปฏิทินเศรษฐกิจ & ข่าว Macro', desc: 'ตัวเลขสำคัญ FED และตลาดโลก' },
  ];

  return <div className="account-page account-portal">
    <AmbientLiquidGlass isLight={false} />
    <header className="account-topbar">
      <div className="account-topbar-inner">
        <a href="/" className="account-brand">
          <span><Image src="/nugaom-mascot.png" width={38} height={38} alt="Nugaom Logo" /></span>
          <span><strong>Nugaom AI Pick</strong><small>MEMBER PORTAL</small></span>
        </a>
        <div className="account-topbar-actions">
          <SoundMonitorPill />
          <a className="account-back" href="/"><ArrowLeft size={16} /> กลับแดชบอร์ด</a>
        </div>
      </div>
      <div className="account-nav-strip">
        <MarketNavigation current="account" />
      </div>
    </header>
    <div className="account-hero">
      <div className="account-hero-inner">
        <div className="account-hero-bar">
          <div className="account-hero-identity">
            <span className="account-hero-avatar">
              {account ? <MemberAvatar account={account} size={48} /> : <Fingerprint size={24} />}
            </span>
            <div>
              <span className="account-kicker">YOUR ACCOUNT / สิทธิสมาชิก</span>
              <h1>สวัสดี, <em>{account?.displayName || 'นักลงทุน'}</em></h1>
              <p>ศูนย์รวมสิทธิสมาชิก โควตาสแกน AI และลิงก์ Telegram VIP ในหน้าเดียว</p>
            </div>
          </div>
          <div className="account-hero-badges">
            <span className={`account-tier ${active ? 'active' : ''}`}>
              {active ? <BadgeCheck size={16} /> : <Clock3 size={16} />} {tierCode}
            </span>
            {rights?.expiresAt && (
              <span className="account-expiry-pill">สิ้นสุด {date(rights.expiresAt)}</span>
            )}
            <a className="account-primary account-hero-cta" href={account ? trial?.canStart ? '#start-trial' : returnTo || '/thai' : data?.configured ? loginHref : returnTo || '/'}>
              {account ? <>{trial?.canStart ? 'เริ่มทดลอง 7 วัน' : returnTo ? 'กลับไปยังหน้าที่เปิดไว้' : 'เปิดหน้าตลาด'} <ArrowRight size={15} /></> : <>{data?.configured ? 'เข้าสู่ระบบ LINE' : 'กลับไปดูตลาด'} <ArrowRight size={15} /></>}
            </a>
            {!account && returnTo && data?.configured && <a className="account-secondary" href={returnTo}>ดูต่อโดยไม่เข้าสู่ระบบ</a>}
          </div>
        </div>
      </div>
    </div>
    <div className={`account-layout ${account ? '' : 'account-layout-guest'}`}>{account && <aside className="account-nav"><span className="account-nav-label">บัญชีของคุณ</span>{nav.map(([id, label, Icon]) => <button key={id} className={section === id ? 'selected' : ''} onClick={() => { setSection(id); setError(''); setMessage(''); }}><Icon size={17} />{label}{id === 'renewal' && rights?.tier === 'expired' && <i>!</i>}</button>)}<span className="account-nav-divider" aria-hidden="true" /><span className="account-nav-label">ทางลัดสมาชิก</span><a className="account-admin-link" href="/community"><Users size={17} />ห้องสมาชิกและคุยกับทีม</a><a className="account-admin-link" href="/open-account"><BadgeCheck size={17} />เปิดพอร์ต VIP ฟรี (3 โบรก)</a>{(account?.admin || account?.brokerStaff || account?.affiliate) && <a className="account-admin-link account-admin-highlight" href="/admin"><ShieldCheck size={17} />{account?.admin ? 'หลังบ้านผู้ดูแล' : account?.brokerStaff ? 'พอร์ทัลเจ้าหน้าที่ บล.' : 'พาร์ทเนอร์ Affiliate 30%'}</a>}{account && <button className="account-logout-btn" onClick={logout} disabled={busy}><LogOut size={17} />ออกจากระบบ</button>}<div className="account-nav-help"><LockKeyhole size={15} /><span>เชื่อมต่อ LINE ปลอดภัย · ไม่เข้าถึงเงินในพอร์ต</span></div></aside>}
    <main className="account-main" aria-live="polite">
      {loading ? <div className="account-card account-skeleton"><span /><span /><span /></div> : <>
        {error && <div className="account-alert error" role="alert"><CircleAlert size={17} />{error}</div>}
        {message && <div className="account-alert success" role="status"><Check size={17} />{message}</div>}
        {data?.demoEnabled&&<section className="account-card account-demo">
          <div className="account-demo-top">
            <div>
              <span className="account-kicker">DEMO LOGIN / สลับทดลองสิทธิสมาชิก</span>
              <h2>ทดลองสิทธิสมาชิกตามแพ็กเกจจริง (159฿ vs 399฿)</h2>
              <p>คลิกเลือกเพื่อจำลองสถานะสมาชิกตามระดับราคาจริง · session สาธิตมีอายุ 2 ชั่วโมง · ทดสอบระบบสแกนและ AI ตามสิทธิแต่ละระดับ</p>
            </div>
            {account?.demo && (
              <div className="account-demo-quick-actions">
                <button className="account-secondary" disabled={busy} onClick={()=>changeDemo(null)}>ออกจาก Demo</button>
                {data.configured&&<a className="account-secondary" href="/api/auth/line/start">เข้า LINE จริง</a>}
              </div>
            )}
          </div>
          <div className="account-demo-options">
            {['trial', 'starter', 'pro', 'onboarding', 'expired'].filter(r=>data.demoRoles.includes(r)).map(role=><button key={role} className={account?.demo?.role===role?'account-primary':'account-secondary'} disabled={busy} aria-pressed={account?.demo?.role===role} onClick={()=>changeDemo(role)}>{DEMO_LABELS[role]}</button>)}
          </div>

          <div className="account-demo-breakdown">
            {account?.demo?.role === 'starter' || rights?.planId === 'starter' ? (
              <div>
                <div className="account-demo-breakdown-head">
                  <b style={{ color: '#34d399' }}>🟢 สิทธิระดับ BASIC (฿159/เดือน · ฿1,590/ปี)</b>
                  <span className="account-mini-pill green">สมาชิกเริ่มต้น</span>
                </div>
                <div className="account-demo-breakdown-grid">
                  <span>✅ สแกนหุ้นไทย EOD &amp; Sector Heatmap</span>
                  <span>✅ สแกนหุ้น DR80 ท็อปเทคโลก</span>
                  <span>✅ จุดเข้า Buy Zone, Stop กระชับ, เป้า 1.5R / 2.5R</span>
                  <span>✅ เสียงแจ้งเตือนน้องนักออม AI + กระดิ่ง Watchlist</span>
                  <span>✅ ถาม AI วิเคราะห์หุ้น 10 คำถาม/วัน</span>
                  <span className="is-muted">❌ Telegram VIP Bot ส่งการบ้านเช้า</span>
                  <span className="is-muted">❌ DR Arbitrage Fair Value Alert</span>
                  <span className="is-muted">❌ ตลาดสัญญา TFEX / S50 Options</span>
                </div>
              </div>
            ) : account?.demo?.role === 'trial' || rights?.tier === 'trial' ? (
              <div>
                <div className="account-demo-breakdown-head">
                  <b style={{ color: '#fbbf24' }}>🎁 ทดลองใช้ฟรี 7 วันเต็มสิทธิ์บนเว็บ (ครบ 5 ตลาด · 8 หุ้น/รอบ)</b>
                  <span className="account-mini-pill amber">TRIAL 7 วัน</span>
                </div>
                <div className="account-demo-breakdown-grid">
                  <span className="is-strong">✅ ครบ 5 ตลาด (Thai + DR + US + TFEX + Forex) สูงสุด 8 หุ้น/รอบ</span>
                  <span>✅ จุดเข้า Buy Zone, Stop Loss, Target 2R &amp; Backtest ทุกตลาด</span>
                  <span>✅ เสียงแจ้งเตือนน้องนักออม AI + โพสต์ในห้อง Community</span>
                  <span>✅ ถาม AI วิเคราะห์หุ้น 10 คำถาม/วัน</span>
                  <span className="is-muted">❌ Telegram VIP Bot ส่งการบ้านเข้ากลุ่ม (เฉพาะ PRO VIP / พอร์ตพาร์ทเนอร์)</span>
                </div>
              </div>
            ) : account?.demo?.role === 'pro' || rights?.planId === 'pro' || (rights?.tier === 'subscriber' && !rights?.planId) ? (
              <div>
                <div className="account-demo-breakdown-head">
                  <b style={{ color: '#38bdf8' }}>🔥 สิทธิระดับ PRO VIP (฿399/เดือน · ฿3,990/ปี)</b>
                  <span className="account-mini-pill cyan">ปลดล็อกครบ 100%</span>
                </div>
                <div className="account-demo-breakdown-grid">
                  <span className="is-strong">✅ ปลดล็อกครบ 5 ตลาด (Thai + DR + US + TFEX + Forex) 8 หุ้น/รอบ</span>
                  <span className="is-strong">✅ บอทแจ้งเตือนเสียงภาษาไทยสด (Voice Alert)</span>
                  <span className="is-strong">✅ Telegram VIP Bot ส่งการบ้านหุ้นเด่นเข้ากลุ่ม</span>
                  <span className="is-strong">✅ DR Arbitrage Shield ดักจับพรีเมียมแพงเกิน</span>
                  <span>✅ ถาม AI ลึกระดับ Pro 50 คำถาม/วัน</span>
                  <span>✅ Backtest กฎ 2R และบันทึกผลงานเดินหน้า</span>
                </div>
              </div>
            ) : (
              <div>
                <div className="account-demo-breakdown-head">
                  <b style={{ color: '#f59e0b' }}>🔒 สถานะผู้เยี่ยมชม / สิทธิหมดอายุ</b>
                  <span className="account-mini-pill amber">จำกัดการเข้าถึง</span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '11.5px', color: '#94a3b8' }}>
                  ยังไม่สามารถเปิดดูกราฟแท่งเทียนสดหรือสัญญาณคัดกรองได้ กรุณาเลือก Demo สมาชิกด้านบน หรือกดรับสิทธิ์ทดลองใช้ฟรี 7 วันเต็มสิทธิ์บนเว็บ
                </p>
              </div>
            )}
          </div>
          {account?.demo && <p role="status" className="account-demo-status-note">กำลังดู Demo {DEMO_LABELS[account.demo.role]} · ใช้ Stripe Test mode ได้ ไม่มีการเรียกเก็บเงินจริง</p>}
        </section>}
        {!data?.configured && !account && <div className="account-alert">ยังไม่ได้ตั้งค่า LINE Login สำหรับสภาพแวดล้อมนี้</div>}
        {!account ? <>
          <section className="account-login-split">
            <div className="account-card account-login">
              <div className="account-login-head">
                <div className="account-icon green"><Fingerprint size={26} /></div>
                <div>
                  <span className="account-kicker">STEP 01 · LINE LOGIN</span>
                  <h2>เข้าสู่ระบบด้วยบัญชี LINE</h2>
                </div>
              </div>
              <p>บัญชีใหม่เริ่มทดลองใช้เครื่องมือบนเว็บฟรี 7 วัน ไม่ต้องกรอกข้อมูลพอร์ตหรือบัตร</p>
              <a className={data?.configured ? 'account-primary line' : 'account-primary disabled'} href={data?.configured ? loginHref : undefined}>เริ่มด้วย LINE <ArrowRight size={16} /></a>
              <small>ปลอดภัยผ่าน LINE Official · ไม่ขอรหัสผ่านและไม่เข้าถึงเงินในพอร์ต</small>
            </div>
            <div className="account-card account-login-highlights">
              <span className="account-kicker">WHAT YOU UNLOCK</span>
              <h3>สิ่งที่ได้รับทันทีหลังเข้าสู่ระบบ</h3>
              <div className="account-benefit-stack">
                <div className="account-benefit-item">
                  <span className="account-mini-icon green"><Sparkles size={16} /></span>
                  <div><strong>ทดลองใช้ฟรี 7 วันเต็มสิทธิ์บนเว็บ</strong><small>เปิดครบ 5 ตลาด · สแกนสูงสุด 8 หุ้น/รอบ + เสียงเตือน + ถาม AI 10 ครั้ง/วัน (ยกเว้น Telegram VIP)</small></div>
                </div>
                <div className="account-benefit-item">
                  <span className="account-mini-icon cyan"><Radio size={16} /></span>
                  <div><strong>ห้องสัญญาณ Telegram VIP</strong><small>โพยเช้า 09:30, เย็น 17:30, DR &amp; TFEX สำหรับ PRO VIP / พอร์ตพาร์ทเนอร์</small></div>
                </div>
                <div className="account-benefit-item">
                  <span className="account-mini-icon gold"><TrendingUp size={16} /></span>
                  <div><strong>Backtest กฎ 2R &amp; คุมความเสี่ยง</strong><small>คำนวณ Position Size และตรวจสถิติย้อนหลังบนแท่ง EOD จริง</small></div>
                </div>
              </div>
            </div>
          </section>
          <BillingPanel account={null} rights={rights} billing={data?.billing} onRefresh={refresh}/>
        </> : <>
          {section === 'overview' && <>
            <section className="account-card account-status">
              <div className="account-status-header">
                <div className="account-status-copy">
                  <span className="account-kicker">สถานะบัญชี</span>
                  <h2>{account.demo?'Demo · ':''}{rights?.planId==='starter'?'🟢 BASIC (฿159/ด.)':rights?.planId==='pro'?'🔥 PRO VIP (฿399/ด.)':rights?.tier==='trial'?'🎁 ทดลองใช้ฟรี 7 วัน (เต็มสิทธิ์บนเว็บ · 5 ตลาด)':rights?.tier==='expired'?'🔒 สิทธิหมดอายุ':rights?.tier==='onboarding'?'👤 สมาชิกใหม่':rights.planName??rights.label}</h2>
                  <p>{rights.tier === 'trial' ? `เหลือเวลาทดลองอีก ${daysLeft(rights.expiresAt)} วัน · เปิดครบ 5 ตลาด สูงสุด 8 หุ้น/รอบ · เสียงเตือน & Community · ถาม AI 10 ครั้ง/วัน (ยกเว้น Telegram VIP)` : rights.planId === 'starter' ? `สิทธิแพ็กเกจ BASIC ถึง ${date(rights.expiresAt)} · สแกนหุ้นไทยและ DR สูงสุด 3 หุ้น/รอบ · ถาม AI 10 ครั้ง/วัน` : rights.planId === 'pro' ? `สิทธิแพ็กเกจ PRO VIP ถึง ${date(rights.expiresAt)} · ปลดล็อกเสียงแจ้งเตือนสด, Telegram VIP, AI 50 ครั้ง/วัน และครบ 5 ตลาด` : rights.tier === 'subscriber' ? `สิทธิ VIP ถึง ${date(rights.expiresAt)} · เทียบเท่าระดับ PRO VIP ครบทุกตลาด (สูงสุด 8 หุ้น/รอบ · AI 50 ครั้ง/วัน · Telegram VIP)` : rights.tier === 'expired' ? 'หมดระยะทดลองใช้ฟรี 7 วันแล้ว ต่ออายุหรือเปิดพอร์ตพาร์ทเนอร์เพื่อใช้งานต่อเนื่อง' : rights.tier === 'portfolio-fix' ? 'กรุณาติดต่อทีมงานเพื่อตรวจสอบสถานะพอร์ตพาร์ทเนอร์ของคุณ' : trial?.enabled ? 'เริ่มทดลอง 7 วันเต็มสิทธิ์บนเว็บได้หนึ่งครั้งต่อบัญชี LINE (ครบ 5 ตลาด + สแกน 8 หุ้น + AI 10 ครั้ง/วัน)' : 'เลือกแพ็กเกจหรือเปิดพอร์ตพาร์ทเนอร์เพื่อเริ่มใช้งาน'}</p>
                </div>
                <div className="account-status-aside">
                  <span className={`account-tier ${active ? 'active' : ''}`}>{active ? <BadgeCheck size={16} /> : <Clock3 size={16} />}{tierCode}</span>
                  {rights.expiresAt && <div className="account-expiry-inline"><span>สิทธิสิ้นสุด</span><strong>{date(rights.expiresAt)}</strong></div>}
                </div>
              </div>

              {trial?.canStart && (
                <div className="account-trial-banner" id="start-trial">
                  <div>
                    <strong>🎁 เริ่มทดลองใช้ฟรี 7 วันเต็มสิทธิ์บนเว็บทันที</strong>
                    <span>เปิดครบ 5 ตลาด (Thai · DR · US · TFEX · Forex) · สแกนสูงสุด 8 หุ้น/รอบ · เสียงเตือน · AI 10 ครั้ง/วัน (ยกเว้น Telegram VIP) · ไม่ต้องผูกบัตรเครดิต</span>
                  </div>
                  <button className="account-primary" disabled={busy} onClick={()=>action('/api/account',{action:'start-trial'},'เริ่มทดลอง 7 วันเต็มสิทธิ์บนเว็บแล้ว')}>{busy?'กำลังเริ่มสิทธิ…':'เริ่มทดลอง 7 วัน'}</button>
                </div>
              )}

              {account.vipRevokedReason && (
                <div className="account-revoked-banner">
                  <span className="account-kicker" style={{ color: '#fca5a5' }}>VIP ACCESS PAUSED</span>
                  <strong>
                    {account.vipRevokedReason === 'VOLUME_BELOW_TARGET'
                      ? `สิทธิ VIP พอร์ตพาร์ทเนอร์ถูกพัก (ค่าคอมเดือนนี้ยังไม่ถึงเกณฑ์ ${(Number(account.brokerVolumeTargetThb) || 1000).toLocaleString('en-US')} บาท/เดือน)`
                      : 'สิทธิ VIP พอร์ตพาร์ทเนอร์ถูกพักเนื่องจากไม่พบความเคลื่อนไหวการเทรดในรอบที่กำหนด'}
                  </strong>
                  <span>หากมีค่าคอมครบเงื่อนไขแล้ว แจ้งเจ้าหน้าที่ บล. อัปเดตยอด กรอกโค้ดต่อโปร หรือสมัคร Stripe PRO VIP ได้ด้านล่าง</span>
                </div>
              )}

              <div className="account-metrics account-metrics-4">
                <div><span>การเข้าสู่ระบบ</span><strong>บัญชี LINE</strong><small>ซิงก์ครบทุกอุปกรณ์</small></div>
                <div><span>โควตาสแกนต่อรอบ</span><strong>{rights.capabilities.manualDailyScan ? `${scanCap} หุ้น / ครั้ง` : 'ยังไม่เปิด'}</strong><small>{rights?.planId==='starter'?'แพ็กเกจเริ่มต้น':active?'ปลดล็อกตามสิทธิ์':'เริ่มทดลองหรืออัปเกรด'}</small></div>
                <div><span>โควตาคำถาม AI</span><strong>{data?.aiQuota ? `${data.aiQuota.freeRemaining} / ${data.aiQuota.freeLimit} ครั้งวันนี้` : '—'}</strong><small>{data?.aiQuota?.credits ? `เครดิตสะสม ${data.aiQuota.credits} ครั้ง` : 'รีเซ็ตอัตโนมัติ 00:00'}</small></div>
                <div><span>ตลาดที่ปลดล็อก</span><strong>{unlockedMarketsText}</strong><small>{rights?.markets?.length >= 5 ? 'ครบทุกตลาดหลัก' : 'อัปเกรดเปิดครบ 5 ตลาด'}</small></div>
              </div>

              <div className="account-bento-2">
                {/* Left Bento: Telegram VIP */}
                <div className="account-bento-tile account-telegram-tile">
                  <div className="account-bento-head">
                    <span className="account-mini-icon cyan"><Radio size={20} /></span>
                    <div>
                      <span className="account-kicker">TELEGRAM VIP SIGNAL</span>
                      <strong>ห้องสัญญาณเทรดสด Telegram VIP</strong>
                    </div>
                  </div>
                  <p>
                    {rights?.capabilities?.telegramVip
                      ? 'รับโพยหุ้นไทยเช้า 09:30 & เย็น 17:30, DR หุ้นนอก และสัญญาณ TFEX Real-time ด้วยลิงก์เฉพาะตัว 1 สิทธิ์'
                      : 'สงวนสิทธิ์เฉพาะสมาชิก PRO VIP (฿399/ด.) หรือสมาชิกพอร์ตพาร์ทเนอร์ค่าคอม ≥ 4,000 บาท/เดือน'}
                  </p>
                  <div className="account-bento-foot">
                    {rights?.capabilities?.telegramVip ? (
                      <button
                        className="account-primary account-tg-btn"
                        disabled={telegramLoading}
                        onClick={requestTelegramInvite}
                      >
                        <ExternalLink size={15} /> {telegramLoading ? 'กำลังสร้างลิงก์…' : telegramInvite ? 'ขอลิงก์ใหม่' : 'รับลิงก์เข้ากลุ่ม VIP (1 สิทธิ์)'}
                      </button>
                    ) : (
                      <button className="account-secondary" onClick={() => setSection('renewal')}>
                        อัปเกรด PRO VIP / ใช้โค้ด <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                  {telegramInvite && (
                    <div className="account-tg-invite-box">
                      <div style={{ wordBreak: 'break-all' }}>
                        <span className="account-tg-invite-label">🎉 ลิงก์เฉพาะคุณ (ใช้ได้ 1 ครั้ง):</span>
                        <code>{telegramInvite}</code>
                      </div>
                      <div className="account-tg-invite-actions">
                        <button
                          type="button"
                          className="account-secondary"
                          onClick={() => {
                            navigator.clipboard?.writeText(telegramInvite);
                            setCopiedInvite(true);
                            setTimeout(() => setCopiedInvite(false), 2000);
                          }}
                        >
                          {copiedInvite ? <Check size={14} /> : <Copy size={14} />} {copiedInvite ? 'คัดลอกแล้ว' : 'คัดลอก'}
                        </button>
                        <a href={telegramInvite} target="_blank" rel="noopener noreferrer" className="account-primary">เข้ากลุ่มทันที ↗</a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Bento: Partner Verification Status (Pass/Fail — No Gauge) OR Next Action */}
                {account.portfolioStatus === 'verified' ? (
                  <div className="account-bento-tile account-partner-tile">
                    <div className="account-bento-head">
                      <span className="account-mini-icon green"><ShieldCheck size={20} /></span>
                      <div style={{ flex: 1 }}>
                        <span className="account-kicker">PARTNER BROKER ({account.brokerVolumeMonth || 'เดือนนี้'})</span>
                        <strong>พอร์ต {account.broker || 'Partner'} · {account.displayName}</strong>
                      </div>
                      <span className={`account-mini-pill ${account.volumeQualified ? 'green' : 'amber'}`}>
                        {account.volumeQualified ? '✓ ผ่านเกณฑ์ ≥ ฿4,000' : 'รอตรวจเกณฑ์ ≥ ฿4,000'}
                      </span>
                    </div>
                    <div className={`account-partner-status-box ${account.volumeQualified ? 'is-pass' : 'is-pending'}`}>
                      <strong>
                        {account.volumeQualified
                          ? '✅ เจ้าหน้าที่ บล. ยืนยันผ่านเกณฑ์ค่าคอม ≥ ฿4,000/เดือนแล้ว'
                          : '⏳ รอเจ้าหน้าที่ บล. ติ๊กยืนยันเกณฑ์ค่าคอม ≥ ฿4,000/เดือน'}
                      </strong>
                      <small>
                        แอดมินจะตรวจชื่อและอนุมัติโค้ด NUG-... เฉพาะบัญชี LINE ของคุณ เพื่อป้องกันการผิดคนหรือสวมสิทธิ์
                      </small>
                    </div>
                    <div className="account-bento-foot">
                      <button className="account-secondary" onClick={() => setSection('renewal')}>
                        กรอกโค้ดต่อสิทธิ์ / จัดการแพ็กเกจ <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="account-bento-tile account-next-tile">
                    <div className="account-bento-head">
                      <span className="account-mini-icon gold"><Sparkles size={20} /></span>
                      <div>
                        <span className="account-kicker">NEXT ACTION</span>
                        <strong>{active ? 'พร้อมใช้งานสแกนหุ้น & สัญญาณแล้ว' : 'ยังไม่ได้เปิดใช้งานสิทธิ์ VIP'}</strong>
                      </div>
                    </div>
                    <p>
                      {active
                        ? 'เข้าโต๊ะสแกนหุ้นไทย Stage 2, ดู DR หุ้นนอก หรือจัดการโค้ดและแพ็กเกจได้ทันทีจากปุ่มด้านล่าง'
                        : 'เริ่มทดลองใช้ฟรี 7 วันเต็มสิทธิ์บนเว็บ เลือกแพ็กเกจด้านล่าง หรือเปิดพอร์ตพาร์ทเนอร์รับ PRO VIP ฟรี'}
                    </p>
                    <div className="account-bento-foot account-bento-foot-row">
                      <a className="account-primary" href="/thai">สแกนหุ้นไทย <ArrowRight size={14} /></a>
                      <a className="account-secondary" href="/dr">โต๊ะ DR</a>
                      <button className="account-secondary" onClick={() => setSection('renewal')}>ใช้โค้ด / แพ็กเกจ</button>
                    </div>
                  </div>
                )}
              </div>

              {account.portfolioStatus === 'verified' && (
                <div className="account-quickbar-3">
                  <a className="account-primary" href="/thai">เปิดโต๊ะสแกนหุ้นไทย <ArrowRight size={15}/></a>
                  <a className="account-secondary" href="/dr">โต๊ะ DR Strategy &amp; Fair Value</a>
                  <button className="account-secondary" onClick={()=>setSection('renewal')}>กรอกโค้ด / จัดการแพ็กเกจ</button>
                </div>
              )}

              {/* Balanced 3x2 Pro Suite Grid (6 tools, zero orphan gaps) */}
              <div className="account-pro-suite-strip">
                <div className="account-pro-suite-title">
                  <strong><Sparkles size={15} style={{ color: '#38bdf8' }} /> ชุดเครื่องมือช่วยเทรดมือโปร (Pro Suite · 6 เครื่องมือหลัก)</strong>
                  <span>คลิกเข้าใช้งานได้ทันที</span>
                </div>
                <div className="account-pro-grid">
                  {proSuiteTools.map((tool) => {
                    const ToolIcon = tool.icon;
                    return (
                      <a key={tool.href} href={tool.href} className="account-pro-link">
                        <span className="account-pro-icon" style={{ color: tool.color }}>
                          <ToolIcon size={17} />
                        </span>
                        <span className="account-pro-copy">
                          <strong>{tool.title}</strong>
                          <small>{tool.desc}</small>
                        </span>
                      </a>
                    );
                  })}
                </div>
              </div>
            </section>
            <BillingPanel account={account} rights={rights} billing={data.billing} onRefresh={refresh}/>
            <section className="account-card account-steps">
              <div className="account-steps-head">
                <span className="account-kicker">MEMBER JOURNEY</span>
                <h3>3 ขั้นตอนเริ่มใช้งานระบบ</h3>
              </div>
              <div>
                <article><span>01</span><strong>เข้าสู่ระบบ LINE</strong><small>ระบุตัวตนปลอดภัย ซิงก์ครบทุกอุปกรณ์</small></article>
                <article><span>02</span><strong>เลือกสิทธิ์ใช้งาน</strong><small>ทดลอง 7 วันเต็มสิทธิ์บนเว็บ สมัคร PRO VIP หรือเปิดพอร์ตฟรี</small></article>
                <article><span>03</span><strong>สแกน &amp; รับสัญญาณ</strong><small>เข้าห้อง Telegram VIP และวางแผน 2R</small></article>
              </div>
            </section>
          </>}
          {section === 'ai-credits' && <AiCreditsPanel quota={data?.aiQuota} onRefresh={refresh} />}
          {section === 'renewal' && <>
            <BillingPanel account={account} rights={rights} billing={data.billing} onRefresh={refresh}/>
            <section className="account-card">
              <div className="account-section-heading">
                <span className="account-icon gold"><CalendarClock size={22} /></span>
                <div>
                  <span className="account-kicker">PROMO &amp; PARTNER VIP ACCESS</span>
                  <h2>ต่ออายุสมาชิก / กรอกโค้ดต่อโปร</h2>
                  <p>สถานะปัจจุบัน: {rights.label}{rights.expiresAt ? ` · สิ้นสุด ${date(rights.expiresAt)}` : ''}</p>
                </div>
              </div>
              <div className="account-renewal-grid">
                <div className="account-renewal-option">
                  <span className="account-kicker">โค้ด VIP จากแอดมิน</span>
                  <h3>ใช้โค้ดต่อโปร / โค้ดรายเดือน (NUG-...)</h3>
                  <p>นำโค้ด 1-Time ที่แอดมินอนุมัติเฉพาะบัญชี LINE ของคุณมากรอกเพื่อเปิดหรือต่ออายุ PRO VIP ทันที (สิทธิ์พอร์ตพาร์ทเนอร์มีเกณฑ์ค่าคอม ≥ 4,000 บาท/เดือน)</p>
                  <form onSubmit={event => { event.preventDefault(); action('/api/account', { action: 'redeem', code }, 'ใช้โค้ดสำเร็จ เพิ่มสิทธิ VIP แล้ว'); setCode(''); }}>
                    <input value={code} onChange={event => setCode(event.target.value)} placeholder="NUG-••••••••••••••••••••••••" aria-label="โค้ดรายเดือน" required />
                    <button className="account-primary" disabled={busy}>เปิดใช้งานโค้ด</button>
                  </form>
                </div>
                {account.portfolioStatus === 'verified' ? (
                  <div className="account-renewal-option">
                    <span className="account-kicker">พอร์ตพาร์ทเนอร์ ({account.broker || 'Verified'})</span>
                    <h3>ขอตรวจสิทธิ์ต่ออายุผ่านแอดมิน (เกณฑ์ ≥ ฿4,000/ด.)</h3>
                    <p>สถานะเดือนนี้: <strong>{account.volumeQualified ? '✅ ผ่านเกณฑ์ค่าคอม ≥ ฿4,000 แล้ว' : '⏳ รอเจ้าหน้าที่ บล. ติ๊กยืนยันเกณฑ์ ≥ ฿4,000'}</strong> — เมื่อเจ้าหน้าที่ บล. ติ๊กผ่าน แอดมินจะตรวจชื่อและส่งโค้ด NUG-... เฉพาะตัวให้คุณต่อสิทธิ์</p>
                    <button className="account-secondary" disabled={busy || account.renewalPending} onClick={() => action('/api/account', { action: 'renewal' }, 'ส่งคำขอต่ออายุแล้ว รอแอดมินตรวจสอบ')}>
                      {account.renewalPending ? 'ส่งคำขอแล้ว · รอตรวจ' : 'ส่งคำขอตรวจสิทธิ์ต่ออายุ'} <ArrowRight size={15} />
                    </button>
                  </div>
                ) : (
                  <div className="account-renewal-option account-renewal-partner">
                    <span className="account-kicker">PARTNER VIP FREE</span>
                    <h3>รับสิทธิ์ PRO VIP ฟรีผ่านพอร์ตพาร์ทเนอร์</h3>
                    <p>เปิดพอร์ตกับ บล.เอเอสแอล (050), บล.ทรีนีตี้ (022) หรือ บล.พาย (003) เมื่อมีค่าคอม ≥ 4,000 บาท/เดือน เจ้าหน้าที่ บล. ติ๊กยืนยันและแอดมินอนุมัติโค้ดต่อสิทธิ์ PRO VIP + Telegram VIP ฟรีทุกเดือน</p>
                    <a className="account-secondary" href="/open-account">เปิดพอร์ต VIP ฟรี (3 โบรก) <ArrowRight size={15} /></a>
                  </div>
                )}
              </div>
              <p className="account-fineprint">แพ็กเกจ Stripe BASIC / PRO VIP สามารถสมัครหรือจัดการได้จากส่วนแพ็กเกจด้านบน · หากใช้สิทธิ์ฟรีผ่านพอร์ตพาร์ทเนอร์ เกณฑ์ค่าคอมคือ ≥ 4,000 บาท/คน/เดือน โดยแอดมินอนุมัติโค้ดเฉพาะบัญชี LINE ของคุณ</p>
            </section>
          </>}
          {section === 'profile' && (
            <section className="account-card">
              <div className="account-section-heading">
                <span className="account-icon cyan"><UserRound size={22} /></span>
                <div>
                  <span className="account-kicker">PROFILE</span>
                  <h2>โปรไฟล์และความปลอดภัยบัญชี</h2>
                  <p>ข้อมูลยืนยันตัวตนผ่าน LINE และสถานะการเชื่อมต่อพอร์ตพาร์ทเนอร์</p>
                </div>
              </div>
              <div className="account-profile-grid">
                <div className="account-profile-box">
                  <div className="account-profile">
                    <span className="account-profile-avatar"><MemberAvatar account={account} size={56} /></span>
                    <div>
                      <strong>{account.displayName}</strong>
                      <span>เชื่อมต่อ LINE แล้ว · {tierCode}</span>
                    </div>
                  </div>
                  <div className="account-profile-meta">
                    <span>สิทธิ์ปัจจุบัน</span>
                    <b>{rights?.planName || rights?.label || 'สมาชิก'}</b>
                  </div>
                </div>
                <div className="account-profile-box">
                  <div className="account-record" style={{ background: 'transparent', padding: 0 }}>
                    <ShieldCheck size={22} />
                    <div>
                      <strong>ข้อมูลพอร์ตพาร์ทเนอร์</strong>
                      <span>{account.portfolioLast4 ? `${account.broker} ·••${account.portfolioLast4} · ${account.portfolioStatus === 'verified' ? 'ยืนยันแล้ว' : 'รอตรวจ'}` : 'บัญชีนี้ใช้งานได้โดยไม่ต้องแจ้งเลขพอร์ต'}</span>
                    </div>
                  </div>
                  <div className="account-profile-actions">
                    <a className="account-secondary" href="/open-account">เปิดพอร์ต VIP ฟรี ↗</a>
                    <button className="account-secondary account-logout-inline" onClick={logout} disabled={busy}><LogOut size={15} /> ออกจากระบบ</button>
                  </div>
                </div>
              </div>
            </section>
          )}
        </>}
      </>}
    </main></div><footer className="account-footer"><span>© 2026 Nugaom AI Pick</span><span>ข้อมูลตลาดเพื่อการศึกษา · ผู้ใช้ตัดสินใจลงทุนเอง</span></footer>
  </div>;
}
