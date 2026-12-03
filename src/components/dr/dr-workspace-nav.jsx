'use client';
import { Sparkles } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { NavEmblem } from '../layout/nav-emblems.jsx';
import { buildReturnHref } from '../layout/return-context.mjs';
import styles from '../layout/command-dock.module.css';

export const DR_VIEWS = [
  { id: 'dr-scanner', mobileLabel: 'การ์ดสแกน DR80', hash: '#dr-scanner', emblem: 'decision', label: 'สแกน & การ์ด DR80', note: 'การ์ดเรดาร์ · สูตร SMC · โพยเด่น' },
  { id: 'heatmap', mobileLabel: 'ผังสีกลุ่ม DR', hash: '#dr-heatmap', emblem: 'heatmap', label: 'Global DR Heatmap', note: 'ผังโซนหุ้นโลก (Starter+)', badge: 'ZONE' },
  { id: 'playbook', mobileLabel: 'ติดตามโพยจริง', hash: '/playbook?market=dr', isRoute: true, emblem: 'radar', label: 'ติดตามโพยจริง', note: 'แท่ง 15m สด & Copy LINE', badge: 'LIVE' },
  { id: 'dr-bridge', mobileLabel: 'เทียบราคา DR กับหุ้นแม่', hash: '#dr-bridge', emblem: 'bridge', label: 'เทียบ DR ↔ หุ้นแม่', note: 'ราคาจริง SET vs Fair Value', badge: 'LIVE' },
  { id: 'workflow', mobileLabel: 'ผลงานย้อนหลัง', hash: '#section-results', emblem: 'results', label: 'Backtest & ผลงาน', note: 'ทดสอบ EOD & บันทึกจริง' },
  { id: 'chart', hash: '#chart-panel', emblem: 'chart', label: 'กราฟ & SMC', note: 'แท่งเทียน · OB/FVG · AI' },
];

export function drTabForHash(hash) {
  if (!hash) return null;
  if (hash === '#dr-compare') return 'dr-bridge';
  if (hash === '#dr-decision' || hash === '#dr-scanner') return 'dr-scanner';
  if (hash === '#dr-sizing') return 'sizing';
  if (hash === '#dr-weekly') return 'weekly';
  return DR_VIEWS.find((v) => !v.isRoute && v.hash === hash)?.id ?? null;
}

export default function DrWorkspaceNav({ activeTab = 'dr-scanner', symbol = 'AAPL80', onTabChange }) {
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
            <p>เทียบราคา DR บนกระดาน SET กับหุ้นแม่ หาแต้มต่อ Arbitrage และดูผังโซนหุ้นโลกได้ตั้งแต่ Starter</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <a
            href={buildReturnHref(`/research?symbol=${encodeURIComponent(symbol || 'NVDA80')}`, '/dr')}
            className={styles.dockSecondaryBtn}
          >
            <Sparkles size={14} />
            <span>Research &amp; Wall Street ({symbol || 'NVDA80'}) ↗</span>
          </a>
          <span className={styles.focusChip}>
            {symbol ? <InstrumentLogo asset={{ market: 'dr', symbol }} /> : null}
            <span className={styles.liveDot} />
            <span>กำลังดู DR:</span>
            <b>{symbol || 'AAPL80'}</b>
          </span>
        </div>
      </div>

      <nav aria-label="เลือกเครื่องมือ DR หุ้นโลก" className={styles.dockGrid}>
        {DR_VIEWS.map((v) => {
          const isActive = activeTab === v.id;
          return (
            <a
              key={v.id}
              href={v.hash}
              aria-current={isActive ? 'location' : undefined}
              className={`${styles.dockCard} ${isActive ? styles.dockCardActive : ''} ${v.badge ? styles.dockCardWithTag : ''}`}
              onClick={(event) => {
                if (v.isRoute || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onTabChange?.(v.id);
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
