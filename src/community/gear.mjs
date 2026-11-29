export const BOX_PRICE = 45;
export const gearTiers = [
  { id: 'common', name: 'สามัญ', price: 30, weight: 60, color: '#bad2c4' },
  { id: 'rare', name: 'หายาก', price: 80, weight: 27, color: '#83c9ff' },
  { id: 'epic', name: 'มหากาพย์', price: 160, weight: 10, color: '#d1a7ff' },
  { id: 'legend', name: 'ตำนาน', price: 320, weight: 3, color: '#ffd67c' },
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
  slot, id, name, tier: gearTiers[tier], key: slot + ':' + id, image: '/community/gear/' + id + '.svg',
}));
export const gearById = new Map(gear.map(item => [item.id, item]));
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
