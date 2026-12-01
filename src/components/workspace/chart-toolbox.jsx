'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronUp,
  Layers,
  Radar,
  SlidersHorizontal,
  Target,
  TrendingUp,
} from 'lucide-react';
import { analyzeIndicatorDetails } from '../../analysis/indicator-details.mjs';
import { formatQuotePrice } from '../../markets/quote-format.mjs';
import { formatProLineTradePlan } from '../../market-data/line-share.mjs';

function number(value, digits = 2) {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';
}

function MetricCard({ label, value, note, tone = '' }) {
  return (
    <div className={`tbx-card ${tone ? `tbx-tone-${tone}` : ''}`}>
      <span className="tbx-card-label">{label}</span>
      <strong className={`tbx-card-value ${tone}`}>{value}</strong>
      {note && <small className="tbx-card-note">{note}</small>}
    </div>
  );
}

export default function ChartToolbox({
  asset,
  bars,
  analysis,
  smc = null,
  tradePlan,
  freshness,
  latestDay,
  timeframe = '1D',
  chartOnly = false,
  indicators = {},
  onToggleIndicator,
  onOpenAutomation,
}) {
  const [expanded, setExpanded] = useState(true);
  const [tab, setTab] = useState('overview');
  const [copiedLine, setCopiedLine] = useState(false);

  const details = useMemo(() => {
    const base = analyzeIndicatorDetails(bars, timeframe);
    return base ? { ...base, pivots: analysis?.levels?.pivots ?? null } : null;
  }, [bars, timeframe, analysis]);

  const hasData = Boolean(analysis && details);
  const current = hasData && freshness === 'recent' && !chartOnly;

  // Build deep-linked URLs carrying current symbol & reference entry/SL across tools
  const riskMarket = ['thai', 'dr', 'us', 'tfex', 'forex'].includes(asset?.id) ? asset.id : 'thai';
  const refEntry = tradePlan?.entry ?? analysis?.levels?.rrPlan?.entry ?? analysis?.price ?? null;
  const refStop = tradePlan?.stopLoss ?? analysis?.levels?.rrPlan?.stop ?? analysis?.support ?? null;
  const refTarget = tradePlan?.tp1 ?? analysis?.levels?.rrPlan?.target ?? analysis?.resistance ?? null;

  const riskParams = new URLSearchParams({ market: riskMarket, symbol: asset?.symbol || '' });
  if (Number.isFinite(refEntry) && refEntry > 0) riskParams.set('entry', Number(refEntry).toFixed(2));
  if (Number.isFinite(refStop) && refStop > 0) riskParams.set('sl', Number(refStop).toFixed(2));
  const originPath = ['thai', 'dr', 'us', 'tfex'].includes(asset?.id) ? `/${asset.id}` : '';
  const riskHref = `/risk?${riskParams.toString()}${originPath ? `&from=${encodeURIComponent(originPath)}` : ''}`;
  const researchHref = `/research?symbol=${encodeURIComponent(asset?.symbol || 'PTT')}${originPath ? `&from=${encodeURIComponent(originPath)}` : ''}`;
  const backtestMarket = ['thai', 'dr', 'us'].includes(asset?.id) ? asset.id : 'thai';
  const backtestHref = `/backtest?market=${backtestMarket}${originPath ? `&from=${encodeURIComponent(originPath)}` : ''}`;

  const overlayItems = [
    { key: 'smc', label: 'SMC (OB / FVG / BOS)', value: smc?.available ? (smc.primarySetup || (smc.trend === 'bullish' ? 'โครงสร้าง Bullish' : 'เฝ้าดูโครงสร้าง')) : '—', desc: 'ปักจุด BOS / CHoCH / Sweep และโซนรับ Order Block / FVG', disabled: !smc?.available },
    { key: 'ema20', label: 'EMA 20', value: hasData ? formatQuotePrice(analysis.ema20, asset) : '—', desc: 'แนวโน้มระยะสั้น' },
    { key: 'ema50', label: 'EMA 50', value: hasData ? formatQuotePrice(analysis.ema50, asset) : '—', desc: 'แนวโน้มระยะกลาง' },
    { key: 'sma20', label: 'SMA 20', value: hasData ? formatQuotePrice(details.sma20, asset) : '—', desc: 'เส้นค่าเฉลี่ย 20 แท่ง' },
    { key: 'levels', label: 'แนวรับ / ต้าน', value: hasData ? `${formatQuotePrice(analysis.support, asset)} / ${formatQuotePrice(analysis.resistance, asset)}` : '—', desc: 'เส้น Pivot + เป้า 2R' },
    { key: 'bollinger', label: 'Bollinger Bands', value: hasData ? `${formatQuotePrice(analysis.bollinger.lower, asset)} – ${formatQuotePrice(analysis.bollinger.upper, asset)}` : '—', desc: 'กรอบความผันผวน 2σ' },
    { key: 'donchian', label: 'Donchian 20', value: hasData ? `${formatQuotePrice(details.donchianLower, asset)} – ${formatQuotePrice(details.donchianUpper, asset)}` : '—', desc: 'กรอบไฮ-โลว์ 20 แท่ง' },
    { key: 'vwap', label: 'VWAP*', value: hasData && analysis.vwapSeries?.length ? formatQuotePrice(analysis.vwapSeries.at(-1)?.value, asset) : '—', desc: 'ต้นทุนเฉลี่ยถ่วงวอลุ่ม', disabled: !analysis?.vwapSeries?.length },
    ...(asset?.id !== 'forex' ? [{ key: 'volume', label: 'Volume', value: hasData ? number(details.volume, 0) : '—', desc: 'แถบปริมาณซื้อขายใต้กราฟ' }] : []),
  ];

  const tabs = [
    { id: 'overview', label: 'ภาพรวม & แนวรับต้าน', icon: Layers },
    { id: 'overlays', label: 'เส้นบนกราฟ (Overlays)', icon: SlidersHorizontal },
    { id: 'plan', label: 'แผน 2R & เชื่อมต่อ', icon: Target },
    { id: 'momentum', label: 'โมเมนตัม & วอลุ่ม', icon: Activity },
  ];

  const rsiValue = hasData ? Math.max(0, Math.min(100, analysis.rsi14)) : 50;
  const rsiNote = !hasData ? 'รอข้อมูล' : analysis.rsi14 >= 70 ? 'โซนตึงตัวสูง (Overbought)' : analysis.rsi14 <= 30 ? 'โซนขายมากเกิน (Oversold)' : 'โซนสมดุล';

  function copyLinePlan() {
    const entryVal = Number.isFinite(refEntry) ? refEntry : analysis?.price;
    const stopVal = Number.isFinite(refStop) ? refStop : (Number.isFinite(entryVal) ? Number((entryVal * 0.95).toFixed(2)) : null);
    const riskUnit = Number.isFinite(entryVal) && Number.isFinite(stopVal) ? Math.max(0.01, entryVal - stopVal) : null;
    const tp1Val = Number.isFinite(refTarget) ? refTarget : (riskUnit ? Number((entryVal + riskUnit * 2).toFixed(2)) : null);
    const tp2Val = riskUnit ? Number((entryVal + riskUnit * 3).toFixed(2)) : null;
    const text = formatProLineTradePlan({
      market: riskMarket,
      symbol: asset?.symbol,
      name: asset?.name,
      price: analysis?.price,
      entry: entryVal,
      stopLoss: stopVal,
      tp1: tp1Val,
      tp2: tp2Val,
      smcTags: smc?.tags || [],
      criteriaPassed: smc?.activeOb
        ? [`โซน OB ${formatQuotePrice(smc.activeOb.bottom, asset)}–${formatQuotePrice(smc.activeOb.top, asset)}`]
        : [],
    });
    navigator.clipboard?.writeText(text);
    setCopiedLine(true);
    setTimeout(() => setCopiedLine(false), 2000);
  }

  return (
    <section className="chart-toolbox tbx-modern" aria-label="เครื่องมือวิเคราะห์กราฟและเชื่อมต่อแผนเทรด">
      <div className="tbx-header">
        <div className="tbx-header-left">
          <span className="tbx-kicker">CONNECTED TOOLBOX · {asset.symbol}</span>
          <h3>เครื่องมือวิเคราะห์กราฟ &amp; เชื่อมต่อแผนเทรด</h3>
          <p>
            {hasData
              ? `คำนวณจากแท่งจริง ${timeframe} ล่าสุด ${latestDay} · กดเปิดเส้นบนกราฟหรือส่งราคาต่อไปคำนวณไม้และ Research ได้ทันที`
              : `เลือกหุ้นหรือรอข้อมูลแท่ง ${timeframe} ของ ${asset.symbol} เพื่อปลดล็อกเครื่องมือครบทุกแท็บ`}
          </p>
        </div>
        <div className="tbx-header-right">
          {hasData && (
            <button
              type="button"
              className="tbx-inline-toggle is-on"
              onClick={copyLinePlan}
              title="คัดลอกแผนเทรดพร้อมกรอบ 2R และ SMC สำหรับส่งกลุ่ม LINE"
            >
              {copiedLine ? '✓ คัดลอกส่ง LINE แล้ว!' : '📲 Copy ส่ง LINE'}
            </button>
          )}
          <span className={`tbx-status-pill ${current ? 'is-live' : hasData ? 'is-hist' : 'is-wait'}`}>
            {current ? '● ข้อมูลล่าสุด' : hasData ? '● ข้อมูลย้อนหลัง' : '○ รอฟีดราคา'}
          </span>
          <button
            type="button"
            className="tbx-collapse-btn"
            aria-expanded={expanded}
            onClick={() => setExpanded(value => !value)}
          >
            {expanded ? <><ChevronUp size={16} /> ย่อแผง</> : <><ChevronDown size={16} /> เปิดแผง</>}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="tbx-content">
          <div className="tbx-tabs" role="tablist" aria-label="สลับหมวดเครื่องมือวิเคราะห์">
            {tabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={`tbx-tab-btn ${tab === item.id ? 'is-active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {tab === 'overview' && (
            <div className="tbx-pane">
              {hasData ? (
                <>
                  <div className="tbx-metric-grid">
                    <MetricCard
                      label="แนวรับสำคัญ (Support)"
                      value={formatQuotePrice(analysis.support, asset)}
                      note={analysis.levels?.period === 'month' ? 'Traditional Pivot เดือนก่อน' : analysis.levels?.period === 'week' ? 'Traditional Pivot สัปดาห์ก่อน' : 'Traditional Pivot วันก่อน'}
                      tone="positive"
                    />
                    <MetricCard
                      label="แนวต้านสำคัญ (Resistance)"
                      value={formatQuotePrice(analysis.resistance, asset)}
                      note="โซนแบ่งทำกำไร / ทดสอบแรงขาย"
                      tone="negative"
                    />
                    <MetricCard
                      label="EMA 20 / EMA 50"
                      value={`${formatQuotePrice(analysis.ema20, asset)} / ${formatQuotePrice(analysis.ema50, asset)}`}
                      note={analysis.price >= analysis.ema20 ? 'ราคายืนเหนือ EMA 20 (แรงซื้อคุม)' : 'ราคาต่ำกว่า EMA 20 (ระวังอ่อนแรง)'}
                      tone={analysis.price >= analysis.ema20 ? 'positive' : 'negative'}
                    />
                    <MetricCard
                      label="RSI (14) · ความแกว่ง ATR"
                      value={`${number(analysis.rsi14, 1)} · ${number(details.atrPercent, 1)}%`}
                      note={rsiNote}
                    />
                  </div>

                  {smc?.available && (
                    <div className="tbx-pivot-panel">
                      <div className="tbx-subhead">
                        <strong>โครงสร้าง Smart Money Concepts (SMC · {smc.trend === 'bullish' ? 'ขาขึ้น' : smc.trend === 'bearish' ? 'ขาลง' : 'ไซด์เวย์'})</strong>
                        <button
                          type="button"
                          className={`tbx-inline-toggle ${indicators.smc ? 'is-on' : ''}`}
                          aria-pressed={Boolean(indicators.smc)}
                          onClick={() => onToggleIndicator?.('smc')}
                        >
                          {indicators.smc ? '✓ แสดงโซน SMC อยู่' : '+ วาดโซน SMC บนกราฟ'}
                        </button>
                      </div>
                      <div className="tbx-pivot-chips">
                        {smc.tags.map(tag => (
                          <div key={tag} className="tbx-pivot-chip is-sup">
                            <span>SETUP</span>
                            <b>{tag}</b>
                          </div>
                        ))}
                        {smc.activeOb && (
                          <div className="tbx-pivot-chip is-sup">
                            <span>BULLISH OB</span>
                            <b>{formatQuotePrice(smc.activeOb.bottom, asset)}–{formatQuotePrice(smc.activeOb.top, asset)}</b>
                          </div>
                        )}
                        {smc.activeFvg && (
                          <div className="tbx-pivot-chip is-piv">
                            <span>BULLISH FVG</span>
                            <b>{formatQuotePrice(smc.activeFvg.bottom, asset)}–{formatQuotePrice(smc.activeFvg.top, asset)}</b>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {details.pivots?.standard && (
                    <div className="tbx-pivot-panel">
                      <div className="tbx-subhead">
                        <strong>ระดับราคา Pivot Points ({analysis.levels?.referenceFrom}–{analysis.levels?.referenceTo})</strong>
                        <button
                          type="button"
                          className={`tbx-inline-toggle ${indicators.levels ? 'is-on' : ''}`}
                          aria-pressed={Boolean(indicators.levels)}
                          onClick={() => onToggleIndicator?.('levels')}
                        >
                          {indicators.levels ? '✓ แสดงบนกราฟอยู่' : '+ วาดเส้นบนกราฟ'}
                        </button>
                      </div>
                      <div className="tbx-pivot-chips">
                        {['s3', 's2', 's1', 'pivot', 'r1', 'r2', 'r3']
                          .filter(key => Number.isFinite(details.pivots.standard[key]))
                          .map(key => (
                            <div key={key} className={`tbx-pivot-chip ${key.startsWith('s') ? 'is-sup' : key.startsWith('r') ? 'is-res' : 'is-piv'}`}>
                              <span>{key === 'pivot' ? 'PIVOT' : key.toUpperCase()}</span>
                              <b>{formatQuotePrice(details.pivots.standard[key], asset)}</b>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="tbx-empty">
                  {bars?.length
                    ? `มีแท่งราคา ${bars.length} แท่ง — ระบบต้องใช้แท่งปิดจริงอย่างน้อย 50 แท่งเพื่อคำนวณ EMA50, Pivot และ RSI`
                    : `ยังไม่มีแท่งราคาจริงสำหรับ ${asset.symbol} ในกรอบเวลา ${timeframe}`}
                </div>
              )}
            </div>
          )}

          {tab === 'overlays' && (
            <div className="tbx-pane">
              <div className="tbx-overlay-grid">
                {overlayItems.map((item) => {
                  const isOn = Boolean(indicators[item.key]);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={!hasData || item.disabled}
                      aria-pressed={isOn}
                      className={`tbx-overlay-card ${isOn ? 'is-on' : ''}`}
                      onClick={() => onToggleIndicator?.(item.key)}
                    >
                      <div className="tbx-overlay-top">
                        <strong>{item.label}</strong>
                        <span className="tbx-switch-badge">{isOn ? 'เปิดบนกราฟ' : 'ปิดอยู่'}</span>
                      </div>
                      <div className="tbx-overlay-val">{item.value}</div>
                      <small>{item.desc}</small>
                    </button>
                  );
                })}
              </div>
              <p className="tbx-hint">กดที่การ์ดใดก็ได้เพื่อเปิดหรือซ่อนเส้นอินดิเคเตอร์บนกราฟจตุรัสด้านบนทันที</p>
            </div>
          )}

          {tab === 'plan' && (
            <div className="tbx-pane">
              <div className="tbx-plan-grid">
                <div className="tbx-plan-summary">
                  <div className="tbx-subhead">
                    <strong>กรอบแผนความเสี่ยง 2R · {asset.symbol}</strong>
                    <span className={`tbx-status-pill ${tradePlan?.tradeAllowed ? 'is-live' : 'is-hist'}`}>
                      {tradePlan?.tradeAllowed ? 'พร้อมวางแผนเข้า' : 'เฝ้าดู / รอยืนยัน'}
                    </span>
                  </div>
                  {hasData ? (
                    <>
                      <div className="tbx-plan-levels">
                        <div>
                          <span>จุดอ้างอิงเข้า (Entry)</span>
                          <strong>{formatQuotePrice(refEntry, asset)}</strong>
                        </div>
                        <div>
                          <span>จุดคัทลอส (Stop Loss)</span>
                          <strong className="negative">{formatQuotePrice(refStop, asset)}</strong>
                        </div>
                        <div>
                          <span>เป้าทำกำไร 2R (Target)</span>
                          <strong className="positive">{formatQuotePrice(refTarget, asset)}</strong>
                        </div>
                      </div>
                      {analysis.events?.length > 0 && (
                        <div className="tbx-events-row">
                          {analysis.events.map(event => (
                            <span key={event.label} className={`tbx-event-tag ${event.tone}`}>{event.label}</span>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="tbx-hint">รอแท่งราคาจริงครบเกณฑ์เพื่อคำนวณระดับ Entry / Stop Loss / Target 2R</p>
                  )}
                </div>

                <div className="tbx-workflow-cards">
                  <Link href={riskHref} className="tbx-link-card is-teal">
                    <Calculator size={20} />
                    <div>
                      <strong>ส่งไปคำนวณจำนวนหุ้น 2R ↗</strong>
                      <small>ดึงราคาเข้า {formatQuotePrice(refEntry, asset)} และจุดคัท {formatQuotePrice(refStop, asset)} ไปคำนวณขนาดไม้ให้อัตโนมัติ</small>
                    </div>
                  </Link>
                  <Link href={researchHref} className="tbx-link-card is-sky">
                    <BookOpen size={20} />
                    <div>
                      <strong>เปิดห้อง Research อัตโนมัติ ({asset.symbol}) ↗</strong>
                      <small>ดูเป้านักวิเคราะห์ IAA, งบพื้นฐาน, ข่าวล่าสุด และบทวิเคราะห์ AI</small>
                    </div>
                  </Link>
                  <Link href={backtestHref} className="tbx-link-card is-amber">
                    <BarChart3 size={20} />
                    <div>
                      <strong>ตรวจสถิติ Backtest กฎ 2R ↗</strong>
                      <small>เช็ก Win Rate, Profit Factor และตารางย้อนหลังทุกไม้เต็มตลาด</small>
                    </div>
                  </Link>
                  <button type="button" className="tbx-link-card is-purple" onClick={onOpenAutomation}>
                    <Radar size={20} />
                    <div>
                      <strong>สแกนหาหุ้นทรงสวยทั้งตลาด ↗</strong>
                      <small>เปิด Multi-Strategy Scanner เปรียบเทียบหุ้นตัวอื่นในกลุ่มเดียวกัน</small>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'momentum' && (
            <div className="tbx-pane">
              {hasData ? (
                <>
                  <div className="tbx-rsi-bar-card">
                    <div className="tbx-subhead">
                      <strong>RSI (14): {number(analysis.rsi14, 1)}</strong>
                      <span>{rsiNote}</span>
                    </div>
                    <div className="tbx-rsi-track">
                      <span className="tbx-rsi-pin" style={{ left: `${rsiValue}%` }} />
                    </div>
                    <div className="tbx-rsi-scale">
                      <span>0 · ขายมากเกิน</span>
                      <span>30</span>
                      <span>50 · สมดุล</span>
                      <span>70</span>
                      <span>100 · ซื้อมากเกิน</span>
                    </div>
                  </div>
                  <div className="tbx-metric-grid">
                    <MetricCard label="MACD Line" value={number(analysis.macd, 3)} note="EMA12 − EMA26" />
                    <MetricCard label="MACD Histogram" value={number(analysis.macdHistogram, 3)} note={`Signal ${number(analysis.macdSignal, 3)}`} tone={analysis.macdHistogram >= 0 ? 'positive' : 'negative'} />
                    <MetricCard label="Stochastic %K / %D" value={`${number(details.stochasticK, 1)} / ${number(details.stochasticD, 1)}`} note="โมเมนตัม 14 แท่ง" />
                    <MetricCard label="ATR (14) ความผันผวน" value={`${formatQuotePrice(details.atr14, asset)} (${number(details.atrPercent, 1)}%)`} note="ระยะเหวี่ยงเฉลี่ยต่อแท่ง" />
                    {asset?.id !== 'forex' && (
                      <>
                        <MetricCard label="Relative Volume (RVOL)" value={details.relativeVolume == null ? '—' : `${number(details.relativeVolume, 2)}×`} note={`ล่าสุด ${number(details.volume, 0)} vs เฉลี่ย ${number(details.volumeAverage20, 0)}`} tone={(details.relativeVolume ?? 0) >= 1.2 ? 'positive' : ''} />
                        <MetricCard label="OBV (สะสมวอลุ่ม)" value={number(details.obv, 0)} note="On-Balance Volume" />
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className="tbx-empty">รอข้อมูลแท่งจริงอย่างน้อย 50 แท่งเพื่อแสดงค่าโมเมนตัมและวอลุ่ม</div>
              )}
            </div>
          )}

          {/* Always-visible Connected Action Bar */}
          <div className="tbx-connect-bar">
            <span className="tbx-connect-label">ไปต่อจาก {asset.symbol}:</span>
            <div className="tbx-connect-actions">
              <Link href={riskHref} className="tbx-quick-link"><Calculator size={15} /> คำนวณไม้ 2R</Link>
              <Link href={researchHref} className="tbx-quick-link"><BookOpen size={15} /> Research {asset.symbol}</Link>
              <Link href={backtestHref} className="tbx-quick-link"><TrendingUp size={15} /> Backtest เต็มตลาด</Link>
              <button type="button" className="tbx-quick-link" onClick={onOpenAutomation}><Radar size={15} /> สแกนทั้งตลาด</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
