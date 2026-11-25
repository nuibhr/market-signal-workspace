'use client';

import { useEffect, useState } from 'react';
import { isLineBrowser } from '../../membership/liff-client.mjs';
import { readSavedReferralCode, saveReferralCode } from './referral-tracker.jsx';

const LIFF_SDK_URL = 'https://static.line-scdn.net/liff/edge/2/sdk.js';
const ATTEMPT_KEY = 'nugaom_liff_auth_ts';

function loadLiffSdk() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.liff) return Promise.resolve(window.liff);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${LIFF_SDK_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.liff), { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = LIFF_SDK_URL;
    script.async = true;
    script.onload = () => resolve(window.liff);
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

export default function LiffBridge() {
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!isLineBrowser(navigator.userAgent, window.location.search)) return undefined;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/line/liff', { cache: 'no-store' });
        if (!res.ok) return;
        const cfg = await res.json();
        if (cancelled || !cfg?.enabled || !cfg?.liffId) return;

        const liff = await loadLiffSdk();
        if (cancelled || !liff) return;

        await liff.init({ liffId: cfg.liffId });
        if (cancelled) return;
        window.__NUGAOM_LIFF__ = liff;

        if (cfg.authenticated) return;

        // Cooldown guard prevents reload loops if cookies are blocked.
        let lastTs = 0;
        try { lastTs = Number(window.sessionStorage.getItem(ATTEMPT_KEY) || 0); } catch {}
        if (Date.now() - lastTs < 15_000) return;

        if (!liff.isLoggedIn()) {
          if (liff.isInClient()) {
            try { window.sessionStorage.setItem(ATTEMPT_KEY, String(Date.now())); } catch {}
            liff.login({ redirectUri: window.location.href });
          }
          return;
        }

        const idToken = typeof liff.getIDToken === 'function' ? liff.getIDToken() : '';
        if (!idToken) return;

        const urlRef = new URLSearchParams(window.location.search).get('ref')?.trim();
        const refCode = (urlRef ? saveReferralCode(urlRef) : null) || readSavedReferralCode() || undefined;

        setSigningIn(true);
        try { window.sessionStorage.setItem(ATTEMPT_KEY, String(Date.now())); } catch {}
        const authRes = await fetch('/api/auth/line/liff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken, ...(refCode ? { refCode } : {}) }),
        });
        if (!cancelled && authRes.ok) {
          window.location.reload();
        } else if (!cancelled) {
          setSigningIn(false);
        }
      } catch {
        if (!cancelled) setSigningIn(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!signingIn) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 12,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        padding: '8px 16px',
        borderRadius: 999,
        background: 'rgba(15, 23, 42, 0.94)',
        border: '1px solid rgba(34, 197, 94, 0.45)',
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: 600,
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
        whiteSpace: 'nowrap',
      }}
    >
      กำลังเข้าสู่ระบบ LINE อัตโนมัติ…
    </div>
  );
}
