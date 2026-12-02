'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';

const LINE_OA_URL = 'https://lin.ee/u9fWJwK';
const LINE_OA_HANDLE = '@noomnugaom';

export default function FloatingLineOa() {
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);

  if (hidden || pathname?.startsWith('/admin') || pathname?.startsWith('/team') || pathname?.startsWith('/research')) {
    return null;
  }

  return (
    <div
      data-floating-line-oa
      style={{
        position: 'fixed',
        right: '14px',
        bottom: '84px',
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
      }}
    >
      <a
        href={LINE_OA_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`ทักแชท LINE OA ${LINE_OA_HANDLE}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '10px 15px',
          borderRadius: '999px',
          background: 'linear-gradient(135deg, #06C755 0%, #059669 100%)',
          color: '#ffffff',
          fontWeight: 800,
          fontSize: '13px',
          textDecoration: 'none',
          boxShadow: '0 10px 26px rgba(6, 199, 85, 0.38), inset 0 1px 0 rgba(255,255,255,0.28)',
          border: '1px solid rgba(167, 243, 208, 0.45)',
          whiteSpace: 'nowrap',
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2C6.48 2 2 5.79 2 10.47c0 4.19 3.62 7.69 8.51 8.35.33.07.78.22.89.5.1.26.07.66.03.92l-.14.86c-.04.26-.2 1.02.9.56 1.1-.47 5.93-3.49 8.09-5.98 1.5-1.64 1.72-3.32 1.72-5.21C22 5.79 17.52 2 12 2zm-3.6 11.2H6.1a.6.6 0 0 1-.6-.6V8.4a.6.6 0 0 1 1.2 0v3.6h1.7a.6.6 0 0 1 0 1.2zm2.2-.6a.6.6 0 0 1-1.2 0V8.4a.6.6 0 0 1 1.2 0v4.2zm4.8 0a.6.6 0 0 1-.42.57.58.58 0 0 1-.65-.22l-2.13-2.9v2.55a.6.6 0 0 1-1.2 0V8.4a.6.6 0 0 1 1.07-.37l2.13 2.9V8.4a.6.6 0 0 1 1.2 0v4.2zm3.5-3a.6.6 0 0 1 0 1.2h-1.6v1.2h1.6a.6.6 0 0 1 0 1.2h-2.2a.6.6 0 0 1-.6-.6V8.4a.6.6 0 0 1 .6-.6h2.2a.6.6 0 0 1 0 1.2h-1.6v.6h1.6z" />
        </svg>
        <span>LINE {LINE_OA_HANDLE}</span>
      </a>
      <button
        type="button"
        onClick={() => setHidden(true)}
        aria-label="ซ่อนปุ่มแชท LINE ชั่วคราว"
        title="ซ่อนปุ่มแชท LINE ชั่วคราว"
        style={{
          width: '26px',
          height: '26px',
          borderRadius: '50%',
          border: '1px solid rgba(148, 163, 184, 0.35)',
          background: 'rgba(15, 23, 42, 0.85)',
          color: '#cbd5e1',
          fontSize: '13px',
          fontWeight: 700,
          cursor: 'pointer',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        ×
      </button>
    </div>
  );
}
