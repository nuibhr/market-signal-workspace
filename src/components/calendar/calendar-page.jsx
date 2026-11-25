'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ExternalLink, Globe, Newspaper, RefreshCw, Volume2 } from 'lucide-react';
import MarketNavigation from '../layout/market-navigation.jsx';
import ProToolsNav from '../layout/pro-tools-nav.jsx';
import MobileDock from '../layout/mobile-dock.jsx';
import SoundMonitorPill from '../monitor/sound-monitor-pill.jsx';
import { useMonitor } from '../monitor/monitor-provider.jsx';
import styles from './calendar-page.module.css';

const OFFICIAL_CALENDARS = [
  {
    title: '🇹🇭 ธปท. — กำหนดประชุม กนง. (ดอกเบี้ยไทย)',
    desc: 'ตารางประชุมคณะกรรมการนโยบายการเงิน (กนง.) และแถลงการณ์อย่างเป็นทางการ',
    href: 'https://www.bot.or.th/en/our-roles/monetary-policy/mpc-meeting.html',
    source: 'Bank of Thailand ↗',
  },
  {
    title: '🇺🇸 Federal Reserve — ปฏิทินประชุม FOMC',
    desc: 'กำหนดวันประชุมปรับดอกเบี้ยเฟด พร้อม Dot Plot และรายงานการประชุม',
    href: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
    source: 'Federal Reserve ↗',
  },
  {
    title: '🇺🇸 BLS — ตารางประกาศเงินเฟ้อ CPI & การจ้างงาน',
    desc: 'วันและเวลาประกาศตัวเลข CPI, PPI และ Nonfarm Payrolls ของสหรัฐฯ',
    href: 'https://www.bls.gov/schedule/',
    source: 'U.S. Bureau of Labor Statistics ↗',
  },
  {
    title: '🇹🇭 SET — ปฏิทินขึ้นเครื่องหมาย XD & ปันผลหุ้นไทย',
    desc: 'ตรวจสอบวันขึ้น XD, วันจ่ายปันผล และสิทธิประโยชน์หลักทรัพย์จากตลาดหลักทรัพย์ฯ',
    href: 'https://www.set.or.th/th/market/stock-calendar/x-calendar',
    source: 'SET Thailand ↗',
  },
];

function formatDateTime(value) {
  if (!value) return 'ไม่ระบุเวลา';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'ไม่ระบุเวลา';
  return d.toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }) + ' น.';
}

function formatIsoDay(value) {
  if (!value) return '—';
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('th-TH', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function CalendarPage() {
  const monitor = useMonitor();
  const [activeTab, setActiveTab] = useState('news'); // 'news' | 'macro'
  const [marketFilter, setMarketFilter] = useState('all'); // 'all' | 'thai' | 'us'
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);

  const [newsState, setNewsState] = useState({ status: 'loading', markets: [] });
  const [macroState, setMacroState] = useState({ status: 'loading', indicators: [], releases: [] });

  useEffect(() => {
    const controller = new AbortController();
    setNewsState(prev => ({ ...prev, status: 'loading' }));
    setMacroState(prev => ({ ...prev, status: 'loading' }));

    fetch('/api/news?alerts=1', { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!controller.signal.aborted) {
          setNewsState(data?.markets ? data : { status: 'unavailable', markets: [] });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setNewsState({ status: 'unavailable', markets: [] });
      });

    fetch('/api/macro', { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!controller.signal.aborted) {
          setMacroState(data && typeof data === 'object' ? data : { status: 'unavailable', indicators: [], releases: [] });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setMacroState({ status: 'unavailable', indicators: [], releases: [] });
      });

    return () => controller.abort();
  }, [revision]);

  const allArticles = useMemo(() => {
    const rows = [];
    for (const market of newsState.markets || []) {
      for (const article of market.articles || []) {
        rows.push({ ...article, marketId: market.id, marketLabel: market.label });
      }
    }
    return rows.sort((a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0));
  }, [newsState.markets]);

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allArticles.filter((item) => {
      if (marketFilter !== 'all' && item.marketId !== marketFilter) return false;
      if (q && !`${item.title} ${item.source} ${item.brief || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allArticles, marketFilter, query]);

  const macroReady = ['available', 'partial', 'stale'].includes(macroState.status);
  const thaiCount = allArticles.filter(a => a.marketId === 'thai').length;
  const usCount = allArticles.filter(a => a.marketId === 'us').length;

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <MarketNavigation current="calendar" />
        <ProToolsNav current="calendar" />

        <header className={styles.hero}>
          <div>
            <span className={styles.eyebrow}>
              <Globe size={12} /> MARKET NEWS &amp; MACRO CALENDAR
            </span>
            <h1>ข่าวตลาดหุ้น &amp; ปฏิทินเศรษฐกิจ</h1>
            <p>
              อ่านพาดหัวข่าวตลาดหุ้นไทยและตลาดโลกจากฟีดข่าวจริง พร้อมตัวเลขเศรษฐกิจมหภาคและปฏิทินประกาศตัวเลขสำคัญในหน้าเดียวแบบอ่านง่าย
            </p>
          </div>
          <div className={styles.heroActions}>
            <SoundMonitorPill />
            <button
              type="button"
              className={styles.refreshBtn}
              onClick={() => setRevision(v => v + 1)}
            >
              <RefreshCw size={14} className={newsState.status === 'loading' ? 'animate-spin' : ''} />
              <span>อัปเดตล่าสุด</span>
            </button>
          </div>
        </header>

        <div className={styles.tabBar}>
          <div className={styles.tabs} role="tablist" aria-label="เลือกดูข่าวหรือปฏิทินเศรษฐกิจ">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'news'}
              className={`${styles.tab} ${activeTab === 'news' ? styles.tabActive : ''}`}
              onClick={() => setActiveTab('news')}
            >
              <Newspaper size={16} />
              <span>ข่าวตลาดหุ้นล่าสุด</span>
              <span className={styles.tabBadge}>{allArticles.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'macro'}
              className={`${styles.tab} ${activeTab === 'macro' ? styles.tabActive : ''}`}
              onClick={() => setActiveTab('macro')}
            >
              <CalendarDays size={16} />
              <span>ปฏิทินเศรษฐกิจ &amp; ตัวเลขมหภาค</span>
              {macroState.releases?.length > 0 && (
                <span className={styles.tabBadge}>{macroState.releases.length}</span>
              )}
            </button>
          </div>
        </div>

        {activeTab === 'news' ? (
          <>
            <div className={styles.filterRow}>
              <div className={styles.pills} role="group" aria-label="กรองหมวดหมู่ข่าว">
                <button
                  type="button"
                  className={`${styles.pill} ${marketFilter === 'all' ? styles.pillActive : ''}`}
                  onClick={() => setMarketFilter('all')}
                >
                  ทั้งหมด ({allArticles.length})
                </button>
                <button
                  type="button"
                  className={`${styles.pill} ${marketFilter === 'thai' ? styles.pillActive : ''}`}
                  onClick={() => setMarketFilter('thai')}
                >
                  🇹🇭 หุ้นไทย ({thaiCount})
                </button>
                <button
                  type="button"
                  className={`${styles.pill} ${marketFilter === 'us' ? styles.pillActive : ''}`}
                  onClick={() => setMarketFilter('us')}
                >
                  🇺🇸 ตลาดโลก ({usCount})
                </button>
              </div>
              <input
                type="search"
                className={styles.searchInput}
                aria-label="ค้นหาหัวข้อข่าว"
                placeholder="ค้นหาคำสำคัญ เช่น SET, Fed, ทองคำ, NVDA…"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </div>

            {newsState.status === 'loading' && !allArticles.length ? (
              <div className={styles.stateBox} role="status">
                <strong>กำลังดึงข่าวตลาดหุ้นล่าสุด…</strong>
                <span>เชื่อมต่อฟีดข่าวหุ้นไทยและตลาดโลก</span>
              </div>
            ) : filteredArticles.length === 0 ? (
              <div className={styles.stateBox} role="status">
                <strong>ไม่พบข่าวที่ตรงกับตัวกรองในขณะนี้</strong>
                <span>ลองล้างคำค้นหา หรือกดปุ่ม &quot;อัปเดตล่าสุด&quot; ด้านบน</span>
              </div>
            ) : (
              <div className={styles.newsGrid}>
                {filteredArticles.slice(0, 30).map((item) => {
                  const hasThai = /[\u0E00-\u0E7F]/.test(item.title || '');
                  return (
                    <article key={item.id} className={styles.newsCard}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div className={styles.newsTop}>
                          <span className={`${styles.sourceBadge} ${item.marketId === 'thai' ? styles.sourceThai : ''}`}>
                            {item.marketId === 'thai' ? '🇹🇭' : '🇺🇸'} {item.source}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {item.breaking && <span className={styles.breakingBadge}>ด่วน</span>}
                            <span>{formatDateTime(item.publishedAt)}</span>
                          </div>
                        </div>
                        <h2 className={styles.newsTitle}>
                          <a href={item.url} target="_blank" rel="noopener noreferrer">
                            {item.title}
                          </a>
                        </h2>
                        {item.brief && <p className={styles.newsBrief}>{item.brief}</p>}
                      </div>

                      <div className={styles.newsFoot}>
                        <a href={item.url} target="_blank" rel="noopener noreferrer" className={styles.readLink}>
                          <span>อ่านข่าวต้นทาง</span>
                          <ExternalLink size={13} />
                        </a>
                        {hasThai && monitor && (
                          <button
                            type="button"
                            className={styles.speakBtn}
                            onClick={() => monitor.speak(`${item.source || 'ข่าวหุ้น'} รายงาน ${item.title}`)}
                          >
                            <Volume2 size={13} />
                            <span>ฟังข่าว</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            {macroReady && macroState.indicators?.length > 0 && (
              <section className={styles.sectionCard} aria-label="ตัวเลขเศรษฐกิจสหรัฐฯ ล่าสุดจาก FRED">
                <div className={styles.sectionHead}>
                  <h2>📊 ตัวเลขเศรษฐกิจมหภาคล่าสุด (FRED)</h2>
                  <small>Federal Reserve Bank of St. Louis · อัปเดต {formatDateTime(macroState.receivedAt)}</small>
                </div>
                <div className={styles.macroGrid}>
                  {macroState.indicators.map(ind => (
                    <a key={ind.id} href={ind.url} target="_blank" rel="noopener noreferrer" className={styles.macroCard}>
                      <span className={styles.macroLabel}>{ind.label}</span>
                      <strong className={styles.macroValue}>
                        {Number(ind.value).toLocaleString('en-US', { maximumFractionDigits: 2 })}{ind.suffix}
                      </strong>
                      <span className={styles.macroMeta}>ข้อมูล ณ {formatIsoDay(ind.observationDate)} · {ind.id} ↗</span>
                    </a>
                  ))}
                </div>
              </section>
            )}

            {macroReady && macroState.releases?.length > 0 && (
              <section className={styles.sectionCard} aria-label="กำหนดประกาศตัวเลขเศรษฐกิจ 45 วันข้างหน้า">
                <div className={styles.sectionHead}>
                  <h2>📅 กำหนดประกาศตัวเลขสำคัญ (45 วันข้างหน้า)</h2>
                  <small>วันประกาศตามปฏิทินสหรัฐฯ จาก FRED</small>
                </div>
                <div className={styles.releaseList}>
                  {macroState.releases.map(rel => (
                    <a key={rel.id} href={rel.url} target="_blank" rel="noopener noreferrer" className={styles.releaseRow}>
                      <div className={styles.releaseLeft}>
                        <span className={styles.releaseDate}>{formatIsoDay(rel.date)}</span>
                        <strong>{rel.label}</strong>
                      </div>
                      <span className={styles.readLink}>ดูรายละเอียด FRED ↗</span>
                    </a>
                  ))}
                </div>
              </section>
            )}

            <section className={styles.sectionCard} aria-label="ปฏิทินเศรษฐกิจจากหน่วยงานทางการ">
              <div className={styles.sectionHead}>
                <h2>🏛️ ปฏิทินเศรษฐกิจและประกาศทางการ (ลิงก์ตรงตรวจสอบได้)</h2>
                <small>
                  {macroReady
                    ? 'แหล่งอ้างอิงหลักสำหรับตรวจสอบเวลาประกาศจริงก่อนเข้าเทรด'
                    : 'เข้าดูตารางประชุม กนง., FOMC, CPI และวันขึ้น XD จากหน่วยงานทางการได้โดยตรง'}
                </small>
              </div>
              <div className={styles.officialGrid}>
                {OFFICIAL_CALENDARS.map(item => (
                  <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer" className={styles.officialLink}>
                    <strong>{item.title}</strong>
                    <span>{item.desc}</span>
                    <em>{item.source}</em>
                  </a>
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      <MobileDock />
    </div>
  );
}
