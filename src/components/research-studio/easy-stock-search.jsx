'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import styles from './research-studio.module.css';

const QUICK_PICKS = [
  { id: 'SET:ADVANC', symbol: 'ADVANC', tag: 'SET' },
  { id: 'SET:PTT', symbol: 'PTT', tag: 'SET' },
  { id: 'SET:DELTA', symbol: 'DELTA', tag: 'SET' },
  { id: 'SET:KBANK', symbol: 'KBANK', tag: 'SET' },
  { id: 'SET:CPALL', symbol: 'CPALL', tag: 'SET' },
  { id: 'SET:SCB', symbol: 'SCB', tag: 'SET' },
  { id: 'NYSEArca:VOO', symbol: 'VOO', tag: 'ETF' },
  { id: 'NASDAQ:QQQ', symbol: 'QQQ', tag: 'ETF' },
  { id: 'NASDAQ:NVDA', symbol: 'NVDA', tag: 'US' },
  { id: 'NASDAQ:AAPL', symbol: 'AAPL', tag: 'US' },
  { id: 'NASDAQ:MSFT', symbol: 'MSFT', tag: 'US' },
  { id: 'NASDAQ:TSLA', symbol: 'TSLA', tag: 'US' },
  { id: 'HKEX:0700', symbol: '0700.HK', tag: 'HK' },
];

function marketLabel(exchange, uiLang, assetType) {
  if (assetType === 'ETF') return 'ETF';
  const ex = String(exchange || '').toUpperCase();
  if (ex === 'SET' || ex === 'MAI') return uiLang === 'th' ? 'หุ้นไทย SET' : 'SET';
  if (ex === 'HKEX' || ex === 'HKG') return uiLang === 'th' ? 'ฮ่องกง HKEX' : 'HKEX';
  if (ex === 'TSE' || ex === 'JPX') return uiLang === 'th' ? 'ญี่ปุ่น TSE' : 'TSE';
  if (ex === 'NASDAQ' || ex === 'NYSE' || ex === 'NYSE ARCA' || ex === 'NMS' || ex === 'NYQ') {
    return uiLang === 'th' ? 'หุ้นสหรัฐฯ' : ex;
  }
  return ex || 'GLOBAL';
}

export default function EasyStockSearch({
  instruments,
  selectedId,
  selectedSymbol,
  onSelectLocal,
  onGlobalLookup,
  uiLang = 'th',
  loading = false,
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [remoteMatches, setRemoteMatches] = useState([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const boxRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    function onDocClick(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounced live global search when typing >= 2 chars
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setRemoteMatches([]);
      setSearchingRemote(false);
      return undefined;
    }
    let cancelled = false;
    setSearchingRemote(true);
    const timer = setTimeout(() => {
      fetch(`/api/research-studio?action=search&q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && Array.isArray(d?.results)) {
            setRemoteMatches(d.results);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSearchingRemote(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const cleanQ = query.trim().toUpperCase();

  const localMatches = useMemo(() => {
    if (!cleanQ) return instruments.slice(0, 8);
    return instruments
      .filter((inst) => {
        const hay = `${inst.symbol} ${inst.name} ${inst.nameTh || ''} ${inst.exchange} ${inst.sector}`.toUpperCase();
        return hay.includes(cleanQ);
      })
      .slice(0, 8);
  }, [instruments, cleanQ]);

  const mergedRemote = useMemo(() => {
    if (!cleanQ) return [];
    const seen = new Set(localMatches.map((m) => m.symbol.toUpperCase()));
    return remoteMatches
      .filter((r) => !seen.has(String(r.symbol || '').toUpperCase()))
      .slice(0, 6);
  }, [remoteMatches, localMatches, cleanQ]);

  function pickLocal(inst) {
    onSelectLocal(inst.id);
    setQuery('');
    setOpen(false);
  }

  function pickRemote(ticker) {
    onGlobalLookup(ticker);
    setQuery('');
    setOpen(false);
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!cleanQ) return;
    const exact = instruments.find(
      (i) => i.symbol.toUpperCase() === cleanQ || i.id.toUpperCase() === cleanQ
    );
    if (exact) {
      pickLocal(exact);
    } else if (mergedRemote.length > 0) {
      pickRemote(mergedRemote[0].querySymbol || cleanQ);
    } else {
      pickRemote(cleanQ);
    }
  }

  function handleQuickPick(chip) {
    const existing = instruments.find(
      (i) => i.id === chip.id || i.symbol.toUpperCase() === chip.symbol.toUpperCase()
    );
    if (existing) {
      onSelectLocal(existing.id);
    } else {
      onGlobalLookup(chip.symbol);
    }
  }

  const isExactTickerQuery = /^[A-Z0-9._:-]{1,16}$/.test(cleanQ);

  return (
    <section className={styles.heroSearchWrap} aria-label={uiLang === 'th' ? 'ค้นหาหุ้นวิเคราะห์' : 'Stock Search'}>
      <div className={styles.heroSearchRow}>
        <div ref={boxRef} className={styles.heroSearchBox}>
          <form onSubmit={handleSubmit} className={styles.heroSearchInputWrap}>
            <Search size={16} className={styles.heroSearchIcon} />
            <input
              type="text"
              className={styles.heroSearchInput}
              placeholder={
                uiLang === 'th'
                  ? 'ค้นหาหุ้น เช่น PTT, ADVANC, SCB, NVDA, AAPL...'
                  : 'Search stock e.g. PTT, ADVANC, NVDA, AAPL...'
              }
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false);
              }}
              aria-label={uiLang === 'th' ? 'พิมพ์ชื่อย่อหรือชื่อหุ้นเพื่อวิเคราะห์' : 'Search stock symbol'}
            />
            {query && (
              <button
                type="button"
                className={styles.heroSearchClear}
                onClick={() => setQuery('')}
                aria-label="ล้างคำค้นหา"
              >
                <X size={14} />
              </button>
            )}
            <button type="submit" className={styles.heroSearchSubmit} disabled={loading}>
              {uiLang === 'th' ? 'วิเคราะห์' : 'Analyze'}
            </button>
          </form>

          {open && (
            <div className={styles.heroSearchDropdown} role="listbox">
              <div className={styles.heroSearchGroupLabel}>
                <span>
                  {cleanQ
                    ? uiLang === 'th'
                      ? `ผลการค้นหา "${cleanQ}"`
                      : `Matches for "${cleanQ}"`
                    : uiLang === 'th'
                      ? 'หุ้นพร้อมข้อมูลสด — คลิกเลือกได้เลย'
                      : 'Live Stocks Ready — Click to Analyze'}
                </span>
                {searchingRemote && (
                  <span style={{ color: 'var(--rs-primary)' }}>
                    {uiLang === 'th' ? 'กำลังค้นหาตลาดโลก...' : 'Searching global...'}
                  </span>
                )}
              </div>

              {localMatches.map((inst) => {
                const isPos = (inst.quote?.changePct ?? 0) >= 0;
                const cur = inst.currency === 'THB' ? '฿' : inst.currency === 'USD' ? '$' : inst.currency === 'HKD' ? 'HK$' : '¥';
                return (
                  <button
                    key={inst.id}
                    type="button"
                    className={styles.heroSearchItem}
                    onClick={() => pickLocal(inst)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <strong style={{ fontSize: 13.5, color: 'var(--rs-text)' }}>{inst.symbol}</strong>
                      <span className={styles.exchangeBadge}>{marketLabel(inst.exchange, uiLang, inst.assetType)}</span>
                      <span style={{ fontSize: 12, color: 'var(--rs-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {uiLang === 'th' ? (inst.nameTh || inst.name) : inst.name}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <span className={styles.num} style={{ fontSize: 12.5, fontWeight: 700 }}>
                        {cur}{inst.quote?.price?.toLocaleString('en-US', { minimumFractionDigits: inst.priceDecimals ?? 2, maximumFractionDigits: inst.priceDecimals ?? 2 })}
                      </span>
                      <span className={`${isPos ? styles.watchChgPos : styles.watchChgNeg} ${styles.num}`}>
                        {isPos ? '+' : ''}{(inst.quote?.changePct ?? 0).toFixed(2)}%
                      </span>
                    </div>
                  </button>
                );
              })}

              {mergedRemote.length > 0 && (
                <>
                  <div className={styles.heroSearchGroupLabel} style={{ marginTop: 4 }}>
                    <span>{uiLang === 'th' ? 'หุ้นจากตลาดทั่วโลก (ดึงข้อมูลจริงทันที)' : 'Global Markets (Fetch Live)'}</span>
                  </div>
                  {mergedRemote.map((r) => (
                    <button
                      key={r.querySymbol}
                      type="button"
                      className={styles.heroSearchItem}
                      onClick={() => pickRemote(r.querySymbol)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <strong style={{ fontSize: 13.5, color: 'var(--rs-primary)' }}>{r.symbol}</strong>
                        <span className={styles.exchangeBadge}>{marketLabel(r.exchange, uiLang)}</span>
                        <span style={{ fontSize: 12, color: 'var(--rs-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.name}
                        </span>
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--rs-teal)', fontWeight: 600, flexShrink: 0 }}>
                        {uiLang === 'th' ? 'ดึงข้อมูลสด →' : 'Load Live →'}
                      </span>
                    </button>
                  ))}
                </>
              )}

              {cleanQ && isExactTickerQuery && (
                <button
                  type="button"
                  className={styles.heroSearchItem}
                  style={{ borderTop: '1px solid var(--rs-border)', marginTop: 4, borderRadius: 8 }}
                  onClick={() => pickRemote(cleanQ)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--rs-primary)', fontWeight: 700, fontSize: 12.5 }}>
                    <Sparkles size={13} />
                    {uiLang === 'th'
                      ? `ดึงข้อมูลสดของ "${cleanQ}" ทันที (รองรับหุ้นไทย SET, ETF, สหรัฐฯ, ฮ่องกง, ญี่ปุ่น)`
                      : `Fetch live data for "${cleanQ}" now (SET, ETF, US, HK, JP)`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 1-Click Quick-Pick Popular Stocks */}
        <div className={styles.quickPickRow} aria-label={uiLang === 'th' ? 'หุ้นยอดนิยมเลือกเร็ว' : 'Quick Pick Stocks'}>
          <span className={styles.quickPickLabel}>{uiLang === 'th' ? 'เลือกเร็ว:' : 'Quick:'}</span>
          {QUICK_PICKS.map((chip) => {
            const isActive =
              selectedId === chip.id ||
              String(selectedSymbol || '').toUpperCase() === chip.symbol.toUpperCase();
            return (
              <button
                key={chip.id}
                type="button"
                className={`${styles.quickPickChip} ${isActive ? styles.quickPickChipActive : ''}`}
                onClick={() => handleQuickPick(chip)}
              >
                <span>{chip.symbol}</span>
                <small style={{ fontSize: 9.5, opacity: 0.72 }}>{chip.tag}</small>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
