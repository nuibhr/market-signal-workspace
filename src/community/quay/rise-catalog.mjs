// Server-authoritative balance & catalog for NUGAOM WORLD: Rise of Investors (Phase 1)

export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000; // 8-hour offline income cap
export const MAX_BUSINESS_LEVEL = 25;
export const PET_MOUNT_LEVEL = 10;

export const RISE_LANDMARKS = {
  business: { id: 'business', name: 'ย่านกิจการ Idle', x: 417, y: 427, detail: 'สร้างกิจการ อัปเกรด & รีแบรนด์ Prestige เก็บ NUGA Coin อัตโนมัติ' },
  scanner: { id: 'scanner', name: 'ซุ้มสแกนตลาด', x: 1040, y: 330, detail: 'เปิดสแกนหุ้นจริง ไทย / DR / US / TFEX แบบไม่หลุดเกม' },
  arena: { id: 'arena', name: 'สนามประลอง Daily Pick', x: 1120, y: 445, detail: 'โหวต SET 1 คลิก · Daily Pick แท็กด่วน' },
  forge: { id: 'forge', name: 'โรงตีบวก & สไตล์', x: 640, y: 690, detail: 'ตีบวก +0→+10 · ออร่าใต้เท้า · อาวุธสแกน · แต่งตัว' },
  whale: { id: 'whale', name: 'VIP ห้องวาฬ (+7)', x: 1260, y: 515, detail: 'เรดาร์หุ้นที่กลุ่มตีบวก +7 กำลังสแกนสด' },
  gacha: { id: 'gacha', name: 'ตู้กาชาคริสต์มาส', x: 390, y: 625, detail: 'สุ่มของเทศกาล SSR / SR / R / B / C / E + MUST 100% ด้วย NUGA Coin' },
  quiz: { id: 'quiz', name: 'ปราชญ์คำถาม 10 รอบ', x: 865, y: 695, detail: 'ตอบคำถามลงทุนรายชั่วโมง ไม่ทันอดได้ · Streak รับสูงสุด +50 🪙' },
  bench: { id: 'bench', name: 'ม้านั่งริมน้ำ', x: 597, y: 554, detail: 'นั่งพักและสลับโหมดขี่สัตว์เลี้ยง' },
};

export const IDLE_BUSINESSES = [
  {
    id: 'cafe',
    name: 'ร้านกาแฟริมคลอง',
    sector: 'ค้าปลีก & อาหาร (เช่น CPALL, M)',
    unlockCost: 0, // Starter business free to open!
    baseIncomePerHour: 18,
    upgradeBaseCost: 45,
    upgradeGrowth: 1.42,
    managerCost: 120,
    managerBonus: 1.35,
    icon: '☕',
    lesson: 'กระแสเงินสดรายวันสม่ำเสมอคือรากฐานของพอร์ตที่แข็งแรง',
  },
  {
    id: 'mart',
    name: 'ร้านสะดวกซื้อ 24 ชม.',
    sector: 'Modern Trade & โลจิสติกส์',
    unlockCost: 140,
    baseIncomePerHour: 42,
    upgradeBaseCost: 110,
    upgradeGrowth: 1.45,
    managerCost: 300,
    managerBonus: 1.4,
    icon: '🏪',
    lesson: 'ธุรกิจที่คนใช้ซ้ำทุกวันช่วยลดความผันผวนเวลาตลาดแกว่ง',
  },
  {
    id: 'energy',
    name: 'บริษัทพลังงานสะอาด',
    sector: 'สาธารณูปโภค & พลังงาน (เช่น GULF, PTT)',
    unlockCost: 420,
    baseIncomePerHour: 95,
    upgradeBaseCost: 260,
    upgradeGrowth: 1.48,
    managerCost: 650,
    managerBonus: 1.45,
    icon: '⚡',
    lesson: 'โครงสร้างพื้นฐานและปันผลสร้าง Passive Income ระยะยาว',
  },
  {
    id: 'ai_startup',
    name: 'AI Fintech Startup',
    sector: 'เทคโนโลยี & AI (เช่น DELTA, NVDA)',
    unlockCost: 1100,
    baseIncomePerHour: 220,
    upgradeBaseCost: 600,
    upgradeGrowth: 1.5,
    managerCost: 1400,
    managerBonus: 1.5,
    icon: '🤖',
    lesson: 'หุ้นเติบโตให้ผลตอบแทนสูง แต่ต้องคุมความเสี่ยงและจุดคัทเสมอ',
  },
];

export const BUSINESS_BY_ID = new Map(IDLE_BUSINESSES.map((b) => [b.id, b]));

export function businessIncomePerHour(biz, level = 1, hasManager = false) {
  const mult = 1 + (Math.max(1, level) - 1) * 0.45;
  return Math.round(biz.baseIncomePerHour * mult * (hasManager ? biz.managerBonus : 1));
}

export function businessUpgradeCost(biz, level = 1) {
  return Math.round(biz.upgradeBaseCost * Math.pow(biz.upgradeGrowth, Math.max(0, level - 1)));
}

export function computePendingIncome(biz, row, now) {
  if (!row) return 0;
  const elapsed = Math.min(OFFLINE_CAP_MS, Math.max(0, now - (row.collected_at || now)));
  const rate = businessIncomePerHour(biz, row.level, Boolean(row.has_manager));
  return Math.floor((rate * elapsed) / 3600000);
}

// Endless diverse high-dopamine rotating quest pool (1-click instant gratification!)
export const QUEST_POOL = [
  { id: 'vote_set', style: 'market', title: 'ทายทิศทางตลาด SET วันนี้', actionHint: 'กดโหวตเขียวหรือแดงใน 1 คลิก', landmark: 'arena', coins: 20, petExp: 25, target: 1 },
  { id: 'daily_pick', style: 'arena', title: 'ส่งหุ้นเด็ดเข้า Daily Pick', actionHint: 'เลือกหุ้น + แตะแท็กเหตุผลสั้น 1 แท็ก', landmark: 'arena', coins: 30, petExp: 35, target: 1 },
  { id: 'flash_quiz', style: 'pulse', title: 'พิชิตมินิเควสทายหุ้นพุ่ง', actionHint: 'ตอบคำถามสัญญาณตลาดสด 1 คลิก', landmark: 'arena', coins: 25, petExp: 30, target: 1 },
  { id: 'collect_idle', style: 'tycoon', title: 'เก็บรายได้จากกิจการ Idle', actionHint: 'แวะย่านกิจการกดรับ NUGA Coin ที่สะสมไว้', landmark: 'business', coins: 20, petExp: 25, target: 1 },
  { id: 'upgrade_biz', style: 'tycoon', title: 'ขยายกิจการอัปเกรด 1 ขั้น', actionHint: 'อัปเลเวลร้านค้าหรือจ้างผู้จัดการอัตโนมัติ', landmark: 'business', coins: 35, petExp: 40, target: 1 },
  { id: 'scanner_open', style: 'scanner', title: 'เปิดสแกนตลาดจริงในจอเกม', actionHint: 'เข้าซุ้มสแกนตรวจหุ้นไทย / DR / US / TFEX', landmark: 'scanner', coins: 20, petExp: 20, target: 1 },
  { id: 'weapon_scan', style: 'scanner', title: 'กดสแกนด้วยอาวุธคู่ใจ', actionHint: 'สวมอุปกรณ์สแกนแล้วกดสแกน 1 คลิก', landmark: 'forge', coins: 30, petExp: 35, target: 1 },
  { id: 'refine_try', style: 'forge', title: 'ลุยโรงตีบวกอุปกรณ์ 1 ครั้ง', actionHint: 'ตีบวกสะสมออร่าและปลดล็อกห้องวาฬ +7', landmark: 'forge', coins: 25, petExp: 30, target: 1 },
  { id: 'portfolio_guard', style: 'portfolio', title: 'บันทึก/ตรวจจุดคัทพอร์ตจริง', actionHint: 'เพิ่มหุ้นในพอร์ตหรือซิงก์แผนสแกน 1 ตัว', landmark: 'scanner', coins: 30, petExp: 40, target: 1 },
  { id: 'pet_bond', style: 'pet', title: 'ฝึกและพูดคุยกับคู่หูเฝ้าพอร์ต', actionHint: 'ให้อาหาร/ฝึกคู่หูเร่งปลดล็อกร่างสัตว์ขี่', landmark: 'bench', coins: 20, petExp: 45, target: 1 },
  { id: 'social_wave', style: 'social', title: 'ทักทายเพื่อนในลานนักลงทุน', actionHint: 'กดโบกมือหรือเข้าห้องสนทนาในสภา', landmark: 'forge', coins: 15, petExp: 20, target: 1 },
  { id: 'lucky_cat', style: 'idle', title: 'รับเหรียญโชคจากแมวกวัก', actionHint: 'สะสมเวลาในเมืองแล้วกดเก็บ +10 เหรียญ', landmark: 'forge', coins: 20, petExp: 25, target: 1 },
];

export const QUEST_BY_ID = new Map(QUEST_POOL.map((q) => [q.id, q]));

export const COMBO_REWARDS = {
  2: { coins: 30, scrolls: 0, petExp: 40, label: 'คอมโบ 2/4' },
  4: { coins: 80, scrolls: 1, petExp: 100, label: 'คอมโบเต็ม 4/4' },
};

// Built-in daily rotating Flash Mini-Quests (fallback when GM hasn't pinned a custom one)
export const BUILTIN_FLASH_QUESTS = [
  {
    id: 'builtin-breakout-vol',
    symbol: 'SET',
    question: 'หุ้นเบรกแนวต้าน 20 วันพร้อมวอลุ่มสูงกว่าค่าเฉลี่ย 2 เท่า สื่อถึงอะไร?',
    options: ['มีแรงซื้อจริงหนุนการทะลุกรอบ', 'สัญญาณตลาดปิดทำการ', 'ราคาจะไม่ขยับทั้งสัปดาห์'],
    correctIndex: 0,
    rewardCoins: 25,
    explain: 'การเบรกกรอบที่มีวอลุ่มยืนยัน (>1.5–2×) ลดโอกาสเกิด False Break ได้ดีกว่าเบรกแบบไม่มีวอลุ่ม',
  },
  {
    id: 'builtin-risk-1pct',
    symbol: 'RISK',
    question: 'ถ้าพอร์ต 100,000 บาท และคุมความเสี่ยงไม่เกิน 1% ต่อไม้ ขาดทุนสูงสุดต่อแผนควรอยู่ที่เท่าไร?',
    options: ['ไม่เกิน 10,000 บาท', 'ไม่เกิน 1,000 บาท', 'ไม่ต้องตั้งจุดคัท'],
    correctIndex: 1,
    rewardCoins: 25,
    explain: 'จำกัดความเสี่ยง 1% (= 1,000 บาท) ทำให้ต่อให้พลาดติดกันหลายไม้ พอร์ตก็ยังอยู่รอดและกลับมาโตได้',
  },
  {
    id: 'builtin-rr-2r',
    symbol: 'PLAN',
    question: 'แผนเทรดที่มี Risk/Reward 1:2 (2R) หมายความว่าอย่างไร?',
    options: ['ระยะกำไรเป้าหมายเป็น 2 เท่าของระยะตัดขาดทุน', 'ต้องซื้อหุ้น 2 ตัวพร้อมกันเสมอ', 'ถือหุ้นอย่างน้อย 2 ปี'],
    correctIndex: 0,
    rewardCoins: 25,
    explain: 'แผน 2R ช่วยให้แม้ชนะแค่ 40% ของจำนวนครั้งที่เทรด ภาพรวมพอร์ตยังเป็นบวกได้',
  },
  {
    id: 'builtin-dividend-pe',
    symbol: 'VALUE',
    question: 'หุ้นปันผลสูง (Yield > 5%) ที่ดีควรดูอะไรประกอบเพื่อเลี่ยงกับดักปันผล?',
    options: ['ดูเฉพาะชื่อย่อที่จำง่าย', 'ดูกำไรสุทธิ/กระแสเงินสดว่าสม่ำเสมอไม่หดตัว', 'ซื้อเฉพาะวันขึ้น XD'],
    correctIndex: 1,
    rewardCoins: 25,
    explain: 'ปันผลที่ยั่งยืนต้องมาจากกำไรและกระแสเงินสดจริง ไม่ใช่ราคาหุ้นที่ร่วงหนักจน Yield ดูสูงชั่วคราว',
  },
  {
    id: 'builtin-rsi-oversold',
    symbol: 'RSI',
    question: 'เมื่อ RSI ลงต่ำกว่า 30 (Oversold) ข้อควรระวังสำคัญที่สุดคืออะไร?',
    options: ['ราคาสามารถลงต่อได้อีก ควรรอแท่งกลับตัวและตั้ง Stop-Loss', 'ต้องซื้อหมดหน้าตักทันที', 'หุ้นนั้นกำลังจะแตกพาร์'],
    correctIndex: 0,
    rewardCoins: 25,
    explain: 'Oversold บอกว่าแรงขายตึงตัว แต่ในขาลงแรง RSI สามารถค้างต่ำกว่า 30 ได้นาน จึงต้องมีจุดคัทเสมอ',
  },
];

// Monthly Subscription Chest (Pro 399 / Starter 159 / Free preview) — Anti Pay-to-Win!
export const MONTHLY_CHEST_TIERS = {
  pro: {
    id: 'pro',
    label: 'PRO VIP 399฿/ด. (คุ้ม 2 เด้ง)',
    coins: 500,
    scrolls: 2,
    petExp: 150,
    idleBonusPct: 25,
    maxHoldings: 20,
    perkSummary: 'เชื่อมสิทธิ์สมาชิก PRO VIP อัตโนมัติ (ไม่ต้องจ่ายเพิ่ม) · รับ +500 NUGA Coin · +2 ใบกันแตก · +150 Pet XP ทุกเดือน · เฝ้าพอร์ต 20 ตัว · สะสมครบ 3 เดือนปลดล็อกสัตว์ขี่!',
  },
  starter: {
    id: 'starter',
    label: 'BASIC 159฿/ด. (คุ้ม 2 เด้ง)',
    coins: 200,
    scrolls: 1,
    petExp: 80,
    idleBonusPct: 10,
    maxHoldings: 10,
    perkSummary: 'เชื่อมสิทธิ์สมาชิก BASIC อัตโนมัติ (ไม่ต้องจ่ายเพิ่ม) · รับ +200 NUGA Coin · +1 ใบกันแตก · +80 Pet XP ทุกเดือน · เฝ้าพอร์ต 10 ตัว',
  },
  free: {
    id: 'free',
    label: 'สมาชิกทั่วไป (Free)',
    coins: 0,
    scrolls: 0,
    petExp: 0,
    idleBonusPct: 0,
    maxHoldings: 5,
    perkSummary: 'สมัคร PRO VIP 399฿/ด. (หรือเปิดพอร์ตพาร์ทเนอร์ฟรี) ได้คุ้ม 2 เด้ง: ปลดล็อกสแกนหุ้นครบทุกตลาด + รับกล่อง +500 NUGA Coin & 2 ใบกันแตกทุกเดือนในเกม!',
  },
};

export const PET_STAGES = [
  { stage: 1, minLevel: 1, title: 'คู่หูเฝ้าพอร์ต', perk: 'แจ้งเตือนเมื่อพอร์ตแตะจุดคัท (SL) หรือถึงเป้า (TP)' },
  { stage: 2, minLevel: 5, title: 'คู่หูพูดคุยอัจฉริยะ', perk: 'พูดโต้ตอบให้ความรู้การลงทุน + เตือนสัญญาณสแกนบนลาน' },
  { stage: 3, minLevel: PET_MOUNT_LEVEL, title: 'สัตว์ขี่คู่ใจ (Mount)', perk: 'ขึ้นขี่บนลานเดินไวขึ้น +35% พร้อมออร่าทองพิเศษ!' },
];

export const PET_EDU_TIPS = [
  '💡 เจ้านาย! ตั้งจุดคัทลอสไว้ก่อนเข้าซื้อเสมอ จะได้ไม่ติดดอยนะ',
  '💡 วอลุ่มเข้า + ราคาเบรกแนวต้าน สัญญาณชัดกว่าซื้อสวนขาลงเยอะเลย!',
  '💡 อย่าลืมแวะเก็บ NUGA Coin จากย่านกิจการ Idle นะ เก็บครบ 8 ชม. เต็มเพดานแล้ว!',
  '💡 แผน 2R คุมเสี่ยงไม้ละ 1% ช่วยให้พอร์ตอยู่รอดทุกสภาวะตลาดครับเจ้านาย',
  '💡 ซิงก์พอร์ตจริงไว้กับผมสิ ถ้าหุ้นใกล้แตะจุดคัท ผมจะรีบตะโกนบอกทันที!',
  '💡 ตีบวกถึง +7 เปิดห้องวาฬได้นะ ลองเก็บใบกันแตกจากคอมโบเควส 4/4 ดูสิ!',
];

export function petExpForNextLevel(level = 1) {
  return Math.round(80 * Math.pow(1.24, Math.max(0, level - 1)));
}

export function petStageFor(level = 1, mountUnlocked = false) {
  if (mountUnlocked || level >= PET_MOUNT_LEVEL) return PET_STAGES[2];
  if (level >= 5) return PET_STAGES[1];
  return PET_STAGES[0];
}

export const DAILY_PICK_TAGS = [
  'เบรกแนวต้านพร้อมวอลุ่ม',
  'ย่อรับเส้นค่าเฉลี่ย (Pullback)',
  'ปันผลเด่นพื้นฐานแกร่ง',
  'สัญญาณกลับตัว RSI ต่ำ',
  'งบเด่นโมเมนตัมเข้า',
];
