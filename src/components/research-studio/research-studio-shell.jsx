'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bot,
  Calculator,
  Database,
  FileText,
  GitCompareArrows,
  Languages,
  LayoutDashboard,
  ListFilter,
  Moon,
  Newspaper,
  PanelLeftOpen,
  PanelRightOpen,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { resolveStudioEntitlement } from '../../research-studio/feature-flags.mjs';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import { analyzeTechnicals } from '../../research-studio/quant-engine.mjs';
import { calculateResearchScore } from '../../research-studio/scoring-engine.mjs';
import { calculateValuation } from '../../research-studio/valuation-engine.mjs';
import { calculateTradingPlan } from '../../research-studio/trading-plan-engine.mjs';
import { generateResearchDraft } from '../../research-studio/paper-templates.mjs';
import { buildCopilotAnswer } from '../../research-studio/copilot-engine.mjs';

import MarketNavigation from '../layout/market-navigation.jsx';
import AmbientLiquidGlass from '../landing/ambient-liquid-glass.jsx';
import EasyStockSearch from './easy-stock-search.jsx';
import WatchlistPanel from './watchlist-panel.jsx';
import OverviewTab from './overview-tab.jsx';
import TechnicalChartTab from './technical-chart-tab.jsx';
import FinancialsTab from './financials-tab.jsx';
import ValuationTab from './valuation-tab.jsx';
import NewsEarningsTab from './news-earnings-tab.jsx';
import PeerComparisonTab from './peer-comparison-tab.jsx';
import TradingPlanTab from './trading-plan-tab.jsx';
import ResearchCopilotPanel from './research-copilot-panel.jsx';
import styles from './research-studio.module.css';

const STORAGE_PREFIX = 'nugaom_research_studio_v3';

const DEFAULT_KLINE_INDICATORS = {
  EMA: true,
  MA: false,
  BOLL: false,
  VOL: true,
  RSI: false,
  MACD: false,
  KDJ: false,
  SR: true,
  PLAN: true,
};

function defaultPlanForInstrument(inst) {
  const p = inst.quote.price;
  const dec = inst.priceDecimals ?? 2;
  return {
    direction: 'Long',
    strategy: 'Swing Trading',
    entry: Number(p.toFixed(dec)),
    stopLoss: Number((p * 0.94).toFixed(dec)),
    tp1: Number((p * 1.12).toFixed(dec)),
    tp2: Number((p * 1.2).toFixed(dec)),
    tp3: Number((p * 1.3).toFixed(dec)),
    portfolioSize: 500_000,
    riskPct: 1.5,
    feePct: 0.16,
    slippagePct: 0.1,
  };
}

export default function ResearchStudioShell() {
  const searchParams = useSearchParams();
  const urlSymbol = searchParams.get('symbol');

  // 100% REAL LIVE DATA STATE (no mock seed numbers)
  const [instrumentsMap, setInstrumentsMap] = useState({});
  const [loadingWatchlist, setLoadingWatchlist] = useState(true);
  const [selectedId, setSelectedId] = useState(() => (urlSymbol ? urlSymbol.trim().toUpperCase() : 'SET:ADVANC'));
  const [fxRates, setFxRates] = useState({ THB: 1, USD: 34.4, HKD: 4.42, JPY: 0.228 });
  const [liveBarsByKey, setLiveBarsByKey] = useState({});
  const [liveStatus, setLiveStatus] = useState({ loading: true, error: null, liveCount: 0 });

  const allInstruments = useMemo(() => Object.values(instrumentsMap), [instrumentsMap]);

  // Language, Theme & View State
  const [uiLang, setUiLang] = useState('th');
  const copy = useMemo(() => getStudioCopy(uiLang), [uiLang]);

  const [theme, setTheme] = useState('dark');
  const [currencyMode, setCurrencyMode] = useState('LOCAL');
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileView, setMobileView] = useState('overview');
  const [showMobileWatchlist, setShowMobileWatchlist] = useState(false);
  const [showSourcesModal, setShowSourcesModal] = useState(false);

  // Desktop 3-Panel Resizable Split State
  const [leftPct, setLeftPct] = useState(18);
  const [rightPct, setRightPct] = useState(31);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const draggingRef = useRef(null);
  const workspaceRef = useRef(null);

  // Watchlist & Analysis State
  const [favorites, setFavorites] = useState(['SET:ADVANC', 'SET:PTT', 'NASDAQ:NVDA', 'NASDAQ:MSFT']);
  const [watchlistIds] = useState(['SET:ADVANC', 'SET:PTT', 'SET:DELTA', 'SET:KBANK', 'NASDAQ:NVDA', 'NASDAQ:AAPL', 'NASDAQ:MSFT']);
  const [recentIds, setRecentIds] = useState([]);
  const [timeframe, setTimeframe] = useState('1D');
  const [indicators, setIndicators] = useState(DEFAULT_KLINE_INDICATORS);
  const [valModelById, setValModelById] = useState({});
  const [valInputsById, setValInputsById] = useState({});
  const [planById, setPlanById] = useState({});
  const [peerIds, setPeerIds] = useState(['NASDAQ:NVDA', 'NASDAQ:AAPL', 'NASDAQ:MSFT']);

  // Copilot, Paper Editor, Trained Custom Templates & Library
  const [copilotMode, setCopilotMode] = useState('paper');
  const [chatById, setChatById] = useState({});
  const [isStreaming, setIsStreaming] = useState(false);
  const [templateId, setTemplateId] = useState('full-equity');
  const [customTemplates, setCustomTemplates] = useState([]);
  const [paperById, setPaperById] = useState({});
  const [paperHistory, setPaperHistory] = useState({ past: [], future: [] });
  const [library, setLibrary] = useState([]);
  const [toast, setToast] = useState(null);

  const entitlement = useMemo(() => resolveStudioEntitlement('analyst', { previewAll: true }), []);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const instrument = useMemo(() => {
    if (instrumentsMap[selectedId]) return instrumentsMap[selectedId];
    const bySym = allInstruments.find((i) => i.symbol.toUpperCase() === selectedId.toUpperCase());
    return bySym || allInstruments[0] || null;
  }, [instrumentsMap, selectedId, allInstruments]);

  const loadLiveInstrument = useCallback(async (symbolOrId, tf, { silent = false } = {}) => {
    setLiveStatus((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetch(
        `/api/research-studio?symbol=${encodeURIComponent(symbolOrId)}&timeframe=${encodeURIComponent(tf)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.instrument) {
        throw new Error(data?.error || 'LIVE_DATA_UNAVAILABLE');
      }
      const inst = data.instrument;
      setInstrumentsMap((prev) => ({ ...prev, [inst.id]: inst }));
      setSelectedId(inst.id);
      setRecentIds((prev) => [inst.id, ...prev.filter((x) => x !== inst.id)].slice(0, 15));
      if (Array.isArray(data.bars)) {
        setLiveBarsByKey((prev) => ({ ...prev, [`${inst.id}:${tf}`]: { bars: data.bars, source: data.barsSource || 'live' } }));
      }
      if (data.fxRates) setFxRates(data.fxRates);
      setLiveStatus((prev) => ({ ...prev, loading: false, error: null }));
      if (!silent) {
        notify(`${uiLang === 'th' ? 'อัปเดตข้อมูลจริงแล้ว' : 'Live data synced'}: ${inst.symbol} (${inst.quote.price} ${inst.currency})`);
      }
      return inst;
    } catch (err) {
      setLiveStatus((prev) => ({ ...prev, loading: false, error: err?.message || 'FETCH_ERROR' }));
      if (!silent) {
        notify(uiLang === 'th' ? `ไม่สามารถดึงข้อมูลสดของ ${symbolOrId} ได้` : `Unable to fetch live data for ${symbolOrId}`);
      }
      return null;
    }
  }, [notify, uiLang]);

  // Fetch 30 real global stocks for Watchlist on mount
  useEffect(() => {
    let cancelled = false;
    setLoadingWatchlist(true);
    fetch('/api/research-studio?action=watchlist', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok) return;
        if (data.fxRates) setFxRates(data.fxRates);
        if (Array.isArray(data.items) && data.items.length) {
          setInstrumentsMap((prev) => {
            const next = { ...prev };
            for (const item of data.items) {
              // Keep full detailed financials if already loaded for that symbol
              next[item.id] = prev[item.id]?.dataProvenance
                ? { ...prev[item.id], quote: item.quote, marketStatus: item.marketStatus, updatedAt: item.updatedAt }
                : item;
            }
            return next;
          });
          setLiveStatus((prev) => ({ ...prev, liveCount: data.items.length }));
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoadingWatchlist(false); });
    return () => { cancelled = true; };
  }, []);

  // Load initial symbol full bundle on mount or URL change
  useEffect(() => {
    const initSym = urlSymbol ? urlSymbol.trim().toUpperCase() : 'SET:ADVANC';
    loadLiveInstrument(initSym, timeframe, { silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSymbol]);

  // Hydrate full live bundle whenever selected instrument or timeframe changes
  useEffect(() => {
    const key = `${selectedId}:${timeframe}`;
    if (liveBarsByKey[key] && instrumentsMap[selectedId]?.dataProvenance) {
      return;
    }
    loadLiveInstrument(selectedId, timeframe, { silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, timeframe]);

  // Persist user preferences, language, library & trained custom templates
  useEffect(() => {
    try {
      const savedLang = localStorage.getItem(`${STORAGE_PREFIX}:lang`);
      if (savedLang === 'en' || savedLang === 'th') setUiLang(savedLang);
      const savedLib = localStorage.getItem(`${STORAGE_PREFIX}:library`);
      if (savedLib) setLibrary(JSON.parse(savedLib));
      const savedFav = localStorage.getItem(`${STORAGE_PREFIX}:favorites`);
      if (savedFav) setFavorites(JSON.parse(savedFav));
      const savedTpls = localStorage.getItem(`${STORAGE_PREFIX}:customTemplates`);
      if (savedTpls) setCustomTemplates(JSON.parse(savedTpls));
    } catch {}
  }, []);

  useEffect(() => { try { localStorage.setItem(`${STORAGE_PREFIX}:lang`, uiLang); } catch {} }, [uiLang]);
  useEffect(() => { try { localStorage.setItem(`${STORAGE_PREFIX}:library`, JSON.stringify(library)); } catch {} }, [library]);
  useEffect(() => { try { localStorage.setItem(`${STORAGE_PREFIX}:favorites`, JSON.stringify(favorites)); } catch {} }, [favorites]);
  useEffect(() => { try { localStorage.setItem(`${STORAGE_PREFIX}:customTemplates`, JSON.stringify(customTemplates)); } catch {} }, [customTemplates]);

  // Desktop Panel Drag Resize
  useEffect(() => {
    function onMouseMove(e) {
      if (!draggingRef.current || !workspaceRef.current) return;
      const rect = workspaceRef.current.getBoundingClientRect();
      const xPct = ((e.clientX - rect.left) / rect.width) * 100;
      if (draggingRef.current === 'left') setLeftPct(Math.max(14, Math.min(28, xPct)));
      else if (draggingRef.current === 'right') setRightPct(Math.max(24, Math.min(44, 100 - xPct)));
    }
    function onMouseUp() { draggingRef.current = null; }
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const activeBarsPack = useMemo(() => {
    if (!instrument) return { bars: [], source: 'loading' };
    return liveBarsByKey[`${instrument.id}:${timeframe}`] || { bars: [], source: 'loading' };
  }, [instrument, timeframe, liveBarsByKey]);

  const technical = useMemo(
    () => (activeBarsPack.bars.length >= 30 ? analyzeTechnicals(activeBarsPack.bars, { timeframe, includeSmc: true }) : { ready: false }),
    [activeBarsPack.bars, timeframe]
  );

  const activeValModel = instrument ? (valModelById[instrument.id] || instrument.valuationDefaults?.recommendedModel || 'Forward P/E') : 'Forward P/E';
  const activeValInputs = useMemo(
    () => (instrument ? { ...(instrument.valuationDefaults || {}), ...(valInputsById[instrument.id] || {}) } : {}),
    [instrument, valInputsById]
  );

  const valuation = useMemo(
    () => (instrument ? calculateValuation(instrument, activeValModel, activeValInputs) : null),
    [instrument, activeValModel, activeValInputs]
  );

  const researchScore = useMemo(
    () => (instrument ? calculateResearchScore(instrument, technical, valuation) : null),
    [instrument, technical, valuation]
  );

  const activePlanInputs = useMemo(
    () => (instrument ? (planById[instrument.id] || defaultPlanForInstrument(instrument)) : null),
    [instrument, planById]
  );

  const tradingPlan = useMemo(
    () =>
      instrument && activePlanInputs
        ? calculateTradingPlan({
            ...activePlanInputs,
            boardLot: instrument.boardLot,
            shortable: instrument.shortable,
            currency: instrument.currency,
            fxToThb: fxRates[instrument.currency] ?? 1,
          })
        : { valid: false, warnings: [] },
    [activePlanInputs, instrument, fxRates]
  );

  const currentPaper = instrument ? (paperById[instrument.id] || null) : null;
  const currentChat = instrument ? (chatById[instrument.id] || []) : [];
  const paperSymbolSet = useMemo(
    () => new Set([...library.map((d) => d.symbol), ...Object.values(paperById).map((p) => p?.symbol).filter(Boolean)]),
    [library, paperById]
  );

  function resolveActiveCustomTemplate(tid = templateId) {
    if (!String(tid).startsWith('custom:')) return null;
    const cid = tid.slice(7);
    return customTemplates.find((c) => c.id === cid) || null;
  }

  function handleSelectInstrument(id) {
    setSelectedId(id);
    setPaperHistory({ past: [], future: [] });
    setShowMobileWatchlist(false);
  }

  async function handleGlobalLookup(rawTicker) {
    setShowMobileWatchlist(false);
    await loadLiveInstrument(rawTicker, timeframe, { silent: false });
  }

  const commitPaperUpdate = useCallback(
    (updater) => {
      if (!instrument) return;
      setPaperById((prev) => {
        const cur = prev[instrument.id];
        const next = typeof updater === 'function' ? updater(cur) : updater;
        if (cur) setPaperHistory((h) => ({ past: [...h.past.slice(-15), cur], future: [] }));
        return { ...prev, [instrument.id]: { ...next, updatedAt: new Date().toISOString() } };
      });
    },
    [instrument]
  );

  function ensurePaperExists(overrideCustomTpl = null) {
    if (currentPaper && !overrideCustomTpl) return currentPaper;
    const draft = generateResearchDraft({
      instrument,
      templateId,
      customTemplate: overrideCustomTpl || resolveActiveCustomTemplate(),
      language: uiLang,
      technical,
      score: researchScore,
      valuation,
      tradingPlan,
    });
    setPaperById((prev) => ({ ...prev, [instrument.id]: draft }));
    return draft;
  }

  function handleGenerateDraft(overrideCustomTpl = null) {
    if (!instrument) return;
    const draft = generateResearchDraft({
      instrument,
      templateId,
      customTemplate: overrideCustomTpl || resolveActiveCustomTemplate(),
      language: uiLang,
      technical,
      score: researchScore,
      valuation,
      tradingPlan,
    });
    commitPaperUpdate(draft);
    setCopilotMode('paper');
    setMobileView('paper');
    notify(uiLang === 'th' ? `สร้าง Draft บทวิเคราะห์ ${instrument.symbol} (${draft.templateLabel}) แล้ว` : `Generated Draft for ${instrument.symbol}`);
  }

  function handleSaveCustomTemplate(tpl) {
    setCustomTemplates((prev) => [tpl, ...prev]);
    setTemplateId(`custom:${tpl.id}`);
    handleGenerateDraft(tpl);
    notify(uiLang === 'th' ? `บันทึกเทมเพลตส่วนตัว "${tpl.name}" และสร้าง Draft ทดลองแล้ว` : `Saved custom template "${tpl.name}" & generated draft`);
  }

  function handleRefreshDraftVersion() {
    if (!instrument) return;
    const cur = ensurePaperExists();
    const fresh = generateResearchDraft({
      instrument,
      templateId: cur.templateId,
      customTemplate: resolveActiveCustomTemplate(cur.templateId),
      language: uiLang,
      technical,
      score: researchScore,
      valuation,
      tradingPlan,
    });
    const nextDoc = {
      ...fresh,
      id: cur.id,
      version: (cur.version || 1) + 1,
      versions: [
        ...(cur.versions || []),
        { version: cur.version || 1, updatedAt: cur.updatedAt, price: cur.headerMeta.currentPrice, fairValue: cur.headerMeta.fairValue },
      ],
    };
    commitPaperUpdate(nextDoc);
    notify(`Version v${nextDoc.version} ${uiLang === 'th' ? 'อัปเดตจากข้อมูลจริงล่าสุดแล้ว' : 'refreshed from live data'}`);
  }

  function appendBlockToPaper(block, successMsg) {
    if (!instrument) return;
    const base = ensurePaperExists();
    commitPaperUpdate({
      ...base,
      blocks: [...base.blocks, { id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, ...block }],
    });
    setCopilotMode('paper');
    setRightCollapsed(false);
    notify(successMsg);
  }

  function handleSaveDraft() {
    if (!currentPaper) return;
    setLibrary((prev) => {
      const idx = prev.findIndex((d) => d.id === currentPaper.id);
      if (idx >= 0) {
        const copyList = [...prev];
        copyList[idx] = { ...copyList[idx], ...currentPaper };
        return copyList;
      }
      return [{ ...currentPaper, favorite: false }, ...prev];
    });
    notify(uiLang === 'th' ? `บันทึก Draft "${currentPaper.symbol}" ลงคลังแล้ว` : `Saved "${currentPaper.symbol}" Draft`);
  }

  function handlePublishPaper() {
    if (!currentPaper) return;
    const published = { ...currentPaper, status: 'Published', publishedAt: new Date().toISOString() };
    commitPaperUpdate(published);
    setLibrary((prev) => {
      const idx = prev.findIndex((d) => d.id === published.id);
      if (idx >= 0) {
        const copyList = [...prev];
        copyList[idx] = { ...copyList[idx], ...published };
        return copyList;
      }
      return [{ ...published, favorite: false }, ...prev];
    });
    notify(uiLang === 'th' ? `เผยแพร่บทวิเคราะห์ ${published.symbol} แล้ว` : `Published ${published.symbol}`);
  }

  function handleAskCopilot(question) {
    if (!instrument) return;
    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: question };
    setChatById((prev) => ({ ...prev, [instrument.id]: [...(prev[instrument.id] || []), userMsg] }));
    setIsStreaming(true);
    setCopilotMode('ai');
    const peers = allInstruments.filter((i) => peerIds.includes(i.id));
    setTimeout(() => {
      const reply = buildCopilotAnswer(question, {
        instrument,
        timeframe,
        technical,
        score: researchScore,
        valuation,
        tradingPlan,
        peers,
      });
      setChatById((prev) => ({ ...prev, [instrument.id]: [...(prev[instrument.id] || []), reply] }));
      setIsStreaming(false);
    }, 200);
  }

  const CENTER_TABS = [
    { id: 'overview', label: copy.tabs.overview, icon: LayoutDashboard },
    { id: 'technical', label: copy.tabs.technical, icon: Activity },
    { id: 'financials', label: copy.tabs.financials, icon: BarChart3 },
    { id: 'valuation', label: copy.tabs.valuation, icon: Calculator },
    { id: 'news', label: copy.tabs.news, icon: Newspaper },
    { id: 'peers', label: copy.tabs.peers, icon: GitCompareArrows },
    { id: 'plan', label: copy.tabs.plan, icon: ShieldCheck },
  ];

  const rateToThb = instrument ? (fxRates[instrument.currency] ?? 1) : 1;
  const displayPrice = instrument ? (currencyMode === 'THB' ? instrument.quote.price * rateToThb : instrument.quote.price) : null;
  const displayCurSymbol =
    !instrument ? '' : currencyMode === 'THB' ? '฿' : instrument.currency === 'THB' ? '฿' : instrument.currency === 'USD' ? '$' : instrument.currency === 'HKD' ? 'HK$' : '¥';
  const isPositive = (instrument?.quote?.changePct ?? 0) >= 0;

  return (
    <div className={styles.studioRoot} data-studio-theme={theme}>
      <AmbientLiquidGlass isLight={theme === 'light'} />
      {/* Top Bar */}
      <header className={styles.topBar}>
        <div className={styles.topBarLeft}>
          <Link href="/" className={styles.brandMark}>
            <span className={styles.brandIcon}>N</span>
            <span className={styles.brandFull}>{copy.brandFull}</span>
          </Link>

          <span
            className={styles.mockBanner}
            style={{ background: 'var(--rs-positive-soft)', borderColor: 'rgba(83,214,170,0.35)', color: 'var(--rs-positive)' }}
          >
            ● {liveStatus.loading ? copy.loadingLive : `${copy.liveBadge}${liveStatus.liveCount ? ` · ${liveStatus.liveCount}+` : ''}`}
          </span>

          <button
            type="button"
            className={`${styles.btn} ${styles.mobileOnly}`}
            onClick={() => setShowMobileWatchlist(true)}
            aria-label="เปิดรายชื่อหุ้น"
          >
            <ListFilter size={14} /> {instrument?.symbol || '...'}
          </button>
        </div>

        <div className={styles.topBarRight}>
          {/* TH / EN Language Switcher */}
          <div className={styles.segmented} title="เปลี่ยนภาษา (TH / EN)">
            <Languages size={12} style={{ marginLeft: 5, marginRight: 2, color: 'var(--rs-text-subtle)' }} />
            <button type="button" className={`${styles.segItem} ${uiLang === 'th' ? styles.segItemActive : ''}`} onClick={() => setUiLang('th')} aria-label="ภาษาไทย">TH</button>
            <button type="button" className={`${styles.segItem} ${uiLang === 'en' ? styles.segItemActive : ''}`} onClick={() => setUiLang('en')} aria-label="English">EN</button>
          </div>

          {instrument && instrument.currency !== 'THB' && (
            <div className={styles.segmented} title="Currency Mode">
              <button type="button" className={`${styles.segItem} ${currencyMode === 'LOCAL' ? styles.segItemActive : ''}`} onClick={() => setCurrencyMode('LOCAL')}>{instrument.currency}</button>
              <button type="button" className={`${styles.segItem} ${currencyMode === 'THB' ? styles.segItemActive : ''}`} onClick={() => setCurrencyMode('THB')}>THB</button>
            </div>
          )}

          <button
            type="button"
            className={`${styles.btn} ${styles.desktopOnly}`}
            onClick={() => setShowSourcesModal(true)}
            title={copy.sourcesTitle}
          >
            <Database size={13} /> {copy.sourcesBtn}
          </button>

          <button
            type="button"
            className={`${styles.btn} ${styles.desktopOnly}`}
            disabled={liveStatus.loading || !instrument}
            onClick={() => instrument && loadLiveInstrument(instrument.id, timeframe, { silent: false })}
          >
            <RefreshCw size={13} /> {copy.refreshLive}
          </button>

          <Link href="/account" className={`${styles.btn} ${styles.desktopOnly}`} style={{ textDecoration: 'none' }}>
            {copy.nav.account}
          </Link>

          <button
            type="button"
            className={styles.btnIcon}
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title={theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            aria-label="สลับโหมดสี"
          >
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>
        </div>
      </header>

      {/* Native NUGAOM Platform Navigation Bar */}
      <div className={styles.platformNavWrap}>
        <MarketNavigation current="research" />
      </div>

      {/* Prominent Easy Stock Search & Quick-Pick Bar */}
      <EasyStockSearch
        instruments={allInstruments}
        selectedId={instrument?.id}
        selectedSymbol={instrument?.symbol}
        onSelectLocal={handleSelectInstrument}
        onGlobalLookup={handleGlobalLookup}
        uiLang={uiLang}
        loading={liveStatus.loading}
      />

      {/* Main 3-Panel Resizable Workspace */}
      <div ref={workspaceRef} className={styles.workspaceGrid}>
        {/* LEFT PANEL: Global Watchlist */}
        {leftCollapsed ? (
          <aside className={`${styles.collapsedRail} ${styles.desktopOnly}`}>
            <button type="button" className={styles.btnIcon} onClick={() => setLeftCollapsed(false)} title="Show Watchlist">
              <PanelLeftOpen size={15} />
            </button>
            <span className={styles.railLabel}>Watchlist</span>
          </aside>
        ) : (
          <aside className={`${styles.panelLeft} ${styles.desktopOnly}`} style={{ width: `${leftPct}%` }}>
            <WatchlistPanel
              instruments={allInstruments}
              loadingWatchlist={loadingWatchlist}
              selectedId={instrument?.id}
              onSelect={handleSelectInstrument}
              onGlobalLookup={handleGlobalLookup}
              fxRates={fxRates}
              favorites={favorites}
              onToggleFavorite={(id) =>
                setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
              }
              watchlistIds={watchlistIds}
              recentIds={recentIds}
              paperSymbolSet={paperSymbolSet}
              currencyMode={currencyMode}
              uiLang={uiLang}
              onCollapse={() => setLeftCollapsed(true)}
            />
          </aside>
        )}

        {!leftCollapsed && (
          <div className={`${styles.resizeHandle} ${styles.desktopOnly}`} onMouseDown={() => { draggingRef.current = 'left'; }} />
        )}

        {/* CENTER PANEL: Analysis Workspace */}
        <main className={styles.panelCenter}>
          {!instrument ? (
            <div className={styles.centerScroll}>
              <div className={styles.noticeBox} style={{ textAlign: 'center', padding: 18 }}>
                {liveStatus.error
                  ? `${uiLang === 'th' ? 'ไม่สามารถเชื่อมต่อข้อมูลตลาดสดได้ในขณะนี้' : 'Unable to reach live market feed'}: ${liveStatus.error}`
                  : copy.loadingLive}
              </div>
              <div className={styles.skeletonCard} />
              <div className={styles.skeletonCard} style={{ height: 220 }} />
            </div>
          ) : (
            <>
              <div className={styles.stockHeader}>
                <div className={styles.stockIdentity}>
                  <div style={{ minWidth: 0 }}>
                    <h1 className={styles.stockTitle}>
                      <span>{instrument.symbol}</span>
                      <span className={styles.exchangeBadge}>{instrument.exchange}</span>
                      <span className={styles.exchangeBadge}>{instrument.sector}</span>
                      <span className={`${styles.badge} ${instrument.marketStatus === 'OPEN' ? styles.badgeGreen : styles.badgeAmber}`}>
                        {instrument.marketStatus}
                      </span>
                    </h1>
                    <div className={styles.stockMetaLine}>
                      <span>{uiLang === 'th' ? (instrument.nameTh || instrument.name) : instrument.name}</span>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => setShowSourcesModal(true)}
                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--rs-primary)', fontSize: 11.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                      >
                        <Database size={11} /> {instrument.dataSource}
                      </button>
                      <span>·</span>
                      <span>{instrument.updatedAt.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                  </div>
                </div>

                <div className={styles.stockPriceBlock}>
                  <span className={`${styles.priceMain} ${styles.num}`}>
                    {displayCurSymbol}
                    {displayPrice?.toLocaleString('en-US', { minimumFractionDigits: instrument.priceDecimals ?? 2, maximumFractionDigits: instrument.priceDecimals ?? 2 })}
                  </span>
                  <span className={`${styles.priceChangeBadge} ${isPositive ? styles.posBg : styles.negBg} ${styles.num}`}>
                    {isPositive ? '+' : ''}{(instrument.quote.change ?? 0).toFixed(instrument.priceDecimals ?? 2)} ({isPositive ? '+' : ''}{(instrument.quote.changePct ?? 0).toFixed(2)}%)
                  </span>
                  {researchScore && (
                    <span className={`${styles.badge} ${styles.badgeBlue} ${styles.num}`} title={entitlement.previewNote || ''}>
                      Score {researchScore.overallScore}/100
                    </span>
                  )}
                </div>
              </div>

              <div className={styles.tabsBar} role="tablist" aria-label="Analysis Workspace Tabs">
                {CENTER_TABS.map((tab) => {
                  const IconComp = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`}
                      onClick={() => {
                        setActiveTab(tab.id);
                        if (tab.id === 'overview') setMobileView('overview');
                        else if (tab.id === 'technical') setMobileView('chart');
                        else if (tab.id === 'financials') setMobileView('financials');
                        else setMobileView('overview');
                      }}
                    >
                      <IconComp size={14} /> {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className={styles.centerScroll}>
                {(mobileView === 'paper' || mobileView === 'ai') ? (
                  <div className={styles.mobileInlinePanel}>
                    <ResearchCopilotPanel
                      instrument={instrument}
                      activeMode={mobileView === 'ai' ? 'ai' : copilotMode === 'library' ? 'library' : 'paper'}
                      onModeChange={(m) => {
                        setCopilotMode(m);
                        setMobileView(m === 'ai' ? 'ai' : 'paper');
                      }}
                      chatMessages={currentChat}
                      isStreaming={isStreaming}
                      onAskQuestion={handleAskCopilot}
                      onInsertAnswerToPaper={(msg) =>
                        appendBlockToPaper(
                          { type: 'section', heading: msg.title, body: `• ${msg.facts.join('\n• ')}\n\n${msg.interpretation.join('\n')}` },
                          uiLang === 'th' ? 'แทรกคำตอบ AI ลงบทวิเคราะห์แล้ว' : 'Inserted AI response into Paper'
                        )
                      }
                      paper={currentPaper}
                      templateId={templateId}
                      customTemplates={customTemplates}
                      onSaveCustomTemplate={handleSaveCustomTemplate}
                      onDeleteCustomTemplate={(cid) => setCustomTemplates((prev) => prev.filter((c) => c.id !== cid))}
                      language={uiLang}
                      onTemplateChange={setTemplateId}
                      onLanguageChange={setUiLang}
                      onGenerateDraft={() => handleGenerateDraft()}
                      onRefreshDraftVersion={handleRefreshDraftVersion}
                      onUpdatePaperTitle={(title) => commitPaperUpdate((cur) => ({ ...cur, title }))}
                      onUpdateBlock={(bid, patch) => commitPaperUpdate((cur) => ({ ...cur, blocks: cur.blocks.map((b) => (b.id === bid ? { ...b, ...patch } : b)) }))}
                      onAddBlock={(type) => appendBlockToPaper({ type, heading: type === 'callout' ? 'ข้อสังเกตสำคัญ' : type === 'citation' ? 'แหล่งอ้างอิง' : 'หัวข้อใหม่', body: '' }, 'Added block')}
                      onMoveBlock={(idx, delta) =>
                        commitPaperUpdate((cur) => {
                          const arr = [...cur.blocks];
                          const nextIdx = idx + delta;
                          if (nextIdx < 0 || nextIdx >= arr.length) return cur;
                          [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
                          return { ...cur, blocks: arr };
                        })
                      }
                      onDeleteBlock={(bid) => commitPaperUpdate((cur) => ({ ...cur, blocks: cur.blocks.filter((b) => b.id !== bid) }))}
                      onUndoPaper={() => {
                        if (!paperHistory.past.length) return;
                        const prevDoc = paperHistory.past[paperHistory.past.length - 1];
                        setPaperHistory((h) => ({ past: h.past.slice(0, -1), future: [currentPaper, ...h.future] }));
                        setPaperById((p) => ({ ...p, [instrument.id]: prevDoc }));
                      }}
                      onRedoPaper={() => {
                        if (!paperHistory.future.length) return;
                        const nextDoc = paperHistory.future[0];
                        setPaperHistory((h) => ({ past: [...h.past, currentPaper], future: h.future.slice(1) }));
                        setPaperById((p) => ({ ...p, [instrument.id]: nextDoc }));
                      }}
                      canUndo={paperHistory.past.length > 0}
                      canRedo={paperHistory.future.length > 0}
                      onSaveDraft={handleSaveDraft}
                      onPublishPaper={handlePublishPaper}
                      library={library}
                      onOpenFromLibrary={(doc) => {
                        setSelectedId(doc.instrumentId);
                        setPaperById((p) => ({ ...p, [doc.instrumentId]: doc }));
                        setCopilotMode('paper');
                      }}
                      onDuplicateFromLibrary={(doc) => setLibrary((prev) => [{ ...doc, id: `paper-${doc.symbol}-${Date.now()}`, title: `${doc.title} (Copy)`, status: 'Draft' }, ...prev])}
                      onArchiveFromLibrary={(docId) => setLibrary((prev) => prev.map((d) => (d.id === docId ? { ...d, status: 'Archived' } : d)))}
                      onToggleLibraryFavorite={(docId) => setLibrary((prev) => prev.map((d) => (d.id === docId ? { ...d, favorite: !d.favorite } : d)))}
                      allInstruments={allInstruments}
                      onNotify={notify}
                      isMobileMode
                    />
                  </div>
                ) : null}

                <div className={mobileView === 'paper' || mobileView === 'ai' ? styles.centerTabHiddenMobile : styles.centerTabContent}>
                  {activeTab === 'overview' && researchScore && (
                    <OverviewTab
                      instrument={instrument}
                      score={researchScore}
                      valuation={valuation}
                      currencyMode={currencyMode}
                      fxRates={fxRates}
                      uiLang={uiLang}
                      onOpenSources={() => setShowSourcesModal(true)}
                      onInsertScore={() =>
                        appendBlockToPaper(
                          {
                            type: 'score_snapshot',
                            heading: `NUGAOM Research Score — ${instrument.symbol}`,
                            body: `Score ${researchScore.overallScore}/100 (${researchScore.grade.label}) · Data Coverage ${researchScore.dataCoveragePct}%`,
                            snapshot: {
                              overallScore: researchScore.overallScore,
                              grade: researchScore.grade.label,
                              dataCoveragePct: researchScore.dataCoveragePct,
                              pillars: researchScore.pillars.map((p) => ({ label: p.label, score: p.score, weightPct: p.weightPct })),
                              capturedAt: new Date().toISOString(),
                            },
                          },
                          uiLang === 'th' ? 'แทรกคะแนน NUGAOM Score ลงบทวิเคราะห์แล้ว' : 'Inserted Score into Paper'
                        )
                      }
                      onInsertMetrics={() =>
                        appendBlockToPaper(
                          {
                            type: 'metrics_snapshot',
                            heading: `ตัวเลขการเงินสำคัญ — ${instrument.symbol}`,
                            body: `P/E ${instrument.metrics.pe ?? 'N/A'}x · Fwd P/E ${instrument.metrics.forwardPe ?? 'N/A'}x · ROE ${instrument.metrics.roe ?? 'N/A'}% · Div ${instrument.metrics.dividendYield ?? 'N/A'}%`,
                            snapshot: { capturedAt: new Date().toISOString(), currency: instrument.currency, price: instrument.quote.price, ...instrument.metrics },
                          },
                          uiLang === 'th' ? 'แทรกตัวเลขการเงินลงบทวิเคราะห์แล้ว' : 'Inserted Metrics into Paper'
                        )
                      }
                    />
                  )}

                  {activeTab === 'technical' && (
                    <TechnicalChartTab
                      instrument={instrument}
                      bars={activeBarsPack.bars}
                      barsSource={activeBarsPack.source}
                      timeframe={timeframe}
                      onTimeframeChange={setTimeframe}
                      indicators={indicators}
                      onToggleIndicator={(k) => setIndicators((prev) => ({ ...prev, [k]: !prev[k] }))}
                      technical={technical}
                      tradingPlan={tradingPlan}
                      theme={theme}
                      uiLang={uiLang}
                      onInsertChartToPaper={(snap) =>
                        appendBlockToPaper(
                          { type: 'chart_snapshot', heading: `KLineChart Snapshot — ${snap.symbol} (${snap.timeframe})`, body: snap.annotation, snapshot: snap },
                          uiLang === 'th' ? `แทรกภาพกราฟ KLineChart (${snap.symbol} ${snap.timeframe}) ลงบทวิเคราะห์แล้ว` : `Inserted KLineChart (${snap.symbol})`
                        )
                      }
                      onNotify={notify}
                    />
                  )}

                  {activeTab === 'financials' && (
                    <FinancialsTab
                      instrument={instrument}
                      currencyMode={currencyMode}
                      fxRates={fxRates}
                      uiLang={uiLang}
                      onInsertFinancials={() =>
                        appendBlockToPaper(
                          {
                            type: 'metrics_snapshot',
                            heading: `สรุปงบการเงิน (${instrument.financials.accountingStandard}) — ${instrument.symbol}`,
                            body: `รายได้โต ${instrument.metrics.revenueGrowth ?? 'N/A'}% · EPS โต ${instrument.metrics.epsGrowth ?? 'N/A'}% · ROE ${instrument.metrics.roe ?? 'N/A'}%`,
                            snapshot: { capturedAt: new Date().toISOString(), currency: instrument.currency, price: instrument.quote.price, ...instrument.metrics },
                          },
                          uiLang === 'th' ? 'แทรกข้อมูลการเงินลงบทวิเคราะห์แล้ว' : 'Inserted Financials into Paper'
                        )
                      }
                    />
                  )}

                  {activeTab === 'valuation' && valuation && (
                    <ValuationTab
                      instrument={instrument}
                      model={activeValModel}
                      inputs={activeValInputs}
                      result={valuation}
                      uiLang={uiLang}
                      onModelChange={(m) => setValModelById((prev) => ({ ...prev, [instrument.id]: m }))}
                      onInputChange={(k, v) => setValInputsById((prev) => ({ ...prev, [instrument.id]: { ...(prev[instrument.id] || {}), [k]: v } }))}
                      onResetDefaults={() => {
                        setValModelById((prev) => { const c = { ...prev }; delete c[instrument.id]; return c; });
                        setValInputsById((prev) => { const c = { ...prev }; delete c[instrument.id]; return c; });
                        notify(uiLang === 'th' ? 'รีเซ็ตสมมติฐาน Valuation แล้ว' : 'Reset valuation defaults');
                      }}
                      onInsertValuation={() =>
                        appendBlockToPaper(
                          {
                            type: 'valuation_snapshot',
                            heading: `Valuation Studio (${valuation.model}) — ${instrument.symbol}`,
                            body: `Fair Value ${valuation.fairValue} ${instrument.currency} (${valuation.upsidePct >= 0 ? '+' : ''}${valuation.upsidePct}%) · WACC ${valuation.inputs.wacc}%`,
                            snapshot: {
                              model: valuation.model,
                              currency: instrument.currency,
                              currentPrice: valuation.currentPrice,
                              bearCase: valuation.bearCase,
                              baseCase: valuation.baseCase,
                              bullCase: valuation.bullCase,
                              upsidePct: valuation.upsidePct,
                              marginOfSafetyPrice: valuation.marginOfSafetyPrice,
                              capturedAt: new Date().toISOString(),
                            },
                          },
                          uiLang === 'th' ? `แทรกผลประเมินมูลค่า (${valuation.model}) ลงบทวิเคราะห์แล้ว` : `Inserted ${valuation.model} Valuation`
                        )
                      }
                    />
                  )}

                  {activeTab === 'news' && <NewsEarningsTab instrument={instrument} uiLang={uiLang} />}

                  {activeTab === 'peers' && (
                    <PeerComparisonTab
                      allInstruments={allInstruments}
                      selectedInstrument={instrument}
                      peerIds={peerIds}
                      onPeerIdsChange={setPeerIds}
                      currencyMode={currencyMode}
                      fxRates={fxRates}
                      uiLang={uiLang}
                      onInsertComparison={(rows) =>
                        appendBlockToPaper(
                          {
                            type: 'section',
                            heading: `เปรียบเทียบคู่แข่ง (${rows.map((r) => r.inst.symbol).join(' vs ')})`,
                            body: rows.map((r) => `• ${r.inst.symbol} (${r.inst.exchange}): P/E ${r.inst.metrics?.pe ?? 'N/A'}x · Fwd P/E ${r.inst.metrics?.forwardPe ?? 'N/A'}x · ROE ${r.inst.metrics?.roe ?? 'N/A'}% · Score ${r.score.overallScore}/100`).join('\n'),
                          },
                          uiLang === 'th' ? 'แทรกตารางเทียบคู่แข่งลงบทวิเคราะห์แล้ว' : 'Inserted Peer Comparison'
                        )
                      }
                    />
                  )}

                  {activeTab === 'plan' && activePlanInputs && (
                    <TradingPlanTab
                      instrument={instrument}
                      bars={activeBarsPack.bars}
                      planInputs={activePlanInputs}
                      planResult={tradingPlan}
                      uiLang={uiLang}
                      onPlanInputChange={(k, v) =>
                        setPlanById((prev) => ({ ...prev, [instrument.id]: { ...(prev[instrument.id] || defaultPlanForInstrument(instrument)), [k]: v } }))
                      }
                      onApplyQuickRR={(mult) => {
                        const p = instrument.quote.price;
                        const dec = instrument.priceDecimals ?? 2;
                        const sl = Number((p * 0.95).toFixed(dec));
                        const risk = p - sl;
                        setPlanById((prev) => ({
                          ...prev,
                          [instrument.id]: {
                            ...(prev[instrument.id] || defaultPlanForInstrument(instrument)),
                            direction: 'Long',
                            entry: Number(p.toFixed(dec)),
                            stopLoss: sl,
                            tp1: Number((p + risk * (mult * 0.6)).toFixed(dec)),
                            tp2: Number((p + risk * mult).toFixed(dec)),
                            tp3: Number((p + risk * (mult * 1.4)).toFixed(dec)),
                          },
                        }));
                        notify(`ตั้งเป้า 1:${mult}R แล้ว`);
                      }}
                      onInsertPlanToPaper={() =>
                        appendBlockToPaper(
                          {
                            type: 'trading_plan_snapshot',
                            heading: `แผนเทรด (${tradingPlan.direction} · ${tradingPlan.strategy}) — ${instrument.symbol}`,
                            body: `Entry ${tradingPlan.entry} / SL ${tradingPlan.stopLoss} / TP1 ${tradingPlan.tp1} (1:${tradingPlan.rr1}) · Size ${tradingPlan.shares} · Risk ${tradingPlan.actualRiskPct}%`,
                            snapshot: {
                              direction: tradingPlan.direction,
                              strategy: tradingPlan.strategy,
                              currency: instrument.currency,
                              entry: tradingPlan.entry,
                              stopLoss: tradingPlan.stopLoss,
                              tp1: tradingPlan.tp1,
                              tp2: tradingPlan.tp2,
                              tp3: tradingPlan.tp3,
                              shares: tradingPlan.shares,
                              rr1: tradingPlan.rr1,
                              rr2: tradingPlan.rr2,
                              actualRiskPct: tradingPlan.actualRiskPct,
                              portfolioExposurePct: tradingPlan.portfolioExposurePct,
                              capturedAt: new Date().toISOString(),
                            },
                          },
                          uiLang === 'th' ? 'แทรกแผนเทรดลงบทวิเคราะห์แล้ว' : 'Inserted Trading Plan'
                        )
                      }
                    />
                  )}
                </div>
              </div>
            </>
          )}
        </main>

        {!rightCollapsed && (
          <div className={`${styles.resizeHandle} ${styles.desktopOnly}`} onMouseDown={() => { draggingRef.current = 'right'; }} />
        )}

        {/* RIGHT PANEL: Research Copilot & Paper Editor */}
        {rightCollapsed ? (
          <aside className={`${styles.collapsedRail} ${styles.collapsedRailRight} ${styles.desktopOnly}`}>
            <button type="button" className={styles.btnIcon} onClick={() => setRightCollapsed(false)} title="Show Copilot & Paper">
              <PanelRightOpen size={15} />
            </button>
            <span className={styles.railLabel}>Copilot & Paper</span>
          </aside>
        ) : (
          <aside className={`${styles.panelRight} ${styles.desktopOnly}`} style={{ width: `${rightPct}%` }}>
            {instrument ? (
              <ResearchCopilotPanel
                instrument={instrument}
                activeMode={copilotMode}
                onModeChange={setCopilotMode}
                chatMessages={currentChat}
                isStreaming={isStreaming}
                onAskQuestion={handleAskCopilot}
                onInsertAnswerToPaper={(msg) =>
                  appendBlockToPaper(
                    { type: 'section', heading: msg.title, body: `• ${msg.facts.join('\n• ')}\n\n${msg.interpretation.join('\n')}` },
                    uiLang === 'th' ? 'แทรกคำตอบ AI ลงบทวิเคราะห์แล้ว' : 'Inserted AI response'
                  )
                }
                paper={currentPaper}
                templateId={templateId}
                customTemplates={customTemplates}
                onSaveCustomTemplate={handleSaveCustomTemplate}
                onDeleteCustomTemplate={(cid) => setCustomTemplates((prev) => prev.filter((c) => c.id !== cid))}
                language={uiLang}
                onTemplateChange={setTemplateId}
                onLanguageChange={setUiLang}
                onGenerateDraft={() => handleGenerateDraft()}
                onRefreshDraftVersion={handleRefreshDraftVersion}
                onUpdatePaperTitle={(title) => commitPaperUpdate((cur) => ({ ...cur, title }))}
                onUpdateBlock={(bid, patch) => commitPaperUpdate((cur) => ({ ...cur, blocks: cur.blocks.map((b) => (b.id === bid ? { ...b, ...patch } : b)) }))}
                onAddBlock={(type) => appendBlockToPaper({ type, heading: type === 'callout' ? 'ข้อสังเกตสำคัญ' : type === 'citation' ? 'แหล่งอ้างอิง' : 'หัวข้อใหม่', body: '' }, 'Added block')}
                onMoveBlock={(idx, delta) =>
                  commitPaperUpdate((cur) => {
                    const arr = [...cur.blocks];
                    const nextIdx = idx + delta;
                    if (nextIdx < 0 || nextIdx >= arr.length) return cur;
                    [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
                    return { ...cur, blocks: arr };
                  })
                }
                onDeleteBlock={(bid) => commitPaperUpdate((cur) => ({ ...cur, blocks: cur.blocks.filter((b) => b.id !== bid) }))}
                onUndoPaper={() => {
                  if (!paperHistory.past.length) return;
                  const prevDoc = paperHistory.past[paperHistory.past.length - 1];
                  setPaperHistory((h) => ({ past: h.past.slice(0, -1), future: [currentPaper, ...h.future] }));
                  setPaperById((p) => ({ ...p, [instrument.id]: prevDoc }));
                }}
                onRedoPaper={() => {
                  if (!paperHistory.future.length) return;
                  const nextDoc = paperHistory.future[0];
                  setPaperHistory((h) => ({ past: [...h.past, currentPaper], future: h.future.slice(1) }));
                  setPaperById((p) => ({ ...p, [instrument.id]: nextDoc }));
                }}
                canUndo={paperHistory.past.length > 0}
                canRedo={paperHistory.future.length > 0}
                onSaveDraft={handleSaveDraft}
                onPublishPaper={handlePublishPaper}
                library={library}
                onOpenFromLibrary={(doc) => {
                  setSelectedId(doc.instrumentId);
                  setPaperById((p) => ({ ...p, [doc.instrumentId]: doc }));
                  setCopilotMode('paper');
                }}
                onDuplicateFromLibrary={(doc) => setLibrary((prev) => [{ ...doc, id: `paper-${doc.symbol}-${Date.now()}`, title: `${doc.title} (Copy)`, status: 'Draft' }, ...prev])}
                onArchiveFromLibrary={(docId) => setLibrary((prev) => prev.map((d) => (d.id === docId ? { ...d, status: 'Archived' } : d)))}
                onToggleLibraryFavorite={(docId) => setLibrary((prev) => prev.map((d) => (d.id === docId ? { ...d, favorite: !d.favorite } : d)))}
                allInstruments={allInstruments}
                onCollapse={() => setRightCollapsed(true)}
                onNotify={notify}
              />
            ) : (
              <div style={{ padding: 14, display: 'grid', gap: 10 }}>
                <div className={styles.skeletonCard} />
                <div className={styles.skeletonCard} />
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Dedicated Mobile Bottom Navigation */}
      <nav className={styles.mobileBottomNav} aria-label="แถบนำทางมือถือ Research Studio">
        {[
          { id: 'overview', label: copy.mobileNav.overview, icon: LayoutDashboard, tab: 'overview' },
          { id: 'chart', label: copy.mobileNav.chart, icon: Activity, tab: 'technical' },
          { id: 'financials', label: copy.mobileNav.financials, icon: BarChart3, tab: 'financials' },
          { id: 'paper', label: copy.mobileNav.paper, icon: FileText, tab: null },
          { id: 'ai', label: copy.mobileNav.ai, icon: Bot, tab: null },
        ].map((item) => {
          const IconComp = item.icon;
          const active = mobileView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`${styles.mobileNavBtn} ${active ? styles.mobileNavBtnActive : ''}`}
              onClick={() => {
                setMobileView(item.id);
                if (item.tab) setActiveTab(item.tab);
                if (item.id === 'paper') setCopilotMode('paper');
                if (item.id === 'ai') setCopilotMode('ai');
              }}
            >
              <IconComp size={19} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <button type="button" className={styles.mobileFab} onClick={() => handleGenerateDraft()}>
        <Sparkles size={15} /> {copy.generateResearch}
      </button>

      {/* Mobile Watchlist Bottom Sheet */}
      {showMobileWatchlist && (
        <div className={styles.sheetBackdrop} onClick={() => setShowMobileWatchlist(false)}>
          <div className={styles.sheetBody} style={{ height: '80dvh' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 10px 0' }}>
              <button type="button" className={styles.btnIcon} onClick={() => setShowMobileWatchlist(false)}><X size={15} /></button>
            </div>
            <WatchlistPanel
              instruments={allInstruments}
              loadingWatchlist={loadingWatchlist}
              selectedId={instrument?.id}
              onSelect={handleSelectInstrument}
              onGlobalLookup={handleGlobalLookup}
              fxRates={fxRates}
              favorites={favorites}
              onToggleFavorite={(id) =>
                setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
              }
              watchlistIds={watchlistIds}
              recentIds={recentIds}
              paperSymbolSet={paperSymbolSet}
              currencyMode={currencyMode}
              uiLang={uiLang}
              isMobileSheet
            />
          </div>
        </div>
      )}

      {/* Data Provenance / Sources Modal */}
      {showSourcesModal && instrument && (
        <div className={styles.modalBackdrop} onClick={() => setShowSourcesModal(false)}>
          <div className={styles.modalCard} style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}><Database size={14} color="var(--rs-primary)" /> {copy.sourcesTitle}</span>
              <button type="button" className={styles.btnIcon} onClick={() => setShowSourcesModal(false)}><X size={15} /></button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.noticeBox}>{copy.sourcesSubtitle}</div>
              <div style={{ display: 'grid', gap: 8 }}>
                {(instrument.dataProvenance?.sources || []).map((s, idx) => (
                  <div key={idx} className={styles.cardSurface} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--rs-text-subtle)' }}>{uiLang === 'th' ? s.category : s.categoryEn}</div>
                      <div style={{ fontSize: 12.5, fontWeight: 700 }}>{s.provider}</div>
                    </div>
                    <span className={styles.exchangeBadge}>{s.ticker}</span>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 11, color: 'var(--rs-text-subtle)' }}>
                {uiLang === 'th' ? 'เวลาดึงข้อมูลล่าสุด' : 'Last Synced'}: {instrument.updatedAt.replace('T', ' ').slice(0, 19)} UTC · {instrument.dataProvenance?.delayNotice}
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className={styles.toast} role="status">{toast}</div>}
    </div>
  );
}
