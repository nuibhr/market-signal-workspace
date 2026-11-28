import Link from 'next/link';
import Image from 'next/image';
import MarketNavigation from '../layout/market-navigation.jsx';
import SmartBackLink from '../layout/smart-back-link.jsx';

export default function CommunityShell({ children, team = false }) {
  return (
    <div className="account-page community-page">
      <header className="account-topbar">
        <Link className="account-brand" href="/">
          <span><Image src="/nugaom-mascot.png" width={38} height={38} alt="" /></span>
          <span>
            <strong>Nugaom AI Pick</strong>
            <small>{team ? 'กล่องงานทีมและผู้ดูแล' : 'ชุมชนนักเทรด & TFEX'}</small>
          </span>
        </Link>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <SmartBackLink fallback="/thai" currentPathname="/community" className="account-back" />
          <Link className="account-back" href="/tfex">TFEX Desk →</Link>
          <Link className="account-back" href="/account">บัญชีของฉัน →</Link>
        </div>
      </header>
      <div className="account-hero">
        <div className="account-hero-inner">
          <span className="account-kicker">NUGAOM COMMUNITY</span>
          <h1>
            {team ? 'กล่องงานของทีม' : 'ฟีดไอเดียเทรด'}{' '}
            <em>{team ? 'ดูแลสมาชิกในที่เดียว' : 'ห้องสมาชิก และ TFEX'}</em>
          </h1>
          <p>
            {team
              ? 'รับเรื่อง ตอบกลับ ส่งต่อเคส และดูแลความเรียบร้อยของชุมชนในหน้าเดียว'
              : 'แชร์แผนเทรดพร้อมจุด Entry / SL / TP แลกเปลี่ยนในห้องแชทสดตามตลาด และคุยส่วนตัวกับทีม'}
          </p>
        </div>
      </div>
      <main className="community-main">
        {!team && (
          <div style={{ marginBottom: '18px' }}>
            <MarketNavigation current="community" />
          </div>
        )}
        {team && (
          <nav className="community-tabs" aria-label="พื้นที่ทีมงาน">
            <Link href="/community" className="account-secondary">ไปหน้าชุมชนสมาชิก</Link>
            <Link href="/admin" className="account-secondary">กลับศูนย์ควบคุมแอดมิน</Link>
          </nav>
        )}
        {children}
      </main>
      <footer className="account-footer">
        <span>© 2026 Nugaom AI Pick</span>
        <span>ความคิดเห็นของสมาชิกเป็นการแลกเปลี่ยนความรู้ คุณตัดสินใจลงทุนด้วยตัวเอง</span>
      </footer>
    </div>
  );
}
