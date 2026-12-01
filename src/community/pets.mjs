import { randomUUID } from 'node:crypto';
import { storage, operation } from '../storage/database.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { bangkokDayKey } from './scan-level.mjs';
import { readAppearance } from './appearance.mjs';
import { creditCoinsOnce } from './economy.mjs';

const fail = (code, status = 400) => {
  throw new RequestError(code, status);
};

export const PET_COMPANION_CATALOG = {
  cat: {
    id: 'cat',
    emoji: '🐱',
    label: 'แมวกวักปันผล',
    defaultName: 'น้องเหมียวปันผล',
    sprite: '/community/pets/pet-cat.webp',
  },
  owl: {
    id: 'owl',
    emoji: '🦉',
    label: 'นกฮูกเฝ้ากราฟ',
    defaultName: 'น้องฮูกสแกนดึก',
    sprite: '/community/pets/pet-owl.webp',
  },
  bull: {
    id: 'bull',
    emoji: '🐂',
    label: 'ลูกกระทิงทอง',
    defaultName: 'น้องกระทิงทะลุแนว',
    sprite: '/community/pets/pet-bull.webp',
  },
};

export const PET_COOLDOWNS = {
  pet: 3 * 3600 * 1000,   // 3 ชั่วโมง (+2🪙 ฟรี)
  feed: 2 * 3600 * 1000,  // 2 ชั่วโมง (-10🪙)
  train: 4 * 3600 * 1000, // 4 ชั่วโมง (-20🪙)
};

export function stageTitleForLevel(level) {
  if (level >= 8) return '👑 ตำนานเฝ้าพอร์ต';
  if (level >= 5) return '⚡ ผู้ช่วยจับเทรนด์';
  if (level >= 3) return '🐾 คู่หูจอมขยัน';
  return '🥚 คู่หูมือใหม่';
}

export function levelFromPetExp(totalExp) {
  const safe = Math.max(0, Number(totalExp || 0));
  const level = Math.min(20, 1 + Math.floor(safe / 100));
  const expInLevel = level >= 20 ? 100 : safe % 100;
  return { level, expInLevel, expToNext: 100 };
}

function clampStat(val, min = 20, max = 100) {
  return Math.max(min, Math.min(max, Math.round(Number(val || 0))));
}

function decayStats(row, now) {
  const updatedAt = Number(row?.updated_at || now);
  const hoursElapsed = Math.max(0, (now - updatedAt) / 3600000);
  const decay = Math.floor(hoursElapsed * 2);
  return {
    hunger: clampStat((row?.hunger ?? 80) - decay, 20, 100),
    mood: clampStat((row?.mood ?? 80) - decay, 25, 100),
  };
}

function defaultGuestPet(now = Date.now()) {
  const cat = PET_COMPANION_CATALOG.cat;
  return {
    memberId: null,
    petType: cat.id,
    petLabel: cat.label,
    petEmoji: cat.emoji,
    petName: cat.defaultName,
    sprite: cat.sprite,
    level: 1,
    exp: 0,
    expInLevel: 0,
    expToNext: 100,
    hunger: 85,
    mood: 90,
    careStreak: 0,
    caredToday: false,
    stageTitle: stageTitleForLevel(1),
    petReady: true,
    feedReady: true,
    trainReady: true,
    cooldowns: { petReadyAt: now, feedReadyAt: now, trainReadyAt: now },
  };
}

function formatPetState(row, now = Date.now()) {
  const type = PET_COMPANION_CATALOG[row.pet_type] ? row.pet_type : 'cat';
  const meta = PET_COMPANION_CATALOG[type];
  const { hunger, mood } = decayStats(row, now);
  const totalExp = Math.max(0, Number(row.exp || 0));
  const { level, expInLevel, expToNext } = levelFromPetExp(totalExp);

  const lastPettedAt = Number(row.last_petted_at || 0);
  const lastFedAt = Number(row.last_fed_at || 0);
  const lastTrainedAt = Number(row.last_trained_at || 0);
  const latestCareAt = Math.max(lastPettedAt, lastFedAt, lastTrainedAt);
  const todayKey = bangkokDayKey(now);
  const caredToday = latestCareAt > 0 && bangkokDayKey(latestCareAt) === todayKey;

  const petReadyAt = lastPettedAt > 0 ? lastPettedAt + PET_COOLDOWNS.pet : now;
  const feedReadyAt = lastFedAt > 0 ? lastFedAt + PET_COOLDOWNS.feed : now;
  const trainReadyAt = lastTrainedAt > 0 ? lastTrainedAt + PET_COOLDOWNS.train : now;

  return {
    memberId: row.member_id,
    petType: type,
    petLabel: meta.label,
    petEmoji: meta.emoji,
    petName: row.pet_name || meta.defaultName,
    sprite: meta.sprite,
    level,
    exp: totalExp,
    expInLevel,
    expToNext,
    hunger,
    mood,
    careStreak: Number(row.care_streak || 0),
    caredToday,
    stageTitle: stageTitleForLevel(level),
    petReady: now >= petReadyAt,
    feedReady: now >= feedReadyAt,
    trainReady: now >= trainReadyAt,
    cooldowns: { petReadyAt, feedReadyAt, trainReadyAt },
  };
}

async function ensurePetRow(memberId, now = Date.now()) {
  const existing = await storage.first('SELECT * FROM community_pet_companions WHERE member_id=?', memberId).catch(() => null);
  if (existing) return existing;

  const avatarRow = await storage.first('SELECT appearance FROM community_avatars WHERE member_id=?', memberId).catch(() => null);
  const appearance = readAppearance(avatarRow?.appearance);
  const initialType = PET_COMPANION_CATALOG[appearance?.pet] ? appearance.pet : 'cat';
  const meta = PET_COMPANION_CATALOG[initialType];

  await storage.run(
    `INSERT OR IGNORE INTO community_pet_companions
      (member_id, pet_type, pet_name, level, exp, hunger, mood, care_streak, last_petted_at, last_fed_at, last_trained_at, updated_at)
     VALUES (?, ?, ?, 1, 0, 82, 85, 0, 0, 0, 0, ?)`,
    memberId,
    initialType,
    meta.defaultName,
    now
  );
  const created = await storage.first('SELECT * FROM community_pet_companions WHERE member_id=?', memberId);
  return created || {
    member_id: memberId,
    pet_type: initialType,
    pet_name: meta.defaultName,
    level: 1,
    exp: 0,
    hunger: 82,
    mood: 85,
    care_streak: 0,
    last_petted_at: 0,
    last_fed_at: 0,
    last_trained_at: 0,
    updated_at: now,
  };
}

export async function getPetCompanionState(memberId, now = Date.now()) {
  if (!memberId) return defaultGuestPet(now);
  const row = await ensurePetRow(memberId, now);
  return formatPetState(row, now);
}

async function debitCoinsForPet(memberId, cost, kind, note, now) {
  const id = randomUUID();
  const ts = new Date(now).toISOString();
  const refId = `${bangkokDayKey(now)}:${now}`;
  const res = await storage.batch([
    operation('SELECT balance FROM community_coin_wallets WHERE member_id=?', memberId),
    operation(
      `INSERT INTO community_coin_ledger(id, member_id, amount, balance_after, kind, ref_id, note, created_at)
       SELECT ?, member_id, ?, balance-?, ?, ?, ?, ? FROM community_coin_wallets
       WHERE member_id=? AND balance>=?`,
      id,
      -cost,
      cost,
      kind,
      refId,
      note,
      ts,
      memberId,
      cost
    ),
    operation(
      `UPDATE community_coin_wallets SET balance=balance-?, updated_at=?
       WHERE member_id=? AND EXISTS(SELECT 1 FROM community_coin_ledger WHERE id=?)`,
      cost,
      ts,
      memberId,
      id
    ),
  ]);
  const debit = res[2];
  if (!debit?.changes) fail('INSUFFICIENT_COINS', 402);
}

export async function interactWithPet(actor, { action, petName, petType } = {}, now = Date.now()) {
  if (!actor) fail('LOGIN_REQUIRED', 401);
  if (actor.demo) fail('DEMO_READ_ONLY', 403);
  const member = await storage.first('SELECT id FROM members WHERE id=?', actor.id);
  if (!member) fail('LOGIN_REQUIRED', 401);

  const row = await ensurePetRow(member.id, now);
  const decayed = decayStats(row, now);
  const currentExp = Math.max(0, Number(row.exp || 0));
  let nextExp = currentExp;
  let nextHunger = decayed.hunger;
  let nextMood = decayed.mood;
  let nextType = PET_COMPANION_CATALOG[row.pet_type] ? row.pet_type : 'cat';
  let nextName = row.pet_name || PET_COMPANION_CATALOG[nextType].defaultName;
  let lastPettedAt = Number(row.last_petted_at || 0);
  let lastFedAt = Number(row.last_fed_at || 0);
  let lastTrainedAt = Number(row.last_trained_at || 0);
  let earnedCoins = 0;
  let spentCoins = 0;
  let feedback = '';

  const latestCareAt = Math.max(lastPettedAt, lastFedAt, lastTrainedAt);
  const todayKey = bangkokDayKey(now);
  const caredTodayBefore = latestCareAt > 0 && bangkokDayKey(latestCareAt) === todayKey;
  let nextStreak = Number(row.care_streak || 0);

  if (action === 'rename') {
    const cleaned = String(petName || '').trim().slice(0, 24);
    if (cleaned.length < 2) fail('PET_NAME_TOO_SHORT', 400);
    nextName = cleaned;
    if (petType && PET_COMPANION_CATALOG[petType]) {
      nextType = petType;
    }
    feedback = `ตั้งชื่อคู่หูเป็น "${nextName}" เรียบร้อย!`;
  } else if (action === 'pet') {
    if (lastPettedAt > 0 && now < lastPettedAt + PET_COOLDOWNS.pet) {
      fail('PET_COOLDOWN', 429);
    }
    lastPettedAt = now;
    nextExp += 15;
    nextMood = clampStat(nextMood + 15, 25, 100);
    const slotKey = `${todayKey}:${Math.floor(now / PET_COOLDOWNS.pet)}`;
    const reward = await creditCoinsOnce(member.id, {
      amount: 2,
      kind: 'pet:care',
      refId: slotKey,
      note: `ลูบหัวสัตว์เลี้ยง ${nextName}`,
    });
    earnedCoins = reward.amount || 0;
    if (!caredTodayBefore) nextStreak += 1;
    feedback = earnedCoins > 0
      ? `ลูบหัว ${nextName} แล้ว! +15 EXP และรับ +${earnedCoins} 🪙`
      : `ลูบหัว ${nextName} แล้ว! +15 EXP · อารมณ์ดีขึ้นมาก`;
  } else if (action === 'feed') {
    if (lastFedAt > 0 && now < lastFedAt + PET_COOLDOWNS.feed) {
      fail('FEED_COOLDOWN', 429);
    }
    await debitCoinsForPet(member.id, 10, 'pet:feed', `ให้อาหารสัตว์เลี้ยง ${nextName}`, now);
    spentCoins = 10;
    lastFedAt = now;
    nextExp += 25;
    nextHunger = clampStat(nextHunger + 35, 20, 100);
    nextMood = clampStat(nextMood + 15, 25, 100);
    if (!caredTodayBefore) nextStreak += 1;
    feedback = `ป้อนขนมให้ ${nextName} อิ่มฟิน! +25 EXP`;
  } else if (action === 'train') {
    if (lastTrainedAt > 0 && now < lastTrainedAt + PET_COOLDOWNS.train) {
      fail('TRAIN_COOLDOWN', 429);
    }
    await debitCoinsForPet(member.id, 20, 'pet:train', `ฝึกสกิลสัตว์เลี้ยง ${nextName}`, now);
    spentCoins = 20;
    lastTrainedAt = now;
    nextExp += 55;
    nextHunger = clampStat(nextHunger - 10, 20, 100);
    nextMood = clampStat(nextMood + 20, 25, 100);
    if (!caredTodayBefore) nextStreak += 1;
    feedback = `ฝึกสกิลเฝ้ากราฟกับ ${nextName} สำเร็จ! +55 EXP`;
  } else {
    fail('INVALID_PET_ACTION', 400);
  }

  const nextLevel = levelFromPetExp(nextExp).level;
  await storage.run(
    `UPDATE community_pet_companions
     SET pet_type=?, pet_name=?, level=?, exp=?, hunger=?, mood=?, care_streak=?,
         last_petted_at=?, last_fed_at=?, last_trained_at=?, updated_at=?
     WHERE member_id=?`,
    nextType,
    nextName,
    nextLevel,
    nextExp,
    nextHunger,
    nextMood,
    nextStreak,
    lastPettedAt,
    lastFedAt,
    lastTrainedAt,
    now,
    member.id
  );

  const updated = await getPetCompanionState(member.id, now);
  return {
    ok: true,
    action,
    feedback,
    earnedCoins,
    spentCoins,
    pet: updated,
  };
}

export async function getTopPetCompanions(limit = 8) {
  const safeLimit = Math.max(1, Math.min(20, Number(limit) || 8));
  const rows = await storage
    .all(
      `SELECT p.*, m.display_name, a.appearance
       FROM community_pet_companions p
       JOIN members m ON m.id = p.member_id
       LEFT JOIN community_avatars a ON a.member_id = p.member_id
       ORDER BY p.level DESC, p.exp DESC, p.care_streak DESC, p.updated_at DESC
       LIMIT ?`,
      safeLimit
    )
    .catch(() => []);

  return rows.map(row => {
    const type = PET_COMPANION_CATALOG[row.pet_type] ? row.pet_type : 'cat';
    const meta = PET_COMPANION_CATALOG[type];
    const appearance = readAppearance(row.appearance);
    return {
      memberId: row.member_id,
      ownerName: appearance?.alias || row.display_name || 'นักออม',
      petType: type,
      petEmoji: meta.emoji,
      petLabel: meta.label,
      petName: row.pet_name || meta.defaultName,
      sprite: meta.sprite,
      level: Number(row.level || 1),
      exp: Number(row.exp || 0),
      careStreak: Number(row.care_streak || 0),
      stageTitle: stageTitleForLevel(Number(row.level || 1)),
    };
  });
}
