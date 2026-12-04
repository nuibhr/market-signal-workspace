import { currentMember } from '../../membership/server.mjs';
import { isAdmin } from '../../membership/store.mjs';
import Image from 'next/image';
import Link from 'next/link';
import MarketNavigation from '../../components/layout/market-navigation.jsx';
import SmartBackLink from '../../components/layout/smart-back-link.jsx';
import { NotificationBell, SoundControl } from '../../components/monitor/monitor-provider.jsx';
import EquityPortfolioDesk from '../../components/equity/equity-portfolio-desk.jsx';
import styles from './open-account.module.css';

export const metadata = {
  title: 'เปิดพอร์ตพันธมิตรหรือยืนยันพอร์ตเดิมเพื่อรับสิทธิ์ VIP | Nugaom AI Pick',
  description: 'ขอเปิดพอร์ตหรือแจ้งเลขพอร์ตกับ บล.เอเอสแอล (050), บล.ทรีนีตี้ (022) หรือ บล.พาย (003) เพื่อให้ทีมงานตรวจสิทธิ์ VIP และ Telegram',
};

export default async function OpenAccountPage() {
  const member = await currentMember();
  const portfolioAccess = !member ? 'line' : isAdmin(member) ? null : 'restricted';
  return (
    <div className={styles.openAccountPage}>
      {/* Top Navbar */}
      <header className={styles.topBar}>
        <Link href="/" className={styles.brandGroup}>
          <Image
            src="/nugaom-mascot.png"
            width={40}
            height={40}
            alt="Nugaom AI Mascot"
            className={styles.brandLogo}
          />
          <div className={styles.brandText}>
            <span className={styles.brandTitle}>Nugaom AI Pick</span>
            <span className={styles.brandSub}>Official Brokerage Partner Hub</span>
          </div>
        </Link>

        <div className={styles.topActions}>
          <NotificationBell />
          <SoundControl />
          <SmartBackLink fallback="/thai" currentPathname="/open-account" className={styles.backBtn} />
        </div>
      </header>

      <div className={styles.subNavStrip}>
        <MarketNavigation current="open-account" />
      </div>

      {/* Main Content */}
      <main className={styles.contentWrapper}>
        <section className={styles.heroSection}>
          <div className={styles.heroBadge}>
            สิทธิ์ VIP จาก 3 โบรกเกอร์พันธมิตร
          </div>
          <h1 className={styles.heroHeading}>
            ขอสิทธิ์ VIP ด้วยพอร์ตพันธมิตร
          </h1>
          <p className={styles.heroSubtitle}>
            เปิดพอร์ตใหม่หรือแจ้งเลขพอร์ต <strong>บล.เอเอสแอล (050)</strong>, <strong>บล.ทรีนีตี้ (022)</strong> หรือ <strong>บล.พาย (003)</strong> ทีมงานตรวจข้อมูลก่อนเปิดสิทธิ์ถาวร
          </p>

          <div className={styles.benefitChips}>
            <span className={styles.benefitChip}>🇹🇭 หุ้นไทย Stage 2 · โพยเช้า 09:30 / เย็น 17:30</span>
            <span className={styles.benefitChip}>🌐 DR80 หุ้นโลก · เทียบ Fair Value สด</span>
            <span className={styles.benefitChip}>📈 TFEX S50 &amp; Gold · คุม Margin 2R</span>
            <span className={styles.benefitChip}>✈️ Telegram VIP ตามรอบสแกน</span>
          </div>
        </section>

        {/* Portfolio Desk Suite */}
        <section className={styles.deskContainer}>
          <EquityPortfolioDesk portfolioAccess={portfolioAccess} />
        </section>

        {/* Collapsible FAQ Accordion */}
        <section className={styles.faqSection}>
          <h2 className={styles.faqHeading}>คำถามที่พบบ่อย (FAQ)</h2>
          <div className={styles.faqGrid}>
            <details className={styles.faqItem}>
              <summary className={styles.faqQuestion}>❓ มีพอร์ตกับ บล.เอเอสแอล, บล.ทรีนีตี้ หรือ บล.พาย อยู่แล้ว ต้องทำอย่างไร?</summary>
              <p className={styles.faqAnswer}>
                ท่านสามารถเลือกแท็บ <strong>&quot;มีพอร์ตเดิมแล้ว แจ้งเลขพอร์ตยืนยันสิทธิ์ VIP&quot;</strong> ในแบบฟอร์มด้านบน แล้วกรอกเลขที่บัญชีซื้อขายได้ทันที เจ้าหน้าที่จะตรวจพอร์ตเพื่อผูกสิทธิ์ VIP โดยใช้บัญชีเดิมได้
              </p>
            </details>

            <details className={styles.faqItem}>
              <summary className={styles.faqQuestion}>🔒 ปลอดภัยหรือไม่? Nugaom เข้าถึงเงินหรือสั่งซื้อขายแทนได้ไหม?</summary>
              <p className={styles.faqAnswer}>
                บัญชีซื้อขายและเงินของคุณอยู่กับโบรกเกอร์ การแจ้งเลขพอร์ตเพื่อขอสิทธิ์ VIP ใช้สำหรับให้เจ้าหน้าที่ตรวจบัญชี
              </p>
            </details>

            <details className={styles.faqItem}>
              <summary className={styles.faqQuestion}>⚡ ส่งข้อมูลแล้วจะได้เข้ากลุ่ม Telegram VIP เมื่อไร?</summary>
              <p className={styles.faqAnswer}>
                หากระบบสร้างลิงก์สำเร็จ ลิงก์เข้ากลุ่มแบบใช้ครั้งเดียวจะแสดงหลังส่งข้อมูล หากยังไม่มีลิงก์ ให้ติดตามผลกับเจ้าหน้าที่พันธมิตร
              </p>
            </details>
          </div>
        </section>
      </main>
    </div>
  );
}

