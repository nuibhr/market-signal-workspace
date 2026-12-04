'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const STORAGE_KEY = 'nugaom_ref_backup_v1';
const REF_PATTERN = /^[A-Za-z0-9_-]{3,24}$/;
const TTL_MS = 30 * 86400 * 1000;

export function saveReferralCode(rawCode) {
  try {
    const code = String(rawCode ?? '').trim().toUpperCase();
    if (!REF_PATTERN.test(code)) return null;
    const existing = readSavedReferralCode();
    // Keep first-touch code in backup storage unless empty/expired
    if (existing) return existing;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ code, expiresAt: Date.now() + TTL_MS }));
    return code;
  } catch {
    return null;
  }
}

export function readSavedReferralCode() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.code || !REF_PATTERN.test(parsed.code) || !Number.isFinite(parsed.expiresAt) || parsed.expiresAt <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return String(parsed.code).toUpperCase();
  } catch {
    return null;
  }
}

export default function ReferralTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    try {
      const urlRef = searchParams?.get('ref')?.trim() || new URLSearchParams(window.location.search).get('ref')?.trim() || '';
      const activeRef = urlRef && REF_PATTERN.test(urlRef)
        ? (saveReferralCode(urlRef) || urlRef.toUpperCase())
        : readSavedReferralCode();
      if (!activeRef) return;

      // Sync once per browser session for the active code, and re-sync on /account after login
      // so both the HttpOnly cookie and DB member attribution are guaranteed.
      const syncKey = `nugaom_ref_ok_${activeRef}_${pathname === '/account' ? 'acct' : 'site'}`;
      if (sessionStorage.getItem(syncKey)) return;

      fetch('/api/referral', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: activeRef }),
      })
        .then((res) => {
          if (res.ok) {
            try { sessionStorage.setItem(syncKey, '1'); } catch {}
          }
        })
        .catch(() => {});
    } catch {}
  }, [pathname, searchParams]);

  return null;
}
