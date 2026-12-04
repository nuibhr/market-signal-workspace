'use client';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChartCandlestick, ExternalLink, X } from 'lucide-react';
import s from './quay.module.css';

const MARKETS = [
  { id: 'thai', label: 'หุ้นไทย', path: '/thai' },
  { id: 'dr', label: 'DR', path: '/dr' },
  { id: 'us', label: 'หุ้นสหรัฐฯ', path: '/us' },
  { id: 'tfex', label: 'TFEX', path: '/tfex' },
  { id: 'research', label: 'Research Studio', path: '/research' },
];

export default function QuayScannerOverlay({ open, initialMarket = 'thai', initialSymbol = '', onClose }) {
  const [market, setMarket] = useState(initialMarket || 'thai');
  const [symbol, setSymbol] = useState(initialSymbol || '');

  useEffect(() => {
    if (open) {
      if (initialMarket) setMarket(initialMarket);
      setSymbol(initialSymbol || '');
    }
  }, [open, initialMarket, initialSymbol]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const active = MARKETS.find((m) => m.id === market) || MARKETS[0];
  const src = symbol
    ? `${active.path}?symbol=${encodeURIComponent(symbol)}#chart-panel`
    : active.path;

  return (
    <div className={s.scannerOverlay} role="dialog" aria-modal="true" aria-label="หน้าสแกนตลาดจริงในเกม">
      <header className={s.scannerOverlayBar}>
        <button type="button" className={s.scannerBackBtn} onClick={onClose}>
          <ArrowLeft size={16} />
          <span>กลับเข้าเมือง (อยู่จุดเดิม)</span>
        </button>
        <nav className={s.scannerMarketTabs} aria-label="เลือกตลาดสแกน">
          {MARKETS.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={market === m.id}
              onClick={() => { setMarket(m.id); setSymbol(''); }}
            >
              <ChartCandlestick size={14} />
              <span>{m.label}</span>
            </button>
          ))}
        </nav>
        <div className={s.scannerOverlayActions}>
          <a href={src} target="_blank" rel="noreferrer" className={s.scannerExtBtn} title="เปิดเต็มจอในแท็บใหม่">
            <ExternalLink size={15} />
          </a>
          <button type="button" className={s.scannerExtBtn} onClick={onClose} aria-label="ปิดหน้าสแกน">
            <X size={16} />
          </button>
        </div>
      </header>
      <div className={s.scannerFrameWrap}>
        <iframe
          key={src}
          src={src}
          title={`NUGAOM Scanner · ${active.label}`}
          className={s.scannerFrame}
        />
      </div>
    </div>
  );
}
