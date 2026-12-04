'use client';

import { useEffect, useState } from 'react';
import { scanDeskHref } from '../../markets/market-pages.mjs';
import { lineLoginHref } from '../../membership/return-path.mjs';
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
    const url = new URL(window.location.href);
    const marketPage = ['/thai', '/dr', '/us'].includes(url.pathname);
    const connect = marketPage && url.searchParams.get('lineLogin') === '1';
    if (!isLineBrowser(navigator.userAgent, url.search) && !connect) return;
    const callback = isLineBrowser('', url.search);
    const destination = connect ? scanDeskHref(url.pathname.slice(1)) : url.pathname;
    const preview = marketPage || url.pathname === '/';
    // Allow LIFF to resolve its launch URL, but keep browsing a public preview voluntary.
    if ((preview && !connect && !callback) ||
        (url.pathname === '/account' && ['cancelled', 'failed', 'unavailable'].includes(url.searchParams.get('auth')))) return;

    let cancelled = false;
    const accountStatus = status => {
      if (!cancelled) window.location.replace('/account?auth=' + status + '&from=' + encodeURIComponent(destination));
    };
    (async () => {
      try {
        const res = await fetch('/api/auth/line/liff', { cache: 'no-store' });
        if (!res.ok) throw new Error('LINE configuration unavailable');
        const cfg = await res.json();
        if (cancelled) return;
        if (!cfg?.enabled || !cfg.liffId) {
          if (connect) window.location.replace(lineLoginHref(destination));
          return;
        }

        const liff = await loadLiffSdk();
        if (cancelled || !liff) return;
        await liff.init({ liffId: cfg.liffId });
        if (cancelled) return;
        window.__NUGAOM_LIFF__ = liff;
        if (cfg.authenticated) {
          if (connect) window.location.replace(destination);
          return;
        }
        if (preview && !connect) return;
        if (connect && url.searchParams.has('error')) { accountStatus('cancelled'); return; }

        // Cooldown guard prevents reload loops if cookies are blocked.
        let lastTs = 0;
        try { lastTs = Number(window.sessionStorage.getItem(ATTEMPT_KEY) || 0); } catch {}
        if (!connect && Date.now() - lastTs < 15_000) return;

        if (!liff.isLoggedIn()) {
          if (connect && liff.isInClient()) { accountStatus('failed'); return; }
          if (connect || liff.isInClient()) {
            try { window.sessionStorage.setItem(ATTEMPT_KEY, String(Date.now())); } catch {}
            liff.login({ redirectUri: connect ? url.origin + url.pathname + '?lineLogin=1' : url.href });
          }
          return;
        }

        const idToken = typeof liff.getIDToken === 'function' ? liff.getIDToken() : '';
        if (!idToken) { if (connect) accountStatus('failed'); return; }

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
          if (connect) window.location.replace(destination);
          else window.location.reload();
        } else if (!cancelled) {
          if (connect) accountStatus('failed');
          setSigningIn(false);
        }
      } catch {
        if (connect) accountStatus('failed');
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
