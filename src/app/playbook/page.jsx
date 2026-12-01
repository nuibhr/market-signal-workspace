import Link from 'next/link';
import { notFound } from 'next/navigation';
import AccessNotice from '../../components/account/access-notice.jsx';
import { currentMember } from '../../membership/server.mjs';
import { membershipFor } from '../../membership/rights.mjs';
import { marketPage, scanDeskHref } from '../../markets/market-pages.mjs';
import { PLAYBOOK_MARKETS, playbookHref, playbookQuery } from '../../playbook/links.mjs';
import { playbookPickLimit } from '../../playbook/access.mjs';
import { playbookFeed } from '../../playbook/store.mjs';
import PlaybookTracker from './tracker.jsx';
import { NotificationBell, SoundControl } from '../../components/monitor/monitor-provider.jsx';
import styles from './playbook.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ติดตามโพยที่ส่งจริง | Nugaom AI Pick' };

export default async function PlaybookPage({ searchParams }) {
  const params = await searchParams;
  const query = playbookQuery(params.market ?? 'thai', params.post);
  if (!query) notFound();
  const { market, post } = query;
  const rights = membershipFor(await currentMember());
  const limit = playbookPickLimit(rights, market);

  return <main className={styles.page}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
      <Link className={styles.returnLink} href={scanDeskHref(market)}>← กลับผลสแกน{marketPage(market).label}</Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <NotificationBell />
        <SoundControl />
      </div>
    </div>
    <h1>ติดตามโพยที่ส่งจริง</h1>
    <nav className={styles.markets} aria-label="เลือกตลาดของโพย">
      {PLAYBOOK_MARKETS.map(id => <Link key={id} href={playbookHref(id)}
        aria-current={id === market ? 'page' : undefined}>{marketPage(id).label}</Link>)}
    </nav>
    {limit ? <PlaybookTracker key={playbookHref(market, post)} market={market} post={post}
      initialPosts={await playbookFeed({ ...query, limit })} /> :
      <AccessNotice kind={!rights.authenticated ? 'line' : rights.tier === 'subscriber' ? 'vip' : 'member'}
        feature="ติดตามโพยที่ส่งจริง" returnTo={playbookHref(market, post)} />}
  </main>;
}
