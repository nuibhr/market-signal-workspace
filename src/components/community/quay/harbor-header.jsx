'use client';
import { X } from 'lucide-react';
import s from './quay.module.css';

// Sleek 2026 Magic UI Aurora Glass Header (zero heavy .mp4 video decoding!)
export default function HarborHeader({ title, Icon, onClose }) {
  return (
    <header className={s.magicModalHead}>
      <div className={s.magicModalTitle}>
        <span className={s.magicModalIcon} aria-hidden="true">
          <Icon size={20} />
        </span>
        <h2 id="quay-dialog-title">{title}</h2>
      </div>
      <button type="button" className={s.magicCloseBtn} onClick={onClose} aria-label="ปิดหน้าต่าง">
        <X size={18} />
      </button>
    </header>
  );
}
