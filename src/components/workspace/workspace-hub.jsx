'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import MarketNavigation from '../layout/market-navigation.jsx';
import { Activity, Bell, BookOpen, CalendarDays, CandlestickChart, ChartNoAxesCombined, ChevronDown, CircleHelp, Compass, Gauge, GraduationCap, LayoutDashboard, LockKeyhole, Newspaper, Radar, RefreshCw, Search, ShieldCheck, Sparkles, Star, Wallet } from 'lucide-react';
import MemberAvatar from '../account/member-avatar.jsx';
import { NavEmblem } from '../layout/nav-emblems.jsx';
import { buildReturnHref } from '../layout/return-context.mjs';
import { ALL_ASSETS } from '../../markets/catalog.mjs';

// Streamlined 2-group navigation: every shortcut opens a live view or quick modal with zero dead clicks.
const GROUPS = [
  {
    id: 'core',
    label: 'เครื่องมือด่วนประจำวัน',
    icon: Compass,
    items: [
      ['search', 'ค้นหาสินทรัพย์ 5 ตลาด', Search],
      ['watchlist', 'Watchlist (หุ้นโปรด)', Star],
      ['scanner', 'สแกน Swing / EOD', Radar],
      ['chart', 'กราฟเทคนิค & AI', CandlestickChart],
    ],
  },
  {
    id: 'intel-tools',
    label: 'วางแผน · ข่าว · สมาชิก',
    icon: Wallet,
    items: [
      ['risk', 'หนุ่มนักออม 2R Risk', Gauge],
      ['results', 'Backtest & ผลงาน 2R', ChartNoAxesCombined],
      ['research', 'Auto Research (AI)', BookOpen],
      ['news', 'ข่าวตลาด & ปฏิทิน', Newspaper],
      ['account', 'บัญชี & สิทธิ์สมาชิก', Wallet],
      ['portfolio', 'เปิดพอร์ต VIP ฟรี', ShieldCheck],
    ],
  },
];

export function WorkspaceSidebar({ marketId, activeNav, onNavigate, rights, account, loginHref = '/account', hasRealBars, favoriteCount, mobileOpen: controlledMobileOpen, onMobileOpenChange, mobileScanView, mobileScanLabel = 'ผลสแกน', mobileActiveView, mobileViews = [], onMobileViewChange }) {
  const [expanded, setExpanded] = useState(['core', 'intel-tools']);
  const [internalMobileOpen, setInternalMobileOpen] = useState(false);
  const mobileOpen = typeof controlledMobileOpen === 'boolean' ? controlledMobileOpen : internalMobileOpen;
  const setMobileOpen = onMobileOpenChange ?? setInternalMobileOpen;
  useEffect(() => {
    const group = GROUPS.find(item => item.items.some(([id]) => id === activeNav));
    if (group) setExpanded(current => current.includes(group.id) ? current : [...current, group.id]);
  }, [activeNav]);
  const mobileSheet = useRef(null);
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const trigger = document.activeElement;
    const sheet = mobileSheet.current;
    if (!sheet) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheet.querySelector('button')?.focus();
    const handleKey = event => {
      if (event.key === 'Escape') { event.preventDefault(); setMobileOpen(false); return; }
      if (event.key !== 'Tab') return;
      const items = [...sheet.querySelectorAll('button, a[href]')];
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
      trigger?.focus({preventScroll:true});
    };
  }, [mobileOpen, setMobileOpen]);
  const toggle = id => setExpanded(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const mobileNavigate = id => { setMobileOpen(false); onNavigate(id); };
  const isGuest = rights?.tier === 'guest' || !rights;
  return <><aside className="sidebar hub-sidebar">
    <div className="hub-sidebar-scroll">
      <Link href="/" className="brand" aria-label="Nugaom กลับเลือกตลาด"><div className="brand-mark"><Image src="/nugaom-mascot.png" width={52} height={52} alt="มาสคอต Nugaom AI Pick" /></div><div><strong>Nugaom</strong><small>AI PICK · พื้นที่ดูตลาด</small></div></Link>
      <a className="hub-account-card" href={loginHref}><span className="hub-account-avatar"><MemberAvatar account={isGuest ? null : account} size={40} /></span><span><strong>{isGuest ? 'เริ่มด้วย LINE' : account?.displayName || 'มุมสมาชิกของฉัน'}</strong><small>{isGuest ? 'เข้าสู่ระบบ · ตรวจสิทธิสมาชิก' : rights?.label}</small></span><span className="hub-account-arrow">↗</span></a>
      {(account?.admin || account?.brokerStaff || account?.affiliate) && (
        <a
          className="hub-account-card"
          href="/admin"
          style={{ marginTop: '6px', background: 'rgba(56, 189, 248, 0.12)' }}
        >
          <span className="hub-nav-glyph"><ShieldCheck size={18} /></span>
          <span><strong>หลังบ้านผู้ดูแล</strong><small>สลับไป /admin ทันที</small></span>
          <span className="hub-account-arrow">↗</span>
        </a>
      )}
      <MarketNavigation current={marketId}/><div className="hub-sidebar-caption">ทางลัดเครื่องมือประจำตลาด</div>
      <nav className="hub-group-list" aria-label="เมนูหลัก">
        {GROUPS.map((group, index) => <section key={group.id} className="hub-menu-group"><button type="button" className="hub-group-toggle" aria-expanded={expanded.includes(group.id)} onClick={() => toggle(group.id)}><span className="hub-group-index">0{index + 1}</span><span className="hub-nav-glyph"><group.icon size={17} strokeWidth={1.9} /></span><span>{group.label}</span><ChevronDown size={14} className={expanded.includes(group.id) ? 'hub-chevron open' : 'hub-chevron'} /></button>{expanded.includes(group.id) && <div className="hub-group-items">{group.items.map(([id, label, Icon]) => <button type="button" key={id} className={activeNav === id ? 'hub-subnav active' : 'hub-subnav'} onClick={() => onNavigate(id)}><Icon size={15} strokeWidth={1.9} /><span>{label}</span>{id === 'watchlist' && favoriteCount > 0 && <em>{favoriteCount}</em>}</button>)}</div>}</section>)}
      </nav>
      <div className="engine-card"><div className="engine-heading">สถานะข้อมูล <span className={hasRealBars ? 'real-pill' : 'demo-pill'}>{hasRealBars ? 'OHLC จริง' : 'รอฟีด'}</span></div><p>ราคาและผลสัญญาณแสดงเฉพาะข้อมูลที่เชื่อมได้ พร้อมที่มาและเวลา</p></div>
      <a
        href="https://lin.ee/u9fWJwK"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="ทักแชท LINE OA @noomnugaom"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '9px 12px',
          margin: '0 2px 10px',
          borderRadius: '11px',
          background: 'linear-gradient(135deg, rgba(6, 199, 85, 0.16), rgba(5, 150, 105, 0.1))',
          border: '1px solid rgba(52, 211, 153, 0.32)',
          color: '#6ee7b7',
          fontSize: '12px',
          fontWeight: 700,
          textDecoration: 'none',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="#06C755" aria-hidden="true">
            <path d="M12 2C6.48 2 2 5.79 2 10.47c0 4.19 3.62 7.69 8.51 8.35.33.07.78.22.89.5.1.26.07.66.03.92l-.14.86c-.04.26-.2 1.02.9.56 1.1-.47 5.93-3.49 8.09-5.98 1.5-1.64 1.72-3.32 1.72-5.21C22 5.79 17.52 2 12 2zm-3.6 11.2H6.1a.6.6 0 0 1-.6-.6V8.4a.6.6 0 0 1 1.2 0v3.6h1.7a.6.6 0 0 1 0 1.2zm2.2-.6a.6.6 0 0 1-1.2 0V8.4a.6.6 0 0 1 1.2 0v4.2zm4.8 0a.6.6 0 0 1-.42.57.58.58 0 0 1-.65-.22l-2.13-2.9v2.55a.6.6 0 0 1-1.2 0V8.4a.6.6 0 0 1 1.07-.37l2.13 2.9V8.4a.6.6 0 0 1 1.2 0v4.2zm3.5-3a.6.6 0 0 1 0 1.2h-1.6v1.2h1.6a.6.6 0 0 1 0 1.2h-2.2a.6.6 0 0 1-.6-.6V8.4a.6.6 0 0 1 .6-.6h2.2a.6.6 0 0 1 0 1.2h-1.6v.6h1.6z" />
          </svg>
          <span>LINE @noomnugaom</span>
        </span>
        <span style={{ fontSize: '11px', opacity: 0.85 }}>↗</span>
      </a>
    </div>
    <div className="sidebar-foot">NUGAOM <span>ทุกวัน เริ่มจากข้อมูล</span></div>
  </aside>
    <nav className="hub-mobile-dock" aria-label="เมนูหลักบนมือถือ">
      {mobileScanView ? <>
        <button type="button" className={mobileActiveView===mobileScanView ? 'hub-mobile-primary active' : 'hub-mobile-primary'}
          aria-current={mobileActiveView===mobileScanView ? 'location' : undefined} onClick={() => onNavigate('scan-results')}>
          <Radar size={20} /><span>{mobileScanLabel}</span>
        </button>
        <button type="button" className={activeNav==='chart' ? 'active' : ''} aria-current={activeNav==='chart' ? 'location' : undefined}
          onClick={() => onNavigate('chart')}><CandlestickChart size={20} /><span>กราฟราคา</span></button>
        <button type="button" className={activeNav==='watchlist' ? 'active' : ''} aria-current={activeNav==='watchlist' ? 'location' : undefined}
          onClick={() => onNavigate('saved-stocks')}><Star size={20} /><span>หุ้นโปรด</span></button>
      </> : <>
        <button type="button" className={activeNav==='overview' ? 'active' : ''} onClick={() => onNavigate('overview')}><LayoutDashboard size={20} /><span>วันนี้</span></button>
        <button type="button" className={activeNav==='scanner' ? 'active' : ''} onClick={() => onNavigate('scanner')}><Radar size={20} /><span>สแกน</span></button>
        <button type="button" className={activeNav==='results' ? 'active' : ''} onClick={() => onNavigate('results')}><ChartNoAxesCombined size={20} /><span>ผลงาน</span></button>
      </>}
      <a className="hub-mobile-line" href={loginHref}><span className="hub-line-icon" aria-hidden="true">LINE</span><span>{isGuest ? 'เข้า LINE' : 'บัญชี'}</span></a>
      <button type="button" onClick={() => setMobileOpen(true)} aria-expanded={mobileOpen} aria-haspopup="dialog">
        <Compass size={20} /><span>{mobileScanView ? 'เครื่องมือ' : 'ทั้งหมด'}</span>
      </button>
    </nav>
    {mobileOpen && <div className="hub-mobile-scrim" onClick={() => setMobileOpen(false)}>
      <div className="hub-mobile-sheet" ref={mobileSheet} role="dialog" aria-modal="true" aria-labelledby="workspace-tools-title" onClick={event => event.stopPropagation()}>
        <div className="hub-mobile-sheet-head">
          <strong id="workspace-tools-title">{mobileScanView ? 'เครื่องมือ' : 'เครื่องมือทั้งหมด'}</strong>
          <button type="button" onClick={() => setMobileOpen(false)} aria-label="ปิดเมนู">×</button>
        </div>
        {mobileScanView ? <>
          <div className="hub-mobile-group">
            <strong>วิเคราะห์และวางแผน</strong>
            <div>
              {mobileViews.filter(view => ![mobileScanView,'chart'].includes(view.id)).map(view => (
                view.isRoute ? (
                  <Link key={view.id} href={view.hash} onClick={() => setMobileOpen(false)}>
                    <NavEmblem kind={view.emblem} size={18} />{view.mobileLabel ?? view.label}
                  </Link>
                ) : (
                  <button type="button" key={view.id} className={mobileActiveView===view.id ? 'active' : ''}
                    aria-current={mobileActiveView===view.id ? 'location' : undefined}
                    onClick={() => { setMobileOpen(false); onMobileViewChange(view.id); }}>
                    <NavEmblem kind={view.emblem} size={18} />{view.mobileLabel ?? view.label}
                  </button>
                )
              ))}
              <button type="button" onClick={() => mobileNavigate('scanner')}><Radar size={18} />ตั้งเงื่อนไขสแกน</button>
              <button type="button" onClick={() => mobileNavigate('research')}><BookOpen size={18} />วิจัยหุ้นด้วย AI</button>
              <button type="button" onClick={() => mobileNavigate('backtest')}><Activity size={18} />ทดสอบกลยุทธ์</button>
              {marketId==='tfex' && <button type="button" onClick={() => mobileNavigate('risk')}><Gauge size={18} />คำนวณความเสี่ยง</button>}
              {['us','tfex'].includes(marketId) && <button type="button" onClick={() => mobileNavigate('results')}><ChartNoAxesCombined size={18} />ผลงานย้อนหลัง</button>}
            </div>
          </div>
          <div className="hub-mobile-group">
            <strong>ข่าว ชุมชน และบริการ</strong>
            <div>
              <button type="button" onClick={() => mobileNavigate('news')}><Newspaper size={18} />ข่าวและปฏิทิน</button>
              <Link href={buildReturnHref('/community',`/${marketId}`)} onClick={() => setMobileOpen(false)}><NavEmblem kind="community" size={18} />ลานคอมมู</Link>
              <Link href="/" onClick={() => setMobileOpen(false)}><NavEmblem kind="home" size={18} />หน้าแรก</Link>
              <button type="button" onClick={() => mobileNavigate('portfolio')}><ShieldCheck size={18} />เปิดพอร์ตพันธมิตร</button>
            </div>
          </div>
        </> : <>
          <a className="hub-mobile-membership" href={loginHref}><span className="hub-line-icon">LINE</span><span>{isGuest ? 'เข้าสู่ระบบด้วย LINE · ทดลองฟรี 7 วัน' : `มุมสมาชิก · ${rights?.label}`}</span><span>↗</span></a>
          <MarketNavigation current={marketId}/>
          {GROUPS.map(group => <div key={group.id} className="hub-mobile-group"><strong>{group.label}</strong>
            <div>{group.items.map(([id, label, Icon]) => <button type="button" key={id} className={activeNav === id ? 'active' : ''} onClick={() => mobileNavigate(id)}><Icon size={18} />{label}</button>)}</div>
          </div>)}
        </>}
      </div>
    </div>}
  </>;
}

export function WatchlistModalPanel({ market, favorites = [], onSelect, onToggleFavorite, onOpenSearch }) {
  const favoriteItems = useMemo(() => {
    const matched = [];
    for (const sym of favorites) {
      const candidate =
        ALL_ASSETS.find(a => a.symbol === sym && a.id === market.id) ||
        ALL_ASSETS.find(a => a.symbol === sym);
      if (candidate) matched.push(candidate);
      else matched.push({ symbol: sym, name: sym, id: market.id, sectionId: market.label });
    }
    return matched;
  }, [favorites, market.id, market.label]);

  const marketItems = favoriteItems.filter(item => item.id === market.id);
  const otherItems = favoriteItems.filter(item => item.id !== market.id);

  return (
    <div className="hub-panel">
      <div className="hub-intro" style={{ marginBottom: '12px' }}>
        <span className="hub-heading-icon"><Star size={21} /></span>
        <div>
          <h3>หุ้นโปรดของคุณ (Watchlist)</h3>
          <p>บันทึกใน {market.label} {marketItems.length} ตัว · รวมทุกตลาด {favoriteItems.length} ตัว</p>
        </div>
      </div>

      {!favoriteItems.length ? (
        <div className="daily-empty" style={{ flexDirection: 'column', gap: '10px', padding: '22px' }}>
          <Star size={22} />
          <span>ยังไม่มีหุ้นใน Watchlist กดค้นหาหรือติดดาวเพื่อดูกราฟไวขึ้น</span>
          <button type="button" className="feature-primary" onClick={onOpenSearch}>
            ค้นหาและปักหมุดสินทรัพย์ 5 ตลาด ↗
          </button>
        </div>
      ) : (
        <div className="watchlist-modal-list">
          {marketItems.map(item => (
            <div key={`m-${item.symbol}`} className="watchlist-modal-row">
              <button type="button" className="watchlist-modal-open" onClick={() => onSelect(item)}>
                <span className="watchlist-modal-copy">
                  <strong>⭐ {item.symbol}</strong>
                  <small>{item.name && item.name !== item.symbol ? `${item.name} · ` : ''}{market.label}</small>
                </span>
              </button>
              <div className="watchlist-modal-actions">
                <button type="button" onClick={() => onSelect(item)}>ดูกราฟ</button>
                <button type="button" className="is-remove" aria-label={`เลิกติดตาม ${item.symbol}`} onClick={() => onToggleFavorite(item.symbol)}>นำออก</button>
              </div>
            </div>
          ))}
          {otherItems.length > 0 && (
            <>
              <small style={{ color: '#94a3b8', marginTop: '6px', display: 'block' }}>ตลาดอื่นๆ ที่ปักหมุดไว้ ({otherItems.length})</small>
              {otherItems.map(item => (
                <div key={`o-${item.id}-${item.symbol}`} className="watchlist-modal-row">
                  <button type="button" className="watchlist-modal-open" onClick={() => onSelect(item)}>
                    <span className="watchlist-modal-copy">
                      <strong>{item.symbol}</strong>
                      <small>{item.name && item.name !== item.symbol ? `${item.name} · ` : ''}{String(item.id).toUpperCase()}</small>
                    </span>
                  </button>
                  <div className="watchlist-modal-actions">
                    <button type="button" onClick={() => onSelect(item)}>เปิดหน้าตลาด ↗</button>
                    <button type="button" className="is-remove" aria-label={`เลิกติดตาม ${item.symbol}`} onClick={() => onToggleFavorite(item.symbol)}>นำออก</button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

const PRESETS = [
  { id: 'leaders', label: 'หุ้นใหญ่', symbols: ['PTT', 'AOT', 'CPALL', 'ADVANC', 'GULF', 'DELTA'] },
  { id: 'banks', label: 'ธนาคาร', symbols: ['KBANK', 'SCB', 'BBL', 'KTB', 'TTB', 'TISCO'] },
  { id: 'dr', label: 'DR เทค', symbols: ['AAPL80', 'NVDA80', 'MSFT80', 'GOOG80', 'AMD80', 'META80'] },
];

function formatTimestamp(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function DailyDesk({ favorites, onSelect, rights, marketId='thai' }) {
  const [preset, setPreset] = useState(marketId==='dr'?'dr':'leaders');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const favoriteSymbols = useMemo(() => favorites.filter(symbol => ALL_ASSETS.some(item => item.symbol === symbol && item.feed === 'settrade-daily'&&item.id===marketId)).slice(0, 8), [favorites,marketId]);
  const choices = preset === 'favorites' ? favoriteSymbols : PRESETS.find(item => item.id === preset)?.symbols ?? PRESETS[0].symbols;
  async function runScan() {
    if (!choices.length || busy) return;
    setBusy(true); setError(''); setReport(null);
    try {
      const response = await fetch(`/api/daily-scan?symbols=${encodeURIComponent(choices.join(','))}`, { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) { setError(payload.code === 'SOURCE_NOT_CONFIGURED' ? 'ยังไม่ได้ตั้งค่าแหล่งข้อมูล Settrade บนเซิร์ฟเวอร์' : payload.code === 'DISPLAY_RIGHTS_NOT_CONFIRMED' ? 'สิทธิแสดงข้อมูล Settrade บนเว็บยังไม่ยืนยัน' : payload.code === 'AUTH_FAILED' ? 'Settrade ปฏิเสธการเข้าสู่ระบบ กรุณาตรวจสิทธิและข้อมูลเชื่อมต่อ' : `สแกนไม่ได้: ${payload.code ?? 'SOURCE_UNAVAILABLE'}`); return; }
      setReport(payload);
    } catch { setError('เชื่อมเซิร์ฟเวอร์สแกนไม่ได้ กรุณาลองใหม่'); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (!rights?.capabilities?.manualDailyScan) return;
    let stopped = false;
    fetch('/api/daily-scan?saved=1', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { if (!stopped && d?.status === 'complete') setReport(d); }).catch(() => {});
    return () => { stopped = true; };
  }, [rights?.capabilities?.manualDailyScan]);
  const reportRows=(report?.results??[]).filter(r=>ALL_ASSETS.some(a=>a.symbol===r.symbol&&a.id===marketId));
  const available = reportRows.filter(item => item.status === 'available');
  return <section id="section-daily" className="daily-desk" aria-labelledby="daily-desk-title">
    <div className="daily-desk-heading"><span className="hub-heading-icon"><Radar size={21} /></span><div><span className="eyebrow">DAILY ROUTINE / SETTRADE 1D</span><h2 id="daily-desk-title">สแกนตลาดวันนี้</h2><p>เลือกชุดสินทรัพย์ อ่านเงื่อนไขจากแท่งรายวัน แล้วเปิดกราฟเพื่อตรวจด้วยตัวเอง</p></div><span className="daily-membership-link"><ShieldCheck size={14} /> {rights?.label ?? 'กำลังอ่านสิทธิ'}</span></div>
    <div className="daily-desk-controls"><div className="daily-presets" role="group" aria-label="ชุดสินทรัพย์สำหรับสแกน">{PRESETS.filter(p=>marketId==='dr'?p.id==='dr':p.id!=='dr').map(item => <button key={item.id} className={preset === item.id ? 'selected' : ''} onClick={() => { setPreset(item.id); setReport(null); }}>{item.label}</button>)}<button className={preset === 'favorites' ? 'selected' : ''} onClick={() => { setPreset('favorites'); setReport(null); }}>★ คู่โปรด {favoriteSymbols.length}</button></div>{rights?.capabilities?.manualDailyScan ? <button className="daily-run" disabled={busy || !choices.length} onClick={runScan}><RefreshCw size={15} className={busy ? 'spin' : ''} />{busy ? 'กำลังสแกน…' : 'สแกนวันนี้'}</button> : <a className="daily-run" href="/account"><LockKeyhole size={15} />เปิดสิทธิสแกน</a>}</div>
    <div className="daily-symbols">{choices.length ? choices.map(symbol => <span key={symbol}>{symbol}</span>) : <span>ยังไม่มีคู่โปรดจากฟีด Settrade — ปักหมุดใน Watchlist ก่อน</span>}</div>
    {busy && <div className="daily-loading" aria-busy="true"><span className="ui-skeleton-line" /><span className="ui-skeleton-line" /><span className="ui-skeleton-line" /></div>}
    {error && <div className="daily-callout" role="status"><CircleHelp size={17} /><span>{error} · ยังไม่มีผลสแกนสำหรับชุดนี้</span></div>}
    {reportRows.length > 0 && <><div className="daily-result-head"><span><b>{available.length}</b> / {reportRows.length} อ่านแท่งได้</span><span>สแกน {formatTimestamp(report.scannedAt)} · แท่ง 1D</span></div><div className="daily-results">{reportRows.map(item => { const asset = ALL_ASSETS.find(candidate => candidate.symbol === item.symbol && candidate.feed === 'settrade-daily'); return <div className="daily-result" key={item.symbol}><div><strong>{item.symbol}</strong><small>{item.latestDay ? `${item.latestDay} · ${item.freshness === 'recent' ? 'ล่าสุด' : 'ข้อมูลเก่า'}` : item.code ?? 'ไม่มีข้อมูลล่าสุด'}</small></div><span className={item.trend === 'up' ? 'daily-trend up' : item.trend === 'down' ? 'daily-trend down' : 'daily-trend'}>{item.status !== 'available' ? 'ไม่มีฟีด' : item.freshness !== 'recent' ? 'ข้อมูลเก่า' : item.trend === 'up' ? 'ขึ้น' : item.trend === 'down' ? 'ลง' : 'แกว่ง'}</span><span className="daily-price">{typeof item.price === 'number' ? item.price.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '—'}</span><span className="daily-event">{item.status === 'available' && item.freshness !== 'recent' ? 'ตรวจข้อมูลล่าสุดก่อนใช้' : item.conditions?.[0]?.label ?? (item.status === 'available' ? 'ยังไม่มีเงื่อนไขเด่น' : 'รอแหล่งข้อมูล')}</span><span className="daily-plan-summary"><b>{item.summary?.score == null ? 'ไม่มีคะแนน' : `${item.summary.score}/100 · ${item.summary.label}`}</b><small>{item.summary?.text}</small></span><button disabled={!asset || item.status !== 'available'} onClick={() => onSelect(asset)}>เปิดกราฟ ↗</button></div>; })}</div></>}
    {!reportRows.length && !busy && !error && <div className="daily-empty"><Compass size={19} /><span>เริ่มจากชุดหุ้นที่สนใจ แล้วกด “สแกนวันนี้”</span></div>}
    <div className="daily-desk-foot"><span>ข้อมูลจาก Settrade เมื่อเชื่อมต่อและได้รับสิทธิแสดงผล · คะแนนเทคนิคจากกติกา 5 ข้อ ไม่ใช่เปอร์เซ็นต์ชนะ</span></div>
  </section>;
}

export function FinancialCheck() {
  const [capital, setCapital] = useState('100000');
  const [risk, setRisk] = useState('1');
  const [entry, setEntry] = useState('100');
  const [stop, setStop] = useState('95');
  const budget = Number(capital) * Number(risk) / 100;
  const gap = Math.abs(Number(entry) - Number(stop));
  const valid = Number(capital) > 0 && Number(risk) > 0 && Number(risk) <= 100 && Number(entry) > 0 && Number(stop) > 0 && gap > 0;
  const units = valid ? Math.floor(budget / gap) : 0;
  return <div className="hub-panel financial-panel"><div className="hub-intro"><span className="hub-heading-icon"><Gauge size={23} /></span><div><h3>Financial Check · หุ้นไทย</h3><p>คำนวณจำนวนหุ้นจากเงินที่ยอมเสียได้ต่อหนึ่งแผน ใช้สำหรับวางกรอบความเสี่ยง</p></div></div><div className="financial-form"><label>เงินทุน (บาท) <input type="number" min="0" value={capital} onChange={event => setCapital(event.target.value)} /></label><label>ความเสี่ยงต่อแผน (%) <input type="number" min="0" max="100" step="0.1" value={risk} onChange={event => setRisk(event.target.value)} /></label><label>ราคาเข้า (บาท/หุ้น) <input type="number" min="0" step="any" value={entry} onChange={event => setEntry(event.target.value)} /></label><label>จุดหยุดขาดทุน (บาท/หุ้น) <input type="number" min="0" step="any" value={stop} onChange={event => setStop(event.target.value)} /></label></div><div className="financial-results"><div><small>ขาดทุนสูงสุดตามแผน</small><strong>{valid ? budget.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}</strong></div><div><small>ระยะห่าง Entry → SL</small><strong>{valid ? gap.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '—'}</strong></div><div><small>จำนวนหุ้นโดยประมาณ</small><strong>{valid ? units.toLocaleString('en-US') : '—'}</strong></div></div><p className="modal-footnote">ใช้สำหรับหุ้นไทยแบบหนึ่งหุ้นต่อหนึ่งหน่วยเท่านั้น · ยังไม่ปัด board lot และไม่รวมค่าธรรมเนียม/สลิปเพจ · TFEX, Forex และหุ้นต่างประเทศต้องมีตัวคูณสัญญา สเปรด และอัตราแลกเปลี่ยนก่อนคำนวณ · คำนวณในเบราว์เซอร์</p><div style={{marginTop:'14px',display:'flex',gap:'8px',flexWrap:'wrap'}}><a href="/risk" className="feature-primary" style={{textDecoration:'none',display:'inline-flex',alignItems:'center',gap:'6px',fontSize:'0.88rem',padding:'8px 14px',borderRadius:'8px',background:'#0284c7',color:'#fff',fontWeight:'600'}}>เปิดเครื่องมือคุมความเสี่ยง & Position Size เต็มรูปแบบ (5 ตลาด) ↗</a></div></div>;
}

export function LearningPanel({ onOpen }) {
  const lessons = [
    ['01', 'เลือกตลาดและสินทรัพย์', 'ใช้ Watchlist หรือค้นหาสัญลักษณ์ ดูแหล่งข้อมูลก่อนอ่านราคา', 'search'],
    ['02', 'สแกนด้วยกติกา', 'เลือกชุดหุ้น เปิดสแกนรายวัน แล้วตรวจเงื่อนไขที่ปรากฏ', 'daily'],
    ['03', 'ยืนยันหลายกรอบเวลา', 'เทียบแนวโน้ม 15m ถึง 1D และอ่านแนวรับแนวต้าน', 'multi-tf'],
    ['04', 'กำหนดความเสี่ยง', 'วาง Entry และ Stop ก่อนคำนวณจำนวนหน่วย', 'financial'],
    ['05', 'ทบทวนผล', 'ดูราคาเข้า ราคาออก และผลของสัญญาณที่ระบบบันทึกจริง', 'results'],
  ];
  return <div className="hub-panel learning-panel"><div className="hub-intro"><span className="hub-heading-icon"><GraduationCap size={23} /></span><div><h3>เส้นทางใช้งานประจำวัน</h3><p>เริ่มจากข้อมูลที่มีที่มา ตรวจกราฟ แล้วค่อยวางแผนความเสี่ยง</p></div></div><div className="learning-steps">{lessons.map(([num, title, copy, target]) => <button key={num} onClick={() => onOpen(target)}><em>{num}</em><span><strong>{title}</strong><small>{copy}</small></span><span>↗</span></button>)}</div><div className="daily-callout"><CircleHelp size={17} /><span>สัญญาณและกราฟเป็นเครื่องมือช่วยอ่านตลาด ตรวจแหล่งข้อมูลและเวลาของแท่งทุกครั้งก่อนใช้ประกอบการตัดสินใจ</span></div></div>;
}

export function RoadmapPanel({ onOpen }) {
  const items = [
    ['พร้อมใช้', 'Backtest กฎ 2R & บันทึกผลงาน', 'ทดสอบย้อนหลังกฎ 2R จากแท่งปิด EOD จริง หักต้นทุนซื้อขายจริง พร้อม Equity Curve และตารางตรวจทุกไม้', 'backtest', 'src/components/signals/backtest-performance-hub.jsx', 'Thai / DR / US', 'Next-Open Fill · Stop-First · Cost Deducted'],
    ['นำร่อง', 'สแกนรายวันและ AutoPick หุ้นไทย', 'อ่านแท่ง Settrade ได้ในเครื่อง · ต้องยืนยันสิทธิข้อมูล เซิร์ฟเวอร์ถาวร และผลรันวันทำการก่อนเปิดให้สมาชิก', 'autopick', 'src/auto-pick/runner.mjs', 'Thai (SET100/mai)', 'Settrade Open API · 60 bars 15m · Fail-closed'],
    ['พร้อมใช้', 'Watchlist + กราฟ + วิเคราะห์เทคนิค', 'บันทึกคู่โปรดในเครื่อง เปิดกราฟและตรวจเงื่อนไขจากแท่งที่เชื่อมได้', 'watchlist', 'src/components/workspace/candlestick-chart.jsx', '5 ตลาด', 'OHLC Canvas + Pivot/EMA + Indicators'],
    ['พร้อมตั้งค่า', 'บัญชี LINE และสิทธิสมาชิก', 'ทดลอง 7 วันเต็มสิทธิ์บนเว็บ ตรวจพอร์ต และต่ออายุผ่านแอดมิน · รอค่า LINE และฐานข้อมูลถาวร', 'account', 'src/membership/server.mjs', 'ระบบสมาชิกกลาง', 'LINE OAuth2 + SHA-256 Portfolio Hash'],
    ['นำร่อง', 'US CFD Daytrade Scanner', 'สแกนหุ้นและ ETF US 500 ตัว พร้อมจุดเข้า SL/TP 2R อ้างอิงแท่งปิด 15m', 'autopick', 'src/daytrade/engine.mjs', 'US CFD (500 หุ้น+ETF)', 'Vantage MT5 closed bars + FMP EOD indicators'],
    ['พร้อมใช้', 'NUGAOM Global Research Studio', 'วิเคราะห์กราฟ KLineChart, งบการเงิน, Valuation Studio, แผนเทรด และสร้าง Research Paper ใน Workspace เดียว', 'research', 'src/components/research-studio/research-studio-shell.jsx', 'SET / DR / US / Global', 'KLineChart + Live Data + AI Copilot'],
    ['บันทึกผล', 'ผลงานสัญญาณ (Forward Ledger)', 'สรุป 100 ไม้ที่ปิดล่าสุดจากราคาเข้า/ออกที่บันทึกไว้ · ไม้รอเข้าและข้อมูลไม่ครบไม่นับเป็นชนะหรือแพ้', 'results', 'src/signals/store.mjs', 'Thai / DR / US / Forex', 'Immutable Forward Ledger · ป้องกัน Synthetic Wins'],
    ['พร้อมใช้', 'ปฏิทินเศรษฐกิจ & Macro Intelligence', 'ปฏิทินจัดระดับผลกระทบ ข้อมูลคาดการณ์/ก่อนหน้า และบทวิเคราะห์ AI เตือนความเสี่ยง', 'calendar-page', 'src/calendar/events.mjs', 'Thai & Global Macro', 'High/Med/Low Impact Filter + AI Caution'],
    ['พร้อมใช้', 'เครื่องมือคำนวณ Position & Risk (5 ตลาด)', 'คำนวณ Lot, สัญญา TFEX, Board lot หุ้นไทย, Margin และ Max Risk ต่อไม้', 'risk', 'src/risk/calculator.mjs', '5 ตลาด (Thai, TFEX, US, Forex, Gold)', 'Board lot rounding + Multiplier support'],
    ['รอข้อมูล', 'TFEX · Forex AutoPick', 'TFEX มีกราฟ OHLC แล้ว แต่ยังต้องยืนยันสัญญานำและกติกาความเสี่ยง · Forex รอฟีด bid/ask กับแท่งจริง', 'autopick', 'src/market-data/tfex.mjs', 'TFEX (S50/Gold/Silver)', 'TFEX Open API Delayed · รอยืนยันสัญญานำ'],
    ['พื้นที่สมาชิก', 'ช่องคุยกับทีมและชุมชน', 'เข้าใช้ห้องสมาชิกและส่งหัวข้อส่วนตัวกับทีมจากหน้าบัญชี', 'learn', 'src/community/store.mjs', 'ชุมชนสมาชิก', 'SQLite Audit Log + Role-based Access'],
    ['ขั้นถัดไป', 'ชำระเงินอัตโนมัติ', 'ปัจจุบันแอดมินตรวจและอนุมัติการต่ออายุ · ระบบชำระเงินอัตโนมัติยังไม่เชื่อม', 'account', 'src/app/api/account/route.mjs', 'Payment Gateway', 'Manual Admin Review + Verification Code'],
  ];
  return <div className="hub-panel roadmap-panel">
    <div className="hub-intro"><span className="hub-heading-icon"><Compass size={23} /></span><div><h3>สถานะระบบ เครื่องมือ และหลักฐานความพร้อม</h3><p>รายการนี้ช่วยแยกของที่ใช้ได้ตอนนี้ออกจากงาน fullstack ที่ต้องเชื่อมก่อนเปิดจริง</p></div></div>
    <div className="daily-callout"><ShieldCheck size={17} /><span><b>ข้อชี้แจงความโปร่งใส (Catalog ≠ 27 Completed Features)</b>: แคตตาล็อกและรายการสถาปัตยกรรมระบบรวบรวมขอบเขตของ 5 ตลาด ไม่ได้หมายถึง 27 ฟีเจอร์ที่เสร็จสมบูรณ์พร้อมกันระดับ Production โดยแต่ละโมดูลแสดงที่มาของซอร์ส ขอบเขตตลาด และหลักฐานความพร้อมไว้อย่างตรงไปตรงมา</span></div>
    <div className="roadmap-list">{items.map(([status, title, copy, target, sourcePath, scope, evidence]) => <button key={title} onClick={() => onOpen(target)}><span className={status === 'พร้อมใช้' ? 'roadmap-state ready' : 'roadmap-state'}>{status}</span><span><strong>{title}</strong><small>{copy}</small><small style={{color:'#72dfb3',marginTop:'2px'}}>ตลาด: {scope} · ซอร์ส: {sourcePath} · หลักฐาน: {evidence}</small></span><span>↗</span></button>)}</div>
  </div>;
}

export function CalendarPanel({ onOpenGuide }) {
  const [state, setState] = useState({ status: 'loading', releases: [], indicators: [] });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/macro', { signal: controller.signal, cache: 'no-store' })
      .then(response => response.json())
      .then(data => { if (!controller.signal.aborted) setState(data); })
      .catch(() => { if (!controller.signal.aborted) setState({ status: 'unavailable', releases: [], indicators: [] }); });
    return () => controller.abort();
  }, [revision]);
  const dateLabel = date => new Date(`${date}T12:00:00Z`).toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const ready = ['available', 'partial', 'stale'].includes(state.status);
  return <div className="hub-panel community-panel fred-calendar">
    <div className="fred-heading"><span className="hub-heading-icon"><CalendarDays size={23} /></span><div><h3>วันประกาศเศรษฐกิจสหรัฐฯ</h3><p>วันประกาศและตัวเลขล่าสุดจาก FRED · อ่านคู่กับข่าวหุ้นและกราฟ</p></div><button className="feature-refresh" onClick={() => { setState(current => ({ ...current, status: 'loading' })); setRevision(value => value + 1); }} aria-label="โหลดข้อมูลเศรษฐกิจใหม่"><RefreshCw size={15} /> โหลดใหม่</button></div>
    <p className="fred-legal">This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis. <a href="https://fred.stlouisfed.org/docs/api/terms_of_use.html" target="_blank" rel="noopener noreferrer">FRED API Terms of Use ↗</a></p>
    {state.status === 'loading' && <div className="fred-message" role="status">กำลังอ่านข้อมูลจาก FRED…</div>}
    {!ready && state.status !== 'loading' && <div className="fred-message" role="status">{state.status === 'unconfigured' ? 'ยังไม่ได้ตั้งค่าคีย์ FRED บนเซิร์ฟเวอร์' : state.code === 'DISPLAY_RIGHTS_UNCONFIRMED' ? 'รอยืนยันสิทธิการแสดงข้อมูล FRED ต่อสมาชิก' : 'ข้อมูล FRED ยังไม่พร้อม ลองโหลดใหม่ภายหลัง'}</div>}
    {ready && <>
      {state.status === 'stale' && <div className="fred-message" role="status">แสดงข้อมูลล่าสุดที่เก็บไว้ เพราะ FRED ตอบกลับไม่ได้ชั่วคราว</div>}
      {state.status === 'partial' && <div className="fred-message" role="status">ข้อมูลบางชุดยังไม่พร้อม แสดงเฉพาะชุดที่ดึงได้</div>}
      <div className="fred-section-head"><strong>ตัวเลขล่าสุดที่เผยแพร่แล้ว</strong><small>วันที่ใต้ตัวเลขคือช่วงข้อมูล ไม่ใช่เวลาเผยแพร่</small></div>
      <div className="fred-indicators">{state.indicators?.map(item => <a key={item.id} href={item.url} target="_blank" rel="noopener noreferrer" className="fred-indicator"><span>{item.label}</span><strong>{item.value.toLocaleString('en-US', { maximumFractionDigits: 2 })}{item.suffix}</strong><small>ข้อมูล {dateLabel(item.observationDate)} · {item.id} ↗</small></a>)}</div>
      <div className="fred-section-head"><strong>วันประกาศที่กำลังจะมาถึง</strong><small>วันที่ตามปฏิทินสหรัฐฯ · ไม่ระบุชั่วโมง</small></div>
      {state.releases?.length ? <div className="fred-release-list">{state.releases.map(item => <a href={item.url} target="_blank" rel="noopener noreferrer" key={item.id}><span className="fred-release-date">{dateLabel(item.date)}</span><strong>{item.label}</strong><small>ดูต้นทาง FRED ↗</small></a>)}</div> : <div className="fred-message">ยังไม่มีวันประกาศใน 45 วันข้างหน้าจากชุดข้อมูลที่ติดตาม</div>}
      <p className="fred-source">FRED · Federal Reserve Bank of St. Louis · ดึงล่าสุด {state.receivedAt ? new Date(state.receivedAt).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' }) : '—'}</p>
    </>}
    <div className="daily-callout"><CircleHelp size={17} /><span>FRED ให้วันประกาศและค่าที่เผยแพร่แล้ว ไม่ใช่ฟีดพาดหัวข่าว ไม่มีค่า forecast หรือเวลาออกข่าวในข้อมูลชุดนี้ วันประกาศอาจเปลี่ยนได้และข้อมูลอาจถูกปรับย้อนหลัง</span></div>
    <div className="calendar-source-links"><a href="https://www.bot.or.th/en/our-roles/monetary-policy/mpc-meeting.html" target="_blank" rel="noopener noreferrer">ธปท. · กำหนดประชุม กนง. ↗</a><a href="https://www.bls.gov/schedule/" target="_blank" rel="noopener noreferrer">BLS · เวลาออกข่าวสหรัฐฯ ↗</a></div>
    <div style={{marginTop:'12px',display:'flex',gap:'8px',flexWrap:'wrap'}}><a href="/calendar" className="feature-primary" style={{textDecoration:'none',display:'inline-flex',alignItems:'center',gap:'6px',fontSize:'0.88rem',padding:'8px 14px',borderRadius:'8px',background:'#0284c7',color:'#fff',fontWeight:'600'}}>เปิดปฏิทินเศรษฐกิจ & Macro Intelligence (จัดระดับผลกระทบ + ข้อควรระวัง AI) ↗</a><button className="feature-primary" onClick={onOpenGuide} style={{background:'transparent',border: "none",color:'#334155'}}>อ่านวิธีใช้ข่าวประกอบกราฟ ↗</button></div>
  </div>;
}

export function DividendCalendarPanel() {
  return <div className="hub-panel community-panel"><span className="hub-heading-icon"><CalendarDays size={23} /></span><h3>ปันผลหุ้นไทย · XD</h3><p>ดูวันขึ้น XD, วันกำหนดสิทธิ, วันจ่าย และจำนวนเงินต่อหุ้นจากปฏิทินหลักทรัพย์ของ SET ได้โดยตรง ข้อมูลบางรายการอาจยังเป็นกำหนดการเบื้องต้น ให้ตรวจประกาศล่าสุดก่อนใช้วางแผน</p><a className="feature-primary" href="https://www.set.or.th/th/market/stock-calendar/x-calendar" target="_blank" rel="noopener noreferrer">เปิดปฏิทิน XD ของ SET ↗</a><div className="daily-callout"><CircleHelp size={17} /><span>ตอนนี้แอปยังไม่ดึงรายการ XD มาคัดกรองหรือแจ้งเตือนอัตโนมัติ ต้องได้ฟีด Corporate Action และสิทธิแสดงผลก่อน</span></div></div>;
}
