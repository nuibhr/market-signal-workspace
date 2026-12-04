'use client';
import { playbookHref } from '../../playbook/links.mjs';
import SentPlaybookBanner from '../playbook/sent-playbook-banner.jsx';
import AccessNotice from '../account/access-notice.jsx';
import { requiredAccess } from '../account/access-state.mjs';
import { lineLoginHref } from '../../membership/return-path.mjs';
import { useMemberFavorites } from './use-member-favorites.jsx';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {useRouter} from 'next/navigation';
import MarketNavigation from '../layout/market-navigation.jsx';
import {marketPage,marketHref,scanDeskHref} from '../../markets/market-pages.mjs';
import SignalDesk from '../signals/signal-desk.jsx';
import {NotificationBell, SoundControl} from '../monitor/monitor-provider.jsx';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { ArrowRight, BookOpen, Layers3, Maximize2, Menu, Newspaper, Radar, RotateCw, Sparkles, Waves, X } from 'lucide-react';
import { ALL_ASSETS, MARKET_ASSETS, MARKET_GROUPS, TFEX_SYMBOLS } from '../../markets/catalog.mjs';
import { formatQuotePrice } from '../../markets/quote-format.mjs';
import { analyzeCandles } from '../../analysis/technical.mjs';
import { analyzeSmc } from '../../analysis/smc.mjs';
import { loadChartCandles } from '../../market-data/chart-client.mjs';
import SymbolSearch from './symbol-search.jsx';
import UsAssetTabs from '../us/us-asset-tabs.jsx';
import AnalysisRail from './analysis-rail.jsx';
import LiveMarketWatch from './live-market-watch.jsx';
import ChartToolbox from './chart-toolbox.jsx';
import CandlestickChart from './candlestick-chart.jsx';
import AmbientLiquidGlass from '../landing/ambient-liquid-glass.jsx';
import { AmbientDepth, MarketScanner, MultiTimeframe, VolumePulse, NewsGuide, NewsFeedState } from './workspace-features.jsx';
import { WorkspaceSidebar, WatchlistModalPanel, FinancialCheck, LearningPanel, RoadmapPanel, CalendarPanel, DividendCalendarPanel } from './workspace-hub.jsx';
import {useAssistantSymbol} from '../assistant/assistant-provider.jsx';
import AutoPickBoard from '../signals/auto-pick-board.jsx';
import BacktestPerformanceHub from '../signals/backtest-performance-hub.jsx';
import DrStrategyRadar from '../dr/dr-strategy-radar.jsx';
import Link from 'next/link';
import ProToolsNav from '../layout/pro-tools-nav.jsx';
import { rememberMarketOrigin } from '../layout/return-context.mjs';
import ThaiScreenerDashboard from '../thai/thai-screener-dashboard.jsx';
import ThaiWorkspaceNav,{THAI_VIEWS,thaiViewForHash} from '../thai/thai-workspace-nav.jsx';
import thaiWorkspaceStyles from '../thai/thai-workspace.module.css';
import TfexTerminal from '../tfex/tfex-terminal.jsx';
import OwnerDataPreview from '../admin/owner-data-preview.jsx';
import UsStage2Desk from '../us/us-stage2-desk.jsx';
import UsWorkspaceNav, { US_VIEWS } from '../us/us-workspace-nav.jsx';
import DrWorkspaceNav, { DR_VIEWS, drTabForHash } from '../dr/dr-workspace-nav.jsx';
import MarketSectorHeatmap from '../market-command/market-sector-heatmap.jsx';
import MarketCompareLab from '../market-command/market-compare-lab.jsx';
import NugaomSizingLab from '../market-command/nugaom-sizing-lab.jsx';
import MarketXrayDrawer from '../market-command/market-xray-drawer.jsx';
import WeeklyWrapupHub from '../signals/weekly-wrapup-hub.jsx';

const DEFAULT_SYMBOLS = { thai: 'PTT', dr: 'AAPL80', tfex: TFEX_SYMBOLS[0] ?? 'S50', us: 'NVDA', forex: 'EUR/USD' };
const MARKETS = MARKET_GROUPS.map(group => ({
  ...group,
  ...(MARKET_ASSETS[group.id].find(item => item.symbol === DEFAULT_SYMBOLS[group.id]) ?? MARKET_ASSETS[group.id][0]),
}));
const TIMEFRAME_LABELS = { '15m': '15m', '1h': '1H', '4h': '4H', '1d': '1D' };
const TIMEFRAME_DESCRIPTIONS = { '15m': '15 นาที', '1h': '1 ชั่วโมง', '4h': '4 ชั่วโมง', '1d': '1 วัน' };
const FEATURE_ITEMS = [
  ['scanner', '◈', 'Market Scanner', 'คัดกรองสินทรัพย์และอ่านเหตุผล', 'SCAN'],
  ['multi-tf', '▦', 'Multi-TF', 'เทียบแนวโน้มหลายกรอบเวลา', 'ANALYZE'],
  ['volume', '◒', 'Volume Pulse', 'สำรวจแรงซื้อขายและปริมาณ', 'FLOW'],
  ['news', '◫', 'ข่าวตลาด', 'อ่านข่าวจากแหล่งข้อมูลจริง', 'SOURCE'],
  ['news-guide', '?', 'คู่มือข่าว', 'อ่านวิธีใช้ข่าวร่วมกับกราฟ', 'GUIDE'],
];
const FEATURE_ICONS = { scanner: Radar, 'multi-tf': Layers3, volume: Waves, news: Newspaper, 'news-guide': BookOpen };
const ANALYSIS_FEATURE_ITEMS = FEATURE_ITEMS.slice(0, 3);
const DEFAULT_INDICATORS = { smc: true, ema20: true, ema50: false, sma20: false, bollinger: false, donchian: false, vwap: false, volume: true, levels: true };
const displaySection = value => value === 'US_STOCKS' ? 'หุ้นสหรัฐฯ' : value === 'US_ETFS' ? 'ETF' : value;

const isStockDesk = market => ['thai','dr','us'].includes(market);
const MARKET_VIEW_LISTS = {thai:THAI_VIEWS,dr:DR_VIEWS,us:US_VIEWS};
const SCAN_VIEWS = {thai:'stage2',dr:'dr-scanner',us:'focus'};
const MOBILE_MARKET_IDS = ['thai','dr','us','tfex'];
const canUseMobileDesk = () => window.matchMedia('(max-width: 960px)').matches;
const defaultChartFrame = market => market === 'tfex' ? '1h' : '1d';

function formatLatestBar(series) {
  if (!series) return '—';
  if (series.timeframe === '1d' || !(series.dataAsOf || series.latestTime)) return series.latestDay ?? '—';
  const date = new Date(series.dataAsOf || series.latestTime);
  return Number.isNaN(date.valueOf()) ? '—' : date.toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function formatQuoteReceipt(value) {
  if (!value) return 'ไม่ทราบ';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? 'ไม่ทราบ' : date.toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function formatHistoryStart(bar, timeframe) {
  if (!bar) return '—';
  if (timeframe === '1d') return bar.time;
  return new Date(bar.time * 1000).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', year: 'numeric' });
}


function MarketSparkline({ bars }) {
  if (bars.length < 2) return null;
  const recent = bars.slice(-36).map(bar => bar.close);
  const lowest = Math.min(...recent);
  const span = Math.max(0.00001, Math.max(...recent) - lowest);
  const points = recent.map((price, index) => `${(index / Math.max(1, recent.length - 1)) * 560},${55 - ((price - lowest) / span) * 42}`).join(' ');
  return <svg className="hero-sparkline" viewBox="0 0 560 70" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#53d6aa" stopOpacity=".25" /><stop offset="1" stopColor="#53d6aa" stopOpacity="0" /></linearGradient></defs><polygon points={`0,70 ${points} 560,70`} fill="url(#spark-fill)" /><polyline points={points} fill="none" stroke="#70e3be" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

function displayNumber(value, digits = 2) {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';
}

export default function Workspace({marketId='thai',initialSymbol=null}) {
  const router=useRouter();
  const page=marketPage(marketId);
  const [activeMarket, setActiveMarket] = useState(marketId);
  const [activeNav, setActiveNav] = useState('overview');
  const [selectedAsset, setSelectedAsset] = useState(()=>MARKET_ASSETS[marketId]?.find(a=>a.symbol===initialSymbol)??null);
  const [selectedFrame, setTimeframe] = useState(() => defaultChartFrame(marketId));
  const [indicators, setIndicators] = useState(DEFAULT_INDICATORS);
  const [chartStyle, setChartStyle] = useState('candles');
  const [chartRange, setChartRange] = useState('recent');
  const [liveSeries, setLiveSeries] = useState(null);
  const [liveState, setLiveState] = useState('idle');
  const [liveError, setLiveError] = useState('');
  const [chartLoadMs, setChartLoadMs] = useState(null);
  const [pivotContext, setPivotContext] = useState(null);
  const [planContext, setPlanContext] = useState(null);
  const [planContextState, setPlanContextState] = useState('idle');
  const [aiState, setAiState] = useState('idle');
  const [aiResult, setAiResult] = useState(null);
  const [aiScanNonce, setAiScanNonce] = useState(0);
  const [aiScanning, setAiScanning] = useState(false);
  const [aiScanStepText, setAiScanStepText] = useState('');
  const [chartMarketContext, setChartMarketContext] = useState(null);
  const [chartContextState, setChartContextState] = useState('idle');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [favoriteNotice,setFavoriteNotice]=useState('');
  const [favoritesOpenRequest,setFavoritesOpenRequest]=useState(0);
  const [popup, setPopup] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resultsRequest,setResultsRequest]=useState(0);
  const [thaiView,setThaiView]=useState(initialSymbol?'chart':'stage2');
  const [usTab, setUsTab] = useState('focus');
  const [drTab, setDrTab] = useState(initialSymbol ? 'chart' : 'dr-scanner');
  const lastDrContentTabRef = useRef('dr-scanner');
  const lastThaiContentViewRef = useRef('stage2');
  const lastUsContentTabRef = useRef('focus');
  const [drRows, setDrRows] = useState([]);
  const [thaiRows, setThaiRows] = useState([]);
  const [thaiXrayRow, setThaiXrayRow] = useState(null);
  const [thaiCompareSymbols, setThaiCompareSymbols] = useState(['DELTA', 'ADVANC', 'TRUE', 'HANA']);
  const [thaiSizingPreset, setThaiSizingPreset] = useState(null);
  const [tfexTab, setTfexTab] = useState('intelligence');
  const [tfexLiveReady, setTfexLiveReady] = useState(false);
  const modalRef = useRef(null);
  const popupTriggerRef = useRef(null);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [symbolCategory, setSymbolCategory] = useState(marketId);
  const [rights, setRights] = useState(null);
  const [memberAccount, setMemberAccount] = useState(null);
  const [accountReady,setAccountReady]=useState(false);
  const [ownerPreview,setOwnerPreview]=useState(false);
  const timeframe = ownerPreview ? '1d' : selectedFrame;
  useEffect(()=>{const c=new AbortController();fetch('/api/owner-preview/status',{cache:'no-store',signal:c.signal}).then(r=>r.json()).then(v=>{if(!c.signal.aborted)setOwnerPreview(v.active===true);}).catch(()=>{});return()=>c.abort();},[]);
  const {favorites,favoritesByMarket,toggleFavorite}=useMemberFavorites({ready:accountReady,memberId:memberAccount?.id,marketId,onNotice:setFavoriteNotice});
  const [accountConfigured, setAccountConfigured] = useState(false);
  const [marketQuote, setMarketQuote] = useState(null);
  const [quoteState, setQuoteState] = useState('idle');
  const [liveChartQuote, setLiveChartQuote] = useState(null);
  const [autoRefreshQuote, setAutoRefreshQuote] = useState(true);
  const [quoteUpdatedAt, setQuoteUpdatedAt] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem('nugaom-theme', 'dark');
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', 'dark');
        document.documentElement.classList.remove('theme-light-glass');
        if (document.body) {
          document.body.setAttribute('data-theme', 'dark');
          document.body.classList.remove('theme-light-glass');
        }
      }
    } catch {}
  }, []);

  const market = MARKETS.find(item => item.id === activeMarket) ?? MARKETS[0];
  const asset = selectedAsset ?? market;
  useAssistantSymbol(asset.symbol);
  const chartIndicators = useMemo(() => asset.id === 'forex' ? { ...indicators, volume: false, vwap: false } : indicators, [asset.id, indicators]);
  const hasSettradeConnection = asset.feed === 'settrade-daily';
  const hasFmpConnection = asset.feed === 'fmp-quote';
  const hasTfexConnection = asset.feed === 'tfex-quote';
  const hasQuoteConnection = hasFmpConnection || hasTfexConnection;
  const hasCandleConnection = hasSettradeConnection || hasTfexConnection || asset.id === 'us' || asset.id === 'forex';
  const quarterChart = isStockDesk(asset.id) && timeframe === '15m';
  const chartOpen = {thai:thaiView,dr:drTab,us:usTab}[marketId] === 'chart';
  const hasRealQuote = !quarterChart && hasQuoteConnection && quoteState === 'available' && marketQuote?.instrumentId === asset.instrumentId;
  const hasRealBars = hasCandleConnection && liveState === 'available' && liveSeries?.instrumentId === asset.instrumentId && liveSeries?.timeframe === timeframe && (liveSeries?.bars?.length ?? 0) > 0;
  const liveQuoteMatch = !ownerPreview && liveChartQuote?.instrumentId === asset.instrumentId && Number.isFinite(liveChartQuote.price) && liveChartQuote.price > 0 ? liveChartQuote : null;
  const barChangePercent = hasRealBars && liveSeries.bars.length >= 2 && liveSeries.bars.at(-2)?.close > 0
    ? ((liveSeries.bars.at(-1).close - liveSeries.bars.at(-2).close) / liveSeries.bars.at(-2).close) * 100
    : null;
  const displayedPrice = liveQuoteMatch
    ? formatQuotePrice(liveQuoteMatch.price, asset)
    : hasSettradeConnection
      ? hasRealBars ? displayNumber(liveSeries.quote?.price ?? liveSeries.bars.at(-1).close) : '—'
      : hasQuoteConnection ? hasRealQuote ? formatQuotePrice(marketQuote.price, asset) : hasRealBars ? formatQuotePrice(liveSeries.bars.at(-1).close, asset) : '—'
      : hasRealBars ? formatQuotePrice(liveSeries.bars.at(-1).close, asset) : '—';
  const resolvedChangePercent = liveQuoteMatch && typeof liveQuoteMatch.changePercent === 'number'
    ? liveQuoteMatch.changePercent
    : hasSettradeConnection
      ? (typeof liveSeries?.quote?.changePercent === 'number' ? liveSeries.quote.changePercent : barChangePercent)
      : hasQuoteConnection && hasRealQuote && typeof marketQuote?.changePercent === 'number'
        ? marketQuote.changePercent
        : barChangePercent;
  const displayedChange = typeof resolvedChangePercent === 'number' && Number.isFinite(resolvedChangePercent)
    ? `${resolvedChangePercent >= 0 ? '+' : ''}${displayNumber(resolvedChangePercent)}%`
    : '—';
  const displayBars = useMemo(() => {
    if (!hasRealBars) return null;
    if (!liveQuoteMatch || !liveSeries.bars.length) return liveSeries.bars;
    const bars = liveSeries.bars;
    const last = bars[bars.length - 1];
    if (!last || last.close === liveQuoteMatch.price) return bars;
    const patchedLast = {
      ...last,
      close: liveQuoteMatch.price,
      high: Math.max(last.high, liveQuoteMatch.price),
      low: Math.min(last.low, liveQuoteMatch.price),
    };
    return [...bars.slice(0, -1), patchedLast];
  }, [hasRealBars, liveSeries, liveQuoteMatch]);
  const latestBar = hasRealBars ? liveSeries.bars.at(-1) : null;
  const latestBarLabel = hasRealBars ? formatLatestBar(liveSeries) : '—';
  const displayedQuote = hasRealQuote ? marketQuote : hasSettradeConnection && hasRealBars && typeof liveSeries.quote?.price === 'number' ? liveSeries.quote : null;
  const quoteTimeLabel = displayedQuote
    ? displayedQuote.observedAt ? formatLatestBar({ timeframe: '15m', latestTime: displayedQuote.observedAt })
      : `ไม่ทราบ · รับ ${formatQuoteReceipt(displayedQuote.receivedAt)}`
    : latestBarLabel;
  const quoteStatusLabel = displayedQuote
    ? displayedQuote.observedAt ? hasRealQuote && marketQuote.freshness === 'recent' ? 'มีเวลา source · ตามรอบล่าสุด' : 'มีเวลา source · ตรวจเวลา quote' : 'เวลา source ไม่ระบุ · ตรวจแท่งล่าสุด'
    : TIMEFRAME_LABELS[timeframe];
  const sparkBars = displayBars ?? [];
  const analysis = useMemo(() => {
    if(!hasRealBars)return null;
    const value=analyzeCandles(liveSeries.bars,timeframe==='1d'?liveSeries.quote?.price:null,TIMEFRAME_DESCRIPTIONS[timeframe],{timeframe,dailyBars:timeframe==='1d'?liveSeries.bars:pivotContext?.instrumentId===asset.instrumentId?pivotContext.bars:[]});
    return value&&['thai','dr','us'].includes(asset.id)?{...value,levels:{...value.levels,rrPlan:null}}:value;
  },[hasRealBars,liveSeries,timeframe,pivotContext,asset.instrumentId,asset.id]);
  const smcAnalysis = useMemo(() => hasRealBars ? analyzeSmc(liveSeries.bars) : null, [hasRealBars, liveSeries]);
  const tradePlan = ['thai','dr','us'].includes(asset.id)?null:planContext?.instrumentId === asset.instrumentId ? planContext.plan : null;
  const currentAnalysis = Boolean(analysis) && liveSeries?.freshness === 'recent' && !liveSeries?.chartOnly;
  const currentAiResult = currentAnalysis && aiResult?.symbol === asset.symbol && aiResult.timeframe === timeframe && aiResult.latestDay === liveSeries?.latestDay && aiResult.latestTime === (liveSeries?.latestTime ?? null) ? aiResult : null;
  const favoriteAssets = useMemo(()=>MARKET_ASSETS[marketId].filter(item=>favorites.includes(item.symbol)),[marketId,favorites]);
  const searchResults = useMemo(()=>ALL_ASSETS.filter(item => (symbolCategory === 'all' || item.id === symbolCategory || item.sectionId===symbolCategory)
    && (!symbolQuery.trim() || `${item.symbol} ${item.name} ${item.sectionId}`.toLowerCase().includes(symbolQuery.trim().toLowerCase()))),[symbolCategory,symbolQuery]);
  const sourceLabel = hasRealBars ? String(liveSeries.source || '').replace(/webull\s*(openapi|production|live)?/gi, 'Nugaom Live').trim() : hasCandleConnection ? liveState === 'loading' ? `กำลังเชื่อม ${hasSettradeConnection ? 'Settrade' : hasTfexConnection ? 'TFEX Open API' : asset.id === 'forex' ? 'Yahoo History' : 'Nugaom Live Engine'}` : 'ฟีดแท่งราคาไม่พร้อม' : hasQuoteConnection ? hasRealQuote ? String(marketQuote.source || '').replace(/webull\s*(openapi|production|live)?/gi, 'Nugaom Live').trim() : quoteState === 'loading' ? 'กำลังอ่านราคา' : 'ฟีดราคาไม่พร้อม' : 'ยังไม่เชื่อมฟีด';
  const authReturn = `/${marketId}?symbol=${encodeURIComponent(asset.symbol)}`;
  const loginHref = !rights?.authenticated && accountConfigured ? lineLoginHref(authReturn) : '/account';
  const marketLocked = accountReady && !ownerPreview && !memberAccount?.admin && !memberAccount?.brokerStaff
    && ['us', 'tfex', 'forex'].includes(marketId) && Array.isArray(rights?.markets) && !rights.markets.includes(marketId);
  const marketAccess = !rights?.authenticated ? 'line' : rights.planId === 'starter' ? 'vip' : 'member';
  useEffect(() => {
    if (!accountReady) return;
    const hash = window.location.hash;
    if (hash !== '#thai-scan-results' && hash !== '#scan-desk') return;
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [accountReady, marketId]);
  const chartAccess = requiredAccess(liveError, rights?.authenticated);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/membership', { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(async payload => {
        if (controller.signal.aborted) return;
        let finalPayload = payload;
        if (payload?.demoEnabled && !payload?.rights?.authenticated) {
          try {
            const demoRes = await fetch('/api/auth/demo', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ role: 'pro' }),
              signal: controller.signal,
            });
            if (demoRes.ok) {
              const refreshed = await fetch('/api/membership', { cache: 'no-store', signal: controller.signal });
              if (refreshed.ok) {
                finalPayload = await refreshed.json();
                setReloadNonce(v => v + 1);
              }
            }
          } catch {}
        }
        if (!controller.signal.aborted) {
          setRights(finalPayload?.rights ?? null);
          setMemberAccount(finalPayload?.account ?? null);
          setAccountConfigured(Boolean(finalPayload?.configured));
          setAccountReady(Boolean(finalPayload));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    rememberMarketOrigin(marketId);
  }, [marketId]);

  function chooseThaiView(view,{history=true,scroll=true}={}){
    const target=THAI_VIEWS.find(item=>item.id===view)??THAI_VIEWS[0];
    if(target.id!=='chart')lastThaiContentViewRef.current=target.id;
    setThaiView(target.id);setActiveNav(target.id==='chart'?'chart':target.id==='results'?'results':'overview');setPopup(null);
    if(target.id==='results')setResultsRequest(v=>v+1);
    if(history&&window.location.hash!==target.hash)window.history.pushState(null,'',target.hash);
    if(!scroll)return;
    if(target.id==='chart')scrollToChart();
    else requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const mobile = canUseMobileDesk();
      const anchor = mobile ? target.id==='stage2' && history ? 'thai-scan-results' : 'scan-desk' : 'thai-workspace-navigation';
      const section = document.getElementById(anchor) ?? document.getElementById('scan-desk');
      section?.scrollIntoView({behavior:'smooth',block:'start'});
    }));
  }
  useEffect(()=>{
    if(marketId!=='thai')return;
    const sync=()=>chooseThaiView(!window.location.hash&&initialSymbol?'chart':thaiViewForHash(window.location.hash),{history:false,scroll:Boolean(window.location.hash) && window.location.hash !== '#thai-scan-results'});
    sync();window.addEventListener('hashchange',sync);window.addEventListener('popstate',sync);
    return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync);};
  },[marketId,initialSymbol]);

  function chooseUsTab(tab, { history = true } = {}) {
    const valid = ['focus', 'heatmap', 'smartmoney', 'compare', 'screener', 'sizing', 'weekly', 'chart'];
    const target = valid.includes(tab) ? tab : 'focus';
    if (target !== 'chart') lastUsContentTabRef.current = target;
    setUsTab(target);
    if (history && typeof window !== 'undefined') {
      const nextUrl = new URL(window.location.href);
      if (target === 'focus') nextUrl.searchParams.delete('tab');
      else nextUrl.searchParams.set('tab', target);
      nextUrl.hash = US_VIEWS.find(view=>view.id===target)?.hash || '';
      if (nextUrl.href !== window.location.href) window.history.pushState(null, '', nextUrl);
    }
  }
  useEffect(() => {
    if (marketId !== 'us') return;
    const syncUs = () => {
      const hashTab = US_VIEWS.find(view=>view.hash===window.location.hash)?.id;
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      chooseUsTab(tabParam || hashTab || (initialSymbol ? 'chart' : canUseMobileDesk() ? SCAN_VIEWS.us : 'focus'), { history: false });
    };
    syncUs();
    window.addEventListener('popstate', syncUs);
    window.addEventListener('hashchange',syncUs);
    return () => {window.removeEventListener('popstate', syncUs);window.removeEventListener('hashchange',syncUs);};
  }, [marketId, initialSymbol]);

  function chooseDrTab(tab, { history = true, scroll = true } = {}) {
    const valid = ['decision', 'heatmap', 'dr-bridge', 'dr-scanner', 'weekly', 'sizing', 'workflow', 'chart', 'all-scans', 'picks-ledger'];
    const target = valid.includes(tab) ? tab : 'decision';
    if (target !== 'chart') lastDrContentTabRef.current = target;
    setDrTab(target);
    if (history && typeof window !== 'undefined') {
      const nextUrl = new URL(window.location.href);
      if (target === 'decision') nextUrl.searchParams.delete('tab');
      else nextUrl.searchParams.set('tab', target);
      nextUrl.hash = DR_VIEWS.find(view=>view.id===target)?.hash || '';
      if (nextUrl.href !== window.location.href) window.history.pushState(null, '', nextUrl);
    }
    if (!scroll) return;
    if (target === 'chart') {
      scrollToChart();
    } else if (target === 'workflow') {
      requestAnimationFrame(() => document.getElementById('section-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } else {
      requestAnimationFrame(() => document.getElementById(canUseMobileDesk()?'scan-desk':'dr-workspace-navigation')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }
  useEffect(() => {
    if (marketId !== 'dr') return;
    const syncDr = () => {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      const hashTab = drTabForHash(window.location.hash);
      const explicitTarget = Boolean(tabParam || hashTab);
      chooseDrTab(tabParam || hashTab || (initialSymbol ? 'chart' : canUseMobileDesk() ? SCAN_VIEWS.dr : 'decision'), {
        history: false,
        scroll: explicitTarget && window.location.hash !== '#scan-desk',
      });
    };
    syncDr();
    window.addEventListener('popstate', syncDr);
    window.addEventListener('hashchange', syncDr);
    return () => {
      window.removeEventListener('popstate', syncDr);
      window.removeEventListener('hashchange', syncDr);
    };
  }, [marketId, initialSymbol]);

  function chooseMobileView(view) {
    setPopup(null);
    if (marketId==='thai') {
      chooseThaiView(view);
    } else if (marketId==='dr') {
      chooseDrTab(view);
    } else {
      chooseUsTab(view);
      requestAnimationFrame(() => document.getElementById('scan-desk')?.scrollIntoView({behavior:'smooth',block:'start'}));
    }
  }

  const stockDesk = isStockDesk(marketId);
  const marketPicker = stockDesk || marketId==='tfex';
  const marketView = stockDesk ? {thai:thaiView,dr:drTab,us:usTab}[marketId] : activeNav;
  const scanView = stockDesk ? SCAN_VIEWS[marketId] : marketPicker ? 'overview' : undefined;

  function navigateTo(id) {
    const originPath = ['thai', 'dr', 'us', 'tfex'].includes(marketId) ? `/${marketId}` : '/thai';
    const fromSuffix = `from=${encodeURIComponent(originPath)}`;
    if (id === 'account' || id === 'membership') { window.location.href = `/account?${fromSuffix}`; return; }
    if (id === 'risk' || id === 'financial') {
      if (marketId === 'thai') { setPopup(null); chooseThaiView('sizing'); return; }
      if (marketId === 'dr') { setPopup(null); chooseDrTab('sizing'); return; }
      if (marketId === 'us') { setPopup(null); chooseUsTab('sizing'); return; }
      if (marketId === 'tfex') { setPopup(null); setTfexTab('sizing'); document.getElementById('section-overview')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      window.location.href = `/risk?market=${marketId}&${fromSuffix}`; return;
    }
    if (id === 'research') { window.location.href = `/research?symbol=${encodeURIComponent(asset.symbol)}&${fromSuffix}`; return; }
    if (id === 'calendar-page' || id === 'calendar') { window.location.href = `/calendar?${fromSuffix}`; return; }
    if (id === 'backtest') { window.location.href = `/backtest?market=${['thai','dr','us'].includes(marketId)?marketId:'thai'}&${fromSuffix}`; return; }
    if (id === 'portfolio' || id === 'open-account') {
      window.location.href = `/open-account?${fromSuffix}`;
      return;
    }
    setActiveNav(id);
    if (id === 'search') { setPopup('search'); return; }
    if (id === 'scan-results' && marketPicker) {
      if (stockDesk) chooseMobileView(scanView);
      else {
        setActiveNav('overview');
        setPopup(null);
        document.getElementById('scan-desk')?.scrollIntoView({behavior:'smooth',block:'start'});
      }
      return;
    }
    if (id === 'saved-stocks' && marketPicker) { setPopup('watchlist'); return; }
    if (id === 'watchlist' || id === 'favorites') {
      setFavoritesOpenRequest(value => value + 1);
      const watchEl = document.querySelector('#section-watchlist');
      if (watchEl) {
        setPopup(null);
        watchEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        setPopup('watchlist');
      }
      return;
    }
    if (id === 'chart') {
      setPopup(null);
      if (marketId === 'thai') { chooseThaiView('chart'); return; }
      if (marketId === 'dr') { chooseDrTab('chart'); return; }
      if (marketId === 'us') { chooseUsTab('chart'); scrollToChart(); return; }
      if (marketId === 'tfex') {
        setTfexTab('intelligence');
        setTimeout(() => document.getElementById('tfex-chart')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
        return;
      }
      setPopup('chart');
      return;
    }
    if (id === 'overview') {
      setPopup(null);
      if (marketId === 'thai') { chooseThaiView('stage2'); return; }
      if (marketId === 'dr') { chooseDrTab('decision'); return; }
      if (marketId === 'us') {
        chooseUsTab('focus');
        requestAnimationFrame(() => document.getElementById('us-workspace-navigation')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        return;
      }
      if (marketId === 'tfex') {
        setTfexTab('intelligence');
        document.querySelector('#section-overview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      document.querySelector('#section-overview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (id === 'scanner' || id === 'analysis-tools' || id === 'daily' || id === 'autopick' || id === 'signals') {
      if (marketId === 'tfex') {
        setPopup(null);
        setTfexTab('intelligence');
        document.querySelector('#section-overview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      setPopup('scanner');
      return;
    }
    if (id === 'results') {
      if (marketId === 'thai') { setPopup(null); chooseThaiView('results'); return; }
      if (marketId === 'dr') { setPopup(null); setResultsRequest(v => v + 1); chooseDrTab('workflow'); return; }
      if (marketId === 'tfex') {
        setPopup(null);
        setTfexTab('intelligence');
        setTimeout(() => document.getElementById('tfex-backtest')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
        return;
      }
      setPopup('results');
      return;
    }
    if (id === 'news') { setPopup('news'); return; }
    if (id === 'dividends') { setPopup('dividends'); return; }
    if (id === 'learn') { setPopup('learn'); return; }
    if (id === 'roadmap') { setPopup('roadmap'); return; }
    setPopup(id);
  }

  const effectiveActiveNav = useMemo(() => {
    if (popup) return popup;
    if (marketId === 'dr') {
      if (drTab === 'chart') return 'chart';
      if (drTab === 'sizing') return 'risk';
      if (drTab === 'workflow') return 'results';
      if (drTab === 'decision') return 'overview';
      if (drTab === 'dr-scanner') return 'scanner';
      return '';
    }
    if (marketId === 'us') {
      if (usTab === 'chart') return 'chart';
      if (usTab === 'sizing') return 'risk';
      if (usTab === 'focus') return 'overview';
      if (usTab === 'screener') return 'scanner';
      return '';
    }
    if (marketId === 'thai') {
      if (thaiView === 'chart') return 'chart';
      if (thaiView === 'sizing') return 'risk';
      if (thaiView === 'results') return 'results';
      if (thaiView === 'stage2') return 'overview';
      return '';
    }
    return activeNav;
  }, [popup, marketId, drTab, usTab, thaiView, activeNav]);

  function scrollToChart() {
    setTimeout(() => {
      const el = document.getElementById('chart-panel') || document.querySelector('.chart-panel');
      if (el) {
        const stickyNav=document.querySelector('.ng-pro-suite-nav');
        const navBottom=stickyNav?(parseFloat(window.getComputedStyle(stickyNav).top)||0)+stickyNav.getBoundingClientRect().height:0;
        const offset=Math.max(document.querySelector('.topbar')?.getBoundingClientRect().height||0,navBottom,marketId==='thai'?(document.getElementById('thai-workspace-navigation')?.getBoundingClientRect().height||0):0)+16;
        const y = el.getBoundingClientRect().top + window.pageYOffset - offset;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    }, 120);
  }

  function selectAsset(item, frame) {
    if (!item) return;
    if (typeof item === 'string') {
      const resolved = ALL_ASSETS.find(a => a.symbol === item && a.id === marketId) ?? ALL_ASSETS.find(a => a.symbol === item);
      if (resolved) return selectAsset(resolved, frame);
      return;
    }
    const targetMarket = item.id || (item.market ? String(item.market).toLowerCase() : marketId);
    if (targetMarket !== marketId) {
      router.push(`${marketHref(targetMarket, item.symbol)}#chart-panel`);
      return;
    }
    const fullAsset = ALL_ASSETS.find(a => a.symbol === item.symbol && a.id === targetMarket) ?? { ...item, id: targetMarket };
    setActiveMarket(fullAsset.id);
    setSelectedAsset(fullAsset);
    setTimeframe(frame || defaultChartFrame(fullAsset.id));
    setPopup(null);
    const selectionUrl=new URL(window.location.href);
    selectionUrl.searchParams.set('symbol',fullAsset.symbol);
    window.history.replaceState(null,'',selectionUrl);
    if(marketId==='thai')chooseThaiView('chart');
    else if(marketId==='dr')chooseDrTab('chart');
    else if(marketId==='us'){chooseUsTab('chart');scrollToChart();}
    else scrollToChart();
  }

  function selectFrame(frame) {
    setTimeframe(asset.id==='us'&&!['15m','1d'].includes(frame) || asset.id==='forex'&&frame==='4h' ? '1d' : frame);
    setPopup(null);
    if(marketId==='thai')chooseThaiView('chart');
    else if(marketId==='dr')chooseDrTab('chart');
    else if(marketId==='us'){chooseUsTab('chart');scrollToChart();}
    else scrollToChart();
  }

  function selectLedgerSymbol(symbol,market) {
    const item = ALL_ASSETS.find(candidate => candidate.symbol === symbol&&(!market||candidate.id===market));
    if (item) selectAsset(item);
  }

  useEffect(() => {
    if (initialSymbol || (typeof window !== 'undefined' && window.location.hash.includes('chart'))) {
      scrollToChart();
    }
    const selected=MARKET_ASSETS[marketId]?.find(item=>item.symbol===initialSymbol);
    if(selected){setSelectedAsset(selected);setActiveMarket(marketId);setTimeframe(defaultChartFrame(marketId));}
  }, [initialSymbol,marketId]);

  useEffect(() => {
    setLiveSeries(null);
    setLiveError('');
    setChartLoadMs(null);
    if (marketId === 'tfex' || !hasCandleConnection || (quarterChart && (!chartOpen || marketLocked))) { setLiveState('idle'); return; }
    const controller = new AbortController();
    setLiveState('loading');
    let loaded = false, pending = false, lastSlot = -1, timer;
    const interval = ['15m', '1h'].includes(timeframe) ? 5 * 60_000 : 15 * 60_000;
    const slot = () => Math.floor((Date.now() - 45_000) / interval);
    async function loadCandles() {
      if (pending || controller.signal.aborted) return;
      lastSlot = slot();
      pending = true;
      const startedAt = performance.now();
      try {
        const payload = await loadChartCandles(asset, timeframe, { signal: controller.signal, ownerPreview });
        if (!controller.signal.aborted) {
          loaded = true; setLiveSeries(payload); setLiveState('available'); setLiveError('');
          setChartLoadMs(Math.round(performance.now() - startedAt));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const code = error.code || error.message || 'SOURCE_UNAVAILABLE';
          setLiveError(code);
          if (!loaded || !['SOURCE_TIMEOUT','PROVIDER_UNAVAILABLE','SOURCE_UNAVAILABLE','INVALID_SERIES'].includes(code)) {
            loaded = false; setLiveSeries(null); setLiveState('unavailable');
          }
        }
      } finally { pending = false; }
    }
    const refresh = () => { if (document.visibilityState==='visible' && slot()!==lastSlot) loadCandles(); };
    function schedule() {
      const rawDelay = (slot()+1)*interval+45_000-Date.now()+10;
      const safeDelay = Math.max(5000, Math.min(interval, Number.isFinite(rawDelay) ? rawDelay : interval));
      timer = window.setTimeout(()=>{refresh();schedule();}, safeDelay);
    }
    loadCandles();
    if (quarterChart || hasSettradeConnection || hasTfexConnection) {
      schedule(); document.addEventListener('visibilitychange',refresh);
    }
    return () => {controller.abort();window.clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);};
  }, [asset.instrumentId, hasCandleConnection, hasSettradeConnection, hasTfexConnection, timeframe, reloadNonce, ownerPreview, quarterChart, chartOpen, marketLocked]);

  useEffect(() => {
    setPivotContext(null);
    if (timeframe === '1d' || !hasRealBars) return undefined;
    const controller = new AbortController();
    const endpoint = liveSeries?.chartOnly?'/api/history-bars':hasTfexConnection ? '/api/tfex/candles' : asset.id === 'us' ? '/api/us-bars' : '/api/market-data';
    fetch(`${endpoint}?symbol=${encodeURIComponent(asset.symbol)}&market=${asset.id}&timeframe=1d`, { cache: 'no-store', signal: controller.signal })
      .then(async response => { const payload = await response.json();
        if (!response.ok || payload.status !== 'available' || payload.instrumentId !== asset.instrumentId || payload.timeframe !== '1d' || !Array.isArray(payload.bars)) return;
        if (!controller.signal.aborted) setPivotContext({ instrumentId: asset.instrumentId, bars: payload.bars });
      }).catch(() => {});
    return () => controller.abort();
  }, [asset.instrumentId, asset.symbol, timeframe, hasSettradeConnection, hasTfexConnection, hasRealBars, reloadNonce, liveSeries?.chartOnly]);

  useEffect(() => {
    if (['thai','dr','us'].includes(asset.id) || !hasSettradeConnection || timeframe !== '1d' || liveSeries?.chartOnly) { setPlanContext(null); setPlanContextState('idle'); return undefined; }
    const controller = new AbortController();
    setPlanContext(null);
    setPlanContextState('loading');
    fetch(`/api/technical-plan?symbol=${encodeURIComponent(asset.symbol)}`, {cache:'no-store',signal:controller.signal})
      .then(async response=>{const payload=await response.json();if(!response.ok||payload.status!=='available'||payload.instrumentId!==asset.instrumentId)throw Error();return payload;})
      .then(payload=>{if(!controller.signal.aborted){setPlanContext(payload);setPlanContextState('available');}})
      .catch(()=>{if(!controller.signal.aborted){setPlanContext(null);setPlanContextState('unavailable');}});
    return () => controller.abort();
  }, [asset.instrumentId, asset.symbol, hasSettradeConnection, timeframe, reloadNonce, liveSeries?.chartOnly]);

  useEffect(() => {
    if (!hasQuoteConnection) { setMarketQuote(null); setQuoteState('idle'); return undefined; }
    const controller = new AbortController();
    setMarketQuote(null);
    setQuoteState('loading');
    const endpoint = hasTfexConnection
      ? `/api/tfex/quotes?symbols=${encodeURIComponent(asset.symbol)}`
      : `/api/quote?symbol=${encodeURIComponent(asset.symbol)}`;
    fetch(endpoint, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const payload = await response.json();
        const quote = hasTfexConnection ? payload.quotes?.find(item => item.symbol === asset.symbol) : payload;
        if (!response.ok || payload.status !== 'available' || quote?.status !== 'available' || quote.instrumentId !== asset.instrumentId) throw new Error(payload.code ?? 'SOURCE_UNAVAILABLE');
        setMarketQuote(quote);
        setQuoteState('available');
      })
      .catch(error => { if (error.name !== 'AbortError') { setMarketQuote(null); setQuoteState('unavailable'); } });
    return () => controller.abort();
  }, [asset.instrumentId, asset.symbol, hasQuoteConnection, hasTfexConnection, reloadNonce]);

  useEffect(() => {
    setLiveChartQuote(null);
    setQuoteUpdatedAt(null);
    if (!autoRefreshQuote || marketLocked || ownerPreview) return undefined;
    let disposed = false;
    const controller = new AbortController();
    const intervalMs = ['tfex', 'forex'].includes(asset.id) ? 90_000 : 180_000;
    let lastFetchAt = hasQuoteConnection ? Date.now() : 0;

    async function pollLiveQuote(force = false) {
      if (disposed || controller.signal.aborted) return;
      if (!force && document.visibilityState !== 'visible') return;
      if (!force && Date.now() - lastFetchAt < intervalMs - 2000) return;
      lastFetchAt = Date.now();
      const endpoint = hasTfexConnection
        ? `/api/tfex/quotes?symbols=${encodeURIComponent(asset.symbol)}`
        : `/api/quote?symbol=${encodeURIComponent(asset.symbol)}`;
      try {
        const res = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
        if (!res.ok || disposed) return;
        const payload = await res.json();
        const quote = hasTfexConnection ? payload.quotes?.find(item => item.symbol === asset.symbol) : payload;
        if (!disposed && quote?.status === 'available' && Number.isFinite(quote.price) && quote.price > 0) {
          setLiveChartQuote({
            instrumentId: asset.instrumentId,
            price: quote.price,
            changePercent: quote.changePercent ?? null,
            observedAt: quote.observedAt || quote.dataAsOf || null,
            source: quote.source || null,
          });
          setQuoteUpdatedAt(Date.now());
        }
      } catch {}
    }

    if (!hasQuoteConnection) pollLiveQuote(true);
    const id = window.setInterval(() => pollLiveQuote(false), intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') pollLiveQuote(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      disposed = true;
      controller.abort();
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [asset.instrumentId, asset.id, asset.symbol, autoRefreshQuote, hasQuoteConnection, hasTfexConnection, marketLocked, ownerPreview, reloadNonce]);

  useEffect(() => {
    setAiResult(null);
    setAiState('idle');
    setAiScanNonce(0);
  }, [asset.symbol, asset.id, timeframe]);

  useEffect(() => {
    if (!['dr', 'us'].includes(asset.id)) {
      setChartMarketContext(null);
      setChartContextState('idle');
      return undefined;
    }
    const controller = new AbortController();
    setChartContextState('loading');
    const q = new URLSearchParams({ market: asset.id, symbol: asset.symbol });
    if (Number.isFinite(analysis?.price) && analysis.price > 0) q.set('price', String(analysis.price));
    fetch(`/api/chart-context?${q.toString()}`, { cache: 'no-store', signal: controller.signal })
      .then(async res => {
        const data = await res.json();
        if (!res.ok || data.status !== 'available' || !data.context) throw new Error('CONTEXT_UNAVAILABLE');
        if (!controller.signal.aborted) {
          setChartMarketContext(data.context);
          setChartContextState('available');
        }
      })
      .catch(err => {
        if (err.name !== 'AbortError' && !controller.signal.aborted) setChartContextState('unavailable');
      });
    return () => controller.abort();
  }, [asset.id, asset.symbol, analysis?.price, reloadNonce]);

  useEffect(() => {
    if (aiScanNonce === 0) return undefined;
    if (!analysis || !hasRealBars) { setAiResult(null); setAiState('idle'); return undefined; }
    if (!rights?.capabilities?.manualDailyScan) { setAiResult(null); setAiState('MEMBERSHIP_REQUIRED'); return undefined; }
    const controller = new AbortController();
    setAiState('loading');
    const lastBar = liveSeries.bars?.at(-1);
    const latestDayVal =
      liveSeries.latestDay ||
      (typeof lastBar?.time === 'string' ? lastBar.time.slice(0, 10) : null) ||
      (typeof lastBar?.time === 'number' ? new Date(lastBar.time * 1000).toISOString().slice(0, 10) : null) ||
      liveSeries.dataAsOf?.slice?.(0, 10) ||
      new Date().toISOString().slice(0, 10);
    const latestTimeVal =
      timeframe === '1d'
        ? null
        : liveSeries.latestTime ||
          (typeof lastBar?.time === 'number' ? new Date(lastBar.time * 1000).toISOString() : liveSeries.dataAsOf || new Date().toISOString());
    fetch('/api/ai-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbol: asset.symbol,
        market: asset.id,
        timeframe,
        latestDay: latestDayVal,
        latestTime: latestTimeVal,
        barCount: liveSeries.bars.length,
        price: analysis.price,
        support: Number.isFinite(analysis.support) && analysis.support > 0 ? analysis.support : null,
        resistance: Number.isFinite(analysis.resistance) && analysis.resistance > 0 ? analysis.resistance : null,
        ema20: analysis.ema20,
        ema50: analysis.ema50,
        rsi14: analysis.rsi14,
        macdHistogram: analysis.macdHistogram,
        trend: analysis.trend,
      }),
      signal: controller.signal,
    })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok || payload.status !== 'available') throw new Error(payload.code ?? 'AI_UNAVAILABLE');
        setAiResult({ ...payload, symbol: asset.symbol });
        if (payload.marketContext) setChartMarketContext(payload.marketContext);
        setAiState('available');
      })
      .catch(error => { if (error.name !== 'AbortError') setAiState(error.message ?? 'LOCAL_MODEL_UNAVAILABLE'); });
    return () => { controller.abort(); };
  }, [aiScanNonce]);

  function handleRunInteractiveAiScan() {
    if (aiScanning || !analysis) return;
    setAiScanning(true);
    const steps = asset.id === 'dr'
      ? [
          'ขั้นที่ 1/3 อ่านทรงกราฟ DR80 & ตรวจรอบเทรดกลางวัน/กลางคืน…',
          'ขั้นที่ 2/3 เทียบราคาหุ้นแม่ ลมส่งค่าเงินบาท และสเปรด Fair Value…',
          'ขั้นที่ 3/3 เรียบเรียงสรุป DR X-Ray ภาษามือใหม่เข้าใจง่าย…',
        ]
      : asset.id === 'us'
        ? [
            'ขั้นที่ 1/3 อ่านโครงสร้างกราฟ & วัดระยะห่างจุดสูงสุด 52 สัปดาห์…',
            'ขั้นที่ 2/3 ดึงเป้า Wall Street, แรงเทียบ S&P 500 และวันประกาศงบ…',
            'ขั้นที่ 3/3 เรียบเรียงสรุป Wall Street Radar สำหรับนักลงทุนไทย…',
          ]
        : [
            'ขั้นที่ 1/3 อ่านแท่งเทียน โครงสร้าง EMA20/50 และแนวรับ–แนวต้าน…',
            'ขั้นที่ 2/3 ตรวจแรงซื้อขาย RSI, MACD และระยะคุ้มเสี่ยง 2R…',
            'ขั้นที่ 3/3 เรียบเรียงสรุปภาษามือใหม่เข้าใจง่าย…',
          ];
    setAiScanStepText(steps[0]);
    setIndicators(prev => ({ ...prev, ema20: true, ema50: true, levels: true }));
    setAiScanNonce(v => v + 1);
    window.setTimeout(() => setAiScanStepText(steps[1]), 550);
    window.setTimeout(() => setAiScanStepText(steps[2]), 1150);
    window.setTimeout(() => {
      setAiScanning(false);
      setAiScanStepText('');
      document.getElementById('section-signals')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 1700);
  }

  useEffect(()=>{if(!favoriteNotice)return;const timer=window.setTimeout(()=>setFavoriteNotice(''),4500);return()=>window.clearTimeout(timer);},[favoriteNotice]);


  function toggleIndicator(key) {
    setIndicators(current => ({ ...current, [key]: !current[key] }));
  }

  useEffect(() => {
    if (!popup) {
      popupTriggerRef.current?.focus?.();
      popupTriggerRef.current = null;
      return undefined;
    }
    if (!popupTriggerRef.current) popupTriggerRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.requestAnimationFrame(() => {
      const target = popup === 'search' ? modalRef.current?.querySelector('input') : modalRef.current?.querySelector('.modal-close');
      (target ?? modalRef.current)?.focus();
    });
    const onKeyDown = event => {
      if (event.key === 'Escape') { event.preventDefault(); setPopup(null); return; }
      if (event.key !== 'Tab' || !modalRef.current) return;
      const items = [...modalRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')].filter(item => item.getClientRects().length > 0);
      if (!items.length) { event.preventDefault(); modalRef.current.focus(); return; }
      const first = items[0];
      const last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => { window.cancelAnimationFrame(focusTimer); window.removeEventListener('keydown', onKeyDown); document.body.style.overflow = previousOverflow; };
  }, [popup]);

  return (
    <div className={`app-frame market-workspace monitor-workspace market-${marketId}${marketPicker?' mobile-market-workspace':''}`} data-theme="dark" style={{'--market-accent':page.accent,'--market-rgb':page.rgb}}>
      <AmbientLiquidGlass isLight={false} />
      <AmbientDepth />
      <WorkspaceSidebar marketId={marketId} activeNav={effectiveActiveNav} onNavigate={navigateTo} rights={rights} account={memberAccount} loginHref={loginHref} hasRealBars={hasRealBars || (marketId === 'tfex' && tfexLiveReady)} favoriteCount={favoriteAssets.length} mobileOpen={mobileMenuOpen} onMobileOpenChange={setMobileMenuOpen}
        mobileScanView={scanView} mobileScanLabel={stockDesk?'ผลสแกน':'สัญญา'} mobileActiveView={popup ? null : marketView} mobileViews={MARKET_VIEW_LISTS[marketId]} onMobileViewChange={chooseMobileView} />

      <main className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="mobile-menu-trigger"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="เปิดเมนูและเครื่องมือทั้งหมด"
          >
            <Menu size={17} />
            <span>เมนู</span>
          </button>
          <div className="topbar-context" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <InstrumentLogo asset={{ market: marketId, symbol: asset.symbol }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <small>กำลังดู</small>
              <strong>{asset.symbol}</strong>
              <span style={{ padding: '2px 8px', borderRadius: '9999px' }}>{market.label}</span>
            </div>
          </div>
          <div className="topbar-search-area"><SymbolSearch marketId={marketId} onSelect={selectAsset} /></div>
          <div className="topbar-actions">
            {(memberAccount?.admin || memberAccount?.brokerStaff || memberAccount?.affiliate) && (
              <a
                className="monitor-account"
                href="/admin"
                style={{ background: 'rgba(56, 189, 248, 0.18)', color: '#7dd3fc' }}
                title="เปิดศูนย์จัดการหลังบ้าน (/admin) ด้วยบัญชีปัจจุบัน"
              >
                🛡️ หลังบ้าน ↗
              </a>
            )}
            <a className="monitor-account topbar-membership" href={loginHref}>บัญชีสมาชิก ↗</a>
            <NotificationBell />
            <SoundControl/>
            <div className="market-clock"><i className={hasRealBars || hasRealQuote || (marketId === 'tfex' && tfexLiveReady) ? 'status-dot connected' : 'status-dot'} /> {marketId === 'tfex' && tfexLiveReady ? 'SETTRADE TFEX · LIVE' : hasRealBars ? `${liveSeries.fallback ? 'DELAYED / BACKUP' : liveSeries.chartOnly ? String(liveSeries.source || '').replace(/webull\s*(openapi|production|live)?/gi, 'Nugaom Live') : hasSettradeConnection ? 'SETTRADE' : String(liveSeries.source || '').replace(/webull\s*(openapi|production|live)?/gi, 'Nugaom Live')} · ${TIMEFRAME_LABELS[timeframe]}` : hasRealQuote ? `${hasTfexConnection ? 'TFEX' : marketQuote?.provider === 'webull' ? 'LIVE QUOTE' : 'FMP'} · QUOTE` : 'DATA · PREVIEW'}</div>
          </div>
        </header>

        <div className="page-content">
          <MarketNavigation current={marketId}/>
          {['thai','dr','us'].includes(marketId)&&<a className="monitor-account" style={{display:'inline-flex',minHeight:44,alignItems:'center',marginRight:12}}
            href={'/community?panel='+(selectedAsset?'social':'research')+'&market='+marketId+(selectedAsset?'&symbol='+encodeURIComponent(selectedAsset.symbol):'')}>{selectedAsset?'ตั้งห้องคุย '+selectedAsset.symbol:'ภารกิจเทียบหุ้นในเมือง'} ↗</a>}
          {marketId==='thai'&&<a className="monitor-account" style={{display:'inline-flex',alignItems:'center',minHeight:44,margin:'4px 0'}}
            href="/community?panel=rpg&scan=1">สแกนด้วยอุปกรณ์ RPG ↗</a>}

          {marketPicker && <nav className="mobile-market-picker" aria-label="เลือกตลาด">
            {MOBILE_MARKET_IDS.map(id => (
              <Link key={id} href={scanDeskHref(id) ?? marketPage(id).href} aria-current={id===marketId?'page':undefined}
                onClick={id===marketId ? event => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  navigateTo('scan-results');
                } : undefined}>
                {marketPage(id).label}
              </Link>
            ))}
          </nav>}
          {marketId==='thai'&&<ThaiWorkspaceNav view={thaiView} symbol={asset.symbol} onNavigate={chooseThaiView} onOpenScanner={()=>navigateTo('scanner')}/>}
          {marketId==='dr'&&<DrWorkspaceNav activeTab={drTab} symbol={asset.symbol} drCount={drRows.length} onTabChange={chooseDrTab} onOpenStyleScanner={()=>navigateTo('scanner')}/>}
          {marketId==='us'&&<UsWorkspaceNav activeTab={usTab} symbol={asset.symbol} onTabChange={chooseUsTab} onScrollToChart={scrollToChart}/>}
          {!['thai','us','dr','tfex'].includes(marketId)&&<ProToolsNav current={marketId} />}
          {!['thai','tfex','us','dr'].includes(marketId)&&<section id="section-overview" className="workspace-intro nugaom-welcome">
            <div className="welcome-main">
              <span className="eyebrow">{page.eyebrow}</span>
              <h1>{page.title}</h1>
              <p>{page.description}</p>
              <button className="welcome-explore" onClick={() => navigateTo('daily')}>
                <Sparkles size={14} className="welcome-explore-sparkle" />
                <span>เปิดเครื่องมือ</span>
                <ArrowRight size={14} className="welcome-explore-arrow" />
              </button>
            </div>
          </section>}

          {ownerPreview&&<OwnerDataPreview market={marketId} onSelect={selectLedgerSymbol}/>}
          {marketPicker && <div id="scan-desk" />}
          {((marketId==='thai' && thaiView==='stage2') || (marketId==='dr' && ['dr-scanner','decision'].includes(drTab)) || (marketId==='us' && ['focus','screener'].includes(usTab))) && (
            <SentPlaybookBanner
              market={marketId}
              enabled={!marketLocked && (ownerPreview || Boolean(rights?.capabilities?.autoPickFeed))}
              onSelectSymbol={symbol => selectLedgerSymbol(symbol, marketId)}
            />
          )}
          {marketLocked && !chartOpen && marketId !== 'tfex' && <AccessNotice kind={marketAccess} feature={`ตลาด ${market.label}`} returnTo={authReturn} loginHref={loginHref} />}
          {marketId==='thai'&&<div id="section-overview" className={thaiWorkspaceStyles.panel} hidden={thaiView!=='stage2'}><ThaiScreenerDashboard apiUrl={ownerPreview?'/api/owner-preview?market=thai&view=thai':'/api/thai-screener'} ownerPreview={ownerPreview} authenticated={rights?.authenticated} compact visible={thaiView==='stage2'} signalAccess={ownerPreview?true:accountReady?Boolean(rights?.capabilities?.autoPickFeed):null} voiceAccess={ownerPreview?true:accountReady?Boolean(rights?.capabilities?.voiceAlerts):null} telegramVipAccess={ownerPreview?true:accountReady?Boolean(rights?.capabilities?.telegramVip):null} favorites={favorites} onToggleFavorite={toggleFavorite} onSelect={symbol=>selectLedgerSymbol(symbol,'thai')} onOpenStyleScanner={()=>navigateTo('scanner')} onResults={()=>navigateTo('results')} onOpenHeatmap={()=>chooseThaiView('heatmap')} selectedSymbol={asset.symbol} favoritesRequest={favoritesOpenRequest} onRowsLoaded={setThaiRows} onOpenXray={setThaiXrayRow} onSendToSizing={(r)=>{setThaiSizingPreset({ticker:r.symbol,entry:r.plan?.entry??r.price,stop:r.plan?.stopLoss});chooseThaiView('sizing');}}/></div>}
          {marketId==='thai'&&thaiView==='heatmap'&&<MarketSectorHeatmap market="thai" rows={thaiRows} onOpenXray={setThaiXrayRow} onSelectChart={selectAsset}/>}
          {marketId==='thai'&&thaiView==='compare'&&<MarketCompareLab market="thai" seedRows={thaiRows} initialSymbols={thaiCompareSymbols} onOpenXray={setThaiXrayRow} onSelectSizing={(r)=>{setThaiSizingPreset({ticker:r.symbol,entry:r.plan?.entry??r.price,stop:r.plan?.stopLoss});chooseThaiView('sizing');}} onSelectChart={selectAsset}/>}
          {marketId==='thai'&&thaiView==='weekly'&&<WeeklyWrapupHub initialMarket="thai" fixedMarket onSelect={selectAsset}/>}
          {marketId==='thai'&&thaiView==='sizing'&&<NugaomSizingLab market="thai" picks={thaiRows} initialTicker={thaiSizingPreset?.ticker} initialEntry={thaiSizingPreset?.entry} initialStop={thaiSizingPreset?.stop} onSelectChart={selectAsset}/>}
          {marketId==='thai'&&<MarketXrayDrawer market="thai" row={thaiXrayRow} onClose={()=>setThaiXrayRow(null)} onSendToSizing={(r)=>{setThaiSizingPreset({ticker:r.symbol,entry:r.plan?.entry??r.price,stop:r.plan?.stopLoss});chooseThaiView('sizing');}} onSendToCompare={(sym)=>{setThaiCompareSymbols(prev=>prev.includes(sym)?prev:[sym,...prev.slice(0,3)]);chooseThaiView('compare');}} onOpenChart={selectAsset}/>}
          {['thai','dr'].includes(marketId) && (
            <div className={thaiWorkspaceStyles.panel} hidden={(marketId==='thai'&&!['radar','results'].includes(thaiView))||(marketId==='dr'&&drTab==='chart')}>
            <DrStrategyRadar
              key={marketId}
              currentMarket={marketId}
              compact={marketId==='thai'}
              workspaceView={marketId==='thai'?thaiView:null}
              externalTab={marketId==='dr'&&drTab!=='chart'?drTab:null}
              onTabChange={marketId==='dr'?chooseDrTab:null}
              hideInternalTabs={marketId==='dr'}
              onRowsLoaded={marketId==='dr'?setDrRows:null}
              onBackFromResults={()=>chooseThaiView('stage2')}
              onOpenResults={()=>chooseThaiView('results')}
              visible={marketId!=='thai'||['radar','results'].includes(thaiView)}
              onOpenStyleScanner={()=>navigateTo('scanner')}
              onSelectSymbol={selectAsset}
              resultsRequest={resultsRequest}
              favorites={favorites}
              favoritesByMarket={favoritesByMarket}
              onToggleFavorite={toggleFavorite}
              signalAccess={ownerPreview?true:accountReady?Boolean(rights?.capabilities?.autoPickFeed):null}
              voiceAccess={ownerPreview?true:accountReady?Boolean(rights?.capabilities?.voiceAlerts):null}
              telegramVipAccess={ownerPreview?true:accountReady?Boolean(rights?.capabilities?.telegramVip):null}
            />
            </div>
          )}
          {marketId==='tfex' && (
            <div id="section-overview">
              <TfexTerminal
                key={`tfex-${Boolean(rights?.authenticated)}-${Boolean(marketLocked)}`}
                selectedSymbol={asset.symbol}
                onSelect={selectAsset}
                initialTab="intelligence"
                externalTab={tfexTab}
                onTabChange={setTfexTab}
                onLiveStatusChange={setTfexLiveReady}
                marketLocked={Boolean(marketLocked)}
                loginHref={loginHref}
                intelligenceRights={{
                  market: Boolean(ownerPreview || memberAccount?.admin || memberAccount?.brokerStaff || (rights?.authenticated && !memberAccount?.demo && rights?.markets?.includes('tfex'))),
                  alerts: Boolean(ownerPreview || memberAccount?.admin || (rights?.tier === 'subscriber' && rights?.planId !== 'starter' && rights?.markets?.includes('tfex'))),
                  backtest: Boolean(ownerPreview || memberAccount?.admin || (rights?.tier === 'subscriber' && rights?.planId !== 'starter' && rights?.markets?.includes('tfex'))),
                  signedIn: Boolean(rights?.authenticated),
                }}
              />
            </div>
          )}
          {marketId==='us' && (ownerPreview || accountReady) && !marketLocked && (
            <div id="section-overview">
              {usTab !== 'chart' && (
                <UsStage2Desk
                  key={`us-${Boolean(rights?.authenticated)}`}
                  selectedSymbol={asset.symbol}
                  onSelect={selectAsset}
                  favorites={favorites}
                  onToggleFavorite={toggleFavorite}
                  activeTab={usTab}
                  onTabChange={chooseUsTab}
                  hasProAccess={ownerPreview || Boolean(memberAccount?.admin || memberAccount?.brokerStaff || rights?.markets?.includes('us'))}
                  planLabel={rights?.planName || (memberAccount?.admin ? 'PRO VIP (ผู้ดูแลระบบ)' : null)}
                />
              )}
            </div>
          )}
          {!['thai','dr','us','tfex'].includes(marketId)&&<section id="section-daily" className="market-routine panel"><div><span className="eyebrow">TODAY / {page.short}</span><h2>เครื่องมือประจำตลาด</h2><p>{marketId==='us'?'สัญญาณใช้แท่งรายวันหลังตลาดปิด · กราฟย้อนหลังเลือกดูได้หลายช่วงเวลา':marketId==='forex'?'กราฟย้อนหลังคู่เงิน · AutoPick ยังรอฟีดที่ยืนยันใช้แจ้งเตือนได้':'ดูซีรีส์สัญญาและกราฟจริง · AutoPick ยังรอยืนยันกติกาแต่ละสินค้า'}</p></div><div><button onClick={()=>setPopup('scanner')}>สแกนเชิงลึก</button><button onClick={()=>setPopup('calendar')}>ปฏิทินเศรษฐกิจ</button><button onClick={()=>navigateTo('results')}>ผลงานสัญญาณ</button></div></section>}
          {!['thai','dr','us','tfex'].includes(marketId)&&<AutoPickBoard marketId={marketId} onSelect={selectAsset}/>}

          {(marketId === 'dr' ? drTab === 'chart' : !['thai', 'us', 'tfex'].includes(marketId)) && <section className="asset-hero" aria-label="สินทรัพย์ที่เลือก">
            <div className="hero-copy">
              <div className="hero-overline"><span className="hero-badge">{market.label}</span><span className="hero-separator">/</span><span>{hasRealBars ? `แท่ง ${TIMEFRAME_LABELS[timeframe]} จากแหล่งข้อมูลจริง` : hasTfexConnection ? liveState === 'loading' ? `กำลังอ่าน TFEX OHLC ${TIMEFRAME_LABELS[timeframe]}` : hasRealQuote ? 'ราคา quote ได้ · OHLC กำลังรอข้อมูล' : 'รอข้อมูล TFEX OHLC' : hasFmpConnection ? hasRealQuote ? `ราคา quote จาก ${marketQuote.source} · กราฟยังรอฟีดแท่ง` : quoteState === 'loading' ? 'กำลังอ่านราคา quote' : 'ยังไม่มีราคา quote' : hasSettradeConnection ? liveState === 'loading' ? `กำลังอ่านแท่ง ${TIMEFRAME_LABELS[timeframe]}` : 'ยังไม่มีแท่งราคา' : 'รอเชื่อมข้อมูลราคา'}</span></div>
              <h2 className="hero-symbol-heading"><InstrumentLogo asset={asset} /><span>{asset.symbol}{asset.name !== asset.symbol && <span>{asset.name}</span>}</span></h2>
              <div className="hero-price"><strong>{displayedPrice}</strong><span className={displayedChange.startsWith('−') || displayedChange.startsWith('-') ? 'negative' : 'positive'}>{displayedChange}</span></div>
              <div className="hero-details"><span>แหล่งราคา <b>{hasRealQuote ? marketQuote.source : sourceLabel}</b></span><span>{displayedQuote ? 'เวลา quote' : 'แท่งล่าสุด'} <b>{quoteTimeLabel}</b></span><span>{displayedQuote ? 'สถานะ' : 'กรอบเวลา'} <b>{quoteStatusLabel}</b></span>{hasTfexConnection && <span>หน่วยราคา <b>{asset.priceUnit} · {asset.quoteCurrency}</b></span>}</div>
            </div>
            <div className="hero-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="hero-glow" /><Image className="hero-mascot" src="/nugaom-mascot.png" width={180} height={180} alt="" priority /><MarketSparkline bars={sparkBars} /><div className="hero-art-label">PRICE STRUCTURE / {asset.symbol}</div></div>
          </section>}

          {(marketId === 'dr' ? drTab === 'chart' : !['thai', 'us', 'tfex'].includes(marketId)) && <div className={`workspace-ticker ${hasRealBars || hasRealQuote ? 'has-live-source' : 'has-preview-source'}`}><span className="ticker-symbol" aria-hidden="true">{hasRealBars || hasRealQuote ? '◉' : '◇'}</span><span className="ticker-copy"><strong>{hasRealBars ? `ข้อมูล ${asset.symbol} พร้อมอ่าน` : hasRealQuote ? `รับราคา quote ของ ${asset.symbol} แล้ว` : `กำลังดู ${asset.symbol} ในโหมดพรีวิว`}</strong><small>{hasRealBars ? `${sourceLabel} · ${TIMEFRAME_LABELS[timeframe]} ล่าสุด ${latestBarLabel}` : hasRealQuote ? hasTfexConnection ? marketQuote.observedAt ? `TFEX Open API · quote ${formatLatestBar({ timeframe: '15m', latestTime: marketQuote.observedAt })} · ยังไม่ใช้วิเคราะห์` : `TFEX Open API · เวลา source ไม่ระบุ · รับ ${formatQuoteReceipt(marketQuote.receivedAt)} · ยังไม่ใช้วิเคราะห์` : `${sourceLabel} · ยังไม่มีแท่งใช้คำนวณ` : `${sourceLabel} · ยังไม่มีแท่งใช้คำนวณ`}</small></span><span className={hasRealBars ? 'ticker-state live' : 'ticker-state'}>{hasRealBars ? liveSeries.chartOnly ? 'HISTORY' : 'REAL OHLC' : hasRealQuote ? 'QUOTE ONLY' : 'PREVIEW'}</span></div>}

          {(marketId === 'dr' ? drTab === 'chart' : !['thai', 'us', 'tfex'].includes(marketId)) && <div className="favorite-strip"><span>★ หุ้นโปรด</span>{favoriteAssets.length ? favoriteAssets.slice(0,8).map(item => <button key={item.instrumentId} onClick={() => selectAsset(item)}>{item.symbol}{item.sectionId==='US_ETFS'&&<small> ETF</small>}</button>) : <small>เก็บตัวที่สนใจ แล้วติดตามราคาและแนวโน้มต่อได้</small>}<button className="favorite-overview" onClick={()=>navigateTo('favorites')}>ดูหุ้นโปรด ({favoriteAssets.length})</button><button className="favorite-toggle" aria-label={`${favorites.includes(asset.symbol)?'เลิกติดตาม':'ติดตาม'} ${asset.symbol} จากกราฟ`} aria-pressed={favorites.includes(asset.symbol)} onClick={() => toggleFavorite(asset.symbol)}>{favorites.includes(asset.symbol) ? '★ บันทึกแล้ว' : '☆ เพิ่มหุ้นโปรด'}</button></div>}

          {((!['us', 'thai', 'dr', 'tfex'].includes(marketId)) || (marketId === 'us' && usTab === 'chart') || (marketId === 'thai' && thaiView === 'chart') || (marketId === 'dr' && drTab === 'chart')) && <>
            {((marketId === 'us' && usTab === 'chart') || (marketId === 'dr' && drTab === 'chart') || (marketId === 'thai' && thaiView === 'chart')) && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                background: 'linear-gradient(135deg, rgba(34, 211, 238, 0.12) 0%, rgba(168, 85, 247, 0.15) 100%)',
                border: '1px solid rgba(56, 189, 248, 0.24)',
                boxShadow: '0 10px 26px -10px rgba(2, 6, 23, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
                borderRadius: '16px',
                padding: '12px 18px',
                margin: '12px 0 16px',
                flexWrap: 'wrap',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '20px' }}>📈</span>
                  <div>
                    <b style={{ color: '#ffffff', fontSize: '13px', display: 'block' }}>
                      กำลังดูกราฟเทคนิคแท่งจริง &amp; โครงสร้างราคา: {asset.symbol}
                    </b>
                    <small style={{ color: '#94a3b8', fontSize: '11px' }}>
                      วิเคราะห์แนวรับ-ต้านอัตโนมัติ, Indicators (EMA, VWAP, Bollinger, RSI, MACD)
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
                    color: '#ffffff',
                    border: '1px solid rgba(125, 211, 252, 0.35)',
                    boxShadow: '0 6px 18px -4px rgba(2, 132, 199, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
                    borderRadius: '12px',
                    padding: '9px 16px',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                  onClick={() => {
                    if (marketId === 'us') chooseUsTab(lastUsContentTabRef.current || 'focus');
                    else if (marketId === 'thai') chooseThaiView(lastThaiContentViewRef.current || 'stage2');
                    else if (marketId === 'dr') chooseDrTab(lastDrContentTabRef.current || 'dr-scanner');
                    else {
                      document.getElementById('section-radar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }}
                >
                  {marketId === 'us'
                    ? '← กลับไปที่ US Command Center'
                    : marketId === 'thai'
                      ? '← กลับไปที่ Thai Command Center'
                      : '← กลับไปที่ DR Command Center'}
                </button>
              </div>
            )}
            <section className="primary-grid">

            <article id="chart-panel" className="panel chart-panel">
              <div className="chart-header"><div className="chart-header-name"><span className="eyebrow">PRICE CHART / {market.label.toUpperCase()}</span><h2>{asset.symbol} {asset.name !== asset.symbol && <small>{asset.name}</small>}</h2></div><span className={hasRealBars ? 'real-pill' : hasTfexConnection ? 'quote-only-pill' : 'demo-pill'}>{hasRealBars ? quarterChart?'15 นาที':liveSeries.chartOnly?'HISTORY':'REAL OHLC' : hasTfexConnection ? liveState === 'loading' ? 'LOADING OHLC' : hasRealQuote ? 'QUOTE · NO OHLC' : 'OHLC UNAVAILABLE' : hasCandleConnection ? liveState === 'loading' ? 'LOADING' : 'NO FEED' : 'NO FEED'}</span></div>
              {quarterChart && hasRealBars && <div className="quarter-price">
                <strong>{displayedPrice} <small>{asset.id==='us'?'USD':'บาท'}</small></strong>
                <span>ปิดแท่ง {latestBarLabel} น. (ไทย) · {liveError?'รออัปเดตรอบใหม่':liveSeries.freshness==='stale'?'ข้อมูลย้อนหลัง':'ดีเลย์อย่างน้อย 15 นาที'}</span>
              </div>}
              <div className="chart-meta-row"><span>◉ {sourceLabel}</span><span>{displaySection(asset.sectionId)}</span><span>{hasRealBars ? `${TIMEFRAME_LABELS[timeframe]} ล่าสุด ${latestBarLabel}` : 'ยังไม่ใช้ตัดสินสัญญาณ'}</span>{hasRealBars && <span>ประวัติ {liveSeries.bars.length.toLocaleString('th-TH')} แท่ง · ตั้งแต่ {formatHistoryStart(liveSeries.bars[0], timeframe)}</span>}{asset.id === 'thai' && <a href={`https://finance.yahoo.com/quote/${encodeURIComponent(`${asset.symbol}.BK`)}/history/`} target="_blank" rel="noopener noreferrer" title="เปิด Yahoo เพื่อดูย้อนหลังแยกต่างหาก แผนและเสียงแจ้งเตือนในแอปใช้ข้อมูล Settrade">ดูย้อนหลังใน Yahoo ↗</a>}</div>
              <div className="timeframe-bar">
                <span className="timeframe-label">{hasTfexConnection ? 'TFEX OHLC' : 'TIMEFRAME'}</span>
                <div className="timeframe-switch">
                  {[['15m','15m'],['4h','4H'],['1d','1D']]
                    .filter(([id]) => ownerPreview ? id==='1d' : asset.id==='us' ? ['15m','1d'].includes(id) : !(asset.id==='tfex' && id==='15m'))
                    .map(([id,label]) => (
                    <button key={id} className={timeframe === id ? 'selected' : ''} aria-pressed={timeframe === id} disabled={['us','forex'].includes(asset.id)&&id==='4h'} onClick={() => setTimeframe(id)}>
                      {id==='15m'?'15 นาที':id==='1d'?'รายวัน':label}
                    </button>
                  ))}
                </div>
                <div className="chart-tools-end">
                  <button
                    type="button"
                    className={`chart-tool-btn chart-ai-scan-btn ${aiScanning ? 'is-scanning' : ''}`}
                    aria-label="ให้ AI อธิบายกราฟนี้"
                    disabled={!analysis || aiScanning}
                    onClick={handleRunInteractiveAiScan}
                  >
                    <Sparkles size={15} className={aiScanning ? 'animate-spin' : ''} />
                    <span>{aiScanning ? 'กำลังสแกน AI…' : 'ให้ AI อ่านกราฟ'}</span>
                  </button>
                  <button
                    type="button"
                    className={`chart-tool-btn ${autoRefreshQuote ? 'active' : ''}`}
                    onClick={() => setAutoRefreshQuote(v => !v)}
                    title={autoRefreshQuote ? 'กำลังรีเฟรชราคาล่าสุดอัตโนมัติ (คลิกเพื่อหยุดชั่วคราว)' : 'เปิดการรีเฟรชราคาล่าสุดอัตโนมัติ'}
                    style={autoRefreshQuote ? { borderColor: 'rgba(52,211,153,0.45)', color: '#6ee7b7' } : undefined}
                  >
                    <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 99, background: autoRefreshQuote ? '#34d399' : '#64748b' }} />
                    <span>
                      {autoRefreshQuote
                        ? `สดทุก ${['tfex', 'forex'].includes(asset.id) ? '90วิ' : '3น.'}${quoteUpdatedAt ? ` · ${new Date(quoteUpdatedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}` : ''}`
                        : 'หยุดรีเฟรชอัตโนมัติ'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="chart-tool-btn chart-refresh-btn"
                    aria-label={hasTfexConnection ? 'รีเฟรชกราฟ TFEX' : 'รีเฟรชแท่งราคา'}
                    title="รีเฟรชแท่งราคาและข้อมูลล่าสุด"
                    disabled={!hasCandleConnection && !hasTfexConnection}
                    onClick={() => setReloadNonce(value => value + 1)}
                  >
                    <RotateCw size={13} className={hasCandleConnection && liveState === 'loading' ? 'animate-spin' : ''} />
                    <span>รีเฟรช</span>
                  </button>
                </div>
              </div>
              {marketLocked && <AccessNotice kind={marketAccess} feature="กราฟราคา" returnTo={authReturn+'#chart-panel'} loginHref={loginHref} />}
              {liveState === 'unavailable' && !marketLocked && (chartAccess
                ? <AccessNotice kind={chartAccess} feature="กราฟราคา" returnTo={`${authReturn}#chart-panel`} />
                : <p role="status" className="chart-data-note">{liveError === 'DISPLAY_RIGHTS_NOT_CONFIRMED'
                  ? 'แหล่งข้อมูลนี้ยังไม่เปิดสิทธิ์เผยแพร่' : quarterChart?'ยังไม่มีราคา 15 นาทีสำหรับหุ้นนี้':'ข้อมูลแท่งราคายังไม่พร้อม กรุณาลองรีเฟรชกราฟ'} {quarterChart && <button type="button" onClick={()=>setTimeframe('1d')}>ดูกราฟรายวัน</button>}</p>
              )}
              <CandlestickChart symbol={asset.symbol} timeframe={timeframe} bars={displayBars} analysis={analysis} smc={smcAnalysis} indicators={chartIndicators} chartStyle={chartStyle} chartRange={chartRange} loading={hasCandleConnection && liveState === 'loading'} scanning={aiScanning} scanMessage={aiScanStepText} unavailable={hasCandleConnection && liveState === 'unavailable'} source={sourceLabel} />
              <details className="chart-options"><summary>เครื่องมือกราฟและอินดิเคเตอร์</summary>
                <div className="chart-secondary-tools">
                  <button
                    type="button"
                    className={`chart-tool-btn chart-range-btn ${chartRange === 'all' ? 'active' : ''}`}
                    aria-label={chartRange === 'recent' ? 'ดูประวัติกราฟทั้งหมด' : 'กลับไปดูแท่งล่าสุด'}
                    aria-pressed={chartRange === 'all'}
                    disabled={!hasRealBars}
                    onClick={() => setChartRange(value => value === 'recent' ? 'all' : 'recent')}
                  >
                    {chartRange === 'recent' ? 'ดูทั้งหมด' : 'ดูล่าสุด'}
                  </button>
                  <button
                    type="button"
                    className="chart-tool-btn chart-expand-btn"
                    aria-label="เปิดกราฟขนาดใหญ่"
                    title="ขยายดูกราฟเต็มหน้าจอ (Fullscreen)"
                    onClick={() => setPopup('chart')}
                  >
                    <Maximize2 size={13} />
                    <span>ขยายกราฟ</span>
                  </button>
                  {['thai', 'dr', 'us'].includes(marketId) && (
                    <button
                      type="button"
                      className="chart-tool-btn chart-range-btn"
                      title="ส่งหุ้นนี้ไปคำนวณจำนวนหุ้น/งบลงทุน 2R"
                      onClick={() => navigateTo('risk')}
                    >
                      <span>🎒 วางไม้ 2R</span>
                    </button>
                  )}
                </div>
                <div className="indicator-strip"><span>CHART</span><button className={chartStyle === 'candles' ? 'selected' : ''} aria-pressed={chartStyle === 'candles'} onClick={() => setChartStyle('candles')}>Candles</button><button className={chartStyle === 'line' ? 'selected' : ''} aria-pressed={chartStyle === 'line'} onClick={() => setChartStyle('line')}>Line</button><span>OVERLAYS</span>{[['smc', 'SMC (OB/FVG)'], ['ema20', 'EMA 20'], ['ema50', 'EMA 50'], ['sma20', 'SMA 20'], ['bollinger', 'Bollinger'], ['donchian', 'Donchian 20'], ['vwap', 'VWAP*'], ['volume', 'Volume'], ['levels', 'แนวรับ / ต้าน']].map(([key, label]) => <button key={key} className={chartIndicators[key] ? 'selected' : ''} disabled={!analysis || key === 'smc' && !smcAnalysis?.available || key === 'volume' && asset.id==='forex' || key === 'vwap' && !analysis?.vwapSeries?.length} aria-pressed={Boolean(chartIndicators[key])} title={key === 'vwap' ? 'VWAP สะสมเฉพาะแท่งที่โหลดและมี Volume' : undefined} onClick={() => toggleIndicator(key)}>{label}</button>)}<button onClick={() => setIndicators(Object.fromEntries(Object.keys(DEFAULT_INDICATORS).map(key => [key, false])))}>ล้าง</button><button onClick={() => { setIndicators(DEFAULT_INDICATORS); setChartStyle('candles'); }}>ค่าเริ่มต้น</button></div></details>
              {hasTfexConnection && <div className="tfex-quote-note">กราฟใช้แท่ง OHLCV ที่มีเวลาแท่งจาก TFEX Open API · เวลา quote ล่าสุดอาจไม่ระบุ · AutoPick ยังรอยืนยันสัญญานำ วันหมดอายุ และความเสี่ยงต่อสัญญา</div>}
              <div className="ohlc-strip"><span>O <b>{latestBar ? formatQuotePrice(latestBar.open,asset) : '—'}</b></span><span>H <b>{latestBar ? formatQuotePrice(latestBar.high,asset) : '—'}</b></span><span>L <b>{latestBar ? formatQuotePrice(latestBar.low,asset) : '—'}</b></span><span>C <b>{latestBar ? formatQuotePrice(latestBar.close,asset) : '—'}</b></span><span>V <b>{latestBar && asset.id!=='forex' ? displayNumber(latestBar.volume, 0) : '—'}</b></span><span className="source-time">{hasRealBars ? `${TIMEFRAME_LABELS[timeframe]} · ${latestBarLabel}` : hasTfexConnection ? 'กำลังรอ TFEX OHLC' : hasCandleConnection ? liveState === 'loading' ? 'LOADING' : 'NO FEED' : 'NO FEED'}</span></div>
              {analysis && <div className="chart-monitor-summary"><span>SUP <b>{formatQuotePrice(analysis.support,asset)}</b></span><span>RES <b>{formatQuotePrice(analysis.resistance,asset)}</b></span><span>RSI 14 <b>{displayNumber(analysis.rsi14, 1)}</b></span><span>MACD <b>{displayNumber(analysis.macdHistogram, 3)}</b></span></div>}
              {(hasRealBars || liveSeries?.signalMode==='EOD_CLOSED_CANDLE' || liveSeries?.chartOnly) && (
                <details className="chart-freshness" style={{ cursor: 'pointer' }}>
                  <summary style={{ fontWeight: 700, color: '#cbd5e1', listStyle: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span>ℹ แหล่งข้อมูล: {sourceLabel} · {TIMEFRAME_LABELS[timeframe]} ล่าสุด {latestBarLabel}</span>
                    <small style={{ color: '#7dd3fc' }}>ดูรายละเอียดความหน่วงและเวลาแท่ง ▾</small>
                  </summary>
                  <div style={{ marginTop: '8px', display: 'grid', gap: '6px' }}>
                    {hasRealBars && liveSeries.session && <div role="status" className="chart-data-note">SET / mai · {liveSeries.quote?.marketStatus ? `สถานะจากผู้ให้บริการ ${liveSeries.quote.marketStatus}` : `ตามปฏิทิน ${liveSeries.session.scheduledSession}`} · Asia/Bangkok{!liveSeries.quote?.observedAt ? ' · ไม่ทราบความหน่วง quote (ผู้ให้บริการไม่ส่ง timestamp)' : ''}</div>}
                    {liveSeries?.signalMode==='EOD_CLOSED_CANDLE'&&<div className="history-feed-note">ข้อมูลรายวันหลังตลาดปิด · ใช้แท่งปิดสแกนและติดตามสัญญาณ · ราคานี้ไม่ใช่ราคาซื้อขายแบบเรียลไทม์</div>}
                    {liveSeries?.chartOnly&&<div className="history-feed-note">{String(liveSeries.source || '').replace(/webull\s*(openapi|production|live)?/gi, 'Nugaom Live')}{liveSeries.sourceTicker&&` · ${liveSeries.sourceTicker}`} · {liveSeries.fallback ? `ข้อมูลสำรองอายุอย่างน้อย 15 นาที · แท่งปิดล่าสุด ${latestBarLabel} ${Number.isFinite(liveSeries.observedDelaySeconds)?' · อายุ '+Math.ceil(liveSeries.observedDelaySeconds/60).toLocaleString()+' นาที':''}` : 'แท่งปิดแล้ว'} · ไม่ใช้กราฟสำรองนี้ยืนยัน AutoPick{asset.id==='forex'&&' · ไม่มี Volume รวมของตลาด'}</div>}
                    {hasRealBars && <div>เซิร์ฟเวอร์รับข้อมูล {formatQuoteReceipt(liveSeries.receivedAt)} · {['recent','fresh'].includes(liveSeries.freshness) ? 'ข้อมูลตามรอบตลาดล่าสุด' : liveSeries.freshness === 'delayed' ? 'ข้อมูลสำรองแบบดีเลย์' : 'ข้อมูลย้อนหลังเก่า'} · แสดงเฉพาะแท่งปิดแล้ว · โหลดผ่านเว็บ {chartLoadMs == null ? '—' : `${chartLoadMs} ms`}{!liveSeries.chartOnly&&hasSettradeConnection?' · รีเฟรชหลังรอบ 15 นาที':''}</div>}
                  </div>
                </details>
              )}
            </article>

              <AnalysisRail chartOnly={Boolean(liveSeries?.chartOnly)} asset={asset} analysis={analysis} tradePlan={tradePlan} tradePlanState={hasSettradeConnection && timeframe === '1d' && (liveState === 'loading' || planContextState === 'loading') ? 'loading' : planContextState} aiState={analysis ? aiState : 'idle'} aiResult={aiResult} marketContext={aiResult?.marketContext || chartMarketContext} contextLoading={chartContextState === 'loading'} sourceState={liveState} barsCount={hasRealBars ? liveSeries.bars.length : 0} latestDay={latestBarLabel} timeframe={TIMEFRAME_LABELS[timeframe]} timeframeId={timeframe} freshness={liveSeries?.freshness} currentPrice={hasRealQuote && !hasTfexConnection ? marketQuote?.price : hasRealBars ? liveSeries.quote?.price ?? liveSeries.bars.at(-1)?.close : null} sourceLabel={hasRealQuote ? marketQuote.source : sourceLabel} onOpenAutomation={() => navigateTo('autopick')} onRunAiScan={handleRunInteractiveAiScan} aiScanning={aiScanning} aiScanCount={aiScanNonce} />

            <div className="chart-toolbox-band">
              <ChartToolbox chartOnly={Boolean(liveSeries?.chartOnly)} asset={asset} bars={displayBars} analysis={analysis} smc={smcAnalysis} tradePlan={tradePlan} freshness={liveSeries?.freshness} latestDay={latestBarLabel} timeframe={TIMEFRAME_LABELS[timeframe]} indicators={chartIndicators} onToggleIndicator={toggleIndicator} onOpenAutomation={() => navigateTo('autopick')} />
            </div>

            {(marketId === 'dr' ? drTab === 'chart' : !['thai', 'us'].includes(marketId)) && <LiveMarketWatch market={market} asset={asset} favorites={favorites} favoritesOpenRequest={favoritesOpenRequest} favoritesSynced={Boolean(memberAccount)} selectedQuote={hasRealQuote ? marketQuote : hasRealBars ? liveSeries.quote : null} series={hasRealBars ? liveSeries : null} analysis={analysis} timeframe={TIMEFRAME_LABELS[timeframe]} onSelect={selectAsset} onToggleFavorite={toggleFavorite} onRefreshQuote={() => setReloadNonce(value => value + 1)} onOpenScanner={() => setPopup('scanner')} onOpenSearch={() => { setSymbolQuery(''); setSymbolCategory(marketId); setPopup('search'); }} />}
          </section></>}

          {['thai', 'dr', 'us'].includes(marketId) && (
            <div
              style={{
                marginTop: '16px',
                padding: '12px 16px',
                borderRadius: '14px',
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid rgba(56, 189, 248, 0.24)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div style={{ fontSize: '13px', color: '#e2e8f0' }}>
                <strong style={{ color: '#38bdf8' }}>Scan Research &amp; IAA Consensus ({asset.symbol})</strong>
                <span style={{ color: '#94a3b8', marginLeft: '8px' }}>
                  แยกไปที่เมนู Scan Research โดยเฉพาะ — ดูเป้าหมายนักวิเคราะห์ บทวิเคราะห์โบรกเกอร์ และกดวิเคราะห์ด้วย AI (Grok)
                </span>
              </div>
              <Link
                href={`/research?symbol=${encodeURIComponent(asset.symbol)}&from=${encodeURIComponent(['thai','dr','us','tfex'].includes(marketId) ? `/${marketId}` : '/thai')}`}
                style={{
                  padding: '7px 14px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #38bdf8, #818cf8)',
                  color: '#020617',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                }}
              >
                เปิดหน้า Scan Research ({asset.symbol}) ↗
              </Link>
            </div>
          )}

          {!['dr','thai','us','tfex'].includes(marketId)&&<div id="section-results" className="workspace-results-wrap" style={{marginTop:'24px'}}>
            <BacktestPerformanceHub initialMarket="thai" onSelect={selectLedgerSymbol} authenticated={rights?.authenticated} returnTo={`${authReturn}#section-results`} sectionId="section-results" />
          </div>}
          <footer className="page-footer"><span>Nugaom AI Pick · MARKET SIGNAL WORKSPACE</span><span>Settrade · FMP / Yahoo EOD สำหรับหุ้นสหรัฐฯ · ผลสัญญาณอ้างอิงราคาแท่ง ไม่ใช่ fill</span></footer>
        </div>
      </main>


      {favoriteNotice&&<div className="favorite-notice" role="status"><span>★</span>{favoriteNotice}<button onClick={()=>navigateTo('favorites')}>ดูรายการ</button><button aria-label="ปิดข้อความหุ้นโปรด" onClick={()=>setFavoriteNotice('')}><X size={15} /></button></div>}

      {popup && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setPopup(null); }}>
        <section ref={modalRef} tabIndex={-1} className={`modal-card ${popup === 'chart' ? 'chart-modal' : ''} ${popup === 'results' ? 'results-modal' : ''} ${FEATURE_ITEMS.some(([key]) => key === popup) ? 'feature-modal' : ''}`} role="dialog" aria-modal="true" aria-labelledby="popup-title">
          <div className="modal-heading"><div><span className="eyebrow">{popup === 'search' ? 'NUGAOM AI PICK / SYMBOL UNIVERSE' : FEATURE_ITEMS.some(([key]) => key === popup) ? 'NUGAOM AI PICK / CONNECTED WORKSPACE' : 'NUGAOM AI PICK / WORKSPACE'}</span><h2 id="popup-title">{popup === 'search' ? 'ค้นหาสินทรัพย์ 5 ตลาด' : popup === 'watchlist' ? 'หุ้นโปรด' : popup === 'chart' ? `${asset.symbol} · กราฟ` : { scanner: 'ตั้งเงื่อนไขสแกน', membership: 'สิทธิสมาชิก', financial: 'Financial Check', learn: 'เริ่มต้นใช้งาน', roadmap: 'สถานะและแผนพัฒนา', calendar: 'ปฏิทินเศรษฐกิจ', dividends: 'ปันผลหุ้นไทย · XD', results: 'ประวัติ & ผลงานสัญญาณ' }[popup] ?? FEATURE_ITEMS.find(([key]) => key === popup)?.[2] ?? 'เครื่องมือกราฟ'}</h2></div><button className="modal-close" aria-label="ปิดหน้าต่าง" onClick={() => setPopup(null)}><X size={18} /></button></div>
          {ANALYSIS_FEATURE_ITEMS.some(([key]) => key === popup) && <nav className="feature-modal-nav" aria-label="สลับเครื่องมือวิเคราะห์">{ANALYSIS_FEATURE_ITEMS.map(([key, , label]) => { const FeatureIcon = FEATURE_ICONS[key]; return <button key={key} className={popup === key ? 'selected' : ''} onClick={() => setPopup(key)}><span><FeatureIcon size={14} /></span>{label}</button>; })}</nav>}
          {popup === 'watchlist' && (
            <WatchlistModalPanel
              market={market}
              favorites={favorites}
              onSelect={item => {
                setPopup(null);
                selectAsset(item);
              }}
              onToggleFavorite={toggleFavorite}
              onOpenSearch={() => {
                setSymbolQuery('');
                setSymbolCategory('all');
                setPopup('search');
              }}
            />
          )}
          {popup === 'results' && <BacktestPerformanceHub initialMarket={['thai','dr','us'].includes(marketId)?marketId:'thai'} sectionId="modal-results" onSelect={selectLedgerSymbol} authenticated={rights?.authenticated} returnTo={authReturn} />}
          {popup === 'scanner' && (rights?.capabilities?.manualDailyScan && !marketLocked ? <MarketScanner asset={asset} market={market} favorites={favorites} timeframe={timeframe} onSelect={selectAsset} /> : (
            <AccessNotice kind={marketAccess} feature="ตั้งเงื่อนไขสแกน (Swing / EOD)" returnTo={authReturn} loginHref={loginHref}>
                {['thai', 'dr', 'us'].includes(marketId) && (
                  <button
                    type="button"
                    className="feature-primary"
                    onClick={() => {
                      navigateTo('scan-results');
                    }}
                  >
                    ดูผลสแกน {market.label}
                  </button>
                )}
            </AccessNotice>
          ))}
          {popup === 'multi-tf' && <MultiTimeframe asset={asset} onSelectFrame={selectFrame} />}
          {popup === 'volume' && <VolumePulse asset={asset} bars={displayBars} timeframe={timeframe} onOpenScanner={() => setPopup('scanner')} />}
          {popup === 'news' && <NewsFeedState onOpenGuide={() => setPopup('news-guide')} onOpenCalendar={() => setPopup('calendar')} />}
          {popup === 'news-guide' && <NewsGuide onOpenNews={() => setPopup('news')} />}
          {popup === 'financial' && <FinancialCheck />}
          {popup === 'learn' && <LearningPanel onOpen={navigateTo} />}
          {popup === 'roadmap' && <RoadmapPanel onOpen={navigateTo} />}
          {popup === 'calendar' && <CalendarPanel onOpenGuide={() => setPopup('news-guide')} />}
          {popup === 'dividends' && <DividendCalendarPanel />}
          {popup === 'search' && <>
            <label className="modal-search"><span>⌕</span><input autoFocus value={symbolQuery} onChange={event => setSymbolQuery(event.target.value)} placeholder="ค้นหา PTT, AAPL80, EUR/USD, S50, GO, SVF…" /></label>
            <div className="modal-market-pills"><button className={symbolCategory === 'all' ? 'selected' : ''} onClick={() => setSymbolCategory('all')}>ทั้งหมด <small>{ALL_ASSETS.length}</small></button>{MARKETS.map(item => <button key={item.id} className={symbolCategory === item.id ? 'selected' : ''} onClick={() => setSymbolCategory(item.id)}>{item.label} <small>{MARKET_ASSETS[item.id].length}</small></button>)}</div>
            {['us','US_STOCKS','US_ETFS'].includes(symbolCategory)&&<UsAssetTabs value={symbolCategory==='us'?'all':symbolCategory==='US_ETFS'?'etf':'stock'} showAll onChange={value=>setSymbolCategory(value==='all'?'us':value==='etf'?'US_ETFS':'US_STOCKS')}/>}
            <div className="modal-search-count">พบ {searchResults.length} symbols · เลือกแล้วกราฟกับแผงวิเคราะห์จะเปลี่ยนตาม</div>
            <div className="asset-results">{searchResults.map(item => <button key={item.instrumentId} onClick={() => selectAsset(item)}><span className="search-result-identity"><InstrumentLogo asset={item} /><span className="search-result-copy"><strong>{item.symbol}</strong><small>{item.name === item.symbol ? displaySection(item.sectionId) : `${item.name} · ${displaySection(item.sectionId)}`}</small></span></span><span className="asset-result-price">{item.symbol === asset.symbol && hasRealBars ? displayedPrice : item.symbol === asset.symbol && hasRealQuote ? displayedPrice : item.feed === 'settrade-daily' ? 'OHLC' : '—'}<small>{item.feed === 'settrade-daily' ? 'Settrade เมื่อเลือก' : item.feed === 'tfex-quote' ? 'TFEX quote เมื่อเลือก' : item.id === 'us' ? 'กราฟราคา เมื่อเลือก' : item.feed === 'fmp-quote' ? 'FMP เมื่อเลือก' : 'รอฟีดราคา'}</small></span></button>)}{searchResults.length === 0 && <p className="empty-state">ไม่พบสินทรัพย์ในรายการที่กำหนด</p>}</div>
            <p className="modal-footnote">SET100: snapshot 2026 H2 · DR80: snapshot 25 ก.ย. 2026 · mai 50: รายชื่อเริ่มต้น ยังไม่ยืนยันอันดับ Market Cap</p>
          </>}
          {popup === 'chart' && <><CandlestickChart symbol={asset.symbol} timeframe={timeframe} bars={displayBars} analysis={analysis} indicators={chartIndicators} chartStyle={chartStyle} chartRange={chartRange} loading={hasCandleConnection && liveState === 'loading'} unavailable={hasCandleConnection && liveState === 'unavailable'} source={sourceLabel} /><p className="modal-footnote">{hasRealBars ? `แท่ง ${TIMEFRAME_LABELS[timeframe]} จริง ${liveSeries.bars.length.toLocaleString('th-TH')} แท่งจาก ${sourceLabel} · ล่าสุด ${latestBarLabel}` : hasCandleConnection ? 'ยังแสดงแท่งจริงไม่ได้' : 'ยังไม่มีกราฟจากราคาแท่งจริง'}</p></>}
        </section>
      </div>}
    </div>
  );
}
