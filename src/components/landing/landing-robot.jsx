'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Pause, Play, Radar, RefreshCw, ScanLine, Sparkles, Volume2 } from 'lucide-react';

export const HERO_STOCK_WAVES = [
  [
    { symbol: 'NVDA80', market: 'dr', label: 'US Tech DR', href: '/dr?symbol=NVDA80', logo: '/instrument-logos/dr/NVDA80.png', tone: 'amber', tx: '-175px', peakY: '-290px', endY: '-185px', rot: '-8deg', delay: '0s', staticX: '14%', staticY: '18%' },
    { symbol: 'PTT', market: 'thai', label: 'SET Energy', href: '/thai?symbol=PTT', logo: '/instrument-logos/thai/PTT.png', tone: 'emerald', tx: '170px', peakY: '-270px', endY: '-165px', rot: '7deg', delay: '0.85s', staticX: '84%', staticY: '20%' },
    { symbol: 'AAPL80', market: 'dr', label: 'Apple DR80', href: '/dr?symbol=AAPL80', logo: '/instrument-logos/dr/AAPL80.png', tone: 'cyan', tx: '-55px', peakY: '-330px', endY: '-275px', rot: '-4deg', delay: '1.7s', staticX: '36%', staticY: '8%' },
    { symbol: 'DELTA', market: 'thai', label: 'Electronics', href: '/thai?symbol=DELTA', logo: '/instrument-logos/thai/DELTA.png', tone: 'emerald', tx: '75px', peakY: '-325px', endY: '-268px', rot: '5deg', delay: '2.55s', staticX: '64%', staticY: '9%' },
    { symbol: 'TSLA80', market: 'dr', label: 'EV Global', href: '/dr?symbol=TSLA80', logo: '/instrument-logos/dr/TSLA80.png', tone: 'cyan', tx: '-160px', peakY: '-215px', endY: '-105px', rot: '-9deg', delay: '3.4s', staticX: '10%', staticY: '41%' },
    { symbol: 'ADVANC', market: 'thai', label: 'Telecom', href: '/thai?symbol=ADVANC', logo: '/instrument-logos/thai/ADVANC.png', tone: 'emerald', tx: '165px', peakY: '-205px', endY: '-98px', rot: '8deg', delay: '4.25s', staticX: '88%', staticY: '42%' },
  ],
  [
    { symbol: 'POPMART80', market: 'dr', label: 'China Consumer', href: '/dr?symbol=POPMART80', logo: '/instrument-logos/dr/POPMART80.png', tone: 'amber', tx: '-172px', peakY: '-288px', endY: '-182px', rot: '-7deg', delay: '0s', staticX: '14%', staticY: '18%' },
    { symbol: 'KBANK', market: 'thai', label: 'SET Bank', href: '/thai?symbol=KBANK', logo: '/instrument-logos/thai/KBANK.png', tone: 'emerald', tx: '168px', peakY: '-268px', endY: '-162px', rot: '8deg', delay: '0.85s', staticX: '84%', staticY: '20%' },
    { symbol: 'GOOG80', market: 'dr', label: 'AI Search', href: '/dr?symbol=GOOG80', logo: '/instrument-logos/dr/GOOG80.png', tone: 'cyan', tx: '-50px', peakY: '-328px', endY: '-272px', rot: '-4deg', delay: '1.7s', staticX: '36%', staticY: '8%' },
    { symbol: 'CPALL', market: 'thai', label: 'Commerce', href: '/thai?symbol=CPALL', logo: '/instrument-logos/thai/CPALL.png', tone: 'emerald', tx: '72px', peakY: '-324px', endY: '-265px', rot: '5deg', delay: '2.55s', staticX: '64%', staticY: '9%' },
    { symbol: 'BYDCOM80', market: 'dr', label: 'China EV', href: '/dr?symbol=BYDCOM80', logo: '/instrument-logos/dr/BYDCOM80.png', tone: 'amber', tx: '-156px', peakY: '-212px', endY: '-102px', rot: '-8deg', delay: '3.4s', staticX: '10%', staticY: '41%' },
    { symbol: 'MSFT80', market: 'dr', label: 'Cloud AI', href: '/dr?symbol=MSFT80', logo: '/instrument-logos/dr/MSFT80.png', tone: 'cyan', tx: '162px', peakY: '-202px', endY: '-96px', rot: '7deg', delay: '4.25s', staticX: '88%', staticY: '42%' },
  ],
];

function NugaomHeroCharacter({ burst }) {
  return (
    <svg
      className={`ng-nugaom-svg${burst ? ' is-bursting' : ''}`}
      viewBox="0 0 360 360"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="ngSkinGrad" cx="50%" cy="38%" r="60%">
          <stop offset="0%" stopColor="#ffe1cc" />
          <stop offset="100%" stopColor="#f5be9f" />
        </radialGradient>
        <linearGradient id="ngHairGrad" x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor="#774f3d" />
          <stop offset="100%" stopColor="#462b21" />
        </linearGradient>
        <linearGradient id="ngSuitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#124e5b" />
          <stop offset="55%" stopColor="#0f2f40" />
          <stop offset="100%" stopColor="#091d2c" />
        </linearGradient>
        <linearGradient id="ngBagGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e3a52" />
          <stop offset="55%" stopColor="#0f2536" />
          <stop offset="100%" stopColor="#081726" />
        </linearGradient>
        <linearGradient id="ngBagGlow" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.9" />
          <stop offset="55%" stopColor="#72dfb3" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#f2be62" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Floor reflection */}
      <ellipse cx="176" cy="336" rx="108" ry="15" fill="#04151f" opacity="0.72" />
      <ellipse cx="176" cy="336" rx="84" ry="8" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.5" />

      {/* Main animated boy + stock bag */}
      <g className="ng-boy-body">
        {/* Legs & shoes */}
        <path d="M138 282 L131 324 L161 324 L166 286" fill="#0f2438" stroke="#081421" strokeWidth="3" strokeLinejoin="round" />
        <path d="M180 286 L186 324 L216 324 L208 282" fill="#0f2438" stroke="#081421" strokeWidth="3" strokeLinejoin="round" />
        <rect x="123" y="317" width="40" height="14" rx="7" fill="#1e293b" stroke="#38bdf8" strokeOpacity="0.3" strokeWidth="1.5" />
        <rect x="184" y="317" width="40" height="14" rx="7" fill="#1e293b" stroke="#38bdf8" strokeOpacity="0.3" strokeWidth="1.5" />

        {/* Smart jacket torso */}
        <path
          d="M116 204 C136 184 210 184 230 204 L222 292 C192 298 154 298 124 292 Z"
          fill="url(#ngSuitGrad)"
          stroke="#22d3ee"
          strokeOpacity="0.28"
          strokeWidth="2"
        />
        {/* Crisp white V shirt & gold tie */}
        <path d="M150 194 L173 242 L196 194 Z" fill="#f1f5f9" />
        <path d="M167 204 L179 204 L176 238 L173 246 L170 238 Z" fill="#f2be62" stroke="#c68a28" strokeWidth="1" />
        {/* Lapel pin */}
        <circle cx="144" cy="224" r="9" fill="#082f49" stroke="#72dfb3" strokeWidth="1.8" />
        <text x="144" y="227.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#72dfb3" fontFamily="monospace">N</text>

        {/* Crossbody bag strap */}
        <path d="M132 198 C162 222 198 238 228 242" stroke="#f2be62" strokeWidth="7" strokeLinecap="round" opacity="0.92" />

        {/* Throwing Right Arm (left side of viewport, swinging upward!) */}
        <g className="ng-boy-throw-arm">
          <path d="M122 212 C94 202 78 176 88 150" stroke="#124e5b" strokeWidth="22" strokeLinecap="round" />
          <path d="M122 212 C94 202 78 176 88 150" stroke="#38bdf8" strokeOpacity="0.25" strokeWidth="22" strokeLinecap="round" />
          <circle cx="88" cy="144" r="14" fill="url(#ngSkinGrad)" stroke="#d89272" strokeWidth="2" />
          {/* Spark coin in throwing hand */}
          <circle cx="88" cy="126" r="11" fill="#0f172a" stroke="#72dfb3" strokeWidth="2" />
          <path d="M84 128 L88 120 L92 128" stroke="#72dfb3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Head & Ears */}
        <circle cx="107" cy="133" r="15" fill="#f6c2a4" stroke="#d19375" strokeWidth="2" />
        <circle cx="241" cy="133" r="15" fill="#f6c2a4" stroke="#d19375" strokeWidth="2" />
        <path
          d="M110 100 C110 52 238 52 238 100 L238 142 C238 192 110 192 110 142 Z"
          fill="url(#ngSkinGrad)"
          stroke="#d19375"
          strokeWidth="2.2"
        />

        {/* Hair with playful tufts */}
        <path
          d="M104 114 C94 58 142 30 179 40 C226 32 256 68 240 116 C220 96 205 78 198 66 C186 98 144 106 104 114 Z"
          fill="url(#ngHairGrad)"
          stroke="#352018"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M128 50 Q146 32 174 37" stroke="#8f634f" strokeWidth="6" strokeLinecap="round" opacity="0.65" />
        <path d="M115 58 Q96 42 86 48 M124 52 Q112 32 100 35" stroke="#5c3d2e" strokeWidth="5" strokeLinecap="round" />

        {/* Blush + happy mouth */}
        <ellipse cx="131" cy="154" rx="12" ry="6" fill="#f48d7e" opacity="0.58" />
        <ellipse cx="217" cy="154" rx="12" ry="6" fill="#f48d7e" opacity="0.58" />
        <path d="M161 159 Q174 172 187 159" stroke="#a65246" strokeWidth="3.5" strokeLinecap="round" />

        {/* Animated Eyes + Round Glasses */}
        <g className="ng-boy-eyes">
          <ellipse cx="145" cy="129" rx="11" ry="14" fill="#231c1e" />
          <ellipse cx="203" cy="129" rx="11" ry="14" fill="#231c1e" />
          <circle cx="149" cy="123" r="4" fill="#ffffff" />
          <circle cx="207" cy="123" r="4" fill="#ffffff" />
          <circle cx="142" cy="133" r="2" fill="#ffffff" opacity="0.7" />
          <circle cx="200" cy="133" r="2" fill="#ffffff" opacity="0.7" />
        </g>
        <circle cx="144" cy="129" r="27" stroke="#0f172a" strokeWidth="5.5" fill="rgba(56, 189, 248, 0.08)" />
        <circle cx="204" cy="129" r="27" stroke="#0f172a" strokeWidth="5.5" fill="rgba(56, 189, 248, 0.08)" />
        <path d="M171 127 Q174 123 177 127" stroke="#0f172a" strokeWidth="5.5" strokeLinecap="round" />
        <path d="M117 123 L107 120 M231 123 L241 120" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M126 114 Q134 107 142 110" stroke="#bae6fd" strokeWidth="2.5" strokeLinecap="round" opacity="0.65" />
        <path d="M186 114 Q194 107 202 110" stroke="#bae6fd" strokeWidth="2.5" strokeLinecap="round" opacity="0.65" />

        {/* Left Arm holding open the Nugaom Stock Bag */}
        <path d="M222 214 C244 222 248 242 232 252" stroke="#124e5b" strokeWidth="20" strokeLinecap="round" />
        <circle cx="228" cy="252" r="12" fill="url(#ngSkinGrad)" stroke="#d89272" strokeWidth="1.8" />

        {/* Glowing Open Stock Bag (กระเป๋าหุ้นน้องนักออม) */}
        <g className="ng-stock-bag">
          {/* Upward beam emerging from inside bag */}
          <path d="M192 226 L160 120 L292 120 L264 226 Z" fill="url(#ngBagGlow)" opacity="0.55" />
          {/* Bag back lip */}
          <ellipse cx="228" cy="226" rx="44" ry="15" fill="#082f49" stroke="#72dfb3" strokeWidth="2.5" />
          {/* Peeking candle & coin tips inside the bag */}
          <rect x="206" y="210" width="9" height="20" rx="3" fill="#22c55e" />
          <rect x="220" y="203" width="9" height="26" rx="3" fill="#38bdf8" />
          <rect x="234" y="207" width="9" height="22" rx="3" fill="#f2be62" />
          {/* Bag body */}
          <path
            d="M184 226 C180 264 190 296 228 296 C266 296 276 264 272 226 C250 236 206 236 184 226 Z"
            fill="url(#ngBagGrad)"
            stroke="#38bdf8"
            strokeWidth="2.5"
          />
          {/* Gold clasp & badge on bag */}
          <rect x="200" y="246" width="56" height="26" rx="9" fill="#0f172a" stroke="#f2be62" strokeWidth="1.8" />
          <text x="228" y="262.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#72dfb3" fontFamily="monospace">STOCK BAG</text>
        </g>
      </g>
    </svg>
  );
}

export default function LandingRobot() {
  const [animating, setAnimating] = useState(true);
  const [waveIndex, setWaveIndex] = useState(0);
  const [burstCount, setBurstCount] = useState(0);

  useEffect(() => {
    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const saveData = typeof navigator !== 'undefined' && navigator.connection?.saveData;
    if (prefersReduced || saveData) setAnimating(false);
  }, []);

  const stocks = HERO_STOCK_WAVES[waveIndex % HERO_STOCK_WAVES.length];

  function triggerTossWave() {
    setAnimating(true);
    setWaveIndex((idx) => (idx + 1) % HERO_STOCK_WAVES.length);
    setBurstCount((c) => c + 1);
  }

  return (
    <section className="ng-robot-hero" aria-labelledby="robot-hero-title">
      {animating && (
        <video
          src="/media/motion/hero-fintech-motion.mp4"
          poster="/media/motion/hero-fintech-poster.webp"
          autoPlay
          muted
          loop
          playsInline
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.42,
            pointerEvents: 'none',
            zIndex: -2,
          }}
        />
      )}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(7,12,20,0.92) 0%, rgba(7,12,20,0.42) 22%, rgba(7,12,20,0.46) 78%, rgba(7,12,20,0.96) 100%)',
          pointerEvents: 'none',
          zIndex: -2,
        }}
      />
      <div className="ng-robot-grid" aria-hidden="true" />
      <div className="ng-robot-copy">
        <span className="ng-robot-eyebrow"><span /> NUGAOM AI PICK · INTELLIGENT MARKET RADAR</span>
        <h1 id="robot-hero-title">มองตลาด<br />ให้<span>เห็นจังหวะ</span></h1>
        <p>
          พบกับน้องหนุ่มนักออม ผู้ช่วยสแกนหุ้นไทย DR TFEX และหุ้นสหรัฐฯ<br className="ng-desktop-break" />
          เชื่อมต่อพอร์ตพันธมิตร ติดตามสัญญาณสด และทบทวนทุกการตัดสินใจ<br className="ng-desktop-break" />
          ในพื้นที่บัญชาการระดับโลกของคุณ
        </p>
        <div className="ng-robot-actions">
          <Link href="/thai" className="ng-robot-primary">เปิดกระดานหุ้นไทย <ArrowUpRight size={20} /></Link>
          <Link href="/account" className="ng-robot-secondary-btn">เริ่มต้นด้วย LINE <span>↗</span></Link>
          <a href="#official-channels" className="ng-robot-secondary">ช่องทางติดต่อ &amp; โซเชียล <span>↓</span></a>
        </div>
        <div className="ng-robot-market-links" aria-label="ตลาดหลักและพื้นที่สมาชิก">
          <Link href="/thai" className="is-featured market-pill-thai">
            <span className="pill-dot" />
            🇹🇭 หุ้นไทย
            <em>ยอดนิยม</em>
          </Link>
          <Link href="/dr" className="is-featured market-pill-dr">
            <span className="pill-dot" />
            🌐 DR หุ้นโลก
            <em>GLOBAL</em>
          </Link>
          <Link href="/tfex">📈 TFEX</Link>
          <Link href="/us">🇺🇸 หุ้นสหรัฐฯ &amp; ETFs</Link>
        </div>
        <div className="ng-robot-caption">
          <ScanLine size={15} />
          <span>สแกนตามเงื่อนไขจริง · เชื่อมพอร์ต บล.พาย &amp; ทรีนีตี้ · คุณเป็นผู้ตัดสินใจ</span>
        </div>
      </div>

      <div className={`ng-robot-visual ng-nugaom-stage${animating ? ' is-tossing' : ' is-static'}`}>
        <div className="ng-robot-aura" aria-hidden="true" />
        <div className="ng-robot-id">
          <span>N / 01</span>
          <small>NUGAOM STOCK BAG</small>
        </div>

        {/* Holographic base orbit + tossed real stock logo fountain */}
        <div className="ng-nugaom-scene" role="region" aria-label="มาสคอตน้องหนุ่มนักออมกำลังโยนโลโก้หุ้นออกจากกระเป๋า">
          <div className="ng-nugaom-orbit" aria-hidden="true" />
          <div className="ng-nugaom-orbit ng-nugaom-orbit-two" aria-hidden="true" />

          {/* Tossed Stock Logo Tokens (sourced from live public catalog PNGs) */}
          <div key={`wave-${waveIndex}-${burstCount}`} className="ng-toss-fountain">
            {stocks.map((item) => (
              <Link
                key={item.symbol}
                href={item.href}
                className={`ng-tossed-chip is-${item.tone}`}
                title={`คลิกเปิดกราฟ ${item.symbol} (${item.label})`}
                style={{
                  '--tx': item.tx,
                  '--peak-y': item.peakY,
                  '--end-y': item.endY,
                  '--rot': item.rot,
                  '--delay': item.delay,
                  '--static-x': item.staticX,
                  '--static-y': item.staticY,
                }}
              >
                <span className="ng-tossed-logo">
                  <img src={item.logo} alt={`โลโก้หุ้น ${item.symbol}`} width="28" height="28" />
                </span>
                <span className="ng-tossed-meta">
                  <b>{item.symbol}</b>
                  <small>{item.label}</small>
                </span>
              </Link>
            ))}
          </div>

          <NugaomHeroCharacter burst={burstCount > 0} />
        </div>

        <div className="ng-robot-hud ng-robot-hud-top" aria-hidden="true">
          <Radar size={16} />
          <span>STOCK BAG RADAR<small>เทหุ้นไทย · DR · US ออกสแกน</small></span>
          <i />
        </div>
        <div className="ng-robot-hud ng-robot-hud-bottom">
          <Volume2 size={18} />
          <span>น้องหนุ่มนักออม AI<small>คลิกโลโก้หุ้นเพื่อเปิดกราฟ</small></span>
        </div>

        <div className="ng-robot-visual-foot">
          <span><Sparkles size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />NUGAOM BAG · กดเปลี่ยนชุดหุ้นได้</span>
          <div className="ng-nugaom-foot-actions">
            <button type="button" onClick={triggerTossWave}>
              <RefreshCw size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
              โยนหุ้นชุดถัดไป
            </button>
            <button
              type="button"
              aria-pressed={animating}
              onClick={() => setAnimating((v) => !v)}
            >
              {animating ? <><Pause size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />พักการโยน</> : <><Play size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />โยนต่อ</>}
            </button>
          </div>
        </div>
      </div>

      <a href="#discover" className="ng-robot-scroll">EXPLORE THE MARKETS <span>↓</span></a>
    </section>
  );
}
