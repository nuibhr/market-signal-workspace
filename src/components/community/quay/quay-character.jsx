'use client';
import { useEffect, useState } from 'react';
import { Check, LockKeyhole, PawPrint, Save, ShoppingBag, Sparkles } from 'lucide-react';
import { characters, costumes, isCostumeUnlocked, isJobUnlocked, isPetUnlocked, restrictGmLook } from '../../../community/appearance.mjs';
import { BOX_PRICE, allWearables, gearById, availableGear, gearOdds, quayHatVars } from '../../../community/gear.mjs';
import { canWearGear } from '../../../community/appearance.mjs';
import { atlasRoot } from '../../../community/quay/terrain.mjs';
import QuayCareer from './quay-career.jsx';
import s from './quay.module.css';

export default function QuayCharacter({
  viewer,
  look,
  rank,
  progress,
  initialArea = 'gear',
  onSave,
  onInstantEquip,
  onBuy,
  onGear,
  onRewards,
  onMarket,
  onOpenCompanion,
  career,
  busy,
  guest,
  ready,
  identity,
  onSelectTitle,
  mantleEquipped = false,
  hasXmasMantle = false,
  onToggleMantle,
}) {
  const [draft, setDraft] = useState(() => ({ ...look, pose: 'standing' }));
  const [area, setArea] = useState(initialArea === 'look' ? 'look' : 'gear');
  const [slotFilter, setSlotFilter] = useState('all'); // 'all' | 'hat' | 'hand' | 'costume'

  useEffect(() => {
    setDraft((old) => ({ ...old, hat: look.hat, hand: look.hand, costume: look.costume, pet: look.pet }));
  }, [look.hat, look.hand, look.costume, look.pet]);

  const change = (k, v) => setDraft((old) => ({ ...old, [k]: v }));
  const access = { ...viewer, tpHits: viewer.metrics?.tpHits || 0 };
  const owned = viewer.ownedItems || [];
  const collection = availableGear(owned);
  const form = progress?.form || 0;
  const portrait = draft.character === 'short' ? 'hero-' + rank.id : draft.character;
  const unlocked = isCostumeUnlocked(draft.costume, access) && isPetUnlocked(draft.pet, access) && isJobUnlocked(draft.job, access);

  const ownedHats = allWearables.filter((g) => g.slot === 'hat' && canWearGear('hat', g.id, access));
  const ownedHands = allWearables.filter((g) => g.slot === 'hand' && canWearGear('hand', g.id, access));

  async function equipNow(slot, value) {
    const next = { ...draft, [slot]: value };
    setDraft(next);
    if (onInstantEquip) {
      await onInstantEquip(restrictGmLook(next, viewer.gmKind));
    }
  }

  return (
    <div className={s.characterPanel}>
      {area !== 'class' && (
        <figure className={s.characterHero}>
          <div className={s.appearancePreview} data-hero={draft.character === 'short'} style={{ backgroundImage: 'url(' + atlasRoot + 'actor-' + portrait + '.webp)' }}>
            {mantleEquipped ? (
              <img className={s.previewCostume} src={atlasRoot + 'wear-xmas_noble-front.webp'} alt="" />
            ) : draft.costume !== 'traveler' && (
              <img className={s.previewCostume} src={atlasRoot + 'wear-' + draft.costume + '-front.webp'} alt="" />
            )}
            {['hat', 'hand'].map((slot) => {
              const item = gearById.get(draft[slot]);
              return item && (
                <img
                  key={slot}
                  className={slot === 'hat' ? s.previewHat : s.previewHand}
                  data-tier={item.tier?.glow || 'none'}
                  style={slot === 'hat' ? quayHatVars(draft.character, rank.id, draft.hat) : undefined}
                  src={item.image}
                  alt=""
                />
              );
            })}
            {draft.pet !== 'none' && (
              <img className={s.previewPet} src={atlasRoot + 'pet-' + draft.pet + (form ? '-form-' + form : '-idle') + '.webp'} alt="" />
            )}
          </div>
          <figcaption>
            <strong>{draft.alias || 'นักเดินทาง'}</strong>
            <span>{rank.name} · {career?.title || 'Retail Investor'}</span>
            <small>
              หมวก: <b>{gearById.get(draft.hat)?.name || 'ไม่ได้สวม'}</b> · ของถือ: <b>{gearById.get(draft.hand)?.name || 'ไม่ได้ถือ'}</b>
            </small>
          </figcaption>
        </figure>
      )}

      <nav className={s.tabs} style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }} aria-label="หมวดกระเป๋าและตัวละคร">
        <button type="button" aria-pressed={area === 'gear'} onClick={() => setArea('gear')}>
          <ShoppingBag size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} /> กระเป๋า &amp; สวมใส่
        </button>
        <button type="button" aria-pressed={area === 'look'} onClick={() => setArea('look')}>
          ตัวละคร &amp; ฉายา
        </button>
        <button type="button" onClick={() => onOpenCompanion?.()}>
          <PawPrint size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} /> คู่หู &amp; สัตว์ขี่ →
        </button>
      </nav>

      {area === 'gear' && (
        <>
          <div className={s.bagEquipBar}>
            <span><Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} /> แตะไอเทมที่มีเพื่อ <strong>สวมใส่ / ถอดออก ทันที</strong> บนตัวละคร!</span>
            <span className={s.questRewardPill}>{ownedHats.length + ownedHands.length} ชิ้น</span>
          </div>

          <div className={s.magicSegments} role="group" aria-label="กรองหมวดของสวมใส่">
            {[['all', 'ทั้งหมด'], ['hat', `หมวก (${ownedHats.length})`], ['hand', `ของถือ (${ownedHands.length})`], ['costume', 'ชุด & ผ้าคลุม']].map(([id, label]) => (
              <button key={id} type="button" aria-pressed={slotFilter === id} onClick={() => setSlotFilter(id)}>{label}</button>
            ))}
          </div>

          {(slotFilter === 'all' || slotFilter === 'hat') && (
            <section>
              <h3>หมวกที่คุณมี (กดสวมทันที)</h3>
              <div className={s.gearGrid}>
                <button type="button" aria-pressed={draft.hat === 'none'} disabled={busy} onClick={() => equipNow('hat', 'none')}>
                  <span>ถอดหมวก</span>
                </button>
                {ownedHats.map((g) => {
                  const worn = draft.hat === g.id;
                  return (
                    <button type="button" key={g.id} data-tier={g.tier?.glow || 'none'} aria-pressed={worn} disabled={busy} onClick={() => equipNow('hat', worn ? 'none' : g.id)}>
                      <span className={s.gearTierPill} style={{ color: g.tier?.color }}>{g.tier?.badge || g.tier?.name}</span>
                      <img src={g.image} alt="" />
                      <span>{g.name}</span>
                      {worn && <span className={s.equippedPill}>สวมใส่อยู่ ✓</span>}
                    </button>
                  );
                })}
              </div>
              {ownedHats.length === 0 && <small style={{ color: '#9ebbc9', display: 'block', marginTop: 6 }}>ยังไม่มีหมวกในกระเป๋า — กดแลกจากร้านอุปกรณ์ด้านล่าง (เริ่มต้น 30 🪙) แล้วจะสวมได้ทันทีครับ!</small>}
            </section>
          )}

          {(slotFilter === 'all' || slotFilter === 'hand') && (
            <section style={{ marginTop: 12 }}>
              <h3>ของถือที่คุณมี (กดถือทันที)</h3>
              <div className={s.gearGrid}>
                <button type="button" aria-pressed={draft.hand === 'none'} disabled={busy} onClick={() => equipNow('hand', 'none')}>
                  <span>ถอดของถือ</span>
                </button>
                {ownedHands.map((g) => {
                  const worn = draft.hand === g.id;
                  return (
                    <button type="button" key={g.id} data-tier={g.tier?.glow || 'none'} aria-pressed={worn} disabled={busy} onClick={() => equipNow('hand', worn ? 'none' : g.id)}>
                      <span className={s.gearTierPill} style={{ color: g.tier?.color }}>{g.tier?.badge || g.tier?.name}</span>
                      <img src={g.image} alt="" />
                      <span>{g.name}</span>
                      {worn && <span className={s.equippedPill}>ถืออยู่ ✓</span>}
                    </button>
                  );
                })}
              </div>
              {ownedHands.length === 0 && <small style={{ color: '#9ebbc9', display: 'block', marginTop: 6 }}>ยังไม่มีของถือในกระเป๋า — แลกจากร้านอุปกรณ์ด้านล่างหรือสุ่มกาชาเพื่อปลดล็อกได้เลยครับ!</small>}
            </section>
          )}

          {(slotFilter === 'all' || slotFilter === 'costume') && (
            <section style={{ marginTop: 12 }}>
              <h3>ชุด &amp; ผ้าคลุม (กดสวมทันที)</h3>
              <div className={s.choiceList}>
                {hasXmasMantle && (
                  <div>
                    <button type="button" aria-pressed={mantleEquipped} disabled={busy} onClick={() => onToggleMantle?.()}>
                      <img src={atlasRoot + 'wear-xmas_noble-front.webp'} alt="" />
                      <span>
                        <strong>เสื้อคลุมนายทุนหิมะ (R กาชา)</strong>
                        <small>{mantleEquipped ? 'กำลังสวมคลุมไหล่อยู่ ✓ (แตะเพื่อถอด)' : 'แตะเพื่อสวมทับบนตัวละครทันที'}</small>
                      </span>
                      {mantleEquipped && <Check />}
                    </button>
                  </div>
                )}
                {costumes.map((c) => {
                  const canWear = isCostumeUnlocked(c.id, access);
                  const worn = !mantleEquipped && draft.costume === c.id;
                  return (
                    <div key={c.id}>
                      <button type="button" aria-pressed={worn} disabled={!canWear || busy} onClick={() => equipNow('costume', c.id)}>
                        {c.id === 'traveler' ? (
                          <img src={atlasRoot + 'face-' + draft.character + '.webp'} alt="" />
                        ) : (
                          <img src={atlasRoot + 'wear-' + c.id + '-front.webp'} alt="" />
                        )}
                        <span>
                          <strong>{c.name}</strong>
                          <small>{canWear ? (worn ? 'สวมใส่อยู่ ✓' : 'แตะเพื่อสวมทันที') : c.badge}</small>
                        </span>
                        {worn ? <Check /> : !canWear && <LockKeyhole />}
                      </button>
                      {!guest && !viewer.gmKind && !canWear && c.coinPrice > 0 && (
                        <button type="button" className={s.buy} disabled={busy || viewer.coins < c.coinPrice} onClick={() => onBuy('costume', c.id)}>
                          แลก {c.coinPrice} 🪙
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {!guest && collection.length > 0 && (
            <details className={s.detail} open>
              <summary>ร้านแลกอุปกรณ์ · {viewer.coins || 0} 🪙 (สามัญผิวด้านไร้แสง → ตำนานเปล่งออร่า)</summary>
              <button type="button" className={s.primary} disabled={busy || viewer.coins < BOX_PRICE} onClick={() => onGear('box')}>
                เปิดกล่องอุปกรณ์สุ่ม · {BOX_PRICE} 🪙
              </button>
              <p>{gearOdds(owned).filter((tier) => tier.percent > 0).map((tier) => tier.name + ' ' + tier.percent.toFixed(1) + '%').join(' · ')}</p>
              <div className={s.gearGrid}>
                {collection.map((item) => (
                  <button type="button" key={item.id} data-tier={item.tier?.glow || 'none'} disabled={busy || viewer.coins < item.tier.price} onClick={() => onGear('direct', item.id)}>
                    <span className={s.gearTierPill} style={{ color: item.tier?.color }}>{item.tier?.badge || item.tier?.name}</span>
                    <img src={item.image} alt="" />
                    <span>{item.name}</span>
                    <small>แลก {item.tier.price} 🪙</small>
                  </button>
                ))}
              </div>
            </details>
          )}
          <button type="button" className={s.textButton} onClick={onRewards}>ดูกล่องรางวัลจากภารกิจ</button>
        </>
      )}

      {area === 'look' && (
        <>
          <div className={s.characterStrip}>
            {characters.map((c) => (
              <button data-character={c.id} type="button" key={c.id} aria-pressed={draft.character === c.id} onClick={() => change('character', c.id)}>
                <img alt="" src={atlasRoot + 'face-' + (c.id === 'short' ? 'hero-rookie' : c.id) + '.webp'} />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
          <label className={s.label}>
            ชื่อบนลาน (ตั้งชื่อตัวเองได้)
            <input value={draft.alias || ''} maxLength={24} onChange={(e) => change('alias', e.target.value)} />
          </label>
          {identity && (
            <div className={s.detail}>
              <span className={s.kicker}>ยศปัจจุบัน: {identity.rankTitle} · Lv.{identity.level}</span>
              <h3>เลือกฉายาแสดงบนลาน</h3>
              <div className={s.pickTags}>
                {identity.titles.map((t) => (
                  <button key={t.id} type="button" className={s.secondary} disabled={!t.unlocked || busy} aria-pressed={identity.activeTitle === t.id} title={t.req} onClick={() => onSelectTitle?.(t.id)}>
                    {t.unlocked ? '★ ' : '🔒 '}{t.id}
                  </button>
                ))}
              </div>
              <small>ชี้ที่ฉายาที่ล็อกอยู่เพื่อดูเงื่อนไขปลดล็อก</small>
            </div>
          )}
          <footer className={s.saveBar}>
            <span>{career?.title || 'Retail Investor'} · Lv.{viewer.level || 1}</span>
            <button type="button" className={s.primary} disabled={!unlocked || busy} onClick={() => onSave({ ...restrictGmLook(draft, viewer.gmKind), chooseCompanion: false })}>
              <Save size={16} />{busy ? 'กำลังบันทึก…' : 'บันทึกหน้าตา & ชื่อ'}
            </button>
          </footer>
        </>
      )}

      {area === 'class' && (ready ? <QuayCareer onMarket={onMarket} /> : <p role="status">กำลังเชื่อมต่อเมือง…</p>)}
    </div>
  );
}
