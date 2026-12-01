'use client';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { NavEmblem } from '../layout/nav-emblems.jsx';
import MobileDeskNav from '../layout/mobile-desk-nav.jsx';
import styles from '../layout/command-dock.module.css';

export const US_VIEWS = [
  { id: 'focus', hash: '#section-focus', emblem: 'radar', label: 'Smart Radar', note: 'สแกนผู้นำตลาด & Bid/Ask' },
  { id: 'heatmap', hash: '#section-heatmap', emblem: 'heatmap', label: 'Sector Heatmap', note: 'ผังสี 11 กลุ่มอุตสาหกรรม' },
  { id: 'smartmoney', hash: '#section-smartmoney', emblem: 'smartmoney', label: 'Smart Money', note: 'เงินสถาบัน & ETF Flow' },
  { id: 'compare', hash: '#section-compare', emblem: 'compare', label: 'Compare & DR80', note: 'ชนหุ้นแม่ vs กระดานไทย' },
  { id: 'screener', hash: '#section-screener', emblem: 'screener', label: 'Screener', note: 'คัดกรอง Stage 2 ลึก' },
  { id: 'weekly', hash: '#section-weekly', emblem: 'weekly', label: 'สรุปสัปดาห์', note: 'Recap & แผนสัปดาห์หน้า', badge: 'NEW' },
  { id: 'sizing', hash: '#section-sizing', emblem: 'sizing', label: 'หนุ่มนักออม 2R', note: 'คำนวณไม้ & FX Simulator' },
  { id: 'chart', hash: '#chart-panel', emblem: 'chart', label: 'กราฟแท่งเทียน', note: 'Chart & AI วิเคราะห์' },
];

export default function UsWorkspaceNav({ activeTab = 'focus', symbol, onTabChange, onScrollToChart }) {
  function navigate(id) {
    if (id === 'chart') {
      onTabChange?.('chart');
      onScrollToChart?.();
    } else {
      onTabChange?.(id);
      const el = document.getElementById('us-stage2-command-desk');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  return (
    <section
      id="us-workspace-navigation"
      className={styles.dockToolbar}
      style={{ '--dock-accent': '#38bdf8', '--dock-rgb': '56, 189, 248' }}
      aria-label="พื้นที่ทำงานหุ้นสหรัฐฯ และ Thematic ETFs"
    >
      <div className={styles.dockHead}>
        <div className={styles.dockTitleWrap}>
          <div className={styles.mascotFrame}>
            <img src="/nugaom-mascot.png" alt="โลโก้ Nugaom AI" width="42" height="42" />
          </div>
          <div className={styles.dockTitleMeta}>
            <h1>
              <span>🇺🇸 US Command Center · หุ้นเมกา &amp; ETF</span>
              <span className={styles.scopePill}>หุ้นสหรัฐฯ และ ETF</span>
            </h1>
            <p>ศูนย์คำสั่งลงทุนตลาดสหรัฐฯ ดูเรดาร์หุ้น เทียบกระดาน DR และวางแผนไม้แบบหนุ่มนักออม 2R</p>
          </div>
        </div>
        <span className={styles.focusChip}>
          {symbol ? <InstrumentLogo asset={{ market: 'us', symbol }} /> : null}
          <span className={styles.liveDot} />
          <span>โฟกัส:</span>
          <b>{symbol || 'NVDA'}</b>
        </span>
      </div>

      <MobileDeskNav views={US_VIEWS} primary={{focus:'เรดาร์ US',screener:'สแกนหุ้น',chart:'กราฟราคา'}} active={activeTab} onNavigate={navigate}/>
      <nav aria-label="เลือกเครื่องมือหุ้นสหรัฐฯ" className={styles.dockGrid}>
        {US_VIEWS.map((v) => {
          const isActive = activeTab === v.id;
          return (
            <a
              key={v.id}
              href={v.hash}
              aria-current={isActive ? 'location' : undefined}
              className={`${styles.dockCard} ${isActive ? styles.dockCardActive : ''} ${v.badge ? styles.dockCardWithTag : ''}`}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                navigate(v.id);
              }}
            >
              <NavEmblem kind={v.emblem} size={30} />
              <span className={styles.dockText}>
                <b>{v.label}</b>
                <small>{v.note}</small>
              </span>
              {v.badge && <span className={styles.dockTag}>{v.badge}</span>}
            </a>
          );
        })}
      </nav>
    </section>
  );
}
