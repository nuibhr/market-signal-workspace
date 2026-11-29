import Image from 'next/image';
import Link from 'next/link';
import MarketNavigation from '../../components/layout/market-navigation.jsx';
import SmartBackLink from '../../components/layout/smart-back-link.jsx';
import { SoundControl } from '../../components/monitor/monitor-provider.jsx';
import EquityPortfolioDesk from '../../components/equity/equity-portfolio-desk.jsx';
import styles from './open-account.module.css';

export const metadata = {
  title: 'เปิดพอร์ต 3 โบรกเกอร์พันธมิตร รับสิทธิ์ VIP & Telegram ฟรีตลอดชีพ | Nugaom AI Pick',
  description: 'เปิดบัญชีซื้อขายหุ้นไทย DR และ TFEX กับ บล.เอเอสแอล (050), บล.ทรีนีตี้ (022) หรือ บล.พาย (003) รับสิทธิ์เข้ากลุ่ม Telegram VIP สัญญาณเรียลไทม์ และระบบ Settrade Open API ฟรีตลอดชีพ',
};

export default function OpenAccountPage() {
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
            👑 สิทธิประโยชน์พิเศษ 3 โบรกเกอร์พันธมิตร · Zero-Custody ปลอดภัย 100%
          </div>
          <h1 className={styles.heroHeading}>
            เปิดพอร์ตพันธมิตร VIP · รับสิทธิ์สแกน AI &amp; Telegram ฟรีตลอดชีพ
          </h1>
          <p className={styles.heroSubtitle}>
            เปิดพอร์ตใหม่หรือแจ้งเลขพอร์ต <strong>บล.เอเอสแอล (050)</strong>, <strong>บล.ทรีนีตี้ (022)</strong> หรือ <strong>บล.พาย (003)</strong> ปลดล็อกเครื่องมือครบทุกตลาด
          </p>

          <div className={styles.benefitChips}>
            <span className={styles.benefitChip}>🇹🇭 หุ้นไทย Stage 2 · โพยเช้า 09:30 / เย็น 17:30</span>
            <span className={styles.benefitChip}>🌐 DR80 หุ้นโลก · เทียบ Fair Value สด</span>
            <span className={styles.benefitChip}>📈 TFEX S50 &amp; Gold · คุม Margin 2R</span>
            <span className={styles.benefitChip}>✈️ Telegram VIP Real-Time เข้ามือถือทันที</span>
          </div>
        </section>

        {/* Portfolio Desk Suite */}
        <section className={styles.deskContainer}>
          <EquityPortfolioDesk />
        </section>

        {/* Collapsible FAQ Accordion */}
        <section className={styles.faqSection}>
          <h2 className={styles.faqHeading}>คำถามที่พบบ่อย (FAQ)</h2>
          <div className={styles.faqGrid}>
            <details className={styles.faqItem}>
              <summary className={styles.faqQuestion}>❓ มีพอร์ตกับ บล.เอเอสแอล, บล.ทรีนีตี้ หรือ บล.พาย อยู่แล้ว ต้องทำอย่างไร?</summary>
              <p className={styles.faqAnswer}>
                ท่านสามารถเลือกแท็บ <strong>&quot;มีพอร์ตเดิมแล้ว แจ้งเลขพอร์ตยืนยันสิทธิ์ VIP&quot;</strong> ในแบบฟอร์มด้านบน แล้วกรอกเลขที่บัญชีซื้อขายได้ทันที เจ้าหน้าที่จะทำการผูกสิทธิ์ VIP ให้ท่านใช้งานระบบได้ทันทีโดยไม่ต้องเปิดพอร์ตใหม่
              </p>
            </details>

            <details className={styles.faqItem}>
              <summary className={styles.faqQuestion}>🔒 ปลอดภัยหรือไม่? Nugaom เข้าถึงเงินหรือสั่งซื้อขายแทนได้ไหม?</summary>
              <p className={styles.faqAnswer}>
                <strong>ปลอดภัย 100% ด้วยหลักการ Zero-Custody</strong> ระบบ Nugaom AI ไม่เก็บเงิน ไม่ถือครองสินทรัพย์ และไม่มีอำนาจถอนเงินของท่าน บัญชีเงินและการทำธุรกรรมทั้งหมดอยู่ภายใต้การกำกับดูแลของ ก.ล.ต. และระบบคอมพิวเตอร์ของโบรกเกอร์พันธมิตรโดยตรง
              </p>
            </details>

            <details className={styles.faqItem}>
              <summary className={styles.faqQuestion}>⚡ ส่งข้อมูลแล้วจะได้เข้ากลุ่ม Telegram VIP เมื่อไร?</summary>
              <p className={styles.faqAnswer}>
                ระบบจะสร้าง <strong>One-time Invite Link เฉพาะตัวของท่านให้ทันทีบนหน้าจอหลังกดส่งข้อมูล</strong> ท่านสามารถกดเข้าร่วมกลุ่มและทดลองใช้งานสิทธิ์ VIP 14 วันได้ทันทีระหว่างที่เจ้าหน้าที่การตลาดตรวจสอบและเปิดสิทธิ์ถาวรให้ท่าน
              </p>
            </details>
          </div>
        </section>
      </main>
    </div>
  );
}

