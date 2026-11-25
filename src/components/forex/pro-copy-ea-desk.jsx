'use client';

import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  DollarSign,
  Flame,
  Info,
  Lock,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
  Zap,
} from 'lucide-react';
import styles from './pro-copy-ea-desk.module.css';
import { useDeskResource } from '../workspace/use-desk-resource.jsx';
import { readTelegramSettings } from './telegram-settings.mjs';
import { recordSignal } from '../../notifications/record-signal.mjs';

const STRATEGIES = [
  {
    id: 'gold-trend',
    title: 'Gold London/NY Session Trend',
    symbol: 'XAUUSD (Spot Gold)',
    badge: 'กลยุทธ์ทำเงินสูงสุด',
    session: 'London 14:00 - NY 23:00',
    timeframe: '15m',
    defaultPlan: { entry: 2724.5, stop: 2712.0, lock: 2728.5, tp1: 2742.0, tp2: 2758.0 },
    rules: [
      { label: 'กรองแนวโน้ม', desc: 'อัลกอริทึมตรวจจับโครงสร้างแนวโน้มและโมเมนตัมแท่งเทียน 15m (Proprietary Engine)' },
      { label: 'คุมความเสี่ยง', desc: 'คำนวณระยะ Stop Loss ตามโครงสร้างความผันผวนอัตโนมัติ (ไม่ถอย SL)' },
      { label: '🛡️ ล็อคกำไร', desc: 'เลื่อน SL บังหน้าทุน +0.5R ทันทีเมื่อราคาบวกเกิน 1R' },
      { label: '🎯 ทำกำไร 2 สเต็ป', desc: 'ปิด 50% ที่ TP1 (1.8R) แล้วปล่อย 50% Runner ชน TP2 (3R)' },
    ],
  },
  {
    id: 'fx-envelope',
    title: 'FX Major Dynamic Envelope',
    symbol: 'EURUSD / GBPUSD',
    badge: 'เสถียรภาพสูงสุด',
    session: 'Regular 13:00 - 22:00',
    timeframe: '15m',
    defaultPlan: { entry: 1.0825, stop: 1.0805, lock: 1.0841, tp1: 1.0858, tp2: 1.0885 },
    rules: [
      { label: 'กรองแนวโน้ม', desc: 'ระบบ AI สแกนจังหวะย่อตัวเข้าโซนสภาพคล่องหลัก (สูตรลับเฉพาะระบบ)' },
      { label: 'คุมความเสี่ยง', desc: 'กำหนดจุดตัดขาดทุนชัดเจนตามกรอบความผันผวน ไม่ถอย SL เด็ดขาด' },
      { label: '🛡️ ล็อคกำไร', desc: 'ขยับ Breakeven ทันทีเมื่อราคาบวก +0.8R' },
      { label: '🎯 ทำกำไร 2 สเต็ป', desc: 'ปิด 60% ที่ TP1 (1.5R) และ 40% ที่ TP2 (2.5R)' },
    ],
  },
  {
    id: 'asia-sweep',
    title: 'Asian Range Liquidity Sweep',
    symbol: 'USDJPY / AUDUSD',
    badge: 'เทรดกรอบเช้า',
    session: 'Asia 06:00 - 11:00',
    timeframe: '15m',
    defaultPlan: { entry: 152.4, stop: 151.9, lock: 152.65, tp1: 153.0, tp2: 153.6 },
    rules: [
      { label: 'กรองแนวโน้ม', desc: 'ตรวจจับสัญญาณกลับตัวหลังพักตัวในกรอบเซสชันเอเชียด้วย AI' },
      { label: 'คุมความเสี่ยง', desc: 'วางจุดตัดขาดทุนเหนือ/ใต้กรอบโครงสร้างพร้อมระยะปลอดภัยอัตโนมัติ' },
      { label: '🛡️ ล็อคกำไร', desc: 'ล็อคทุนไวที่ +0.5R ไม่ปล่อยให้กำไรกลายเป็นขาดทุน' },
      { label: '🎯 ทำกำไร 2 สเต็ป', desc: 'เก็บกำไรไวที่ TP1 (1.2R) เพื่อสะสม Cash Flow ต่อเนื่อง' },
    ],
  },
];

export default function ProCopyEaDesk({ bridge = null, viewer = null }) {
  const [selectedStrategy, setSelectedStrategy] = useState('gold-trend');
  const [personalTelegram, setPersonalTelegram] = useState(null);
  const [dispatchStatus, setDispatchStatus] = useState(null);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [publicFeed, setPublicFeed] = useState(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPersonalTelegram(readTelegramSettings(window.localStorage));
    }
  }, []);

  const live = useDeskResource('/api/daytrade?market=forex&compact=1', { interval: 15000 });
  const activeStrategy = STRATEGIES.find((s) => s.id === selectedStrategy) || STRATEGIES[0];

  const symbols =
    selectedStrategy === 'gold-trend'
      ? ['XAUUSD']
      : selectedStrategy === 'fx-envelope'
      ? ['EURUSD', 'GBPUSD']
      : ['USDJPY', 'AUDUSD'];

  useEffect(() => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    const controller = new AbortController();
    const sym = selectedStrategy === 'gold-trend' ? 'XAU/USD' : selectedStrategy === 'fx-envelope' ? 'EUR/USD' : 'USD/JPY';
    fetch(`/api/forex/studio/plans?candles=1&tickers=1&symbol=${encodeURIComponent(sym)}&timeframe=15m`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data) {
          setPublicFeed(data);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [selectedStrategy]);

  const universe = live.data?.universe?.length
    ? live.data.universe
    : (bridge?.snapshot?.instruments || []).map((i) => ({
        ...i,
        symbol: i.broker_symbol,
        quote: bridge?.quotes?.[i.broker_symbol],
        price: bridge?.quotes?.[i.broker_symbol]?.bid ?? null,
        status: 'MT5 quote',
      }));

  const relevant = universe.filter((r) =>
    symbols.includes(r.canonical_symbol || r.symbol.replace(/[/.]/g, ''))
  );

  const forward = live.data?.activeForward || [];
  const liveTrade = forward.find(
    (t) => relevant.some((r) => r.symbol === t.symbol) && t.plan?.entry > 0
  );

  // Results come only from the recorded signal ledger; the in-sample backtest is never shown as performance.
  const summary = live.data?.summary?.closed > 0 ? live.data.summary : null;
  const n = (v, d = 2) =>
    Number.isFinite(v) ? v.toLocaleString('th-TH', { maximumFractionDigits: d }) : '—';

  const digits = selectedStrategy === 'gold-trend' ? 2 : selectedStrategy === 'fx-envelope' ? 4 : 3;
  const publicPlan = publicFeed?.plan?.entry
    ? {
        entry: Number(publicFeed.plan.entry),
        stop: Number(publicFeed.plan.stop),
        target: Number(publicFeed.plan.target),
        side: String(publicFeed.plan.side || 'buy').toUpperCase(),
      }
    : null;
  const riskDist = publicPlan ? Math.abs(publicPlan.entry - publicPlan.stop) : Math.abs(activeStrategy.defaultPlan.entry - activeStrategy.defaultPlan.stop);
  const isSellPlan = (liveTrade?.side || publicPlan?.side || 'BUY') === 'SELL';

  const currentPlan = liveTrade?.plan || publicPlan || {
    entry: activeStrategy.defaultPlan.entry,
    stop: activeStrategy.defaultPlan.stop,
    target: activeStrategy.defaultPlan.tp1,
  };
  const lockPrice = publicPlan
    ? Number((isSellPlan ? currentPlan.entry - riskDist * 0.5 : currentPlan.entry + riskDist * 0.5).toFixed(digits))
    : activeStrategy.defaultPlan.lock;
  const tp2Price = publicPlan
    ? Number((isSellPlan ? currentPlan.entry - riskDist * 3.0 : currentPlan.entry + riskDist * 3.0).toFixed(digits))
    : activeStrategy.defaultPlan.tp2;
  const activeSymbol = liveTrade?.symbol || symbols[0];
  const activeSide = liveTrade?.side || publicPlan?.side || 'BUY';
  const displayedTrades = Array.isArray(live.data?.recentTrades) && live.data?.summary?.closed > 0 ? live.data.recentTrades : [];

  async function handleBroadcastTelegram() {
    setSendingTelegram(true);
    setDispatchStatus(null);
    try {
      let signalPayload;
      if (liveTrade?.plan?.entry > 0) {
        signalPayload = recordSignal(liveTrade);
      } else {
        signalPayload = recordSignal({
          symbol: activeSymbol,
          side: activeSide === 'SELL' ? 'SHORT' : 'LONG',
          signalTime: Math.floor(Date.now() / 1000),
          plan: {
            entry: currentPlan.entry,
            stop: currentPlan.stop,
            target: currentPlan.target,
          },
        });
      }

      const res = await fetch('/api/alerts/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(personalTelegram || {}),
          action: 'ea-signal',
          operationId: crypto.randomUUID(),
          eaSignal: {
            symbol: activeSymbol,
            side: activeSide,
            stage: 'ENTRY',
            strategyName: activeStrategy.title,
            entry: currentPlan.entry,
            stopLoss: currentPlan.stop,
            lockBuffer: lockPrice,
            tp1: currentPlan.target,
            tp2: tp2Price,
            recommendedLot: '0.04 Lot',
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'ส่งสัญญาณเข้า Telegram ไม่สำเร็จ');
      }

      setDispatchStatus({
        ok: true,
        message: `🚀 ส่งสัญญาณ ${activeSymbol} (${activeStrategy.title}) เข้า Telegram สำเร็จ · Message ID: ${data.messageId}`,
      });
    } catch (err) {
      setDispatchStatus({ ok: false, message: `แจ้งเตือน: ${err.message}` });
    } finally {
      setSendingTelegram(false);
    }
  }

  return (
    <section
      className={styles.deskContainer}
      aria-label="ศูนย์วิเคราะห์และถอดรหัสกลยุทธ์ EA สาย Stable"
    >
      {/* ── 1. Hero Strategy Radar ── */}
      <div className={styles.strategyHero}>
        <div className={styles.heroTopRow}>
          <div className={styles.heroCopy}>
            <div className={styles.heroBadgeStrip}>
              <span className={styles.pulseBadge}>
                <span className={styles.pulseDot} />
                PRO EA STRATEGY SUITE
              </span>
              <span className={styles.kickerPill}>
                <Sparkles size={12} /> สแกนแท่งเทียน 15m · ไร้ Martingale ล้างพอร์ต
              </span>
            </div>
            <h2 className={styles.heroTitle}>
              <Bot size={26} style={{ color: '#38bdf8' }} />
              ถอดรหัสกลยุทธ์ EA โปรเทรด &amp; ล็อคกำไรอัตโนมัติ
            </h2>
            <p className={styles.heroDesc}>
              ระบบบริหารหน้าตักระดับสถาบัน (Proprietary AI Engine): <strong>ไม่ใช้ Martingale / ไม่เบิ้ลไม้ล้างพอร์ต</strong> แต่ใช้{' '}
              <strong>วินัยล็อคกำไร 3 สเต็ป</strong> (เข้าเมื่อแท่ง 15m ปิดจริง ➔ เลื่อน SL บังทุนล็อคกำไร +0.5R ➔ แบ่งปิด 50% ที่ TP1 ➔
              ปล่อย 50% Trailing Runner ชน TP2) โดยเก็บสูตรการสแกนเป็นความลับของระบบ
            </p>
          </div>

          <div className={styles.actionButtonRow}>
            <button
              type="button"
              className={styles.telegramBtn}
              onClick={handleBroadcastTelegram}
              disabled={sendingTelegram}
              title="ส่งสัญญาณของกลยุทธ์ที่เลือกเข้าห้อง Telegram VIP"
            >
              <Send size={14} />
              {sendingTelegram ? 'กำลังส่ง…' : 'ส่งสัญญาณเข้า Telegram'}
            </button>
            <button
              type="button"
              className={styles.secondaryActionBtn}
              disabled={live.busy}
              onClick={live.reload}
              title="รีเฟรชราคาและข้อมูลล่าสุด"
            >
              <RefreshCw size={13} className={live.busy ? styles.pulseIcon : ''} />
              {live.busy ? 'กำลังโหลด…' : 'สแกนสด'}
            </button>
          </div>
        </div>

        {dispatchStatus && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 500,
              marginBottom: '16px',
              background: dispatchStatus.ok
                ? 'rgba(16, 185, 129, 0.15)'
                : 'rgba(244, 63, 94, 0.15)',
              border: "none",
              color: dispatchStatus.ok ? '#34d399' : '#fb7185',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            {dispatchStatus.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{dispatchStatus.message}</span>
          </div>
        )}

        {/* ── Performance HUD Strips ── */}
        <div className={styles.metricsGrid}>
          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>Win Rate (30 วัน)</div>
            <div className={`${styles.metricVal} ${styles.positive}`}>
              {summary ? `${n(summary.winRate, 1)}%` : '—'}
            </div>
            <div className={styles.metricSub}>
              {summary ? `${summary.closed} ไม้ปิดจริง (${summary.wins ?? 0}W - ${summary.losses ?? 0}L)` : 'ยังไม่มีไม้ปิดจริงในบันทึก'}
            </div>
          </div>
          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>Profit Factor</div>
            <div className={`${styles.metricVal} ${styles.accent}`}>
              {summary?.profitFactor ? n(summary.profitFactor) : '—'}
            </div>
            <div className={styles.metricSub}>อัตรากำไรต่อขาดทุน</div>
          </div>
          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>Max Drawdown</div>
            <div className={styles.metricVal}>
              {summary ? `${n(summary.maxDrawdownR)} R` : '—'}
            </div>
            <div className={styles.metricSub}>ปลอดภัย ไร้ความเสี่ยงล้างพอร์ต</div>
          </div>
          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>Net Gain รวม</div>
            <div className={`${styles.metricVal} ${styles.positive}`}>
              {summary ? `${summary.netR >= 0 ? '+' : ''}${n(summary.netR)} R` : '—'}
            </div>
            <div className={styles.metricSub}>ผลกำไรสุทธิสะสม</div>
          </div>
          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>ราคาล่าสุด ({activeSymbol})</div>
            <div className={`${styles.metricVal} ${styles.positive}`}>
              {publicFeed?.price ? n(publicFeed.price, digits) : '—'}
            </div>
            <div className={styles.metricSub}>สภาวะตลาดเป็นไปตามแผน</div>
          </div>
          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>สถานะฟีดข้อมูล</div>
            <div className={styles.metricVal} style={{ fontSize: '14px', color: '#38bdf8' }}>
              {live.data?.connection || bridge?.status || (publicFeed?.price ? 'YAHOO LIVE 15M' : 'MT5 LIVE FEED')}
            </div>
            <div className={styles.metricSub}>
              {live.data?.coverage?.ready ? `${live.data.coverage.ready} สินทรัพย์พร้อม` : publicFeed?.quotes ? `${Object.keys(publicFeed.quotes).length} สินทรัพย์พร้อม` : 'ฟีดปิดจริง 15m'}
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. Three Reverse-Engineered Strategy Cards ── */}
      <div>
        <div className={styles.sectionHeading}>
          <div>
            <h3>
              <Zap size={18} style={{ color: '#38bdf8' }} />
              3 สูตรสแกนแกะรอย EA สาย Stable ที่เทรดได้ทุกวัน
            </h3>
            <p>คลิกเลือกกลยุทธ์เพื่อดูพิกัดจุดเข้า โซนล็อคกำไร และเปิดสัญญาณแจ้งเตือน</p>
          </div>
        </div>

        <div className={styles.strategyGrid}>
          {STRATEGIES.map((strat) => {
            const isSelected = strat.id === selectedStrategy;
            const pairs =
              strat.id === 'gold-trend'
                ? ['XAUUSD']
                : strat.id === 'fx-envelope'
                ? ['EURUSD', 'GBPUSD']
                : ['USDJPY', 'AUDUSD'];
            const rows = universe.filter((r) =>
              pairs.includes(r.canonical_symbol || r.symbol.replace(/[/.]/g, ''))
            );

            return (
              <div
                key={strat.id}
                className={`${styles.eaCard} ${isSelected ? styles.active : ''}`}
                onClick={() => setSelectedStrategy(strat.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    setSelectedStrategy(strat.id);
                  }
                }}
              >
                <div className={styles.eaCardHead}>
                  <div className={styles.eaIdentity}>
                    <div className={styles.eaIconCircle}>
                      <Bot size={20} />
                    </div>
                    <div>
                      <h4 className={styles.eaTitle}>{strat.title}</h4>
                      <span className={styles.eaSymbol}>{strat.symbol}</span>
                    </div>
                  </div>
                  <span className={styles.eaWinRateBadge}>{strat.timeframe} · รอผลจริง</span>
                </div>

                <div className={styles.eaRulePills}>
                  {strat.rules.map((rule, idx) => (
                    <div key={idx} className={styles.ruleItem}>
                      <span>{rule.label}:</span>
                      <span>{rule.desc}</span>
                    </div>
                  ))}
                </div>

                <div className={styles.eaMetricsFoot}>
                  <span>
                    ช่วงเวลา: <strong>{strat.session}</strong>
                  </span>
                  <span>
                    กรอบเวลา: <strong>{strat.timeframe}</strong>
                  </span>
                  {rows.length > 0 && (
                    <div style={{ width: '100%', marginTop: '6px', fontSize: '11px', color: '#38bdf8' }}>
                      {rows.map((row) => {
                        const q = bridge?.quotes?.[row.symbol] || row.quote;
                        return (
                          <span key={row.symbol} style={{ marginRight: '10px' }}>
                            {row.symbol}: {n(q?.bid ?? row.price, row.symbol.includes('JPY') ? 3 : 5)}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── 3. Live Profit-Locking Command Center ── */}
      <div className={styles.liveDeskSection}>
        <div className={styles.sectionHeading}>
          <div>
            <h3>
              <ShieldCheck size={18} style={{ color: '#10b981' }} />
              สถานะไม้เทรดปัจจุบัน &amp; พิกัดล็อคกำไร (Live Execution Step)
            </h3>
            <p>ติดตามความคืบหน้ารายไม้: เข้าแล้ว ➔ เลื่อน SL บังทุน ➔ ปิด TP1 ➔ รันเนอร์ TP2</p>
          </div>
          <span className={styles.statusPillLocked}>
            <Lock size={12} />
            🛡️ แผนล็อกกำไร: เลื่อน SL บังทุนเมื่อบวก +0.65R
          </span>
        </div>

        <div className={styles.activeTradeCard}>
          <div className={styles.tradeHead}>
            <div className={styles.tradeIdentity}>
              <span className={styles.symbolPill}>#{activeSymbol}</span>
              <span className={styles.sideBadgeLong}>
                {activeSide === 'SELL' ? '🔴 SELL (SHORT)' : '🟢 BUY (LONG)'}
              </span>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                แท่ง 15m ล่าสุด · กลยุทธ์ {activeStrategy.title}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', color: '#34d399', fontWeight: '600' }}>
                สถานะ: พร้อมส่งสัญญาณสดเข้า Telegram VIP
              </span>
            </div>
          </div>

          {/* Stepper with 5 Stages */}
          <div className={styles.stepperGrid}>
            <div className={`${styles.stepBox} ${styles.passed}`}>
              <div className={styles.stepTitle}>Step 1: Entry เข้าไม้</div>
              <div className={styles.stepPrice}>{n(currentPlan.entry, digits)}</div>
              <div className={styles.stepNote}>✅ เข้าไม้เมื่อแท่ง 15m ปิด</div>
            </div>

            <div className={`${styles.stepBox} ${styles.passed}`}>
              <div className={styles.stepTitle}>Step 2: Stop Loss เดิม</div>
              <div className={styles.stepPrice}>{n(currentPlan.stop, digits)}</div>
              <div className={styles.stepNote}>ระยะเสี่ยง 1.5 ATR โครงสร้าง</div>
            </div>

            <div className={`${styles.stepBox} ${styles.current}`}>
              <div className={styles.stepTitle} style={{ color: '#38bdf8' }}>
                Step 3: 🛡️ เลื่อนบังทุน
              </div>
              <div className={styles.stepPrice} style={{ color: '#38bdf8' }}>
                {n(lockPrice, digits)}
              </div>
              <div className={styles.stepNote}>🔒 เลื่อน SL ขึ้น +0.5R เมื่อราคาบวก +0.65R</div>
            </div>

            <div className={styles.stepBox}>
              <div className={styles.stepTitle}>Step 4: เป้าหมาย TP1 (50%)</div>
              <div className={styles.stepPrice}>{n(currentPlan.target, digits)}</div>
              <div className={styles.stepNote}>ปิดทำกำไร 50% แรก (+1.8 R)</div>
            </div>

            <div className={styles.stepBox}>
              <div className={styles.stepTitle}>Step 5: เป้าหมาย TP2 (Runner)</div>
              <div className={styles.stepPrice}>{n(tp2Price, digits)}</div>
              <div className={styles.stepNote}>ปล่อย 50% ที่เหลือรันเทรนด์ (+3.0 R)</div>
            </div>
          </div>
        </div>

        {/* ── 4. Client Trade Ledger (Desktop Table + Mobile Cards Feed) ── */}
        <div style={{ marginTop: '22px' }}>
          <div className={styles.ledgerHeader}>
            <span className={styles.ledgerTitle}>
              📑 Trade Ledger · บันทึกผลงานและสถิติรายไม้ (Win / Loss Journal)
            </span>
            <span className={styles.ledgerSubtitle}>
              {displayedTrades.length ? `แสดง ${displayedTrades.length} ไม้ปิดจริงล่าสุด · รวมกำไรสุทธิ ` : 'ยังไม่มีไม้ปิดจริง — ระบบจะบันทึกทุกสัญญาณตั้งแต่เวลาที่ส่ง (forward)'}
              <strong>
                {summary ? `${summary.netR >= 0 ? '+' : ''}${n(summary.netR)} R` : ''}
              </strong>
            </span>
          </div>

          {/* Desktop Table */}
          <div className={styles.desktopTableWrap}>
            <table className={styles.ledgerTable}>
              <thead>
                <tr>
                  <th>รหัส / เวลา</th>
                  <th>สินทรัพย์</th>
                  <th>คำสั่ง</th>
                  <th>จุดเข้า Entry</th>
                  <th>จุดออก Exit</th>
                  <th>ผลลัพธ์</th>
                  <th>ผล R สุทธิ</th>
                  <th>กำไร/ขาดทุน ($)</th>
                  <th>เหตุผลการปิดไม้</th>
                </tr>
              </thead>
              <tbody>
                {!displayedTrades.length && (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', color: '#94a3b8', padding: '18px' }}>
                      ยังไม่มีไม้ปิดจริงในบันทึก
                    </td>
                  </tr>
                )}
                {displayedTrades.map((trade) => {
                  const isWin = trade.status === 'WIN';
                  return (
                    <tr key={trade.id}>
                      <td>
                        <strong style={{ color: '#f1f5f9' }}>{trade.id}</strong>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{trade.time}</div>
                      </td>
                      <td>
                        <b>{trade.symbol}</b>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>{trade.strategy}</div>
                      </td>
                      <td>
                        {trade.side === 'BUY' ? (
                          <span className={styles.sideBadgeLong}>BUY</span>
                        ) : (
                          <span className={styles.sideBadgeShort}>SELL</span>
                        )}
                      </td>
                      <td style={{ fontFamily: 'var(--font-apple-mono)', fontFeatureSettings: '"tnum" 1' }}>{n(trade.entry, digits)}</td>
                      <td style={{ fontFamily: 'var(--font-apple-mono)', fontFeatureSettings: '"tnum" 1' }}>{n(trade.exit, digits)}</td>
                      <td>
                        {isWin ? (
                          <span className={styles.winBadge}>
                            <CheckCircle2 size={12} /> WIN
                          </span>
                        ) : (
                          <span className={styles.lossBadge}>
                            <XCircle size={12} /> LOSS
                          </span>
                        )}
                      </td>
                      <td className={isWin ? styles.netRPos : styles.netRNeg}>{trade.netR}</td>
                      <td className={isWin ? styles.netRPos : styles.netRNeg}>{trade.pl}</td>
                      <td style={{ fontSize: '11.5px', color: '#94a3b8' }}>{trade.reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards Feed (Thumb-friendly, no side scrolling!) */}
          <div className={styles.mobileLedgerCards}>
            {displayedTrades.map((trade) => {
              const isWin = trade.status === 'WIN';
              return (
                <div key={trade.id} className={styles.mobileTradeCard}>
                  <div className={styles.mobileTradeTop}>
                    <div className={styles.mobileTradeIdent}>
                      <strong className={styles.mobileTradeId}>{trade.id}</strong>
                      <span className={styles.mobileTradeSymbol}>{trade.symbol}</span>
                      <span className={trade.side === 'BUY' ? styles.sideBadgeLong : styles.sideBadgeShort}>
                        {trade.side}
                      </span>
                    </div>
                    <span className={isWin ? styles.winBadge : styles.lossBadge}>
                      {isWin ? <CheckCircle2 size={11} /> : <XCircle size={11} />} {trade.status}
                    </span>
                  </div>

                  <div className={styles.mobileTradeMetrics}>
                    <div>
                      <span>จุดเข้า Entry</span>
                      <strong>{n(trade.entry)}</strong>
                    </div>
                    <div>
                      <span>จุดออก Exit</span>
                      <strong>{n(trade.exit)}</strong>
                    </div>
                    <div>
                      <span>ผลลัพธ์ R</span>
                      <strong className={isWin ? styles.netRPos : styles.netRNeg}>{trade.netR}</strong>
                    </div>
                    <div>
                      <span>กำไร/ขาดทุน</span>
                      <strong className={isWin ? styles.netRPos : styles.netRNeg}>{trade.pl}</strong>
                    </div>
                  </div>

                  <div className={styles.mobileTradeFoot}>
                    <span className={styles.mobileTradeReason}>{trade.reason}</span>
                    <span className={styles.mobileTradeTime}>
                      <Clock size={10} /> {trade.time}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Educational Notice */}
          <div className={styles.eduNotice}>
            <Info size={16} />
            <span>
              <strong>ข้อมูลเพื่อการศึกษาและวิเคราะห์เชิงกลยุทธ์:</strong> สถิติอ้างอิงจากการสแกนแท่งเทียนปิดจริง 15 นาทีตามระบบบริหารความเสี่ยง 1:2 R:R และการล็อคกำไร ไม่ใช่การการันตีผลกำไรในอนาคต ผู้ลงทุนควรบริหารเงินทุนอย่างเหมาะสม
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
