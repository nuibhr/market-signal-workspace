import { isJobUnlocked, isPetUnlocked, jobs, pets } from './progression.mjs';
export { isJobUnlocked, isPetUnlocked, jobs, jobMeta, jobName, pets } from './progression.mjs';
import { gearById, gearSlots } from './gear.mjs';

export const characters = [
  { id: 'short', name: 'หนุ่มผมสั้น', role: 'นักล่าเทรนด์', hasSeated: true },
  { id: 'braid', name: 'สาวผมเปีย', role: 'สายวินัยกราฟ', hasSeated: true },
  { id: 'glasses', name: 'หนุ่มแว่นวิเคราะห์', role: 'สายสแกนข้อมูล', hasSeated: true },
  { id: 'veteran', name: 'เซียนกราฟ 40+', role: 'นักลงทุนรุ่นเก๋า', hasSeated: true },
  { id: 'lady', name: 'สาวเทรดเดอร์สายมั่น', role: 'นักกลยุทธ์พอร์ต', hasSeated: true },
  { id: 'alchemist', name: 'นักเล่นแร่ควอนต์ AI', role: 'สายโมเดล & สัญญาณ', hasSeated: true },
];

export const costumes = [
  {
    id: 'traveler',
    name: 'ชุดนักเดินทาง',
    detail: 'เสื้อคลุมนักสำรวจ พร้อมลุยทุกตลาด',
    unlock: 'free',
    minLevel: 1,
    vipOnly: false,
    coinPrice: 0,
    badge: 'ฟรีทันที',
  },
  {
    id: 'scholar',
    name: 'ชุดนักปราชญ์กราฟ',
    detail: 'เสื้อคลุมปักดิ้นทอง สายวิเคราะห์เชิงลึก',
    unlock: 'level',
    minLevel: 2,
    vipOnly: false,
    coinPrice: 120,
    badge: 'Lv.2 · 120 เหรียญ',
  },
  {
    id: 'knight',
    name: 'ชุดอัศวินตลาด',
    detail: 'เกราะเงินผ้าคลุมสีชาด คุมความเสี่ยงเฉียบขาด',
    unlock: 'level',
    minLevel: 4,
    vipOnly: false,
    coinPrice: 240,
    badge: 'Lv.4 · 240 เหรียญ',
  },
  {
    id: 'commander',
    name: 'ชุดแม่ทัพทองคำ',
    detail: 'เกราะทองออร่าเปล่งประกาย เฉพาะ PRO VIP / พอร์ต 3 โบรก',
    unlock: 'vip',
    minLevel: 1,
    vipOnly: true,
    coinPrice: 480,
    badge: 'VIP / 480 เหรียญ',
  },
  {
    id: 'canal', name: 'ผ้าคลุมนักสำรวจคลอง', detail: 'ผ้าสีเขียวคลองติดเข็มกลัดใบจำปา',
    unlock: 'free', minLevel: 1, vipOnly: false, coinPrice: 0, badge: 'ประจำลานน้ำพุ',
  },
];

// Rare hard-to-earn titles tied directly to real achievements & events
export const earnedTitles = [
  { id: 'rookie', name: 'นักเดินทางมือใหม่', requirement: 'ฟรีทุกคนตั้งแต่เริ่มเข้าลาน', rarity: 'common' },
  { id: 'scanner_7d', name: 'นักสแกนไม่ขาดสาย', requirement: 'เช็กอิน/สแกนสะสมครบ 7 วัน (Lv.3)', rarity: 'uncommon' },
  { id: 'sniper_2r', name: 'นักแม่นเป้า 2R', requirement: 'แชร์แผนเทรดและปิดสถานะถึงเป้า TP ≥ 1 ครั้ง', rarity: 'rare' },
  { id: 'plaza_analyst', name: 'เซียนวิเคราะห์ประจำลาน', requirement: 'แชร์แผนเทรด ≥ 3 แผน หรือได้รับ Reaction รวม ≥ 10', rarity: 'rare' },
  { id: 'saver_general', name: 'ขุนพลนักออม 15 วัน', requirement: 'เช็กอิน/สแกนสะสมครบ 15 วัน (Lv.6)', rarity: 'epic' },
  { id: 'bull_master', name: 'เจ้าแห่งกระทิง Stage 2', requirement: 'แผนเทรดถึงเป้า TP ≥ 3 ครั้ง หรือ PRO VIP / พอร์ต 3 โบรก', rarity: 'epic' },
  { id: 'crown_legend', name: 'ตำนานมงกุฎทอง', requirement: 'เฉพาะผู้ชนะกิจกรรม Event ประจำลาน หรือทีม GM', rarity: 'legendary' },
];

export const titles = earnedTitles.map(t => t.name);

export const poses = ['standing', 'seated'];

export const defaultAppearance = {
  character: 'short',
  hat: 'none',
  hand: 'none',
  job: 'novice',
  costume: 'traveler',
  pose: 'standing',
  pet: 'cat',
  title: 'นักเดินทางมือใหม่',
  alias: '',
  bubble: '',
};

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/u;

export const prestigeRanks = [
  { tier: 'rookie', emblem: '🌱', label: 'นักฝึกหัด', color: '#6ee7b7', requirement: 'เริ่มต้นเข้าลาน' },
  { tier: 'bronze', emblem: '🥉', label: 'ระดับทองแดง', color: '#fb923c', requirement: 'สะสม 3 วัน (Lv.2)' },
  { tier: 'silver', emblem: '🥈', label: 'ระดับเงิน', color: '#cbd5e1', requirement: 'Lv.3 หรือแชร์แผน ≥ 1' },
  { tier: 'gold', emblem: '🥇', label: 'ระดับทอง', color: '#f5c26b', requirement: 'ถึง TP ≥ 1 หรือ Lv.5' },
  { tier: 'diamond', emblem: '💎', label: 'ระดับเพชร', color: '#38bdf8', requirement: 'ถึง TP ≥ 3 หรือ Lv.8 / VIP' },
  { tier: 'crown', emblem: '👑', label: 'มงกุฎทอง', color: '#fbbf24', requirement: 'ถึง TP ≥ 5 / แชมป์ Event / GM' },
];

export function computePrestigeRank({
  days = 0,
  level = 1,
  ideasCount = 0,
  tpHits = 0,
  reactionsCount = 0,
  isVip = false,
  isGm = false,
  eventBadges = [],
} = {}) {
  const hasCrownEvent = Array.isArray(eventBadges) && eventBadges.includes('crown');
  if (isGm || hasCrownEvent || tpHits >= 5) {
    return { tier: 'crown', emblem: '👑', label: 'มงกุฎทอง', color: '#fbbf24' };
  }
  if (tpHits >= 3 || level >= 8 || (isVip && (days >= 6 || ideasCount >= 2))) {
    return { tier: 'diamond', emblem: '💎', label: 'ระดับเพชร', color: '#38bdf8' };
  }
  if (tpHits >= 1 || level >= 5 || ideasCount >= 3 || reactionsCount >= 10) {
    return { tier: 'gold', emblem: '🥇', label: 'ระดับทอง', color: '#f5c26b' };
  }
  if (level >= 3 || ideasCount >= 1) {
    return { tier: 'silver', emblem: '🥈', label: 'ระดับเงิน', color: '#cbd5e1' };
  }
  if (days >= 3 || level >= 2) {
    return { tier: 'bronze', emblem: '🥉', label: 'ระดับทองแดง', color: '#fb923c' };
  }
  return { tier: 'rookie', emblem: '🌱', label: 'นักฝึกหัด', color: '#6ee7b7' };
}

export function isTitleUnlocked(titleName, stats = {}) {
  const {
    days = 0,
    ideasCount = 0,
    tpHits = 0,
    reactionsCount = 0,
    isVip = false,
    isGm = false,
    ownedItems = [],
  } = stats;
  const entry = earnedTitles.find(t => t.name === titleName || t.id === titleName);
  if (!entry) return false;
  if (ownedItems.includes(`title:${entry.id}`)) return true;
  switch (entry.id) {
    case 'rookie': return true;
    case 'scanner_7d': return days >= 7 || isGm;
    case 'sniper_2r': return tpHits >= 1 || isGm;
    case 'plaza_analyst': return ideasCount >= 3 || reactionsCount >= 10 || isGm;
    case 'saver_general': return days >= 15 || isGm;
    case 'bull_master': return tpHits >= 3 || isVip || isGm;
    case 'crown_legend': return isGm || ownedItems.includes('badge:crown');
    default: return false;
  }
}

export function validAppearance(value) {
  if (!value || typeof value !== 'object') return false;
  if (!characters.some(c => c.id === value.character)) return false;
  if (!costumes.some(c => c.id === value.costume)) return false;
  const job = value.job ?? defaultAppearance.job;
  if (!jobs.some(j => j.id === job)) return false;
  const pose = value.pose ?? 'standing';
  if (!poses.includes(pose)) return false;
  const pet = value.pet ?? 'none';
  if (!pets.some(p => p.id === pet)) return false;
  for (const slot of gearSlots) {
    const id = value[slot] ?? 'none';
    if (id !== 'none' && gearById.get(id)?.slot !== slot) return false;
  }
  const alias = value.alias ?? '';
  if (typeof alias !== 'string' || alias.length > 24 || CONTROL_CHARS.test(alias)) return false;
  const title = value.title ?? defaultAppearance.title;
  if (typeof title !== 'string' || title.length > 36 || CONTROL_CHARS.test(title)) return false;
  const bubble = value.bubble ?? '';
  if (typeof bubble !== 'string' || bubble.length > 60 || CONTROL_CHARS.test(bubble)) return false;
  return true;
}

export function normalizeAppearance(value) {
  const safe = validAppearance(value) ? value : defaultAppearance;
  return {
    character: safe.character,
    hat: safe.hat ?? 'none',
    hand: safe.hand ?? 'none',
    job: jobs.some(j => j.id === safe.job) ? safe.job : defaultAppearance.job,
    costume: safe.costume,
    pose: safe.pose === 'seated' ? 'seated' : 'standing',
    pet: safe.pet || 'none',
    title: (safe.title || defaultAppearance.title).trim().slice(0, 36),
    alias: (safe.alias || '').trim().slice(0, 24),
    bubble: (safe.bubble || '').trim().slice(0, 60),
  };
}

export function canWearGear(slot, id, { gmKind, ownedItems = [] } = {}) {
  if (!id || id === 'none') return true;
  const item = gearById.get(id);
  if (item?.slot !== slot) return false;
  if (gmKind) return gmKind === 'super_admin' || item.tier.id === 'common';
  return ownedItems.includes(item.key);
}

// Keep the stored collection intact when a GM role changes.
export function restrictGmLook(look, gmKind) {
  if (!gmKind || gmKind === 'super_admin') return look;
  const rights = { gmKind };
  return {
    ...look,
    costume: isCostumeUnlocked(look.costume, rights) ? look.costume : defaultAppearance.costume,
    pet: isPetUnlocked(look.pet, rights) ? look.pet : 'none',
    hat: canWearGear('hat', look.hat, rights) ? look.hat : 'none',
    hand: canWearGear('hand', look.hand, rights) ? look.hand : 'none',
  };
}

export function readAppearance(json, gmKind) {
  try {
    const value = typeof json === 'string' ? JSON.parse(json) : json;
    if (validAppearance(value)) {
      const look = normalizeAppearance(value);
      if (!gmKind && Array.isArray(value.gmLoanedSlots)) {
        for (const slot of gearSlots) {
          if (value.gmLoanedSlots.includes(slot)) look[slot] = 'none';
        }
      }
      return restrictGmLook(look, gmKind);
    }
    if (value && (value.body === 0 || value.body === 1)) {
      return {
        ...defaultAppearance,
        character: characters[value.body].id,
        pose: [1, 2].includes(value.pose) ? 'seated' : 'standing',
        alias: typeof value.alias === 'string' ? value.alias.trim().slice(0, 24) : '',
      };
    }
  } catch {}
  return { ...defaultAppearance };
}

export function isCostumeUnlocked(costumeId, { level = 1, isVip = false, gmKind, ownedItems = [] } = {}) {
  const item = costumes.find(c => c.id === costumeId);
  if (!item) return false;
  if (gmKind) return gmKind === 'super_admin' || item.unlock === 'free';
  if (ownedItems.includes(`costume:${item.id}`)) return true;
  if (isVip) return true;
  if (item.vipOnly) return false;
  return level >= item.minLevel;
}

// The wardrobe may preview locked pieces locally. Guests publish the free look.
export function guestPresenceLook(input) {
  const look = readAppearance(input);
  return { ...look, hat: 'none', hand: 'none',
    costume: isCostumeUnlocked(look.costume) ? look.costume : defaultAppearance.costume,
    pet: isPetUnlocked(look.pet) ? look.pet : 'none',
    job: isJobUnlocked(look.job) ? look.job : defaultAppearance.job,
    title: isTitleUnlocked(look.title) ? look.title : defaultAppearance.title };
}

export function spritePath({ character = 'short', costume = 'traveler', pose = 'standing' } = {}) {
  const charInfo = characters.find(c => c.id === character) || characters[0];
  const canSeat = Boolean(charInfo.hasSeated);
  const finalPose = pose === 'seated' && canSeat ? 'seated' : 'standing';
  if (costume === 'canal') {
    const frame = pose === 'sleeping' && charInfo.id === 'short' ? 'sleeping' : finalPose;
    return `/community/world-2/looks/${charInfo.id}-${frame}.webp`;
  }
  return `/community/costumes/${charInfo.id}-${costume}-${finalPose}.webp`;
}

export function petSpritePath(petId) {
  if (!petId || petId === 'none') return null;
  if (!pets.some(p => p.id === petId)) return null;
  return `/community/pets/pet-${petId}.webp`;
}

export function plazaGmName(name) {
  return 'GM ' + name.trim().replace(/^(?:GM\s+)+/i, '');
}
