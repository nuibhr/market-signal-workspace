'use client';

import { useMemo, useState } from 'react';
import {
  FileText,
  PanelLeftClose,
  Search,
  Star,
  X,
} from 'lucide-react';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import { Sparkline } from './svg-charts.jsx';
import styles from './research-studio.module.css';

const SIMPLE_TABS = [
  { id: 'ALL', labelTh: 'ทั้งหมด', labelEn: 'All' },
  { id: 'TH', labelTh: 'หุ้นไทย', labelEn: 'Thai' },
  { id: 'FOREIGN', labelTh: 'ต่างประเทศ', labelEn: 'Global' },
  { id: 'ETF', labelTh: 'ETF', labelEn: 'ETF' },
  { id: 'FAV', labelTh: '★ โปรด', labelEn: '★ Fav' },
];

export default function WatchlistPanel({
  instruments,
  loadingWatchlist = false,
  selectedId,
  onSelect,
  onGlobalLookup,
  fxRates,
  favorites,
  onToggleFavorite,
  paperSymbolSet,
  currencyMode,
  uiLang = 'th',
  onCollapse,
  isMobileSheet = false,
}) {
  const copy = getStudioCopy(uiLang);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return instruments.filter((inst) => {
      if (activeTab === 'FAV') {
        if (!favorites.includes(inst.id)) return false;
      } else if (activeTab === 'TH') {
        if (inst.marketGroup !== 'TH') return false;
      } else if (activeTab === 'ETF') {
        if (inst.assetType !== 'ETF' && inst.marketGroup !== 'ETF') return false;
      } else if (activeTab === 'FOREIGN') {
        if (inst.marketGroup !== 'US' && inst.marketGroup !== 'GLOBAL') return false;
      }
      if (q) {
        const hay = `${inst.symbol} ${inst.name} ${inst.nameTh || ''} ${inst.exchange}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [instruments, activeTab, query, favorites]);

  const cleanQuery = query.trim().toUpperCase();

  function handleSubmit(e) {
    e.preventDefault();
    if (!cleanQuery) return;
    const exact = instruments.find((i) => i.symbol.toUpperCase() === cleanQuery || i.id.toUpperCase() === cleanQuery);
    if (exact) {
      onSelect(exact.id);
    } else if (onGlobalLookup) {
      onGlobalLookup(cleanQuery);
      setQuery('');
    }
  }

  return (
    <>
      <div className={styles.panelHeader}>
        <span className={styles.panelTitle}>
          {uiLang === 'th' ? 'รายชื่อหุ้น' : 'Stocks'} ({filtered.length})
        </span>
        {!isMobileSheet && onCollapse && (
          <button type="button" className={styles.btnIcon} onClick={onCollapse} title="ซ่อนแถบรายชื่อหุ้น" aria-label="ซ่อนแถบรายชื่อหุ้น">
            <PanelLeftClose size={15} />
          </button>
        )}
      </div>

      <div className={styles.watchlistControls}>
        <form onSubmit={handleSubmit} className={styles.searchBox}>
          <Search size={13} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder={uiLang === 'th' ? 'กรองรายชื่อหุ้น...' : 'Filter list...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={uiLang === 'th' ? 'กรองรายชื่อหุ้น' : 'Filter stocks'}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              style={{ position: 'absolute', right: 7, background: 'none', border: 'none', color: 'var(--rs-text-subtle)', cursor: 'pointer', display: 'inline-flex', padding: 2 }}
              aria-label="ล้างตัวกรอง"
            >
              <X size={12} />
            </button>
          )}
        </form>

        <div className={styles.chipRow}>
          {SIMPLE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`${styles.chip} ${activeTab === t.id ? styles.chipActive : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {uiLang === 'th' ? t.labelTh : t.labelEn}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.watchlistScroll}>
        {loadingWatchlist && instruments.length === 0 ? (
          <div style={{ display: 'grid', gap: 6, padding: 4 }}>
            {[1, 2, 3, 4, 5, 6].map((n) => <div key={n} className={styles.skeletonCard} style={{ height: 48 }} />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className={styles.noticeBox} style={{ textAlign: 'center', margin: 6, display: 'grid', gap: 8 }}>
            <span>{copy.noMatch}</span>
            {cleanQuery && onGlobalLookup && (
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => {
                  onGlobalLookup(cleanQuery);
                  setQuery('');
                }}
              >
                {uiLang === 'th' ? `ดึงข้อมูลสด "${cleanQuery}"` : `Fetch Live "${cleanQuery}"`}
              </button>
            )}
          </div>
        ) : (
          filtered.map((inst) => {
            const active = inst.id === selectedId;
            const isFav = favorites.includes(inst.id);
            const isPos = (inst.quote?.changePct ?? 0) >= 0;
            const rateToThb = fxRates?.[inst.currency] ?? 1;
            const displayPrice = currencyMode === 'THB' ? inst.quote.price * rateToThb : inst.quote.price;
            const displayCur = currencyMode === 'THB' ? '฿' : inst.currency === 'THB' ? '฿' : inst.currency === 'USD' ? '$' : inst.currency === 'HKD' ? 'HK$' : '¥';
            const statusColor = inst.marketStatus === 'OPEN' ? '#53d6aa' : inst.marketStatus === 'PRE_MARKET' ? '#f2be62' : '#64748b';

            return (
              <div
                key={inst.id}
                role="button"
                tabIndex={0}
                className={`${styles.watchRow} ${active ? styles.watchRowActive : ''}`}
                onClick={() => onSelect(inst.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(inst.id);
                  }
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className={styles.watchSymbol}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(inst.id);
                      }}
                      aria-label={`Favorite ${inst.symbol}`}
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'inline-flex', color: isFav ? '#f2be62' : 'var(--rs-text-subtle)' }}
                    >
                      <Star size={12} fill={isFav ? '#f2be62' : 'none'} />
                    </button>
                    <span>{inst.symbol}</span>
                    <span className={styles.statusDot} style={{ background: statusColor }} title={inst.marketStatus} />
                    {(inst.hasResearchPaper || paperSymbolSet.has(inst.symbol)) && <FileText size={11} color="#53d6aa" title="มีบทวิเคราะห์แล้ว" />}
                  </div>
                  <div className={styles.watchSub}>
                    {inst.exchange} · {uiLang === 'th' ? (inst.nameTh || inst.name) : inst.name}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                  <div className={`${styles.watchPrice} ${styles.num}`}>
                    {displayCur}
                    {displayPrice?.toLocaleString('en-US', { minimumFractionDigits: inst.priceDecimals ?? 2, maximumFractionDigits: inst.priceDecimals ?? 2 })}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Sparkline data={inst.sparkline} positive={isPos} width={38} height={14} />
                    <span className={`${isPos ? styles.watchChgPos : styles.watchChgNeg} ${styles.num}`}>
                      {isPos ? '+' : ''}{(inst.quote?.changePct ?? 0).toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
