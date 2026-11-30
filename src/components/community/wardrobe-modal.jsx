'use client';

import { useState } from 'react';
import PlazaNameplate from './plaza-nameplate.jsx';
import EquippedSprite from './equipped-sprite.jsx';
import GearMenu from './gear-menu.jsx';
import { gearSlots } from '../../community/gear.mjs';
import Link from 'next/link';
import {
  canWearGear,
  restrictGmLook,
  characters,
  costumes,
  earnedTitles,
  isCostumeUnlocked,
  isJobUnlocked,
  isPetUnlocked,
  isTitleUnlocked,
  jobMeta,
  jobName,
  jobs,
  petSpritePath,
  pets,
  spritePath,
} from '../../community/appearance.mjs';
import styles from './plaza.module.css';

export const PLAZA_DRAFT_KEY = 'nugaom_plaza_draft_v1';

export default function WardrobeModal({
  initialAppearance,
  startWithGear = false,
  viewer,
  onClose,
  onSaved,
  onGuestDraftApply,
  onCoinUnlocked,
  onOpenEventBoard,
}) {
  const [draft, setDraft] = useState(() => restrictGmLook({ job: 'novice', ...initialAppearance }, viewer.gmKind));
  const [gearOpen, setGearOpen] = useState(startWithGear);
  const [saving, setSaving] = useState(false);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState('');

  const ownedItems = viewer.ownedItems || [];
  const gearLocked = gearSlots.some(slot => !canWearGear(slot, draft[slot], viewer));
  const coins = viewer.coins || 0;
  const metrics = viewer.metrics || { days: viewer.days || 0, ideasCount: 0, tpHits: 0, reactionsCount: 0 };
  const charMeta = characters.find(c => c.id === draft.character) || characters[0];
  const jobUnlocked = isJobUnlocked(draft.job || 'novice', {
    level: viewer.level,
    tpHits: metrics.tpHits || 0,
    isVip: viewer.isVip,
    isGm: viewer.isGm,
  });
  const selectedJobMeta = jobMeta(draft.job || 'novice');
  const costumeUnlocked = isCostumeUnlocked(draft.costume, viewer);
  const petUnlocked = isPetUnlocked(draft.pet, viewer);
  const titleUnlocked = isTitleUnlocked(draft.title, {
    ...metrics,
    isVip: viewer.isVip,
    isGm: viewer.isGm,
    ownedItems,
  });

  const selectedCostume = costumes.find(c => c.id === draft.costume) || costumes[0];
  const selectedPet = pets.find(p => p.id === draft.pet) || pets[0];
  const selectedTitleMeta = earnedTitles.find(t => t.name === draft.title) || earnedTitles[0];
  const needsVip = (!costumeUnlocked && selectedCostume.vipOnly) || (!petUnlocked && selectedPet.vipOnly);
  const needsLevel = (!costumeUnlocked && !selectedCostume.vipOnly) || (!petUnlocked && !selectedPet.vipOnly);

  const lockedBuyTarget = !costumeUnlocked && selectedCostume.coinPrice > 0
    ? { itemType: 'costume', itemId: selectedCostume.id, name: selectedCostume.name, price: selectedCostume.coinPrice }
    : !petUnlocked && selectedPet.coinPrice > 0
      ? { itemType: 'pet', itemId: selectedPet.id, name: selectedPet.name, price: selectedPet.coinPrice }
      : null;

  async function handleBuyLockedItem() {
    if (!lockedBuyTarget || !viewer.authenticated || buying) return;
    setBuying(true);
    setError('');
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'buy', itemType: lockedBuyTarget.itemType, itemId: lockedBuyTarget.itemId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error === 'INSUFFICIENT_COINS' ? `เหรียญไม่พอ (ต้องใช้ ${lockedBuyTarget.price} 🪙 ตอนนี้มี ${coins} 🪙)` : 'แลกซื้อไม่สำเร็จ');
        return;
      }
      onCoinUnlocked?.(data);
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBuying(false);
    }
  }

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
    if (gearLocked || needsVip || needsLevel || !titleUnlocked || !jobUnlocked) return;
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
          payload.error === 'CLASS_LOCKED'
            ? `คลาส "${selectedJobMeta.name}" ยังไม่ปลดล็อก — เงื่อนไข: ${selectedJobMeta.requirement}`
            : payload.error === 'VIP_ITEM_LOCKED'
            ? 'ชุดหรือสัตว์เลี้ยงนี้เฉพาะสมาชิก PRO VIP หรือผู้เปิดพอร์ตฟรี 3 โบรก'
            : payload.error === 'TITLE_LOCKED'
              ? 'ฉายานี้ยังไม่ได้ปลดล็อก — ทำภารกิจหรือแชร์แผนเทรดให้ครบเงื่อนไขก่อนครับ'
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
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="ตู้เสื้อผ้า อาชีพ และฉายา">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <div>
            <h3>🎨 ตู้เสื้อผ้า · อาชีพนักเทรด · ปลดล็อกด้วยเหรียญ</h3>
            <p className={styles.sectionSub}>
              {viewer.rank?.emblem || '🌱'} {viewer.rank?.label || 'นักฝึกหัด'} · Lv.{viewer.level} · 🪙 เหรียญนักออม: <strong style={{ color: '#fde68a' }}>{coins} เหรียญ</strong> (ใช้ปลดล็อกชุดและสัตว์เลี้ยงได้ทันที!)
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
              {(draft.costume === 'commander' || viewer.isVip || viewer.isGm) && <div className={styles.vipAura} />}
              <EquippedSprite appearance={draft}
                src={spritePath(draft)}
                alt={selectedCostume.name}
                style={{ height: 162, width: 'auto', position: 'relative', zIndex: 2, objectFit: 'contain' }}
              />
              {petSpritePath(draft.pet) && (
                <img
                  src={petSpritePath(draft.pet)}
                  alt={selectedPet.name}
                  className={styles.petImg}
                  style={{ height: 64, width: 'auto', marginLeft: -18 }}
                />
              )}
            </div>
            <PlazaNameplate name={draft.alias.trim() || viewer.displayName || 'นักเดินทาง'} isGm={viewer.isGm} title={draft.title}
              tone={draft.costume === 'commander' || viewer.isVip ? styles.nameplateVip : styles.nameplateSelf}>
              <span>{viewer.rank?.emblem || '🌱'}</span>
              <span className={styles.lvTag}>Lv.{viewer.level}</span>
            </PlazaNameplate>
            <small style={{ color: '#6ee7b7', fontSize: 12, fontWeight: 700 }}>{selectedJobMeta.icon} {selectedJobMeta.name}</small>
            <small style={{ color: '#94a3b8', fontSize: 10.5 }}>{selectedJobMeta.tierLabel}</small>
            {!viewer.isGm && <small style={{ color: '#fde68a', fontSize: 11.5 }}>« {draft.title} »</small>}
            <small style={{ color: '#94a3b8', fontSize: 11 }}>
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
            <div className={styles.gearToolbar}>
              <button type="button" aria-pressed={!gearOpen} className={gearOpen ? styles.btnGhost : styles.btnPrimary} onClick={() => setGearOpen(false)}>ตัวละครและชุด</button>
              <button type="button" aria-pressed={gearOpen} className={gearOpen ? styles.btnPrimary : styles.btnGhost} onClick={() => setGearOpen(true)}>หมวกและของถือ</button>
            </div>
            {viewer.gmKind && <small>{viewer.gmKind === 'super_admin'
              ? 'GM สูงสุดสวมของได้ทุกชิ้นโดยไม่ใช้เหรียญ'
              : 'GM สวมหมวกและของถือสามัญ ชุดนักเดินทาง และพาแมวกวักได้ฟรี'}</small>}
            {gearOpen ? <GearMenu draft={draft} setDraft={setDraft} viewer={viewer} onUnlocked={onCoinUnlocked} /> : <>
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
                คลาสอาชีพ (เริ่มต้นโนวิส Lv.1 → เปลี่ยนคลาส Lv.2 / Lv.4 / Lv.6 · {jobUnlocked ? '✓ พร้อมเปลี่ยน' : `🔒 ${selectedJobMeta.requirement}`})
                <select
                  value={draft.job || 'novice'}
                  onChange={e => setDraft(d => ({ ...d, job: e.target.value }))}
                >
                  {jobs.map(j => {
                    const ok = isJobUnlocked(j.id, { level: viewer.level, tpHits: metrics.tpHits || 0, isVip: viewer.isVip, isGm: viewer.isGm });
                    return (
                      <option key={j.id} value={j.id}>
                        {ok ? '✓ ' : '🔒 '}
                        {j.icon} {j.name} [{j.tierLabel}]
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>

            <label className={styles.field}>
              ฉายาเกียรติยศ (ต้องปลดล็อกตามผลงานจริง · {titleUnlocked ? '✓ ปลดล็อกแล้ว' : `🔒 ${selectedTitleMeta.requirement}`})
              <select
                value={draft.title}
                onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}
              >
                {earnedTitles.map(t => {
                  const ok = isTitleUnlocked(t.name, { ...metrics, isVip: viewer.isVip, isGm: viewer.isGm, ownedItems });
                  return (
                    <option key={t.id} value={t.name}>
                      {ok ? '✓ ' : '🔒 '}
                      {t.name} ({t.requirement})
                    </option>
                  );
                })}
              </select>
            </label>

            <label className={styles.field}>
              ป้ายคำพูดลอยบนหัว (ถ้าไม่ได้เปิดห้องถาม · สูงสุด 60 ตัวอักษร)
              <input
                maxLength={60}
                placeholder="เช่น วันนี้เล็งหุ้นไทย Stage 2 ตัวไหนกันครับ?"
                value={draft.bubble}
                onChange={e => setDraft(d => ({ ...d, bubble: e.target.value }))}
              />
            </label>

            <div>
              <div style={{ fontSize: 12.5, color: '#cbd5e1', marginBottom: 7, fontWeight: 600 }}>
                1. เลือกตัวละคร (6 สไตล์ · ขนาดสมดุลเท่ากันทุกตัว)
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
                      style={{ height: 64, width: 'auto', objectFit: 'contain' }}
                    />
                    <strong style={{ fontSize: 12 }}>{c.name}</strong>
                    <small style={{ fontSize: 10, color: '#94a3b8' }}>{c.role}</small>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12.5, color: '#cbd5e1' }}>ท่าทางบนลาน (รองรับนั่งครบทั้ง 6 ตัวละคร &amp; ทุกชุด!):</span>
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

            <div>
              <div style={{ fontSize: 12.5, color: '#cbd5e1', marginBottom: 7, fontWeight: 600 }}>
                2. ชุด &amp; ร้านเหรียญ (4 ระดับ · ปลดล็อกด้วยเลเวล / VIP / เหรียญในอนาคต)
              </div>
              <div className={styles.optionGrid}>
                {costumes.filter(c => !viewer.gmKind || isCostumeUnlocked(c.id, viewer)).map(c => {
                  const unlocked = isCostumeUnlocked(c.id, viewer);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`${styles.optionCard} ${draft.costume === c.id ? styles.optionCardSelected : ''} ${!unlocked ? styles.optionCardLocked : ''}`}
                      onClick={() =>
                        setDraft(d => ({
                          ...d,
                          costume: c.id,
                        }))
                      }
                    >
                      <span className={styles.optionBadge}>
                        {unlocked ? '✓ พร้อมใช้' : c.vipOnly ? '👑 VIP' : `🪙 ${c.coinPrice}`}
                      </span>
                      <img
                        src={spritePath({ character: draft.character, costume: c.id, pose: 'standing' })}
                        alt=""
                        style={{ height: 64, width: 'auto', objectFit: 'contain' }}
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
                {pets.filter(p => !viewer.gmKind || isPetUnlocked(p.id, viewer)).map(p => {
                  const unlocked = isPetUnlocked(p.id, viewer);
                  const img = petSpritePath(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`${styles.optionCard} ${draft.pet === p.id ? styles.optionCardSelected : ''} ${!unlocked ? styles.optionCardLocked : ''}`}
                      onClick={() => setDraft(d => ({ ...d, pet: p.id }))}
                    >
                      <span className={styles.optionBadge}>
                        {unlocked ? '✓ พร้อมใช้' : p.vipOnly ? '👑 VIP' : `🪙 ${p.coinPrice}`}
                      </span>
                      {img ? (
                        <img src={img} alt="" style={{ height: 48, width: 'auto', objectFit: 'contain' }} />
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

            </>}
            {error && <div className={styles.errorBanner}>{error}</div>}

            {/* Action / Conversion Footer */}
            {!viewer.authenticated ? (
              <div style={{ display: 'grid', gap: 10, paddingTop: 6 }}>
                <button type="submit" className={styles.btnLine} style={{ width: '100%' }}>
                  💚 เข้าสู่ระบบ LINE เพื่อบันทึกตัวละคร + รับสิทธิ์ทดลองฟรี 7 วัน
                </button>
                <small style={{ color: '#94a3b8', textAlign: 'center' }}>
                  ระบบจะจำชุด อาชีพ และนามแฝงที่คุณแต่งไว้ให้อัตโนมัติ ไม่ต้องกรอกบัตรเครดิต
                </small>
              </div>
            ) : !jobUnlocked ? (
              <div className={styles.errorBanner}>
                🔒 คลาส “{selectedJobMeta.icon} {selectedJobMeta.name}” ยังไม่ปลดล็อก — เงื่อนไข: {selectedJobMeta.requirement} (ตอนนี้คุณ Lv.{viewer.level} · เลือกคลาสที่มีเครื่องหมาย ✓ ก่อนบันทึก)
              </div>
            ) : !titleUnlocked ? (
              <div className={styles.errorBanner}>
                🔒 ฉายา “{draft.title}” ยังไม่ปลดล็อก — เงื่อนไข: {selectedTitleMeta.requirement} (เลือกฉายาที่มีเครื่องหมาย ✓ ก่อนบันทึก)
              </div>
            ) : (needsVip || needsLevel) && lockedBuyTarget ? (
              <div style={{ display: 'grid', gap: 10, padding: 14, borderRadius: 14, background: 'rgba(251, 191, 36, 0.1)', border: '1px solid rgba(251, 191, 36, 0.4)' }}>
                <strong style={{ color: '#fde68a', fontSize: 13.5 }}>
                  🪙 ปลดล็อก “{lockedBuyTarget.name}” ถาวรได้ทันทีด้วย {lockedBuyTarget.price} เหรียญ (คุณมี {coins} 🪙)
                  {needsVip ? ' หรือเปิดพอร์ต VIP ฟรี 3 โบรก!' : ` หรือสะสมถึงเลเวลปลดล็อก (ตอนนี้ Lv.${viewer.level})`}
                </strong>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    disabled={buying || coins < lockedBuyTarget.price}
                    onClick={handleBuyLockedItem}
                  >
                    {buying ? 'กำลังปลดล็อก…' : coins >= lockedBuyTarget.price ? `🪙 ปลดล็อกเลย (${lockedBuyTarget.price} 🪙)` : `ขาดอีก ${lockedBuyTarget.price - coins} 🪙`}
                  </button>
                  {coins < lockedBuyTarget.price && onOpenEventBoard && (
                    <button type="button" className={styles.btnGhost} onClick={() => { onClose(); onOpenEventBoard('quests'); }}>
                      🎁 ไปรับเหรียญฟรีที่บอร์ดกิจกรรม
                    </button>
                  )}
                  {needsVip && (
                    <Link href="/open-account" className={styles.btnVip}>
                      👑 เปิดพอร์ต 3 โบรก VIP ฟรี
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
                <button type="submit" className={styles.btnPrimary} disabled={saving || gearLocked}>
                  {gearLocked ? 'แลกหรือถอดชิ้นที่ยังไม่มีเพื่อบันทึก' : saving ? 'กำลังบันทึก…' : '✨ สวมชุดและบันทึกเข้าลาน'}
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
