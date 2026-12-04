'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  Cpu,
  Gauge,
  Globe2,
  Layers3,
  Radar,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

const ORCHESTRATOR_MODES = [
  {
    id: 'stage2',
    badge: 'NODE 01 · STAGE 2',
    label: 'Thai Stage 2',
    sub: 'SET100 + mai',
    route: '/thai',
    accent: '#72dfb3',
    rgb: '114, 223, 179',
    latency: '14ms dispatch',
    headline: 'คัดหุ้นขาขึ้นเหนือเส้นแนวโน้มหลัก + RS แซงตลาด',
    branches: [
      { id: 'set', name: 'Trend Alignment', state: 'ACTIVE', metric: 'EMA20 > 50 > 100' },
      { id: 'rvol', name: 'Volume Expansion', state: 'SYNCED', metric: 'RVOL ≥ 1.5x Surge' },
      { id: 'sl', name: 'Structural Guard', state: 'LOCKED', metric: 'Max Risk ≤ 8.0%' },
    ],
    logs: {
      quick: [
        '→ Sync closed SET daily bars & market regime',
        '→ Score 8-point Stage 2 template across active universe',
      ],
      balanced: [
        '→ Sync closed SET daily bars & market regime',
        '→ Filter Stage 2 leaders outperforming SET 63D RS',
        '→ Compute next-open entry zone & structural Stop Loss',
      ],
      deep: [
        '→ Sync closed SET daily bars + validate session completeness',
        '→ Run 8-point Stage 2 template + sector rotation weight',
        '→ Enforce RVOL breakout confirmation & net 2R headroom',
        '→ Publish immutable watch / entry plan with Thai voice script',
      ],
    },
  },
  {
    id: 'dr',
    badge: 'NODE 02 · ARBITRAGE',
    label: 'DR80 Bridge',
    sub: 'Global on SET',
    route: '/dr',
    accent: '#f2be62',
    rgb: '242, 190, 98',
    latency: '18ms dispatch',
    headline: 'เทียบ Fair Value หุ้นแม่ต่างประเทศ × ค่าเงินบาทแบบสดๆ',
    branches: [
      { id: 'fx', name: 'USD/THB Parity', state: 'LIVE', metric: 'FX Spot Multiplier' },
      { id: 'spread', name: 'Discount / Premium', state: 'SCORED', metric: 'Arbitrage Guard' },
      { id: 'session', name: 'Day + Night Round', state: 'ACTIVE', metric: '08:00 & 19:00 TH' },
    ],
    logs: {
      quick: [
        '→ Read underlying offshore price × FX conversion ratio',
        '→ Compare SET DR board price vs Theoretical Fair Value',
      ],
      balanced: [
        '→ Read underlying offshore price × FX conversion ratio',
        '→ Evaluate 16-point multi-factor confluence + Camarilla pivots',
        '→ Flag Discount bargains and Overpriced Premium warnings',
      ],
      deep: [
        '→ Stream underlying mother asset quote & live USD/THB rate',
        '→ Evaluate 16-point confluence + Camarilla S3–R3 structure',
        '→ Adjust for SET DR80 spread, conversion factor & 1-unit lot sizing',
        '→ Queue 08:00 / 17:30 Thai briefing & Night Session watchlist',
      ],
    },
  },
  {
    id: 'us',
    badge: 'NODE 03 · WALL ST',
    label: 'US Real-Time',
    sub: 'S&P 500 & ETF',
    route: '/us',
    accent: '#38bdf8',
    rgb: '56, 189, 248',
    latency: '11ms dispatch',
    headline: 'ผสาน Smart Money Institutional Flow + 11 Sector Heatmap',
    branches: [
      { id: 'heat', name: '11-Sector Matrix', state: 'LIVE', metric: 'Breadth & Rotation' },
      { id: 'flow', name: 'Large Capital Flow', state: 'TRACKED', metric: '5D Net Flow + Targets' },
      { id: 'drlink', name: 'DR80 Cross-Link', state: 'MAPPED', metric: 'US Mother ⇄ Thai DR' },
    ],
    logs: {
      quick: [
        '→ Map S&P 500 leaders & sector advance/decline ratio',
        '→ Surface high relative-strength setups + matching Thai DR80',
      ],
      balanced: [
        '→ Inspect Bid/Ask book depth & 11-sector green/red heatmap',
        '→ Overlay analyst consensus upside & 52-week breakout distance',
        '→ Auto-compute USD-to-THB position size for Thai investors',
      ],
      deep: [
        '→ Inspect live Bid/Ask liquidity spread & ETF institutional holdings',
        '→ Score 5D large capital net inflow + Wall Street target dispersion',
        '→ Map every US setup against Thai DR80 Fair Value arbitrage',
        '→ Render unified 2R risk ladder with earnings proximity guard',
      ],
    },
  },
  {
    id: 'saving2r',
    badge: 'NODE 04 · 2R ENGINE',
    label: 'หนุ่มนักออม 2R',
    sub: 'Risk & Sizing',
    route: '/risk',
    accent: '#2dd4bf',
    rgb: '45, 212, 191',
    latency: '4ms math',
    headline: 'คุมขาดทุนตายตัวก่อนเปิดออเดอร์ ด้วยคณิตศาสตร์ 2R ต่อไม้',
    branches: [
      { id: 'budget', name: 'Fixed Risk Cap', state: 'ACTIVE', metric: '0.5%–2% Max Loss' },
      { id: 'lot', name: 'Lot & Tick Precision', state: 'EXACT', metric: '100 SET / 1 DR' },
      { id: 'be', name: 'Half TP1 → BE Trail', state: 'LOCKED', metric: 'Asymmetric 2R+' },
    ],
    logs: {
      quick: [
        '→ Input investment budget & structural Stop Loss distance',
        '→ Output board-lot share count + projected 2R payoff',
      ],
      balanced: [
        '→ Deduct estimated round-trip fees & slippage before sizing',
        '→ Lock strict share count so SL never exceeds THB risk budget',
        '→ Calculate TP1 (50% lock @ 2R) & trailing stop runner target',
      ],
      deep: [
        '→ Compute exact spread + commission VAT + slippage friction',
        '→ Enforce Board Lot 100 (Thai), 1 Unit (DR), and FX Rate (US)',
        '→ Verify Net Risk-Reward ≥ 2.0R after costs before greenlighting',
        '→ Log immutable rule checks for honest Backtest & Forward Ledger',
      ],
    },
  },
];

const SIM_ASSETS = [
  {
    symbol: 'NVDA80',
    marketLabel: 'DR หุ้นโลก (THB)',
    href: '/dr?symbol=NVDA80',
    unit: '฿',
    lotSize: 1,
    refEntry: 24.5,
    refStop: 23.0,
    refTp1: 27.5,
    refTp2: 29.0,
    note: 'ขั้นต่ำ 1 หน่วย DR80 · คุมคัท 6.1%',
    points: [18, 22, 20, 29, 34, 31, 45, 52, 49, 64, 72, 84],
  },
  {
    symbol: 'PTT',
    marketLabel: 'หุ้นไทย SET100',
    href: '/thai?symbol=PTT',
    unit: '฿',
    lotSize: 100,
    refEntry: 32.5,
    refStop: 31.0,
    refTp1: 35.5,
    refTp2: 37.0,
    note: 'ปัดตาม Board Lot 100 หุ้น · คุมคัท 4.6%',
    points: [24, 21, 28, 30, 36, 33, 40, 44, 42, 56, 61, 74],
  },
  {
    symbol: 'AAPL80',
    marketLabel: 'DR หุ้นโลก (THB)',
    href: '/dr?symbol=AAPL80',
    unit: '฿',
    lotSize: 1,
    refEntry: 12.2,
    refStop: 11.5,
    refTp1: 13.6,
    refTp2: 14.3,
    note: 'เทรดรอบกลางวัน & รอบค่ำ · คุมคัท 5.7%',
    points: [20, 25, 23, 27, 31, 38, 35, 48, 53, 58, 67, 79],
  },
  {
    symbol: 'NVDA',
    marketLabel: 'US Stock ($)',
    href: '/us?symbol=NVDA',
    unit: '$',
    lotSize: 1,
    refEntry: 145.0,
    refStop: 137.0,
    refTp1: 161.0,
    refTp2: 169.0,
    note: 'คำนวณเทียบเรต USD/THB อัตโนมัติ',
    points: [15, 20, 26, 22, 35, 42, 47, 45, 59, 68, 76, 88],
  },
];

const THINK_LEVELS = [
  { id: 'quick', label: 'Fast Pulse', detail: 'สแกนไว' },
  { id: 'balanced', label: 'Balanced AI', detail: 'สมดุล 2R' },
  { id: 'deep', label: 'Deep XHigh', detail: 'เจาะลึก 16 แต้ม' },
];

export default function HydrogenWorkbench() {
  const [modeId, setModeId] = useState('stage2');
  const [thinkId, setThinkId] = useState('balanced');
  const [assetSymbol, setAssetSymbol] = useState('NVDA80');
  const [budgetThb, setBudgetThb] = useState(30000);
  const [riskPct, setRiskPct] = useState(2.0);

  const activeMode = useMemo(
    () => ORCHESTRATOR_MODES.find((m) => m.id === modeId) ?? ORCHESTRATOR_MODES[0],
    [modeId]
  );

  const activeAsset = useMemo(
    () => SIM_ASSETS.find((a) => a.symbol === assetSymbol) ?? SIM_ASSETS[0],
    [assetSymbol]
  );

  const simMetrics = useMemo(() => {
    const fxRate = activeAsset.unit === '$' ? 34.5 : 1;
    const riskBudgetThb = Math.round((budgetThb * riskPct) / 100);
    const riskPerShareThb = Math.max(0.01, (activeAsset.refEntry - activeAsset.refStop) * fxRate);
    const rawUnits = Math.floor(riskBudgetThb / riskPerShareThb);
    const lot = activeAsset.lotSize;
    const units = lot > 1 ? Math.floor(rawUnits / lot) * lot : rawUnits;
    const cappedUnits = Math.min(
      units,
      lot > 1
        ? Math.floor(Math.floor(budgetThb / (activeAsset.refEntry * fxRate)) / lot) * lot
        : Math.floor(budgetThb / (activeAsset.refEntry * fxRate))
    );
    const safeUnits = Math.max(0, cappedUnits);
    const positionCostThb = Math.round(safeUnits * activeAsset.refEntry * fxRate);
    const maxLossThb = Math.round(safeUnits * riskPerShareThb);
    const target2rThb = maxLossThb * 2;
    return { safeUnits, positionCostThb, maxLossThb, target2rThb };
  }, [activeAsset, budgetThb, riskPct]);

  const sparkPolyline = useMemo(() => {
    const pts = activeAsset.points;
    return pts
      .map((v, idx) => {
        const x = 14 + (idx / (pts.length - 1)) * 292;
        const y = 96 - v * 0.85;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [activeAsset]);

  const sparkArea = `14,104 ${sparkPolyline} 306,104`;

  return (
    <section
      id="hydrogen-studio"
      className="ng-section ng-h2-section"
      aria-labelledby="ng-h2-title"
      style={{ '--h2-accent': activeMode.accent, '--h2-rgb': activeMode.rgb }}
    >
      <div className="ng-section-heading">
        <div>
          <span className="ng-kicker">HYDROGEN ENGINE // INTERACTIVE WORKBENCH</span>
          <h2 id="ng-h2-title">
            สัมผัสเครื่องยนต์สแกน<br />
            <span>และจำลองไม้ 2R แบบเรียลไทม์</span>
          </h2>
        </div>
        <p>
          ปรับระดับการประมวลผลและทดลองจำลองงบลงทุนของตัวเองได้ทันที ก่อนกดเข้าสู่กระดานเทรดจริงครบ 4 ตลาด
        </p>
      </div>

      {/* Part A: Hydrogen Thinking Slider + Multi-Node Orchestrator */}
      <div className="ng-h2-shell">
        <div className="ng-h2-topbar">
          <div className="ng-h2-tabs" role="tablist" aria-label="เลือกโหมดเครื่องยนต์วิเคราะห์">
            {ORCHESTRATOR_MODES.map((m) => {
              const selected = m.id === modeId;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`ng-h2-mode-btn${selected ? ' is-active' : ''}`}
                  style={{ '--btn-accent': m.accent, '--btn-rgb': m.rgb }}
                  onClick={() => setModeId(m.id)}
                >
                  <span className="ng-h2-dot" />
                  <span>
                    <b>{m.label}</b>
                    <small>{m.sub}</small>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tactile Hydrogen Depth Dial */}
          <div className="ng-h2-dial" role="group" aria-label="ปรับความลึกของการสแกน">
            <span className="ng-h2-dial-label">
              <SlidersHorizontal size={14} /> Scan Depth
            </span>
            <div className="ng-h2-dial-pills">
              {THINK_LEVELS.map((lv) => (
                <button
                  key={lv.id}
                  type="button"
                  aria-pressed={thinkId === lv.id}
                  className={thinkId === lv.id ? 'is-selected' : ''}
                  onClick={() => setThinkId(lv.id)}
                >
                  <b>{lv.label}</b>
                  <small>{lv.detail}</small>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Orchestrator Visual Node-Graph + Cognitive Trace */}
        <div className="ng-h2-orchestrator">
          <div className="ng-h2-nodes-pane">
            <div className="ng-h2-core-node">
              <Cpu size={18} style={{ color: activeMode.accent }} />
              <div>
                <small>{activeMode.badge} · {activeMode.latency}</small>
                <strong>{activeMode.headline}</strong>
              </div>
              <Link href={activeMode.route} className="ng-h2-open-btn">
                <span>เปิดใช้งานจริง</span>
                <ArrowUpRight size={15} />
              </Link>
            </div>

            <div className="ng-h2-rails" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>

            <div className="ng-h2-branch-grid">
              {activeMode.branches.map((br) => (
                <div key={br.id} className="ng-h2-branch-card">
                  <div className="ng-h2-branch-head">
                    <span>{br.name}</span>
                    <em>{br.state}</em>
                  </div>
                  <b>{br.metric}</b>
                </div>
              ))}
            </div>
          </div>

          <div className="ng-h2-trace-pane" aria-live="polite">
            <div className="ng-h2-trace-head">
              <span><Activity size={14} /> LIVE EXECUTION PIPELINE</span>
              <small>{THINK_LEVELS.find((l) => l.id === thinkId)?.label}</small>
            </div>
            <ul className="ng-h2-trace-list">
              {(activeMode.logs[thinkId] ?? activeMode.logs.balanced).map((line, i) => (
                <li key={`${activeMode.id}-${thinkId}-${i}`} style={{ animationDelay: `${i * 60}ms` }}>
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Part B: Dual-View Interactive 2R Sandbox Simulator */}
        <div className="ng-h2-split">
          <div className="ng-h2-sim-controls">
            <div className="ng-h2-sim-head">
              <span className="ng-h2-sim-pill"><Gauge size={14} /> INTERACTIVE 2R SANDBOX</span>
              <h3>ลองปรับงบ &amp; เลือกหุ้นจำลองแผนการเข้าออกทันที</h3>
            </div>

            <div className="ng-h2-asset-pills" role="group" aria-label="เลือกหุ้นตัวอย่างจำลอง">
              {SIM_ASSETS.map((a) => (
                <button
                  key={a.symbol}
                  type="button"
                  aria-pressed={assetSymbol === a.symbol}
                  className={assetSymbol === a.symbol ? 'is-selected' : ''}
                  onClick={() => setAssetSymbol(a.symbol)}
                >
                  <b>{a.symbol}</b>
                  <small>{a.marketLabel}</small>
                </button>
              ))}
            </div>

            <div className="ng-h2-slider-box">
              <div className="ng-h2-slider-top">
                <span>งบลงทุนพอร์ต / รอบไม้ (THB)</span>
                <strong>฿{budgetThb.toLocaleString('en-US')}</strong>
              </div>
              <input
                type="range"
                min={5000}
                max={200000}
                step={5000}
                value={budgetThb}
                aria-label="งบลงทุนจำลอง 2R"
                onChange={(e) => setBudgetThb(Number(e.target.value))}
                className="ng-h2-range"
              />
              <div className="ng-h2-preset-chips">
                {[10000, 30000, 50000, 100000].map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={budgetThb === v ? 'is-selected' : ''}
                    onClick={() => setBudgetThb(v)}
                  >
                    ฿{(v / 1000).toLocaleString()}k
                  </button>
                ))}
              </div>
            </div>

            <div className="ng-h2-risk-row" role="group" aria-label="ระดับความเสี่ยงต่อไม้">
              <span>ความเสี่ยงสูงสุดต่อไม้:</span>
              <div>
                {[
                  [1.0, '1% ปลอดภัย'],
                  [2.0, '2% สมดุล'],
                  [3.0, '3% เร่งโต'],
                ].map(([pct, label]) => (
                  <button
                    key={pct}
                    type="button"
                    className={riskPct === pct ? 'is-selected' : ''}
                    onClick={() => setRiskPct(pct)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="ng-h2-sim-viewport">
            <div className="ng-h2-viewport-top">
              <div>
                <small>SIMULATED SAMPLE · ตัวอย่างประกอบการวางแผน (ไม่ใช่ราคาสด)</small>
                <h4>
                  {activeAsset.symbol} · ตัวอย่าง Entry {activeAsset.unit}{activeAsset.refEntry}
                </h4>
              </div>
              <span className="ng-h2-rr-badge">TARGET NET 2.0R</span>
            </div>

            <svg viewBox="0 0 320 112" className="ng-h2-svg" role="img" aria-label={`ตัวอย่างกราฟโครงสร้าง 2R สำหรับ ${activeAsset.symbol}`}>
              <defs>
                <linearGradient id="h2CurveGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={activeMode.accent} stopOpacity="0.34" />
                  <stop offset="100%" stopColor={activeMode.accent} stopOpacity="0" />
                </linearGradient>
              </defs>
              <line x1="12" y1="30" x2="308" y2="30" stroke="rgba(16, 185, 129, 0.55)" strokeDasharray="4 4" />
              <text x="16" y="25" fill="#6ee7b7" fontSize="9.5" fontWeight="800" fontFamily="monospace">
                TP1 (2R): {activeAsset.unit}{activeAsset.refTp1}
              </text>
              <line x1="12" y1="62" x2="308" y2="62" stroke="rgba(56, 189, 248, 0.5)" strokeDasharray="3 3" />
              <line x1="12" y1="88" x2="308" y2="88" stroke="rgba(244, 63, 94, 0.55)" strokeDasharray="4 4" />
              <text x="16" y="99" fill="#fda4af" fontSize="9.5" fontWeight="800" fontFamily="monospace">
                STOP LOSS: {activeAsset.unit}{activeAsset.refStop}
              </text>
              <polygon points={sparkArea} fill="url(#h2CurveGrad)" />
              <polyline points={sparkPolyline} fill="none" stroke={activeMode.accent} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="306" cy={96 - activeAsset.points.at(-1) * 0.85} r="5" fill="#ffffff" stroke={activeMode.accent} strokeWidth="3" />
            </svg>

            <div className="ng-h2-sim-kpis">
              <div data-tone="cyan">
                <span>จำนวนหน่วยที่ซื้อได้</span>
                <strong>{simMetrics.safeUnits.toLocaleString('en-US')} {activeAsset.lotSize > 1 ? 'หุ้น' : 'หน่วย'}</strong>
                <small>{activeAsset.note}</small>
              </div>
              <div>
                <span>เงินลงทุนที่ใช้จริง</span>
                <strong>≈ ฿{simMetrics.positionCostThb.toLocaleString('en-US')}</strong>
                <small>ตามเพดานความเสี่ยง {riskPct}%</small>
              </div>
              <div data-tone="red">
                <span>เสี่ยงถ้าผิดทาง (SL)</span>
                <strong>-฿{simMetrics.maxLossThb.toLocaleString('en-US')}</strong>
                <small>ล็อกจุดคัทล่วงหน้า</small>
              </div>
              <div data-tone="green">
                <span>เป้ากำไรที่ 2R</span>
                <strong>+฿{simMetrics.target2rThb.toLocaleString('en-US')}</strong>
                <small>คุ้มเสี่ยง 1 : 2.0R</small>
              </div>
            </div>

            <div className="ng-h2-viewport-foot">
              <Link href={activeAsset.href} className="ng-h2-launch-btn">
                <Sparkles size={15} />
                <span>เปิดกราฟ &amp; ราคาจริง {activeAsset.symbol}</span>
                <ArrowUpRight size={16} />
              </Link>
              <Link href="/backtest" className="ng-h2-sub-link">
                ตรวจสถิติย้อนหลัง 2R →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
