'use client';
import { Award, Check, Coins, Crown, Flame, Heart, LockKeyhole, Sparkles, Star, Trophy, X } from 'lucide-react';
import { gearById, quayHatVars } from '../../../community/gear.mjs';
import { atlasRoot } from '../../../community/quay/terrain.mjs';
import { playGameSfx } from './quay-sfx.js';
import s from './quay.module.css';

export function WorldBroadcastBanner({ broadcasts }) {
  const latest = broadcasts?.[0];
  if (!latest) return null;
  const icon = latest.kind === 'gacha_ssr' ? '👑' : latest.kind === 'refine_high' ? '⚡' : latest.kind === 'limit_break_5' ? '★' : '🔥';
  return (
    <div className={s.worldBroadcast} data-kind={latest.kind} aria-live="polite">
      <span className={s.worldBroadcastIcon}>{icon}</span>
      <span className={s.worldBroadcastText}>
        <strong>ประกาศทั้งเมือง:</strong> {latest.message}
      </span>
    </div>
  );
}

export function RiseSeasonPassPanel({ rise, muted = false, onCoinsChanged, onFloat }) {
  const state = rise.data;
  const pass = state?.seasonPass;
  if (!pass) return <div className={s.panelBody}><p role="status">กำลังโหลด Season Pass ประจำเดือน…</p></div>;

  async function claim(payload) {
    const res = await rise.act({ action: 'claimSeasonPass', ...payload });
    if (res) {
      playGameSfx('coin', '', muted);
      if (res.coins) onFloat?.(`+${res.coins} 🪙 Pass!`);
      onCoinsChanged?.();
    }
  }

  return (
    <div className={s.panelBody}>
      {rise.error && <p role="alert" className={s.cityError}>{rise.error}</p>}
      {rise.notice && <p role="status" className={s.success}>{rise.notice}</p>}

      <section className={s.riseBannerCard}>
        <div className={s.riseBannerHead}>
          <Trophy size={22} />
          <div>
            <strong>🏆 Season Pass ประจำเดือน {pass.month} · Lv.{pass.level}/{pass.maxLevel}</strong>
            <small>เก็บ Pass EXP จากเควสรายวัน, ตอบคำถาม 10 รอบ, เก็บกิจการ, สุ่มกาชา &amp; ส่งกำลังใจให้เพื่อน</small>
          </div>
          <span className={s.questRewardPill}>
            {pass.vipUnlocked ? '👑 PRO VIP 399฿ ปลดล็อกฟรี!' : 'แถวฟรี (PRO 399 ปลดแถวล่างฟรี)'}
          </span>
        </div>
        <div className={s.passProgressRow}>
          <progress className={s.riseProgress} max={pass.expPerLevel} value={pass.level >= pass.maxLevel ? pass.expPerLevel : pass.expInCurrentLevel} />
          <small>{pass.exp} EXP · อีก {pass.level >= pass.maxLevel ? 0 : pass.expPerLevel - pass.expInCurrentLevel} EXP ขึ้น Lv.{Math.min(pass.maxLevel, pass.level + 1)}</small>
        </div>
        <div className={s.row}>
          <button
            type="button"
            className={s.primary}
            disabled={rise.busy || pass.readyCount === 0}
            onClick={() => claim({ claimAll: true })}
          >
            <Sparkles size={15} /> รับรางวัลที่พร้อมทั้งหมด ({pass.readyCount})
          </button>
          {!pass.vipUnlocked && (
            <a className={s.secondary} href="/account">
              <Crown size={14} /> สมาชิก PRO 399฿ ปลดแถว VIP ฟรีทันที (คุ้ม 3 เด้ง!)
            </a>
          )}
        </div>
      </section>

      <div className={s.passList}>
        {pass.tiers.map((tier) => (
          <article key={tier.level} className={s.passRow} data-unlocked={tier.unlocked ? 'true' : undefined}>
            <div className={s.passLv}>
              <strong>Lv.{tier.level}</strong>
              <small>{tier.expRequired} XP</small>
            </div>
            <div className={s.passTrackCell} data-ready={tier.freeReady ? 'true' : undefined}>
              <span className={s.passTrackTag}>แถวฟรี</span>
              <strong>{tier.free.label}</strong>
              {tier.freeClaimed ? (
                <span className={s.risePillDone}><Check size={12} /> รับแล้ว</span>
              ) : tier.freeReady ? (
                <button type="button" className={s.primary} disabled={rise.busy} onClick={() => claim({ track: 'free', level: tier.level })}>รับรางวัล</button>
              ) : (
                <small>ล็อกอยู่</small>
              )}
            </div>
            <div className={s.passTrackCell} data-vip="true" data-ready={tier.vipReady ? 'true' : undefined}>
              <span className={s.passTrackTagVip}><Crown size={11} /> PRO VIP 399฿</span>
              <strong>{tier.vip.label}</strong>
              {tier.vipClaimed ? (
                <span className={s.risePillDone}><Check size={12} /> รับแล้ว</span>
              ) : tier.vipReady ? (
                <button type="button" className={s.primary} disabled={rise.busy} onClick={() => claim({ track: 'vip', level: tier.level })}>รับ VIP</button>
              ) : !pass.vipUnlocked ? (
                <small><LockKeyhole size={11} /> สิทธิ์ PRO 399</small>
              ) : (
                <small>รอ Lv.{tier.level}</small>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function RiseInspectPlayerCard({ profile, busy, onCheer, onClose }) {
  if (!profile) return null;
  const look = profile.look || { character: 'short', hat: 'none', hand: 'none', costume: 'traveler', pet: 'none' };
  const portrait = look.character === 'short' ? 'hero-rookie' : (look.character || 'glasses');
  const hatItem = gearById.get(look.hat);
  const handItem = gearById.get(look.hand);

  return (
    <div className={s.inspectBackdrop} role="dialog" aria-modal="true" aria-label={`โปรไฟล์ของ ${profile.alias}`} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <article className={s.inspectCard}>
        <header className={s.inspectHead}>
          <div>
            <span className={s.kicker}>{profile.rankTitle} · Lv.{profile.level}</span>
            <h3>{profile.alias} {profile.isSelf ? '(คุณ)' : ''}</h3>
            <small>★ {profile.activeTitle}</small>
          </div>
          <button type="button" className={s.close} aria-label="ปิดหน้าต่างส่องโปรไฟล์" onClick={onClose}><X size={18} /></button>
        </header>

        <div className={s.inspectHero}>
          <div className={s.appearancePreview} data-hero={look.character === 'short'} style={{ backgroundImage: `url(${atlasRoot}actor-${portrait}.webp)` }}>
            {look.costume && look.costume !== 'traveler' && (
              <img className={s.previewCostume} src={`${atlasRoot}wear-${look.costume}-front.webp`} alt="" />
            )}
            {hatItem && (
              <img className={s.previewHat} data-tier={hatItem.tier?.glow || 'none'} style={quayHatVars(look.character, 'rookie', look.hat)} src={hatItem.image} alt="" />
            )}
            {handItem && (
              <img className={s.previewHand} data-tier={handItem.tier?.glow || 'none'} src={handItem.image} alt="" />
            )}
          </div>
          <div className={s.inspectStats}>
            <div><Flame size={14} /> ตีบวก: <strong>+{profile.refineLevel}</strong> ({profile.refineTier?.name || 'เริ่มต้น'})</div>
            <div><Award size={14} /> กิจการที่เปิด: <strong>{profile.businessesOwned} แห่ง</strong></div>
            <div><Star size={14} /> ดาวปลุกพลังสะสม: <strong>★{profile.totalStars}</strong> (ของแรร์ {profile.rareGachaCount} ชิ้น)</div>
            <div><Sparkles size={14} /> ตอบคำถามถูก: <strong>{profile.quizCorrect} ข้อ</strong> (Streak สูงสุด {profile.bestStreak})</div>
            <div><Heart size={14} /> ชื่อเสียง / กำลังใจ: <strong>{profile.cheersCount}</strong></div>
          </div>
        </div>

        {(hatItem || handItem) && (
          <div className={s.inspectGearRow}>
            {hatItem && <span>หมวก: <strong>{hatItem.name}</strong> ({hatItem.tier?.badge || hatItem.tier?.name})</span>}
            {handItem && <span>ของถือ: <strong>{handItem.name}</strong> ({handItem.tier?.badge || handItem.tier?.name})</span>}
          </div>
        )}

        <footer className={s.inspectFoot}>
          {profile.isSelf ? (
            <small>คนอื่นบนลานสามารถคลิกตัวคุณเพื่อดูโปรไฟล์และส่งกำลังใจให้ได้!</small>
          ) : profile.cheeredToday ? (
            <span className={s.risePillDone}><Check size={13} /> ส่งกำลังใจให้เพื่อนคนนี้วันนี้แล้ว</span>
          ) : (
            <button type="button" className={s.primary} disabled={busy} onClick={() => onCheer(profile.profileId)}>
              <Heart size={15} /> ส่งกำลังใจ (+1 ชื่อเสียงให้เพื่อน · คุณรับ +5 <Coins size={12} />)
            </button>
          )}
        </footer>
      </article>
    </div>
  );
}
