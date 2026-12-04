'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Copy,
  Download,
  ExternalLink,
  Newspaper,
  RefreshCw,
  Send,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildDailyTfexPlaybook,
  formatTfexDailyPlaybookForLine,
  renderTfexPlaybookPosterPng,
} from '../../tfex-intelligence/daily-playbook.mjs';
import styles from './tfex-war-room.module.css';

const TfexChart = dynamic(() => import('../tfex-intelligence/chart.jsx'), {
  ssr: false,
  loading: () => <div className={styles.chartLoading}>กำลังเปิดกราฟ KLineChart Pro จริง…</div>,
});

const HIGH_IMPACT_RE = /fed|fomc|cpi|non-?farm|payroll|powell|rate|tariff|war|oil|gold|inflation|yield|recession|ดอกเบี้ย|กนง|เงินเฟ้อ|สงคราม|น้ำมัน|ทองคำ|ต่างชาติ|delta|set50|tfex|gdp|แบงก์ชาติ/i;
const MED_IMPACT_RE = /bank|market|stock|dollar|baht|china|us|earnings|dividend|หุ้น|ตลาด|บาท|ดอลลาร์|ส่งออก|เศรษฐกิจ|ฟันด์โฟลว์|พลังงาน/i;

function classifyHeadline(article, marketId) {
  const text = `${article?.title || ''} ${article?.brief || ''}`;
  const isHigh = article?.breaking || HIGH_IMPACT_RE.test(text);
  const isMed = !isHigh && MED_IMPACT_RE.test(text);
  const impact = isHigh ? 'HIGH' : isMed ? 'MED' : 'LOW';
  const tags = [];
  if (/set|thai|delta|กนง|แบงก์|หุ้นไทย|ต่างชาติ|ปันผล/i.test(text) || marketId === 'thai') tags.push('S50');
  if (/gold|ทอง|fed|cpi|war|สงคราม|yield|oil|น้ำมัน/i.test(text)) tags.push('GO');
  if (/dollar|usd|baht|บาท|fed|ดอกเบี้ย|กนง/i.test(text)) tags.push('USD');
  return {
    ...article,
    marketId,
    impact,
    impactLabel: impact === 'HIGH' ? 'กระทบสูง' : impact === 'MED' ? 'กระทบกลาง' : 'ภาพรวม',
    tags: tags.length ? [...new Set(tags)].slice(0, 3) : [marketId === 'thai' ? 'S50' : 'GO'],
  };
}

function fmtP(v, dec = 1) {
  if (!Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function fmtSigned(v, dec = 2) {
  if (!Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  return `${n >= 0 ? '+' : ''}${n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

function formatAge(iso) {
  if (!iso) return '';
  const diffMin = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (diffMin < 60) return `${diffMin} น. ที่แล้ว`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs} ชม. ที่แล้ว`;
  return `${Math.round(hrs / 24)} วันก่อน`;
}

export default function TfexWarRoom({
  product = 'S50',
  snapshot = null,
  loading = false,
  onRefresh = null,
  onSavePlanToJournal = null,
  journalBusy = false,
  canSendTelegram = false,
  onSendTelegram = null,
  onJumpToOptionsStrategy = null,
}) {
  const [frame, setFrame] = useState('60m');
  const [scanning, setScanning] = useState(false);
  const [scanPulse, setScanPulse] = useState(0);
  const [lastScannedAt, setLastScannedAt] = useState(null);
  const [newsFilter, setNewsFilter] = useState('all'); // all | high | thai | us
  const [newsItems, setNewsItems] = useState([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [savedPng, setSavedPng] = useState(false);
  const [tgState, setTgState] = useState('idle');

  // Fetch real live Thai + Global market news for Left Column
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    async function loadNews() {
      setNewsLoading(true);
      try {
        const res = await fetch('/api/news?alerts=1', { cache: 'no-store', signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();
        const combined = [];
        for (const m of data?.markets || []) {
          for (const art of (m.articles || []).slice(0, 12)) {
            combined.push(classifyHeadline(art, m.id));
          }
        }
        const rank = { HIGH: 0, MED: 1, LOW: 2 };
        combined.sort((a, b) => {
          const r = rank[a.impact] - rank[b.impact];
          if (r !== 0) return r;
          return Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0);
        });
        if (mounted) setNewsItems(combined.slice(0, 18));
      } catch {
        // non-fatal
      } finally {
        if (mounted) setNewsLoading(false);
      }
    }
    loadNews();
    const timer = setInterval(loadNews, 180_000);
    return () => {
      mounted = false;
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  const playbook = useMemo(() => {
    if (snapshot?.dailyPlaybook) return snapshot.dailyPlaybook;
    if (!snapshot?.quote?.price) return null;
    return buildDailyTfexPlaybook({
      contract: snapshot.contract,
      quote: snapshot.quote,
      frames: snapshot.frames,
      overlays: snapshot.scan?.overlays,
      bias: snapshot.scan?.bias || snapshot.scan?.side || 'WAIT',
      source: snapshot.source,
      marketContext: snapshot.marketContext,
    });
  }, [snapshot]);

  const filteredNews = useMemo(() => {
    if (newsFilter === 'high') return newsItems.filter(n => n.impact === 'HIGH');
    if (newsFilter === 'thai') return newsItems.filter(n => n.marketId === 'thai');
    if (newsFilter === 'us') return newsItems.filter(n => n.marketId === 'us');
    return newsItems;
  }, [newsItems, newsFilter]);

  const contract = snapshot?.contract;
  const quote = snapshot?.quote;
  const decimals = contract?.decimals ?? (['SVF', 'USD'].includes(product) ? 2 : 1);
  const symbol = contract?.symbol || `${product}Z26`;
  const bars = snapshot?.frames?.[frame] || snapshot?.frames?.['15m'] || [];
  const strategy = playbook?.strategy || null;
  const kl = playbook?.keyLevels || null;
  const macro = snapshot?.marketContext || null;

  // Plot AI-scanned strategy levels directly onto the real center KLineChart
  const chartPlan = useMemo(() => {
    if (strategy && Number.isFinite(strategy.entryPrice)) {
      return {
        side: strategy.side,
        entry: strategy.entryPrice,
        zone: strategy.side === 'LONG' ? kl?.pullback : kl?.resistance,
        stop: strategy.stopLoss,
        tp1: strategy.tp1Lock,
        tp2: strategy.tp2Runner,
      };
    }
    return snapshot?.scan?.referencePlan || null;
  }, [strategy, kl, snapshot]);

  async function handleAiScanNow() {
    if (scanning) return;
    setScanning(true);
    try {
      if (onRefresh) await onRefresh();
      await new Promise(r => setTimeout(r, 320));
      setScanPulse(p => p + 1);
      setLastScannedAt(new Date().toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } finally {
      setScanning(false);
    }
  }

  function handleCopyPlan() {
    if (!playbook) return;
    const origin =
      typeof window !== 'undefined' && !/127\.0\.0\.1|localhost/.test(window.location.origin)
        ? window.location.origin
        : 'https://nugaom.io';
    const text = formatTfexDailyPlaybookForLine(playbook, { appOrigin: origin });
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  function handleDownloadPng() {
    if (!playbook) return;
    const dataUrl = renderTfexPlaybookPosterPng(playbook);
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `nugaom-tfex-plan-${playbook.symbol.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    setSavedPng(true);
    setTimeout(() => setSavedPng(false), 2400);
  }

  async function handleSendTelegram() {
    if (!onSendTelegram || tgState === 'sending') return;
    setTgState('sending');
    try {
      const res = await onSendTelegram(product);
      setTgState(res?.throttled ? 'throttled' : 'sent');
    } catch {
      setTgState('error');
    }
    setTimeout(() => setTgState('idle'), 3000);
  }

  async function handleSaveAiPlan() {
    if (!onSavePlanToJournal || !strategy || !playbook) return;
    await onSavePlanToJournal({
      symbol: playbook.symbol,
      side: strategy.side,
      contracts: 1,
      entryPrice: strategy.entryPrice,
      stopLoss: strategy.stopLoss,
      targetPrice: strategy.tp1Lock,
      status: 'planned',
      strategyTag: strategy.id,
      notes: `AI Scan [${strategy.name}] · TP1 ล็อคทุน ${fmtP(strategy.tp1Lock, decimals)} / TP2 ${fmtP(strategy.tp2Runner, decimals)} · ${playbook.tactical.mainPlan}`,
    });
  }

  const pct = quote?.changePercent;
  const isUp = Number.isFinite(pct) ? pct >= 0 : true;

  return (
    <section className={styles.warRoom} aria-label={`TFEX Live War Room ${symbol}`}>
      <div className={styles.threeColGrid}>
        {/* ─── LEFT COLUMN: Market Impact News & Macro Pulse ─── */}
        <aside className={styles.newsCol} aria-label="ข่าวภาพรวมตลาดและผลกระทบ TFEX">
          <div className={styles.colHeader}>
            <div className={styles.colTitle}>
              <Newspaper size={15} />
              <span>ข่าวภาพรวม &amp; ผลกระทบ</span>
            </div>
            <span className={styles.liveDot}>LIVE</span>
          </div>

          {/* Macro Pulse Strip */}
          <div className={styles.macroStrip}>
            <div className={styles.macroCell}>
              <span>SET</span>
              <b>{macro?.setIndex?.price ? fmtP(macro.setIndex.price, 1) : '—'}</b>
              <small className={(macro?.setIndex?.changePercent ?? 0) >= 0 ? styles.upText : styles.downText}>
                {macro?.setIndex?.changePercent != null ? `${fmtSigned(macro.setIndex.changePercent, 2)}%` : '—'}
              </small>
            </div>
            <div className={styles.macroCell}>
              <span>DELTA</span>
              <b>{macro?.delta?.price ? fmtP(macro.delta.price, 2) : '—'}</b>
              <small className={(macro?.delta?.changePercent ?? 0) >= 0 ? styles.upText : styles.downText}>
                {macro?.delta?.changePercent != null ? `${fmtSigned(macro.delta.changePercent, 2)}%` : '—'}
              </small>
            </div>
            <div className={styles.macroCell}>
              <span>USD/THB</span>
              <b>{macro?.usdThb?.price ? fmtP(macro.usdThb.price, 2) : '—'}</b>
              <small className={(macro?.usdThb?.changePercent ?? 0) >= 0 ? styles.upText : styles.downText}>
                {macro?.usdThb?.changePercent != null ? `${fmtSigned(macro.usdThb.changePercent, 2)}%` : '—'}
              </small>
            </div>
          </div>

          {/* News Filter Pills */}
          <div className={styles.newsFilterRow}>
            {[
              ['all', 'ทั้งหมด'],
              ['high', '🔴 กระทบสูง'],
              ['thai', 'ไทย'],
              ['us', 'โลก'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`${styles.newsFilterBtn} ${newsFilter === key ? styles.newsFilterBtnActive : ''}`}
                onClick={() => setNewsFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {/* News List */}
          <div className={styles.newsList}>
            {newsLoading && !newsItems.length ? (
              <div className={styles.newsEmpty}>กำลังดึงข่าวตลาดไทยและตลาดโลก…</div>
            ) : filteredNews.length ? (
              filteredNews.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.newsCard}
                >
                  <div className={styles.newsCardTop}>
                    <span className={styles.impactBadge} data-impact={item.impact}>
                      {item.impactLabel}
                    </span>
                    <div className={styles.newsAssetTags}>
                      {item.tags.map(t => (
                        <span key={t} className={styles.assetTag}>{t}</span>
                      ))}
                    </div>
                  </div>
                  <p className={styles.newsHeadline}>{item.title}</p>
                  <div className={styles.newsMeta}>
                    <span>{item.source}</span>
                    <span>{formatAge(item.publishedAt)} <ExternalLink size={10} /></span>
                  </div>
                </a>
              ))
            ) : (
              <div className={styles.newsEmpty}>ไม่พบข่าวในตัวกรองนี้</div>
            )}
          </div>
        </aside>

        {/* ─── CENTER COLUMN: Real KLineChart Pro + ✨ AI Scan CTA ─── */}
        <div className={styles.chartCol}>
          <div className={styles.chartTopBar}>
            <div className={styles.chartSymbolWrap}>
              <div className={styles.chartTitleRow}>
                <h2 className={styles.chartSymbol}>{symbol}</h2>
                <span className={styles.livePrice}>{fmtP(quote?.price, decimals)}</span>
                <span className={isUp ? styles.pctUp : styles.pctDown}>
                  {Number.isFinite(pct) ? `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%` : '—'}
                </span>
              </div>
              <small className={styles.chartSourceNote}>
                {contract?.name || product} · {snapshot?.source || 'กำลังเชื่อมฟีดราคาสด'}
              </small>
            </div>

            <div className={styles.chartControls}>
              <div className={styles.tfGroup} role="group" aria-label="เลือกไทม์เฟรมกราฟ">
                {['5m', '15m', '60m'].map(tf => (
                  <button
                    key={tf}
                    type="button"
                    className={`${styles.tfBtn} ${frame === tf ? styles.tfBtnActive : ''}`}
                    onClick={() => setFrame(tf)}
                  >
                    {tf}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={styles.aiScanBtn}
                disabled={scanning}
                onClick={handleAiScanNow}
              >
                <Sparkles size={15} />
                <span>{scanning ? 'AI กำลังสแกน…' : '✨ AI สแกนแผนตอนนี้'}</span>
              </button>
              {onRefresh && (
                <button
                  type="button"
                  className={styles.iconRefreshBtn}
                  onClick={onRefresh}
                  title="รีเฟรชราคาล่าสุด"
                >
                  <RefreshCw size={14} />
                </button>
              )}
            </div>
          </div>

          <div className={styles.chartCanvasWrap}>
            {bars.length ? (
              <TfexChart
                symbol={symbol}
                bars={bars}
                overlays={snapshot?.scan?.overlays}
                setup={snapshot?.signal?.setup || snapshot?.scan?.setup}
                referencePlan={chartPlan}
                theme="dark"
                frame={frame}
                precision={decimals}
              />
            ) : (
              <div className={styles.chartLoading}>
                {loading ? 'กำลังโหลดแท่งราคาสดเข้ากราฟ KLineChart Pro…' : 'รอแท่งราคาสำหรับไทม์เฟรมนี้'}
              </div>
            )}
          </div>

          {/* Bottom Key Zone Strip under Chart */}
          {kl && (
            <div className={styles.chartZonesBar}>
              <span><i className={styles.dotGreen} /> แนวรับ S1: <b>{fmtP(kl.support1[0], decimals)}–{fmtP(kl.support1[1], decimals)}</b></span>
              <span><i className={styles.dotCyan} /> โซนย่อรับ: <b>{fmtP(kl.pullback[0], decimals)}–{fmtP(kl.pullback[1], decimals)}</b></span>
              <span><i className={styles.dotOrange} /> แนวต้าน R1: <b>{fmtP(kl.resistance[0], decimals)}–{fmtP(kl.resistance[1], decimals)}</b></span>
              <span>EMA20/50: <b>{fmtP(kl.ema20, decimals)} / {fmtP(kl.ema50, decimals)}</b></span>
              <span>RSI14: <b>{kl.rsi14 ?? '—'}</b></span>
            </div>
          )}
        </div>

        {/* ─── RIGHT COLUMN: AI Tactical Plan Box (Flashes Fresh on Scan!) ─── */}
        <aside
          key={`plan-${symbol}-${scanPulse}`}
          className={`${styles.planCol} ${scanPulse > 0 ? styles.planColScanned : ''}`}
          aria-label="กล่องแผนเทรด AI Tactical Plan"
        >
          <div className={styles.colHeader}>
            <div className={styles.colTitle}>
              <Target size={15} />
              <span>AI Tactical Plan</span>
            </div>
            <span className={styles.regimePill} data-regime={strategy?.regimeTag || 'TREND'}>
              {strategy?.regimeTag || 'LIVE'}{strategy?.adx14 != null ? ` · ADX ${strategy.adx14}` : ''}
            </span>
          </div>

          {!playbook || !strategy ? (
            <div className={styles.planLoading}>กำลังคำนวณแผนเทรด TFEX จากแท่งราคาสด…</div>
          ) : (
            <div className={styles.planBody}>
              {/* Matched Formula Header */}
              <div className={styles.formulaCard}>
                <div className={styles.formulaTop}>
                  <span className={styles.sideBadge} data-side={strategy.side}>
                    {strategy.side === 'LONG' ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                    {strategy.side}
                  </span>
                  <span className={styles.winRateHint}>สูตรนิยม · เป้า Win {strategy.winRateHint}</span>
                </div>
                <strong className={styles.formulaName}>{strategy.name}</strong>
                <small className={styles.formulaSub}>
                  {strategy.thName}
                  {lastScannedAt ? ` · สแกนเมื่อ ${lastScannedAt}` : ''}
                </small>
              </div>

              {/* 4 Actionable Numbers: Entry / TP1 Lock / TP2 Runner / Cut */}
              <div className={styles.levelsGrid4}>
                <div className={styles.levelBox}>
                  <small>จุดเข้า (Entry)</small>
                  <b className={styles.toneCyan}>{fmtP(strategy.entryPrice, decimals)}</b>
                </div>
                <div className={styles.levelBox}>
                  <small>ตัดขาดทุน (Cut)</small>
                  <b className={styles.toneRed}>{fmtP(strategy.stopLoss, decimals)}</b>
                </div>
                <div className={styles.levelBox}>
                  <small>TP1 ล็อคทุน (1.15R)</small>
                  <b className={styles.toneGreen}>{fmtP(strategy.tp1Lock, decimals)}</b>
                  <em>เก็บ 50% + กันทุน</em>
                </div>
                <div className={styles.levelBox}>
                  <small>TP2 รันเนอร์ (2.25R)</small>
                  <b className={styles.toneGreen}>{fmtP(strategy.tp2Runner, decimals)}</b>
                  <em>ปล่อย 50% เก็บคำโต</em>
                </div>
              </div>

              {/* 4 Tactical Plan Cards */}
              <div className={styles.tacticalMiniStack}>
                <div className={styles.tacItem} data-tone="main">
                  <b>⚡ Main Plan</b>
                  <p>{playbook.tactical.mainPlan}</p>
                </div>
                <div className={styles.tacItem} data-tone="wait">
                  <b>↔ Wait &amp; See</b>
                  <p>{playbook.tactical.waitAndSee}</p>
                </div>
                <div className={styles.tacItem} data-tone="bull">
                  <b>↗ Bullish</b>
                  <p>{playbook.tactical.bullishPlan}</p>
                </div>
                <div className={styles.tacItem} data-tone="bear">
                  <b>↘ Bearish</b>
                  <p>{playbook.tactical.bearishPlan}</p>
                </div>
              </div>

              {/* Cross-Board Options Auto-Match Box */}
              <div className={styles.optionsMatchBox}>
                <div className={styles.optionsMatchHead}>
                  <span>จับคู่กระดาน Options อัตโนมัติ</span>
                  <strong>{strategy.recommendedOptionsTitle}</strong>
                </div>
                <p>{strategy.recommendedOptionsReason}</p>
                {onJumpToOptionsStrategy && (
                  <button
                    type="button"
                    className={styles.jumpOptionsBtn}
                    onClick={() => onJumpToOptionsStrategy(strategy.recommendedOptionsId)}
                  >
                    เปิดกลยุทธ์นี้ใน Options Lab ↓
                  </button>
                )}
              </div>

              {/* Primary CTA: Save to Auto-Tracked Journal */}
              <div className={styles.planActions}>
                <button
                  type="button"
                  className={styles.saveJournalBtn}
                  disabled={journalBusy || !onSavePlanToJournal}
                  onClick={handleSaveAiPlan}
                >
                  <BookOpenCheck size={15} />
                  <span>{journalBusy ? 'กำลังบันทึก…' : '📒 ส่งแผนลง Journal (ตามผลอัตโนมัติ)'}</span>
                </button>
                <div className={styles.secondaryActionRow}>
                  <button type="button" className={styles.secBtn} onClick={handleCopyPlan}>
                    <Copy size={13} />
                    <span>{copied ? 'คัดลอกแล้ว ✓' : 'Copy แผน'}</span>
                  </button>
                  {canSendTelegram && onSendTelegram && (
                    <button
                      type="button"
                      className={styles.secBtnTg}
                      disabled={tgState === 'sending'}
                      onClick={handleSendTelegram}
                    >
                      <Send size={13} />
                      <span>
                        {tgState === 'sending' ? 'ส่ง…'
                          : tgState === 'sent' ? 'ส่งแล้ว ✓'
                            : tgState === 'throttled' ? 'รอ 45 วิ'
                              : 'ส่ง Telegram'}
                      </span>
                    </button>
                  )}
                  <button type="button" className={styles.secBtnGold} onClick={handleDownloadPng}>
                    <Download size={13} />
                    <span>{savedPng ? 'โหลดแล้ว ✓' : 'PNG'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
