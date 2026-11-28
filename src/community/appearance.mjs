export const characters = [
  { id: 'short', name: 'หนุ่มผมสั้น', role: 'นักล่าเทรนด์', hasSeated: true },
  { id: 'braid', name: 'สาวผมเปีย', role: 'สายวินัยกราฟ', hasSeated: true },
  { id: 'glasses', name: 'หนุ่มแว่นวิเคราะห์', role: 'สายสแกนข้อมูล', hasSeated: false },
  { id: 'veteran', name: 'เซียนกราฟ 40+', role: 'นักลงทุนรุ่นเก๋า', hasSeated: false },
];

export const costumes = [
  {
    id: 'traveler',
    name: 'ชุดนักเดินทาง',
    detail: 'เสื้อคลุมนักสำรวจ พร้อมลุยทุกตลาด',
    unlock: 'free',
    minLevel: 1,
    vipOnly: false,
    badge: 'ฟรีทันที',
  },
  {
    id: 'scholar',
    name: 'ชุดนักปราชญ์กราฟ',
    detail: 'เสื้อคลุมปักดิ้นทอง สายวิเคราะห์เชิงลึก',
    unlock: 'level',
    minLevel: 2,
    vipOnly: false,
    badge: 'Lv.2 หรือ VIP',
  },
  {
    id: 'knight',
    name: 'ชุดอัศวินตลาด',
    detail: 'เกราะเงินผ้าคลุมสีชาด คุมความเสี่ยงเฉียบขาด',
    unlock: 'level',
    minLevel: 4,
    vipOnly: false,
    badge: 'Lv.4 หรือ VIP',
  },
  {
    id: 'commander',
    name: 'ชุดแม่ทัพทองคำ',
    detail: 'เกราะทองออร่าเปล่งประกาย เฉพาะ PRO VIP / พอร์ต 3 โบรก',
    unlock: 'vip',
    minLevel: 1,
    vipOnly: true,
    badge: 'VIP / เปิดพอร์ตฟรี',
  },
];

export const pets = [
  { id: 'none', name: 'ไม่พาสัตว์เลี้ยง', detail: 'เดินลานแบบเรียบง่าย', minLevel: 1, vipOnly: false, badge: 'เริ่มต้น' },
  { id: 'cat', name: 'แมวกวักปันผล', detail: 'เรียกโชคปันผล ฟรีสำหรับสมาชิก LINE', minLevel: 1, vipOnly: false, badge: 'ฟรีสมาชิก LINE' },
  { id: 'owl', name: 'นกฮูก AI สแกนเนอร์', detail: 'ตาไวจับจังหวะ Stage 2', minLevel: 3, vipOnly: false, badge: 'Lv.3 หรือ VIP' },
  { id: 'bull', name: 'กระทิงทอง Stage 2', detail: 'สัตว์เลี้ยงในตำนาน เฉพาะ PRO VIP / พอร์ต 3 โบรก', minLevel: 1, vipOnly: true, badge: 'VIP / เปิดพอร์ตฟรี' },
];

export const titles = [
  'นักเดินทางตลาดหุ้น',
  'นักล่าหุ้นขาขึ้น Stage 2',
  'สายปันผลใจเย็น',
  'นักสแกน DR โลก',
  'เทรดเดอร์ TFEX',
  'ศิษย์หนุ่มนักออม',
  'แม่ทัพพอร์ต VIP',
];

export const poses = ['standing', 'seated'];

export const defaultAppearance = {
  character: 'short',
  costume: 'traveler',
  pose: 'standing',
  pet: 'cat',
  title: 'นักเดินทางตลาดหุ้น',
  alias: '',
  bubble: '',
};

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/u;

export function validAppearance(value) {
  if (!value || typeof value !== 'object') return false;
  if (!characters.some(c => c.id === value.character)) return false;
  if (!costumes.some(c => c.id === value.costume)) return false;
  const pose = value.pose ?? 'standing';
  if (!poses.includes(pose)) return false;
  const pet = value.pet ?? 'none';
  if (!pets.some(p => p.id === pet)) return false;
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
    costume: safe.costume,
    pose: safe.pose === 'seated' ? 'seated' : 'standing',
    pet: safe.pet || 'none',
    title: (safe.title || defaultAppearance.title).trim().slice(0, 36),
    alias: (safe.alias || '').trim().slice(0, 24),
    bubble: (safe.bubble || '').trim().slice(0, 60),
  };
}

export function readAppearance(json) {
  try {
    const value = typeof json === 'string' ? JSON.parse(json) : json;
    if (validAppearance(value)) return normalizeAppearance(value);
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

export function isCostumeUnlocked(costumeId, { level = 1, isVip = false } = {}) {
  const item = costumes.find(c => c.id === costumeId);
  if (!item) return false;
  if (isVip) return true;
  if (item.vipOnly) return false;
  return level >= item.minLevel;
}

export function isPetUnlocked(petId, { level = 1, isVip = false, authenticated = false } = {}) {
  const item = pets.find(p => p.id === petId);
  if (!item) return false;
  if (item.id === 'none') return true;
  if (isVip) return true;
  if (item.vipOnly) return false;
  if (item.id === 'cat') return authenticated || level >= 1;
  return level >= item.minLevel;
}

export function spritePath({ character = 'short', costume = 'traveler', pose = 'standing' } = {}) {
  const charInfo = characters.find(c => c.id === character) || characters[0];
  const canSeat = charInfo.hasSeated && costume !== 'commander';
  const finalPose = pose === 'seated' && canSeat ? 'seated' : 'standing';
  return `/community/costumes/${charInfo.id}-${costume}-${finalPose}.webp`;
}

export function petSpritePath(petId) {
  if (!petId || petId === 'none') return null;
  if (!pets.some(p => p.id === petId)) return null;
  return `/community/pets/pet-${petId}.webp`;
}
