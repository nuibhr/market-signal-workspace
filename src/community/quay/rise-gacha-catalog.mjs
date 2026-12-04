// Seasonal Gacha: Exact Rank Ladder SSR -> SR -> R -> B -> C -> E + MUST (100% Season Token)
// 3-Year Exponential Leveling (Lv.1 -> Lv.99), Anti-Inflation Burn Sinks, Titles & Refining Auras

export const ACTIVE_GACHA_SEASON = {
  id: 'xmas-2026',
  name: 'ตู้กาชาเทศกาลคริสต์มาส 2026',
  subtitle: 'ใช้เฉพาะ NUGA Coin ในเกม (ห้ามใช้เงินจริง) · ทุกครั้งที่เปิดรับการันตี MUST +10 เหรียญเทศกาล 100%!',
  pullCost: 80,
  mustTokenPerPull: 10,
  pityThreshold: 30,
};

export const GACHA_RARITIES = {
  SSR: { id: 'SSR', label: 'SSR', name: 'ตำนานสูงสุด', rate: 0.15, color: '#fbbf24', dupDust: 400, dupRefund: 120 },
  SR: { id: 'SR', label: 'SR', name: 'แรร์บน', rate: 0.65, color: '#34d399', dupDust: 200, dupRefund: 80 },
  R: { id: 'R', label: 'R', name: 'หายาก', rate: 2.20, color: '#c084fc', dupDust: 90, dupRefund: 45 },
  B: { id: 'B', label: 'B', name: 'ระดับกลาง', rate: 7.00, color: '#60a5fa', dupDust: 40, dupRefund: 25 },
  C: { id: 'C', label: 'C', name: 'บัฟ & แฟชั่น', rate: 25.00, color: '#38bdf8', dupDust: 15, dupRefund: 15 },
  E: { id: 'E', label: 'E', name: 'ของเกลือประจำตู้', rate: 65.00, color: '#94a3b8', dupDust: 5, dupRefund: 10 },
};

export const GACHA_POOL = [
  // SSR (0.15%)
  { id: 'xmas_gold_crown', rarity: 'SSR', slot: 'hat', wearSlot: 'hat', wearGearId: 'xmas_gold_crown', name: 'มงกุฎทองคำคริสต์มาส 2026', detail: 'ระดับสูงสุด SSR (0.15%) สวมบนหัวได้จริงพร้อมออร่าทองคำ Limited!', image: '/community/gear/xmas_gold_crown.webp', dustCost: 1200 },
  // SR (0.65%)
  { id: 'xmas_nm_reindeer', rarity: 'SR', slot: 'mount', name: 'กวางเรนเดียร์ทองคำ (สัตว์ขี่ SR)', detail: 'สัตว์ขี่เกราะทองคริสต์มาส ปลดล็อกสิทธิ์ขึ้นขี่บนลานทันที!', image: '/community/quay/gacha/xmas-nm-reindeer.png', dustCost: 700 },
  // R (2.20%)
  { id: 'xmas_ssr_armor', rarity: 'R', slot: 'costume', wearSlot: 'mantle', name: 'เสื้อคลุมนายทุนหิมะ', detail: 'ผ้าคลุมไหล่กำมะหยี่มรกต-แดงขลิบขนสัตว์ สวมบนตัวละครได้จริง!', image: '/community/gear/xmas_noble_wear.webp', dustCost: 350 },
  { id: 'xmas_ssr_phoenix', rarity: 'R', slot: 'hat', wearSlot: 'hat', wearGearId: 'phoenix', name: 'มงกุฎหงส์เพลิงคริสต์มาส', detail: 'มงกุฎทองปีกหงส์ฝังทับทิม สวมบนหัวได้จริงพร้อมออร่า!', image: '/community/gear/phoenix.webp', dustCost: 350 },
  // B (7.00%)
  { id: 'xmas_sr_staff', rarity: 'B', slot: 'hand', wearSlot: 'hand', wearGearId: 'xmas_sr_staff', name: 'ดาบผลึกแคนดี้คริสต์มาส', detail: 'ดาบคริสตัลน้ำแข็งสลักเกล็ดหิมะทองคำ สวมถือในมือได้จริง!', image: '/community/gear/xmas_sr_staff.webp', dustCost: 160 },
  { id: 'xmas_sr_scrolls', rarity: 'B', slot: 'consumable', effect: 'scrolls_2', name: 'แพ็กใบกันแตกตีบวก ×2', detail: 'รับทันที +2 ใบกันแตก ป้องกันระดับตีบวกแตกช่วง +5 ถึง +10', image: '/community/quay/rpg/scroll.webp', dustCost: 140 },
  { id: 'xmas_sr_captain', rarity: 'B', slot: 'hat', wearSlot: 'hat', wearGearId: 'captain', name: 'หมวกกัปตันฤดูหนาว', detail: 'หมวกกัปตันสีครามประดับสมอทองเหลือง สวมได้จริง (ไร้แสง)', image: '/community/gear/captain.webp', dustCost: 160 },
  // C (25.00%)
  { id: 'xmas_r_petfood', rarity: 'C', slot: 'consumable', effect: 'pet_exp_120', name: 'ขนมคู่หูเกรดพรีเมียม (+120 XP)', detail: 'เพิ่ม Pet EXP ทันที +120 เร่งปั้นคู่หูสู่ร่างสัตว์ขี่', image: '/community/quay/rpg/cat.webp', dustCost: 60 },
  { id: 'xmas_r_beanie', rarity: 'C', slot: 'hat', wearSlot: 'hat', wearGearId: 'xmas_r_beanie', name: 'หมวกไหมพรมซานต้าถัก', detail: 'หมวกไหมพรมถักอุ่นๆ สวมบนหัวได้จริง (ผ้าด้านไร้แสง)', image: '/community/gear/xmas_r_beanie.webp', dustCost: 70 },
  { id: 'xmas_r_scarf', rarity: 'C', slot: 'hat', wearSlot: 'hat', wearGearId: 'headband', name: 'ผ้าคาดหน้าหนาว', detail: 'ผ้าคาดฝ้ายสีคราม สวมบนหัวได้จริง (ผ้าด้านไร้แสง)', image: '/community/gear/headband.webp', dustCost: 70 },
  // E (65.00% — ของเกลือประจำตู้)
  { id: 'xmas_c_cocoa', rarity: 'E', slot: 'consumable', effect: 'pet_exp_15', name: 'แก้วโกโก้อุ่น (+15 Pet XP)', detail: 'ของเกลือประจำตู้! อุ่นท้องพร้อมเพิ่ม Pet EXP +15 ทันที', image: '/community/gear/mug.webp', dustCost: 30 },
  { id: 'xmas_c_rebate', rarity: 'E', slot: 'consumable', effect: 'coins_20', name: 'คูปองคืนทุนเทศกาล (+20 🪙)', detail: 'คืน NUGA Coin ทันที +20 เหรียญ ไว้ลุยรอบต่อไป', image: '/community/quay/item-compass.webp', dustCost: 30 },
  { id: 'xmas_c_lantern', rarity: 'E', slot: 'hand', wearSlot: 'hand', wearGearId: 'lantern', name: 'ตะเกียงไฟต้นสน', detail: 'ตะเกียงเหล็กเก่าแบบพกพา สวมถือในมือได้จริง (ผิวด้านไร้แสง)', image: '/community/gear/lantern.webp', dustCost: 40 },
];

export const GACHA_BY_ID = new Map(GACHA_POOL.map((i) => [i.id, i]));

export function rollGachaRarity(rollPct, pityR = 0) {
  if (pityR >= ACTIVE_GACHA_SEASON.pityThreshold - 1) {
    // 30-pull pity guarantees R / SR / SSR
    const scaled = rollPct % 3.0;
    if (scaled < 0.15) return 'SSR';
    if (scaled < 0.80) return 'SR';
    return 'R';
  }
  if (rollPct < 0.15) return 'SSR';
  if (rollPct < 0.80) return 'SR';
  if (rollPct < 3.00) return 'R';
  if (rollPct < 10.00) return 'B';
  if (rollPct < 35.00) return 'C';
  return 'E';
}

// Real 3-Year Anti-Inflation Coin Burn Store
export const BURN_UTILITY_ITEMS = [
  { id: 'ai_credits_3', name: 'เครดิตถาม AI Research +3 ครั้ง', cost: 300, detail: 'เบิร์น NUGA Coin แลกเครดิตถาม AI จริงในระบบ (เข้าบัญชีทันที)', badge: 'ใช้งานจริง' },
  { id: 'protect_scroll_1', name: 'ใบกันแตกตีบวก +1 ใบ', cost: 150, detail: 'ป้องกันอาวุธลดขั้น/แตกเวลาตีบวก +5 ถึง +10', badge: 'จำเป็นมาก!' },
];

export const PRESTIGE_MIN_LEVEL = 10;
export const PRESTIGE_BASE_COST = 1500;
export function prestigeCostFor(prestige = 0) {
  return Math.round(PRESTIGE_BASE_COST * Math.pow(1.8, prestige));
}

// Refining +0 -> +10 Clear Benefits & Map Auras
export const REFINE_TIERS = [
  { min: 0, max: 0, id: 'none', name: 'เริ่มต้น (+0)', aura: 'ยังไม่มีออร่า', perk: 'ตีบวก +1 ถึง +4 โซนปลอดภัย (ไม่แตก!)' },
  { min: 1, max: 3, id: 'emerald', name: 'ออร่ามรกต (+1 ถึง +3)', aura: 'วงแสงมรกตใต้เท้าบนลาน', perk: 'โบนัสเหรียญเควสรายวัน +5%' },
  { min: 4, max: 6, id: 'sapphire', name: 'ออร่าไพลิน (+4 ถึง +6)', aura: 'วงแสงไพลินเรืองรองบนลาน', perk: 'ลดค่าอัปเกรดกิจการ Idle -5% (+5 ขึ้นไปเริ่มลุ้นลดขั้น)' },
  { min: 7, max: 9, id: 'gold-flame', name: 'ออร่าเพลิงทอง (+7 ถึง +9)', aura: 'ออร่าเพลิงทองคำบนลาน', perk: 'ปลดล็อกซุ้ม "VIP ห้องวาฬ (+7)" บนลานจริง! (พลาดแตกกลับ +4/+0 หากไร้ใบกันแตก)' },
  { min: 10, max: 10, id: 'mythic', name: 'ออร่าจักรวาล (+10 สูงสุด)', aura: 'ออร่าจักรวาล + ฉายา Master Forger', perk: 'เกียรติยศสูงสุดบนลาน + เข้าห้องวาฬ VIP + โบนัสทุกสาย' },
];

export function refineTierFor(level = 0) {
  return REFINE_TIERS.find((t) => level >= t.min && level <= t.max) || REFINE_TIERS[0];
}

// Unlockable Player Titles (ฉายา) + 3-Year Exponential Leveling (Lv.1 -> Lv.99)
export const RISE_TITLES = [
  { id: 'นักเดินทางมือใหม่', req: 'ฟรีตั้งแต่เริ่มเข้าเมือง' },
  { id: 'เถ้าแก่ย่านกิจการ', req: 'เปิดกิจการ Idle ครบ 2 แห่งขึ้นไป' },
  { id: 'นักปราชญ์ตอบไว', req: 'ตอบคำถามรอบเวลาถูกสะสม ≥ 5 ข้อ' },
  { id: 'เจ้าแห่งสตรีค', req: 'ตอบคำถามต่อเนื่อง Streak ≥ 5 รอบ' },
  { id: 'นักสแกนห้องวาฬ +7', req: 'ตีบวกอุปกรณ์ถึง +7 ขึ้นไป' },
  { id: 'Master Forger +10', req: 'ตีบวกอุปกรณ์ถึง +10 สูงสุด' },
  { id: 'ผู้พิทักษ์พอร์ต', req: 'บันทึกหุ้นซิงก์จุดคัทกับคู่หู ≥ 1 ตัว' },
  { id: 'ตำนานคริสต์มาส SSR', req: 'สุ่มได้ของระดับ SR หรือ SSR จากตู้กาชาคริสต์มาส' },
  { id: 'นักปลุกพลัง ★5', req: 'ปลุกพลังไอเทมกาชาด้วยของซ้ำจนครบ ★5 MAX' },
  { id: 'สมาชิก VIP คุ้ม 2 เด้ง', req: 'สมาชิก PRO VIP 399฿ หรือพอร์ตพาร์ทเนอร์' },
  { id: 'ตำนาน Lv.99 แห่ง NUGAOM', req: 'สะสมประสบการณ์จนถึง Lv.99' },
];

export const MAX_PLAYER_LEVEL = 99;
export function expForPlayerLevel(level = 1) {
  return Math.round(100 * Math.pow(1.125, Math.max(0, level - 1)));
}

export function playerLevelFromTotalExp(totalExp = 0) {
  let lv = 1;
  let rem = Math.max(0, Math.floor(totalExp));
  while (lv < MAX_PLAYER_LEVEL) {
    const need = expForPlayerLevel(lv);
    if (rem < need) return { level: lv, expInLevel: rem, nextLevelExp: need };
    rem -= need;
    lv += 1;
  }
  return { level: MAX_PLAYER_LEVEL, expInLevel: rem, nextLevelExp: expForPlayerLevel(MAX_PLAYER_LEVEL) };
}

export const PLAYER_RANKS = [
  { minLevel: 1, title: 'Beginner' },
  { minLevel: 5, title: 'Saver' },
  { minLevel: 12, title: 'Investor' },
  { minLevel: 25, title: 'Strategist' },
  { minLevel: 40, title: 'Professional' },
  { minLevel: 55, title: 'Wealth Builder' },
  { minLevel: 75, title: 'Tycoon' },
  { minLevel: 99, title: 'Market Legend' },
];

export function rankForLevel(level = 1) {
  let out = PLAYER_RANKS[0].title;
  for (const r of PLAYER_RANKS) if (level >= r.minLevel) out = r.title;
  return out;
}

// Duplicate Burn Forge: 3x Fusion Rank-Up, Salvage -> Scrolls & MUST, Limit Break ★1..★5
export const FUSION_RECIPES = [
  { from: 'E', to: 'C', need: 3, coinCost: 30, rate: 100, failDust: 35, failScrolls: 0 },
  { from: 'C', to: 'B', need: 3, coinCost: 60, rate: 85, failDust: 60, failScrolls: 0 },
  { from: 'B', to: 'R', need: 3, coinCost: 120, rate: 70, failDust: 100, failScrolls: 1 },
  { from: 'R', to: 'SR', need: 3, coinCost: 250, rate: 50, failDust: 180, failScrolls: 2 },
  { from: 'SR', to: 'SSR', need: 3, coinCost: 500, rate: 30, failDust: 300, failScrolls: 3 },
];
export const FUSION_BY_FROM = new Map(FUSION_RECIPES.map((r) => [r.from, r]));

export const SALVAGE_VALUES = {
  E: { dust: 15, scrolls: 0, label: '+15 เหรียญ MUST' },
  C: { dust: 35, scrolls: 0, label: '+35 เหรียญ MUST' },
  B: { dust: 30, scrolls: 1, label: '+1 ใบกันแตก · +30 MUST' },
  R: { dust: 80, scrolls: 2, label: '+2 ใบกันแตก · +80 MUST' },
  SR: { dust: 180, scrolls: 4, label: '+4 ใบกันแตก · +180 MUST' },
  SSR: { dust: 400, scrolls: 8, label: '+8 ใบกันแตก · +400 MUST' },
};

export const LIMIT_BREAK_MAX_STARS = 5;
export const LIMIT_BREAK_COIN_COST = 50; // Burns 1 duplicate + 50 coins -> +1 Star (+2% Idle bonus/star, cap +20%)

// Monthly Season Pass (Lv.1 -> Lv.30) — Free Track + Auto-Unlocked PRO VIP 399฿ Track!
export const SEASON_PASS_EXP_PER_LEVEL = 100;
export const SEASON_PASS_MAX_LEVEL = 30;
export const SEASON_PASS_TIERS = Array.from({ length: SEASON_PASS_MAX_LEVEL }, (_, idx) => {
  const level = idx + 1;
  const free = level % 10 === 0
    ? { label: `+120 🪙 · +1 ใบกันแตก · +30 MUST`, coins: 120, scrolls: 1, dust: 30, petExp: 40, aiCredits: 0 }
    : level % 5 === 0
      ? { label: `+60 🪙 · +1 ใบกันแตก`, coins: 60, scrolls: 1, dust: 10, petExp: 30, aiCredits: 0 }
      : { label: `+${25 + (level % 4) * 5} 🪙 · +20 Pet XP`, coins: 25 + (level % 4) * 5, scrolls: 0, dust: 5, petExp: 20, aiCredits: 0 };

  const vip = level === 30
    ? { label: `+300 🪙 · +3 ใบกันแตก · +100 MUST · +2 AI Credit`, coins: 300, scrolls: 3, dust: 100, petExp: 120, aiCredits: 2 }
    : level === 15
      ? { label: `+180 🪙 · +2 ใบกันแตก · +50 MUST · +1 AI Credit`, coins: 180, scrolls: 2, dust: 50, petExp: 80, aiCredits: 1 }
      : level % 5 === 0
        ? { label: `+100 🪙 · +1 ใบกันแตก · +25 MUST`, coins: 100, scrolls: 1, dust: 25, petExp: 50, aiCredits: 0 }
        : { label: `+40 🪙 · +10 MUST`, coins: 40, scrolls: 0, dust: 10, petExp: 25, aiCredits: 0 };

  return { level, expRequired: level * SEASON_PASS_EXP_PER_LEVEL, free, vip };
});
