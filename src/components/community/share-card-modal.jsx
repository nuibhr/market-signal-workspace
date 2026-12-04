'use client';

import { useEffect, useRef, useState } from 'react';
import { gearSlots, gearById, gearPlacement } from '../../community/gear.mjs';
import { costumes, petSpritePath, pets, spritePath } from '../../community/appearance.mjs';
import styles from './plaza.module.css';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export default function ShareCardModal({ appearance, viewer, timeOfDay, onClose }) {
  const canvasRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const [ready, setReady] = useState(false);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/community`
      : 'https://nugaom.com/community';

  useEffect(() => {
    let active = true;
    async function drawCard() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const W = 1080;
      const H = 1350;
      canvas.width = W;
      canvas.height = H;

      // Background plaza image
      ctx.fillStyle = '#070c14';
      ctx.fillRect(0, 0, W, H);
      try {
        const bg = await loadImage(`/community/scenes/plaza-${timeOfDay === 'day' ? 'day' : 'night'}.webp`);
        const scale = Math.max(W / bg.width, H / bg.height);
        const bw = bg.width * scale;
        const bh = bg.height * scale;
        ctx.drawImage(bg, (W - bw) / 2, (H - bh) / 2 - 40, bw, bh);
      } catch {}

      // Luxury dark gradient overlay
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(7,12,20,0.78)');
      grad.addColorStop(0.35, 'rgba(7,12,20,0.32)');
      grad.addColorStop(0.7, 'rgba(7,12,20,0.82)');
      grad.addColorStop(1, 'rgba(7,12,20,0.97)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Ornate border
      ctx.strokeStyle = viewer.isVip || appearance.costume === 'commander' ? '#fbbf24' : '#34d399';
      ctx.lineWidth = 6;
      ctx.strokeRect(36, 36, W - 72, H - 72);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(52, 52, W - 104, H - 104);

      // Header kicker
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5c26b';
      ctx.font = '700 30px Prompt, sans-serif';
      ctx.fillText('NUGAOM TRADER PLAZA · ลานนักเทรดหนุ่มนักออม', W / 2, 128);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 52px Prompt, sans-serif';
      ctx.fillText('การ์ดนักเทรดประจำลาน', W / 2, 198);

      // Golden spotlight halo behind character
      const halo = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 310);
      halo.addColorStop(0, viewer.isVip || appearance.costume === 'commander' ? 'rgba(251,191,36,0.42)' : 'rgba(52,211,153,0.32)');
      halo.addColorStop(1, 'rgba(7,12,20,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(W / 2, 560, 310, 0, Math.PI * 2);
      ctx.fill();

      // Character sprite + companion pet
      try {
        const sprite = await loadImage(spritePath(appearance));
        const sh = 470;
        const sw = (sprite.width / sprite.height) * sh;
        const left = W / 2 - sw / 2 - (appearance.pet !== 'none' ? 36 : 0);
        ctx.drawImage(sprite, left, 300, sw, sh);
        for (const slot of gearSlots) {
          const item = gearById.get(appearance[slot]);
          if (!item) continue;
          const { x, y, size } = gearPlacement(slot, appearance);
          const side = sh * size;
          ctx.drawImage(await loadImage(item.image), left + sw * x - side / 2, 300 + sh * y - side / 2, side, side);
        }
      } catch {}

      const pPath = petSpritePath(appearance.pet);
      if (pPath) {
        try {
          const petImg = await loadImage(pPath);
          ctx.drawImage(petImg, W / 2 + 125, 575, 195, 195);
        } catch {}
      }

      // Speech bubble if present
      if (appearance.bubble?.trim()) {
        const text = `“${appearance.bubble.trim().slice(0, 44)}”`;
        ctx.font = '600 28px Prompt, sans-serif';
        const tw = Math.min(820, ctx.measureText(text).width + 64);
        ctx.fillStyle = 'rgba(255,251,240,0.95)';
        ctx.beginPath();
        ctx.roundRect(W / 2 - tw / 2, 232, tw, 62, 20);
        ctx.fill();
        ctx.fillStyle = '#1e1b18';
        ctx.fillText(text, W / 2, 273);
      }

      // Nameplate + Stats Box
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.strokeStyle = 'rgba(245,194,107,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(100, 815, W - 200, 270, 28);
      ctx.fill();
      ctx.stroke();

      const alias = appearance.alias?.trim() || viewer.displayName || 'นักเดินทาง';
      const costumeName = costumes.find(c => c.id === appearance.costume)?.name || 'ชุดนักเดินทาง';
      const petName = pets.find(p => p.id === appearance.pet)?.name || '';

      ctx.fillStyle = '#fef3c7';
      ctx.font = '800 54px Prompt, sans-serif';
      ctx.fillText(alias, W / 2, 895);

      ctx.fillStyle = '#34d399';
      ctx.font = '700 32px Prompt, sans-serif';
      ctx.fillText(`Lv.${viewer.level} · ${appearance.title || 'นักเดินทางตลาดหุ้น'}`, W / 2, 955);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 26px Prompt, sans-serif';
      ctx.fillText(
        `${costumeName}${appearance.pet !== 'none' ? ` · คู่ใจ: ${petName}` : ''}`,
        W / 2,
        1012
      );

      ctx.fillStyle = '#f5c26b';
      ctx.font = '700 24px Prompt, sans-serif';
      ctx.fillText(
        viewer.isVip ? '👑 สมาชิก PRO VIP · ลานนักเทรดหนุ่มนักออม' : `สแกน/เช็กอินสะสม ${viewer.days} วัน`,
        W / 2,
        1060
      );

      // Viral CTA Footer
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 32px Prompt, sans-serif';
      ctx.fillText('มาแต่งตัวละคร & สแกนหุ้นฟรี 7 วันด้วยกัน!', W / 2, 1170);

      ctx.fillStyle = '#6ee7b7';
      ctx.font = '600 26px "JetBrains Mono", monospace';
      ctx.fillText(inviteUrl.replace(/^https?:\/\//, ''), W / 2, 1228);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 22px Prompt, sans-serif';
      ctx.fillText('หุ้นไทย · DR โลก · TFEX · หุ้นสหรัฐฯ · Nugaom AI Pick', W / 2, 1278);

      if (active) setReady(true);
    }
    drawCard();
    return () => { active = false; };
  }, [appearance, viewer, timeOfDay, inviteUrl]);

  function downloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `nugaom-trader-${(appearance.alias || 'card').replace(/\s+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  }

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="แชร์การ์ดนักเทรด">
      <div className={styles.modalCard} style={{ maxWidth: 560 }}>
        <div className={styles.modalHeader}>
          <div>
            <h3>🪪 การ์ดนักเทรดประจำตัว</h3>
            <p className={styles.sectionSub}>
              เซฟรูปลงเครื่องแชร์ Facebook / LINE / TikTok ชวนเพื่อนมาแต่งตัวละครและทดลองสแกนหุ้นฟรี 7 วันด้วยกัน
            </p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="ปิดหน้าต่าง">
            ×
          </button>
        </div>

        <canvas ref={canvasRef} className={styles.shareCanvas} />

        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className={styles.btnPrimary} disabled={!ready} onClick={downloadPng}>
            ⬇️ บันทึกรูปการ์ด (PNG)
          </button>
          <button type="button" className={styles.btnGhost} onClick={copyLink}>
            {copied ? '✓ คัดลอกลิงก์แล้ว!' : '🔗 คัดลอกลิงก์ชวนเพื่อนเข้าลาน'}
          </button>
        </div>
      </div>
    </div>
  );
}
