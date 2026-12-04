'use client';

import React from 'react';

const PALETTES = {
  home: ['#64748b', '#94a3b8', 'rgba(148, 163, 184, 0.25)'],
  thai: ['#10b981', '#34d399', 'rgba(52, 211, 153, 0.35)'],
  dr: ['#f59e0b', '#fbbf24', 'rgba(251, 191, 36, 0.35)'],
  tfex: ['#f97316', '#fb923c', 'rgba(251, 146, 60, 0.35)'],
  us: ['#0284c7', '#38bdf8', 'rgba(56, 189, 248, 0.38)'],
  research: ['#0ea5e9', '#67e8f9', 'rgba(103, 232, 249, 0.35)'],
  'open-account': ['#9333ea', '#c084fc', 'rgba(192, 132, 252, 0.35)'],
  'pro-suite': ['#2563eb', '#60a5fa', 'rgba(96, 165, 250, 0.35)'],
  community: ['#db2777', '#f472b6', 'rgba(244, 114, 182, 0.35)'],
  radar: ['#0ea5e9', '#22d3ee', 'rgba(34, 211, 238, 0.38)'],
  heatmap: ['#ef4444', '#10b981', 'rgba(16, 185, 129, 0.35)'],
  smartmoney: ['#6366f1', '#38bdf8', 'rgba(99, 102, 241, 0.38)'],
  compare: ['#8b5cf6', '#f59e0b', 'rgba(139, 92, 246, 0.38)'],
  screener: ['#14b8a6', '#38bdf8', 'rgba(20, 184, 166, 0.36)'],
  sizing: ['#10b981', '#06b6d4', 'rgba(16, 185, 129, 0.38)'],
  weekly: ['#ec4899', '#f59e0b', 'rgba(236, 72, 153, 0.36)'],
  chart: ['#38bdf8', '#a855f7', 'rgba(56, 189, 248, 0.38)'],
  dividend: ['#059669', '#fbbf24', 'rgba(16, 185, 129, 0.36)'],
  bridge: ['#f59e0b', '#38bdf8', 'rgba(245, 158, 11, 0.38)'],
  results: ['#22c55e', '#38bdf8', 'rgba(34, 197, 94, 0.38)'],
  decision: ['#f59e0b', '#fb7185', 'rgba(245, 158, 11, 0.36)'],
};

export function NavEmblem({ kind = 'radar', size = 28 }) {
  const [c1, c2, glow] = PALETTES[kind] || PALETTES.radar;
  const uid = `emblem-${kind}-${size}`;

  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${Math.round(size * 0.32)}px`,
        background: `linear-gradient(145deg, ${c1}38 0%, ${c2}1c 55%, rgba(15, 23, 42, 0.88) 100%)`,
        boxShadow: `0 6px 14px -4px ${glow}, inset 0 1px 1px rgba(255, 255, 255, 0.28), inset 0 -2px 4px rgba(2, 6, 23, 0.55)`,
        flexShrink: 0,
        position: 'relative',
      }}
    >
      <svg width={Math.round(size * 0.64)} height={Math.round(size * 0.64)} viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient id={uid} x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={c2} />
            <stop offset="100%" stopColor={c1} />
          </linearGradient>
        </defs>

        {kind === 'home' && (
          <>
            <path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5h-4.5v-6h-6v6H4.5A1.5 1.5 0 0 1 3 20v-9.5Z" fill={`url(#${uid})`} fillOpacity="0.9" />
            <rect x="9.5" y="15" width="5" height="6.5" rx="1" fill="#e2e8f0" fillOpacity="0.85" />
          </>
        )}

        {(kind === 'thai' || kind === 'chart') && (
          <>
            <rect x="4" y="9" width="3.5" height="9" rx="1.2" fill="#fb7185" />
            <path d="M5.75 6v3M5.75 18v3" stroke="#fb7185" strokeWidth="1.8" strokeLinecap="round" />
            <rect x="10.25" y="5" width="3.5" height="11" rx="1.2" fill={`url(#${uid})`} />
            <path d="M12 2.5v2.5M12 16v3.5" stroke={c2} strokeWidth="1.8" strokeLinecap="round" />
            <rect x="16.5" y="7" width="3.5" height="8" rx="1.2" fill="#34d399" />
            <path d="M18.25 4v3M18.25 15v3.5" stroke="#34d399" strokeWidth="1.8" strokeLinecap="round" />
          </>
        )}

        {(kind === 'dr' || kind === 'bridge') && (
          <>
            <circle cx="12" cy="12" r="8.5" stroke={`url(#${uid})`} strokeWidth="1.8" fill={`${c1}22`} />
            <ellipse cx="12" cy="12" rx="4.2" ry="8.5" stroke={c2} strokeWidth="1.4" />
            <path d="M4 9.5h16M4 14.5h16" stroke={c2} strokeWidth="1.3" strokeOpacity="0.8" />
            <circle cx="17.5" cy="6.5" r="2.6" fill="#38bdf8" />
          </>
        )}

        {kind === 'tfex' && (
          <>
            <path d="M12 3l8 4.5-8 4.5-8-4.5L12 3Z" fill={`url(#${uid})`} />
            <path d="M4 12l8 4.5 8-4.5" stroke={c2} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 16.5l8 4.5 8-4.5" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {(kind === 'us' || kind === 'screener') && (
          <>
            <rect x="3.5" y="13.5" width="3.8" height="7" rx="1.3" fill={c1} fillOpacity="0.7" />
            <rect x="10" y="9" width="3.8" height="11.5" rx="1.3" fill={`url(#${uid})`} />
            <rect x="16.5" y="4.5" width="3.8" height="16" rx="1.3" fill="#34d399" />
            <path d="M4 9.5L11 4.5l4.2 3.2L20.5 3" stroke="#fef08a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {kind === 'research' && (
          <>
            <circle cx="10.5" cy="10.5" r="6.5" fill={`${c1}28`} stroke={`url(#${uid})`} strokeWidth="2" />
            <path d="M15.5 15.5L20.5 20.5" stroke={c2} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M10.5 7.2l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" fill="#fde047" />
          </>
        )}

        {(kind === 'open-account' || kind === 'decision') && (
          <>
            <path d="M12 2.5l7.5 3.2v5.8c0 5-3.2 8.7-7.5 10-4.3-1.3-7.5-5-7.5-10V5.7L12 2.5Z" fill={`url(#${uid})`} fillOpacity="0.88" />
            <path d="M8.8 12.2l2.2 2.2 4.4-4.6" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {kind === 'pro-suite' && (
          <>
            <path d="M12 2.8l7.5 6.8L12 21.2 4.5 9.6 12 2.8Z" fill={`url(#${uid})`} />
            <path d="M4.5 9.6h15M12 2.8l-3 6.8L12 21.2l3-11.6-3-6.8Z" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
          </>
        )}

        {kind === 'community' && (
          <>
            <circle cx="9" cy="8.5" r="3.4" fill={`url(#${uid})`} />
            <circle cx="16.2" cy="9.5" r="2.6" fill="#38bdf8" />
            <path d="M3.5 19.2c.4-3.3 2.7-5.2 5.5-5.2s5.1 1.9 5.5 5.2" fill={`url(#${uid})`} fillOpacity="0.9" />
            <path d="M14.8 18.8c.2-2.2 1.7-3.5 3.6-3.5 1.1 0 2.1.5 2.7 1.4" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
          </>
        )}

        {kind === 'radar' && (
          <>
            <circle cx="12" cy="12" r="8.5" stroke={`url(#${uid})`} strokeWidth="1.8" fill={`${c1}20`} />
            <circle cx="12" cy="12" r="4.5" stroke={c2} strokeWidth="1.4" strokeOpacity="0.7" />
            <path d="M12 12l5.8-4.8" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
            <circle cx="12" cy="12" r="2" fill="#34d399" />
          </>
        )}

        {kind === 'heatmap' && (
          <>
            <rect x="3" y="3" width="8.2" height="10.5" rx="2.2" fill="#10b981" />
            <rect x="12.8" y="3" width="8.2" height="6.8" rx="2.2" fill="#f43f5e" />
            <rect x="3" y="15.2" width="8.2" height="5.8" rx="2" fill="#38bdf8" />
            <rect x="12.8" y="11.5" width="8.2" height="9.5" rx="2.2" fill="#f59e0b" />
          </>
        )}

        {kind === 'smartmoney' && (
          <>
            <path d="M3.5 8.5L12 3.5l8.5 5H3.5Z" fill={`url(#${uid})`} />
            <rect x="5" y="10.5" width="2.6" height="7" rx="0.8" fill="#e2e8f0" />
            <rect x="10.7" y="10.5" width="2.6" height="7" rx="0.8" fill={c2} />
            <rect x="16.4" y="10.5" width="2.6" height="7" rx="0.8" fill="#34d399" />
            <rect x="3.5" y="18.8" width="17" height="2.2" rx="1.1" fill={`url(#${uid})`} />
          </>
        )}

        {kind === 'compare' && (
          <>
            <rect x="3" y="5" width="7.8" height="14" rx="2.4" fill="#38bdf8" fillOpacity="0.9" />
            <rect x="13.2" y="5" width="7.8" height="14" rx="2.4" fill="#a855f7" fillOpacity="0.9" />
            <circle cx="12" cy="12" r="4" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" />
            <path d="M10.5 12h3M12 10.5v3" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
          </>
        )}

        {kind === 'sizing' && (
          <>
            <circle cx="12" cy="12" r="8.5" fill={`url(#${uid})`} fillOpacity="0.25" stroke={`url(#${uid})`} strokeWidth="1.8" />
            <path d="M12 7v10M14.5 9.2c0-1.1-1.1-1.7-2.5-1.7s-2.5.6-2.5 1.7c0 2.2 5 1.4 5 3.9 0 1.2-1.1 1.9-2.5 1.9s-2.5-.7-2.5-1.9" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" />
          </>
        )}

        {kind === 'weekly' && (
          <>
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" fill={`${c1}2e`} stroke={`url(#${uid})`} strokeWidth="1.8" />
            <path d="M3.5 9.8h17M8 3v3.5M16 3v3.5" stroke={c2} strokeWidth="1.8" strokeLinecap="round" />
            <path d="M8.5 14.5l2.2 2.2 4.8-4.5" stroke="#34d399" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {kind === 'dividend' && (
          <>
            <ellipse cx="12" cy="7.5" rx="7" ry="3" fill="#fbbf24" />
            <path d="M5 7.5v4.5c0 1.7 3.1 3 7 3s7-1.3 7-3V7.5" fill="#10b981" fillOpacity="0.7" stroke="#34d399" strokeWidth="1.4" />
            <path d="M5 12v4.5c0 1.7 3.1 3 7 3s7-1.3 7-3V12" fill="#059669" fillOpacity="0.8" stroke="#6ee7b7" strokeWidth="1.4" />
          </>
        )}

        {kind === 'results' && (
          <>
            <rect x="4" y="3.5" width="16" height="17" rx="3" fill={`${c1}28`} stroke={`url(#${uid})`} strokeWidth="1.8" />
            <path d="M8 14.5l2.5-3.2 2.6 2 3.4-4.8" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="16.5" cy="8.5" r="1.6" fill="#fde047" />
          </>
        )}
      </svg>
    </span>
  );
}
