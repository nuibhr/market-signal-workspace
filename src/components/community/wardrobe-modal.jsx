'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  characters,
  costumes,
  isCostumeUnlocked,
  isPetUnlocked,
  petSpritePath,
  pets,
  spritePath,
  titles,
} from '../../community/appearance.mjs';
import styles from './plaza.module.css';

export const PLAZA_DRAFT_KEY = 'nugaom_plaza_draft_v1';

export default function WardrobeModal({
  initialAppearance,
  viewer,
  onClose,
  onSaved,
  onGuestDraftApply,
}) {
  const [draft, setDraft] = useState({ ...initialAppearance });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const charMeta = characters.find(c => c.id === draft.character) || characters[0];
  const costumeUnlocked = isCostumeUnlocked(draft.costume, { level: viewer.level, isVip: viewer.isVip });
  const petUnlocked = isPetUnlocked(draft.pet, {
    level: viewer.level,
    isVip: viewer.isVip,
    authenticated: viewer.authenticated,
  });
  const selectedCostume = costumes.find(c => c.id === draft.costume) || costumes[0];
  const selectedPet = pets.find(p => p.id === draft.pet) || pets[0];
  const needsVip = (!costumeUnlocked && selectedCostume.vipOnly) || (!petUnlocked && selectedPet.vipOnly);
  const needsLevel = (!costumeUnlocked && !selectedCostume.vipOnly) || (!petUnlocked && !selectedPet.vipOnly);

  function saveDraftForLogin() {
    try {
      localStorage.setItem(PLAZA_DRAFT_KEY, JSON.stringify(draft));
    } catch {}
    onGuestDraftApply?.(draft);
    window.location.href = '/api/auth/line/start?returnTo=%2Fcommunity';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!viewer.authenticated) {
      saveDraftForLogin();
      return;
    }
    if (needsVip || needsLevel) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/community/appearance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const payload = await res.json();
      if (!res.ok) {
        const msg =
          payload.error === 'VIP_ITEM_LOCKED'
            ? 'ชุดหรือสัตว์เลี้ยงนี้เฉพาะสมาชิก PRO VIP หรือผู้เปิดพอร์ตฟรี 3 โบรก'
            : payload.error === 'LEVEL_ITEM_LOCKED'
              ? 'เลเวลยังไม่ถึงเกณฑ์ปลดล็อก — เช็กอิน/สแกนสะสมเพิ่มอีกนิดนะครับ'
              : payload.error === 'DEMO_READ_ONLY'
                ? 'โหมด Demo ไม่สามารถบันทึกได้ กรุณาเข้าสู่ระบบด้วย LINE'
                : 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';
        setError(msg);
        return;
      }
      try {
        localStorage.removeItem(PLAZA_DRAFT_KEY);
      } catch {}
      onSaved(payload.appearance);
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="ตู้เสื้อผ้าและสัตว์เลี้ยง">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <div>
            <h3>🎨 ตู้เสื้อผ้า &amp; สัตว์เลี้ยงประจำตัว</h3>
            <p className={styles.sectionSub}>
              {viewer.authenticated
                ? `Lv.${viewer.level} · สะสมแล้ว ${viewer.days} วัน · ลองสวมทุกชุดและสัตว์เลี้ยงก่อนบันทึกได้ทันที`
                : 'ลองแต่งตัวละครฟรีได้เต็มที่! พอกดบันทึกจะเชื่อมต่อ LINE รับสิทธิ์ทดลองเต็มรูปแบบ 7 วัน'}
            </p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="ปิดตู้เสื้อผ้า">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.wardrobeGrid}>
          {/* Live Stage Preview */}
          <div className={styles.previewStage}>
            {draft.bubble.trim() && (
              <div className={styles.speechBubble}>{draft.bubble.trim()}</div>
            )}
            <div className={styles.spriteGroup} style={{ marginTop: 8 }}>
              <div className={styles.groundShadow} />
              {(draft.costume === 'commander' || viewer.isVip) && <div className={styles.vipAura} />}
              <img
                src={spritePath(draft)}
                alt={selectedCostume.name}
                style={{ width: 158, height: 'auto', position: 'relative', zIndex: 2 }}
              />
              {petSpritePath(draft.pet) && (
                <img
                  src={petSpritePath(draft.pet)}
                  alt={selectedPet.name}
                  className={styles.petImg}
                  style={{ width: 66, marginLeft: -18 }}
                />
              )}
            </div>
            <div className={`${styles.nameplate} ${draft.costume === 'commander' || viewer.isVip ? styles.nameplateVip : styles.nameplateSelf}`}>
              <span className={styles.lvTag}>Lv.{viewer.level}</span>
              <span>{draft.alias.trim() || 'นักเดินทาง'}</span>
            </div>
            <small style={{ color: '#fde68a', fontSize: 12 }}>{draft.title}</small>
            <small style={{ color: '#94a3b8', fontSize: 11.5 }}>
              {selectedCostume.name}
              {draft.pet !== 'none' ? ` + ${selectedPet.name}` : ''}
            </small>
            {!viewer.authenticated && (
              <button
                type="button"
                className={styles.btnGhost}
                style={{ width: '100%', marginTop: 6 }}
                onClick={() => {
                  try {
                    localStorage.setItem(PLAZA_DRAFT_KEY, JSON.stringify(draft));
                  } catch {}
                  onGuestDraftApply?.(draft);
                  onClose();
                }}
              >
                👁️ ลองเดินลานด้วยลุคนี้ก่อน
              </button>
            )}
          </div>

          {/* Controls */}
          <div className={styles.formGrid}>
            <div className={styles.formRow2}>
              <label className={styles.field}>
                นามแฝงบนลาน (สูงสุด 24 ตัวอักษร)
                <input
                  maxLength={24}
                  placeholder="เช่น เสือกราฟ, พี่หมูสายออม"
                  value={draft.alias}
                  onChange={e => setDraft(d => ({ ...d, alias: e.target.value }))}
                />
              </label>
              <label className={styles.field}>
                ฉายานักเทรด
                <select
                  value={draft.title}
                  onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}
                >
                  {titles.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className={styles.field}>
              ป้ายคำพูดลอยบนหัวในลาน (สูงสุด 60 ตัวอักษร · เว้นว่างได้)
              <input
                maxLength={60}
                placeholder="เช่น วันนี้เล็งหุ้นไทย Stage 2 ตัวไหนกันครับ?"
                value={draft.bubble}
                onChange={e => setDraft(d => ({ ...d, bubble: e.target.value }))}
              />
            </label>

            <div>
              <div style={{ fontSize: 12.5, color: '#cbd5e1', marginBottom: 7, fontWeight: 600 }}>
                1. เลือกตัวละคร (4 สไตล์ · ออกแบบด้วย Magnific)
              </div>
              <div className={styles.optionGrid}>
                {characters.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    className={`${styles.optionCard} ${draft.character === c.id ? styles.optionCardSelected : ''}`}
                    onClick={() =>
                      setDraft(d => ({
                        ...d,
                        character: c.id,
                        pose: c.hasSeated ? d.pose : 'standing',
                      }))
                    }
                  >
                    <img
                      src={spritePath({ character: c.id, costume: draft.costume, pose: 'standing' })}
                      alt=""
                      width={56}
                      height={66}
                      style={{ objectFit: 'contain' }}
                    />
                    <strong style={{ fontSize: 12.5 }}>{c.name}</strong>
                    <small style={{ fontSize: 10.5, color: '#94a3b8' }}>{c.role}</small>
                  </button>
                ))}
              </div>
            </div>

            {charMeta.hasSeated && draft.costume !== 'commander' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 12.5, color: '#cbd5e1' }}>ท่าทางบนลาน:</span>
                <button
                  type="button"
                  className={`${styles.pill} ${draft.pose === 'standing' ? styles.pillActive : ''}`}
                  onClick={() => setDraft(d => ({ ...d, pose: 'standing' }))}
                >
                  🧍 ยืน
                </button>
                <button
                  type="button"
                  className={`${styles.pill} ${draft.pose === 'seated' ? styles.pillActive : ''}`}
                  onClick={() => setDraft(d => ({ ...d, pose: 'seated' }))}
                >
                  🪑 นั่งพัก
                </button>
              </div>
            )}

            <div>
              <div style={{ fontSize: 12.5, color: '#cbd5e1', marginBottom: 7, fontWeight: 600 }}>
                2. เลือกชุด (4 ระดับ · ยิ่งสแกน/VIP ยิ่งเท่)
              </div>
              <div className={styles.optionGrid}>
                {costumes.map(c => {
                  const unlocked = isCostumeUnlocked(c.id, { level: viewer.level, isVip: viewer.isVip });
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`${styles.optionCard} ${draft.costume === c.id ? styles.optionCardSelected : ''} ${!unlocked ? styles.optionCardLocked : ''}`}
                      onClick={() =>
                        setDraft(d => ({
                          ...d,
                          costume: c.id,
                          pose: c.id === 'commander' ? 'standing' : d.pose,
                        }))
                      }
                    >
                      <span className={styles.optionBadge}>
                        {unlocked ? '✓ พร้อมใช้' : c.vipOnly ? '👑 VIP' : `🔒 Lv.${c.minLevel}`}
                      </span>
                      <img
                        src={spritePath({ character: draft.character, costume: c.id, pose: 'standing' })}
                        alt=""
                        width={58}
                        height={68}
                        style={{ objectFit: 'contain' }}
                      />
                      <strong style={{ fontSize: 12 }}>{c.name}</strong>
                      <small style={{ fontSize: 10, color: '#94a3b8' }}>{c.badge}</small>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12.5, color: '#cbd5e1', marginBottom: 7, fontWeight: 600 }}>
                3. สัตว์เลี้ยงคู่ใจเดินข้างตัวละคร
              </div>
              <div className={styles.optionGrid}>
                {pets.map(p => {
                  const unlocked = isPetUnlocked(p.id, {
                    level: viewer.level,
                    isVip: viewer.isVip,
                    authenticated: viewer.authenticated,
                  });
                  const img = petSpritePath(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`${styles.optionCard} ${draft.pet === p.id ? styles.optionCardSelected : ''} ${!unlocked ? styles.optionCardLocked : ''}`}
                      onClick={() => setDraft(d => ({ ...d, pet: p.id }))}
                    >
                      <span className={styles.optionBadge}>
                        {unlocked ? '✓ พร้อมใช้' : p.vipOnly ? '👑 VIP' : `🔒 Lv.${p.minLevel}`}
                      </span>
                      {img ? (
                        <img src={img} alt="" width={48} height={48} style={{ objectFit: 'contain' }} />
                      ) : (
                        <div style={{ height: 48, display: 'grid', placeItems: 'center', fontSize: 22 }}>—</div>
                      )}
                      <strong style={{ fontSize: 12 }}>{p.name}</strong>
                      <small style={{ fontSize: 10, color: '#94a3b8' }}>{p.badge}</small>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && <div className={styles.errorBanner}>{error}</div>}

            {/* Action / Conversion Footer */}
            {!viewer.authenticated ? (
              <div style={{ display: 'grid', gap: 10, paddingTop: 6 }}>
                <button type="submit" className={styles.btnLine} style={{ width: '100%' }}>
                  💚 เข้าสู่ระบบ LINE เพื่อบันทึกตัวละคร + รับสิทธิ์ทดลองฟรี 7 วัน
                </button>
                <small style={{ color: '#94a3b8', textAlign: 'center' }}>
                  ระบบจะจำชุดและนามแฝงที่คุณแต่งไว้ให้อัตโนมัติ ไม่ต้องกรอกบัตรเครดิต
                </small>
              </div>
            ) : needsVip ? (
              <div style={{ display: 'grid', gap: 10, padding: 14, borderRadius: 14, background: 'rgba(251, 191, 36, 0.1)', border: '1px solid rgba(251, 191, 36, 0.4)' }}>
                <strong style={{ color: '#fde68a', fontSize: 13.5 }}>
                  👑 ชุดแม่ทัพทองคำ &amp; กระทิงทอง Stage 2 ปลดล็อกฟรีทันทีเมื่อเป็น VIP!
                </strong>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <Link href="/open-account" className={styles.btnPrimary}>
                    🎁 เปิดพอร์ตฟรี 3 โบรก (Pi / Trinity / ASL) รับ VIP ฟรี
                  </Link>
                  <Link href="/account#membership-plans" className={styles.btnGhost}>
                    อัปเกรด PRO VIP 399/เดือน →
                  </Link>
                </div>
              </div>
            ) : needsLevel ? (
              <div className={styles.errorBanner}>
                ไอเทมนี้ปลดล็อกที่เลเวลสูงขึ้น (ตอนนี้คุณ Lv.{viewer.level}) — กดเช็กอิน/สแกนสะสมวัน หรือเปิดพอร์ต VIP เพื่อปลดล็อกทั้งหมดทันที
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
                <button type="submit" className={styles.btnPrimary} disabled={saving}>
                  {saving ? 'กำลังบันทึก…' : '✨ สวมชุดและบันทึกเข้าลาน'}
                </button>
                <button type="button" className={styles.btnGhost} onClick={onClose}>
                  ยกเลิก
                </button>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
