'use client';
import { Sparkles } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { NavEmblem } from '../layout/nav-emblems.jsx';
import { buildReturnHref } from '../layout/return-context.mjs';
import styles from '../layout/command-dock.module.css';

export const THAI_VIEWS = [
  { id: 'stage2', hash: '#section-auto-pick', emblem: 'screener', label: 'สแกน & โพยเด่น', note: 'SMC · Stage 2 · หมอเช็กหุ้น' },
  { id: 'heatmap', mobileLabel: 'ผังสีกลุ่มหุ้น', hash: '#section-heatmap', emblem: 'heatmap', label: 'Sector Heatmap', note: 'ผังโซน 8 กลุ่ม (Starter+)', badge: 'ZONE' },
  { id: 'playbook', hash: '/playbook?market=thai', isRoute: true, emblem: 'radar', label: 'ติดตามโพยจริง', note: 'แท่ง 15m สด & Copy LINE', badge: 'LIVE' },
  { id: 'results', mobileLabel: 'ผลงานย้อนหลัง', hash: '#section-results', emblem: 'results', label: 'Backtest & ผลงาน', note: 'สถิติ EOD & บันทึกจริง' },
  { id: 'chart', hash: '#chart-panel', emblem: 'chart', label: 'กราฟ & SMC', note: 'แท่งเทียน · OB/FVG · AI' },
];

export function thaiViewForHash(hash) {
  if (hash === '#section-overview') return 'stage2';
  if (hash === '#section-radar') return 'radar';
  if (hash === '#section-sizing') return 'sizing';
  if (hash === '#section-compare') return 'compare';
  if (hash === '#section-weekly') return 'weekly';
  return THAI_VIEWS.find((v) => !v.isRoute && v.hash === hash)?.id ?? 'stage2';
}

export default function ThaiWorkspaceNav({ view = 'stage2', symbol, onNavigate }) {
  return (
    <section
      id="thai-workspace-navigation"
      className={styles.dockToolbar}
      style={{ '--dock-accent': '#72dfb3', '--dock-rgb': '114, 223, 179' }}
      aria-label="พื้นที่ทำงานหุ้นไทย"
    >
      <div className={styles.dockHead}>
        <div className={styles.dockTitleWrap}>
          <div className={styles.mascotFrame}>
            <img src="/nugaom-mascot.png" alt="โลโก้ Nugaom AI" width="42" height="42" />
          </div>
          <div className={styles.dockTitleMeta}>
            <h1>
              <span>🇹🇭 Thai Command Center · หุ้นไทย SET100 + mai</span>
              <span className={styles.scopePill}>SL แคบ · TP1 1.5R</span>
            </h1>
            <p>สแกน SMC &amp; Stage 2 · ดูผังโซน Sector Heatmap · เปิดกราฟและ X-Ray พร้อม Copy ส่ง LINE ใน 1 คลิก</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <a
            href={buildReturnHref(`/research?symbol=${encodeURIComponent(symbol || 'PTT')}`, '/thai')}
            className={styles.dockSecondaryBtn}
          >
            <Sparkles size={14} />
            <span>Research &amp; AI ({symbol || 'PTT'}) ↗</span>
          </a>
          <span className={styles.focusChip}>
            {symbol ? <InstrumentLogo asset={{ market: 'thai', symbol }} /> : null}
            <span className={styles.liveDot} />
            <span>กำลังวิเคราะห์</span>
            <b>{symbol || 'PTT'}</b>
          </span>
        </div>
      </div>

      <nav aria-label="เลือกเครื่องมือหุ้นไทย" className={styles.dockGrid}>
        {THAI_VIEWS.map((v) => {
          const isActive = view === v.id;
          return (
            <a
              key={v.id}
              href={v.hash}
              aria-current={isActive ? 'location' : undefined}
              className={`${styles.dockCard} ${isActive ? styles.dockCardActive : ''} ${v.badge ? styles.dockCardWithTag : ''}`}
              onClick={(event) => {
                if (v.isRoute || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onNavigate?.(v.id);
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
