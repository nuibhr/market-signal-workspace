import Link from 'next/link';
import { VISIBLE_MARKET_PAGES } from '../../markets/market-pages.mjs';
import { NavEmblem } from './nav-emblems.jsx';
import { buildReturnHref } from './return-context.mjs';

export default function MarketNavigation({ current }) {
  const isProSuite = ['risk', 'calendar', 'pro-suite', 'daytrade', 'backtest'].includes(current);
  const featuredMarkets = VISIBLE_MARKET_PAGES.filter(m => m.featured);
  const otherMarkets = VISIBLE_MARKET_PAGES.filter(m => !m.featured);
  const originPath = ['thai', 'dr', 'us', 'tfex'].includes(current) ? `/${current}` : '';

  return (
    <nav className="market-destinations" aria-label="เลือกหน้าตลาด">
      <Link href="/" className="market-home-link" aria-label="หน้าแรก Nugaom" title="หน้าแรก Nugaom">
        <NavEmblem kind="home" size={24} />
        <span>หน้าแรก</span>
      </Link>
      {featuredMarkets.map(m => {
        const isActive = current === m.id;
        return (
          <Link
            key={m.id}
            href={m.href}
            aria-current={isActive ? 'page' : undefined}
            className={`market-nav-link is-featured market-${m.id}`}
            style={{ '--destination-accent': m.accent, '--destination-rgb': m.rgb }}
          >
            <NavEmblem kind={m.id} size={24} />
            <span className="market-nav-name">{m.label}</span>
            {m.tag && (
              <span className="market-badge-pill">
                <span className="market-pulse-dot" />
                {m.tag}
              </span>
            )}
            <small>{m.short}</small>
          </Link>
        );
      })}
      <span className="market-nav-divider" aria-hidden="true" />
      {otherMarkets.map(m => {
        const isActive = current === m.id;
        return (
          <Link
            key={m.id}
            href={m.href}
            aria-current={isActive ? 'page' : undefined}
            className={`market-nav-link market-${m.id}`}
            style={{ '--destination-accent': m.accent, '--destination-rgb': m.rgb }}
          >
            <NavEmblem kind={m.id} size={24} />
            <span className="market-nav-name">{m.label}</span>
            <small>{m.short}</small>
          </Link>
        );
      })}
      <span className="market-nav-divider" aria-hidden="true" />
      <Link
        href={buildReturnHref('/research', originPath)}
        aria-current={current === 'research' ? 'page' : undefined}
        className="market-nav-link market-research"
        style={{ '--destination-accent': '#2563eb', '--destination-rgb': '37, 99, 235' }}
        title="NUGAOM Global Research Studio — วิเคราะห์กราฟ งบ ประเมินมูลค่า และสร้าง Research Paper"
      >
        <NavEmblem kind="research" size={24} />
        <span className="market-nav-name">Research Studio</span>
        <span className="market-badge-pill" style={{ background: 'rgba(37, 99, 235, 0.2)', color: '#93c5fd' }}>
          STUDIO
        </span>
        <small>GLOBAL</small>
      </Link>
      <Link
        href={buildReturnHref('/open-account', originPath)}
        aria-current={current === 'open-account' ? 'page' : undefined}
        className="market-nav-link market-open-account"
        style={{ '--destination-accent': '#c084fc', '--destination-rgb': '192, 132, 252' }}
        title="เปิดพอร์ตพันธมิตร รับสิทธิ์ VIP & Telegram สัญญาณฟรี"
      >
        <NavEmblem kind="open-account" size={24} />
        <span className="market-nav-name">เปิดบัญชี</span>
        <span className="market-badge-pill" style={{ background: 'rgba(192, 132, 252, 0.2)', color: '#d8b4fe' }}>
          <span className="market-pulse-dot" style={{ background: '#c084fc' }} />
          VIP ฟรี
        </span>
        <small>PARTNERS</small>
      </Link>
      <span className="market-nav-divider" aria-hidden="true" />
      <Link
        href={buildReturnHref(
          ['thai', 'dr', 'us'].includes(current) ? `/backtest?market=${current}` : '/risk',
          originPath
        )}
        aria-current={isProSuite ? 'page' : undefined}
        className="market-nav-link market-pro-suite"
        style={{ '--destination-accent': '#0284c7', '--destination-rgb': '2, 132, 199' }}
        title="ชุดเครื่องมือช่วยเทรดมือโปร (Backtest, Risk, Calendar)"
      >
        <NavEmblem kind="pro-suite" size={24} />
        <span className="market-nav-name">Pro Suite</span>
        <small>ANALYTICS</small>
      </Link>
      <Link
        href={buildReturnHref('/community', originPath)}
        aria-current={current === 'community' ? 'page' : undefined}
        className="market-nav-link market-community"
        style={{ '--destination-accent': '#ec4899', '--destination-rgb': '236, 72, 153' }}
      >
        <NavEmblem kind="community" size={24} />
        <span className="market-nav-name">ชุมชน</span>
        <small>MEMBERS</small>
      </Link>
    </nav>
  );
}
