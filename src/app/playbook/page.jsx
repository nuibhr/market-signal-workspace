import Link from 'next/link';
import { notFound } from 'next/navigation';
import AccessNotice from '../../components/account/access-notice.jsx';
import { currentMember } from '../../membership/server.mjs';
import { membershipFor } from '../../membership/rights.mjs';
import { marketPage, scanDeskHref } from '../../markets/market-pages.mjs';
import { PLAYBOOK_MARKETS, playbookHref, playbookQuery } from '../../playbook/links.mjs';
import { playbookPickLimit } from '../../playbook/access.mjs';
import { playbookFeed, playbookScorecard } from '../../playbook/store.mjs';
import PlaybookTracker from './tracker.jsx';
import { NotificationBell, SoundControl } from '../../components/monitor/monitor-provider.jsx';
import styles from './playbook.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ติดตามโพยที่ส่งจริง | Nugaom AI Pick' };

const MARKET_ICONS = {
  thai: '🇹🇭',
  dr: '🌏',
  us: '🇺🇸',
};

export default async function PlaybookPage({ searchParams }) {
  const params = await searchParams;
  const query = playbookQuery(params.market ?? 'thai', params.post);
  if (!query) notFound();
  const { market, post } = query;
  const rights = membershipFor(await currentMember());
  const limit = playbookPickLimit(rights, market);

  return (
    <main className={styles.page}>
      <div className={styles.topUtilityBar}>
        <div className={styles.topUtilityLeft}>
          <Link className={styles.returnLink} href={scanDeskHref(market)}>
            ← กลับหน้าสแกน {marketPage(market).label}
          </Link>
          <Link className={styles.quantUtilityLink} href={`/backtest?market=${encodeURIComponent(market)}`}>
            📊 ผล Quant Backtest ({marketPage(market).label}) ↗
          </Link>
        </div>
        <div className={styles.topUtilityRight}>
          <NotificationBell />
          <SoundControl />
        </div>
      </div>

      <header className={styles.heroCard}>
        <div className={styles.heroGlow} aria-hidden="true" />
        <div className={styles.heroContent}>
          <div className={styles.heroTopRow}>
            <span className={styles.heroEyebrow}>LIVE FORWARD TRACK RECORD · บันทึกโพยจริงอัตโนมัติ</span>
            <span className={styles.heroLivePill}>● ตรวจผลจากแท่งปิด 15 นาทีจริง</span>
          </div>
          <h1>ติดตามโพยที่ส่งจริง <span>{marketPage(market).label}</span></h1>
          <p className={styles.heroLead}>
            ทุกโพยที่ระบบส่งเข้ากลุ่มจะถูกล็อกเวลา ราคาอ้างอิง จุดเข้า เป้าทำกำไร และจุดคัทไว้แบบแก้ไขย้อนหลังไม่ได้ พร้อมตรวจสถานะอัตโนมัติตามเวลาไทย
          </p>

          <div className={styles.scheduleStrip} aria-label="รอบส่งโพยอัตโนมัติ">
            {market === 'us' ? (
              <>
                <span className={styles.scheduleChip}><b>🌙 19:30 น.</b> คัดโพยก่อนตลาดสหรัฐเปิด</span>
                <span className={styles.scheduleChip}><b>🇺🇸 21:30 น.</b> ติดตามแท่ง 15 นาทีหลังเปิดตลาด</span>
                <span className={styles.scheduleChip}><b>☀️ 06:00 น.</b> สรุปผลปิดตลาดรายวัน</span>
              </>
            ) : (
              <>
                <span className={styles.scheduleChip}><b>🌅 09:30 น.</b> โพยเปิดตลาดเช้า</span>
                <span className={styles.scheduleChip}><b>☀️ 13:30 น.</b> โพยอัปเดตรอบบ่าย</span>
                <span className={styles.scheduleChip}><b>🌙 17:30 น.</b> การบ้านหลังตลาดปิด</span>
              </>
            )}
          </div>

          <nav className={styles.markets} aria-label="เลือกตลาดของโพย">
            {PLAYBOOK_MARKETS.map((id) => (
              <Link
                key={id}
                href={playbookHref(id)}
                className={styles.marketTab}
                aria-current={id === market ? 'page' : undefined}
              >
                <span>{MARKET_ICONS[id] || '📊'}</span>
                <span>{marketPage(id).label}</span>
              </Link>
            ))}
          </nav>
        </div>
      </header>

      {limit ? (
        <PlaybookTracker
          key={playbookHref(market, post)}
          market={market}
          post={post}
          initialPosts={await playbookFeed({ ...query, limit })}
          initialScorecard={await playbookScorecard({ market })}
        />
      ) : (
        <AccessNotice
          kind={!rights.authenticated ? 'line' : rights.tier === 'subscriber' ? 'vip' : 'member'}
          feature="ติดตามโพยที่ส่งจริง"
          returnTo={playbookHref(market, post)}
        />
      )}
    </main>
  );
}
