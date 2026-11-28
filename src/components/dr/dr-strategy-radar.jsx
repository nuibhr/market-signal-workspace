'use client';
import InstrumentLogo from '../monitor/instrument-logo.jsx';
import { pollAfterCompletion } from '../../monitor/poll.mjs';
import { DISCOVERY_INTERVAL_MS } from '../../signals/cadence.mjs';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Activity,
  ArrowUpRight,
  Award,
  BarChart2,
  BookmarkCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Compass,
  DollarSign,
  FileText,
  HelpCircle,
  Landmark,
  Layers,
  ListChecks,
  Loader2,
  PieChart,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
  WalletCards,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  calcIndicativePrice,
  generateMorningSignalSpeech,
  THAI_DIVIDEND_PORTFOLIO_MODEL,
} from '../../dr/strategy-tracker.mjs';
import {
  createSignalSpeaker,
  buildDrMorningBriefSpeech,
  buildDrEveningHomeworkSpeech,
  buildDrSupportResistanceSpeech,
  isEveningHomeworkUnlocked,
  claimScheduledBriefSlot,
  stopAllSignalSpeech,
} from '../../auto-pick/speech.mjs';
import { soundPreference, subscribeSoundPreference, saveSoundPreference, SOUND_PREFERENCE_KEY } from '../../monitor/preferences.mjs';
import { useMonitor } from '../monitor/monitor-provider.jsx';
import styles from './dr-strategy.module.css';
import { requestStrategyFeed } from '../../dr/strategy-client.mjs';
import { radarChartAsset, radarRowsForMarket } from '../../dr/chart-target.mjs';
import { FEATURED_LIMIT, rankedRadarRows, pageRows } from '../../monitor/workflow.mjs';
import { drTradingHoursInfo } from '../../markets/dr-sessions.mjs';
import ScanRules from './scan-rules.jsx';
import SignalWorkflow from './signal-workflow.jsx';
import WholeMarketScans from './whole-market-scans.jsx';
import DecisionDesk from './decision-desk.jsx';
import MarketSectorHeatmap from '../market-command/market-sector-heatmap.jsx';
import MarketCompareLab from '../market-command/market-compare-lab.jsx';
import NugaomSizingLab from '../market-command/nugaom-sizing-lab.jsx';
import MarketXrayDrawer from '../market-command/market-xray-drawer.jsx';
import WeeklyWrapupHub from '../signals/weekly-wrapup-hub.jsx';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getRsiLabel(rsi) {
  if (rsi < 30) return { label: 'Oversold', color: '#10b981' };
  if (rsi > 70) return { label: 'Overbought', color: '#ef4444' };
  if (rsi >= 40 && rsi <= 60) return { label: 'Neutral Zone', color: '#38bdf8' };
  return { label: `RSI ${rsi.toFixed(0)}`, color: '#f59e0b' };
}

// ─── Price Progress Bar (Bloomberg-style Slider) ──────────────────────────────
function PriceProgressBar({ sl, entry, current, tp2 }) {
  const slN = Number(sl) || 0;
  const entryN = Number(entry) || 0;
  const curN = Number(current) || 0;
  const tp2N = Number(tp2) || 0;
  if (!slN || !curN || !tp2N || tp2N <= slN) return null;

  const range = tp2N - slN;
  const nowPct = Math.max(3, Math.min(97, ((curN - slN) / range) * 100));
  const entryPct = Math.max(3, Math.min(97, ((entryN - slN) / range) * 100));

  const inBuyZone = curN <= entryN * 1.01 && curN >= slN;
  const statusText = inBuyZone
    ? 'อยู่ใน Buy Zone (โซนน่าสะสม)'
    : curN > entryN
      ? 'ราคาสูงกว่าจุดเข้า (รอรับย่อตัว)'
      : 'หลุดจุดเข้า (เฝ้าระวัง SL)';

  return (
    <div className={styles.priceProgressWrap}>
      <div className={styles.priceProgressLabelsTop}>
        <span>SL ({slN.toFixed(2)})</span>
        <span>Entry ({entryN.toFixed(2)})</span>
        <span className={styles.nowLabel}>Now ({curN.toFixed(2)})</span>
        <span>TP2 ({tp2N.toFixed(2)})</span>
      </div>
      <div className={styles.priceProgressTrack}>
        <div className={styles.priceProgressGradient} />
        <div
          className={styles.priceProgressEntryDot}
          style={{ left: `${entryPct}%` }}
          title={`Entry Plan: ${entryN.toFixed(2)}`}
        />
        <div
          className={styles.priceProgressNowDot}
          style={{ left: `${nowPct}%` }}
          title={`ราคาปัจจุบัน: ${curN.toFixed(2)}`}
        />
      </div>
      <div className={styles.priceProgressSubLabels}>
        <span>ตำแหน่งราคา: {nowPct.toFixed(0)}% ของกรอบ</span>
        <span style={{ color: inBuyZone ? '#10b981' : '#f59e0b', fontWeight: 600 }}>{statusText}</span>
      </div>
    </div>
  );
}

// ─── Technical Accordion Component ────────────────────────────────────────────
function TechnicalAccordion({ scored, currentPrice }) {
  if (!scored) return null;
  const cam = scored.camarilla;
  const rsiInfo = getRsiLabel(scored.rsi);
  const rsiPct = Math.max(0, Math.min(100, scored.rsi));

  return (
    <div className={styles.techAccordionContent}>
      {/* 1. Structural Trend Matrix */}
      <div className={styles.techSectionBlock}>
        <div className={styles.techSectionHeader}>
          <span className={styles.techSectionTitle}>
            <Activity size={14} /> โครงสร้างแนวโน้มหลัก (Structural Trend Matrix)
          </span>
          <div className={styles.miniScoreBar}>
            <div className={styles.miniScoreTrack}>
              <div className={styles.miniScoreFill} style={{ width: `${(scored.emaScore / 3) * 100}%` }} />
            </div>
            <span className={styles.miniScoreVal}>{scored.emaScore}/3</span>
          </div>
        </div>
        <div className={styles.threeGrid}>
          {[
            { label: 'Trend Fast', val: scored.ema25, active: currentPrice > scored.ema25 },
            { label: 'Trend Mid', val: scored.ema50, active: scored.ema25 > scored.ema50 },
            { label: 'Trend Base', val: scored.ema75, active: scored.ema50 > scored.ema75 },
          ].map((e) => (
            <div key={e.label} className={`${styles.techBox} ${e.active ? styles.techBoxActive : ''}`}>
              <div className={styles.techBoxLabel}>{e.label}</div>
              <div className={`${styles.techBoxVal} ${e.active ? styles.techBoxValPos : ''}`}>
                {e.val?.toFixed(2)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. RSI Section */}
      <div className={styles.techSectionBlock}>
        <div className={styles.techSectionHeader}>
          <span className={styles.techSectionTitle}>
            <BarChart2 size={14} /> โซนพลังงานโมเมนตัม (Momentum Energy Zone)
          </span>
          <div className={styles.miniScoreBar}>
            <div className={styles.miniScoreTrack}>
              <div className={styles.miniScoreFill} style={{ width: `${(scored.rsiScore / 3) * 100}%` }} />
            </div>
            <span className={styles.miniScoreVal}>{scored.rsiScore}/3</span>
          </div>
        </div>
        <div className={styles.rsiGaugeWrap}>
          <div className={styles.rsiTrack}>
            <div className={styles.rsiCursorDot} style={{ left: `${rsiPct}%` }} />
          </div>
          <span className={styles.rsiStatusBadge} style={{ color: rsiInfo.color }}>
            {scored.rsi.toFixed(1)} {rsiInfo.label}
          </span>
        </div>
      </div>

      {/* 3. Directional Capital Flow Section */}
      <div className={styles.techSectionBlock}>
        <div className={styles.techSectionHeader}>
          <span className={styles.techSectionTitle}>
            <TrendingUp size={14} /> ทิศทางกระแสเงินทุนสะสม (Directional Flow Matrix)
          </span>
          <div className={styles.miniScoreBar}>
            <div className={styles.miniScoreTrack}>
              <div className={styles.miniScoreFill} style={{ width: `${(scored.macdScore / 3) * 100}%` }} />
            </div>
            <span className={styles.miniScoreVal}>{scored.macdScore}/3</span>
          </div>
        </div>
        <div className={styles.threeGrid}>
          <div className={styles.techBox}>
            <div className={styles.techBoxLabel}>Flow Fast</div>
            <div className={`${styles.techBoxVal} ${scored.macdLine >= 0 ? styles.techBoxValPos : styles.techBoxValNeg}`}>
              {scored.macdLine > 0 ? '+' : ''}{scored.macdLine.toFixed(4)}
            </div>
          </div>
          <div className={styles.techBox}>
            <div className={styles.techBoxLabel}>Flow Signal</div>
            <div className={styles.techBoxVal}>{scored.signalLine.toFixed(4)}</div>
          </div>
          <div className={`${styles.techBox} ${scored.histogram > 0 ? styles.techBoxActive : ''}`}>
            <div className={styles.techBoxLabel}>Flow Expansion</div>
            <div className={`${styles.techBoxVal} ${scored.histogram >= 0 ? styles.techBoxValPos : styles.techBoxValNeg}`}>
              {scored.histogram > 0 ? '+' : ''}{scored.histogram.toFixed(4)}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Equilibrium Levels Section */}
      <div className={styles.techSectionBlock}>
        <div className={styles.techSectionHeader}>
          <span className={styles.techSectionTitle}>
            <Target size={14} /> ระดับสมดุลราคาเชิงปริมาณ 8 มิติ (Equilibrium Matrix)
          </span>
          <div className={styles.miniScoreBar}>
            <div className={styles.miniScoreTrack}>
              <div className={styles.miniScoreFill} style={{ width: `${(scored.camScore / 4) * 100}%` }} />
            </div>
            <span className={styles.miniScoreVal}>{scored.camScore}/4</span>
          </div>
        </div>
        <div className={styles.camGrid}>
          <div className={styles.camItem}><span className={styles.camR}>R4 (Max Expansion)</span><b>{cam.R4.toFixed(2)}</b></div>
          <div className={styles.camItem}><span className={styles.camR}>R3 (Target 2)</span><b>{cam.R3.toFixed(2)}</b></div>
          <div className={styles.camItem}><span className={styles.camR}>R2 (Target 1)</span><b>{cam.R2.toFixed(2)}</b></div>
          <div className={styles.camItem}><span className={styles.camR}>R1 (Reaction Zone)</span><b>{cam.R1.toFixed(2)}</b></div>
          <div className={`${styles.camItem} ${styles.camPivotItem}`}><span className={styles.camP}>Pivot</span><b>{cam.pivot.toFixed(2)}</b></div>
          <div className={styles.camItem}><span className={styles.camS}>S1 (Reaction Support)</span><b>{cam.S1.toFixed(2)}</b></div>
          <div className={styles.camItem}><span className={styles.camS}>S2 (Accumulation Buffer)</span><b>{cam.S2.toFixed(2)}</b></div>
          <div className={styles.camItem}><span className={styles.camS}>S3 (Prime Buy Zone)</span><b>{cam.S3.toFixed(2)}</b></div>
          <div className={styles.camItem}><span className={styles.camS}>S4 (Structural Invalidation)</span><b>{cam.S4.toFixed(2)}</b></div>
        </div>
      </div>
    </div>
  );
}

const DR_POPULAR_SYMBOLS = ['NVDA80', 'AAPL80', 'TSLA80', 'MSFT80', 'BABA80', 'TENCENT80'];

export default function DrStrategyRadar({ onSelectSymbol, currentMarket = 'dr', resultsRequest = 0, favorites = [], favoritesByMarket = {}, onToggleFavorite, signalAccess = null, voiceAccess = null, telegramVipAccess = null, onOpenStyleScanner, compact = false, visible = true, workspaceView = null, onOpenResults, externalTab = null, onTabChange = null, hideInternalTabs = false, onRowsLoaded = null, onBackFromResults = null }) {
  // Navigation tabs
  const [internalTab, setInternalTab] = useState(currentMarket === 'thai' ? 'thai-scanner' : 'decision');
  const activeTab = externalTab ?? internalTab;
  const setActiveTab = useCallback((nextTab) => {
    setInternalTab(nextTab);
    onTabChange?.(nextTab);
  }, [onTabChange]);
  const [drXrayRow, setDrXrayRow] = useState(null);
  const [drCompareSymbols, setDrCompareSymbols] = useState(['NVDA80', 'AMD80', 'AVGO80', 'MSFT80']);
  const [drSizingPreset, setDrSizingPreset] = useState(null);
  const [drScannerSubView, setDrScannerSubView] = useState('featured');
  const [drWorkflowSubView, setDrWorkflowSubView] = useState('backtest');
  const [showSummary, setShowSummary] = useState(false);
  const isDrTabsIsolated = Boolean(hideInternalTabs && currentMarket !== 'thai');
  const openCompareFor = useCallback((sym) => {
    const clean = String(sym || '').trim().toUpperCase();
    if (clean) {
      setDrCompareSymbols(prev => (prev.includes(clean) ? prev : [clean, ...prev.slice(0, 3)]));
    }
    setActiveTab('dr-bridge');
  }, [setActiveTab]);
  const openSizingFor = useCallback((row) => {
    if (!row?.symbol) return;
    setDrSizingPreset({
      ticker: row.symbol,
      entry: row.scored?.entry ?? row.plan?.entry ?? row.support ?? row.currentDrPrice ?? row.thbPrice ?? row.price,
      stop: row.scored?.sl ?? row.plan?.stopLoss ?? row.stop,
    });
    setActiveTab('sizing');
  }, [setActiveTab]);
  const lastRadarTab = useRef(currentMarket === 'thai' ? 'thai-scanner' : 'decision');
  useEffect(() => { if (workspaceView === 'results') setInternalTab('workflow'); else if (workspaceView === 'radar') setInternalTab(lastRadarTab.current); }, [workspaceView]);
  useEffect(() => { if (activeTab !== 'workflow') lastRadarTab.current = activeTab; }, [activeTab]);
  const [resultsMarket, setResultsMarket] = useState(currentMarket);
  const [resultsView, setResultsView] = useState(null);
  const [resultSnapshots, setResultSnapshots] = useState({});
  const receiveResults = useCallback(snapshot => setResultSnapshots(previous => ({ ...previous, [snapshot.market]: snapshot })), []);
  const openResults = market => { if (compact && onOpenResults) { onOpenResults(); return; } setResultsMarket(market); setResultsView(previous => ({ scope: 'closed', sequence: (previous?.sequence ?? 0) + 1 })); setActiveTab('workflow'); };
  useEffect(() => { if (resultsRequest > 0) { setResultsMarket(currentMarket); setResultsView(previous => ({ scope: 'closed', sequence: (previous?.sequence ?? 0) + 1 })); setInternalTab('workflow'); } }, [resultsRequest, currentMarket]);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'bullish' | 'buyzone' | 'highscore'
  const [ledgerFilter, setLedgerFilter] = useState('all'); // 'all' | 'dr' | 'thai' | 'buyzone' | 'tp' | 'sl'
  const [searchQuery, setSearchQuery] = useState('');
  const [allScanQuery, setAllScanQuery] = useState('');
  const [allScanPage, setAllScanPage] = useState(1);
  const [personalPage, setPersonalPage] = useState(1);
  const [expandedSymbol, setExpandedSymbol] = useState(null);
  const [addedPicks, setAddedPicks] = useState([]);

  // Scanning & Integration State
  const [isScanning, setIsScanning] = useState(false);
  const [scanType, setScanType] = useState('dr'); // 'dr' | 'thai'
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStep, setScanStep] = useState('');
  const [lastScanTime, setLastScanTime] = useState('ยังไม่สแกน');
  const [toastData, setToastData] = useState(null);
  const [marketClock, setMarketClock] = useState('09:00:00');

  // Voice Alert & Speech Synthesis State
  const monitor = useMonitor();
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechState, setSpeechState] = useState('idle');
  const speakerRef = useRef(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      let storage; try { storage = window.localStorage; } catch { }
      setVoiceEnabled(soundPreference(storage));
      speakerRef.current = createSignalSpeaker(window, (state) => {
        setSpeechState(state);
      });
      const unsubscribe = subscribeSoundPreference((next) => {
        setVoiceEnabled(next);
        if (!next) {
          speakerRef.current?.stop();
          stopAllSignalSpeech(window);
        }
      });
      return () => {
        unsubscribe();
        speakerRef.current?.stop();
      };
    }
  }, []);

  useEffect(() => {
    if (monitor && typeof monitor.enabled === 'boolean') {
      setVoiceEnabled(monitor.enabled);
      if (!monitor.enabled) {
        speakerRef.current?.stop();
        stopAllSignalSpeech(window);
      }
    }
  }, [monitor?.enabled]);

  // Sync internalTab when currentMarket prop changes or workspaceView changes (unless externally controlled)
  useEffect(() => {
    if (workspaceView === 'results') {
      setInternalTab('workflow');
    } else if (externalTab == null) {
      setInternalTab(currentMarket === 'thai' ? 'thai-scanner' : 'decision');
    }
    setResultsMarket(currentMarket);
  }, [currentMarket, workspaceView, externalTab]);

  useEffect(() => {
    if (workspaceView === 'results') {
      setInternalTab('workflow');
    }
  }, [workspaceView]);

  useEffect(() => { if (!visible || workspaceView === 'results') speakerRef.current?.stop(); }, [visible, workspaceView]);

  // Live market clock
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setMarketClock(now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Dismiss toast after 4.5s
  useEffect(() => {
    if (toastData) {
      const timer = setTimeout(() => setToastData(null), 4500);
      return () => clearInterval(timer);
    }
  }, [toastData]);

  // Live Data & Persisted Picks Integration (100% Real Market Data, No Static Mockups)
  const [liveData, setLiveData] = useState(null);
  const [feedError, setFeedError] = useState('');
  const [isPicksInitialized, setIsPicksInitialized] = useState(false);

  // Read the shared ten-minute feed while visible; no overlapping requests.
  useEffect(() => {
    if (!visible || workspaceView === 'results') return;
    const controller = new AbortController();
    let mounted = true;
    const loadFeed = async () => {
      try {
        const data = await requestStrategyFeed({ market: currentMarket, signal: controller.signal });
        if (mounted) { setLiveData(data); setFeedError(''); }
      } catch (error) { if (mounted) setFeedError(error.message); }
    };
    const stop = pollAfterCompletion(loadFeed, { intervalMs: DISCOVERY_INTERVAL_MS });
    return () => { mounted = false; controller.abort(); stop(); };
  }, [visible, workspaceView, signalAccess, currentMarket]);

  useEffect(() => {
    if (liveData?.updatedAt) setLastScanTime(new Date(liveData.updatedAt).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }) + ' น.');
    if (liveData?.liveUsdThb) setCalcFxRate(liveData.liveUsdThb);
    if (currentMarket === 'dr' && Array.isArray(liveData?.scoredDRs)) {
      onRowsLoaded?.(liveData.scoredDRs);
    }
  }, [liveData, currentMarket, onRowsLoaded]);

  // Arbitrage Calculator inputs (Live real defaults)
  const [calcUnderlying, setCalcUnderlying] = useState('');
  const [calcFxRate, setCalcFxRate] = useState('');
  const [calcRatio, setCalcRatio] = useState(1000);
  const [calcMarketDr, setCalcMarketDr] = useState('');

  const scoredDRs = currentMarket === 'dr' ? (liveData?.scoredDRs ?? []) : [];
  const scoredThaiStocks = currentMarket === 'thai' ? (liveData?.scoredThaiStocks ?? []) : [];
  const liveDividendStocks = currentMarket === 'thai' ? (liveData?.liveDividendStocks ?? []) : [];

  const [drDoctorInput, setDrDoctorInput] = useState('NVDA80');
  const [drDoctorActiveSymbol, setDrDoctorActiveSymbol] = useState('NVDA80');
  const [drDoctorRemoteRow, setDrDoctorRemoteRow] = useState(null);
  const [drDoctorBusy, setDrDoctorBusy] = useState(false);
  const [drDoctorNotFound, setDrDoctorNotFound] = useState(false);
  const [drFeaturedLiveRows, setDrFeaturedLiveRows] = useState([]);
  const [drRoundTab, setDrRoundTab] = useState(() => {
    const bkkNow = new Date(Date.now() + 7 * 3600 * 1000);
    const mins = bkkNow.getUTCHours() * 60 + bkkNow.getUTCMinutes();
    if (mins >= 16 * 60 + 30 || mins < 6 * 60) return 'evening';
    return 'morning';
  });
  const [lastDrSpokenText, setLastDrSpokenText] = useState('');

  useEffect(() => {
    if (currentMarket !== 'dr' || !visible) return;
    let cancelled = false;
    fetch(`/api/stock-doctor?symbols=${DR_POPULAR_SYMBOLS.join(',')}&market=dr`, { cache: 'no-store' })
      .then(r => r.json())
      .then(j => {
        if (!cancelled && Array.isArray(j?.rows) && j.rows.length > 0) {
          setDrFeaturedLiveRows(j.rows);
        }
      })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [currentMarket, visible]);

  useEffect(() => {
    if (currentMarket !== 'dr' || !visible) return;
    const sym = (drDoctorActiveSymbol || 'NVDA80').toUpperCase().trim().replace(/\.BK$/i, '');
    if (!sym) return;
    let cancelled = false;
    setDrDoctorBusy(true);
    setDrDoctorNotFound(false);
    fetch(`/api/stock-doctor?symbol=${encodeURIComponent(sym)}&market=dr`, { cache: 'no-store' })
      .then(async r => {
        const j = await r.json();
        if (cancelled) return;
        if (r.ok && j?.row && Number.isFinite(j.row.price)) {
          setDrDoctorRemoteRow(j.row);
          setDrDoctorNotFound(false);
        } else {
          setDrDoctorRemoteRow(null);
          setDrDoctorNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) setDrDoctorNotFound(false);
      })
      .finally(() => {
        if (!cancelled) setDrDoctorBusy(false);
      });
    return () => { cancelled = true; };
  }, [drDoctorActiveSymbol, currentMarket, visible]);

  const speakDrText = useCallback((text) => {
    if (voiceAccess === false) {
      setToastData({
        title: '🔒 เสียงพากย์สดเฉพาะสมาชิก PRO VIP (฿399/ด.)',
        desc: 'แพ็กเกจ BASIC และช่วงทดลองฟรีไม่รวมเสียงแจ้งเตือนสด อัปเกรดได้ที่หน้าบัญชีของคุณ (/account#membership-plans)',
        type: 'info',
      });
      return;
    }
    let storage; try { storage = window.localStorage; } catch { }
    const isSoundOn = monitor ? monitor.enabled : (voiceEnabled && soundPreference(storage));
    if (!text || !speakerRef.current || !isSoundOn) {
      if (!isSoundOn && text) {
        setToastData({
          title: '🔇 ปิดเสียงแจ้งเตือนอยู่',
          desc: 'หากต้องการฟังเสียง กรุณากดเปิดเสียงที่มุมบนขวา ↗ ก่อนนะคะ',
          type: 'info',
        });
      }
      return;
    }
    setLastDrSpokenText(text);
    speakerRef.current.unlock?.();
    speakerRef.current.play(text);
  }, [voiceEnabled, monitor, voiceAccess]);

  const drPlaybookSource = useMemo(() => {
    const baseList = scoredDRs && scoredDRs.length > 0 ? scoredDRs : drFeaturedLiveRows;
    return (baseList || []).map((d) => {
      const thbPrice = d.currentDrPrice ?? d.drPrice ?? d.price ?? 0;
      const fairThb = d.bridge?.fairPriceThb ?? d.fairPrice ?? thbPrice;
      const diffPct = d.bridge?.diffPct ?? d.diffPct ?? 0;
      const support = d.plan?.entry ?? d.scored?.entry ?? Number((thbPrice * 0.985).toFixed(2));
      const stop = d.plan?.stopLoss ?? d.scored?.sl ?? Number((support * 0.94).toFixed(2));
      const target1 = d.plan?.minimumTarget ?? d.scored?.tp1 ?? Number((support * 1.08).toFixed(2));
      const target2 = d.plan?.target2 ?? d.scored?.tp2 ?? Number((support * 1.14).toFixed(2));
      return {
        symbol: d.symbol,
        name: d.name,
        underlyingUsd: d.underlyingUsd,
        thbPrice,
        fairThb,
        diffPct,
        support,
        stop,
        target1,
        target2,
        score: d.scored?.totalScore ?? 12,
      };
    });
  }, [scoredDRs, drFeaturedLiveRows]);

  const drMorningPicks = useMemo(() => drPlaybookSource.slice(0, 3), [drPlaybookSource]);
  const drMorningSymbols = useMemo(() => new Set(drMorningPicks.map((p) => p.symbol)), [drMorningPicks]);
  const drEveningCandidates = useMemo(
    () => drPlaybookSource.filter((p) => !drMorningSymbols.has(p.symbol)),
    [drPlaybookSource, drMorningSymbols]
  );
  const drEveningPicks = useMemo(
    () => (drEveningCandidates.length > 0 ? drEveningCandidates : drPlaybookSource).slice(0, 3),
    [drEveningCandidates, drPlaybookSource]
  );
  const drEveningTimeStatus = useMemo(() => isEveningHomeworkUnlocked(), [scoredDRs]);
  const [fullBacktest, setFullBacktest] = useState(null);

  useEffect(() => {
    if (!visible) return undefined;
    const btMarket = currentMarket === 'thai' ? 'thai' : 'dr';
    const controller = new AbortController();
    fetch(`/api/backtest?market=${btMarket}`, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (r.ok && body?.trackRecord && !controller.signal.aborted) {
          setFullBacktest(body.trackRecord);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [currentMarket, visible]);

  // Scheduled-only DR voice briefing: fires ONCE per scheduled time window (08:00 / 17:30), never on tab clicks
  useEffect(() => {
    if (currentMarket !== 'dr' || !visible || !drMorningPicks.length) return undefined;
    const checkScheduledDrBrief = () => {
      if (voiceAccess === false) return;
      let ls; try { ls = window.localStorage; } catch { }
      const isSoundOn = monitor ? monitor.enabled : (voiceEnabled && soundPreference(ls));
      if (!isSoundOn || !speakerRef.current) return;
      const claimed = claimScheduledBriefSlot('dr', new Date(), ls);
      if (!claimed) return;
      const text = claimed.slot === 'evening'
        ? buildDrEveningHomeworkSpeech(drEveningPicks, { drMorningPicks })
        : buildDrMorningBriefSpeech(drMorningPicks);
      setLastDrSpokenText(text);
      speakerRef.current.play(text);
    };
    checkScheduledDrBrief();
    const timer = setInterval(checkScheduledDrBrief, 60000);
    return () => clearInterval(timer);
  }, [currentMarket, visible, drMorningPicks, drEveningPicks, voiceAccess, voiceEnabled, monitor]);

  const activeDrDoctor = useMemo(() => {
    const sym = (drDoctorActiveSymbol || 'NVDA80').toUpperCase().trim().replace(/\.BK$/i, '');
    const live =
      (drDoctorRemoteRow?.symbol === sym ? drDoctorRemoteRow : null) ||
      (scoredDRs || []).find((d) => d.symbol === sym) ||
      (drFeaturedLiveRows || []).find((d) => d.symbol === sym) ||
      null;
    if (!live) return null;
    const curP = live.currentDrPrice ?? live.drPrice ?? live.price ?? 0;
    const fairP = live.bridge?.fairPriceThb ?? live.fairPrice ?? curP;
    const spread = live.bridge?.diffPct ?? live.diffPct ?? 0;
    const entry = live.plan?.entry ?? live.scored?.entry ?? curP;
    const sl = live.plan?.stopLoss ?? live.scored?.sl ?? (entry * 0.94);
    const tp1 = live.plan?.minimumTarget ?? live.scored?.tp1 ?? (entry * 1.08);
    const rr = live.riskReward || (live.scored?.riskReward ? `1 : ${live.scored.riskReward}` : '1 : 2.0');
    const spreadStatus =
      live.spreadStatus ||
      (live.bridge
        ? spread < -0.5
          ? '🟢 DISCOUNT (ถูกกว่าหุ้นแม่ มีแต้มต่อ Arbitrage)'
          : spread > 2.0
            ? '⚠️ HIGH PREMIUM (แพงกว่าหุ้นแม่ ระวังไล่ราคา)'
            : '⚖️ FAIR (สอดคล้องราคาหุ้นแม่ตามจริง)'
        : `⚖️ ราคาตลาดจริง (${live.priceDay || live.dataAsOf?.slice(0, 10) || 'ล่าสุด'})`);
    return {
      symbol: live.symbol,
      name: live.name || `${live.symbol} Depositary Receipt`,
      underlyingUsd: live.underlyingUsd ?? null,
      currency: live.currency ?? 'USD',
      priceDay: live.priceDay || live.dataAsOf?.slice(0, 10) || null,
      currency: live.currency ?? 'USD',
      priceDay: live.priceDay || live.dataAsOf?.slice(0, 10) || null,
      tradingHours: live.tradingHours || drTradingHoursInfo(live.symbol),
      drPrice: curP,
      fairPrice: fairP,
      diffPct: spread,
      tradingHours: live.tradingHours || drTradingHoursInfo(live.symbol),
      status: spreadStatus,
      buyZone: live.buyZone || `${(entry * 0.985).toFixed(2)} - ${Number(entry).toFixed(2)} ฿`,
      sl: Number(sl).toFixed(2),
      tp1: Number(tp1).toFixed(2),
      riskReward: rr,
      diagnosis:
        live.diagnosis ||
        live.scored?.reason ||
        `ราคาตลาดจริง ${curP.toFixed(2)} ฿ (${live.priceDay || live.dataAsOf?.slice(0, 10) || 'ล่าสุด'}) · วาง Stop Loss ที่ ${Number(sl).toFixed(2)} ฿ เป้าหมาย ${Number(tp1).toFixed(2)} ฿`,
    };
  }, [drDoctorActiveSymbol, drDoctorRemoteRow, scoredDRs, drFeaturedLiveRows]);

  const topMorningThai = useMemo(() => {
    if (currentMarket !== 'thai') return [];
    if (liveData?.topMorningThai?.length) return liveData.topMorningThai;
    return scoredThaiStocks
      .filter((s) => s.scored?.totalScore >= 8)
      .slice(0, 2)
      .map((s) => ({
        symbol: s.symbol,
        name: s.name,
        market: 'SET',
        currentPrice: s.currentPrice,
        entry: s.scored.entry,
        tp1: s.scored.tp1,
        tp2: s.scored.tp2,
        sl: s.scored.sl,
        status: s.currentPrice <= s.scored.entry * 1.01 ? 'In Buy Zone' : 'Waiting',
        statusThai: s.currentPrice <= s.scored.entry * 1.01 ? 'อยู่ในโซนซื้อ S2-S3' : 'รอรับย่อตัว',
        riskReward: s.scored.riskReward,
        changePct: s.changePct,
      }));
  }, [liveData, scoredThaiStocks, currentMarket]);

  const topMorningDr = useMemo(() => {
    if (currentMarket !== 'dr') return [];
    if (liveData?.topMorningDr?.length) return liveData.topMorningDr;
    return scoredDRs
      .filter((s) => s.scored?.totalScore >= 8)
      .slice(0, 2)
      .map((s) => ({
        symbol: s.symbol,
        name: s.name,
        market: 'DR80',
        currentPrice: s.currentDrPrice,
        entry: s.scored.entry,
        tp1: s.scored.tp1,
        tp2: s.scored.tp2,
        sl: s.scored.sl,
        status: s.currentDrPrice <= s.scored.entry * 1.01 ? 'In Buy Zone' : 'Waiting',
        statusThai: s.currentDrPrice <= s.scored.entry * 1.01 ? 'อยู่ในโซนซื้อ S2-S3' : 'รอรับย่อตัว',
        riskReward: s.scored.riskReward,
        changePct: s.changePct,
      }));
  }, [liveData, scoredDRs, currentMarket]);

  const drGuardStats = useMemo(() => {
    if (currentMarket !== 'dr' || !scoredDRs.length) return null;
    const premiumCount = scoredDRs.filter((d) => d.bridge?.status === 'PREMIUM' || ((d.bridge?.diffPct ?? 0) > 1.5)).length;
    const discountCount = scoredDRs.filter((d) => d.bridge?.status === 'DISCOUNT' || ((d.bridge?.diffPct ?? 0) < -1.5)).length;
    const fairCount = scoredDRs.filter((d) => d.bridge?.status === 'FAIR' || (Math.abs(d.bridge?.diffPct ?? Infinity) <= 1.5)).length;
    return { premiumCount, discountCount, fairCount, total: scoredDRs.length };
  }, [currentMarket, scoredDRs]);

  const topDrFocus = useMemo(() => {
    if (currentMarket !== 'dr' || !scoredDRs.length) return [];
    return [...scoredDRs]
      .filter((d) => d.scored?.entry && d.scored?.sl && d.scored?.tp1)
      .sort((a, b) => {
        const scoreDiff = (b.scored?.totalScore ?? 0) - (a.scored?.totalScore ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        const diffA = Math.abs(a.bridge?.diffPct ?? 0);
        const diffB = Math.abs(b.bridge?.diffPct ?? 0);
        return diffA - diffB;
      })
      .slice(0, 3);
  }, [currentMarket, scoredDRs]);

  const allMorningSignals = useMemo(() => {
    if (liveData?.allMorningSignals?.length) return radarRowsForMarket(liveData.allMorningSignals, currentMarket);
    return [...topMorningThai, ...topMorningDr];
  }, [liveData, topMorningThai, topMorningDr, currentMarket]);

  // Tracked Picks Ledger State (Loaded from localStorage or populated with live scan results)
  const [trackedPicks, setTrackedPicks] = useState([]);
  const marketPicks = useMemo(() => radarRowsForMarket(trackedPicks, currentMarket), [trackedPicks, currentMarket]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('nugaom_tracked_picks');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTrackedPicks(parsed);
          setIsPicksInitialized(true);
          return;
        }
      }
    } catch { }

    if (liveData?.autoTrackedPicks?.length && !isPicksInitialized) {
      setTrackedPicks(liveData.autoTrackedPicks);
      setIsPicksInitialized(true);
      try {
        localStorage.setItem('nugaom_tracked_picks', JSON.stringify(liveData.autoTrackedPicks));
      } catch { }
    }
  }, [liveData, isPicksInitialized]);

  // Dynamically update trackedPicks current prices and returns with live data
  useEffect(() => {
    if (!liveData || !trackedPicks.length) return;
    const drMap = new Map((liveData.scoredDRs || []).map((d) => [d.symbol, d]));
    const thaiMap = new Map((liveData.scoredThaiStocks || []).map((t) => [t.symbol, t]));

    setTrackedPicks((prev) => {
      let changed = false;
      const updated = prev.map((p) => {
        const match = p.market === 'SET' ? thaiMap.get(p.symbol) : drMap.get(p.symbol);
        if (!match) return p;
        const cur = match.currentDrPrice ?? p.currentPrice;
        const ret = Math.round(((cur - p.entryPrice) / p.entryPrice) * 10000) / 100;
        const status = p.status; // Personal watch plans never produce server-side fills or closed outcomes.

        if (cur !== p.currentPrice || ret !== p.returnPct || status !== p.status) {
          changed = true;
          return { ...p, currentPrice: cur, returnPct: ret, status };
        }
        return p;
      });
      if (changed) {
        try { localStorage.setItem('nugaom_tracked_picks', JSON.stringify(updated)); } catch { }
      }
      return changed ? updated : prev;
    });
  }, [liveData]);

  const resultKpis = (scan, snapshot) => {
    const summary = snapshot?.status === 'available' && snapshot.summary?.closed ? snapshot.summary : null;
    return {
      active: scan?.active ?? '—', hitTp: summary ? summary.wins : (scan?.hitTp ?? '—'), hitSl: summary ? summary.losses : (scan?.hitSl ?? '—'), nearTp: summary ? summary.flat : (scan?.nearTp ?? '—'),
      winRate: summary ? `${summary.winRate.toFixed(1)}%` : (scan?.winRate ?? '—'), avgReturn: summary ? `${summary.averageReturnPercent >= 0 ? '+' : ''}${summary.averageReturnPercent.toFixed(2)}%` : (scan?.avgReturn ?? '—')
    };
  };
  const drKpis = resultKpis(liveData?.drKpis, resultSnapshots.dr);
  const thaiKpis = resultKpis(liveData?.thaiKpis, resultSnapshots.thai);

  // Audio Voice Playback Handlers
  const handlePlayMorningBriefing = () => {
    if (voiceAccess === false) {
      setToastData({
        title: '🔒 เสียงพากย์สดเฉพาะสมาชิก PRO VIP (฿399/ด.)',
        desc: 'แพ็กเกจ BASIC และช่วงทดลองฟรีไม่รวมเสียงแจ้งเตือนสด อัปเกรดได้ที่ /account#membership-plans',
        type: 'info',
      });
      return;
    }
    let storage; try { storage = window.localStorage; } catch { }
    const isSoundOn = monitor ? monitor.enabled : (voiceEnabled && soundPreference(storage));
    if (!speakerRef.current || !isSoundOn) {
      if (!isSoundOn) {
        setToastData({
          title: '🔇 ปิดเสียงแจ้งเตือนอยู่',
          desc: 'หากต้องการฟังเสียง กรุณากดเปิดเสียงที่มุมบนขวา ↗ ก่อนนะคะ',
          type: 'info',
        });
      }
      return;
    }
    speakerRef.current.unlock?.();
    const text = generateMorningSignalSpeech({
      thaiPicks: topMorningThai,
      drPicks: topMorningDr,
    });
    speakerRef.current.play(text);
    setToastData({
      title: 'กำลังอ่านสรุปสัญญาณเช้านี้ 🔊',
      desc: 'ระบบกำลังอ่านสรุปราคาเข้า TP SL และสถานะของหุ้นไทยและ DR ประจำวันจากข้อมูลจริง',
      type: 'info',
    });
  };

  const handleSpeakSingle = (p) => {
    if (voiceAccess === false) {
      setToastData({
        title: '🔒 เสียงพากย์สดเฉพาะสมาชิก PRO VIP (฿399/ด.)',
        desc: 'แพ็กเกจ BASIC และช่วงทดลองฟรีไม่รวมเสียงแจ้งเตือนสด อัปเกรดได้ที่ /account#membership-plans',
        type: 'info',
      });
      return;
    }
    let storage; try { storage = window.localStorage; } catch { }
    const isSoundOn = monitor ? monitor.enabled : (voiceEnabled && soundPreference(storage));
    if (!speakerRef.current || !isSoundOn) {
      if (!isSoundOn) {
        setToastData({
          title: '🔇 ปิดเสียงแจ้งเตือนอยู่',
          desc: 'หากต้องการฟังเสียง กรุณากดเปิดเสียงที่มุมบนขวา ↗ ก่อนนะคะ',
          type: 'info',
        });
      }
      return;
    }
    speakerRef.current.unlock?.();
    const text = `สัญญาณ ${p.symbol} ตลาด ${p.market === 'SET' ? 'หุ้นไทย' : 'DR'} ราคาเข้า ${p.entry.toFixed(2)} บาท เป้าหมายทำกำไร ${p.tp1.toFixed(2)} บาท ตัดขาดทุน ${p.sl.toFixed(2)} บาท สถานะ ${p.statusThai || p.status}`;
    speakerRef.current.play(text);
    setToastData({
      title: `อ่านสัญญาณ ${p.symbol} 🔊`,
      desc: `เข้า: ${p.entry.toFixed(2)} | TP: ${p.tp1.toFixed(2)} | SL: ${p.sl.toFixed(2)} | ${p.statusThai || p.status}`,
      type: 'info',
    });
  };

  // Filtered DRs
  const filteredDRs = useMemo(() => {
    return scoredDRs.filter((item) => {
      const matchesSearch =
        item.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.underlying?.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (filterMode === 'bullish') {
        return item.scored?.emaAligned || item.scored?.emaScore >= 2;
      }
      if (filterMode === 'buyzone') {
        return item.scored?.camScore === 4;
      }
      if (filterMode === 'highscore') {
        return item.scored?.totalScore >= 10;
      }
      return true;
    });
  }, [scoredDRs, searchQuery, filterMode]);

  // Filtered Thai Stocks
  const filteredThaiStocks = useMemo(() => {
    return scoredThaiStocks.filter((item) => {
      const matchesSearch =
        item.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.sector?.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (filterMode === 'bullish') {
        return item.scored?.emaAligned || item.scored?.emaScore >= 2;
      }
      if (filterMode === 'buyzone') {
        return item.scored?.camScore === 4;
      }
      if (filterMode === 'highscore') {
        return item.scored?.totalScore >= 10;
      }
      return true;
    });
  }, [scoredThaiStocks, searchQuery, filterMode]);

  // Filtered Tracked Picks in Ledger
  const allScans = pageRows(rankedRadarRows([...scoredThaiStocks, ...scoredDRs]).filter(item => `${item.symbol} ${item.name}`.toLowerCase().includes(allScanQuery.toLowerCase())), allScanPage);
  const showAllScans = () => { setAllScanQuery(''); setAllScanPage(1); setActiveTab('all-scans'); };

  const filteredTrackedPicks = useMemo(() => {
    return marketPicks.filter((p) => {
      if (ledgerFilter === 'dr') return p.market === 'DR80';
      if (ledgerFilter === 'thai') return p.market === 'SET';
      if (ledgerFilter === 'buyzone') return p.status === 'In Buy Zone';
      if (ledgerFilter === 'tp') return p.status === 'Hit TP1' || p.status === 'Hit TP2';
      if (ledgerFilter === 'sl') return p.status === 'Hit SL';
      return true;
    });
  }, [marketPicks, ledgerFilter]);

  const personalRows = pageRows(filteredTrackedPicks, personalPage);

  // Live calculation for Arbitrage sandbox
  const liveArbitrage = useMemo(() => {
    if (![calcUnderlying, calcFxRate, calcRatio, calcMarketDr].every(v => Number(v) > 0)) return null;
    return calcIndicativePrice({
      underlyingUsd: Number(calcUnderlying),
      usdThbRate: Number(calcFxRate),
      conversionRatio: Number(calcRatio),
      currentDrPrice: Number(calcMarketDr),
    });
  }, [calcUnderlying, calcFxRate, calcRatio, calcMarketDr]);

  const handleTriggerScan = async (targetType = 'dr') => {
    if (isScanning) return;
    setIsScanning(true); setScanType(targetType); setScanProgress(20);
    setScanStep('กำลังอ่านผล Radar ล่าสุดจากเซิร์ฟเวอร์ · อัปเดตรอบละ 10 นาที…');
    try {
      const fresh = await requestStrategyFeed({ market: currentMarket, refresh: true, signal: AbortSignal.timeout(60000) });
      setLiveData(fresh); setFeedError('');
      const coverage = fresh.coverage[targetType];
      if (!coverage.available) throw Error('ยังไม่มีแท่งปิดสำหรับตลาดนี้ กรุณาลองใหม่เมื่อแหล่งข้อมูลพร้อม');
      setScanProgress(100);
      const missing = fresh.unavailable.filter(i => i.market === targetType).map(i => i.symbol);
      setToastData({
        title: `โหลดผล${targetType === 'thai' ? 'หุ้นไทย' : ' DR'}ล่าสุดแล้ว`,
        desc: `มีผล ${coverage.available}/${coverage.total} ตัว · ใช้ผลร่วมกันรอบละ 10 นาที${missing.length ? ' · ข้อมูลไม่พร้อม: ' + missing.join(', ') : ''}`, type: 'success'
      });

    } catch (error) { setFeedError(error.message); setToastData({ title: 'ยังโหลดผลไม่สำเร็จ', desc: error.message, type: 'error' }); }
    finally { setIsScanning(false); }
  };

  const handleTogglePick = (item, marketType = 'DR80') => {
    const symbol = item.symbol;
    const isAlreadyIn = trackedPicks.some((p) => p.symbol === symbol);

    if (isAlreadyIn) {
      setTrackedPicks((prev) => {
        const updated = prev.filter((p) => p.symbol !== symbol);
        try {
          localStorage.setItem('nugaom_tracked_picks', JSON.stringify(updated));
        } catch { }
        return updated;
      });
      setToastData({
        title: `นำ ${symbol} ออกจากบันทึก Picks`,
        desc: 'ปรับปรุงรายการติดตามเรียบร้อยแล้ว',
        type: 'info',
      });
    } else {
      const newEntry = {
        id: `custom_${Date.now()}`,
        symbol: item.symbol,
        name: item.name,
        market: marketType,
        entryPrice: item.scored.entry,
        currentPrice: item.currentDrPrice,
        tp1: item.scored.tp1,
        tp2: item.scored.tp2,
        sl: item.scored.sl,
        status: item.currentDrPrice <= item.scored.entry * 1.01 ? 'In Buy Zone' : 'Waiting',
        returnPct: Math.round(((item.currentDrPrice - item.scored.entry) / item.scored.entry) * 10000) / 100,
        riskReward: item.scored.riskReward,
        date: 'บันทึกใหม่วันนี้',
      };
      setTrackedPicks((prev) => {
        const updated = [newEntry, ...prev];
        try {
          localStorage.setItem('nugaom_tracked_picks', JSON.stringify(updated));
        } catch { }
        return updated;
      });
      setToastData({
        title: `เพิ่ม ${symbol} เข้า ${marketType === 'SET' ? 'หุ้นไทย' : 'DR'} Picks แล้ว! 🎯`,
        desc: `เข้า: ${item.scored.entry.toFixed(2)} | TP1: ${item.scored.tp1.toFixed(2)} | SL: ${item.scored.sl.toFixed(2)}`,
        type: 'success',
      });
    }
  };

  const handleGoToChart = (item) => {
    const asset = radarChartAsset(item);
    if (!asset) { setToastData({ title: 'ยังเปิดกราฟไม่ได้', desc: 'ไม่พบสินทรัพย์นี้ในตลาดที่รองรับ', type: 'error' }); return; }
    if (onSelectSymbol) onSelectSymbol(asset);
    else window.location.assign(`/${asset.id}?symbol=${encodeURIComponent(asset.symbol)}#chart-panel`);
  };

  return (
    <section id="section-radar" className={`${styles.container} ${compact ? styles.compactContainer : ''}`} aria-label={currentMarket === 'thai' ? 'Thai Strategy Radar' : 'DR Strategy Radar'}>
      {compact && <header className={styles.compactIntro}><h2>{workspaceView === 'results' ? 'Trade Ledger · บันทึกผล 100 ไม้ล่าสุด' : 'Thai Strategy Radar · แผนกลยุทธ์'}</h2>{workspaceView !== 'results' && <button type="button" aria-expanded={showSummary} onClick={() => setShowSummary(v => !v)}>{showSummary ? 'ซ่อนสรุปเสียงวิเคราะห์' : '🔊 สรุปเสียง / วิเคราะห์เช้า'}</button>}</header>}
      <div hidden={compact && workspaceView === 'results'} className={styles.feedNotice} role="status" aria-live="polite">
        {feedError || (liveData ? `ผลสแกนแท่งปิดรายวัน · ${currentMarket === 'thai' ? 'หุ้นไทย' : 'DR'} ${liveData.coverage[currentMarket].available}/${liveData.coverage[currentMarket].total} · ${liveData.feedSource}` : 'กำลังโหลดข้อมูลสแกน…')}
        {feedError.includes('สมาชิก') && <a href="/account#membership-plans">ดูแพ็กเกจ / เข้าสู่ระบบ ↗</a>}
        {liveData?.unavailable?.some(i => i.market === currentMarket) && <span>ข้อมูลไม่พร้อม: {liveData.unavailable.filter(i => i.market === currentMarket).map(i => i.symbol).join(', ')} · ไม่ใช้ราคาสมมติคำนวณ</span>}
      </div>
      {/* Toast Notification */}
      {toastData && (
        <div className={styles.toastWrap} role="status">
          <div className={styles.toastIconBox}>
            <CheckCircle2 size={20} />
          </div>
          <div className={styles.toastContent}>
            <div className={styles.toastTitle}>{toastData.title}</div>
            <div className={styles.toastDesc}>{toastData.desc}</div>
          </div>
          <button
            type="button"
            onClick={() => setToastData(null)}
            className={styles.toastCloseBtn}
            aria-label="ปิดแจ้งเตือน"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div hidden={compact && !showSummary || compact && workspaceView === 'results'}>
        {/* Header Banner (omitted in isolated DR tab view since DrWorkspaceNav provides hero header) */}
        {!isDrTabsIsolated && <div className={styles.heroHeader}>
          <div className={styles.heroLeft}>
            <div className={styles.badgePill}>
              <Sparkles size={14} className="text-amber-400" />
              <span>{currentMarket === 'thai' ? 'THAI EQUITIES STRATEGY RADAR' : 'DR STRATEGY RADAR'}</span>
            </div>
            <h2 className={styles.title}>
              {currentMarket === 'thai' ? 'Thai Strategy Radar' : 'DR Strategy Radar'} <span>รู้จังหวะ รู้ความเสี่ยง ติดตามได้ทั้งวัน</span>
            </h2>
            <p className={styles.subtitle}>
              เลือกวางแผน Swing หลายวัน หรือเช็กราคาระหว่างวันจากหุ้นโปรด พร้อมเหตุผลที่ยังต้องรอและงบเสี่ยงต่อไม้
              ส่วน Radar รายวันเป็นเครื่องมือศึกษาประกอบ แยกจากไม้ที่ระบบประกาศและติดตามจริง
            </p>
          </div>

          <div className={styles.heroRight}>
            <div className={styles.statsGrid}>
              {currentMarket === 'dr' && <div className={styles.statBox}>
                <span className={styles.statLabel}>DR Universe</span>
                <strong className={styles.statVal}>{liveData?.coverage.dr.total ?? '—'} Tickers</strong>
                <small className={styles.statNote}>DR80 &amp; DR23</small>
              </div>}
              {currentMarket === 'thai' && <div className={styles.statBox}>
                <span className={styles.statLabel}>หุ้นไทย SET</span>
                <strong className={styles.statVal} style={{ color: '#38bdf8' }}>{liveData?.coverage.thai.total ?? '—'} หุ้นในชุดสแกน</strong>
                <small className={styles.statNote}>คัดกรองสัญญาณเช้า</small>
              </div>}
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Voice Alert</span>
                <strong className={styles.statVal} style={{ color: voiceEnabled ? '#10b981' : '#f59e0b' }}>
                  {voiceEnabled ? '🔊 เสียงภาษาไทย' : '🔇 ปิดเสียง'}
                </strong>
                <small className={styles.statNote}>แจ้งเตือนราคาเข้า/TP</small>
              </div>
            </div>
          </div>
        </div>}

        {currentMarket === 'dr' && drGuardStats && (!isDrTabsIsolated || activeTab === 'decision') && (
          <aside className={styles.drGuard} aria-label="DR Arbitrage & Fair Value Guard">
            <div className={styles.drGuardIcon} aria-hidden="true">🛡️</div>
            <div className={styles.drGuardContent}>
              <div className={styles.drGuardHead}>
                <strong>ระบบตรวจจับส่วนต่างราคา DR Arbitrage &amp; Fair Value Guard</strong>
                <span className={styles.drGuardBadge}>Live Pricing Shield</span>
              </div>
              <p>
                ระบบตรวจจับพบ DR ที่เทรดแพงกว่าหุ้นแม่เกินเกณฑ์ (Overpriced Premium) <b>{drGuardStats.premiumCount} ตัว</b> (แจ้งเตือนระวังอย่าเพิ่งไล่ราคา) และชี้เป้า DR ที่มีแต้มต่อต้นทุน Fair/Discount <b>{drGuardStats.discountCount + drGuardStats.fairCount} ตัว</b> จากทั้งหมด {drGuardStats.total} ตัวในระบบ ช่วยป้องกันการขาดทุนจากสเปรดแฝงบนกระดาน SET
              </p>
            </div>
          </aside>
        )}

        {/* ── 0. DR Daily Voice Playbook (08:00 เช้า / 17:30 เย็น + 19:00-02:45 ค่ำ) ── */}
        {currentMarket === 'dr' && (!isDrTabsIsolated || activeTab === 'decision') && (
          <section className={styles.scoreboardSection} style={{ marginBottom: '20px' }} aria-label="โพยเสียง DR80 ประจำวัน รอบกลางวัน 08:00 และรอบค่ำ 19:00">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', marginBottom: '14px', borderRadius: '12px', background: 'rgba(2, 132, 199, 0.12)', border: '1px solid rgba(56, 189, 248, 0.28)', fontSize: '12px', color: '#e0f2fe' }}>
              <div>
                <strong>🕒 เวลาซื้อขาย DR ใหม่ (SET ตั้งแต่ 16 พ.ย. 2569):</strong>{' '}
                <span>🌞 รอบกลางวัน <b>08:00 – 16:30 น.</b> (ไม่มีพักเที่ยง · Pre-open 07:50 น.)</span>
                {' · '}
                <span>🌙 รอบกลางคืน <b>19:00 – 02:45 น.</b> (Pre-open 18:45 น. · เฉพาะ DR ยุโรปและอเมริกา)</span>
              </div>
              <span style={{ color: '#7dd3fc', fontWeight: 600 }}>DR เอเชีย (HK/CN/JP/SG) เทรดเฉพาะรอบกลางวัน</span>
            </div>
            <div className={styles.scoreboardHeader}>
              <div className={styles.scoreboardTitleGroup}>
                <span className={styles.scoreboardPill}>🔊 DR80 VOICE BRIEFING · ตารางโพยรอบกลางวัน 08:00 &amp; ค่ำ 19:00 น.</span>
                <h3>08:00 เช้านี้เล่น DR ตัวไหนดี? · 17:30–19:00 เฝ้า DR รอบค่ำ · แนวรับแนวต้านเท่าไหร่?</h3>
                <p>คัด DR80 หุ้นโลกที่มีแต้มต่อ Fair Value · กดเปลี่ยนแถบได้เงียบไม่รบกวน และแจ้งเตือนเสียงอัตโนมัติครั้งเดียวตามเวลา 08:00 / 17:30 น. (หรือกดปุ่มฟังเองได้ตลอด)</p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                {voiceAccess === false ? (
                  <a href="/account#membership-plans" className={styles.doctorSubmitBtn} style={{ textDecoration: 'none' }}>
                    🔒 เสียงพากย์สดเฉพาะ PRO VIP (฿399)
                  </a>
                ) : (
                  <button
                    type="button"
                    className={styles.doctorSubmitBtn}
                    onClick={() => {
                      const txt = drRoundTab === 'evening'
                        ? buildDrEveningHomeworkSpeech(drEveningPicks, { drMorningPicks })
                        : buildDrMorningBriefSpeech(drMorningPicks);
                      speakDrText(txt);
                    }}
                  >
                    {speechState === 'speaking' ? '🔊 กำลังอ่านโพย DR…' : '🔊 กดฟังเสียงสรุปโพย DR ในแผน'}
                  </button>
                )}
                {speechState === 'speaking' && (
                  <button
                    type="button"
                    className={styles.ledgerButton}
                    onClick={() => speakerRef.current?.stop()}
                  >
                    ⏹ หยุดเสียง
                  </button>
                )}
              </div>
            </div>

            {lastDrSpokenText && (
              <div style={{ background: 'rgba(15, 23, 42, 0.72)', borderRadius: '12px', padding: '10px 14px', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', fontSize: '12px', color: '#cbd5e1' }} role="status" aria-live="polite">
                <span>🎙️ <strong>สคริปต์เสียงแจ้งเตือน DR ล่าสุด:</strong> {lastDrSpokenText}</span>
                <button type="button" className={styles.quickPillBtn} onClick={() => speakDrText(lastDrSpokenText)}>ฟังซ้ำ ↻</button>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', marginBottom: '16px' }} role="tablist" aria-label="เลือกรอบเวลาโพย DR ประจำวัน">
              <button
                type="button"
                role="tab"
                aria-selected={drRoundTab === 'morning'}
                onClick={() => {
                  setDrRoundTab('morning');
                }}
                style={{
                  padding: '12px 14px',
                  borderRadius: '14px',
                  border: 'none',
                  textAlign: 'left',
                  cursor: 'pointer',
                  background: drRoundTab === 'morning' ? 'linear-gradient(135deg, rgba(16,185,129,0.24), rgba(56,189,248,0.22))' : 'rgba(15,23,42,0.68)',
                  color: '#f8fafc',
                  boxShadow: drRoundTab === 'morning' ? '0 0 18px rgba(16,185,129,0.25)' : 'none',
                }}
              >
                <strong style={{ display: 'block', fontSize: '13px' }}>🌅 08:00 น. รอบกลางวัน DR (08:00–16:30)</strong>
                <small style={{ color: '#94a3b8', fontSize: '11px' }}>โพยเปิดตลาดเช้า DR เอเชีย+ยุโรป/สหรัฐฯ · แจ้งเสียงรอบ 08:00 น.</small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drRoundTab === 'evening'}
                onClick={() => {
                  setDrRoundTab('evening');
                }}
                style={{
                  padding: '12px 14px',
                  borderRadius: '14px',
                  border: 'none',
                  textAlign: 'left',
                  cursor: 'pointer',
                  background: drRoundTab === 'evening' ? 'linear-gradient(135deg, rgba(16,185,129,0.24), rgba(56,189,248,0.22))' : 'rgba(15,23,42,0.68)',
                  color: '#f8fafc',
                  boxShadow: drRoundTab === 'evening' ? '0 0 18px rgba(16,185,129,0.25)' : 'none',
                }}
              >
                <strong style={{ display: 'block', fontSize: '13px' }}>🌙 17:30 น. การบ้าน DR เย็นนี้ {drEveningTimeStatus.unlocked ? '🔓' : '🔒'}</strong>
                <small style={{ color: '#94a3b8', fontSize: '11px' }}>{drEveningTimeStatus.unlocked ? 'การบ้าน 3 สไตล์เฝ้าคืนนี้/พรุ่งนี้เช้า · แจ้งเสียงรอบ 17:30 น.' : `ปลดล็อกหลังตลาดปิด ${drEveningTimeStatus.unlockTime}`}</small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drRoundTab === 'levels'}
                onClick={() => {
                  setDrRoundTab('levels');
                  document.getElementById('dr-stock-doctor')?.scrollIntoView({ behavior: 'smooth' });
                }}
                style={{
                  padding: '12px 14px',
                  borderRadius: '14px',
                  border: 'none',
                  textAlign: 'left',
                  cursor: 'pointer',
                  background: drRoundTab === 'levels' ? 'linear-gradient(135deg, rgba(16,185,129,0.24), rgba(56,189,248,0.22))' : 'rgba(15,23,42,0.68)',
                  color: '#f8fafc',
                  boxShadow: drRoundTab === 'levels' ? '0 0 18px rgba(16,185,129,0.25)' : 'none',
                }}
              >
                <strong style={{ display: 'block', fontSize: '13px' }}>🎯 แนวรับแนวต้านเท่าไหร่?</strong>
                <small style={{ color: '#94a3b8', fontSize: '11px' }}>เช็คแนวรับ-แนวต้าน &amp; Fair Value รายตัว (กดปุ่มลำโพงเมื่อต้องการฟัง)</small>
              </button>
            </div>

            {drRoundTab === 'evening' && !drEveningTimeStatus.unlocked ? (
              <div style={{ padding: '28px 20px', borderRadius: '18px', background: 'linear-gradient(135deg, rgba(15,23,42,0.88), rgba(30,41,59,0.72))', border: '1px solid rgba(56,189,248,0.22)', textAlign: 'center', margin: '14px 0', backdropFilter: 'blur(16px)' }}>
                <div style={{ fontSize: '34px', marginBottom: '8px' }}>⏳</div>
                <strong style={{ fontSize: '16px', color: '#f8fafc', display: 'block' }}>ตลาดกำลังเปิดทำการ · การบ้าน DR รอบเย็นจะเริ่มประมวลผลเวลา 17:30 น.</strong>
                <p style={{ color: '#94a3b8', fontSize: '13px', margin: '8px auto 16px', maxWidth: '620px', lineHeight: 1.6 }}>
                  ระบบจะสแกนและประมวลผลอัตโนมัติหลังตลาดปิดตามราคาปิดจริง เพื่อคัด DR 3 สไตล์ที่ไม่ซ้ำกับรอบเช้า 08:00 น. (สายเทคขาขึ้น · สายย่อรับใกล้ Fair Value · สายดักฟื้นตัวตามหุ้นแม่)
                </p>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setDrRoundTab('morning');
                    }}
                    style={{ background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)', color: '#fff', border: 'none', padding: '9px 18px', borderRadius: '10px', cursor: 'pointer', fontWeight: 600, fontSize: '13px' }}
                  >
                    🌅 ดูโพยเช้า 08:00 น. ระหว่างรอ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrRoundTab('levels');
                      document.getElementById('dr-stock-doctor')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    style={{ background: 'rgba(255,255,255,0.08)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.18)', padding: '9px 18px', borderRadius: '10px', cursor: 'pointer', fontSize: '13px' }}
                  >
                    🩺 ตรวจ Fair Value &amp; แนวรับรายตัว
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles.winnerCardsGrid}>
                {(drRoundTab === 'evening' ? drEveningPicks : drMorningPicks).map((item, idx) => {
                  const badgeLabel = drRoundTab === 'evening'
                    ? ['🌙 17:30 · สายเทคขาขึ้น', '🌙 17:30 · สายย่อรับใกล้ Fair Value', '🌙 17:30 · สายดักฟื้นตัวตามหุ้นแม่'][idx] || `🌙 การบ้าน #${idx + 1}`
                    : `🌅 โพยเช้า 09:30 #${idx + 1}`;
                  return (
                    <div key={`${drRoundTab}-${item.symbol}`} className={styles.winnerCard}>
                      <div className={styles.winnerCardHead}>
                        <InstrumentLogo asset={{ market: 'dr', symbol: item.symbol }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong>{item.symbol} · ฿{item.thbPrice?.toFixed(2)}</strong>
                          <small>{item.name} · Fair ฿{item.fairThb?.toFixed(2)} · {drTradingHoursInfo(item.symbol).shortLabel}</small>
                        </div>
                        <span className={styles.winnerBadge}>{drRoundTab === 'evening' ? badgeLabel : `🌅 รอบ 08:00 #${idx + 1}`}</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', margin: '10px 0', fontSize: '11px', background: 'rgba(15,23,42,0.55)', padding: '8px 10px', borderRadius: '10px' }}>
                        <div><span style={{ color: '#94a3b8', display: 'block', fontSize: '10px' }}>🟢 แนวรับ</span><strong>฿{item.support?.toFixed(2)}</strong></div>
                        <div><span style={{ color: '#94a3b8', display: 'block', fontSize: '10px' }}>🎯 TP1</span><strong style={{ color: '#34d399' }}>฿{item.target1?.toFixed(2)}</strong></div>
                        <div><span style={{ color: '#94a3b8', display: 'block', fontSize: '10px' }}>🚀 TP2</span><strong style={{ color: '#38bdf8' }}>฿{item.target2?.toFixed(2)}</strong></div>
                        <div><span style={{ color: '#94a3b8', display: 'block', fontSize: '10px' }}>🔴 จุดคัท SL</span><strong style={{ color: '#fb7185' }}>฿{item.stop?.toFixed(2)}</strong></div>
                      </div>
                      <div className={styles.winnerDetails} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={styles.quickPillBtn}
                          onClick={() => speakDrText(buildDrSupportResistanceSpeech(item))}
                        >
                          🔊 ฟังแผน
                        </button>
                        <button
                          type="button"
                          className={styles.quickPillBtn}
                          onClick={() => setDrXrayRow({ symbol: item.symbol, name: item.name, price: item.thbPrice, plan: { entry: item.support, stopLoss: item.stop, minimumTarget: item.target1, target2: item.target2 } })}
                        >
                          🔎 X-Ray
                        </button>
                        <button
                          type="button"
                          className={styles.quickPillBtn}
                          onClick={() => openCompareFor(item.symbol)}
                        >
                          ⚔️ เทียบ
                        </button>
                        <button
                          type="button"
                          className={styles.quickPillBtn}
                          onClick={() => handleGoToChart({ symbol: item.symbol, market: 'dr' })}
                        >
                          กราฟ {item.symbol} ↗
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ── DR Backtest & Track Record Scoreboard ── */}
        {currentMarket === 'dr' && (!isDrTabsIsolated || (activeTab === 'workflow' && drWorkflowSubView === 'backtest')) && (() => {
          const tr = fullBacktest || liveData?.trackRecord;
          const hasBacktest = Boolean(tr && tr.closed > 0);
          const isValidatedForward = Boolean(tr?.validated);
          return (
          <section className={styles.scoreboardSection} aria-label="DR Backtest & Signal Track Record">
            <div className={styles.scoreboardHeader}>
              <div className={styles.scoreboardTitleGroup}>
                <span className={styles.scoreboardPill}>
                  {isValidatedForward
                    ? '🏆 DR80 VERIFIED FORWARD TRACK RECORD'
                    : hasBacktest
                      ? `📊 DR80 BACKTEST กฎ 2R (EOD จริง · หักต้นทุน ${tr.costPct?.toFixed(1) ?? '0.8'}%)`
                      : '📊 DR80 BACKTEST กฎ 2R · รอข้อมูลแท่งปิด'}
                </span>
                <h3>
                  {isValidatedForward
                    ? 'บันทึกผลงานสัญญาณ DR หุ้นเทคโลก · โปร่งใส ตรวจสอบได้'
                    : 'ผลทดสอบย้อนหลังกฎ 2R ของ DR80 จากแท่งปิดจริง · ตรวจสอบได้ทุกไม้'}
                </h3>
                <p>
                  {isValidatedForward
                    ? 'คัดกรองเฉพาะ DR80 ที่มีแต้มต่อราคา Fair/Discount + ทรงกราฟขาขึ้นแข็งแกร่ง บันทึก Entry / SL / TP ชัดเจน'
                    : 'คำนวณจากราคาปิดตลาดจริง · หักต้นทุนซื้อขายแล้ว · เป็นผลทดสอบย้อนหลัง ไม่ใช่ผลเทรดจริงในอนาคต'}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className={styles.ledgerButton}
                  onClick={() => {
                    setResultsMarket('dr');
                    setActiveTab('workflow');
                    setTimeout(() => {
                      document.getElementById('section-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 60);
                  }}
                >
                  📊 เปิด Backtest &amp; ตรวจรายไม้ ↗
                </button>
                <a href="/backtest?market=dr" className={styles.quickPillBtn} style={{ textDecoration: 'none' }}>
                  เปิดหน้า Backtest DR เต็มจอ ↗
                </a>
              </div>
            </div>

            <div className={styles.scoreboardMetrics}>
              <div className={styles.scoreMetricCard} data-accent="green">
                <span className={styles.scoreMetricLabel}>🎯 Win Rate ({isValidatedForward ? 'Forward' : 'Backtest'})</span>
                <strong className={styles.scoreMetricValue}>{hasBacktest ? `${tr.winRate.toFixed(1)}%` : '—'}</strong>
                <small className={styles.scoreMetricSub}>{hasBacktest ? `ชนะ ${tr.wins} / แพ้ ${tr.losses} (${tr.closed} ไม้จากแท่งปิด ${tr.symbols ?? '—'} ตัว)` : 'เข้าสู่ระบบสมาชิกเพื่อดูผลทดสอบย้อนหลัง'}</small>
              </div>
              <div className={styles.scoreMetricCard} data-accent="cyan">
                <span className={styles.scoreMetricLabel}>💰 กำไรเฉลี่ยเมื่อชนะ</span>
                <strong className={styles.scoreMetricValue}>{hasBacktest && Number.isFinite(tr.avgWinPct) ? `+${tr.avgWinPct.toFixed(2)}%` : '—'}</strong>
                <small className={styles.scoreMetricSub}>หลังผ่านเป้าแรก ปล่อยกำไรวิ่งต่อตามเทรนด์ (หักต้นทุนแล้ว)</small>
              </div>
              <div className={styles.scoreMetricCard} data-accent="red">
                <span className={styles.scoreMetricLabel}>🛡️ ขาดทุนเฉลี่ยเมื่อคัท (SL)</span>
                <strong className={styles.scoreMetricValue}>{hasBacktest && Number.isFinite(tr.avgLossPct) ? `-${Math.abs(tr.avgLossPct).toFixed(2)}%` : '—'}</strong>
                <small className={styles.scoreMetricSub}>คุมจุดตัดขาดทุนสั้น ≤ {(tr?.stopCapPct ?? 3.8).toFixed(1)}% ตามความผันผวน</small>
              </div>
              <div className={styles.scoreMetricCard} data-accent="gold">
                <span className={styles.scoreMetricLabel}>📈 Profit Factor &amp; Net R</span>
                <strong className={styles.scoreMetricValue}>{hasBacktest && Number.isFinite(tr.profitFactor) ? `${tr.profitFactor.toFixed(2)}` : '—'}</strong>
                <small className={styles.scoreMetricSub}>{hasBacktest ? `สุทธิ ${tr.netReturnR >= 0 ? '+' : ''}${tr.netReturnR}R · Max DD -${tr.maxDrawdownR}R` : 'แสดงเมื่อโหลดแท่งปิดรายวันสำเร็จ'}</small>
              </div>
            </div>

            <div className={styles.recentWinnersBox}>
              <div className={styles.recentWinnersTitle}>
                <span>⚡ DR80 หุ้นโลกพร้อมแผน 2R จากราคาปิดจริงล่าสุด (Live Settrade EOD)</span>
              </div>
              <div className={styles.winnerCardsGrid}>
                {(topDrFocus.length ? topDrFocus : scoredDRs.length ? scoredDRs : drMorningPicks).slice(0, 3).map((item) => {
                  const curPrice = item.currentDrPrice ?? item.thbPrice ?? 0;
                  const entry = item.scored?.entry ?? item.support ?? curPrice;
                  const tp1 = item.scored?.tp1 ?? item.target1 ?? Number((entry * 1.06).toFixed(2));
                  const gainPct = entry > 0 ? (((tp1 - entry) / entry) * 100).toFixed(1) : '6.0';
                  return (
                    <div key={item.symbol} className={styles.winnerCard} onClick={() => handleGoToChart({ symbol: item.symbol, market: 'dr' })} style={{ cursor: 'pointer' }}>
                      <div className={styles.winnerCardHead}>
                        <InstrumentLogo asset={{ market: 'dr', symbol: item.symbol }} />
                        <div>
                          <strong>{item.symbol} · ฿{curPrice?.toFixed(2)}</strong>
                          <small>{item.name} · หุ้นแม่ {item.underlying || 'Global'}</small>
                        </div>
                        <span className={styles.winnerBadge}>เป้า +{gainPct}% 🎯</span>
                      </div>
                      <div className={styles.winnerDetails}>
                        <span>แผนรับ ฿{entry?.toFixed(2)} ➔ เป้า 2R ฿{tp1?.toFixed(2)}</span>
                        <small>ราคาปิดจริง · {item.dataAsOf?.slice(0, 10) || 'ล่าสุด'}</small>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
          );
        })()}

        {/* ── 2. Instant DR Doctor (เช็คแนวรับ-แนวต้าน & Fair Value ด่วน 3 บรรทัด) ── */}
        {currentMarket === 'dr' && (!isDrTabsIsolated || activeTab === 'decision') && (
          <section id="dr-stock-doctor" className={styles.doctorSection} aria-label="ตรวจแนวรับแนวต้านและ Fair Value DR ด่วน 3 บรรทัด">
            <div className={styles.doctorHead}>
              <div className={styles.doctorTitleGroup}>
                <span className={styles.doctorPill}>🩺 INSTANT DR DOCTOR · หมอเช็ค DR ด่วน</span>
                <h3>ตรวจแนวรับ-แนวต้าน &amp; เช็คราคาเทียบหุ้นแม่ (Fair Value) ใน 3 วินาที</h3>
                <p>พิมพ์ชื่อ DR80 หรือกดปุ่มลัดด้านล่างเพื่อประเมินความถูก/แพง และกรอบความเสี่ยง 2R ทันที</p>
              </div>
              <div className={styles.doctorQuotaBadge}>
                <span className={signalAccess === true ? styles.quotaVip : styles.quotaFree}>
                  {signalAccess === true ? '👑 PRO VIP: เช็คได้ไม่จำกัด' : '🟢 ฟรี / BASIC: โควตา 3 ครั้ง / วัน'}
                </span>
              </div>
            </div>

            <div className={styles.doctorSearchRow}>
              <form
                className={styles.doctorInputWrap}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (drDoctorInput.trim()) {
                    setDrDoctorActiveSymbol(drDoctorInput.trim().toUpperCase());
                  }
                }}
              >
                <input
                  type="text"
                  className={styles.doctorInput}
                  placeholder="พิมพ์ชื่อ DR เช่น NVDA80, AAPL80, TSLA80, MSFT80, BABA80..."
                  value={drDoctorInput}
                  onChange={(e) => setDrDoctorInput(e.target.value)}
                />
                <button type="submit" className={styles.doctorSubmitBtn} disabled={drDoctorBusy}>
                  {drDoctorBusy ? 'กำลังดึงราคาจริง…' : '🔍 ตรวจ DR ด่วน'}
                </button>
              </form>

              <div className={styles.doctorQuickPills}>
                <span>DR ยอดนิยม:</span>
                {['NVDA80', 'AAPL80', 'TSLA80', 'MSFT80', 'BABA80', 'TENCENT80'].map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    className={styles.quickPillBtn}
                    disabled={drDoctorBusy}
                    style={
                      drDoctorActiveSymbol === sym
                        ? { background: '#0284c7', borderColor: '#38bdf8', color: '#fff' }
                        : {}
                    }
                    onClick={() => {
                      setDrDoctorActiveSymbol(sym);
                      setDrDoctorInput(sym);
                    }}
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>

            {!activeDrDoctor && (
              <div className={styles.doctorCard}>
                <div className={styles.doctorDiagnosis}>
                  <strong>
                    {drDoctorNotFound
                      ? `⚠️ ไม่พบข้อมูล DR "${drDoctorActiveSymbol}" ในตลาดหลักทรัพย์`
                      : `⏳ กำลังดึงราคาตลาดจริงและคำนวณ Fair Value (${drDoctorActiveSymbol})…`}
                  </strong>
                  <p>
                    {drDoctorNotFound
                      ? 'กรุณาตรวจสอบตัวสะกดชื่อ DR (เช่น NVDA80, AAPL80, TSLA80, MSFT80, BABA80, TENCENT80, GOOG80)'
                      : 'ซิงค์ราคา DR บนกระดาน SET + ราคาหุ้นแม่และอัตราแลกเปลี่ยนสด'}
                  </p>
                </div>
              </div>
            )}

            {activeDrDoctor && (
              <div className={styles.doctorCard}>
                <div className={styles.doctorCardHead}>
                  <div className={styles.doctorStockInfo}>
                    <InstrumentLogo asset={{ market: 'dr', symbol: activeDrDoctor.symbol }} />
                    <div>
                      <strong>{activeDrDoctor.symbol}</strong>
                      <small>
                        {activeDrDoctor.name}
                        {Number.isFinite(activeDrDoctor.underlyingUsd)
                          ? ` · หุ้นแม่ ${activeDrDoctor.currency === 'HKD' ? 'HK$' : '$'}${activeDrDoctor.underlyingUsd.toFixed(2)}`
                          : ' · กระดาน SET DR80'}
                        {activeDrDoctor.priceDay ? ` · ราคาจริง ${activeDrDoctor.priceDay}` : ''}
                        {activeDrDoctor.tradingHours?.shortLabel ? ` · ${activeDrDoctor.tradingHours.shortLabel}` : ''}
                      </small>
                    </div>
                  </div>
                  <div className={styles.doctorPricePill}>
                    <strong>฿{activeDrDoctor.drPrice?.toFixed(2)}</strong>
                    <small
                      style={{
                        color:
                          activeDrDoctor.diffPct < 0
                            ? '#34d399'
                            : activeDrDoctor.diffPct > 2.0
                              ? '#f87171'
                              : '#38bdf8',
                      }}
                    >
                      Fair ฿{activeDrDoctor.fairPrice?.toFixed(2)} ({activeDrDoctor.diffPct > 0 ? '+' : ''}
                      {activeDrDoctor.diffPct?.toFixed(2)}%)
                    </small>
                  </div>
                </div>

                <div className={styles.doctorLevelsGrid}>
                  <div className={styles.doctorLevelItem} data-tone="green">
                    <span>🎯 โซนน่าสะสม (Buy Zone)</span>
                    <strong>{activeDrDoctor.buyZone}</strong>
                    <small>คำนวณตามโมเดลสมดุลราคา AI</small>
                  </div>
                  <div className={styles.doctorLevelItem} data-tone="red">
                    <span>🛑 จุดยอมแพ้ (Cut Loss SL)</span>
                    <strong>฿{activeDrDoctor.sl}</strong>
                    <small>หลุดตรงนี้คัททันที คุมเสี่ยงแคบ</small>
                  </div>
                  <div className={styles.doctorLevelItem} data-tone="target">
                    <span>🏁 เป้าหมายกำไร 2R (TP)</span>
                    <strong>฿{activeDrDoctor.tp1}</strong>
                    <small>RR {activeDrDoctor.riskReward} · ขาย 50% ยก Stop</small>
                  </div>
                </div>

                <div className={styles.doctorDiagnosis}>
                  <strong>🩺 ผลวินิจฉัยโครงสร้าง &amp; มูลค่ายุติธรรม:</strong>
                  <p>
                    <b>สถานะสเปรด:</b> {activeDrDoctor.status} — {activeDrDoctor.diagnosis}
                  </p>
                </div>

                <div className={styles.doctorActions}>
                  <button
                    type="button"
                    className={styles.doctorSubmitBtn}
                    onClick={() =>
                      speakDrText(
                        buildDrSupportResistanceSpeech({
                          symbol: activeDrDoctor.symbol,
                          thbPrice: activeDrDoctor.drPrice,
                          fairThb: activeDrDoctor.fairPrice,
                          support: Number(String(activeDrDoctor.buyZone).split(' ')[0]) || activeDrDoctor.drPrice,
                          target1: Number(activeDrDoctor.tp1),
                          stop: Number(activeDrDoctor.sl),
                        })
                      )
                    }
                  >
                    🔊 ฟังเสียงแนวรับ-แนวต้าน {activeDrDoctor.symbol}
                  </button>
                  <button
                    type="button"
                    className={styles.quickPillBtn}
                    onClick={() => setDrXrayRow({
                      symbol: activeDrDoctor.symbol,
                      name: activeDrDoctor.name,
                      price: activeDrDoctor.drPrice,
                      underlyingUsd: activeDrDoctor.underlyingUsd,
                      currency: activeDrDoctor.currency,
                      plan: {
                        entry: Number(String(activeDrDoctor.buyZone).split(' ')[0]) || activeDrDoctor.drPrice,
                        stopLoss: Number(activeDrDoctor.sl),
                        minimumTarget: Number(activeDrDoctor.tp1),
                      },
                    })}
                  >
                    🔎 เปิด X-Ray
                  </button>
                  <button
                    type="button"
                    className={styles.quickPillBtn}
                    onClick={() => openCompareFor(activeDrDoctor.symbol)}
                  >
                    ⚔️ เทียบหุ้น
                  </button>
                  <button
                    type="button"
                    className={styles.doctorChartBtn}
                    onClick={() => handleGoToChart({ symbol: activeDrDoctor.symbol, market: 'dr' })}
                  >
                    📈 ดูกราฟ {activeDrDoctor.symbol} ทันที ↗
                  </button>
                </div>

                {signalAccess !== true && (
                  <div className={styles.doctorUpgradeBox}>
                    <span>💡 ปลดล็อกการเช็คแนวรับแนวต้าน &amp; สเปรด DR ครบทุกตัว ไม่จำกัดโควตา</span>
                    <a href="/account">อัปเกรดเป็น PRO VIP (฿399/ด.) ↗</a>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {currentMarket === 'dr' && topDrFocus.length > 0 && (!isDrTabsIsolated || activeTab === 'decision') && (
          <section className={styles.drFocusSection} aria-label="Top 3 DR High Conviction Focus Picks">
            <div className={styles.drFocusHeader}>
              <span className={styles.drFocusBadge}>⭐ Daily DR High Conviction</span>
              <h3>Top 3 DR หุ้นเทค &amp; ผู้นำโลก (พร้อม Fair Value และเป้าหมาย 2R)</h3>
              <p>คัดกรอง DR ที่มีโครงสร้างเทรนด์แข็งแกร่งที่สุด พร้อมกรอบราคาเข้า-คัท-ทำกำไร และส่วนต่างราคายุติธรรมทันที</p>
            </div>
            <div className={styles.drFocusGrid}>
              {topDrFocus.map((item) => (
                <article key={item.symbol} className={styles.drFocusCard}>
                  <div className={styles.drFocusHead}>
                    <div className={styles.drFocusAsset}>
                      <InstrumentLogo asset={{ market: 'dr', symbol: item.symbol }} />
                      <div>
                        <strong>{item.symbol}</strong>
                        <small>{item.name} · หุ้นแม่ ${item.underlyingUsd?.toFixed(2)}</small>
                      </div>
                    </div>
                    <span className={styles.drScorePill}>Score {item.scored?.totalScore ?? '—'}/16</span>
                  </div>

                  <div className={styles.drFairValueBox}>
                    <div>
                      <span>ราคาตลาด SET</span>
                      <strong>{item.currentDrPrice?.toFixed(2)} ฿</strong>
                    </div>
                    <div>
                      <span>ราคาประเมินจริง (Fair)</span>
                      <strong>{item.bridge ? `${item.bridge.fairPriceThb.toFixed(2)} ฿` : '—'}</strong>
                    </div>
                    <div>
                      <span>สเปรด P/D</span>
                      <strong style={{ color: item.bridge?.diffPct < 0 ? '#10b981' : ((item.bridge?.diffPct ?? 0) > 1.5 ? '#f59e0b' : '#38bdf8') }}>
                        {item.bridge ? `${item.bridge.diffPct > 0 ? '+' : ''}${item.bridge.diffPct.toFixed(2)}%` : '—'}
                      </strong>
                    </div>
                  </div>

                  <div className={styles.drLevelsGrid}>
                    <div>
                      <span>จุดเข้า (Entry)</span>
                      <strong>{item.scored?.entry?.toFixed(2)} ฿</strong>
                    </div>
                    <div>
                      <span>Stop Loss (คัท)</span>
                      <strong className={styles.stopLossText}>{item.scored?.sl?.toFixed(2)} ฿</strong>
                    </div>
                    <div>
                      <span>เป้า TP1 (2R)</span>
                      <strong className={styles.targetText}>{item.scored?.tp1?.toFixed(2)} ฿</strong>
                    </div>
                  </div>

                  <div className={styles.drFocusFoot}>
                    <span className={styles.drStatusTag} style={{ backgroundColor: `${item.bridge?.color || '#38bdf8'}20`, color: item.bridge?.color || '#38bdf8' }}>
                      {item.bridge?.label || 'Fair Value'}
                    </span>
                    <div className={styles.drFocusActions}>
                      <button type="button" onClick={() => setDrXrayRow(item)}>
                        🔎 X-Ray
                      </button>
                      <button type="button" onClick={() => openCompareFor(item.symbol)}>
                        ⚔️ เทียบ
                      </button>
                      <button type="button" onClick={() => openSizingFor(item)}>
                        🎒 วางไม้
                      </button>
                      <button type="button" onClick={() => handleGoToChart(item)} aria-label={`ดูกราฟ ${item.symbol}`}>
                        กราฟ ↗
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ── TOP MORNING AUDIO SIGNAL BRIEFING BANNER (Thai standalone / non-DR duplicate removed) ── */}
        {currentMarket === 'thai' && (!isDrTabsIsolated || activeTab === 'decision') && <div className={styles.morningBriefingCard}>
          <div className={styles.morningTopRow}>
            <div className={styles.morningTitleGroup}>
              <div className={styles.morningIconWrap}>
                <Volume2 size={24} className={speechState === 'speaking' ? 'animate-bounce' : ''} />
              </div>
              <div>
                <h3 className={styles.morningHeading}>
                  <span>สรุปแผนเฝ้าดูประจำวัน Strategy Radar</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                    {currentMarket === 'thai' ? 'ตลาดหุ้นไทย' : 'ตลาด DR'}
                  </span>
                </h3>
                <p className={styles.morningSub}>
                  สรุปแผนคัดกรองจากแท่งปิด · เสียงเหตุการณ์ Entry / TP / SL จริงจะประกาศจากคิวเซิร์ฟเวอร์เมื่อเข้าเงื่อนไข
                </p>
              </div>
            </div>

            <div className={styles.voiceControlsGroup}>
              <button
                type="button"
                onClick={handlePlayMorningBriefing}
                disabled={!voiceEnabled || speechState === 'speaking'}
                className={styles.voicePlayBtn}
              >
                <Volume2 size={15} className={speechState === 'speaking' ? 'animate-spin' : ''} />
                <span>{speechState === 'speaking' ? 'กำลังอ่านสัญญาณ...' : '🔊 ฟังเสียงประกาศสัญญาณเช้านี้'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (monitor) {
                    monitor.toggle();
                  } else {
                    const next = !voiceEnabled;
                    setVoiceEnabled(next);
                    let storage; try { storage = window.localStorage; } catch { }
                    saveSoundPreference(storage, next);
                    if (!next) {
                      speakerRef.current?.stop();
                      stopAllSignalSpeech(window);
                    }
                  }
                }}
                className={`${styles.voiceToggleBtn} ${voiceEnabled ? styles.voiceToggleActive : ''}`}
              >
                {voiceEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>{voiceEnabled ? 'เสียงเปิดอยู่' : 'ปิดเสียง'}</span>
              </button>
            </div>
          </div>

          <details className={styles.briefingDetails}><summary>ดูแผนเฝ้าดูสำหรับอ่านเสียง ({allMorningSignals.length}) · ยังไม่ยืนยัน Entry</summary>
            <div className={styles.morningCardsGrid}>
              {allMorningSignals.map((p) => {
                const isBuyZone = p.status === 'In Buy Zone';
                return (
                  <div key={p.symbol} className={styles.morningPickBox}>
                    <div className={styles.morningPickTop}>
                      <div className={styles.morningSymbolPill}>
                        <span>{p.symbol}</span>
                        <span className={styles.morningMarketTag}>{p.market}</span>
                      </div>
                      <span
                        className={`${styles.morningStatusPill} ${isBuyZone ? styles.statusInBuyZone : styles.statusWaiting}`}
                      >
                        {p.statusThai}
                      </span>
                    </div>

                    <div className={styles.morningPlanRow}>
                      <div className={styles.morningPlanItem}>
                        <span className={styles.morningPlanLabel}>เข้า</span>
                        <span className={styles.morningPlanVal} style={{ color: '#ffffff' }}>
                          {p.entry.toFixed(2)}
                        </span>
                      </div>
                      <div className={styles.morningPlanItem}>
                        <span className={styles.morningPlanLabel}>TP1</span>
                        <span className={styles.morningPlanVal} style={{ color: '#10b981' }}>
                          {p.tp1.toFixed(2)}
                        </span>
                      </div>
                      <div className={styles.morningPlanItem}>
                        <span className={styles.morningPlanLabel}>SL</span>
                        <span className={styles.morningPlanVal} style={{ color: '#ef4444' }}>
                          {p.sl.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className={styles.morningPickFooter}>
                      <span className="text-[10px] text-slate-400">R:R 1 : {p.riskReward.toFixed(2)}</span>
                      <div className="flex items-center gap-1.5">
                        {onSelectSymbol && (
                          <button
                            type="button"
                            onClick={() => handleGoToChart(p)}
                            className={styles.singleSpeakBtn}
                            title="เปิดดูกราฟเทคนิค TradingView"
                          >
                            <ArrowUpRight size={12} />
                            <span>ดูกราฟ</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSpeakSingle(p)}
                          className={styles.singleSpeakBtn}
                          title="คลิกเพื่อฟังเสียงสัญญาณของตัวนี้"
                        >
                          <Volume2 size={12} />
                          <span>ฟังตัวนี้</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        </div>}

      </div>
      {(!isDrTabsIsolated || activeTab === 'workflow') && <div hidden={compact && workspaceView === 'results'}><ScanRules coverage={liveData?.coverage} currentMarket={currentMarket} /></div>}
      {/* Main Tabs Navigation */}
      {!hideInternalTabs && <div className={styles.navTabs}>
        {!compact && <button type="button" onClick={onOpenStyleScanner} className={styles.tabBtn}>สแกนตามสไตล์ (Swing / EOD) ↗</button>}
        <button type="button" onClick={() => setActiveTab('decision')} className={`${styles.tabBtn} ${activeTab === 'decision' ? styles.tabBtnActive : ''}`}>🎯 แผนเทรด &amp; คุมความเสี่ยง</button>
        <button type="button" onClick={() => showAllScans('all')} className={`${styles.tabBtn} ${activeTab === 'all-scans' ? styles.tabBtnActive : ''}`}>📊 ผลสแกนทั้งหมด ({scoredThaiStocks.length + scoredDRs.length})</button>
        <button type="button" onClick={() => { setResultsMarket(currentMarket === 'thai' ? 'thai' : 'dr'); setActiveTab('workflow'); setTimeout(() => { document.getElementById('section-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); }} className={`${styles.tabBtn} ${activeTab === 'workflow' ? styles.tabBtnActive : ''}`}>📊 Backtest &amp; ผลงาน 2R</button>
        {currentMarket !== 'thai' && <button
          type="button"
          onClick={() => {
            setActiveTab('dr-scanner');
            setResultsMarket('dr');
            setFilterMode('all');
          }}
          className={`${styles.tabBtn} ${activeTab === 'dr-scanner' ? styles.tabBtnActive : ''}`}
        >
          <Zap size={16} />
          <span>⚡ DR80 Scanner (DR Picks)</span>
          <span className={styles.tabCount}>{filteredDRs.length}</span>
        </button>}

        {currentMarket === 'thai' && <button
          type="button"
          onClick={() => {
            setActiveTab('thai-scanner');
            setResultsMarket('thai');
            setFilterMode('all');
          }}
          className={`${styles.tabBtn} ${activeTab === 'thai-scanner' ? styles.tabBtnActive : ''}`}
        >
          <Target size={16} />
          <span>🇹🇭 หุ้นไทย Scanner (SET Picks)</span>
          <span className={styles.tabCount}>{filteredThaiStocks.length}</span>
        </button>}

        <button
          type="button"
          onClick={() => setActiveTab('picks-ledger')}
          className={`${styles.tabBtn} ${activeTab === 'picks-ledger' ? styles.tabBtnActive : ''}`}
        >
          <ListChecks size={16} />
          <span>⭐ รายการเฝ้าดูส่วนตัว</span>
          <span className={styles.tabBadge} style={{ background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8' }}>
            {marketPicks.length} ไม้
          </span>
        </button>

        {currentMarket !== 'thai' && <button
          type="button"
          onClick={() => setActiveTab('dr-bridge')}
          className={`${styles.tabBtn} ${activeTab === 'dr-bridge' ? styles.tabBtnActive : ''}`}
        >
          <Coins size={16} />
          <span>Indicative &amp; Arbitrage Bridge</span>
          <span className={styles.tabBadge}>FX Quote</span>
        </button>}

        {currentMarket === 'thai' && <button
          type="button"
          onClick={() => setActiveTab('thai-dividend')}
          className={`${styles.tabBtn} ${activeTab === 'thai-dividend' ? styles.tabBtnActive : ''}`}
        >
          <PieChart size={16} />
          <span>ปันผลสูง / สถิติ XD</span>
          <span className={styles.tabBadge} style={{ background: 'rgba(16, 185, 129, 0.2)', color: '#10b981' }}>
            {liveData?.avgDivYield && liveData.avgDivYield !== '—' ? `${liveData.avgDivYield}% Yield` : 'รอข้อมูล Yield'}
          </span>
        </button>}


      </div>}

      {activeTab === 'decision' && <DecisionDesk initialMarket={currentMarket} fixedMarket favorites={favorites} favoritesByMarket={favoritesByMarket} onToggleFavorite={onToggleFavorite} onSelect={handleGoToChart} onResults={openResults} signalAccess={signalAccess} />}
      {currentMarket !== 'thai' && activeTab === 'heatmap' && (
        <MarketSectorHeatmap
          market="dr"
          rows={scoredDRs.length ? scoredDRs : drFeaturedLiveRows}
          onOpenXray={setDrXrayRow}
          onSelectChart={handleGoToChart}
        />
      )}
      {currentMarket !== 'thai' && activeTab === 'weekly' && (
        <WeeklyWrapupHub
          initialMarket="dr"
          fixedMarket
          onSelect={handleGoToChart}
        />
      )}
      {currentMarket !== 'thai' && activeTab === 'sizing' && (
        <NugaomSizingLab
          market="dr"
          picks={scoredDRs.length ? scoredDRs : drFeaturedLiveRows}
          initialTicker={drSizingPreset?.ticker}
          initialEntry={drSizingPreset?.entry}
          initialStop={drSizingPreset?.stop}
          onSelectChart={handleGoToChart}
        />
      )}
      {activeTab === 'workflow' && (hideInternalTabs || (compact && workspaceView === 'results')) && (
        <div className={styles.subControlStrip}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', color: '#e2e8f0', fontWeight: 700 }}>
              📊 100 ไม้ &amp; Backtest 2R ({currentMarket === 'thai' ? 'หุ้นไทย SET' : 'DR80 หุ้นโลก'})
            </span>
            {isDrTabsIsolated && (
              <div className={styles.subSegmentGroup} role="tablist" aria-label="สลับมุมมอง Backtest และบันทึกส่วนตัว">
                <button
                  type="button"
                  role="tab"
                  aria-selected={drWorkflowSubView === 'backtest'}
                  className={`${styles.subSegmentBtn} ${drWorkflowSubView === 'backtest' ? styles.subSegmentBtnActive : ''}`}
                  onClick={() => setDrWorkflowSubView('backtest')}
                >
                  📊 Backtest 2R &amp; 100 ไม้
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={drWorkflowSubView === 'picks'}
                  className={`${styles.subSegmentBtn} ${drWorkflowSubView === 'picks' ? styles.subSegmentBtnActive : ''}`}
                  onClick={() => setDrWorkflowSubView('picks')}
                >
                  ⭐ รายการเฝ้าดูส่วนตัว ({marketPicks.length})
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            className={styles.subBackBtn}
            onClick={() => {
              if (compact && onBackFromResults) onBackFromResults();
              else setActiveTab('decision');
            }}
          >
            ← กลับไปที่หน้าหลัก{currentMarket === 'thai' ? 'หุ้นไทย' : ' DR80'}
          </button>
        </div>
      )}
      <div hidden={activeTab !== 'workflow' || (isDrTabsIsolated && drWorkflowSubView === 'picks')}>
        <SignalWorkflow market={resultsMarket} trackRecord={fullBacktest ?? null} onSelect={(symbol, market) => handleGoToChart({ symbol, market: market ?? resultsMarket })} viewRequest={resultsView} onSnapshot={receiveResults} />
      </div>
      {(activeTab === 'all-scans' || (isDrTabsIsolated && activeTab === 'dr-scanner' && drScannerSubView === 'all')) && <section className={styles.workflowPanel} aria-label="สแกนรวม">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
          <div>
            <h3>ผลสแกนกลยุทธ์รวม · ทุกตัวในชุด Radar</h3>
            <p>หน้าเด่นแสดง 5 ตัว ส่วนที่เกินยังอยู่ที่นี่ · รายการเฝ้าดูไม่ใช่การยืนยัน Entry · จำนวนหุ้นที่สแกนไม่เปลี่ยนตามจำนวนที่แสดง</p>
          </div>
          {isDrTabsIsolated && (
            <button
              type="button"
              className={styles.subBackBtn}
              onClick={() => {
                setDrScannerSubView('featured');
                if (activeTab === 'all-scans') setActiveTab('dr-scanner');
              }}
            >
              ← กลับหน้า DR80 Scanner (การ์ดคัดเด่น)
            </button>
          )}
        </div>
        <div className={styles.workflowControls}>
          <span>ตลาด {currentMarket === 'thai' ? 'หุ้นไทย' : 'DR'}</span>
          <label>ค้นหา <input aria-label="ค้นหาในสแกนรวม" value={allScanQuery} onChange={e => { setAllScanQuery(e.target.value); setAllScanPage(1); }} /></label>
        </div>
        <div className={styles.tableResponsive}><table className={styles.table}><thead><tr><th>หุ้น / ตลาด</th><th>คะแนน</th><th>ราคาแท่งปิด</th><th>Entry / SL / TP1</th><th>R:R</th><th>สถานะ</th><th>จัดการ</th></tr></thead><tbody>{allScans.rows.map(item => <tr key={`${item.market}:${item.symbol}`}><td><span className={styles.assetIdentity}><InstrumentLogo asset={{ market: item.market === 'SET' ? 'thai' : 'dr', symbol: item.symbol }} /><span><b>{item.symbol}</b><small>{item.market}</small></span></span></td><td>{item.scored.totalScore}/16</td><td>{item.currentDrPrice.toFixed(2)}<small>{item.dataAsOf}</small></td><td>{item.scored.entry.toFixed(2)} / {item.scored.sl.toFixed(2)} / {item.scored.tp1.toFixed(2)}</td><td>{item.scored.riskReward.toFixed(2)}</td><td>เฝ้าดู · ยังไม่ยืนยันเข้า</td><td><div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap' }}><button type="button" className={styles.quickPillBtn} onClick={() => setDrXrayRow(item)}>🔎 X-Ray</button><button type="button" className={styles.quickPillBtn} onClick={() => openCompareFor(item.symbol)}>⚔️ เทียบ</button><button type="button" className={styles.quickPillBtn} onClick={() => handleGoToChart(item)}>ดูกราฟ ↗</button></div></td></tr>)}</tbody></table></div>
        <nav className={styles.workflowPagination} aria-label="หน้าสแกนรวม"><button type="button" disabled={allScans.page === 1} onClick={() => setAllScanPage(p => p - 1)}>ก่อนหน้า</button><span>{allScans.page} / {allScans.pages} · ทั้งหมด {allScans.total} ตัว · หน้าละ 7</span><button type="button" disabled={allScans.page === allScans.pages} onClick={() => setAllScanPage(p => p + 1)}>ถัดไป</button></nav>
        <WholeMarketScans initialMarket={currentMarket} fixedMarket onSelect={handleGoToChart} />
      </section>}

      {/* ── Active Scanning Progress Overlay ── */}
      {isScanning && (
        <div className={styles.scanningBanner}>
          <div className={styles.scanningTopRow}>
            <span className={styles.scanningTitle}>
              <Loader2 size={16} className="animate-spin text-purple-400" />
              <span>
                กำลังโหลดผล {scanType === 'thai' ? 'ชุดหุ้นไทย' : 'ชุด DR'}...
              </span>
            </span>
            <span className="text-xs font-black text-purple-300">{scanProgress}%</span>
          </div>
          <div className={styles.scanningBarTrack}>
            <div className={styles.scanningBarFill} style={{ width: `${scanProgress}%` }} />
          </div>
          <p className="text-xs text-purple-200/80 m-0">{scanStep}</p>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 1: DR80 SCANNER (GLOBAL DRs)
          ────────────────────────────────────────────────────────────────────────── */}
      {currentMarket !== 'thai' && activeTab === 'dr-scanner' && (!isDrTabsIsolated || drScannerSubView === 'featured') && (
        <div className={styles.tabContent}>
          {isDrTabsIsolated && (
            <div className={styles.subControlStrip}>
              <div className={styles.subSegmentGroup} role="tablist" aria-label="มุมมอง DR80 Scanner">
                <button
                  type="button"
                  role="tab"
                  aria-selected={drScannerSubView === 'featured'}
                  className={`${styles.subSegmentBtn} ${drScannerSubView === 'featured' ? styles.subSegmentBtnActive : ''}`}
                  onClick={() => setDrScannerSubView('featured')}
                >
                  ⚡ คัดเด่น DR80 Top 5 &amp; กรอง 16-Point
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={drScannerSubView === 'all'}
                  className={`${styles.subSegmentBtn} ${drScannerSubView === 'all' ? styles.subSegmentBtnActive : ''}`}
                  onClick={() => { setAllScanMarket('DR80'); setDrScannerSubView('all'); }}
                >
                  📋 สแกนรวมทั้งหมด ({filteredDRs.length}) &amp; Whole Market
                </button>
              </div>
              <button type="button" className={styles.subBackBtn} onClick={() => setActiveTab('dr-bridge')}>
                ⚔️ เทียบ DR &amp; Arbitrage →
              </button>
            </div>
          )}
          {/* Bloomberg Header Bar */}
          <div className={styles.integrationBanner}>
            <div className={styles.integrationLeft}>
              <div className={styles.wifiIconBox}>
                <Wifi size={18} />
              </div>
              <div className={styles.integrationDetails}>
                <div className={styles.integrationTitleRow}>
                  <span className={styles.integrationTitle}>DR Daily Scanner</span>
                  <span className={styles.statusPillLive}>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    แท่งปิดรายวัน
                  </span>
                  <span className={styles.statusPillTg}>ตรวจแหล่งข้อมูลด้านบน</span>
                </div>
                <div className={styles.sampleQuoteText}>
                  {liveData?.drSampleText ? (
                    <span>{liveData.drSampleText}</span>
                  ) : (
                    <span>กำลังรอแท่งปิด DR จากแหล่งข้อมูล</span>
                  )}
                </div>
              </div>
            </div>

            <div className={styles.integrationRight}>
              <div className={styles.lastScanInfo}>
                <Clock size={13} />
                <span>{marketClock} · สแกนล่าสุด {lastScanTime}</span>
              </div>
              <button
                type="button"
                onClick={() => handleTriggerScan('dr')}
                disabled={isScanning}
                className={styles.scanActionBtn}
              >
                <RefreshCw size={14} className={isScanning ? 'animate-spin' : ''} />
                <span>{isScanning ? 'กำลังโหลดผล DR...' : 'โหลดผล DR ล่าสุด'}</span>
              </button>
            </div>
          </div>

          {/* Bloomberg Stats Cards (6 KPIs) */}
          <div className={styles.bloombergKpis}>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>แผน DR คะแนน ≥8</span>
              <strong className={styles.kpiVal} style={{ color: '#ffffff' }}>{drKpis.active}</strong>
              <span className={styles.kpiSub}>เข้าเกณฑ์จัดอันดับ</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>ชนะ · ไม้ปิด</span>
              <strong className={styles.kpiVal} style={{ color: '#10b981' }}>{drKpis.hitTp}</strong>
              <span className={styles.kpiSub}>จากบันทึกผล 100 ไม้ล่าสุด</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>แพ้ · ไม้ปิด</span>
              <strong className={styles.kpiVal} style={{ color: '#ef4444' }}>{drKpis.hitSl}</strong>
              <span className={styles.kpiSub}>จากบันทึกผลชุดเดียวกัน</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>เท่าทุน · ไม้ปิด</span>
              <strong className={styles.kpiVal} style={{ color: '#38bdf8' }}>{drKpis.nearTp}</strong>
              <span className={styles.kpiSub}>ไม่รวมไม้ที่ยังเปิดอยู่</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>WIN RATE</span>
              <strong className={styles.kpiVal} style={{ color: '#a855f7' }}>{drKpis.winRate}</strong>
              <span className={styles.kpiSub}>จากผลปิดล่าสุด ไม่ใช่คะแนนสแกน</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>AVG RETURN</span>
              <strong className={styles.kpiVal} style={{ color: '#10b981' }}>{drKpis.avgReturn}</strong>
              <span className={styles.kpiSub}>เฉลี่ยผล 100 ไม้ล่าสุด</span>
            </div>
          </div>

          <div className={styles.workflowControls}><span>ผลปิด {resultSnapshots.dr?.summary?.closed ?? '—'}/100 ไม้ · ใช้ตัวกรองกลยุทธ์เดียวกับศูนย์สัญญาณ</span><button type="button" onClick={() => openResults('dr')}>ดูบันทึก 100 ไม้ล่าสุด ↗</button></div>

          {/* Methodology Card */}
          <div className={styles.methodologyCard}>
            <Zap size={22} className={styles.methodologyIcon} />
            <div>
              <h4 className={styles.methodologyTitle}>วิธีคัดกรอง DR วันนี้ (4-Pillar Algorithmic Confluence)</h4>
              <div className={styles.methodologyGrid}>
                <span>✅ <b>Trend Alignment:</b> อัลกอริทึมยืนยันแนวโน้มขาขึ้นเชิงโครงสร้าง (AI Trend Matrix)</span>
                <span>✅ <b>Optimal Entry Confluence:</b> คำนวณจุดรับย่อตัวเชิงปริมาณ ป้องกันการไล่ราคาบนยอด</span>
                <span>✅ <b>Momentum Energy:</b> ตรวจจับแรงสะสมของสถาบันในโซนพลังงานพร้อมเร่งตัว</span>
                <span>✅ <b>Directional Capital Flow:</b> ยืนยันความต่อเนื่องของทิศทางเงินทุนสุทธิ</span>
              </div>
              <p className={styles.methodologyUniverse}>
                Universe: <b>{liveData?.coverage.dr.total ?? 0} DR</b> ในตลาด SET | แสดงคะแนน Confluence และ R:R ของแต่ละแผน | กดสแกนเพื่อโหลดข้อมูลใหม่
              </p>
            </div>
          </div>

          {/* Controls Bar */}
          <div className={styles.controlsBar}>
            <div className={styles.searchBox}>
              <Search size={16} className={styles.searchIcon} />
              <input
                type="text"
                placeholder="ค้นหา DR เช่น AAPL80, NVDA80, BABA80..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={styles.searchInput}
              />
            </div>

            <div className={styles.filterPills}>
              {[
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'bullish', label: 'แนวโน้มขาขึ้น' },
                { id: 'buyzone', label: 'ในโซนสะสม' },
                { id: 'highscore', label: 'คะแนนสูง (≥10/16)' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`${styles.filterPill} ${filterMode === f.id ? styles.filterPillActive : ''}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.displayLimit}><span>แสดงเด่นสูงสุด 5 ตัว จากผลคัดกรอง {filteredDRs.length} ตัว · เป็นแผนเฝ้าดู ยังไม่ยืนยันเข้า</span><button type="button" onClick={() => isDrTabsIsolated ? (setAllScanMarket('DR80'), setDrScannerSubView('all')) : showAllScans('DR80')}>เปิดสแกนรวม DR ({filteredDRs.length})</button></div>
          {/* DR Cards Grid */}
          <div className={styles.cardsGrid}>
            {rankedRadarRows(filteredDRs).slice(0, FEATURED_LIMIT).map((item, index) => {
              const scored = item.scored;
              if (!scored) return null;
              const isExpanded = expandedSymbol === item.symbol;
              const isTracked = trackedPicks.some((p) => p.symbol === item.symbol);

              return (
                <div key={item.symbol} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <div className={styles.symbolGroup}>
                      <div className={styles.avatarBox}>
                        <InstrumentLogo asset={{ market: 'dr', symbol: item.symbol }} />
                        <small>#{index + 1}</small>
                      </div>
                      <div>
                        <div className={styles.titleLine}>
                          <h3 className={styles.symbolText}>{item.symbol}</h3>
                          {scored.emaAligned && <span className={styles.tagEma}>ขาขึ้นแข็งแกร่ง ✓</span>}
                          {isTracked && <span className={styles.tagPicked}>ในพอร์ตติดตาม ★</span>}
                        </div>
                        <p className={styles.nameText}>{item.name} · หุ้นแม่ {item.underlying} · แท่งปิด {item.dataAsOf}</p>
                      </div>
                    </div>

                    <div className={styles.priceGroup}>
                      <span className={styles.priceVal}>{item.currentDrPrice.toFixed(2)} ฿</span>
                      <span className={`${styles.changeVal} ${item.changePct >= 0 ? styles.pos : styles.neg}`}>
                        {item.changePct >= 0 ? '+' : ''}{item.changePct.toFixed(2)}%
                      </span>
                    </div>
                  </div>

                  {item.bridge && (
                    <div className={styles.bridgeStrip}>
                      <span>Fair Value: <b>{item.bridge.fairPriceThb.toFixed(2)} ฿</b></span>
                      <strong style={{ color: item.bridge.diffPct < 0 ? '#10b981' : ((item.bridge.diffPct ?? 0) > 1.5 ? '#f59e0b' : '#38bdf8') }}>
                        {item.bridge.diffPct > 0 ? '+' : ''}{item.bridge.diffPct.toFixed(2)}% ({item.bridge.status})
                      </strong>
                    </div>
                  )}

                  {/* Score Breakdown Bar */}
                  <div className={styles.scoreSection}>
                    <div className={styles.scoreRow}>
                      <span className={styles.scoreLabel}>คะแนนความแข็งแกร่ง (Composite Score)</span>
                      <strong className={styles.scoreRatio}>
                        {scored.totalScore} <span>/ 16</span>
                      </strong>
                    </div>
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressBar}
                        style={{
                          width: `${(scored.totalScore / 16) * 100}%`,
                          backgroundColor: scored.totalScore >= 11 ? '#10b981' : scored.totalScore >= 7 ? '#f59e0b' : '#ef4444',
                        }}
                      />
                    </div>
                    <div className={styles.subScores}>
                      <span>Trend: {scored.emaScore}/3</span>
                      <span>Price Zone: {scored.camScore}/4</span>
                      <span>Momentum: {scored.rsiScore}/3</span>
                      <span>Money Flow: {scored.macdScore}/3</span>
                    </div>
                  </div>

                  {/* Trade Plan Box */}
                  <div className={styles.planBox}>
                    <div className={styles.planGrid}>
                      <div className={styles.planCol}>
                        <span className={styles.planHead}>จุดรอรับ (Entry)</span>
                        <strong className={styles.entryVal}>{scored.entry.toFixed(2)}</strong>
                      </div>
                      <div className={styles.planCol}>
                        <span className={styles.planHead}>เป้าหมาย 1 (TP1)</span>
                        <strong className={styles.tp1Val}>{scored.tp1.toFixed(2)}</strong>
                      </div>
                      <div className={styles.planCol}>
                        <span className={styles.planHead}>เป้าหมาย 2 (TP2)</span>
                        <strong className={styles.tp2Val}>{scored.tp2.toFixed(2)}</strong>
                      </div>
                      <div className={styles.planCol}>
                        <span className={styles.planHead}>ตัดขาดทุน (SL)</span>
                        <strong className={styles.slVal}>{scored.sl.toFixed(2)}</strong>
                      </div>
                    </div>

                    <div className={styles.planFooter}>
                      <span className={styles.rrText}>
                        Risk / Reward: <b>1 : {scored.riskReward.toFixed(2)}</b>
                      </span>
                      <span className={styles.reasonPill}>{scored.reason.split(' | ')[0]}</span>
                    </div>
                  </div>

                  {/* Price Progress Bar Slider */}
                  <PriceProgressBar sl={scored.sl} entry={scored.entry} current={item.currentDrPrice} tp2={scored.tp2} />

                  {/* Technical Accordion Toggle */}
                  <div className={styles.detailsToggle}>
                    <button
                      type="button"
                      onClick={() => setExpandedSymbol(isExpanded ? null : item.symbol)}
                      className={styles.toggleBtn}
                    >
                      <span>
                        {isExpanded
                          ? 'ซ่อนการประเมินปัจจัยเชิงปริมาณ'
                          : 'ดูการประเมินปัจจัยเชิงปริมาณ (Proprietary Multi-Factor Breakdown)'}
                      </span>
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </div>

                  {isExpanded && <TechnicalAccordion scored={scored} currentPrice={item.currentDrPrice} />}

                  <div className={styles.cardActions} style={{ flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setDrXrayRow(item)}
                      className={`${styles.actionBtn} ${styles.actionBtnXray}`}
                    >
                      🔎 X-Ray
                    </button>
                    <button
                      type="button"
                      onClick={() => openCompareFor(item.symbol)}
                      className={`${styles.actionBtn} ${styles.actionBtnCompare}`}
                    >
                      ⚔️ เทียบ
                    </button>
                    <button
                      type="button"
                      onClick={() => openSizingFor(item)}
                      className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
                    >
                      🎒 วางไม้
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePick(item, 'DR80')}
                      className={`${styles.actionBtn} ${isTracked ? styles.actionBtnPicked : styles.actionBtnSecondary}`}
                    >
                      {isTracked ? '✓ ใน DR Picks' : '+ DR Picks'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSpeakSingle({ symbol: item.symbol, entry: scored.entry, tp1: scored.tp1, sl: scored.sl, status: item.currentDrPrice <= scored.entry * 1.01 ? 'อยู่ในโซนซื้อ' : 'รอรับย่อ', market: 'DR80' })}
                      className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
                      title="ฟังเสียงสัญญาณของ DR ตัวนี้"
                    >
                      <Volume2 size={14} /> ฟังเสียง
                    </button>
                    {onSelectSymbol && (
                      <button
                        type="button"
                        onClick={() => handleGoToChart(item)}
                        className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
                        title="เปิดดูกราฟเทคนิค TradingView"
                      >
                        ดูกราฟ ↗
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 2: THAI EQUITIES SCANNER (SET100 / SETHD)
          ────────────────────────────────────────────────────────────────────────── */}
      {currentMarket === 'thai' && activeTab === 'thai-scanner' && (
        <div className={styles.tabContent}>
          {/* Header Bar */}
          <div className={styles.integrationBanner}>
            <div className={styles.integrationLeft}>
              <div className={styles.wifiIconBox} style={{ background: 'rgba(56, 189, 248, 0.15)', borderColor: 'rgba(56, 189, 248, 0.35)', color: '#38bdf8' }}>
                <Wifi size={18} />
              </div>
              <div className={styles.integrationDetails}>
                <div className={styles.integrationTitleRow}>
                  <span className={styles.integrationTitle}>Thai Daily Scanner</span>
                  <span className={styles.statusPillLive}>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    แท่งปิดรายวัน
                  </span>
                  <span className={styles.statusPillTg}>Voice Alert: {voiceEnabled ? ({ idle: 'รอทดสอบเสียง', starting: 'กำลังเริ่ม', speaking: 'กำลังพูด', unsupported: 'ไม่รองรับ', blocked: 'ถูกบล็อก', failed: 'เล่นไม่สำเร็จ' }[speechState] ?? 'รอตรวจสอบ') : 'ปิดเสียง'}</span>
                </div>
                <div className={styles.sampleQuoteText}>
                  {liveData?.thaiSampleText ? (
                    <span>{liveData.thaiSampleText}</span>
                  ) : (
                    <span>กำลังรอแท่งปิดหุ้นไทยจากแหล่งข้อมูล</span>
                  )}
                </div>
              </div>
            </div>

            <div className={styles.integrationRight}>
              <div className={styles.lastScanInfo}>
                <Clock size={13} />
                <span>{marketClock} · สแกนล่าสุด {lastScanTime}</span>
              </div>
              <button
                type="button"
                onClick={() => handleTriggerScan('thai')}
                disabled={isScanning}
                className={styles.scanActionBtn}
                style={{ background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)' }}
              >
                <RefreshCw size={14} className={isScanning ? 'animate-spin' : ''} />
                <span>{isScanning ? 'กำลังโหลดผลหุ้นไทย...' : 'โหลดผลหุ้นไทยล่าสุด'}</span>
              </button>
            </div>
          </div>

          {/* Thai KPIs */}
          <div className={styles.bloombergKpis}>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>แผนหุ้นไทยคะแนน ≥8</span>
              <strong className={styles.kpiVal} style={{ color: '#38bdf8' }}>{thaiKpis.active}</strong>
              <span className={styles.kpiSub}>เข้าเกณฑ์จัดอันดับ</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>ชนะ · ไม้ปิด</span>
              <strong className={styles.kpiVal} style={{ color: '#10b981' }}>{thaiKpis.hitTp}</strong>
              <span className={styles.kpiSub}>จากบันทึกผล 100 ไม้ล่าสุด</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>แพ้ · ไม้ปิด</span>
              <strong className={styles.kpiVal} style={{ color: '#ef4444' }}>{thaiKpis.hitSl}</strong>
              <span className={styles.kpiSub}>จากบันทึกผลชุดเดียวกัน</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>เท่าทุน · ไม้ปิด</span>
              <strong className={styles.kpiVal} style={{ color: '#38bdf8' }}>{thaiKpis.nearTp}</strong>
              <span className={styles.kpiSub}>ไม่รวมไม้ที่ยังเปิดอยู่</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>WIN RATE</span>
              <strong className={styles.kpiVal} style={{ color: '#a855f7' }}>{thaiKpis.winRate}</strong>
              <span className={styles.kpiSub}>จากผลปิดล่าสุด ไม่ใช่คะแนนสแกน</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>AVG RETURN</span>
              <strong className={styles.kpiVal} style={{ color: '#10b981' }}>{thaiKpis.avgReturn}</strong>
              <span className={styles.kpiSub}>เฉลี่ยผล 100 ไม้ล่าสุด</span>
            </div>
          </div>

          <div className={styles.workflowControls}><span>ผลปิด {resultSnapshots.thai?.summary?.closed ?? '—'}/100 ไม้ · ใช้ตัวกรองกลยุทธ์เดียวกับศูนย์สัญญาณ</span><button type="button" onClick={() => openResults('thai')}>ดูบันทึก 100 ไม้ล่าสุด ↗</button></div>
          {/* Methodology Card */}
          <div className={styles.methodologyCard} style={{ background: 'rgba(2, 132, 199, 0.08)', borderColor: 'rgba(56, 189, 248, 0.3)' }}>
            <Zap size={22} className={styles.methodologyIcon} style={{ color: '#38bdf8' }} />
            <div>
              <h4 className={styles.methodologyTitle} style={{ color: '#bae6fd' }}>
                วิธีคัดกรองหุ้นไทยวันนี้ (SET100 / SETHD 4-Pillar Confluence)
              </h4>
              <div className={styles.methodologyGrid}>
                <span>✅ <b>Trend Alignment:</b> หุ้นไทยที่มีโครงสร้างแนวโน้มขาขึ้นเชิงปริมาณสมบูรณ์</span>
                <span>✅ <b>Optimal Entry Confluence:</b> คำนวณจุดรอรับจังหวะย่อตัว ป้องกันการไล่ซื้อบนยอด</span>
                <span>✅ <b>Momentum Energy:</b> โซนสะสมพลังเพื่อขึ้นต่อ ตัดสัญญาณ Overbought ออก</span>
                <span>✅ <b>Directional Capital Flow:</b> สัญญาณกระแสเงินทุนกำลังขยายตัวในแดนบวก</span>
              </div>
              <p className={styles.methodologyUniverse}>
                Universe: <b>{liveData?.coverage.thai.total ?? 0} หุ้นในชุดสแกน</b> · เปรียบเทียบคะแนนและ R:R ก่อนเลือกแผนเฝ้าดู
              </p>
            </div>
          </div>

          {/* Controls Bar */}
          <div className={styles.controlsBar}>
            <div className={styles.searchBox}>
              <Search size={16} className={styles.searchIcon} />
              <input
                type="text"
                placeholder="ค้นหาหุ้นไทย เช่น CPALL, BDMS, ADVANC, GULF..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={styles.searchInput}
              />
            </div>

            <div className={styles.filterPills}>
              {[
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'bullish', label: 'แนวโน้มขาขึ้น' },
                { id: 'buyzone', label: 'ในโซนสะสม' },
                { id: 'highscore', label: 'คะแนนสูง (≥10/16)' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`${styles.filterPill} ${filterMode === f.id ? styles.filterPillActive : ''}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.displayLimit}><span>แสดงเด่นสูงสุด 5 ตัว จากผลคัดกรอง {filteredThaiStocks.length} ตัว · เป็นแผนเฝ้าดู ยังไม่ยืนยันเข้า</span><button type="button" onClick={() => showAllScans('SET')}>เปิดสแกนรวมหุ้นไทย ({filteredThaiStocks.length})</button></div>
          {/* Thai Cards Grid */}
          <div className={styles.cardsGrid}>
            {rankedRadarRows(filteredThaiStocks).slice(0, FEATURED_LIMIT).map((item, index) => {
              const scored = item.scored;
              if (!scored) return null;
              const isExpanded = expandedSymbol === item.symbol;
              const isTracked = trackedPicks.some((p) => p.symbol === item.symbol);

              return (
                <div key={item.symbol} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <div className={styles.symbolGroup}>
                      <div className={styles.avatarBox} style={{ background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2) 0%, rgba(37, 99, 235, 0.2) 100%)' }}>
                        <InstrumentLogo asset={{ market: 'thai', symbol: item.symbol }} />
                        <small>#{index + 1}</small>
                      </div>
                      <div>
                        <div className={styles.titleLine}>
                          <h3 className={styles.symbolText}>{item.symbol}</h3>
                          {scored.emaAligned && <span className={styles.tagEma}>ขาขึ้นแข็งแกร่ง ✓</span>}
                          {isTracked && <span className={styles.tagPicked}>ในพอร์ตติดตาม ★</span>}
                        </div>
                        <p className={styles.nameText}>
                          {item.name} · กลุ่ม {item.sector}
                        </p>
                      </div>
                    </div>

                    <div className={styles.priceGroup}>
                      <span className={styles.priceVal}>{item.currentPrice.toFixed(2)} ฿</span>
                      <span className={`${styles.changeVal} ${item.changePct >= 0 ? styles.pos : styles.neg}`}>
                        {item.changePct >= 0 ? '+' : ''}{item.changePct.toFixed(2)}%
                      </span>
                    </div>
                  </div>

                  {/* Score Breakdown Bar */}
                  <div className={styles.scoreSection}>
                    <div className={styles.scoreRow}>
                      <span className={styles.scoreLabel}>คะแนนความแข็งแกร่ง (Composite Score)</span>
                      <strong className={styles.scoreRatio}>
                        {scored.totalScore} <span>/ 16</span>
                      </strong>
                    </div>
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressBar}
                        style={{
                          width: `${(scored.totalScore / 16) * 100}%`,
                          backgroundColor: scored.totalScore >= 11 ? '#10b981' : scored.totalScore >= 7 ? '#f59e0b' : '#ef4444',
                        }}
                      />
                    </div>
                    <div className={styles.subScores}>
                      <span>Trend: {scored.emaScore}/3</span>
                      <span>Price Zone: {scored.camScore}/4</span>
                      <span>Momentum: {scored.rsiScore}/3</span>
                      <span>Money Flow: {scored.macdScore}/3</span>
                    </div>
                  </div>

                  {/* Trade Plan Box */}
                  <div className={styles.planBox}>
                    <div className={styles.planGrid}>
                      <div className={styles.planCol}>
                        <span className={styles.planHead}>จุดรอรับ (Entry)</span>
                        <strong className={styles.entryVal}>{scored.entry.toFixed(2)}</strong>
                      </div>
                      <div className={styles.planCol}>
                        <span className={styles.planHead}>เป้าหมาย 1 (TP1)</span>
                        <strong className={styles.tp1Val}>{scored.tp1.toFixed(2)}</strong>
                      </div>
                      <div className={styles.planCol}>
                        <span className={styles.planHead}>เป้าหมาย 2 (TP2)</span>
                        <strong className={styles.tp2Val}>{scored.tp2.toFixed(2)}</strong>
                      </div>
                      <div className={styles.planCol}>
                        <span className={styles.planHead}>ตัดขาดทุน (SL)</span>
                        <strong className={styles.slVal}>{scored.sl.toFixed(2)}</strong>
                      </div>
                    </div>

                    <div className={styles.planFooter}>
                      <span className={styles.rrText}>
                        Risk / Reward: <b>1 : {scored.riskReward.toFixed(2)}</b>
                      </span>
                      <span className={styles.reasonPill}>{scored.reason.split(' | ')[0]}</span>
                    </div>
                  </div>

                  {/* Price Progress Bar Slider */}
                  <PriceProgressBar sl={scored.sl} entry={scored.entry} current={item.currentPrice} tp2={scored.tp2} />

                  {/* Technical Accordion Toggle */}
                  <div className={styles.detailsToggle}>
                    <button
                      type="button"
                      onClick={() => setExpandedSymbol(isExpanded ? null : item.symbol)}
                      className={styles.toggleBtn}
                    >
                      <span>
                        {isExpanded
                          ? 'ซ่อนการประเมินปัจจัยเชิงปริมาณ'
                          : 'ดูการประเมินปัจจัยเชิงปริมาณ (Proprietary Multi-Factor Breakdown)'}
                      </span>
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </div>

                  {isExpanded && <TechnicalAccordion scored={scored} currentPrice={item.currentPrice} />}

                  <div className={styles.cardActions}>
                    <button
                      type="button"
                      onClick={() => handleTogglePick(item, 'SET')}
                      className={`${styles.actionBtn} ${isTracked ? styles.actionBtnPicked : styles.actionBtnSecondary}`}
                    >
                      {isTracked ? '✓ บันทึกใน หุ้นไทย Picks แล้ว' : '+ เพิ่มเข้า หุ้นไทย Picks'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSpeakSingle({ symbol: item.symbol, entry: scored.entry, tp1: scored.tp1, sl: scored.sl, status: item.currentPrice <= scored.entry * 1.01 ? 'อยู่ในโซนซื้อ' : 'รอรับย่อ', market: 'SET' })}
                      className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
                      title="ฟังเสียงสัญญาณของหุ้นไทยตัวนี้"
                    >
                      <Volume2 size={14} /> ฟังเสียง
                    </button>
                    {onSelectSymbol && (
                      <button
                        type="button"
                        onClick={() => handleGoToChart(item)}
                        className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
                        title="เปิดดูกราฟเทคนิค TradingView"
                      >
                        ดูกราฟ ↗
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 3: PICKS LEDGER & PERFORMANCE TRACKING
          ────────────────────────────────────────────────────────────────────────── */}
      {(activeTab === 'picks-ledger' || (isDrTabsIsolated && activeTab === 'workflow' && drWorkflowSubView === 'picks')) && (
        <div className={styles.tabContent}>
          <div className={styles.ledgerContainer}>
            {/* Header Strip */}
            <div className={styles.ledgerHeaderBar}>
              <div>
                <h3 className="text-base font-extrabold text-white m-0 mb-1 flex items-center gap-2">
                  <ListChecks size={20} className="text-sky-400" />
                  <span>แผนเฝ้าดูส่วนตัว (บันทึกในเบราว์เซอร์นี้)</span>
                </h3>
                <p className="text-xs text-slate-400 m-0">
                  รายการที่กดบันทึกไว้เอง ไม่ใช่ออเดอร์หรือไม้จากเซิร์ฟเวอร์ · ไม่รวมสถิติแพ้ชนะ เปิดแท็บ “รอเข้า / ติดตาม / แพ้ชนะ” เพื่อดูไม้จริง
                </p>
              </div>

              <div className={styles.ledgerStatsStrip}>
                <div className={styles.ledgerStatPill}>
                  <span className="text-slate-400">ติดตามอยู่:</span>
                  <strong>{marketPicks.length} ตัว</strong>
                </div>
                <div className={styles.ledgerStatPill}><span>Win rate</span><strong>ไม่นับบันทึกส่วนตัว</strong></div>
              </div>
            </div>

            <nav className={styles.workflowPagination} aria-label="หน้าแผนส่วนตัว"><button type="button" disabled={personalRows.page === 1} onClick={() => setPersonalPage(p => p - 1)}>ก่อนหน้า</button><span>{personalRows.page} / {personalRows.pages} · หน้าละ 7</span><button type="button" disabled={personalRows.page === personalRows.pages} onClick={() => setPersonalPage(p => p + 1)}>ถัดไป</button></nav>
            {/* Filter Pills */}
            <div className={styles.filterPills}>
              {[
                { id: 'all', label: `ทั้งหมด (${marketPicks.length})` },
                { id: 'thai', label: `หุ้นไทย Picks (${marketPicks.filter(p => p.market === 'SET').length})` },
                { id: 'dr', label: `DR Picks (${marketPicks.filter(p => p.market === 'DR80').length})` },
                { id: 'buyzone', label: 'อยู่ใน Buy Zone' },
                { id: 'tp', label: 'Hit TP (ถึงเป้า)' },
                { id: 'sl', label: 'Hit SL (ตัดขาดทุน)' },
              ].filter(f => !['thai', 'dr'].includes(f.id) || f.id === currentMarket).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => { setLedgerFilter(f.id); setPersonalPage(1); }}
                  className={`${styles.filterPill} ${ledgerFilter === f.id ? styles.filterPillActive : ''}`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Ledger Table */}
            <div className={styles.tableCard}>
              <div className={styles.tableResponsive}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>หุ้น / DR</th>
                      <th>ตลาด</th>
                      <th>ราคาเข้า</th>
                      <th>ราคาปัจจุบัน</th>
                      <th>ผลตอบแทน %</th>
                      <th>เป้าหมาย TP1 / TP2</th>
                      <th>ตัดขาดทุน SL</th>
                      <th>R:R</th>
                      <th className={styles.tableSliderCol}>ตำแหน่งราคา</th>
                      <th>สถานะ</th>
                      <th>จัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {personalRows.rows.map((pick) => {
                      const pos = pick.returnPct >= 0;
                      return (
                        <tr key={pick.id}>
                          <td>
                            <span className={styles.assetIdentity}><InstrumentLogo asset={{ market: pick.market === 'SET' ? 'thai' : 'dr', symbol: pick.symbol }} /><b className="text-white text-sm">{pick.symbol}</b></span>
                            <small className="block text-slate-400 text-[11px]">{pick.name}</small>
                          </td>
                          <td>
                            <span
                              className="text-[10px] font-bold px-2 py-0.5 rounded"
                              style={{
                                background: pick.market === 'SET' ? 'rgba(56, 189, 248, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                                color: pick.market === 'SET' ? '#38bdf8' : '#f59e0b',
                              }}
                            >
                              {pick.market}
                            </span>
                          </td>
                          <td>
                            <span className="font-semibold text-slate-300">{pick.entryPrice.toFixed(2)} ฿</span>
                          </td>
                          <td>
                            <b className="text-white font-bold">{pick.currentPrice.toFixed(2)} ฿</b>
                          </td>
                          <td>
                            <strong
                              style={{ color: pos ? '#10b981' : '#ef4444', fontWeight: 800 }}
                            >
                              {pos ? '+' : ''}{pick.returnPct.toFixed(2)}%
                            </strong>
                          </td>
                          <td>
                            <span className="text-emerald-400 font-semibold">{pick.tp1.toFixed(2)}</span>
                            <small className="text-slate-400 block text-[10px]">TP2: {pick.tp2.toFixed(2)}</small>
                          </td>
                          <td>
                            <span className="text-red-400 font-semibold">{pick.sl.toFixed(2)}</span>
                          </td>
                          <td>
                            <span className="text-slate-300 font-medium">1 : {pick.riskReward.toFixed(2)}</span>
                          </td>
                          <td className={styles.tableSliderCol}>
                            <PriceProgressBar
                              sl={pick.sl}
                              entry={pick.entryPrice}
                              current={pick.currentPrice}
                              tp2={pick.tp2}
                            />
                          </td>
                          <td>
                            <span
                              className={`${styles.morningStatusPill} ${pick.status.includes('Hit TP')
                                ? styles.statusHitTp
                                : pick.status.includes('Hit SL')
                                  ? styles.statusHitSl
                                  : pick.status === 'In Buy Zone'
                                    ? styles.statusInBuyZone
                                    : pick.status === 'Near TP'
                                      ? styles.statusNearTp
                                      : styles.statusWaiting
                                }`}
                            >
                              {pick.status}
                            </span>
                          </td>
                          <td>
                            <div className="flex items-center gap-1.5">
                              {onSelectSymbol && (
                                <button
                                  type="button"
                                  onClick={() => handleGoToChart(pick)}
                                  className={styles.singleSpeakBtn}
                                  title="เปิดดูกราฟเทคนิค TradingView"
                                >
                                  <ArrowUpRight size={13} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleSpeakSingle({ symbol: pick.symbol, entry: pick.entryPrice, tp1: pick.tp1, sl: pick.sl, status: pick.status, market: pick.market })}
                                className={styles.singleSpeakBtn}
                                title="ฟังเสียงเตือน"
                              >
                                <Volume2 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTrackedPicks(prev => prev.filter(p => p.id !== pick.id));
                                  setToastData({
                                    title: `ลบ ${pick.symbol} ออกจากบันทึกแล้ว`,
                                    desc: 'อัปเดตรายการเรียบร้อย',
                                    type: 'info',
                                  });
                                }}
                                className={styles.rowRemoveBtn}
                                title="ลบออกจากบันทึก"
                                aria-label={`ลบ ${pick.symbol}`}
                              >
                                <X size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 4: INDICATIVE & ARBITRAGE BRIDGE
          ────────────────────────────────────────────────────────────────────────── */}
      {currentMarket !== 'thai' && activeTab === 'dr-bridge' && (
        <div className={styles.tabContent}>
          <div style={{ marginBottom: '18px' }}>
            <MarketCompareLab
              market="dr"
              seedRows={scoredDRs.length ? scoredDRs : drFeaturedLiveRows}
              initialSymbols={drCompareSymbols}
              onOpenXray={setDrXrayRow}
              onSelectSizing={(row) => {
                setDrSizingPreset({ ticker: row.symbol, entry: row.plan?.entry ?? row.price, stop: row.plan?.stopLoss });
                setActiveTab('sizing');
              }}
              onSelectChart={handleGoToChart}
            />
          </div>

          <div className={styles.bridgeIntroCard} style={{ padding: '12px 16px', marginBottom: '12px' }}>
            <div className={styles.bridgeIconWrap} style={{ width: '36px', height: '36px' }}>
              <Coins size={20} className="text-amber-400" />
            </div>
            <div>
              <h3 className={styles.bridgeTitle} style={{ fontSize: '14.5px', marginBottom: '2px' }}>Arbitrage Sandbox · คำนวณส่วนต่างราคา DR กับหุ้นแม่ (USD/THB)</h3>
              <p className={styles.bridgeDesc} style={{ fontSize: '12px', margin: 0 }}>
                ปรับราคาหุ้นแม่และค่าเงินบาทเพื่อเช็ก Fair Value (Premium/Discount %) ได้ทันที
              </p>
            </div>
          </div>

          {/* Interactive Calculator Sandbox */}
          <div className={styles.sandboxCard}>
            <div className={styles.sandboxHeader}>
              <Zap size={18} />
              <h4>เครื่องคำนวณ Indicative Fair Value แบบปรับตัวแปรสด</h4>
            </div>

            <div className={styles.sandboxGrid}>
              <div className={styles.inputGroup}>
                <label>ราคาหุ้นแม่ (USD)</label>
                <input
                  type="number"
                  step="0.1"
                  value={calcUnderlying}
                  onChange={(e) => setCalcUnderlying(e.target.value)}
                  className={styles.calcInput}
                />
              </div>

              <div className={styles.inputGroup}>
                <label>อัตราแลกเปลี่ยน (USD/THB)</label>
                <input
                  type="number"
                  step="0.05"
                  value={calcFxRate}
                  onChange={(e) => setCalcFxRate(e.target.value)}
                  className={styles.calcInput}
                />
              </div>

              <div className={styles.inputGroup}>
                <label>อัตราส่วนแปลงสภาพ (DR : 1 Share)</label>
                <input
                  type="number"
                  step="1"
                  value={calcRatio}
                  onChange={(e) => setCalcRatio(e.target.value)}
                  className={styles.calcInput}
                />
              </div>

              <div className={styles.inputGroup}>
                <label>ราคา DR บนกระดานไทย (THB)</label>
                <input
                  type="number"
                  step="0.05"
                  value={calcMarketDr}
                  onChange={(e) => setCalcMarketDr(e.target.value)}
                  className={styles.calcInput}
                />
              </div>
            </div>

            {liveArbitrage && (
              <div className={styles.calcOutputStrip}>
                <div className={styles.outBox}>
                  <span>Indicative Fair Price (ราคาที่ควรจะเป็น)</span>
                  <strong>{liveArbitrage.fairPriceThb.toFixed(2)} บาท</strong>
                </div>
                <div className={styles.outBox}>
                  <span>ส่วนต่างราคา (Spread)</span>
                  <strong style={{ color: liveArbitrage.diffPct < 0 ? '#10b981' : '#f59e0b' }}>
                    {liveArbitrage.diffThb > 0 ? '+' : ''}
                    {liveArbitrage.diffThb.toFixed(2)} บาท ({liveArbitrage.diffPct > 0 ? '+' : ''}
                    {liveArbitrage.diffPct.toFixed(2)}%)
                  </strong>
                </div>
                <div className={styles.outBox}>
                  <span>สถานะการประเมิน</span>
                  <span
                    className={styles.statusPill}
                    style={{ backgroundColor: `${liveArbitrage.color}20`, color: liveArbitrage.color }}
                  >
                    {liveArbitrage.label}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Reference Table */}
          <div className={styles.tableCard}>
            <h4 className={styles.tableHeading}>ตารางเปรียบเทียบ Arbitrage ของ DR80 ยอดนิยม</h4><p role="status">แสดงส่วนต่างเมื่อราคา DR หุ้นแม่ และ FX มีเวลาอ้างอิงห่างกันไม่เกิน 15 นาที · หากเวลาไม่ตรงกันจะยังไม่แสดง Fair Price</p>
            <div className={styles.tableResponsive}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>DR Symbol</th>
                    <th>หุ้นแม่ / สกุลเงิน</th>
                    <th>อัตราส่วน</th>
                    <th>ราคาประเมิน (Fair THB)</th>
                    <th>ราคาตลาด SET (THB)</th>
                    <th>Premium / Discount</th>
                    <th>สถานะ</th>
                    <th>จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {scoredDRs.map((item) => {
                    const b = item.bridge;
                    if (!b) return null;
                    return (
                      <tr key={item.symbol}>
                        <td>
                          <span className={styles.assetIdentity}><InstrumentLogo asset={{ market: 'dr', symbol: item.symbol }} /><span><b>{item.symbol}</b><small className="block text-slate-400">{item.name}</small></span></span>
                        </td>
                        <td>{item.underlyingUsd?.toFixed(2)} {item.currency}</td>
                        <td>{item.conversionRatio} : 1</td>
                        <td>
                          <b>{b.fairPriceThb.toFixed(2)} ฿</b>
                        </td>
                        <td>
                          <b className="text-white">{item.currentDrPrice.toFixed(2)} ฿</b>
                        </td>
                        <td style={{ color: b.diffPct < 0 ? '#10b981' : '#f59e0b', fontWeight: 'bold' }}>
                          {b.diffPct > 0 ? '+' : ''}
                          {b.diffPct.toFixed(2)}%
                        </td>
                        <td>
                          <span
                            className={styles.tablePill}
                            style={{ backgroundColor: `${b.color}25`, color: b.color }}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button type="button" className={styles.quickPillBtn} onClick={() => setDrXrayRow(item)}>🔎 X-Ray</button>
                            <button type="button" className={styles.quickPillBtn} onClick={() => setDrCompareSymbols(prev => (prev.includes(item.symbol) ? prev : [item.symbol, ...prev.slice(0, 3)]))}>⚔️ เพิ่มเทียบ</button>
                            <button type="button" className={styles.quickPillBtn} onClick={() => handleGoToChart(item)}>กราฟ ↗</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 5: THAI HIGH-DIVIDEND PORTFOLIO (SETHD)
          ────────────────────────────────────────────────────────────────────────── */}
      {currentMarket === 'thai' && activeTab === 'thai-dividend' && (
        <div className={styles.tabContent}><p role="status">ยังไม่มีแหล่งข้อมูลเงินปันผลและวัน XD ที่ยืนยันแล้ว จึงยังไม่แสดง Yield หรือคะแนนความปลอดภัย · สัดส่วนด้านล่างเป็นโมเดลประกอบการศึกษา</p>
          <div className={styles.divHeroCard}>
            <div className={styles.divHeroLeft}>
              <div className={styles.divBadge}>
                <Landmark size={14} />
                <span>THAI HIGH-DIVIDEND STRATEGY (SETHD)</span>
              </div>
              <h3>พอร์ตหุ้นปันผลไทยที่มีวินัยก่อนผลตอบแทน</h3>
              <p>
                คัดกรองหุ้นปันผลสูง มีประวัติการจ่ายเงินปันผลต่อเนื่อง กระแสเงินสดมั่นคง และอัตราเงินปันผลตอบแทน (Dividend Yield) สูงกว่าค่าเฉลี่ยตลาด
                พร้อมโมเดลจัดสรรพอร์ต 5 ระดับเพื่อลดความผันผวน
              </p>
            </div>

            <div className={styles.divHeroRight}>
              <div className={styles.yieldHighlight}>
                <span>ค่าเฉลี่ย Dividend Yield</span>
                <strong>{liveData?.avgDivYield && liveData.avgDivYield !== '—' ? `${liveData.avgDivYield}%` : '—'}</strong>
                <small>รอข้อมูลเงินปันผลที่ยืนยันแล้ว</small>
              </div>
            </div>
          </div>

          {/* Model Allocation Grid */}
          <div className={styles.modelSection}>
            <h4 className={styles.sectionTitle}>
              <PieChart size={18} />
              <span>โมเดลจัดสรรพอร์ตปันผล 5 ระดับ (Disciplined Allocation)</span>
            </h4>
            <div className={styles.modelGrid}>
              {THAI_DIVIDEND_PORTFOLIO_MODEL.map((m) => (
                <div key={m.bucket} className={styles.modelBox}>
                  <div className={styles.modelTop}>
                    <span className={styles.modelName}>{m.bucket}</span>
                    <strong className={styles.modelPct}>{m.target}%</strong>
                  </div>
                  <p className={styles.modelDesc}>{m.description}</p>
                  <div className={styles.modelTags}>
                    {m.examples.map((ex) => (
                      <span key={ex} className={styles.modelTag}>
                        {ex}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Thai Dividend Stocks Table */}
          <div className={styles.tableCard}>
            <h4 className={styles.tableHeading}>
              <CalendarDays size={18} />
              <span>เรดาร์หุ้นปันผลเด่น &amp; ปฏิทินวันขึ้นเครื่องหมาย XD (Thai Dividend Radar)</span>
            </h4>

            <div className={styles.tableResponsive}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>หุ้นไทย</th>
                    <th>กลุ่มอุตสาหกรรม</th>
                    <th>ราคาล่าสุด</th>
                    <th>ปันผลต่อปี</th>
                    <th>Dividend Yield</th>
                    <th>รอบการจ่าย</th>
                    <th>วัน XD ล่าสุด / ถัดไป</th>
                    <th>Safety Score</th>
                  </tr>
                </thead>
                <tbody>
                  {liveDividendStocks.map((stock) => (
                    <tr key={stock.symbol}>
                      <td>
                        <b className="text-emerald-400">{stock.symbol}</b>
                        <small className="block text-slate-400">{stock.name}</small>
                      </td>
                      <td>
                        <span className={styles.sectorPill}>{stock.sector}</span>
                      </td>
                      <td>
                        <b>{stock.price.toFixed(2)} ฿</b>
                      </td>
                      <td>{stock.annualDividend.toFixed(2)} ฿</td>
                      <td>
                        <strong className="text-emerald-400 font-bold">{stock.yieldPct.toFixed(2)}%</strong>
                      </td>
                      <td>{stock.frequency}</td>
                      <td>
                        <span className="text-slate-300 font-medium">{stock.lastXdDate}</span>
                        <small className="block text-amber-400 text-[11px]">{stock.nextXdDate}</small>
                      </td>
                      <td>
                        <div className={styles.safetyBox}>
                          <div className={styles.safetyTrack}>
                            <div className={styles.safetyBar} style={{ width: `${stock.safetyScore}%` }} />
                          </div>
                          <span>{stock.safetyScore}/100</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <MarketXrayDrawer
        market="dr"
        row={drXrayRow}
        onClose={() => setDrXrayRow(null)}
        onSendToSizing={(r) => {
          setDrSizingPreset({ ticker: r.symbol, entry: r.plan?.entry ?? r.price, stop: r.plan?.stopLoss });
          setActiveTab('sizing');
        }}
        onSendToCompare={(sym) => {
          setDrCompareSymbols(prev => (prev.includes(sym) ? prev : [sym, ...prev.slice(0, 3)]));
          setActiveTab('dr-bridge');
        }}
        onOpenChart={handleGoToChart}
      />
    </section>
  );
}
