import { currentMember } from '../../membership/server.mjs';
import { Suspense } from 'react';
import MarketNavigation from '../../components/layout/market-navigation.jsx';
import ProToolsNav from '../../components/layout/pro-tools-nav.jsx';
import BacktestPerformanceHub from '../../components/signals/backtest-performance-hub.jsx';
import WeeklyWrapupHub from '../../components/signals/weekly-wrapup-hub.jsx';
import styles from '../../components/signals/backtest-performance-hub.module.css';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'NUGAOM Quant Lab — Backtest 2 สไตล์ & บันทึกผลงานระบบ | Nugaom AI Pick',
  description: 'ตรวจสอบผลทดสอบย้อนหลัง Strict Causal EOD แยก 2 สไตล์ (หุ้นซิ่ง vs หุ้นถือ + SMC Sweep) หักค่าคอมจริง 0.05%/ฝั่ง พร้อม Blind Out-of-Sample และ Forward Ledger',
};

export default async function BacktestPage({ searchParams }) {
  const [params, member] = await Promise.all([searchParams, currentMember()]);
  const initialMarket = ['thai', 'dr', 'us'].includes(params?.market) ? params.market : 'thai';

  return (
    <main className={styles.pageWrap}>
      <div className={styles.pageInner}>
        <MarketNavigation current="backtest" />
        <ProToolsNav current="backtest" />
        <Suspense
          fallback={
            <div className={styles.stateBox}>
              <strong>กำลังโหลดศูนย์ตรวจสอบ Backtest &amp; ผลงาน 2R…</strong>
            </div>
          }
        >
          <BacktestPerformanceHub
            initialMarket={initialMarket}
            authenticated={Boolean(member)}
            sectionId="backtest-hub"
            standalone
          />
          <div style={{ marginTop: '22px' }}>
            <WeeklyWrapupHub initialMarket={initialMarket} />
          </div>
        </Suspense>
      </div>
    </main>
  );
}
