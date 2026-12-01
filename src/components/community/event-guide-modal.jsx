'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  costumes,
  earnedTitles,
  isCostumeUnlocked,
  isJobUnlocked,
  isPetUnlocked,
  isTitleUnlocked,
  jobs,
  petSpritePath,
  pets,
  prestigeRanks,
  spritePath,
} from '../../community/appearance.mjs';
import styles from './plaza.module.css';

const TABS = [
  { id: 'quests', label: '🎁 ภารกิจ & รับเหรียญ' },
  { id: 'petcare', label: '🐾 เลี้ยงสัตว์คู่ใจ' },
  { id: 'shop', label: '🪙 ร้านแลกเหรียญ' },
  { id: 'guide', label: '📖 คู่มือ & ยศ' },
];

const PET_SPECIES = [
  { id: 'cat', emoji: '🐱', label: 'แมวกวักปันผล', sprite: '/community/pets/pet-cat.webp' },
  { id: 'owl', emoji: '🦉', label: 'นกฮูกสแกนดึก', sprite: '/community/pets/pet-owl.webp' },
  { id: 'bull', emoji: '🐂', label: 'ลูกกระทิงทอง', sprite: '/community/pets/pet-bull.webp' },
];

export default function EventGuideModal({
  initialTab = 'quests',
  initialReward,
  onStartQuest,
  viewer,
  economy,
  petCompanion = null,
  topPets = [],
  shopPerks = [],
  coinTopupReturn,
  onClose,
  onEconomyUpdated,
  onOpenGear,
  onNotice,
}) {
  const [tab, setTab] = useState(initialTab);
  const [rewardToFocus, setRewardToFocus] = useState(initialReward);
  useEffect(() => {
    if (tab !== 'quests' || !rewardToFocus) return;
    const row = document.getElementById('reward-' + rewardToFocus);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  }, [tab, rewardToFocus]);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [coinOffer, setCoinOffer] = useState(null);

  useEffect(() => {
    if (tab !== 'shop' || !viewer.authenticated) return;
    const controller = new AbortController();
    fetch('/api/community/coin-topup', { signal: controller.signal })
      .then(async res => res.ok ? (await res.json()).offer : null)
      .then(setCoinOffer)
      .catch(() => {});
    return () => controller.abort();
  }, [tab, viewer.authenticated]);

  async function handleTopup() {
    if (!coinOffer || busyId) return;
    setBusyId('topup');
    setError('');
    setOkMsg('');
    try {
      const res = await fetch('/api/community/coin-topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: coinOffer.amount }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        if (data.error === 'COIN_TOPUP_PRICE_CHANGED') {
          const current = await fetch('/api/community/coin-topup');
          setCoinOffer(current.ok ? (await current.json()).offer : null);
          setError('ราคาแพ็กเกจเปลี่ยนแล้ว กรุณาตรวจราคาก่อนซื้ออีกครั้ง');
        } else {
          setError('เปิดหน้าชำระเงินไม่ได้ กรุณาลองอีกครั้ง');
        }
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError('เปิดหน้าชำระเงินไม่ได้ กรุณาลองอีกครั้ง');
    } finally {
      setBusyId('');
    }
  }

  // Pet Companion State
  const [petNameInput, setPetNameInput] = useState(petCompanion?.petName || 'น้องเหมียวปันผล');
  const [petTypeInput, setPetTypeInput] = useState(petCompanion?.petType || 'cat');
  useEffect(() => {
    if (petCompanion?.petName) setPetNameInput(petCompanion.petName);
    if (petCompanion?.petType) setPetTypeInput(petCompanion.petType);
  }, [petCompanion?.petName, petCompanion?.petType]);

  const ownedItems = viewer.ownedItems || [];
  const metrics = viewer.metrics || { days: viewer.days || 0, ideasCount: 0, tpHits: 0, reactionsCount: 0 };
  const balance = economy?.balance ?? viewer.coins ?? 0;
  const priorityPasses = economy?.priorityPasses ?? 0;

  async function handlePetAction(petAction, extra = {}) {
    if (!viewer.authenticated || busyId) return;
    setBusyId(`pet:${petAction}`);
    setError('');
    setOkMsg('');
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pet_care', petAction, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.error === 'INSUFFICIENT_COINS'
            ? 'เหรียญนักออมยังไม่พอครับ — กดลูบหัวน้องฟรีหรือรับเหรียญรายวันก่อนได้'
            : data.error === 'PET_COOLDOWN'
              ? 'ลูบหัวน้องไปแล้วรอบนี้ พัก 3 ชั่วโมงค่อยกลับมาลูบใหม่นะครับ'
              : data.error === 'FEED_COOLDOWN'
                ? 'น้องยังอิ่มอยู่เลย อีก 2 ชั่วโมงค่อยป้อนขนมใหม่ครับ'
                : data.error === 'TRAIN_COOLDOWN'
                  ? 'น้องเพิ่งฝึกสกิลเสร็จ พัก 4 ชั่วโมงค่อยฝึกใหม่นะครับ'
                  : data.error === 'PET_NAME_TOO_SHORT'
                    ? 'ตั้งชื่อสัตว์เลี้ยงอย่างน้อย 2 ตัวอักษรครับ'
                    : 'อัปเดตสัตว์เลี้ยงไม่สำเร็จ กรุณาลองใหม่';
        setError(msg);
        return;
      }
      const msg = data.feedback || 'ดูแลสัตว์เลี้ยงเรียบร้อย!';
      setOkMsg(msg);
      onNotice?.(msg);
      onEconomyUpdated?.({
        economy: data.economy,
        balance: data.balance,
        petCompanion: data.pet,
        topPets: data.topPets,
      });
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBusyId('');
    }
  }

  async function handleClaim(rewardId) {
    if (!viewer.authenticated || busyId) return;
    setBusyId(rewardId);
    setError('');
    setOkMsg('');
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'claim', rewardId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error === 'REWARD_NOT_READY' ? 'ทำเงื่อนไขภารกิจให้ครบก่อนกดรับครับ' : 'กดรับเหรียญไม่สำเร็จ');
        return;
      }
      const msg = data.alreadyClaimed
        ? 'คุณรับรางวัลนี้ไปแล้ว'
        : `รับ +${data.earnedCoins} 🪙 สำเร็จ!${data.bonusCoins ? ` (รวมโบนัสครบ 7 วัน +${data.bonusCoins} 🪙!)` : ''}${data.aiGranted ? ` +${data.aiGranted} เครดิตถามน้องออม AI!` : ''}`;
      setOkMsg(msg);
      onNotice?.(msg);
      onEconomyUpdated?.({ economy: data.economy, balance: data.balance });
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBusyId('');
    }
  }

  async function handleBuy(itemType, itemId, label) {
    if (!viewer.authenticated || busyId) return;
    setBusyId(`${itemType}:${itemId}`);
    setError('');
    setOkMsg('');
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'buy', itemType, itemId }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.error === 'INSUFFICIENT_COINS'
            ? 'เหรียญนักออมยังไม่พอครับ — กดรับเหรียญจากแท็บภารกิจก่อนได้เลย'
            : data.error === 'ALREADY_OWNED'
              ? 'คุณมีไอเทมชิ้นนี้อยู่ในตู้เสื้อผ้าแล้วครับ'
              : data.error === 'WEEKLY_PERK_LIMIT_REACHED'
                ? 'สิทธิ์แลกเครดิต AI สัปดาห์นี้ครบ 1 ครั้งแล้ว (รีเซ็ตทุกวันจันทร์)'
                : 'แลกซื้อไม่สำเร็จ กรุณาลองใหม่';
        setError(msg);
        return;
      }
      const msg =
        itemId === 'ai_credits_3'
          ? `แลก ${label} สำเร็จ! เครดิตถามน้องออม AI คงเหลือ ${data.aiBalance} ครั้ง`
          : itemId === 'priority_gm_pass'
            ? `แลก ${label} สำเร็จ! เปิดใช้งานได้ทันทีตอนกด "ตั้งห้องถามบนหัว"`
            : `ปลดล็อก ${label} ถาวรแล้ว! เข้าไปสวมใส่ในตู้เสื้อผ้าได้เลย ✨`;
      setOkMsg(msg);
      onNotice?.(msg);
      onEconomyUpdated?.({ economy: data.economy, balance: data.balance, ownedItems: data.ownedItems });
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBusyId('');
    }
  }

  const activePet = petCompanion || {
    petType: 'cat',
    petLabel: 'แมวกวักปันผล',
    petEmoji: '🐱',
    petName: 'น้องเหมียวปันผล',
    sprite: '/community/pets/pet-cat.webp',
    level: 1,
    exp: 0,
    expInLevel: 0,
    expToNext: 100,
    hunger: 85,
    mood: 90,
    careStreak: 0,
    caredToday: false,
    stageTitle: '🥚 คู่หูมือใหม่',
    petReady: true,
    feedReady: true,
    trainReady: true,
  };

  const buyableCostumes = costumes.filter(c => c.coinPrice > 0 && (!viewer.gmKind || isCostumeUnlocked(c.id, viewer)));
  const buyablePets = pets.filter(p => p.coinPrice > 0 && (!viewer.gmKind || isPetUnlocked(p.id, viewer)));

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="บอร์ดกิจกรรมกลางลาน เลี้ยงสัตว์คู่ใจ ร้านเหรียญ และคู่มือ">
      <div className={styles.modalCard} style={{ maxWidth: 820 }}>
        <div className={styles.modalHeader}>
          <div>
            <h3>📋 บอร์ดกิจกรรมกลางลาน · เลี้ยงสัตว์คู่ใจ · ร้านแลกเหรียญ</h3>
            <p className={styles.sectionSub}>
              {viewer.rank?.emblem || '🌱'} {viewer.rank?.label || 'นักฝึกหัด'} (Lv.{viewer.level}) · 🪙 เหรียญนักออม: <strong style={{ color: '#fde68a' }}>{balance} 🪙</strong>
              {priorityPasses > 0 ? ` · ⚡ บัตรคิวพิเศษ GM: ${priorityPasses} ใบ` : ''}
            </p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="ปิดบอร์ดกิจกรรม">×</button>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {TABS.map(t => (
            <button
              key={t.id}
              type="button"
              className={tab === t.id ? styles.btnPrimary : styles.btnGhost}
              onClick={() => { setTab(t.id); setError(''); setOkMsg(''); }}
            >
              {t.label}
              {t.id === 'quests' && (economy?.readyCount || 0) > 0 && (
                <span style={{ marginLeft: 4, padding: '1px 6px', borderRadius: 999, background: '#ef4444', color: '#fff', fontSize: 11, fontWeight: 800 }}>
                  {economy.readyCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {error && <div className={styles.errorBanner}>{error}</div>}
        {okMsg && (
          <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(52,211,153,0.45)', color: '#a7f3d0', fontSize: 13.5, fontWeight: 600 }}>
            ✅ {okMsg}
          </div>
        )}

        {/* TAB 1: QUESTS & CLAIM COINS */}
        {tab === 'quests' && (
          <div style={{ display: 'grid', gap: 10 }}>
            {!viewer.authenticated && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 12, borderRadius: 14, background: 'rgba(6,199,85,0.12)', border: '1px solid rgba(6,199,85,0.35)' }}>
                <span style={{ fontSize: 13, color: '#d1fae5' }}>เข้าสู่ระบบ LINE เพื่อเริ่มเก็บเหรียญรายวัน (สูงสุด 35 🪙/วัน + โบนัสครบ 7 วันอีก +50 🪙)</span>
                <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>💚 เข้า LINE ฟรี 7 วัน</a>
              </div>
            )}

            {(economy?.claimables || []).map(q => (
              <div
                key={q.id}
                id={'reward-' + q.id}
                tabIndex={-1}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: q.ready ? 'rgba(245, 194, 107, 0.12)' : 'rgba(15, 23, 42, 0.72)',
                  border: `1px solid ${q.ready ? 'rgba(245, 194, 107, 0.5)' : 'rgba(148, 163, 184, 0.2)'}`,
                }}
              >
                <div style={{ display: 'grid', gap: 3 }}>
                  <strong style={{ fontSize: 14, color: '#f8fafc' }}>{q.title}</strong>
                  <small style={{ color: '#94a3b8', fontSize: 12 }}>{q.hint}</small>
                </div>
                {q.claimed ? (
                  <span className={styles.optionBadge} style={{ color: '#34d399' }}>✓ รับแล้ว</span>
                ) : q.ready ? (
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    disabled={busyId === q.id}
                    onClick={() => handleClaim(q.id)}
                  >
                    {busyId === q.id ? 'กำลังรับ…' : `🎁 กดรับ +${q.coins} 🪙`}
                  </button>
                ) : !viewer.authenticated ? (
                  <a className={styles.btnGhost} href="/api/auth/line/start?returnTo=%2Fcommunity">เข้า LINE เพื่อทำภารกิจ</a>
                ) : q.id === 'daily_poll' || q.id === 'daily_social' ? (
                  <button type="button" className={styles.btnGhost} onClick={() => onStartQuest(q.id)}>
                    {q.id === 'daily_poll' ? 'ไปโหวตทิศทางตลาด' : viewer.canPost ? 'ไปทักทายในซุ้ม' : 'ไปคุยกับโค้ช'} →
                  </button>
                ) : q.id === 'daily_pet_care' ? (
                  <button type="button" className={styles.btnGhost} onClick={() => setTab('petcare')}>
                    🐾 ไปเลี้ยงน้อง →
                  </button>
                ) : (
                  <span className={styles.optionBadge}>+{q.coins} 🪙</span>
                )}
              </div>
            ))}

            <div style={{ padding: 12, borderRadius: 12, background: 'rgba(15,23,42,0.65)', border: '1px solid rgba(56,189,248,0.2)', fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.6 }}>
              💡 <b>ความเร็วในการสะสมเหรียญ (สายฟรีเล่นสนุก):</b> เล่นวันละ 2 นาที + ลูบหัวดูแลสัตว์เลี้ยงได้ <b>45+ 🪙/วัน</b> · ครบ 7 วันรับรวม <b>~365 🪙/สัปดาห์</b> → แลก <b>+3 เครดิตถามน้องออม AI (100 🪙)</b> หรือ <b>ชุดนักวิชาการ (120 🪙)</b> ได้ตั้งแต่สัปดาห์แรก!
            </div>
          </div>
        )}

        {/* TAB 2: PET COMPANION RAISING */}
        {tab === 'petcare' && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', border: '1px solid rgba(251, 191, 36, 0.28)', background: '#09111f' }}>
              <img
                src="/community/pets/pet-care-banner.jpg"
                alt="มุมเลี้ยงสัตว์คู่ใจ Nugaom"
                style={{ width: '100%', height: 156, objectFit: 'cover', objectPosition: 'center', opacity: 0.48, display: 'block' }}
              />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(6,11,22,0.92) 0%, rgba(6,11,22,0.58) 60%, rgba(6,11,22,0.88) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 82, height: 82, borderRadius: 18, background: 'rgba(15,23,42,0.82)', border: '1px solid rgba(52,211,153,0.45)', display: 'grid', placeItems: 'center', flexShrink: 0, boxShadow: '0 8px 24px rgba(0,0,0,0.45)' }}>
                    <img src={activePet.sprite || '/community/pets/pet-cat.webp'} alt={activePet.petName} style={{ width: 64, height: 64, objectFit: 'contain' }} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 18, color: '#fff' }}>{activePet.petEmoji} {activePet.petName}</strong>
                      <span className={styles.optionBadge} style={{ background: 'rgba(250,204,21,0.16)', color: '#fde68a', borderColor: 'rgba(250,204,21,0.35)' }}>
                        Lv.{activePet.level} · {activePet.stageTitle}
                      </span>
                    </div>
                    <p className={styles.sectionSub} style={{ margin: '4px 0 0' }}>
                      สายพันธุ์: {activePet.petLabel} · ดูแลต่อเนื่อง {activePet.careStreak || 0} วัน · เติบโตทุกการลูบหัว ให้อาหาร และฝึกสกิล
                    </p>
                  </div>
                </div>
                <div style={{ textAlign: 'right', minWidth: 120 }}>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>EXP เลเวลถัดไป</div>
                  <strong style={{ fontSize: 15, color: '#34d399' }}>{activePet.expInLevel ?? 0} / {activePet.expToNext ?? 100} EXP</strong>
                </div>
              </div>
            </div>

            {/* Stat Bars */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <div style={{ padding: 12, borderRadius: 12, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.18)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                  <span>🍖 ความอิ่ม (Hunger)</span>
                  <strong style={{ color: activePet.hunger >= 60 ? '#34d399' : '#fbbf24' }}>{activePet.hunger}%</strong>
                </div>
                <div style={{ height: 8, borderRadius: 99, background: 'rgba(148,163,184,0.18)', overflow: 'hidden' }}>
                  <div style={{ width: `${activePet.hunger}%`, height: '100%', background: 'linear-gradient(90deg, #f59e0b, #34d399)', borderRadius: 99 }} />
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.18)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                  <span>💚 อารมณ์ดี (Bond Mood)</span>
                  <strong style={{ color: '#38bdf8' }}>{activePet.mood}%</strong>
                </div>
                <div style={{ height: 8, borderRadius: 99, background: 'rgba(148,163,184,0.18)', overflow: 'hidden' }}>
                  <div style={{ width: `${activePet.mood}%`, height: '100%', background: 'linear-gradient(90deg, #ec4899, #38bdf8)', borderRadius: 99 }} />
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.18)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                  <span>⭐ พลังเติบโต (Lv.{activePet.level})</span>
                  <strong style={{ color: '#c084fc' }}>{activePet.exp} EXP รวม</strong>
                </div>
                <div style={{ height: 8, borderRadius: 99, background: 'rgba(148,163,184,0.18)', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, activePet.expInLevel || 0)}%`, height: '100%', background: 'linear-gradient(90deg, #8b5cf6, #34d399)', borderRadius: 99 }} />
                </div>
              </div>
            </div>

            {/* 3 Care Actions */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
              <button
                type="button"
                className={activePet.petReady ? styles.btnPrimary : styles.btnGhost}
                style={{ justifyContent: 'space-between', padding: '12px 14px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}
                disabled={!viewer.authenticated || busyId === 'pet:pet' || !activePet.petReady}
                onClick={() => handlePetAction('pet')}
              >
                <span style={{ fontSize: 14, fontWeight: 800 }}>🤚 ลูบหัวน้อง (ฟรี +2 🪙)</span>
                <small style={{ fontSize: 11.5, opacity: 0.86 }}>
                  {activePet.petReady ? '+15 EXP · +15 อารมณ์ · คูลดาวน์ 3 ชม.' : '⏳ ลูบหัวไปแล้วรอบนี้ รอคูลดาวน์ 3 ชม.'}
                </small>
              </button>

              <button
                type="button"
                className={activePet.feedReady && balance >= 10 ? styles.btnPrimary : styles.btnGhost}
                style={{ justifyContent: 'space-between', padding: '12px 14px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}
                disabled={!viewer.authenticated || busyId === 'pet:feed' || !activePet.feedReady || balance < 10}
                onClick={() => handlePetAction('feed')}
              >
                <span style={{ fontSize: 14, fontWeight: 800 }}>🍖 ป้อนขนมปลา (-10 🪙)</span>
                <small style={{ fontSize: 11.5, opacity: 0.86 }}>
                  {!activePet.feedReady ? '⏳ น้องอิ่มอยู่ รออีก 2 ชม.' : '+25 EXP · +35 ความอิ่ม · +15 อารมณ์'}
                </small>
              </button>

              <button
                type="button"
                className={activePet.trainReady && balance >= 20 ? styles.btnPrimary : styles.btnGhost}
                style={{ justifyContent: 'space-between', padding: '12px 14px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}
                disabled={!viewer.authenticated || busyId === 'pet:train' || !activePet.trainReady || balance < 20}
                onClick={() => handlePetAction('train')}
              >
                <span style={{ fontSize: 14, fontWeight: 800 }}>🎓 ฝึกสกิลอ่านเทรนด์ (-20 🪙)</span>
                <small style={{ fontSize: 11.5, opacity: 0.86 }}>
                  {!activePet.trainReady ? '⏳ พักฝึก 4 ชม.' : '+55 EXP! · +20 อารมณ์ (-10 อิ่ม)'}
                </small>
              </button>
            </div>

            {!viewer.authenticated && (
              <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>
                💚 เข้า LINE เพื่อรับน้องคู่ใจ + เริ่มดูแลฟรี →
              </a>
            )}

            {/* Rename & Species Customization */}
            {viewer.authenticated && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handlePetAction('rename', { petName: petNameInput, petType: petTypeInput });
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: 12, borderRadius: 12, background: 'rgba(15,23,42,0.68)', border: '1px solid rgba(148,163,184,0.18)' }}
              >
                <select
                  value={petTypeInput}
                  onChange={e => setPetTypeInput(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 10, background: '#0f172a', color: '#e2e8f0', border: '1px solid rgba(148,163,184,0.28)' }}
                >
                  {PET_SPECIES.map(sp => (
                    <option key={sp.id} value={sp.id}>{sp.emoji} {sp.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={24}
                  value={petNameInput}
                  onChange={e => setPetNameInput(e.target.value)}
                  placeholder="ตั้งชื่อน้องคู่ใจ (2-24 ตัวอักษร)"
                  style={{ flex: '1 1 180px', padding: '8px 12px', borderRadius: 10, background: '#0f172a', color: '#fff', border: '1px solid rgba(148,163,184,0.28)' }}
                />
                <button type="submit" className={styles.btnGhost} disabled={busyId === 'pet:rename'}>
                  {busyId === 'pet:rename' ? 'กำลังบันทึก…' : '✏️ บันทึกชื่อ & สายพันธุ์'}
                </button>
              </form>
            )}

            {/* Top Companions Leaderboard */}
            <div style={{ padding: 12, borderRadius: 14, background: 'rgba(15,23,42,0.68)', border: '1px solid rgba(52,211,153,0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: 13.5, color: '#6ee7b7' }}>🏆 อันดับสัตว์เลี้ยงคู่ใจประจำลาน</strong>
                <small style={{ fontSize: 11, color: '#94a3b8' }}>เรียงตามเลเวลและ EXP สะสมจริง</small>
              </div>
              {topPets?.length ? (
                <div style={{ display: 'grid', gap: 6 }}>
                  {topPets.slice(0, 6).map((p, idx) => (
                    <div key={p.memberId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.03)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 800, color: idx === 0 ? '#fde047' : '#94a3b8', minWidth: 20 }}>#{idx + 1}</span>
                        <img src={p.sprite} alt="" width={28} height={28} style={{ objectFit: 'contain' }} />
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#f8fafc' }}>{p.petEmoji} {p.petName}</div>
                          <small style={{ fontSize: 11, color: '#94a3b8' }}>เจ้าของ: {p.ownerName} · {p.stageTitle}</small>
                        </div>
                      </div>
                      <span className={styles.optionBadge} style={{ color: '#34d399' }}>Lv.{p.level} · {p.exp} EXP</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 12.5, color: '#94a3b8' }}>ยังไม่มีสถิติคู่หูในตาราง — ลูบหัวน้องเป็นคนแรกของลานได้เลย!</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: COIN SHOP */}
        {tab === 'shop' && (
          <div style={{ display: 'grid', gap: 14 }}>
            {coinTopupReturn && (
              <p role="status" className={styles.sectionSub}>
                {coinTopupReturn === 'returned' ? 'ยอดเหรียญจะอัปเดตเมื่อ Stripe ยืนยันการชำระเงิน' : 'ออกจากหน้าชำระเงินแล้ว'}
              </p>
            )}
            {coinOffer && (
              <button type="button" className={styles.btnPrimary} disabled={Boolean(busyId)} onClick={handleTopup}>
                {busyId === 'topup' ? 'กำลังเปิด Stripe…' : `เติม ${coinOffer.coins} เหรียญ · ${new Intl.NumberFormat('th-TH', {
                  style: 'currency', currency: coinOffer.currency.toUpperCase(), maximumFractionDigits: 2,
                }).format(coinOffer.amount / 100)}`}
              </button>
            )}
            <button type="button" className={styles.btnGhost} onClick={onOpenGear}>{viewer.gmKind ? '🎒 สวมหมวกและของถือ' : '🎒 แลกหมวก ของถือ และกล่องนักเดินทาง'}</button>
            {/* Practical Perks */}
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14.5, color: '#fde68a' }}>⚡ สิทธิประโยชน์ใช้งานจริง (แลกด้วยเหรียญนักออม)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
                {shopPerks.map(p => (
                  <div key={p.id} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10, padding: 14, borderRadius: 14, background: 'rgba(15,23,42,0.78)', border: '1px solid rgba(245,194,107,0.3)' }}>
                    <div>
                      <strong style={{ fontSize: 14, color: '#f8fafc' }}>{p.name}</strong>
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8', lineHeight: 1.5 }}>{p.detail}</p>
                    </div>
                    <button
                      type="button"
                      className={balance >= p.coinPrice ? styles.btnPrimary : styles.btnGhost}
                      disabled={!viewer.authenticated || busyId === `perk:${p.id}` || balance < p.coinPrice}
                      onClick={() => handleBuy('perk', p.id, p.name)}
                    >
                      {busyId === `perk:${p.id}` ? 'กำลังแลก…' : `🪙 แลกเลย (${p.coinPrice} เหรียญ)`}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Permanent Costumes & Pets */}
            {(buyableCostumes.length > 0 || buyablePets.length > 0) && <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14.5, color: '#6ee7b7' }}>🧥 ปลดล็อกชุด &amp; สัตว์เลี้ยงถาวร (สวมได้ทันทีกับตัวละครทั้ง 6 สไตล์!)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                {buyableCostumes.map(c => {
                  const unlocked = isCostumeUnlocked(c.id, viewer);
                  return (
                    <div key={c.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, borderRadius: 14, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.2)', textAlign: 'center' }}>
                      <img src={spritePath({ character: viewer.appearance?.character || 'short', costume: c.id, pose: 'standing' })} alt="" style={{ height: 76, width: 'auto', objectFit: 'contain' }} />
                      <strong style={{ fontSize: 12.5 }}>{c.name}</strong>
                      <small style={{ fontSize: 11, color: '#94a3b8' }}>{c.badge}</small>
                      {unlocked ? (
                        <span className={styles.optionBadge} style={{ color: '#34d399' }}>✓ ปลดล็อกแล้ว</span>
                      ) : (
                        <button
                          type="button"
                          className={balance >= c.coinPrice ? styles.btnPrimary : styles.btnGhost}
                          style={{ width: '100%', padding: '6px 8px', fontSize: 12 }}
                          disabled={!viewer.authenticated || busyId === `costume:${c.id}` || balance < c.coinPrice}
                          onClick={() => handleBuy('costume', c.id, c.name)}
                        >
                          🪙 {c.coinPrice} เหรียญ
                        </button>
                      )}
                    </div>
                  );
                })}
                {buyablePets.map(p => {
                  const unlocked = isPetUnlocked(p.id, viewer);
                  return (
                    <div key={p.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, borderRadius: 14, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.2)', textAlign: 'center' }}>
                      <img src={petSpritePath(p.id)} alt="" style={{ height: 64, width: 'auto', objectFit: 'contain', marginTop: 12 }} />
                      <strong style={{ fontSize: 12.5 }}>{p.name}</strong>
                      <small style={{ fontSize: 11, color: '#94a3b8' }}>{p.badge}</small>
                      {unlocked ? (
                        <span className={styles.optionBadge} style={{ color: '#34d399' }}>✓ ปลดล็อกแล้ว</span>
                      ) : (
                        <button
                          type="button"
                          className={balance >= p.coinPrice ? styles.btnPrimary : styles.btnGhost}
                          style={{ width: '100%', padding: '6px 8px', fontSize: 12 }}
                          disabled={!viewer.authenticated || busyId === `pet:${p.id}` || balance < p.coinPrice}
                          onClick={() => handleBuy('pet', p.id, p.name)}
                        >
                          🪙 {p.coinPrice} เหรียญ
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>}
          </div>
        )}

        {/* TAB 4: GUIDE, RANKS & TITLES */}
        {tab === 'guide' && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ padding: 14, borderRadius: 14, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.2)', fontSize: 13, color: '#e2e8f0', lineHeight: 1.65 }}>
              <strong style={{ color: '#fde68a', display: 'block', marginBottom: 4 }}>🎮 วิธีเล่นลานนักเทรดแบบเข้าใจใน 30 วินาที</strong>
              1. <b>คลิกพื้นหรือกดปุ่มลูกศร ↑ ↓ ← →</b> เพื่อเดินเล่นบนลาน · คลิกบน Mini-Map เพื่อวาร์ปไปจุดนั้นทันที<br />
              2. <b>กด &ldquo;💬 ตั้งห้องถามบนหัว&rdquo;</b> เพื่อตั้งหัวข้อถาม ป้ายจะลอยติดหัวคุณและเดินตามไปได้ทุกที่ — ห้องจะเปลี่ยนสีจาก 🟠 รอตอบ → 🔵 GM เคาะคุย → 🟢 มีคนตอบแล้ว<br />
              3. <b>ระบบเปลี่ยนคลาส:</b> ทุกคนเริ่มต้นเป็น <b>🌱 โนวิส (Lv.1)</b> เมื่อเช็กอิน/สแกนครบ 3 วัน (Lv.2) จะเลือกเปลี่ยนคลาสขั้น 1 ได้ 4 สาย และอัปต่อเป็นคลาสขั้นสูง (Lv.4) / คลาสตำนาน (Lv.6)!<br />
              4. <b>เก็บเหรียญ 🪙 ฟรีทุกวัน</b> จากเช็กอิน (+10), โหวตตลาด (+10), คุยซุ้ม/ตั้งห้อง (+15), ดูแลสัตว์เลี้ยง (+10), ครบ 7 วันโบนัส (+50) เอาไปแลกเครดิตถามน้องออม AI, ขนมเลี้ยงน้อง หรือชุด/สัตว์เลี้ยงถาวร!
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14, color: '#a78bfa' }}>⚔️ สายเปลี่ยนคลาสอาชีพ (เริ่มต้นโนวิส → อัปเลเวลปลดล็อก)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
                {jobs.map(j => {
                  const ok = isJobUnlocked(j.id, { level: viewer.level, tpHits: metrics.tpHits || 0, isVip: viewer.isVip, isGm: viewer.isGm });
                  return (
                    <div key={j.id} style={{ padding: '8px 11px', borderRadius: 10, background: 'rgba(15,23,42,0.68)', border: `1px solid ${ok ? 'rgba(167,139,250,0.45)' : 'rgba(148,163,184,0.16)'}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: ok ? '#e9d5ff' : '#94a3b8' }}>
                        <span>{ok ? '✅ ' : '🔒 '}{j.icon} {j.name}</span>
                        <small style={{ fontSize: 10, color: '#fbbf24' }}>{j.tierLabel}</small>
                      </div>
                      <small style={{ fontSize: 11, color: '#94a3b8' }}>{j.requirement}</small>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14, color: '#fde68a' }}>🏅 เส้นทางตราระดับหน้าชื่อ (ตอนนี้คุณ: {viewer.rank?.emblem} {viewer.rank?.label})</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
                {prestigeRanks.map(r => {
                  const active = viewer.rank?.tier === r.tier;
                  return (
                    <div key={r.tier} style={{ padding: 10, borderRadius: 12, background: active ? 'rgba(245,194,107,0.16)' : 'rgba(15,23,42,0.65)', border: `1px solid ${active ? r.color : 'rgba(148,163,184,0.18)'}`, textAlign: 'center' }}>
                      <div style={{ fontSize: 22 }}>{r.emblem}</div>
                      <strong style={{ fontSize: 12.5, color: r.color, display: 'block' }}>{r.label}</strong>
                      <small style={{ fontSize: 10.5, color: '#94a3b8' }}>{r.requirement}</small>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14, color: '#6ee7b7' }}>🎖️ ฉายาเกียรติยศทั้งหมด (ปลดล็อกจากผลงานจริง)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                {earnedTitles.map(t => {
                  const ok = isTitleUnlocked(t.name, { ...metrics, isVip: viewer.isVip, isGm: viewer.isGm, ownedItems });
                  return (
                    <div key={t.id} style={{ padding: '8px 11px', borderRadius: 10, background: 'rgba(15,23,42,0.65)', border: `1px solid ${ok ? 'rgba(52,211,153,0.4)' : 'rgba(148,163,184,0.16)'}` }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: ok ? '#6ee7b7' : '#cbd5e1' }}>
                        {ok ? '✅ ' : '🔒 '}{t.name}
                      </div>
                      <small style={{ fontSize: 11, color: '#94a3b8' }}>{t.requirement}</small>
                    </div>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <small style={{ color: '#94a3b8', fontSize: 12 }}>อยากปลดล็อกชุดแม่ทัพทองคำ + กระทิงทองทันทีโดยไม่ต้องรอสะสม?</small>
              <Link href="/open-account" className={styles.btnVip}>👑 เปิดพอร์ต 3 โบรก VIP ฟรี →</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
