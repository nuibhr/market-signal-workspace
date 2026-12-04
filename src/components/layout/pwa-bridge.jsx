'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  isIosSafari,
  isStandaloneDisplay,
  registerPwaServiceWorker,
} from '../../monitor/pwa.mjs';
import { useMonitor } from '../monitor/monitor-provider.jsx';

const DISMISS_KEY = 'nugaom-pwa-prompt-dismissed-v1';

export default function PwaBridge() {
  const pathname = usePathname();
  const monitor = useMonitor();
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [standalone, setStandalone] = useState(true);
  const [iosSafari, setIosSafari] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    void registerPwaServiceWorker(window);
    const installed = isStandaloneDisplay(window);
    setStandalone(installed);
    setIosSafari(isIosSafari(window));
    try {
      setDismissed(window.localStorage.getItem(DISMISS_KEY) === '1' || window.sessionStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }

    const onBeforeInstall = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };
    const onAppInstalled = () => {
      setStandalone(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Auto-hide install banner cleanly after 12 seconds so it never blocks the screen permanently
  useEffect(() => {
    if (standalone || dismissed || showIosGuide) return undefined;
    if (!deferredPrompt && !iosSafari) return undefined;
    const timer = window.setTimeout(() => {
      setDismissed(true);
      try {
        window.sessionStorage.setItem(DISMISS_KEY, '1');
      } catch {}
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [standalone, dismissed, showIosGuide, deferredPrompt, iosSafari]);

  if (!pathname || pathname.startsWith('/admin') || standalone || dismissed) {
    return null;
  }

  const canInstallPrompt = Boolean(deferredPrompt);
  if (!canInstallPrompt && !iosSafari) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    setShowIosGuide(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {}
  };

  const handleInstall = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setStandalone(true);
        }
      } catch {}
      setDeferredPrompt(null);
      return;
    }
    if (iosSafari) {
      setShowIosGuide((prev) => !prev);
    }
  };

  return (
    <aside
      aria-label="ติดตั้งแอป Nugaom ลงมือถือ"
      style={{
        position: 'fixed',
        left: '12px',
        bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
        zIndex: 1200,
        maxWidth: 'min(320px, calc(100vw - 24px))',
        background: 'rgba(15, 23, 42, 0.94)',
        color: '#f8fafc',
        border: '1px solid rgba(56, 189, 248, 0.35)',
        borderRadius: '14px',
        padding: '10px 12px',
        boxShadow: '0 10px 30px rgba(2, 6, 23, 0.45)',
        backdropFilter: 'blur(10px)',
        fontSize: '12px',
        lineHeight: 1.45,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <img
          src="/icons/icon-192.png"
          alt="Nugaom"
          width={28}
          height={28}
          style={{ borderRadius: '8px', flexShrink: 0 }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong style={{ display: 'block', fontSize: '12.5px', color: '#f8fafc' }}>
            ติดตั้งแอป Nugaom ลงมือถือ
          </strong>
          <span style={{ color: '#94a3b8', fontSize: '11px' }}>
            เปิดเต็มจอ &amp; เล่นเสียงเตือนพื้นหลังสะดวกขึ้น
          </span>
        </div>
        <button
          type="button"
          onClick={handleInstall}
          style={{
            border: 'none',
            borderRadius: '999px',
            padding: '6px 11px',
            background: '#10b981',
            color: '#052e16',
            fontWeight: 700,
            fontSize: '11.5px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {canInstallPrompt ? 'ติดตั้ง' : 'วิธีติดตั้ง'}
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="ปิดคำแนะนำติดตั้งแอป"
          style={{
            border: 'none',
            background: 'transparent',
            color: '#94a3b8',
            fontSize: '16px',
            lineHeight: 1,
            padding: '2px 4px',
            cursor: 'pointer',
          }}
        >
          ×
        </button>
      </div>
      {showIosGuide && iosSafari && (
        <div
          style={{
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: '1px solid rgba(148, 163, 184, 0.2)',
            color: '#cbd5e1',
            fontSize: '11.5px',
          }}
        >
          บน iPhone / iPad Safari: กดปุ่ม <b>แชร์ (⬆️)</b> ด้านล่าง แล้วเลือก{' '}
          <b>“เพิ่มไปยังหน้าจอโฮม” (Add to Home Screen)</b>
          {monitor && (
            <div style={{ marginTop: '6px' }}>
              <button
                type="button"
                onClick={monitor.toggleBackgroundMode}
                style={{
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  borderRadius: '8px',
                  padding: '4px 8px',
                  background: monitor.backgroundMode ? 'rgba(16, 185, 129, 0.2)' : 'rgba(30, 41, 59, 0.9)',
                  color: '#e2e8f0',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                {monitor.backgroundMode ? '🎧 เสียงพื้นหลัง: เปิดอยู่' : '🎧 เปิดเล่นเสียงพื้นหลัง'}
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
