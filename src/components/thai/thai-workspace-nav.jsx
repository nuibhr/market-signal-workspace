'use client';
import { Sparkles, Radar } from 'lucide-react';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { NavEmblem } from '../layout/nav-emblems.jsx';
import { buildReturnHref } from '../layout/return-context.mjs';
import MobileDeskNav from '../layout/mobile-desk-nav.jsx';
import styles from '../layout/command-dock.module.css';

export const THAI_VIEWS = [
  { id: 'stage2', hash: '#section-auto-pick', emblem: 'screener', label: 'สแกน Stage 2', note: 'คัดหุ้นเด่น & หมอเช็กหุ้น' },
  { id: 'heatmap', hash: '#section-heatmap', emblem: 'heatmap', label: 'Sector Heatmap', note: 'ผังสี 8 กลุ่มอุตสาหกรรม', badge: 'NEW' },
  { id: 'radar', hash: '#section-radar', emblem: 'radar', label: 'เรดาร์สัญญาณสด', note: 'โพยเช้า 09:30 / เย็น 17:30' },
  { id: 'compare', hash: '#section-compare', emblem: 'compare', label: 'เทียบหุ้น & X-Ray', note: 'Peer Compare & ปันผล', badge: 'NEW' },
  { id: 'weekly', hash: '#section-weekly', emblem: 'weekly', label: 'สรุปสัปดาห์', note: 'Recap & หุ้นน่าจับตา', badge: 'NEW' },
  { id: 'sizing', hash: '#section-sizing', emblem: 'sizing', label: 'หนุ่มนักออม 2R', note: 'คำนวณไม้ 100 หุ้น & Tick' },
  { id: 'results', hash: '#section-results', emblem: 'results', label: 'Backtest & ผลงาน 2R', note: 'สถิติ EOD & บันทึกจริง' },
  { id: 'chart', hash: '#chart-panel', emblem: 'chart', label: 'กราฟเทคนิค', note: 'แท่งเทียน & AI วิเคราะห์' },
];

export function thaiViewForHash(hash) {
  if (hash === '#section-overview') return 'stage2';
  return THAI_VIEWS.find((v) => v.hash === hash)?.id ?? 'stage2';
}

export default function ThaiWorkspaceNav({ view = 'stage2', symbol, onNavigate, onOpenScanner }) {
  const actions = (<>
        <button type="button" className={styles.dockSecondaryBtn} onClick={onOpenScanner}>
          <Radar size={14} />
          <span>สแกนตามสไตล์ (Multi-Strategy) ↗</span>
        </button>
        <a
          href={buildReturnHref(`/research?symbol=${encodeURIComponent(symbol || 'PTT')}`, '/thai')}
          className={styles.dockSecondaryBtn}
        >
          <Sparkles size={14} />
          <span>Research &amp; AI ({symbol || 'PTT'}) ↗</span>
        </a>
      </>);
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
              <span className={styles.scopePill}>โพยเช้า 09:30 · การบ้านเย็น 17:30</span>
            </h1>
            <p>สแกนหุ้น Stage 2 ดูผังสีกลุ่มอุตสาหกรรม เทียบปันผลและวางแผนไม้ 100 หุ้นแบบหนุ่มนักออม</p>
          </div>
        </div>
        <span className={styles.focusChip}>
          {symbol ? <InstrumentLogo asset={{ market: 'thai', symbol }} /> : null}
          <span className={styles.liveDot} />
          <span>กำลังวิเคราะห์</span>
          <b>{symbol || 'PTT'}</b>
        </span>
      </div>

      <MobileDeskNav views={THAI_VIEWS} primary={{stage2:'สแกนหุ้น',radar:'เรดาร์',chart:'กราฟราคา'}} active={view} onNavigate={onNavigate} actions={actions}/>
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
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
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

      <div className={styles.dockActionRow}>{actions}</div>
    </section>
  );
}
