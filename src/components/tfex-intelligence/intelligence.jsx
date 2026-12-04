'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { Activity, ArrowLeft, ArrowRight, Bell, ChartCandlestick, CircleGauge, Coins, Moon, RefreshCw, ShieldCheck, Sun, Target } from 'lucide-react';
import { lineLoginHref } from '../../membership/return-path.mjs';
import { NotificationBell, SoundControl } from '../monitor/monitor-provider.jsx';
import { AlertsPanel, BacktestPanel, DataBadge, fmt, RiskPanel, SetupPanel, stamp } from './panels.jsx';
import TfexDailyPlaybookBoard from './daily-playbook-board.jsx';
import styles from './intelligence.module.css';

const Chart = dynamic(() => import('./chart.jsx'), { ssr: false, loading: () => <div className={styles.chartSkeleton} role="status">กำลังเปิดกราฟ KLineChart Pro…</div> });
const products = [
  { key:'S50', short:'SET50', name:'SET50 Index Futures', decimals: 1 },
  { key:'GO', short:'ทองคำ', name:'Gold Online Futures', decimals: 1 },
  { key:'SVF', short:'เงิน (Silver)', name:'Silver Online Futures', decimals: 2 },
  { key:'USD', short:'ดอลลาร์ (USD)', name:'USD Futures', decimals: 2 },
];
const tabs = [
  { key:'setup', label:'แผนเทรด', Icon:Target }, { key:'chart', label:'กราฟ', Icon:ChartCandlestick },
  { key:'risk', label:'ขนาดสัญญา', Icon:CircleGauge }, { key:'alerts', label:'แจ้งเตือน', Icon:Bell },
  { key:'backtest', label:'ผลย้อนหลัง', Icon:Activity },
];
const terminal = new Set(['TP2', 'STOP_LOSS', 'EXPIRED', 'INVALIDATED']);
const fetchJSON = async (url, options) => {
  const response = await fetch(url, { cache: 'no-store', ...options });
  if (!response.ok) throw Object.assign(Error('TFEX_REQUEST_FAILED'), { status: response.status });
  return response.json();
};
const api = (mode, product, section) => '/api/tfex/intelligence?' + new URLSearchParams({ mode, product, section });
const previewPrefs = 'nugaom-tfex-intelligence-demo-prefs';
const empty = { contract: null, scan: null, quality: null, signal: null };

function useFeed({ mode, product, initialSnapshot, initialProduct, enabled }) {
  const isLiveApi = mode === 'live';
  const [state, setState] = useState({ product: initialProduct, snapshot: isLiveApi ? null : initialSnapshot, cards: [], mode });
  const [offline, setOffline] = useState(false);
  const [epoch, refresh] = useState(0);
  const [now, setNow] = useState(null);
  useEffect(() => {
    const online = () => { setOffline(false); refresh(value => value + 1); };
    const down = () => setOffline(true);
    const timer = setInterval(() => setNow(Date.now() / 1000), 15_000);
    setOffline(!navigator.onLine);
    window.addEventListener('online', online);
    window.addEventListener('offline', down);
    return () => { clearInterval(timer); window.removeEventListener('online', online); window.removeEventListener('offline', down); };
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer, failures = 0;
    async function poll() {
      try {
        const endpoint = isLiveApi
          ? '/api/tfex/live-snapshot?' + new URLSearchParams({ product })
          : api(mode, product === 'GO' ? 'GO' : 'S50', 'scan');
        const payload = await fetchJSON(endpoint, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setState(current => ({
          product,
          mode,
          snapshot: payload.snapshot,
          cards: Array.isArray(payload.cards) && payload.cards.length ? payload.cards : current.cards,
          reason: payload.reason,
          live: Boolean(payload.live),
        }));
        setNow(Date.now() / 1000);
        failures = 0;
      } catch (error) {
        if (controller.signal.aborted) return;
        failures++;
        setState(current => ({
          product,
          mode,
          snapshot: current.product === product && current.mode === mode ? current.snapshot : null,
          cards: current.cards,
          error: error.status ?? true,
        }));
      }
      if (isLiveApi || mode === 'market' || failures) {
        timer = setTimeout(() => {
          if (document.visibilityState === 'visible') poll();
        }, Math.min(240_000, (isLiveApi ? 90_000 : 60_000) * 2 ** failures));
      }
    }
    if (isLiveApi || mode === 'market' || product !== initialProduct || epoch) poll();
    else setState(current => ({ ...current, product, mode, snapshot: initialSnapshot }));
    const visible = () => {
      if (document.visibilityState === 'visible' && (isLiveApi || mode === 'market')) refresh(value => value + 1);
    };
    document.addEventListener('visibilitychange', visible);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, [mode, isLiveApi, product, initialProduct, initialSnapshot, epoch, enabled]);
  let snapshot = state.product === product && state.mode === mode ? state.snapshot : null;
  const stale = snapshot && mode === 'market' && (offline || state.error || now >= snapshot.expiresAt);
  if (stale) snapshot = { ...snapshot, quality:'STALE', quote:null, signal:null,
    scan:{ side:'WAIT', status:'NO_TRADE', reason:'STALE_DATA', overlays:snapshot.scan?.overlays } };
  return { snapshot, cards: state.cards || [], live: Boolean(state.live), loading: enabled && (state.product !== product || state.mode !== mode || !snapshot && !state.reason && !state.error),
    reason: state.reason, error: state.error, offline, now, retry: () => refresh(value => value + 1) };
}

function Menu({ mobile, section, choose }) {
  return <nav className={mobile ? styles.bottom : styles.sideNav} aria-label={mobile ? 'เมนูด้านล่าง TFEX' : 'เมนู TFEX'}>
    {tabs.map(({ key, label, Icon }) => <a key={key} href={'#tfex-' + key} onClick={() => choose(key)}
      aria-current={section === key ? 'location' : undefined}><Icon size={18} aria-hidden="true"/><span>{label}</span></a>)}
  </nav>;
}

export default function Intelligence({ mode: initialMode = 'demo', initialSnapshot, initialProduct = 'S50', rights = { market: false, alerts: false, backtest: false, signedIn: false }, embedded = false, onProductChange = null, onLiveStatusChange = null }) {
  const [modeState, setModeState] = useState(initialMode);
  const mode = embedded ? modeState : initialMode;
  const demo = mode === 'demo';
  const [product, setProduct] = useState(initialProduct);
  useEffect(() => {
    if (embedded && initialProduct && initialProduct !== product) {
      setProduct(initialProduct);
    }
  }, [embedded, initialProduct]);
  const [frame, setFrame] = useState('60m');
  const [section, choose] = useState('setup');
  const [theme, setTheme] = useState('dark');
  const [activeSession, setActiveSession] = useState('morning');
  const [prefs, setPrefs] = useState(null);
  const [alertError, setAlertError] = useState('');
  const [alertLoading, setAlertLoading] = useState(false);
  const [replay, setReplay] = useState(null);
  const [backtestError, setBacktestError] = useState('');
  const feed = useFeed({ mode, product, initialProduct, initialSnapshot, enabled: mode === 'live' || demo || rights.market });
  useEffect(() => {
    onLiveStatusChange?.(Boolean(feed.live && !demo));
  }, [feed.live, demo, onLiveStatusChange]);
  const snapshot = feed.snapshot ?? empty;
  const { contract, quote, quality, signal, scan } = snapshot;
  const liveSetup = signal && !terminal.has(signal.status) ? signal.setup : null;
  const setup = liveSetup ?? scan?.setup ?? null;
  const isHistoricalSignal = signal && terminal.has(signal.status) && !liveSetup && signal.setup.createdAt === setup?.createdAt;
  const eligible = demo || quality === 'LIVE' && !isHistoricalSignal && (liveSetup || scan?.status === 'WAIT_CONFIRMATION');
  const quoteSide = setup?.side === 'LONG' ? quote?.ask : quote?.bid;
  const spreadWide = contract && quote && (quote.ask - quote.bid) / contract.tickSize > contract.maxSpreadTicks + 1e-6;
  const inZone = Number.isFinite(quoteSide) && setup && quoteSide >= setup.zone[0] - 1e-7 && quoteSide <= setup.zone[1] + 1e-7;
  const readyNow = liveSetup && signal.status === 'CONFIRMED';
  const expired = !demo && setup && feed.now !== null && feed.now >= setup.expiresAt;
  const canCopy = Boolean(eligible && setup && !expired && !spreadWide && (!readyNow || inZone));
  const side = liveSetup && !expired && !spreadWide ? liveSetup.side : scan?.side ?? 'WAIT';
  const decision = expired || spreadWide || readyNow && !inZone ? 'WAIT' : side;
  const quoteHint = expired ? 'สิ้นสุดช่วงเปิดสถานะของแผน' : spreadWide ? 'สเปรดกว้าง ระบบพักการคัดลอก' :
    readyNow && !inZone ? 'ยืนยันแล้ว แต่ราคาเสนออยู่นอกโซน' : null;
  const bars = snapshot.frames?.[frame] ?? [];
  const returnTo = '/tfex?view=intelligence&mode=market&product=' + product;
  const login = rights.signedIn ? '/account' : lineLoginHref(returnTo);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('nugaom-tfex-theme');
      if (saved === 'light' || saved === 'dark') setTheme(saved);
      const stored = localStorage.getItem(previewPrefs);
      if (demo && stored) setPrefs({ preferences: JSON.parse(stored), events: [] });
    } catch {}
    const bkkNow = new Date(Date.now() + 7 * 3600 * 1000);
    const mins = bkkNow.getUTCHours() * 60 + bkkNow.getUTCMinutes();
    if (mins >= 18 * 60 + 50 || mins < 3 * 60) setActiveSession('night');
    else if (mins >= 14 * 60 + 15 && mins <= 17 * 60) setActiveSession('afternoon');
    else if (mins >= 9 * 60 + 45 && mins <= 12 * 60 + 30) setActiveSession('morning');
    else setActiveSession('standby');
    const hash = location.hash.replace('#tfex-', '');
    if (tabs.some(tab => tab.key === hash)) choose(hash);
  }, [demo]);

  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    let timer;
    async function poll() {
      setAlertLoading(true);
      try {
        const data = await fetchJSON('/api/tfex/alerts', { signal: controller.signal });
        if (!controller.signal.aborted) {
          setPrefs(data);
          setAlertError('');
        }
      } catch {
        if (!controller.signal.aborted) setAlertError('โหลดการแจ้งเตือนไม่สำเร็จ');
      }
      if (!controller.signal.aborted) {
        setAlertLoading(false);
        timer = setTimeout(() => {
          if (document.visibilityState === 'visible') poll();
        }, 45_000);
      }
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [demo, mode]);

  useEffect(() => {
    if (demo || !rights.backtest || section !== 'backtest') return;
    const controller = new AbortController();
    fetchJSON(api(mode === 'live' ? 'market' : mode, product === 'GO' ? 'GO' : 'S50', 'backtest'), { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) { setReplay({ product, report: data.report }); setBacktestError(''); }
    }).catch(() => { if (!controller.signal.aborted) setBacktestError('ตรวจรายงานไม่สำเร็จ กรุณาลองใหม่'); });
    return () => controller.abort();
  }, [demo, rights.backtest, section, mode, product]);

  async function saveAlerts(draft) {
    if (demo) {
      localStorage.setItem(previewPrefs, JSON.stringify(draft));
      setPrefs(previous => ({ ...previous, preferences: draft, events: previous?.events ?? [] }));
      return;
    }
    const data = await fetchJSON('/api/tfex/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_prefs', preferences: draft }),
    });
    setPrefs(previous => ({ ...previous, preferences: data.preferences, events: data.events ?? previous?.events ?? [] }));
  }

  async function addPriceAlert(input) {
    if (demo) {
      const item = {
        id: 'demo-' + Date.now(),
        root: input.root,
        symbol: `${input.root}Z26`,
        direction: input.direction,
        targetPrice: input.targetPrice,
        note: input.note || '',
        status: 'ACTIVE',
      };
      setPrefs(previous => ({ ...previous, priceAlerts: [item, ...(previous?.priceAlerts ?? [])] }));
      return;
    }
    const response = await fetch('/api/tfex/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add_price_alert', ...input }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'ADD_ALERT_FAILED');
    setPrefs(previous => ({ ...previous, priceAlerts: data.priceAlerts ?? previous?.priceAlerts ?? [] }));
  }

  async function deletePriceAlert(id) {
    if (demo) {
      setPrefs(previous => ({
        ...previous,
        priceAlerts: (previous?.priceAlerts ?? []).filter(item => item.id !== id),
      }));
      return;
    }
    const data = await fetchJSON('/api/tfex/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_price_alert', id }),
    });
    setPrefs(previous => ({ ...previous, priceAlerts: data.priceAlerts ?? [] }));
  }

  async function sendTelegramNow(targetRoot) {
    const data = await fetchJSON('/api/tfex/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'send_telegram_now', root: targetRoot || product }),
    });
    if (data.events) {
      setPrefs(previous => ({ ...previous, events: data.events }));
    }
    return data;
  }

  const content = (
    <main className={embedded ? styles.embeddedMain : styles.main}>
      {!embedded && (
        <div className={styles.heading}>
          <div>
            <h1 style={{ margin: 0, fontSize: '26px', fontWeight: 800 }}>TFEX Intelligence · SET50 &amp; Gold Online</h1>
            <p className={styles.small}>สแกนแผนเทรด SET50 และทองคำ (Gold Online) พร้อมกราฟ SuperChart v5.2 ใน Workspace เดียว</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {demo ? <DataBadge quality="DEMO"/> : <DataBadge quality={quality}/>}
          </div>
        </div>
      )}
      {!embedded && demo && <div className={styles.banner}><ShieldCheck size={17}/><span>โหมด DEMO พรีวิว — ราคา ต้นทุน และสัญญาเป็นข้อมูลจำลองเพื่อสาธิตเครื่องมือและกราฟ Pro</span></div>}
      <section className={styles.compassBar} aria-label="เข็มทิศตลาดและรอบเวลา TFEX">
        <div className={styles.compassCopy}>
          <strong>
            เข็มทิศตลาด ({products.find(p => p.key === product)?.name ?? 'SET50 Index Futures'}):{' '}
            {decision === 'LONG' ? '● โมเมนตัมฝั่งซื้อ — เอื้อฝั่ง Long' : decision === 'SHORT' ? '● แรงขายกดดัน — เอื้อฝั่ง Short' : '● พักตัวรอสัญญาณชัด — เน้นเฝ้าโซนสำคัญ'}
          </strong>
          <small>
            {demo ? 'โหมด DEMO พรีวิว · ' : ''}
            {product === 'S50'
              ? 'สายหุ้นไทยใช้ดูทิศตลาด SET50 ก่อนเข้าซื้อหุ้นใหญ่ · PRO VIP ปลดล็อกแจ้งเตือนสด'
              : product === 'GO'
                ? 'ทองคำ Gold Online เทรดได้ยาวถึง 03:00 น. เหมาะกับสายเฝ้าจอรอบค่ำ'
                : product === 'SVF'
                  ? 'โลหะเงิน Silver Online ผันผวนสูง วิ่งคู่ทองคำ เทรดได้ถึง 03:00 น.'
                  : 'ค่าเงินบาท USD Futures ใช้ป้องกันความเสี่ยงค่าเงินและเก็งกำไรทิศทางดอลลาร์'}
          </small>
        </div>
        <div className={styles.sessionPills}>
          <span className={`${styles.sessionPill} ${activeSession === 'morning' ? styles.sessionPillActive : ''}`}>เช้า 09:45–12:30</span>
          <span className={`${styles.sessionPill} ${activeSession === 'afternoon' ? styles.sessionPillActive : ''}`}>บ่าย 14:15–16:55</span>
          <span className={`${styles.sessionPill} ${activeSession === 'night' ? styles.sessionPillActive : ''}`}>ทองคำค่ำ 18:50–03:00</span>
          {embedded && (
            <button
              type="button"
              className={styles.topLink}
              style={{ minHeight: '30px', padding: '0 10px', fontSize: '11.5px', fontWeight: 700 }}
              onClick={() => setModeState(demo ? 'live' : 'demo')}
            >
              {demo ? 'กลับดูราคาจริง Settrade' : 'ดูตัวอย่างแผน DEMO'} <ArrowRight size={13}/>
            </button>
          )}
        </div>
      </section>
      {feed.offline && <div className={styles.notice} role="status">ออฟไลน์ · ระบบจะเชื่อมต่อใหม่เมื่อออนไลน์</div>}
      {feed.error && <div className={styles.notice} role="status">อ่านข้อมูลไม่สำเร็จ <button type="button" onClick={feed.retry}><RefreshCw size={15}/> ลองใหม่</button></div>}
      {mode === 'market' && !rights.market && <div className={styles.notice}>ข้อมูล TFEX ใช้สิทธิ์ทดลองหรือ PRO/พันธมิตร <a href={login}>{rights.signedIn ? 'ดูสิทธิ์สมาชิก' : 'เข้าสู่ระบบ LINE'}</a></div>}
      {mode === 'market' && rights.market && feed.reason && !feed.snapshot && <div className={styles.notice} role="status">
        {feed.reason === 'SOURCE_NOT_AUTHORIZED' ? 'ยังไม่มีฟีดที่ได้รับอนุญาตสำหรับโมดูลนี้' : 'รอข้อมูลและเงื่อนไขสัญญาที่ตรวจสอบแล้ว'}</div>}
      {/* ─── 4-Contract Live TFEX Command Cards (S50 · GOLD · SILVER · USD) ─── */}
      <section className={styles.fourCardGrid} aria-label="สแกน 4 สินค้าหลัก TFEX พร้อมแผนและกราฟ">
        {products.map((item) => {
          const card = feed.cards.find((c) => c.root === item.key);
          const selected = product === item.key;
          const cardPrice = card?.price ?? (selected ? quote?.price : null);
          const pct = card?.changePercent ?? (selected ? quote?.changePercent : null);
          const isUp = Number.isFinite(pct) ? pct >= 0 : true;
          const bias = card?.bias ?? (selected ? (scan?.bias ?? decision) : 'WAIT');
          const planSummary = card?.plan;
          const lv = card?.levels;
          const dec = card?.decimals ?? item.decimals ?? 1;
          const fmtCard = (v) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : '—');
          return (
            <button
              key={item.key}
              type="button"
              className={`${styles.scanCard} ${selected ? styles.scanCardActive : ''}`}
              aria-pressed={selected}
              onClick={() => {
                setProduct(item.key);
                onProductChange?.(item.key);
              }}
            >
              <div className={styles.scanCardTop}>
                <div>
                  <span className={styles.scanCardSym}>{card?.symbol || `${item.key}Z26`}</span>
                  <small className={styles.scanCardSub}>{item.short}</small>
                </div>
                <div className={styles.scanCardBadges}>
                  <span className={card?.isLive ? styles.livePill : styles.closedPill}>
                    {card?.isLive ? '● LIVE' : 'ปิดรอบ'}
                  </span>
                  <span className={styles.biasPill} data-bias={bias}>
                    {bias === 'LONG' ? '↗ LONG' : bias === 'SHORT' ? '↘ SHORT' : '◷ WAIT'}
                  </span>
                </div>
              </div>

              <div className={styles.scanCardPriceRow}>
                <strong className={styles.scanCardPrice}>{fmtCard(cardPrice)}</strong>
                <span className={isUp ? styles.scanCardUp : styles.scanCardDown}>
                  {Number.isFinite(pct) ? `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%` : '—'}
                </span>
              </div>

              {planSummary ? (
                <div className={styles.scanCardPlanGrid}>
                  <div><small>{planSummary.isOfficial ? 'โซนเข้า' : 'แนวเข้า'}</small><b>{fmtCard(planSummary.entry)}</b></div>
                  <div><small>SL</small><b className={styles.scanCardDown}>{fmtCard(planSummary.stop)}</b></div>
                  <div><small>TP1</small><b className={styles.scanCardUp}>{fmtCard(planSummary.tp1)}</b></div>
                </div>
              ) : (
                <div className={styles.scanCardPlanGrid}>
                  <div><small>ต้าน R1</small><b>{fmtCard(lv?.r1)}</b></div>
                  <div><small>VWAP</small><b>{fmtCard(lv?.vwap)}</b></div>
                  <div><small>รับ S1</small><b>{fmtCard(lv?.s1)}</b></div>
                </div>
              )}

              <div className={styles.scanCardFoot}>
                <span>{selected ? '● กำลังแสดงกราฟด้านล่าง' : 'คลิกดูกราฟ & แผนด้านล่าง →'}</span>
                {planSummary?.score && <b>{planSummary.score}/100</b>}
              </div>
            </button>
          );
        })}
      </section>

      {/* ─── Daily Tactical Playbook Board (Always Actionable Every Day + Telegram + PNG Poster) ─── */}
      <TfexDailyPlaybookBoard
        snapshot={snapshot}
        loading={feed.loading}
        onRefresh={feed.retry}
        canSendTelegram={!demo && Boolean(prefs?.canSendTelegramNow && prefs?.telegramConfigured)}
        onSendTelegram={() => sendTelegramNow(product)}
      />

      <div className={styles.topGrid} aria-busy={feed.loading}>
        <SetupPanel snapshot={snapshot} setup={setup} decision={decision} canCopy={canCopy} quoteHint={quoteHint}/>
        <section id="tfex-chart" className={`${styles.panel} ${styles.chart}`} aria-labelledby="tfex-chart-label">
          <div className={styles.chartHead}>
            <div>
              <div className={styles.moduleTitle}>
                <h2 id="tfex-chart-label">{contract?.symbol ?? `${product}Z26`}</h2>
                {demo ? <DataBadge quality="DEMO"/> : <DataBadge quality={quality}/>}
              </div>
              <p className={styles.small}>{contract?.name ?? products.find(item => item.key === product)?.name} · {snapshot.source ?? 'กำลังเชื่อม Settrade TFEX'}</p>
            </div>
            <div className={styles.quote}>
              <b>{fmt(quote?.price)}</b>
              <small>
                {Number.isFinite(quote?.changePercent)
                  ? `${quote.changePercent >= 0 ? '+' : ''}${quote.changePercent.toFixed(2)}% · `
                  : ''}
                {contract?.priceUnit ?? 'ราคาล่าสุด'}
              </small>
            </div>
          </div>
          <div className={styles.chartToolbar}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div role="group" aria-label="กรอบเวลากราฟ">{['5m','15m','60m'].map(value =>
                <button type="button" key={value} aria-pressed={frame === value} onClick={() => setFrame(value)}>{value}</button>)}</div>
            </div>
            <p className={styles.small}>{snapshot.observedAt ? stamp(snapshot.observedAt) : 'กำลังซิงก์เวลาแท่งล่าสุด'}</p>
          </div>
          {bars.length ? (
            <Chart
              symbol={contract?.symbol ?? `${product}Z26`}
              bars={bars}
              overlays={scan?.overlays}
              setup={setup}
              referencePlan={scan?.referencePlan}
              theme={theme}
              frame={frame}
              precision={contract?.decimals ?? (['SVF', 'USD'].includes(product) ? 2 : 1)}
            />
          ) : (
            <div className={feed.loading ? styles.chartSkeleton : styles.emptyChart} role="status">{feed.loading ? 'กำลังโหลดแท่งราคาจาก Settrade…' : 'ยังไม่มีแท่งราคาสำหรับกรอบนี้'}</div>
          )}
          <div className={styles.chartFoot}><span>KLineChart Pro Engine · ลากจุด Fibonacci / Trendline / Channel / 2R ได้อิสระ</span><span>คลิกขวาที่เส้นเพื่อลบ · ดับเบิลคลิกกราฟเพื่อ Auto-Fit</span></div>
        </section>
      </div>
      <div className={styles.toolGrid}>
        <RiskPanel snapshot={snapshot} setup={setup}/>
        <AlertsPanel
          demo={demo}
          allowed={rights.alerts}
          payload={prefs}
          activeProduct={product}
          currentPrice={quote?.price ?? null}
          save={saveAlerts}
          addPriceAlert={addPriceAlert}
          deletePriceAlert={deletePriceAlert}
          sendTelegramNow={sendTelegramNow}
          login={login}
          loading={alertLoading}
          error={alertError}
        />
        <BacktestPanel demo={demo} report={replay?.product === product ? replay.report : null} entitled={rights.backtest} login={login} error={backtestError || null}/>
      </div>
      {!embedded && <footer className={styles.footer}><a href="/tfex"><ArrowLeft size={16}/> เปิด Workspace เต็ม · Options, Journal และพอร์ต</a></footer>}
    </main>
  );

  if (embedded) {
    return (
      <div data-tfex-intelligence className={`${styles.app} ${styles.embedded}`} data-intel-theme={theme}>
        {content}
      </div>
    );
  }

  return <div data-tfex-intelligence className={`${styles.app} ${styles.standalone}`} data-intel-theme={theme}>
    <a className={styles.skip} href="#tfex-setup">ข้ามไปแผนเทรด</a>
    <aside className={styles.sidebar}>
      <a href="/" className={styles.brand}><span className={styles.brandMark}>N</span><span>NUGAOM <small>TFEX Intelligence</small></span></a>
      <Menu section={section} choose={choose}/>
      <nav className={styles.ecoNav} aria-label="สลับตลาด Nugaom">
        <span className={styles.ecoNavLabel}>สลับตลาดอื่น</span>
        <a href="/thai">🇹🇭 หุ้นไทย (SET100)</a>
        <a href="/dr">🌏 DR80 หุ้นโลก</a>
        <a href="/us">🇺🇸 หุ้นสหรัฐฯ</a>
        <a href="/playbook">📡 โพยที่ส่งจริง</a>
        <a href="/community">🏮 ลานนักเทรด</a>
        <a href="/account">👤 บัญชี &amp; สิทธิ์</a>
      </nav>
      <a href="/tfex" className={styles.legacy}><ArrowLeft size={16}/> Workspace เดิม</a>
    </aside>
    <div className={styles.mainCol}>
      <header className={styles.header}>
        <a href="/" className={styles.mobileBrand}><span className={styles.brandMark}>N</span>NUGAOM</a>
        <span className={styles.headerLabel}>ตลาดอนุพันธ์ <span>/</span> TFEX Intelligence</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <NotificationBell />
          <SoundControl />
          <a className={styles.topLink} href={demo ? returnTo : '/tfex?view=intelligence&product=' + product}>{demo ? 'ข้อมูลจริง' : 'ดู DEMO'} <ArrowRight size={14}/></a>
          <button className={styles.iconButton} type="button" aria-label={theme === 'dark' ? 'ใช้ธีมสว่าง' : 'ใช้ธีมมืด'} onClick={() => {
            const next = theme === 'dark' ? 'light' : 'dark';
            setTheme(next);
            try { localStorage.setItem('nugaom-tfex-theme', next); } catch {}
          }}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
        </div>
      </header>
      {content}
    </div>
    <Menu mobile section={section} choose={choose}/>
  </div>;
}
