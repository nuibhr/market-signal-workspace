'use client';
import { readApiJson } from '../../security/api-response.mjs';
import { useEffect, useRef, useState } from 'react';

export function useDeskResource(url, { interval = 180000, enabled = true, timeoutMs = 14000 } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const lastUrlRef = useRef(url);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let timer = null;
    let wakeTimer = null;
    let activeController = null;

    // Only clear stale data when switching to a brand-new URL — NEVER wipe visible data on background refresh/wake!
    if (lastUrlRef.current !== url) {
      lastUrlRef.current = url;
      setData(null);
      setError('');
    }

    async function load() {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        timer = setTimeout(load, interval);
        return;
      }
      if (activeController) {
        try { activeController.abort(); } catch {}
      }
      const reqController = new AbortController();
      activeController = reqController;
      setBusy(true);
      try {
        const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function'
          ? AbortSignal.any([reqController.signal, AbortSignal.timeout(timeoutMs)])
          : reqController.signal;
        const r = await fetch(url, { cache: 'no-store', signal });
        const d = await readApiJson(r);
        if (!r.ok) throw Error(d.code || d.error || 'SOURCE_UNAVAILABLE');
        if (!stopped && activeController === reqController) {
          setData(d);
          setError('');
        }
      } catch (e) {
        if (!stopped && activeController === reqController && e.name !== 'AbortError') {
          setError(e.name === 'TimeoutError' ? 'การเชื่อมต่อช้า กำลังดึงข้อมูลใหม่…' : e.message);
        }
      } finally {
        if (!stopped && activeController === reqController) {
          activeController = null;
          setBusy(false);
          timer = setTimeout(load, interval);
        }
      }
    }

    const onWake = () => {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      clearTimeout(wakeTimer);
      // Abort any stale pre-sleep request stuck on a dead TCP socket, then cleanly refetch after OS network reconnects
      if (activeController) {
        try { activeController.abort(); } catch {}
        activeController = null;
        setBusy(false);
      }
      wakeTimer = setTimeout(load, 400);
    };

    const debounce = setTimeout(load, 180);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onWake);
    if (typeof window !== 'undefined') window.addEventListener('online', onWake);

    return () => {
      stopped = true;
      if (activeController) {
        try { activeController.abort(); } catch {}
      }
      clearTimeout(debounce);
      clearTimeout(timer);
      clearTimeout(wakeTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onWake);
      if (typeof window !== 'undefined') window.removeEventListener('online', onWake);
    };
  }, [url, enabled, interval, timeoutMs, revision]);

  return { data, error, busy, reload: () => setRevision((v) => v + 1) };
}
