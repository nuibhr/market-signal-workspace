'use client';
import { Radar, Sparkles } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { NavEmblem } from '../layout/nav-emblems.jsx';
import { buildReturnHref } from '../layout/return-context.mjs';
import MobileDeskNav from '../layout/mobile-desk-nav.jsx';
import styles from '../layout/command-dock.module.css';

export const DR_VIEWS = [
  { id: 'decision', hash: '#dr-decision', emblem: 'decision', label: 'Smart Radar & Doctor', note: 'โพย 08:00 / เย็น & หมอเช็ค DR' },
  { id: 'heatmap', hash: '#dr-heatmap', emblem: 'heatmap', label: 'Global DR Heatmap', note: 'US Tech, จีน/ฮ่องกง, ญี่ปุ่น', badge: 'NEW' },
  { id: 'dr-bridge', hash: '#dr-bridge', emblem: 'bridge', label: 'Arbitrage & Compare', note: 'ราคาจริง SET vs Fair Value', badge: 'LIVE' },
  { id: 'dr-scanner', hash: '#dr-scanner', emblem: 'screener', label: 'DR80 Scanner', note: '16-Point Confluence เต็มชุด' },
  { id: 'weekly', hash: '#dr-weekly', emblem: 'weekly', label: 'สรุปสัปดาห์ & Guidance', note: 'รีวิว DR ย้อนหลัง + หุ้นโลกเด่น', badge: 'NEW' },
  { id: 'sizing', hash: '#dr-sizing', emblem: 'sizing', label: 'หนุ่มนักออม 2R', note: 'วางไม้ขั้นต่ำ 1 หน่วย + FX' },
  { id: 'workflow', hash: '#section-results', emblem: 'results', label: '100 ไม้ & Backtest 2R', note: 'ทดสอบ EOD & บันทึกเดินหน้า' },
  { id: 'chart', hash: '#chart-panel', emblem: 'chart', label: 'กราฟเทคนิค (Chart)', note: 'แท่งเทียน & AI วิเคราะห์' },
];

export function drTabForHash(hash) {
  if (!hash) return null;
  if (hash === '#dr-compare') return 'dr-bridge';
  return DR_VIEWS.find((v) => v.hash === hash)?.id ?? null;
}

export default function DrWorkspaceNav({ activeTab = 'decision', symbol = 'AAPL80', drCount = 0, onTabChange, onOpenStyleScanner }) {
  const actions = (<>
        <button type="button" className={styles.dockSecondaryBtn} onClick={onOpenStyleScanner}>
          <Radar size={14} />
          <span>สแกนตามสไตล์ (Swing / EOD) ↗</span>
        </button>
        <a
          href={buildReturnHref(`/research?symbol=${encodeURIComponent(symbol || 'NVDA80')}`, '/dr')}
          className={styles.dockSecondaryBtn}
        >
          <Sparkles size={14} />
          <span>Research &amp; Wall Street ({symbol || 'NVDA80'}) ↗</span>
        </a>
      </>);
  return (
    <section
      id="dr-workspace-navigation"
      className={styles.dockToolbar}
      style={{ '--dock-accent': '#f2be62', '--dock-rgb': '242, 190, 98' }}
      aria-label="พื้นที่ทำงาน DR หุ้นโลก"
    >
      <div className={styles.dockHead}>
        <div className={styles.dockTitleWrap}>
          <div className={styles.mascotFrame}>
            <img src="/nugaom-mascot.png" alt="โลโก้ Nugaom AI" width="42" height="42" />
          </div>
          <div className={styles.dockTitleMeta}>
            <h1>
              <span>🌐 DR Command Center · หุ้นโลกผ่านกระดานไทย</span>
              <span className={styles.scopePill}>ราคา DR และหุ้นอ้างอิง</span>
            </h1>
            <p>เทียบราคา DR บนกระดาน SET กับหุ้นแม่ตามเวลาข้อมูล หาแต้มต่อ Arbitrage และคำนวณไม้เริ่มต้น 1 หน่วย</p>
          </div>
        </div>
        <span className={styles.focusChip}>
          {symbol ? <InstrumentLogo asset={{ market: 'dr', symbol }} /> : null}
          <span className={styles.liveDot} />
          <span>กำลังดู DR:</span>
          <b>{symbol || 'AAPL80'}</b>
        </span>
      </div>

      <MobileDeskNav views={DR_VIEWS} primary={{decision:'เรดาร์ DR','dr-scanner':'สแกน DR',chart:'กราฟราคา'}} active={activeTab} onNavigate={onTabChange} actions={actions}/>
      <nav aria-label="เลือกเครื่องมือ DR หุ้นโลก" className={styles.dockGrid}>
        {DR_VIEWS.map((v) => {
          const isActive = activeTab === v.id;
          const hasTag = Boolean((v.id === 'dr-scanner' && drCount > 0) || v.badge);
          return (
            <a
              key={v.id}
              href={v.hash}
              aria-current={isActive ? 'location' : undefined}
              className={`${styles.dockCard} ${isActive ? styles.dockCardActive : ''} ${hasTag ? styles.dockCardWithTag : ''}`}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onTabChange?.(v.id);
              }}
            >
              <NavEmblem kind={v.emblem} size={30} />
              <span className={styles.dockText}>
                <b>{v.label}</b>
                <small>{v.note}</small>
              </span>
              {v.id === 'dr-scanner' && drCount > 0 ? (
                <span className={styles.dockTag}>{drCount}</span>
              ) : (
                v.badge && <span className={styles.dockTag}>{v.badge}</span>
              )}
            </a>
          );
        })}
      </nav>

      <div className={styles.dockActionRow}>{actions}</div>
    </section>
  );
}
