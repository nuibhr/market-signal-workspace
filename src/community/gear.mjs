export const BOX_PRICE = 45;
export const gearTiers = [
  { id: 'common', name: 'สามัญ', badge: 'สามัญ · ไร้แสง', glow: 'none', price: 30, weight: 60, color: '#a8b8b0' },
  { id: 'rare', name: 'หายาก', badge: 'หายาก · งานช่าง', glow: 'none', price: 80, weight: 27, color: '#7cc4ff' },
  { id: 'epic', name: 'มหากาพย์', badge: 'มหากาพย์ · ประกายคริสตัล', glow: 'epic', price: 160, weight: 10, color: '#c49bff' },
  { id: 'legend', name: 'ตำนาน', badge: 'ตำนาน · ออร่าทอง', glow: 'legend', price: 320, weight: 3, color: '#ffd67c' },
];
const designs = [
  ['hat', 'reed', 'หมวกสานริมคลอง', 0], ['hat', 'scout', 'เบเรต์นักสำรวจ', 0],
  ['hand', 'lantern', 'โคมไฟท่าเรือ', 0], ['hand', 'leaf', 'ไม้เท้ายอดใบชา', 0],
  ['hat', 'kerchief', 'ผ้าโพกหัวชาวสวน', 0],
  ['hat', 'beanie', 'หมวกไหมพรม', 0],
  ['hat', 'visor', 'หมวกบังแดด', 0],
  ['hat', 'baker', 'หมวกคนอบขนม', 0],
  ['hat', 'headband', 'คาดผ้าฝ้าย', 0],
  ['hat', 'bucket', 'หมวกผ้าเดินป่า', 0],
  ['hat', 'newsboy', 'หมวกเด็กส่งข่าว', 0],
  ['hat', 'rainhood', 'ฮู้ดกันฝน', 0],
  ['hand', 'satchel', 'กระเป๋าผ้าใบ', 0],
  ['hand', 'journal', 'สมุดจดราคาหุ้น', 0],
  ['hand', 'flask', 'กระติกน้ำพกพา', 0],
  ['hand', 'fan', 'พัดไม้ไผ่', 0],
  ['hand', 'trowel', 'เสียมปลูกต้นไม้', 0],
  ['hand', 'scroll', 'แผนที่ม้วน', 0],
  ['hand', 'mug', 'แก้วเคลือบ', 0],
  ['hand', 'brush', 'พู่กันด้ามไม้', 0],
  ['hat', 'captain', 'หมวกกัปตันคราม', 1], ['hat', 'sage', 'หมวกจอมเวทจันทรา', 1],
  ['hand', 'rapier', 'ดาบเงินวายุ', 1], ['hand', 'quill', 'ปากกาขนนกไพลิน', 1],
  ['hat', 'lotus', 'รัดเกล้าบัวแก้ว', 2], ['hat', 'raven', 'มงกุฎปีกอีกาม่วง', 2],
  ['hand', 'moon', 'คทาจันทร์เสี้ยว', 2], ['hand', 'prism', 'ดาบผลึกออโรรา', 2],
  ['hat', 'phoenix', 'มงกุฎหงส์เพลิง', 3], ['hat', 'astral', 'รัศมีดาวเหนือ', 3],
  ['hand', 'solar', 'ทวนสุริยัน', 3], ['hand', 'orrery', 'คทาดาราจักร', 3],
];
export const gear = designs.map(([slot, id, name, tier]) => ({
  slot, id, name, tier: gearTiers[tier], key: slot + ':' + id, image: '/community/gear/' + id + '.webp',
}));
export const gachaWearables = [
  {
    slot: 'hat',
    id: 'xmas_gold_crown',
    name: 'มงกุฎทองคำคริสต์มาส 2026',
    tier: { id: 'legend', name: 'SSR กาชา', badge: 'SSR กาชา · ออร่าทองคำ', glow: 'ssr', price: 0, weight: 0, color: '#fbbf24' },
    key: 'hat:xmas_gold_crown',
    image: '/community/gear/xmas_gold_crown.webp',
    gachaOnly: true,
  },
  {
    slot: 'hat',
    id: 'xmas_r_beanie',
    name: 'หมวกไหมพรมซานต้าถัก',
    tier: { id: 'common', name: 'C กาชา', badge: 'C กาชา · ผ้าถักไร้แสง', glow: 'none', price: 0, weight: 0, color: '#38bdf8' },
    key: 'hat:xmas_r_beanie',
    image: '/community/gear/xmas_r_beanie.webp',
    gachaOnly: true,
  },
  {
    slot: 'hand',
    id: 'xmas_sr_staff',
    name: 'ดาบผลึกแคนดี้คริสต์มาส',
    tier: { id: 'epic', name: 'B กาชา', badge: 'B กาชา · ประกายน้ำแข็ง', glow: 'epic', price: 0, weight: 0, color: '#60a5fa' },
    key: 'hand:xmas_sr_staff',
    image: '/community/gear/xmas_sr_staff.webp',
    gachaOnly: true,
  },
];
export const allWearables = [...gear, ...gachaWearables];
export const gearById = new Map(allWearables.map(item => [item.id, item]));
export const gearSlots = ['hat', 'hand'];

export function availableGear(owned) {
  return gear.filter(item => !owned.includes(item.key));
}

export function gearOdds(owned) {
  const pool = availableGear(owned);
  const total = pool.reduce((sum, item) => sum + item.tier.weight, 0);
  return gearTiers.map(tier => ({
    ...tier,
    percent: total ? 100 * pool.filter(item => item.tier === tier).length * tier.weight / total : 0,
  }));
}

// Relative to the body image. Seated sprites from the original set have extra headroom.
export function gearPlacement(slot, appearance = {}) {
  const sitting = appearance.pose === 'seated';
  const padded = sitting && ['short','braid'].includes(appearance.character);
  return slot === 'hat'
    ? { x: 0.50, y: padded ? 0.22 : 0.055, size: sitting && !padded ? 0.47 : 0.38 }
    : { x: sitting && !padded ? 0.80 : 0.74, y: padded ? 0.61 : 0.51, size: 0.49 };
}

const QUAY_HEAD_ANCHORS = {
  'hero-rookie': { x: 52.0, y: 0.4, w: 50, h: 27.5 },
  'hero-scout': { x: 53.5, y: 0.4, w: 50, h: 27.5 },
  'hero-harbormaster': { x: 54.5, y: 0.9, w: 50, h: 27.5 },
  glasses: { x: 51.6, y: -0.6, w: 24.5, h: 16.5 },
  braid: { x: 50.8, y: -0.1, w: 24, h: 16 },
  lady: { x: 49.7, y: -1.1, w: 25, h: 16.5 },
  alchemist: { x: 49.7, y: -1.1, w: 24, h: 16 },
  veteran: { x: 50.3, y: -1.1, w: 24, h: 16 },
  short: { x: 51.3, y: -1.1, w: 24, h: 16 },
};

const HAT_SHAPE_TUNING = {
  reed: { w: 1.24, h: 1.08, dy: 0.9 },
  bucket: { w: 1.16, h: 1.06, dy: 1.0 },
  sage: { w: 1.18, h: 1.24, dy: -2.0 },
  phoenix: { w: 1.12, h: 1.16, dy: -1.4 },
  astral: { w: 1.1, h: 1.14, dy: -1.3 },
  raven: { w: 1.12, h: 1.14, dy: -1.2 },
  lotus: { w: 1.08, h: 1.08, dy: -0.9 },
  captain: { w: 1.12, h: 1.08, dy: -0.2 },
  visor: { w: 1.08, h: 0.96, dy: 2.0 },
  headband: { w: 1.04, h: 0.88, dy: 2.2 },
  beanie: { w: 1.06, h: 1.08, dy: 0.9 },
  kerchief: { w: 1.08, h: 1.04, dy: 1.3 },
  baker: { w: 1.1, h: 1.12, dy: -0.5 },
  newsboy: { w: 1.08, h: 1.02, dy: 1.0 },
  scout: { w: 1.08, h: 1.02, dy: 0.9 },
  rainhood: { w: 1.14, h: 1.16, dy: 1.1 },
  xmas_gold_crown: { w: 1.12, h: 1.22, dy: -1.6 },
  xmas_r_beanie: { w: 1.08, h: 1.14, dy: 0.5 },
};

export function quayHatVars(character, rank = 'rookie', hatId = '') {
  const key = character === 'short' ? `hero-${rank || 'rookie'}` : (character || 'glasses');
  const base = QUAY_HEAD_ANCHORS[key] || QUAY_HEAD_ANCHORS.glasses;
  const tune = HAT_SHAPE_TUNING[hatId] || { w: 1, h: 1, dy: 0 };
  const isHero = key.startsWith('hero-');
  const yShift = tune.dy * (isHero ? 1.35 : 0.85);
  return {
    '--hat-x': `${base.x}%`,
    '--hat-y': `${(base.y + yShift).toFixed(2)}%`,
    '--hat-w': `${(base.w * tune.w).toFixed(1)}%`,
    '--hat-h': `${(base.h * tune.h).toFixed(1)}%`,
  };
}
