'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useDeskResource } from '../workspace/use-desk-resource.jsx';
import { buildTfexContracts } from '../../markets/tfex-contracts.mjs';
import TfexWarRoom from './tfex-war-room.jsx';
import { AlertsPanel } from '../tfex-intelligence/panels.jsx';
import { lineLoginHref } from '../../membership/return-path.mjs';
import {
  TFEX_PRODUCT_SPECS,
  buildOptionsStrategyPayoff,
  buildPlaybookLegs,
  calculateTfex2RSizing,
  calculateTfexPlanPnl,
  evaluateTfexPortfolioStress,
  summarizeTfexPlans,
} from '../../tfex/engine.mjs';
import styles from './tfex-terminal.module.css';

const valueText = (v, d = 2) => (Number.isFinite(v) ? v.toLocaleString('th-TH', { maximumFractionDigits: d }) : '—');
const thbText = v => (Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${Math.round(v).toLocaleString('en-US')} ฿` : '—');

export const TFEX_SPECS = {
  S50: { ...TFEX_PRODUCT_SPECS.S50, symbol: 'S50Z26', futuresPrice: NaN, spotPrice: NaN, basis: NaN, change: '—', changePercent: '—', isUp: true },
  GO: { ...TFEX_PRODUCT_SPECS.GO, symbol: 'GOZ26', futuresPrice: NaN, spotPrice: NaN, basis: NaN, change: '—', changePercent: '—', isUp: true },
  SVF: { ...TFEX_PRODUCT_SPECS.SVF, symbol: 'SVFZ26', futuresPrice: NaN, spotPrice: NaN, basis: NaN, change: '—', changePercent: '—', isUp: false },
  USD: { ...TFEX_PRODUCT_SPECS.USD, symbol: 'USDZ26', futuresPrice: NaN, spotPrice: NaN, basis: NaN, change: '—', changePercent: '—', isUp: false },
};

const PLAYBOOK_PRESETS = [
  { id: 'bull-put-credit', title: '🛡️ Bull Put Credit', badge: 'POP ~74%', tone: 'credit', desc: 'ขาย Put ใต้แนวรับ + ซื้อ Put กันเจ๊ง · ขึ้น/นิ่งได้พรีเมียม' },
  { id: 'bear-call-credit', title: '🛡️ Bear Call Credit', badge: 'POP ~74%', tone: 'credit', desc: 'ขาย Call เหนือแนวต้าน + ซื้อ Call กันเจ๊ง · ลง/นิ่งได้พรีเมียม' },
  { id: 'iron-condor', title: '🦅 Iron Condor', badge: 'POP ~72%', tone: 'credit', desc: 'ขายกรอบบน+ล่างพร้อมปีกกันความเสี่ยง · เก็บเงินไซด์เวย์' },
  { id: 'bull-call', title: '🐂 Bull Call Debit', badge: 'ฝั่งขึ้น', tone: 'debit', desc: 'ซื้อ Call ATM + ขาย Call OTM (+25 จุด) คุมต้นทุน' },
  { id: 'bear-put', title: '🐻 Bear Put Debit', badge: 'ฝั่งลง', tone: 'debit', desc: 'ซื้อ Put ATM + ขาย Put OTM (-25 จุด) ดักหลุดแนวรับ' },
  { id: 'long-straddle', title: '⚡ Long Straddle', badge: 'ดักข่าวแรง', tone: 'debit', desc: 'ซื้อ Call + Put ATM ดักระเบิดความผันผวนสองทิศทาง' },
  { id: 'protective-put', title: '🛟 Protective Put', badge: 'กันพอร์ตหุ้น', tone: 'hedge', desc: 'ซื้อ Put OTM (-25 จุด) ประกันพอร์ตหุ้นไทยเวลาตลาดลงแรง' },
];

const STRATEGY_LABELS = {
  'VWAP_PULLBACK': 'VWAP + EMA20 Pullback',
  'ORB_RETEST': 'ORB 30m + Retest',
  'LIQUIDITY_SWEEP': 'Liquidity Sweep Reversal',
  'BB_SQUEEZE': 'Bollinger Squeeze',
  'BULL_PUT_CREDIT': 'Bull Put Credit Spread',
  'BEAR_CALL_CREDIT': 'Bear Call Credit Spread',
  'IRON_CONDOR': 'Iron Condor',
  '2R_PLAN': '2R Swing/Daily',
  'OPTIONS_SPREAD': 'Options Spread',
  'HEDGE': 'Portfolio Hedge',
};

function OptionsPayoffSvg({ payoff, spotPrice }) {
  if (!payoff?.points?.length) return null;
  const width = 560;
  const height = 150;
  const padX = 28;
  const padY = 18;
  const values = payoff.points.map(p => p.payoffThb);
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(0, ...values);
  const spanY = Math.max(1000, maxVal - minVal);
  const minStrike = payoff.points[0].strike;
  const maxStrike = payoff.points[payoff.points.length - 1].strike;
  const spanX = Math.max(1, maxStrike - minStrike);

  const toX = strike => padX + ((strike - minStrike) / spanX) * (width - padX * 2);
  const toY = val => padY + ((maxVal - val) / spanY) * (height - padY * 2);
  const zeroY = toY(0);
  const polyline = payoff.points.map(p => `${toX(p.strike).toFixed(1)},${toY(p.payoffThb).toFixed(1)}`).join(' ');
  const spotX = Number.isFinite(spotPrice) && spotPrice >= minStrike && spotPrice <= maxStrike ? toX(spotPrice) : null;

  return (
    <div className={styles.payoffChartWrap}>
      <svg className={styles.payoffSvg} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="กราฟผลตอบแทน Options เมื่อหมดอายุ">
        <line x1={padX} y1={zeroY} x2={width - padX} y2={zeroY} stroke="rgba(148,163,184,0.45)" strokeDasharray="4 4" strokeWidth="1" />
        {spotX !== null && (
          <line x1={spotX} y1={padY} x2={spotX} y2={height - padY} stroke="rgba(251,191,36,0.65)" strokeDasharray="3 3" strokeWidth="1.2" />
        )}
        <polyline fill="none" stroke="#22d3ee" strokeWidth="2.5" points={polyline} />
        <text x={padX} y={height - 4} fill="#94a3b8" fontSize="10">{minStrike}</text>
        <text x={width - padX} y={height - 4} fill="#94a3b8" fontSize="10" textAnchor="end">{maxStrike}</text>
        <text x={padX} y={12} fill="#34d399" fontSize="10">+{Math.round(maxVal).toLocaleString('en-US')}฿</text>
        <text x={width - padX} y={12} fill="#fb7185" fontSize="10" textAnchor="end">{Math.round(minVal).toLocaleString('en-US')}฿</text>
      </svg>
    </div>
  );
}

export default function TfexTerminal({ selectedSymbol = 'S50Z26', onSelect, intelligenceRights = null, initialTab = 'options', externalTab = null, onTabChange = null, marketLocked = false, loginHref = '/account', onLiveStatusChange = null }) {
  const contracts = useMemo(() => buildTfexContracts(), []);
  const quoteSymbols = useMemo(() => Object.keys(TFEX_SPECS)
    .map(root => contracts.find(c => c.root === root && c.symbol === selectedSymbol)?.symbol || contracts.find(c => c.root === root)?.symbol)
    .filter(Boolean), [contracts, selectedSymbol]);

  const intelProduct = selectedSymbol?.startsWith('GO')
    ? 'GO'
    : selectedSymbol?.startsWith('SVF')
      ? 'SVF'
      : selectedSymbol?.startsWith('USD')
        ? 'USD'
        : 'S50';

  const liveSnapshotQuotes = useDeskResource('/api/tfex/live-snapshot?snapshot=0', { interval: 90_000, enabled: true });
  const activeSnapshotFeed = useDeskResource('/api/tfex/live-snapshot?product=' + intelProduct, { interval: 90_000, enabled: true });
  const alertsFeed = useDeskResource('/api/tfex/alerts', { interval: 60_000, enabled: true });
  const quoteFeed = useDeskResource('/api/tfex/quotes?symbols=' + quoteSymbols.join(','), { interval: 90_000, enabled: !marketLocked });
  const optionSeries = contracts.find(c => c.root === 'S50' && c.symbol === selectedSymbol)?.symbol
    || contracts.find(c => c.root === 'S50')?.symbol
    || 'S50Z26';
  const chainFeed = useDeskResource('/api/tfex/options?series=' + optionSeries, { interval: 90_000, enabled: true });
  const journalFeed = useDeskResource('/api/tfex/journal?sync=1', { enabled: !marketLocked });

  const mergedQuotes = useMemo(() => {
    const bySymbol = new Map();
    for (const q of liveSnapshotQuotes.data?.quotes || []) {
      if (q?.symbol) bySymbol.set(q.symbol, q);
    }
    for (const q of quoteFeed.data?.quotes || []) {
      if (q?.symbol && Number.isFinite(q?.price)) bySymbol.set(q.symbol, q);
    }
    return [...bySymbol.values()];
  }, [liveSnapshotQuotes.data, quoteFeed.data]);

  const hasLiveQuotes = mergedQuotes.some(q => Number.isFinite(q?.price) && q.price > 0);
  useEffect(() => {
    if (hasLiveQuotes) onLiveStatusChange?.(true);
  }, [hasLiveQuotes, onLiveStatusChange]);

  const specsMap = useMemo(() => Object.fromEntries(
    Object.entries(TFEX_SPECS).map(([root, spec]) => {
      const symbol = quoteSymbols.find(s => s.startsWith(root)) || spec.symbol;
      const quote = mergedQuotes.find(q => q.symbol === symbol || q.root === root);
      const underlyingPrice = root === 'S50' ? (quoteFeed.data?.underlying?.price ?? NaN) : NaN;
      const futuresPrice = quote?.price ?? NaN;
      return [
        root,
        {
          ...spec,
          symbol,
          futuresPrice,
          spotPrice: underlyingPrice,
          basis: root === 'S50' && Number.isFinite(futuresPrice) && Number.isFinite(underlyingPrice)
            ? futuresPrice - underlyingPrice
            : NaN,
          volume: quote?.volume ?? null,
          openInterest: quote?.openInterest ?? null,
          marketStatus: quote?.marketStatus ?? null,
          change: quote?.change == null ? '—' : `${quote.change >= 0 ? '+' : ''}${valueText(quote.change)}`,
          changePercent: quote?.changePercent == null ? '—' : `${quote.changePercent >= 0 ? '+' : ''}${valueText(quote.changePercent)}%`,
          isUp: (quote?.change ?? 0) >= 0,
        },
      ];
    })
  ), [quoteSymbols, mergedQuotes, quoteFeed.data]);

  const quotePriceMap = useMemo(() => {
    const map = {};
    for (const q of mergedQuotes) {
      if (Number.isFinite(q?.price) && q.price > 0) map[q.symbol] = q.price;
    }
    return map;
  }, [mergedQuotes]);

  const OPTIONS_STRIKES_DATA = chainFeed.data?.rows || [];
  const underlyingPrice = chainFeed.data?.underlyingPrice ?? specsMap.S50?.futuresPrice ?? NaN;

  const [internalTab, setInternalTab] = useState(initialTab); // 'intelligence' | 'options' | 'margin' | 'futures' | 'sizing' | 'journal' | 'alerts'
  const activeTab = externalTab || internalTab;
  const setActiveTab = (nextTab) => {
    setInternalTab(nextTab);
    onTabChange?.(nextTab);
  };
  const [optionsFilter, setOptionsFilter] = useState('all'); // 'all' | 'atm' | 'highOi'
  const [selectedStrategy, setSelectedStrategy] = useState(null);
  const [playbookId, setPlaybookId] = useState('bull-put-credit');
  const [customLegs, setCustomLegs] = useState([]);
  const [syncBusy, setSyncBusy] = useState(false);

  // Single Contract Margin Shield State
  const [marginEquity, setMarginEquity] = useState(200000);
  const [marginProduct, setMarginProduct] = useState('S50');
  const [marginContracts, setMarginContracts] = useState(5);
  const [marginSide, setMarginSide] = useState('LONG');
  const [marginEntry, setMarginEntry] = useState(894.2);
  const syncedMarginRef = useRef({ product: null, price: null });
  const liveMarginPrice = specsMap[marginProduct]?.futuresPrice;

  useEffect(() => {
    if (!Number.isFinite(liveMarginPrice) || liveMarginPrice <= 0) return;
    const rounded = Number(liveMarginPrice.toFixed(2));
    if (syncedMarginRef.current.product === marginProduct && syncedMarginRef.current.price === rounded) return;
    syncedMarginRef.current = { product: marginProduct, price: rounded };
    setMarginEntry(rounded);
  }, [marginProduct, liveMarginPrice]);

  // Multi-Asset What-If Simulator State
  const [riskSubMode, setRiskSubMode] = useState('whatif'); // 'whatif' | 'single'
  const [whatIfEquity, setWhatIfEquity] = useState(300000);
  const [whatIfS50Side, setWhatIfS50Side] = useState('LONG');
  const [whatIfS50Contracts, setWhatIfS50Contracts] = useState(5);
  const [whatIfGoSide, setWhatIfGoSide] = useState('LONG');
  const [whatIfGoContracts, setWhatIfGoContracts] = useState(2);
  const [whatIfSvfSide, setWhatIfSvfSide] = useState('LONG');
  const [whatIfSvfContracts, setWhatIfSvfContracts] = useState(0);
  const [whatIfUsdSide, setWhatIfUsdSide] = useState('LONG');
  const [whatIfUsdContracts, setWhatIfUsdContracts] = useState(0);
  const [whatIfS50Shock, setWhatIfS50Shock] = useState(-15);
  const [whatIfGoShock, setWhatIfGoShock] = useState(-20);
  const [whatIfSvfShock, setWhatIfSvfShock] = useState(0);
  const [whatIfUsdShock, setWhatIfUsdShock] = useState(0);

  // 2R Sizing State
  const [sizingCapital, setSizingCapital] = useState(300000);
  const [sizingRiskPct, setSizingRiskPct] = useState(2);
  const [sizingSlPoints, setSizingSlPoints] = useState(5.0);
  const [sizingSide, setSizingSide] = useState('LONG');

  // Journal State & Feedback
  const [journalForm, setJournalForm] = useState({
    symbol: specsMap.S50.symbol,
    side: 'LONG',
    contracts: 2,
    entryPrice: '',
    stopLoss: '',
    targetPrice: '',
    status: 'planned',
    strategyTag: '2R_PLAN',
    notes: '',
  });
  const [journalBusy, setJournalBusy] = useState(false);
  const [journalNotice, setJournalNotice] = useState('');
  const [journalError, setJournalError] = useState('');
  const [closeDrafts, setCloseDrafts] = useState({});
  const [profileHydrated, setProfileHydrated] = useState(false);

  // Hydrate persisted Risk Profile once from /api/tfex/journal
  useEffect(() => {
    const profile = journalFeed.data?.riskProfile;
    if (!profile || profileHydrated) return;
    setProfileHydrated(true);
    setSizingCapital(profile.equityThb || 300000);
    setSizingRiskPct(profile.riskPct || 2);
    setMarginProduct(profile.defaultProduct || 'S50');
    setSizingSlPoints(profile.slPoints || 5);
    if (profile.whatIf) {
      setWhatIfEquity(profile.whatIf.equityThb ?? 300000);
      setWhatIfS50Side(profile.whatIf.s50Side ?? 'LONG');
      setWhatIfS50Contracts(profile.whatIf.s50Contracts ?? 5);
      setWhatIfGoSide(profile.whatIf.goSide ?? 'LONG');
      setWhatIfGoContracts(profile.whatIf.goContracts ?? 2);
      setWhatIfSvfSide(profile.whatIf.svfSide ?? 'LONG');
      setWhatIfSvfContracts(profile.whatIf.svfContracts ?? 0);
      setWhatIfUsdSide(profile.whatIf.usdSide ?? 'LONG');
      setWhatIfUsdContracts(profile.whatIf.usdContracts ?? 0);
      setWhatIfS50Shock(profile.whatIf.s50Shock ?? -15);
      setWhatIfGoShock(profile.whatIf.goShock ?? -20);
      setWhatIfSvfShock(profile.whatIf.svfShock ?? 0);
      setWhatIfUsdShock(profile.whatIf.usdShock ?? 0);
    }
  }, [journalFeed.data, profileHydrated]);

  const currentSpec = specsMap[marginProduct] || specsMap.S50;

  // Single margin shield calculations
  const totalIm = marginContracts * currentSpec.im;
  const totalMm = marginContracts * currentSpec.mm;
  const totalFm = marginContracts * currentSpec.fm;
  const marginUsagePct = marginEquity > 0 ? ((totalIm / marginEquity) * 100).toFixed(1) : '0.0';
  const pointsToCall = marginContracts > 0 ? Math.max(0, (marginEquity - totalMm) / (marginContracts * currentSpec.multiplier)) : 0;
  const pointsToForce = marginContracts > 0 ? Math.max(0, (marginEquity - totalFm) / (marginContracts * currentSpec.multiplier)) : 0;
  const callPriceTrigger = marginSide === 'LONG' ? (marginEntry - pointsToCall).toFixed(2) : (marginEntry + pointsToCall).toFixed(2);
  const forcePriceTrigger = marginSide === 'LONG' ? (marginEntry - pointsToForce).toFixed(2) : (marginEntry + pointsToForce).toFixed(2);
  const isDangerousLeverage = pointsToCall < 30 || Number(marginUsagePct) > 75;
  const isModerateLeverage = pointsToCall >= 30 && pointsToCall < 70;

  // Multi-asset What-If stress calculation
  const stressReport = useMemo(() => evaluateTfexPortfolioStress({
    equityThb: whatIfEquity,
    positions: [
      { product: 'S50', symbol: specsMap.S50.symbol, side: whatIfS50Side, contracts: whatIfS50Contracts },
      { product: 'GO', symbol: specsMap.GO.symbol, side: whatIfGoSide, contracts: whatIfGoContracts },
      { product: 'SVF', symbol: specsMap.SVF.symbol, side: whatIfSvfSide, contracts: whatIfSvfContracts },
      { product: 'USD', symbol: specsMap.USD.symbol, side: whatIfUsdSide, contracts: whatIfUsdContracts },
    ],
    shocks: { S50: whatIfS50Shock, GO: whatIfGoShock, SVF: whatIfSvfShock, USD: whatIfUsdShock },
  }), [
    whatIfEquity, specsMap,
    whatIfS50Side, whatIfS50Contracts, whatIfS50Shock,
    whatIfGoSide, whatIfGoContracts, whatIfGoShock,
    whatIfSvfSide, whatIfSvfContracts, whatIfSvfShock,
    whatIfUsdSide, whatIfUsdContracts, whatIfUsdShock,
  ]);

  // 2R Sizing calculations
  const sizingResult = useMemo(() => calculateTfex2RSizing({
    capitalThb: sizingCapital,
    riskPct: sizingRiskPct,
    slPoints: sizingSlPoints,
    product: marginProduct,
    entryPrice: Number.isFinite(currentSpec.futuresPrice) ? currentSpec.futuresPrice : null,
    side: sizingSide,
  }), [sizingCapital, sizingRiskPct, sizingSlPoints, marginProduct, currentSpec.futuresPrice, sizingSide]);

  // Options Chain filters & dynamic metrics
  const filteredStrikes = useMemo(() => {
    if (optionsFilter === 'atm') {
      return OPTIONS_STRIKES_DATA.filter(s => Math.abs(s.strike - (chainFeed.data?.underlyingPrice ?? underlyingPrice ?? NaN)) <= 25);
    }
    if (optionsFilter === 'highOi') {
      return OPTIONS_STRIKES_DATA.filter(s => s.callOi >= 6000 || s.putOi >= 6000);
    }
    return OPTIONS_STRIKES_DATA;
  }, [optionsFilter, OPTIONS_STRIKES_DATA, chainFeed.data, underlyingPrice]);

  const totalCallOi = chainFeed.data?.summary?.totalCallOi ?? NaN;
  const totalPutOi = chainFeed.data?.summary?.totalPutOi ?? NaN;
  const oiSum = Number.isFinite(totalCallOi) && Number.isFinite(totalPutOi) ? totalCallOi + totalPutOi : 0;
  const callPct = oiSum > 0 ? Math.round((totalCallOi / oiSum) * 100) : 50;
  const putPct = oiSum > 0 ? 100 - callPct : 50;
  const pcrRatio = valueText(chainFeed.data?.summary?.pcr);
  const maxPainStrike = chainFeed.data?.summary?.maxPain ?? NaN;
  const spotDistanceToMaxPain = Number.isFinite(maxPainStrike) && Number.isFinite(underlyingPrice)
    ? `${maxPainStrike - underlyingPrice >= 0 ? '+' : ''}${(maxPainStrike - underlyingPrice).toFixed(1)}`
    : '—';

  // Options Payoff Lab
  const activePlaybook = useMemo(() => {
    if (customLegs.length) {
      return { id: 'custom', title: '🎯 กลยุทธ์ที่เลือกจาก Chain', subtitle: `${customLegs.length} ขาสัญญา (${optionSeries})`, legs: customLegs };
    }
    return buildPlaybookLegs(playbookId, OPTIONS_STRIKES_DATA, underlyingPrice);
  }, [customLegs, playbookId, OPTIONS_STRIKES_DATA, underlyingPrice, optionSeries]);

  const payoffModel = useMemo(
    () => buildOptionsStrategyPayoff({
      spotPrice: Number.isFinite(underlyingPrice) ? underlyingPrice : 1000,
      legs: activePlaybook?.legs || [],
      sigma: chainFeed.data?.sigma ?? 0.18,
      dteDays: chainFeed.data?.dteDays ?? 30,
    }),
    [activePlaybook, underlyingPrice, chainFeed.data?.sigma, chainFeed.data?.dteDays]
  );

  async function saveAlertPrefs(draft) {
    const res = await fetch('/api/tfex/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_prefs', preferences: draft }),
    });
    if (!res.ok) throw new Error('SAVE_ALERTS_FAILED');
    alertsFeed.reload();
  }

  async function addCustomPriceAlert(input) {
    const res = await fetch('/api/tfex/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add_price_alert', ...input }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'ADD_ALERT_FAILED');
    alertsFeed.reload();
  }

  async function deleteCustomPriceAlert(id) {
    const res = await fetch('/api/tfex/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_price_alert', id }),
    });
    if (!res.ok) throw new Error('DELETE_ALERT_FAILED');
    alertsFeed.reload();
  }

  async function sendPlaybookTelegramNow(targetRoot) {
    const res = await fetch('/api/tfex/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'send_telegram_now', root: targetRoot || intelProduct }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'SEND_TG_FAILED');
    alertsFeed.reload();
    return data;
  }

  function jumpToSection(sectionId) {
    if (activeTab !== 'intelligence') {
      setActiveTab('intelligence');
      setTimeout(() => document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleJumpToOptionsStrategy(strategyId) {
    setCustomLegs([]);
    setPlaybookId(strategyId || 'bull-put-credit');
    jumpToSection('tfex-options-section');
  }

  async function handleSyncJournalLive() {
    setSyncBusy(true);
    try {
      await postJournal({ action: 'sync-live' }, 'ซิงก์ราคาสดกับแผนใน Trade Journal เรียบร้อยแล้ว ✓');
    } finally {
      setSyncBusy(false);
    }
  }

  // Journal plans & live mark-to-market summary
  const plans = journalFeed.data?.plans || [];
  const journalSummary = useMemo(() => summarizeTfexPlans(plans, quotePriceMap), [plans, quotePriceMap]);

  async function postJournal(body, successMsg) {
    setJournalBusy(true);
    setJournalError('');
    setJournalNotice('');
    try {
      const response = await fetch('/api/tfex/journal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
      });
      const payload = await response.json();
      if (!response.ok) {
        const msgMap = {
          LOGIN_REQUIRED: 'กรุณาเข้าสู่ระบบด้วย LINE ก่อนบันทึกข้อมูล',
          MEMBERSHIP_REQUIRED: 'สิทธิ PRO VIP เท่านั้นที่บันทึก Trade Journal และ Risk Profile บนคลาวด์ได้',
          DEMO_READ_ONLY: 'โหมด Demo อ่านได้อย่างเดียว ไม่สามารถบันทึกลงฐานข้อมูล',
          INVALID_TFEX_SYMBOL: 'รหัสสัญญา TFEX ไม่ถูกต้อง',
          INVALID_ENTRY_PRICE: 'กรุณาระบุราคาเข้าที่มากกว่า 0',
          EXIT_PRICE_REQUIRED: 'กรุณาระบุราคาปิดสถานะเพื่อคำนวณกำไร/ขาดทุน',
        };
        setJournalError(msgMap[payload.error] || payload.error || 'บันทึกไม่สำเร็จ');
        return false;
      }
      setJournalNotice(successMsg);
      journalFeed.reload();
      return true;
    } catch {
      setJournalError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่');
      return false;
    } finally {
      setJournalBusy(false);
    }
  }

  async function saveRiskProfileToCloud() {
    await postJournal(
      {
        action: 'save-risk-profile',
        equityThb: sizingCapital,
        riskPct: sizingRiskPct,
        defaultProduct: marginProduct,
        slPoints: sizingSlPoints,
        whatIf: {
          equityThb: whatIfEquity,
          s50Side: whatIfS50Side,
          s50Contracts: whatIfS50Contracts,
          goSide: whatIfGoSide,
          goContracts: whatIfGoContracts,
          svfSide: whatIfSvfSide,
          svfContracts: whatIfSvfContracts,
          usdSide: whatIfUsdSide,
          usdContracts: whatIfUsdContracts,
          s50Shock: whatIfS50Shock,
          goShock: whatIfGoShock,
          svfShock: whatIfSvfShock,
          usdShock: whatIfUsdShock,
        },
      },
      'บันทึกโปรไฟล์ความเสี่ยงและพอร์ต What-If ลงคลาวด์แล้ว ✓'
    );
  }

  async function quickSaveFuturesPlan(spec, side = 'LONG', strategyTag = '2R_PLAN') {
    const entry = Number.isFinite(spec.futuresPrice) && spec.futuresPrice > 0 ? Number(spec.futuresPrice.toFixed(2)) : null;
    if (!entry) {
      setJournalForm(prev => ({ ...prev, symbol: spec.symbol, side, strategyTag }));
      setActiveTab('journal');
      setJournalNotice(`เลือก ${spec.symbol} แล้ว กรอกราคาเข้าเพื่อบันทึกแผนลง Journal`);
      return;
    }
    const slDist = spec.root === 'S50' ? 5 : spec.root === 'GO' ? 8 : spec.root === 'SVF' ? 0.4 : 0.2;
    const dir = side === 'SHORT' ? -1 : 1;
    const ok = await postJournal(
      {
        action: 'create-plan',
        symbol: spec.symbol,
        side,
        contracts: 1,
        entryPrice: entry,
        stopLoss: Number((entry - dir * slDist).toFixed(2)),
        targetPrice: Number((entry + dir * slDist * 2).toFixed(2)),
        status: 'planned',
        strategyTag,
        notes: `บันทึกจาก Futures Matrix (${spec.name})`,
      },
      `บันทึกแผน ${side} ${spec.symbol} ลง Trade Journal แล้ว ✓`
    );
    if (ok) setActiveTab('journal');
  }

  function addOptionLeg(strike, type, price) {
    const cleanPrice = Number.isFinite(price) && price >= 0 ? price : 5;
    const legLabel = `${type === 'CALL' ? 'C' : 'P'}${strike}`;
    setSelectedStrategy(`Long ${type === 'CALL' ? 'Call' : 'Put'} ${optionSeries}${legLabel} @ ${valueText(cleanPrice, 1)} จุด`);
    setCustomLegs(prev => [
      ...prev.slice(-3),
      { type, action: 'BUY', strike, premium: cleanPrice, qty: 1, fromLiveChain: Number.isFinite(price) },
    ]);
  }

  function loadOpenPlansToWhatIf() {
    const openPlans = plans.filter(p => p.status === 'open');
    if (!openPlans.length) {
      setJournalError('ยังไม่มีรายการสถานะ OPEN ใน Trade Journal');
      return;
    }
    const sumSide = root => {
      const matched = openPlans.filter(p => p.product === root);
      const net = matched.reduce((acc, p) => acc + (p.side === 'SHORT' ? -p.contracts : p.contracts), 0);
      return { side: net < 0 ? 'SHORT' : 'LONG', contracts: Math.abs(net) };
    };
    const s50 = sumSide('S50');
    const go = sumSide('GO');
    const svf = sumSide('SVF');
    const usd = sumSide('USD');
    setWhatIfS50Side(s50.side); setWhatIfS50Contracts(s50.contracts);
    setWhatIfGoSide(go.side); setWhatIfGoContracts(go.contracts);
    setWhatIfSvfSide(svf.side); setWhatIfSvfContracts(svf.contracts);
    setWhatIfUsdSide(usd.side); setWhatIfUsdContracts(usd.contracts);
    setJournalNotice(`ซิงค์สถานะ OPEN ${openPlans.length} รายการจาก Journal เข้า Simulator แล้ว ✓`);
  }

  return (
    <section className={styles.terminal} aria-label="TFEX and SET50 Options Terminal">
      <div role="status" className={styles.optionsToolbar}>
        <span>
          {quoteFeed.busy
            ? 'กำลังโหลดราคา TFEX…'
            : quoteFeed.error
              ? 'โหลดราคาไม่ได้: ' + quoteFeed.error
              : 'TFEX Open API · ได้รับ ' + (quoteFeed.data?.receivedAt || 'รอข้อมูล') + ' · ดูเวลาอ้างอิงจากผู้ให้บริการ'}
        </span>
        <button type="button" onClick={() => { quoteFeed.reload(); chainFeed.reload(); journalFeed.reload(); }}>
          โหลดราคาล่าสุด
        </button>
      </div>
      {chainFeed.error && <p role="alert">Options Chain: {chainFeed.error}</p>}
      {journalNotice && (
        <div className={styles.toastBanner} role="status">
          <span>{journalNotice}</span>
          <button type="button" onClick={() => setJournalNotice('')} style={{ marginLeft: 'auto', background: 'transparent', border: 0, color: '#ecfdf5', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </div>
      )}
      {journalError && (
        <div className={styles.toastBanner} role="alert" style={{ background: 'linear-gradient(135deg, #7f1d1d, #991b1b)' }}>
          <span>{journalError}</span>
          <button type="button" onClick={() => setJournalError('')} style={{ marginLeft: 'auto', background: 'transparent', border: 0, color: '#fee2e2', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* ─── Header & Contract Selector ─── */}
      <div className={styles.header}>
        <div className={styles.brand}>
          <div className={styles.eyebrow}>
            <span className={styles.eyebrowDot} />
            NUGAOM DERIVATIVES DESK · SET50 &amp; GOLD ONLINE
          </div>
          <h2 className={styles.title}>
            <span>ศูนย์บัญชาการ TFEX &amp; Options</span>
            <span className={styles.titleBadge}>{hasLiveQuotes ? 'SETTRADE LIVE' : marketLocked ? 'PREVIEW' : 'INSTITUTIONAL DESK'}</span>
          </h2>
        </div>

        {/* Contract Ticker Strip */}
        <div className={styles.contractChips} role="group" aria-label="เลือกสัญญาซื้อขาย TFEX">
          {Object.values(specsMap).map(item => {
            const isActive = selectedSymbol === item.symbol;
            return (
              <button
                key={item.symbol}
                type="button"
                className={`${styles.contractChip} ${isActive ? styles.contractChipActive : ''}`}
                onClick={() => {
                  onSelect?.({ symbol: item.symbol, name: item.name, id: 'tfex' });
                }}
                title={`เปิดดูกราฟและราคาจริงสัญญา ${item.symbol}`}
              >
                <span className={styles.chipSymbol}>{item.symbol}</span>
                <span className={styles.chipPrice}>{valueText(item.futuresPrice, item.root === 'USD' || item.root === 'SVF' ? 2 : 1)}</span>
                <span className={item.isUp ? styles.chipChangeUp : styles.chipChangeDown}>
                  {item.changePercent}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Institutional Command Bar (War Room All-in-One + Quick Section Jump & Labs) ─── */}
      <nav className={styles.commandBar} aria-label="เมนูระบบเทอร์มินัล TFEX">
        <div className={styles.commandTabsGroup}>
          <button type="button" className={`${styles.commandTab} ${activeTab === 'intelligence' ? styles.commandTabActive : ''}`} onClick={() => setActiveTab('intelligence')}>
            <div className={styles.commandTabHeader}>
              <span className={styles.commandTabIcon} style={{ color: '#34d399' }}>●</span>
              <span className={styles.commandTabTitle}>War Room ครบวงจร</span>
              <span className={styles.commandTabBadge}>AI</span>
            </div>
          </button>

          <button type="button" className={`${styles.commandTab} ${activeTab === 'futures' ? styles.commandTabActive : ''}`} onClick={() => jumpToSection('tfex-futures-section')}>
            <div className={styles.commandTabHeader}>
              <span className={styles.commandTabIcon} style={{ color: '#38bdf8' }}>▲</span>
              <span className={styles.commandTabTitle}>Futures Matrix</span>
            </div>
          </button>

          <button type="button" className={`${styles.commandTab} ${activeTab === 'options' ? styles.commandTabActive : ''}`} onClick={() => jumpToSection('tfex-options-section')}>
            <div className={styles.commandTabHeader}>
              <span className={styles.commandTabIcon}>◈</span>
              <span className={styles.commandTabTitle}>Options Chain</span>
              <span className={styles.commandTabBadge}>
                {chainFeed.data?.ivPct ? `IV ${chainFeed.data.ivPct}%` : `PCR ${pcrRatio}`}
              </span>
            </div>
          </button>

          <button type="button" className={`${styles.commandTab} ${activeTab === 'journal' ? styles.commandTabActive : ''}`} onClick={() => jumpToSection('tfex-journal-section')}>
            <div className={styles.commandTabHeader}>
              <span className={styles.commandTabIcon} style={{ color: '#c084fc' }}>▤</span>
              <span className={styles.commandTabTitle}>Trade Journal</span>
              <span className={styles.commandTabBadge}>{plans.length}</span>
            </div>
          </button>

          <button type="button" className={`${styles.commandTab} ${activeTab === 'alerts' ? styles.commandTabActive : ''}`} onClick={() => setActiveTab('alerts')}>
            <div className={styles.commandTabHeader}>
              <span className={styles.commandTabIcon} style={{ color: '#38bdf8' }}>🔔</span>
              <span className={styles.commandTabTitle}>แจ้งเตือน Telegram</span>
            </div>
          </button>

          <button type="button" className={`${styles.commandTab} ${activeTab === 'margin' ? styles.commandTabActive : ''}`} onClick={() => setActiveTab('margin')}>
            <div className={styles.commandTabHeader}>
              <span className={styles.commandTabIcon} style={{ color: '#22d3ee' }}>⚡</span>
              <span className={styles.commandTabTitle}>What-If Lab</span>
            </div>
          </button>

          <button type="button" className={`${styles.commandTab} ${activeTab === 'sizing' ? styles.commandTabActive : ''}`} onClick={() => setActiveTab('sizing')}>
            <div className={styles.commandTabHeader}>
              <span className={styles.commandTabIcon} style={{ color: '#10b981' }}>⌖</span>
              <span className={styles.commandTabTitle}>2R Sizing</span>
              <span className={styles.commandTabBadge}>{sizingResult.safeContracts}</span>
            </div>
          </button>
        </div>
      </nav>

      {/* ─── SECTION 1: 3-COLUMN LIVE WAR ROOM (News Left · Real KLineChart Pro Center + AI Scan · AI Plan Right) ─── */}
      {activeTab === 'intelligence' && (
        <TfexWarRoom
          product={intelProduct}
          snapshot={activeSnapshotFeed.data?.snapshot || null}
          loading={activeSnapshotFeed.busy && !activeSnapshotFeed.data?.snapshot}
          onRefresh={() => activeSnapshotFeed.reload()}
          journalBusy={journalBusy}
          canSendTelegram={Boolean(alertsFeed.data?.canSendTelegramNow && alertsFeed.data?.telegramConfigured)}
          onSendTelegram={sendPlaybookTelegramNow}
          onJumpToOptionsStrategy={handleJumpToOptionsStrategy}
          onSavePlanToJournal={async (planInput) => {
            const ok = await postJournal(
              { action: 'create-plan', ...planInput },
              `ส่งแผน AI (${planInput.side} ${planInput.symbol} @ ${planInput.entryPrice}) ลง Journal แล้ว ✓ ระบบจะตามผลแตะโซนอัตโนมัติ`,
            );
            if (ok) {
              setTimeout(() => document.getElementById('tfex-journal-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
            }
          }}
        />
      )}

      {/* ─── SECTION 2: FUTURES MATRIX (Directly below War Room) ─── */}
      {(activeTab === 'intelligence' || activeTab === 'futures') && (
        <div id="tfex-futures-section" className={styles.futuresDesk}>
          <div className={styles.sectionDividerHead}>
            <div>
              <h3>▲ Futures Matrix · 4 สินค้าหลัก TFEX (S50 · ทองคำ · เงิน · ดอลลาร์)</h3>
              <small>คลิกเปิดกราฟด้านบน หรือกด &ldquo;บันทึกแผน&rdquo; เพื่อเชื่อมเข้า Trade Journal &amp; เก็บสถิติอัตโนมัติ</small>
            </div>
          </div>

          <div className={styles.futuresGrid}>
            {[
              { key: 'S50', slDist: 5, slLabel: '-5.0 pt (-1,000฿)', tp1Label: '+10.0 pt (+2,000฿)', tp2Label: '+15.0 pt (+3,000฿)', side: 'LONG' },
              { key: 'GO', slDist: 8, slLabel: '-8.0$ (-2,400฿)', tp1Label: '+16.0$ (+4,800฿)', tp2Label: '+24.0$ (+7,200฿)', side: 'LONG' },
              { key: 'SVF', slDist: 0.4, slLabel: '-0.40$ (-1,200฿)', tp1Label: '+0.80$ (+2,400฿)', tp2Label: '+1.20$ (+3,600฿)', side: 'LONG' },
              { key: 'USD', slDist: 0.2, slLabel: '-0.20 pt (-200฿)', tp1Label: '+0.40 pt (+400฿)', tp2Label: '+0.60 pt (+600฿)', side: 'SHORT' },
            ].map(({ key, slDist, slLabel, tp1Label, tp2Label, side }) => {
              const spec = specsMap[key];
              const price = spec.futuresPrice;
              const dir = side === 'SHORT' ? -1 : 1;
              return (
                <div key={key} className={styles.futuresCard}>
                  <div className={styles.futuresCardHeader}>
                    <div className={styles.futuresTitleGroup}>
                      <strong>{spec.symbol} · {spec.name}</strong>
                      <small>ตัวคูณ {spec.multiplier.toLocaleString('en-US')} บาท · Tick {spec.tickSize} ({spec.tickValueTHB}฿) · IM {spec.im.toLocaleString('en-US')}฿</small>
                    </div>
                    <span className={`${styles.biasPill} ${spec.isUp ? styles.biasPillBull : styles.biasPillBear}`}>
                      {spec.changePercent}
                    </span>
                  </div>

                  <div className={styles.planLevelsGrid}>
                    <div className={styles.planCol}>
                      <span className={styles.planLabel}>ราคาล่าสุด (ENTRY)</span>
                      <span className={styles.planPrice}>{valueText(price)}</span>
                      <span className={styles.planBaht}>{spec.unit}</span>
                    </div>
                    <div className={styles.planCol}>
                      <span className={styles.planLabel}>STOP LOSS (1R)</span>
                      <span className={`${styles.planPrice} ${styles.planRisk}`}>{valueText(price - dir * slDist)}</span>
                      <span className={styles.planBaht}>{slLabel}</span>
                    </div>
                    <div className={styles.planCol}>
                      <span className={styles.planLabel}>TARGET 1 (2R)</span>
                      <span className={`${styles.planPrice} ${styles.planReward}`}>{valueText(price + dir * slDist * 2)}</span>
                      <span className={styles.planBaht}>{tp1Label}</span>
                    </div>
                    <div className={styles.planCol}>
                      <span className={styles.planLabel}>TARGET 2 (3R)</span>
                      <span className={`${styles.planPrice} ${styles.planReward}`}>{valueText(price + dir * slDist * 3)}</span>
                      <span className={styles.planBaht}>{tp2Label}</span>
                    </div>
                  </div>

                  <div className={styles.futuresCardFooter}>
                    <span>Vol: <b>{valueText(spec.volume, 0)}</b></span>
                    <span>OI: <b>{valueText(spec.openInterest, 0)}</b></span>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button type="button" className={styles.actionBtnGhost} onClick={() => quickSaveFuturesPlan(spec, side)}>
                        📒 บันทึกแผนลง Journal
                      </button>
                      <button
                        type="button"
                        className={styles.filterPillBtn}
                        onClick={() => {
                          onSelect?.({ symbol: spec.symbol, name: spec.name, id: 'tfex' });
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        เปิดบนกราฟกลาง ↑
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── SECTION 3: SET50 OPTIONS CHAIN & 7-STRATEGY CLICK-TO-TRADE LAB ─── */}
      {(activeTab === 'intelligence' || activeTab === 'options') && (
        <div id="tfex-options-section" className={styles.optionsDesk}>
          <div className={styles.sectionDividerHead}>
            <div>
              <h3>◈ SET50 Options Chain &amp; 7 กลยุทธ์ยอดนิยมพร้อมกดเข้าแผน</h3>
              <small>
                {chainFeed.data?.isTheoretical
                  ? `ราคาพรีเมียมทฤษฎี Black-Scholes จาก SET50 สด (IV ${chainFeed.data?.ivPct ?? '—'}% · คงเหลือ ${chainFeed.data?.dteDays ?? '—'} วัน · กริด 25 จุด)`
                  : 'ราคาพรีเมียมจากฟีด Options Chain จริง (ตัวคูณ 200 บาท/จุด)'}
              </small>
            </div>
            <div className={styles.underlyingSpot}>
              <span>SET50 อ้างอิง:</span>
              <span className={styles.spotPill}>{valueText(underlyingPrice, 1)} จุด</span>
              <span>ซีรีส์: <b>{optionSeries}</b></span>
            </div>
          </div>

          <div className={styles.optionsControls}>
            <div className={styles.optionsFilterGroup}>
              <label>ฟิลเตอร์ Strike:</label>
              <button type="button" className={`${styles.filterPillBtn} ${optionsFilter === 'all' ? styles.filterPillBtnActive : ''}`} onClick={() => setOptionsFilter('all')}>
                ครบ 7 Strikes (ATM ±75 จุด)
              </button>
              <button type="button" className={`${styles.filterPillBtn} ${optionsFilter === 'atm' ? styles.filterPillBtnActive : ''}`} onClick={() => setOptionsFilter('atm')}>
                ใกล้ราคาตลาด (ATM ±25 จุด)
              </button>
            </div>
          </div>

          <div className={styles.chainTableWrapper}>
            <table className={styles.chainTable} aria-label="ตาราง Options Chain สัญญา SET50 Index Options">
              <thead>
                <tr>
                  <th colSpan={6} className={styles.thCallGroup}>CALL OPTIONS (สิทธิซื้อ)</th>
                  <th rowSpan={2} className={styles.thStrikeGroup}>STRIKE (จุด)</th>
                  <th colSpan={6} className={styles.thPutGroup}>PUT OPTIONS (สิทธิขาย)</th>
                </tr>
                <tr>
                  <th className={styles.thCallGroup}>IV%</th>
                  <th className={styles.thCallGroup}>Delta Δ</th>
                  <th className={styles.thCallGroup}>Theta/วัน</th>
                  <th className={styles.thCallGroup}>Bid / Ask</th>
                  <th className={styles.thCallGroup}>พรีเมียม (จุด)</th>
                  <th className={styles.thCallGroup}>เลือกขา</th>
                  <th className={styles.thPutGroup}>เลือกขา</th>
                  <th className={styles.thPutGroup}>พรีเมียม (จุด)</th>
                  <th className={styles.thPutGroup}>Bid / Ask</th>
                  <th className={styles.thPutGroup}>Theta/วัน</th>
                  <th className={styles.thPutGroup}>Delta Δ</th>
                  <th className={styles.thPutGroup}>IV%</th>
                </tr>
              </thead>
              <tbody>
                {filteredStrikes.length ? filteredStrikes.map(row => {
                  const isCallItm = row.strike < (underlyingPrice ?? NaN);
                  const isPutItm = row.strike > (underlyingPrice ?? NaN);
                  return (
                    <tr key={row.strike} className={row.isAtm ? styles.atmRow : ''}>
                      <td className={isCallItm ? styles.callItm : ''}>{valueText(row.callIv, 1)}%</td>
                      <td className={isCallItm ? styles.callItm : ''}>{Number.isFinite(row.callDelta) ? row.callDelta.toFixed(2) : valueText(row.callOi, 0)}</td>
                      <td className={isCallItm ? styles.callItm : ''}>{Number.isFinite(row.callTheta) ? row.callTheta.toFixed(2) : valueText(row.callVol, 0)}</td>
                      <td className={isCallItm ? styles.callItm : ''}>{valueText(row.callBid, 1)} / {valueText(row.callAsk, 1)}</td>
                      <td className={isCallItm ? styles.callItm : ''}><strong style={{ color: '#34d399' }}>{valueText(row.callPrice, 1)}</strong></td>
                      <td className={isCallItm ? styles.callItm : ''}>
                        <button type="button" className={`${styles.actionBtnMini} ${styles.actionBtnCall}`} onClick={() => addOptionLeg(row.strike, 'CALL', row.callPrice)}>
                          + Call
                        </button>
                      </td>
                      <td className={styles.strikeCell}>
                        {row.strike}
                        {row.isAtm && <span className={styles.atmBadge}>★ ATM</span>}
                      </td>
                      <td className={isPutItm ? styles.putItm : ''}>
                        <button type="button" className={`${styles.actionBtnMini} ${styles.actionBtnPut}`} onClick={() => addOptionLeg(row.strike, 'PUT', row.putPrice)}>
                          + Put
                        </button>
                      </td>
                      <td className={isPutItm ? styles.putItm : ''}><strong style={{ color: '#fb7185' }}>{valueText(row.putPrice, 1)}</strong></td>
                      <td className={isPutItm ? styles.putItm : ''}>{valueText(row.putBid, 1)} / {valueText(row.putAsk, 1)}</td>
                      <td className={isPutItm ? styles.putItm : ''}>{Number.isFinite(row.putTheta) ? row.putTheta.toFixed(2) : valueText(row.putVol, 0)}</td>
                      <td className={isPutItm ? styles.putItm : ''}>{Number.isFinite(row.putDelta) ? row.putDelta.toFixed(2) : valueText(row.putOi, 0)}</td>
                      <td className={isPutItm ? styles.putItm : ''}>{valueText(row.putIv, 1)}%</td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan={13} style={{ textAlign: 'center', padding: '18px', color: '#94a3b8' }}>
                      {chainFeed.busy ? 'กำลังโหลด Options Chain จาก SET50 สด…' : 'ยังไม่มีข้อมูล Strike จากฟีด'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {selectedStrategy && (
            <div style={{ background: 'rgba(34, 211, 238, 0.15)', borderRadius: '10px', padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
              <span>📌 เลือกขาเอง: <b>{selectedStrategy}</b> (ตัวคูณ 200 บาท/จุด)</span>
              <button type="button" onClick={() => { setSelectedStrategy(null); setCustomLegs([]); }} style={{ background: 'transparent', border: 0, color: '#22d3ee', cursor: 'pointer', fontWeight: 800 }}>
                ✕ ล้างขาที่เลือก
              </button>
            </div>
          )}

          {/* 7 Institutional Options Strategies + Exact Legs & Premium Breakdown */}
          <div className={styles.playbookSection}>
            <div className={styles.playbookHeader}>
              <h3>💡 เลือกกลยุทธ์ Options ยอดนิยม (กดแล้วเห็นขาที่เข้า + พรีเมียม + โอกาสชนะ POP% ทันที)</h3>
              <small style={{ color: '#94a3b8' }}>กลุ่ม Credit Spread &amp; Iron Condor ได้เปรียบ Time Decay มีโอกาสชนะเชิงสถิติ 68–78%</small>
            </div>

            <div className={styles.playbookGrid}>
              {PLAYBOOK_PRESETS.map(preset => {
                const isSelected = !customLegs.length && playbookId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => { setCustomLegs([]); setPlaybookId(preset.id); }}
                    className={`${styles.playbookCard} ${isSelected ? styles.playbookCardActive : ''}`}
                    style={{ textAlign: 'left', border: 'none', cursor: 'pointer' }}
                  >
                    <div className={styles.playbookCardTopRow}>
                      <h4 className={styles.playbookCardTitle}>{preset.title}</h4>
                      <span className={styles.presetToneBadge} data-tone={preset.tone}>{preset.badge}</span>
                    </div>
                    <p className={styles.playbookCardDesc}>{preset.desc}</p>
                  </button>
                );
              })}
            </div>

            {activePlaybook && (
              <div className={styles.payoffLabCard}>
                <div className={styles.payoffLabHeader}>
                  <div>
                    <strong style={{ color: '#22d3ee', fontSize: '15px' }}>{activePlaybook.title}</strong>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#94a3b8' }}>
                      {activePlaybook.subtitle} · {chainFeed.data?.isTheoretical ? 'ราคาทฤษฎี Black-Scholes จาก SET50 สด' : 'ราคาพรีเมียมจาก Options Chain จริง'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={styles.actionBtnPrimary}
                    disabled={journalBusy}
                    onClick={async () => {
                      const primaryLeg = activePlaybook.legs[0];
                      const optSym = `${optionSeries}${primaryLeg.type === 'CALL' ? 'C' : 'P'}${primaryLeg.strike}`;
                      const tagMap = {
                        'bull-put-credit': 'BULL_PUT_CREDIT',
                        'bear-call-credit': 'BEAR_CALL_CREDIT',
                        'iron-condor': 'IRON_CONDOR',
                        'protective-put': 'HEDGE',
                      };
                      const legsDesc = activePlaybook.legs
                        .map(l => `${l.action} ${optionSeries}${l.type === 'CALL' ? 'C' : 'P'}${l.strike}@${l.premium}`)
                        .join(' + ');
                      const ok = await postJournal(
                        {
                          action: 'create-plan',
                          symbol: optSym,
                          side: primaryLeg.action === 'BUY' ? 'LONG' : 'SHORT',
                          contracts: 1,
                          entryPrice: Math.max(0.1, Number(primaryLeg.premium) || 1),
                          status: 'planned',
                          strategyTag: tagMap[activePlaybook.id] || 'OPTIONS_SPREAD',
                          notes: `${activePlaybook.title} [${legsDesc}] · Net ${payoffModel.netPremiumPts >= 0 ? '+' : ''}${payoffModel.netPremiumPts} pt (${thbText(payoffModel.netPremiumThb)}) · POP ${payoffModel.popPct ?? '—'}%`,
                        },
                        `บันทึกกลยุทธ์ ${activePlaybook.title} ลง Trade Journal ด้านล่างแล้ว ✓`
                      );
                      if (ok) {
                        setTimeout(() => document.getElementById('tfex-journal-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
                      }
                    }}
                  >
                    📒 บันทึกกลยุทธ์นี้ลง Journal
                  </button>
                </div>

                {/* Explicit Leg-by-Leg Action Cards */}
                <div className={styles.legsBreakdownRow}>
                  {activePlaybook.legs.map((leg, idx) => {
                    const code = `${optionSeries}${leg.type === 'CALL' ? 'C' : 'P'}${leg.strike}`;
                    const cashThb = (leg.action === 'SELL' ? 1 : -1) * leg.premium * 200;
                    return (
                      <div key={`${code}-${idx}`} className={styles.legPill} data-action={leg.action}>
                        <span className={styles.legActionTag} data-action={leg.action}>
                          {leg.action === 'SELL' ? 'SELL (ขายรับ)' : 'BUY (ซื้อจ่าย)'}
                        </span>
                        <strong>{code}</strong>
                        <span>@{leg.premium} จุด ({thbText(cashThb)})</span>
                      </div>
                    );
                  })}
                </div>

                <div className={styles.payoffStatsGrid}>
                  <div className={styles.payoffStatBox}>
                    <small>โอกาสชนะเชิงสถิติ (POP%)</small>
                    <strong style={{ color: (payoffModel.popPct ?? 0) >= 65 ? '#34d399' : '#38bdf8' }}>
                      {payoffModel.popPct != null ? `${payoffModel.popPct}%` : '—'}
                    </strong>
                  </div>
                  <div className={styles.payoffStatBox}>
                    <small>{payoffModel.netPremiumThb >= 0 ? 'รับพรีเมียมสุทธิ (Credit)' : 'จ่ายพรีเมียมสุทธิ (Debit)'}</small>
                    <strong style={{ color: payoffModel.netPremiumThb >= 0 ? '#34d399' : '#fbbf24' }}>
                      {payoffModel.netPremiumPts >= 0 ? '+' : ''}{payoffModel.netPremiumPts} จุด ({thbText(payoffModel.netPremiumThb)})
                    </strong>
                  </div>
                  <div className={styles.payoffStatBox}>
                    <small>กำไรสูงสุด (Max Profit)</small>
                    <strong style={{ color: '#34d399' }}>
                      {payoffModel.unlimitedProfit ? 'ไม่จำกัด (Unlimited)' : thbText(payoffModel.maxProfitThb)}
                    </strong>
                  </div>
                  <div className={styles.payoffStatBox}>
                    <small>ขาดทุนสูงสุด (Max Loss)</small>
                    <strong style={{ color: '#fb7185' }}>
                      {payoffModel.unlimitedLoss ? 'ไม่จำกัด (Unlimited)' : thbText(payoffModel.maxLossThb)}
                    </strong>
                  </div>
                  <div className={styles.payoffStatBox}>
                    <small>จุดคุ้มทุน (Breakeven)</small>
                    <strong style={{ color: '#e2e8f0' }}>
                      {payoffModel.breakevens.length ? payoffModel.breakevens.join(' / ') : '—'}
                    </strong>
                  </div>
                </div>

                <OptionsPayoffSvg payoff={payoffModel} spotPrice={underlyingPrice} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── DEDICATED TAB: TELEGRAM ALERT CENTER ─── */}
      {activeTab === 'alerts' && (
        <div style={{ maxWidth: '720px' }}>
          <AlertsPanel
            demo={false}
            allowed={Boolean(alertsFeed.data?.allowed ?? intelligenceRights?.alerts)}
            payload={alertsFeed.data}
            activeProduct={intelProduct}
            currentPrice={specsMap[intelProduct]?.futuresPrice ?? null}
            save={saveAlertPrefs}
            addPriceAlert={addCustomPriceAlert}
            deletePriceAlert={deleteCustomPriceAlert}
            sendTelegramNow={sendPlaybookTelegramNow}
            login={lineLoginHref('/tfex')}
            loading={alertsFeed.busy}
            error={alertsFeed.error ? 'โหลดการแจ้งเตือนไม่สำเร็จ' : ''}
          />
        </div>
      )}

      {/* ─── TAB 2: PORTFOLIO RISK & WHAT-IF SIMULATOR ─── */}
      {activeTab === 'margin' && (
        <div className={styles.marginDesk}>
          <div className={styles.segmentedSubmodeContainer}>
            <div className={styles.segmentedSubmodeTrack} role="tablist" aria-label="โหมดการวิเคราะห์ความเสี่ยง">
              <button type="button" className={`${styles.segmentedSubmodeItem} ${riskSubMode === 'whatif' ? styles.segmentedSubmodeItemActive : ''}`} onClick={() => setRiskSubMode('whatif')}>
                <span className={styles.segmentedIcon}>⚡</span>
                <span className={styles.segmentedLabel}>TFEX What-If Simulator</span>
                <span className={styles.segmentedChip}>Multi-Asset Lab</span>
              </button>
              <button type="button" className={`${styles.segmentedSubmodeItem} ${riskSubMode === 'single' ? styles.segmentedSubmodeItemActive : ''}`} onClick={() => setRiskSubMode('single')}>
                <span className={styles.segmentedIcon}>🛡️</span>
                <span className={styles.segmentedLabel}>Single Contract Margin Shield</span>
                <span className={styles.segmentedChip}>Individual Risk</span>
              </button>
            </div>
          </div>

          {riskSubMode === 'whatif' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <p className={styles.note} style={{ margin: 0 }}>จำลองความเสี่ยงพอร์ต 4 สินค้า (S50, GO, SVF, USD) และซิงค์กับ Trade Journal บนคลาวด์</p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" className={styles.actionBtnGhost} onClick={loadOpenPlansToWhatIf}>
                    🔄 โหลดสถานะ OPEN จาก Journal
                  </button>
                  <button type="button" className={styles.actionBtnPrimary} disabled={journalBusy} onClick={saveRiskProfileToCloud}>
                    {journalBusy ? 'กำลังบันทึก…' : '☁️ บันทึกโปรไฟล์ลงคลาวด์'}
                  </button>
                </div>
              </div>

              <div className={styles.whatIfHero}>
                <div className={styles.whatIfHeroInfo}>
                  <span className={styles.whatIfHeroTag}>PORTFOLIO STRESS TESTING</span>
                  <h3>⚡ What-If Simulator · Stress Testing</h3>
                  <p>
                    S50 ({whatIfS50Contracts}) · GO ({whatIfGoContracts}) · SVF ({whatIfSvfContracts}) · USD ({whatIfUsdContracts})
                  </p>
                </div>
                <div className={styles.whatIfPlTotal}>
                  <div className={styles.whatIfPlLabel}>กำไร/ขาดทุนจำลองสุทธิ (SIMULATED P/L)</div>
                  <div className={`${styles.whatIfPlValue} ${stressReport.totalPlThb >= 0 ? styles.whatIfPlPositive : styles.whatIfPlNegative}`}>
                    {thbText(stressReport.totalPlThb)}
                  </div>
                  <small style={{ color: '#94a3b8' }}>
                    Equity ใหม่: <b style={{ color: '#ffffff' }}>{stressReport.newEquityThb.toLocaleString('en-US')} บาท</b>
                  </small>
                </div>
              </div>

              <div className={styles.whatIfGrid}>
                <div className={styles.formCard}>
                  <h3 className={styles.formCardTitle}>📦 สถานะพอร์ตและปัจจัยกระแทก (Holdings &amp; Shocks)</h3>
                  <div className={styles.formRow}>
                    <label>เงินสดในพอร์ต (Starting Equity): {whatIfEquity.toLocaleString('en-US')} บาท</label>
                    <div className={styles.presetGroup}>
                      {[150000, 200000, 300000, 500000, 1000000].map(amt => (
                        <button key={amt} type="button" className={styles.presetBtn} onClick={() => setWhatIfEquity(amt)}>
                          {(amt / 1000).toLocaleString('en-US')}k
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* S50 */}
                  <div style={{ background: 'rgba(15, 23, 42, 0.7)', borderRadius: '10px', padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <strong style={{ fontSize: '12px', color: '#22d3ee' }}>1. SET50 Futures ({specsMap.S50.symbol})</strong>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>IM: {(whatIfS50Contracts * specsMap.S50.im).toLocaleString('en-US')} ฿</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div className={styles.sideToggle}>
                        <button type="button" className={`${styles.sideBtn} ${whatIfS50Side === 'LONG' ? styles.sideBtnLongActive : ''}`} onClick={() => setWhatIfS50Side('LONG')} style={{ padding: '6px' }}>LONG</button>
                        <button type="button" className={`${styles.sideBtn} ${whatIfS50Side === 'SHORT' ? styles.sideBtnShortActive : ''}`} onClick={() => setWhatIfS50Side('SHORT')} style={{ padding: '6px' }}>SHORT</button>
                      </div>
                      <input type="number" min={0} max={100} className={styles.formInput} value={whatIfS50Contracts} onChange={e => setWhatIfS50Contracts(Math.max(0, Number(e.target.value)))} style={{ padding: '6px 10px' }} />
                    </div>
                  </div>

                  {/* GO */}
                  <div style={{ background: 'rgba(15, 23, 42, 0.7)', borderRadius: '10px', padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <strong style={{ fontSize: '12px', color: '#fbbf24' }}>2. Gold Online ({specsMap.GO.symbol})</strong>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>IM: {(whatIfGoContracts * specsMap.GO.im).toLocaleString('en-US')} ฿</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div className={styles.sideToggle}>
                        <button type="button" className={`${styles.sideBtn} ${whatIfGoSide === 'LONG' ? styles.sideBtnLongActive : ''}`} onClick={() => setWhatIfGoSide('LONG')} style={{ padding: '6px' }}>LONG</button>
                        <button type="button" className={`${styles.sideBtn} ${whatIfGoSide === 'SHORT' ? styles.sideBtnShortActive : ''}`} onClick={() => setWhatIfGoSide('SHORT')} style={{ padding: '6px' }}>SHORT</button>
                      </div>
                      <input type="number" min={0} max={100} className={styles.formInput} value={whatIfGoContracts} onChange={e => setWhatIfGoContracts(Math.max(0, Number(e.target.value)))} style={{ padding: '6px 10px' }} />
                    </div>
                  </div>

                  {/* SVF & USD compact legs */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div style={{ background: 'rgba(15, 23, 42, 0.7)', borderRadius: '10px', padding: '10px' }}>
                      <strong style={{ fontSize: '11px', color: '#cbd5e1', display: 'block', marginBottom: '6px' }}>3. Silver ({specsMap.SVF.symbol})</strong>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <select className={styles.formInput} value={whatIfSvfSide} onChange={e => setWhatIfSvfSide(e.target.value)} style={{ padding: '5px' }}>
                          <option value="LONG">LONG</option><option value="SHORT">SHORT</option>
                        </select>
                        <input type="number" min={0} max={50} className={styles.formInput} value={whatIfSvfContracts} onChange={e => setWhatIfSvfContracts(Math.max(0, Number(e.target.value)))} style={{ padding: '5px' }} />
                      </div>
                    </div>
                    <div style={{ background: 'rgba(15, 23, 42, 0.7)', borderRadius: '10px', padding: '10px' }}>
                      <strong style={{ fontSize: '11px', color: '#cbd5e1', display: 'block', marginBottom: '6px' }}>4. USD ({specsMap.USD.symbol})</strong>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <select className={styles.formInput} value={whatIfUsdSide} onChange={e => setWhatIfUsdSide(e.target.value)} style={{ padding: '5px' }}>
                          <option value="LONG">LONG</option><option value="SHORT">SHORT</option>
                        </select>
                        <input type="number" min={0} max={200} className={styles.formInput} value={whatIfUsdContracts} onChange={e => setWhatIfUsdContracts(Math.max(0, Number(e.target.value)))} style={{ padding: '5px' }} />
                      </div>
                    </div>
                  </div>

                  {/* Stress Sliders */}
                  <div className={styles.stressControlCard}>
                    <div className={styles.stressTitle}>
                      <span>⚡ SET50 Shock:</span>
                      <b style={{ color: whatIfS50Shock >= 0 ? '#34d399' : '#fb7185' }}>{whatIfS50Shock >= 0 ? `+${whatIfS50Shock}` : whatIfS50Shock} จุด</b>
                    </div>
                    <input type="range" min={-40} max={40} step={1} value={whatIfS50Shock} onChange={e => setWhatIfS50Shock(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--tfex-cyan)' }} />
                  </div>

                  <div className={styles.stressControlCard}>
                    <div className={styles.stressTitle}>
                      <span>⚡ Gold Shock:</span>
                      <b style={{ color: whatIfGoShock >= 0 ? '#34d399' : '#fb7185' }}>{whatIfGoShock >= 0 ? `+${whatIfGoShock}` : whatIfGoShock} USD</b>
                    </div>
                    <input type="range" min={-80} max={80} step={5} value={whatIfGoShock} onChange={e => setWhatIfGoShock(Number(e.target.value))} style={{ width: '100%', accentColor: '#fbbf24' }} />
                  </div>

                  <div className={styles.scenarioPresetRow}>
                    <button type="button" className={styles.scenarioChip} onClick={() => { setWhatIfS50Shock(-15); setWhatIfGoShock(-20); }}>💥 Panic Double Shock</button>
                    <button type="button" className={styles.scenarioChip} onClick={() => { setWhatIfS50Shock(-20); setWhatIfGoShock(30); }}>🛡️ Flight to Gold</button>
                    <button type="button" className={styles.scenarioChip} onClick={() => { setWhatIfS50Shock(15); setWhatIfGoShock(25); }}>🚀 Twin Bull</button>
                    <button type="button" className={styles.scenarioChip} onClick={() => { setWhatIfS50Shock(0); setWhatIfGoShock(0); setWhatIfSvfShock(0); setWhatIfUsdShock(0); }}>🔄 Reset</button>
                  </div>
                </div>

                <div className={styles.metricsCard}>
                  <h3 className={styles.formCardTitle} style={{ marginBottom: '14px' }}>📊 ผลกระทบต่อระดับเงินประกัน &amp; การทนผิดทาง</h3>
                  <div className={styles.metricHero}>
                    <div className={`${styles.metricBox} ${stressReport.callTriggered ? styles.metricBoxForce : styles.metricBoxCall}`}>
                      <div className={styles.metricBoxLabel}>สถานะ MARGIN CALL</div>
                      <div className={`${styles.metricBoxValue} ${stressReport.callTriggered ? styles.metricBoxValueForce : styles.metricBoxValueCall}`}>
                        {stressReport.callTriggered ? 'TRIGGERED 🚨' : 'SAFE ZONE ✓'}
                      </div>
                      <div className={styles.metricBoxSub}>
                        {stressReport.callTriggered
                          ? `ขาด MM: ${Math.abs(stressReport.bufferToCallThb).toLocaleString('en-US')} ฿`
                          : `กันชนเหนือ MM: +${stressReport.bufferToCallThb.toLocaleString('en-US')} ฿`}
                      </div>
                    </div>

                    <div className={styles.metricBox} style={{ borderColor: 'rgba(34, 211, 238, 0.4)' }}>
                      <div className={styles.metricBoxLabel}>สัดส่วน MARGIN USAGE</div>
                      <div className={styles.metricBoxValue} style={{ color: stressReport.marginUsagePct > 70 ? '#fb7185' : '#22d3ee' }}>
                        {stressReport.marginUsagePct}%
                      </div>
                      <div className={styles.metricBoxSub}>IM รวม: <b>{stressReport.totalIm.toLocaleString('en-US')} ฿</b></div>
                    </div>
                  </div>

                  <div className={styles.marginBreakdown}>
                    {stressReport.legs.map(leg => (
                      <div key={leg.product} className={styles.marginRow}>
                        <span>{leg.symbol} ({leg.side} {leg.contracts} สัญญา):</span>
                        <b style={{ color: leg.plThb >= 0 ? '#34d399' : '#fb7185' }}>{thbText(leg.plThb)}</b>
                      </div>
                    ))}
                    <div className={styles.marginRow}>
                      <span>เงินสดคงเหลือสุทธิ (Simulated Equity):</span>
                      <b style={{ color: '#ffffff' }}>{stressReport.newEquityThb.toLocaleString('en-US')} บาท</b>
                    </div>
                    <div className={styles.marginRow}>
                      <span>ระดับ MM (70%) / FM (30%):</span>
                      <b>{stressReport.totalMm.toLocaleString('en-US')} / {stressReport.totalFm.toLocaleString('en-US')} บาท</b>
                    </div>
                  </div>

                  <div className={styles.deRiskBox}>
                    <div className={styles.deRiskTitle}><span>🎯</span><span>คำแนะนำการปรับพอร์ต (De-Risking Action)</span></div>
                    <p className={styles.deRiskText}>{stressReport.advice}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {riskSubMode === 'single' && (
            <div>
              <div className={`${styles.shieldBanner} ${isDangerousLeverage ? styles.shieldBannerAlert : ''}`}>
                <span className={styles.shieldIcon}>{isDangerousLeverage ? '⚠️' : '🛡️'}</span>
                <div className={styles.shieldText}>
                  <strong>
                    {isDangerousLeverage
                      ? 'คำเตือน: ความเสี่ยงพอร์ต Overleverage สูง เสี่ยงต่อการโดน Margin Call!'
                      : isModerateLeverage
                        ? 'ระดับความเสี่ยงปานกลาง: ควรตั้ง Stop Loss ชัดเจนก่อนเปิดสถานะ'
                        : 'พอร์ตมีกันชนปลอดภัยสูง: ทนต่อความผันผวนและการเปิดกระโดด Gap ได้ดี'}
                  </strong>
                  <p>เกณฑ์ TFEX: Initial (IM) · Maintenance (MM 70%) · Force Close (FM 30%)</p>
                </div>
              </div>

              <div className={styles.marginGrid}>
                <div className={styles.formCard}>
                  <h3 className={styles.formCardTitle}>⚙️ พารามิเตอร์พอร์ตจำลองรายสัญญา</h3>
                  <div className={styles.formRow}>
                    <label>เงินสดในพอร์ต (Equity): {marginEquity.toLocaleString('en-US')} บาท</label>
                    <div className={styles.presetGroup}>
                      {[50000, 100000, 200000, 500000, 1000000].map(amt => (
                        <button key={amt} type="button" className={styles.presetBtn} onClick={() => setMarginEquity(amt)}>
                          {(amt / 1000).toLocaleString('en-US')}k
                        </button>
                      ))}
                    </div>
                    <input type="range" min={30000} max={1000000} step={10000} value={marginEquity} onChange={e => setMarginEquity(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--tfex-cyan)', margin: '8px 0' }} />
                  </div>

                  <div className={styles.formRow}>
                    <label>สินค้าอนุพันธ์:</label>
                    <select className={styles.formInput} value={marginProduct} onChange={e => setMarginProduct(e.target.value)}>
                      <option value="S50">S50 Index Futures (IM 10,850 ฿ · 200 ฿/จุด)</option>
                      <option value="GO">Gold Online Futures (IM 31,500 ฿ · 300 ฿/USD)</option>
                      <option value="SVF">Silver Online Futures (IM 26,250 ฿ · 3,000 ฿/USD)</option>
                      <option value="USD">USD Futures (IM 1,050 ฿ · 1,000 ฿/จุด)</option>
                    </select>
                  </div>

                  <div className={styles.formRow}>
                    <label>ทิศทางสถานะ:</label>
                    <div className={styles.sideToggle}>
                      <button type="button" className={`${styles.sideBtn} ${marginSide === 'LONG' ? styles.sideBtnLongActive : ''}`} onClick={() => setMarginSide('LONG')}>🟢 LONG</button>
                      <button type="button" className={`${styles.sideBtn} ${marginSide === 'SHORT' ? styles.sideBtnShortActive : ''}`} onClick={() => setMarginSide('SHORT')}>🔴 SHORT</button>
                    </div>
                  </div>

                  <div className={styles.formRow}>
                    <label>จำนวนสัญญา: {marginContracts} สัญญา</label>
                    <input type="number" min={1} max={100} className={styles.formInput} value={marginContracts} onChange={e => setMarginContracts(Math.max(1, Number(e.target.value)))} />
                  </div>

                  <div className={styles.formRow}>
                    <label>ราคาต้นทุน (Entry Price):</label>
                    <input type="number" step={currentSpec.tickSize} className={styles.formInput} value={marginEntry} onChange={e => setMarginEntry(Number(e.target.value))} />
                  </div>
                </div>

                <div className={styles.metricsCard}>
                  <h3 className={styles.formCardTitle} style={{ marginBottom: '14px' }}>📊 ผลวิเคราะห์ความปลอดภัยของพอร์ต</h3>
                  <div className={styles.metricHero}>
                    <div className={`${styles.metricBox} ${styles.metricBoxCall}`}>
                      <div className={styles.metricBoxLabel}>ทนผิดทางได้ก่อน MARGIN CALL</div>
                      <div className={`${styles.metricBoxValue} ${styles.metricBoxValueCall}`}>{pointsToCall.toFixed(1)} <small style={{ fontSize: '13px' }}>{currentSpec.unit}</small></div>
                      <div className={styles.metricBoxSub}>ระดับราคาเตือน: <b>{callPriceTrigger}</b></div>
                    </div>
                    <div className={`${styles.metricBox} ${styles.metricBoxForce}`}>
                      <div className={styles.metricBoxLabel}>ทนผิดทางได้ก่อน FORCE CLOSE</div>
                      <div className={`${styles.metricBoxValue} ${styles.metricBoxValueForce}`}>{pointsToForce.toFixed(1)} <small style={{ fontSize: '13px' }}>{currentSpec.unit}</small></div>
                      <div className={styles.metricBoxSub}>ระดับราคาบังคับปิด: <b>{forcePriceTrigger}</b></div>
                    </div>
                  </div>
                  <div className={styles.marginBreakdown}>
                    <div className={styles.marginRow}><span>เงินประกันเริ่มต้น (IM):</span><b>{totalIm.toLocaleString('en-US')} บาท ({marginUsagePct}%)</b></div>
                    <div className={styles.marginRow}><span>เงินประกันรักษาสภาพ (MM 70%):</span><b>{totalMm.toLocaleString('en-US')} บาท</b></div>
                    <div className={styles.marginRow}><span>เงินประกันบังคับปิด (FM 30%):</span><b>{totalFm.toLocaleString('en-US')} บาท</b></div>
                    <div className={styles.marginRow}><span>เงินสดสำรองคงเหลือ:</span><b style={{ color: '#34d399' }}>{Math.max(0, marginEquity - totalIm).toLocaleString('en-US')} บาท</b></div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Legacy duplicate Futures Matrix block removed — rendered directly below War Room above */}

      {/* ─── TAB 4: TFEX 2R POSITION SIZING DESK ─── */}
      {activeTab === 'sizing' && (
        <div className={styles.sizingDesk}>
          <div className={styles.sizingGrid}>
            <div className={styles.formCard}>
              <h3 className={styles.formCardTitle}>🎯 วางงบความเสี่ยงและระยะ Stop Loss (2R Sizing)</h3>

              <div className={styles.formRow}>
                <label>เลือกสินค้า TFEX:</label>
                <select className={styles.formInput} value={marginProduct} onChange={e => setMarginProduct(e.target.value)}>
                  <option value="S50">SET50 Index Futures ({specsMap.S50.symbol}) · IM 10,850฿</option>
                  <option value="GO">Gold Online Futures ({specsMap.GO.symbol}) · IM 31,500฿</option>
                  <option value="SVF">Silver Online Futures ({specsMap.SVF.symbol}) · IM 26,250฿</option>
                  <option value="USD">USD Futures ({specsMap.USD.symbol}) · IM 1,050฿</option>
                </select>
              </div>

              <div className={styles.formRow}>
                <label>ทิศทางที่วางแผน:</label>
                <div className={styles.sideToggle}>
                  <button type="button" className={`${styles.sideBtn} ${sizingSide === 'LONG' ? styles.sideBtnLongActive : ''}`} onClick={() => setSizingSide('LONG')}>🟢 LONG</button>
                  <button type="button" className={`${styles.sideBtn} ${sizingSide === 'SHORT' ? styles.sideBtnShortActive : ''}`} onClick={() => setSizingSide('SHORT')}>🔴 SHORT</button>
                </div>
              </div>

              <div className={styles.formRow}>
                <label>ขนาดพอร์ตลงทุน (Capital): {sizingCapital.toLocaleString('en-US')} บาท</label>
                <div className={styles.presetGroup}>
                  {[100000, 200000, 300000, 500000, 1000000].map(amt => (
                    <button key={amt} type="button" className={styles.presetBtn} onClick={() => setSizingCapital(amt)}>
                      {(amt / 1000).toLocaleString('en-US')}k
                    </button>
                  ))}
                </div>
                <input type="range" min={50000} max={1000000} step={25000} value={sizingCapital} onChange={e => setSizingCapital(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--tfex-cyan)', margin: '8px 0' }} />
              </div>

              <div className={styles.formRow}>
                <label>ความเสี่ยงสูงสุดต่อไม้ (% Risk): {sizingRiskPct}%</label>
                <div className={styles.presetGroup}>
                  {[1, 1.5, 2, 3].map(pct => (
                    <button key={pct} type="button" className={styles.presetBtn} onClick={() => setSizingRiskPct(pct)}>{pct}%</button>
                  ))}
                </div>
              </div>

              <div className={styles.formRow}>
                <label>ระยะ Stop Loss ({currentSpec.unit}): {sizingSlPoints}</label>
                <input type="number" step={currentSpec.tickSize} min={currentSpec.tickSize} max={500} className={styles.formInput} value={sizingSlPoints} onChange={e => setSizingSlPoints(Math.max(currentSpec.tickSize, Number(e.target.value)))} />
              </div>
            </div>

            <div className={styles.metricsCard}>
              <h3 className={styles.formCardTitle} style={{ marginBottom: '14px' }}>💡 จำนวนสัญญาที่ปลอดภัยตามหลัก 2R ({currentSpec.symbol})</h3>
              <div className={styles.metricHero}>
                <div className={styles.metricBox} style={{ borderColor: 'rgba(34, 211, 238, 0.4)' }}>
                  <div className={styles.metricBoxLabel}>จำนวนสัญญาแนะนำ (SAFE SIZE)</div>
                  <div className={styles.metricBoxValue} style={{ color: '#22d3ee' }}>
                    {sizingResult.safeContracts} <small style={{ fontSize: '13px' }}>สัญญา</small>
                  </div>
                  <div className={styles.metricBoxSub}>ความเสี่ยงรวม: <b>{(sizingResult.safeContracts * sizingResult.riskPerContractThb).toLocaleString('en-US')} บาท</b></div>
                </div>

                <div className={styles.metricBox} style={{ borderColor: 'rgba(16, 185, 129, 0.4)' }}>
                  <div className={styles.metricBoxLabel}>กำไรเป้าหมาย 2R</div>
                  <div className={styles.metricBoxValue} style={{ color: '#34d399' }}>
                    +{sizingResult.reward2RThb.toLocaleString('en-US')} <small style={{ fontSize: '13px' }}>บาท</small>
                  </div>
                  <div className={styles.metricBoxSub}>Reward:Risk = <b>2.0 เท่า</b></div>
                </div>
              </div>

              <div className={styles.marginBreakdown}>
                <div className={styles.marginRow}><span>งบความเสี่ยงที่ตั้งไว้ ({sizingRiskPct}%):</span><b>{sizingResult.maxRiskThb.toLocaleString('en-US')} บาท</b></div>
                <div className={styles.marginRow}><span>ความเสี่ยงต่อ 1 สัญญา:</span><b>{sizingResult.riskPerContractThb.toLocaleString('en-US')} บาท</b></div>
                <div className={styles.marginRow}>
                  <span>เงินประกัน IM ที่ต้องใช้ ({sizingResult.safeContracts} × {currentSpec.im.toLocaleString('en-US')} ฿):</span>
                  <b style={{ color: sizingResult.imSafe ? '#ffffff' : '#fb7185' }}>{sizingResult.imRequiredThb.toLocaleString('en-US')} บาท</b>
                </div>
                <div className={styles.marginRow}>
                  <span>สถานะเงินประกัน:</span>
                  <b style={{ color: sizingResult.imSafe ? '#34d399' : '#fb7185' }}>
                    {sizingResult.imSafe ? '✓ เงินประกันเพียงพอและปลอดภัย' : '⚠️ เกินงบ Margin ในพอร์ต!'}
                  </b>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '14px' }}>
                <button
                  type="button"
                  className={styles.actionBtnPrimary}
                  disabled={journalBusy || sizingResult.safeContracts < 1}
                  onClick={async () => {
                    const entry = Number.isFinite(currentSpec.futuresPrice) && currentSpec.futuresPrice > 0 ? Number(currentSpec.futuresPrice.toFixed(2)) : marginEntry;
                    if (!Number.isFinite(entry) || entry <= 0) {
                      setJournalForm(prev => ({ ...prev, symbol: currentSpec.symbol, side: sizingSide, contracts: Math.max(1, sizingResult.safeContracts) }));
                      setActiveTab('journal');
                      return;
                    }
                    const dir = sizingSide === 'SHORT' ? -1 : 1;
                    const ok = await postJournal(
                      {
                        action: 'create-plan',
                        symbol: currentSpec.symbol,
                        side: sizingSide,
                        contracts: Math.max(1, sizingResult.safeContracts),
                        entryPrice: entry,
                        stopLoss: Number((entry - dir * sizingSlPoints).toFixed(2)),
                        targetPrice: Number((entry + dir * sizingSlPoints * 2).toFixed(2)),
                        status: 'planned',
                        strategyTag: '2R_PLAN',
                        notes: `2R Sizing (${sizingRiskPct}% Risk / ${sizingCapital.toLocaleString('en-US')}฿)`,
                      },
                      `สร้างแผน 2R (${sizingSide} ${sizingResult.safeContracts} ${currentSpec.symbol}) ลง Journal แล้ว ✓`
                    );
                    if (ok) setActiveTab('journal');
                  }}
                >
                  📒 สร้าง Trade Plan 2R ลง Journal
                </button>
                <button type="button" className={styles.actionBtnGhost} disabled={journalBusy} onClick={saveRiskProfileToCloud}>
                  ☁️ บันทึกค่า Sizing
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── SECTION 4: FULLSTACK TFEX TRADE JOURNAL & AUTO-TRACKED STATISTICS (Bottom of War Room) ─── */}
      {(activeTab === 'intelligence' || activeTab === 'journal') && (
        <div id="tfex-journal-section" className={styles.journalDesk}>
          <div className={styles.sectionDividerHead}>
            <div>
              <h3>▤ Trade Journal &amp; บันทึกสถิติเชื่อมอัตโนมัติ (Auto Zone-Touch Tracker)</h3>
              <small>ทุกแผนที่กดบันทึกจาก AI Scan, Futures Matrix หรือ Options Lab จะจับคู่ราคาสด — แตะเข้า (Open) / แตะเป้า (Win) / แตะ Cut (Loss) เป็นสถิติจริง</small>
            </div>
            {!marketLocked && (
              <button
                type="button"
                className={styles.actionBtnGhost}
                disabled={syncBusy || journalBusy}
                onClick={handleSyncJournalLive}
              >
                {syncBusy ? 'กำลังซิงก์…' : '🔄 ซิงก์ราคาแตะโซนตอนนี้'}
              </button>
            )}
          </div>

          <div className={styles.journalSummaryGrid}>
            <div className={styles.journalStatCard}>
              <small>Win Rate จริง ({journalSummary.winCount}W / {journalSummary.lossCount}L)</small>
              <strong style={{ color: (journalSummary.winRatePct ?? 0) >= 55 ? '#34d399' : '#e2e8f0' }}>
                {journalSummary.winRatePct === null ? '—' : `${journalSummary.winRatePct}%`}
              </strong>
            </div>
            <div className={styles.journalStatCard}>
              <small>Profit Factor / คาดหวังต่อไม้</small>
              <strong style={{ color: '#38bdf8' }}>
                {journalSummary.profitFactor === null ? '—' : `${journalSummary.profitFactor}x`}
                {journalSummary.expectancyThb !== null ? ` (${thbText(journalSummary.expectancyThb)})` : ''}
              </strong>
            </div>
            <div className={styles.journalStatCard}>
              <small>กำไร/ขาดทุนปิดแล้ว (Realized)</small>
              <strong style={{ color: journalSummary.realizedPnlThb >= 0 ? '#34d399' : '#fb7185' }}>
                {thbText(journalSummary.realizedPnlThb)}
              </strong>
            </div>
            <div className={styles.journalStatCard}>
              <small>กำไร/ขาดทุนเปิดอยู่ (Unrealized)</small>
              <strong style={{ color: (journalSummary.unrealizedPnlThb ?? 0) >= 0 ? '#22d3ee' : '#fb7185' }}>
                {journalSummary.unrealizedPnlThb === null ? 'รอราคาฟีด' : thbText(journalSummary.unrealizedPnlThb)}
              </strong>
            </div>
            <div className={styles.journalStatCard}>
              <small>สถานะเปิด / รอแตะโซน</small>
              <strong>{journalSummary.openCount} เปิด · {journalSummary.plannedCount} รอเข้า</strong>
            </div>
          </div>

          <div className={styles.journalGrid}>
            <form
              className={styles.formCard}
              onSubmit={async e => {
                e.preventDefault();
                const ok = await postJournal(
                  {
                    action: 'create-plan',
                    ...journalForm,
                    contracts: Number(journalForm.contracts),
                    entryPrice: Number(journalForm.entryPrice),
                    stopLoss: journalForm.stopLoss ? Number(journalForm.stopLoss) : null,
                    targetPrice: journalForm.targetPrice ? Number(journalForm.targetPrice) : null,
                  },
                  `บันทึกแผน ${journalForm.side} ${journalForm.symbol} สำเร็จ ✓`
                );
                if (ok) {
                  setJournalForm(prev => ({ ...prev, entryPrice: '', stopLoss: '', targetPrice: '', notes: '' }));
                }
              }}
            >
              <h3 className={styles.formCardTitle}>➕ บันทึกแผน / สถานะ TFEX ใหม่</h3>

              <div className={styles.journalFormGrid}>
                <div className={styles.formRow}>
                  <label>สัญญา TFEX:</label>
                  <select className={styles.formInput} value={journalForm.symbol} onChange={e => setJournalForm(p => ({ ...p, symbol: e.target.value }))}>
                    {contracts.map(c => (
                      <option key={c.symbol} value={c.symbol}>{c.symbol} ({c.root})</option>
                    ))}
                  </select>
                </div>
                <div className={styles.formRow}>
                  <label>ทิศทาง:</label>
                  <select className={styles.formInput} value={journalForm.side} onChange={e => setJournalForm(p => ({ ...p, side: e.target.value }))}>
                    <option value="LONG">LONG</option>
                    <option value="SHORT">SHORT</option>
                  </select>
                </div>
              </div>

              <div className={styles.journalFormGrid}>
                <div className={styles.formRow}>
                  <label>จำนวนสัญญา:</label>
                  <input type="number" min={1} max={1000} required className={styles.formInput} value={journalForm.contracts} onChange={e => setJournalForm(p => ({ ...p, contracts: e.target.value }))} />
                </div>
                <div className={styles.formRow}>
                  <label>สถานะเริ่มต้น:</label>
                  <select className={styles.formInput} value={journalForm.status} onChange={e => setJournalForm(p => ({ ...p, status: e.target.value }))}>
                    <option value="planned">วางแผนรอเข้า (Planned)</option>
                    <option value="open">เปิดสถานะแล้ว (Open)</option>
                  </select>
                </div>
              </div>

              <div className={styles.journalFormGrid}>
                <div className={styles.formRow}>
                  <label>ราคาเข้า (Entry):</label>
                  <input type="number" step="0.01" required className={styles.formInput} placeholder="เช่น 895.5" value={journalForm.entryPrice} onChange={e => setJournalForm(p => ({ ...p, entryPrice: e.target.value }))} />
                </div>
                <div className={styles.formRow}>
                  <label>กลยุทธ์:</label>
                  <select className={styles.formInput} value={journalForm.strategyTag} onChange={e => setJournalForm(p => ({ ...p, strategyTag: e.target.value }))}>
                    {Object.entries(STRATEGY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>

              <div className={styles.journalFormGrid}>
                <div className={styles.formRow}>
                  <label>Stop Loss:</label>
                  <input type="number" step="0.01" className={styles.formInput} placeholder="ไม่บังคับ" value={journalForm.stopLoss} onChange={e => setJournalForm(p => ({ ...p, stopLoss: e.target.value }))} />
                </div>
                <div className={styles.formRow}>
                  <label>Target Price:</label>
                  <input type="number" step="0.01" className={styles.formInput} placeholder="ไม่บังคับ" value={journalForm.targetPrice} onChange={e => setJournalForm(p => ({ ...p, targetPrice: e.target.value }))} />
                </div>
              </div>

              <div className={styles.formRow}>
                <label>บันทึกเหตุผล / แผนการเทรด:</label>
                <input type="text" maxLength={400} className={styles.formInput} placeholder="เช่น รอย่อทดสอบ EMA20 พร้อม RVOL" value={journalForm.notes} onChange={e => setJournalForm(p => ({ ...p, notes: e.target.value }))} />
              </div>

              <button type="submit" className={styles.actionBtnPrimary} disabled={journalBusy || !journalForm.entryPrice}>
                {journalBusy ? 'กำลังบันทึก…' : '💾 บันทึกลง Cloud Journal'}
              </button>
            </form>

            <div className={styles.journalList}>
              {journalFeed.busy && !plans.length && <p style={{ color: '#94a3b8' }}>กำลังโหลดบันทึก TFEX...</p>}
              {journalFeed.error && (
                <div className={styles.journalRow}>
                  <strong style={{ color: '#fbbf24' }}>🔒 ต้องเข้าสู่ระบบสิทธิ์ PRO VIP เพื่อใช้งาน TFEX Cloud Journal</strong>
                  <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>ข้อมูลแผนเทรดและพอร์ตจำลองของคุณจะถูกเก็บอย่างปลอดภัยในฐานข้อมูลบัญชี LINE</p>
                  <div><Link href="/account" className={styles.actionBtnPrimary}>ตรวจสอบสิทธิ์ / เข้าสู่ระบบ →</Link></div>
                </div>
              )}
              {!journalFeed.error && !plans.length && !journalFeed.busy && (
                <div className={styles.journalRow}>
                  <strong>ยังไม่มีแผนเทรด TFEX ที่บันทึกไว้</strong>
                  <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>สร้างแผนจากแบบฟอร์มด้านซ้าย, จากแท็บ 2R Sizing, หรือจาก Options Playbook เพื่อติดตาม P&amp;L และแชร์เข้าห้อง TFEX Community</p>
                </div>
              )}

              {plans.map(plan => {
                const livePrice = quotePriceMap[plan.symbol];
                const openMtm = plan.status === 'open' && Number.isFinite(livePrice)
                  ? calculateTfexPlanPnl({
                      product: plan.product,
                      symbol: plan.symbol,
                      side: plan.side,
                      contracts: plan.contracts,
                      entryPrice: plan.entryPrice,
                      exitPrice: livePrice,
                      stopLoss: plan.stopLoss,
                      includeFees: false,
                    })
                  : null;
                const communityParams = new URLSearchParams({
                  compose: '1',
                  roomId: 'tfex',
                  market: 'tfex',
                  symbol: plan.symbol,
                  direction: plan.side,
                  entry: String(plan.entryPrice),
                  ...(plan.stopLoss ? { sl: String(plan.stopLoss) } : {}),
                  ...(plan.targetPrice ? { tp: String(plan.targetPrice) } : {}),
                  title: `แผน ${plan.side} ${plan.symbol} (${STRATEGY_LABELS[plan.strategyTag] || plan.strategyTag})`,
                  thesis: plan.notes || `วางแผน ${plan.side} ${plan.symbol} จำนวน ${plan.contracts} สัญญา`,
                });

                return (
                  <article key={plan.id} className={styles.journalRow}>
                    <div className={styles.journalRowTop}>
                      <div className={styles.journalBadges}>
                        <strong style={{ fontSize: '15px', color: '#ffffff' }}>{plan.symbol}</strong>
                        <span className={`${styles.biasPill} ${plan.side === 'LONG' ? styles.biasPillBull : styles.biasPillBear}`}>
                          {plan.side} · {plan.contracts} สัญญา
                        </span>
                        <span className={`${styles.journalStatusPill} ${plan.status === 'open' ? styles.journalStatusOpen : plan.status === 'closed' ? styles.journalStatusClosed : ''}`}>
                          {plan.status.toUpperCase()}
                        </span>
                        <small style={{ color: '#94a3b8' }}>{STRATEGY_LABELS[plan.strategyTag] || plan.strategyTag}</small>
                      </div>

                      {plan.status === 'closed' && Number.isFinite(plan.realizedPnlThb) && (
                        <strong style={{ color: plan.realizedPnlThb >= 0 ? '#34d399' : '#fb7185', fontFamily: 'var(--font-apple-mono)' }}>
                          สุทธิ {thbText(plan.realizedPnlThb)}
                        </strong>
                      )}
                      {openMtm && (
                        <strong style={{ color: openMtm.netPnlThb >= 0 ? '#22d3ee' : '#fb7185', fontFamily: 'var(--font-apple-mono)' }}>
                          MTM {thbText(openMtm.netPnlThb)}
                        </strong>
                      )}
                    </div>

                    <div className={styles.journalLevels}>
                      <span>Entry: <b>{valueText(plan.entryPrice)}</b></span>
                      <span>SL: <b style={{ color: '#fb7185' }}>{valueText(plan.stopLoss)}</b></span>
                      <span>TP: <b style={{ color: '#34d399' }}>{valueText(plan.targetPrice)}</b></span>
                      {plan.exitPrice !== null && <span>Exit: <b>{valueText(plan.exitPrice)}</b></span>}
                    </div>

                    {plan.notes && <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>📝 {plan.notes}</p>}

                    <div className={styles.journalRowActions}>
                      {plan.status === 'planned' && (
                        <button type="button" className={styles.actionBtnPrimary} disabled={journalBusy} onClick={() => postJournal({ action: 'update-plan', id: plan.id, status: 'open' }, `เปิดสถานะ ${plan.symbol} แล้ว`)}>
                          ▶ เปิดสถานะ (Open)
                        </button>
                      )}
                      {plan.status === 'open' && (
                        <>
                          <input
                            type="number"
                            step="0.01"
                            placeholder={Number.isFinite(livePrice) ? String(livePrice) : 'ราคาปิด'}
                            aria-label={`ราคาปิด ${plan.symbol}`}
                            className={styles.formInput}
                            style={{ width: '110px', padding: '6px 10px' }}
                            value={closeDrafts[plan.id] ?? (Number.isFinite(livePrice) ? String(livePrice) : '')}
                            onChange={e => setCloseDrafts(prev => ({ ...prev, [plan.id]: e.target.value }))}
                          />
                          <button
                            type="button"
                            className={styles.actionBtnPrimary}
                            disabled={journalBusy}
                            onClick={() => {
                              const exitVal = Number(closeDrafts[plan.id] ?? livePrice);
                              if (!Number.isFinite(exitVal) || exitVal <= 0) {
                                setJournalError('กรุณากรอกราคาปิดสถานะก่อน');
                                return;
                              }
                              postJournal({ action: 'update-plan', id: plan.id, status: 'closed', exitPrice: exitVal }, `ปิดสถานะ ${plan.symbol} @ ${exitVal} แล้ว`);
                            }}
                          >
                            ✓ ปิดสถานะ &amp; คำนวณ P&amp;L
                          </button>
                        </>
                      )}
                      <Link href={`/community?${communityParams.toString()}`} className={styles.actionBtnGhost}>
                        💬 แชร์เข้า TFEX Community
                      </Link>
                      <button type="button" className={styles.actionBtnDanger} disabled={journalBusy} onClick={() => postJournal({ action: 'delete-plan', id: plan.id }, `ลบแผน ${plan.symbol} แล้ว`)}>
                        ลบ
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
