'use client';
import AccessNotice from '../account/access-notice.jsx';
import { lineLoginHref } from '../../membership/return-path.mjs';
import Link from 'next/link';
import MarketNavigation from '../layout/market-navigation.jsx';
import MemberAvatar from '../account/member-avatar.jsx';
import DaytradePanel from './daytrade-panel.jsx';
import DrStrategyRadar from '../dr/dr-strategy-radar.jsx';
import ProToolsNav from '../layout/pro-tools-nav.jsx';
import {NotificationBell, SoundControl} from '../monitor/monitor-provider.jsx';
import styles from './daytrade.module.css';
const markets=[['forex','Forex / Metals']];
export default function DaytradeWorkspace({ market = 'thai', initialSymbol = null, viewer = null, access = null }) {
  const params = new URLSearchParams({ market, ...(initialSymbol ? { symbol: initialSymbol } : {}) });
  const returnTo = `/daytrade?${params}`;
  const isRadar = ['thai', 'dr'].includes(market);

  return (
    <main className={styles.workspace}>
      <MarketNavigation current={market} />
      <header className={styles.hero}>
        <div>
          <span className={styles.eyebrow}>
            NUGAOM / {market === 'us' ? 'US CFD DESK' : market === 'dr' ? 'DR STRATEGY DESK' : market === 'thai' ? 'THAI EQUITIES DESK' : 'DAYTRADE DESK'}
          </span>
          <h1>
            {market === 'us' ? 'US CFD Command Center' : market === 'dr' ? 'DR Strategy Command Center' : market === 'thai' ? 'Thai Equities Command Center' : 'Daytrade Command Center'}
          </h1>
          <p>สแกนจากราคาจริง · แผนเดียวต่อสินทรัพย์ · จุดเข้า SL/TP และประวัติครบในหน้าเดียว</p>
        </div>
        <div className="monitor-header-actions">
          <NotificationBell />
          <SoundControl />
          <a href={viewer ? "/account" : lineLoginHref(returnTo)}>{viewer ? <MemberAvatar account={viewer} /> : 'เข้าสู่ระบบ LINE ↗'}</a>
        </div>
      </header>
      <ProToolsNav current="daytrade" />
      <nav className={styles.tabs} aria-label="ตลาดเดย์เทรด">
        {markets.map(([id, name]) => (
          <Link key={id} href={`/daytrade?market=${id}`} aria-current={market === id ? 'page' : undefined}>
            {name}
          </Link>
        ))}
      </nav>
      {access ? <AccessNotice kind={access} feature="แผน Daytrade" returnTo={returnTo} /> : isRadar ? (
        <div style={{ maxWidth: '1440px', margin: '0 auto', width: '100%', padding: '0 1rem 3rem' }}>
          <DrStrategyRadar
            currentMarket={market}
            onSelectSymbol={(item) => {
              const targetMarket = (item.market === 'SET' || item.id === 'thai') ? 'thai' : 'dr';
              window.location.href = `/${targetMarket}?symbol=${encodeURIComponent(item.symbol)}#chart-panel`;
            }}
          />
        </div>
      ) : (
        <DaytradePanel key={market} market={market} initialSymbol={initialSymbol} />
      )}
    </main>
  );
}
