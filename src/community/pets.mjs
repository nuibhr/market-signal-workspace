import { companionById as PET_COMPANION_CATALOG, stageTitleForLevel } from './progression.mjs';
export { companionById as PET_COMPANION_CATALOG, stageTitleForLevel } from './progression.mjs';
import { randomUUID } from 'node:crypto';
import { storage, operation } from '../storage/database.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { isDemoIdentity } from '../membership/demo-policy.mjs';
import { resolveMemberContext } from './plaza-access.mjs';
import { isPetUnlocked } from './progression.mjs';
import { bangkokDayKey, levelFromDays } from './scan-level.mjs';
import { readAppearance } from './appearance.mjs';

const fail = (code, status = 400) => {
  throw new RequestError(code, status);
};

export const PET_COOLDOWNS = {
  pet: 3 * 3600 * 1000,   // 3 ชั่วโมง (+2🪙 ฟรี)
  feed: 2 * 3600 * 1000,  // 2 ชั่วโมง (-10🪙)
  train: 4 * 3600 * 1000, // 4 ชั่วโมง (-20🪙)
};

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

// Execute before the wardrobe upsert in the same transaction. A legacy resident
// can keep an independently raised companion until they explicitly switch it.
export function companionEquipmentOperation(memberId, species, explicit, now) {
  if (species === 'none') return null;
  const pet = PET_COMPANION_CATALOG[species];
  return operation(`INSERT INTO community_pet_companions(member_id,pet_type,pet_name,updated_at)
    SELECT ?,?,?,? WHERE ? OR ? <> COALESCE((SELECT CASE WHEN json_valid(appearance) THEN json_extract(appearance,'$.pet') END
                                              FROM community_avatars WHERE member_id=?),'cat')
    ON CONFLICT(member_id) DO UPDATE SET pet_type=excluded.pet_type`,
    memberId,pet.id,pet.defaultName,now,explicit ? 1 : 0,pet.id,memberId);
}

// Older clients used the rename form to select a species. Changing species there
// follows the same unlocks and updates only the avatar's pet field.
async function renameCompanion(actor, row, name, species, now) {
  const cleaned = String(name || '').trim().slice(0,24);
  if (cleaned.length < 2) fail('PET_NAME_TOO_SHORT',400);
  const changes = [];
  const switching = species !== undefined && species !== row.pet_type;
  if (switching) {
    if (!Object.hasOwn(PET_COMPANION_CATALOG,species)) fail('INVALID_PET_TYPE',400);
    const [ctx,days,owned,avatar] = await Promise.all([
      resolveMemberContext(actor),
      storage.first('SELECT COUNT(*) AS n FROM community_scan_days WHERE member_id=?',actor.id),
      storage.all("SELECT item_id FROM community_owned_items WHERE member_id=? AND item_type='pet'",actor.id),
      storage.first('SELECT appearance FROM community_avatars WHERE member_id=?',actor.id),
    ]);
    if (!ctx || !isPetUnlocked(species,{level:levelFromDays(days.n).level,isVip:ctx.isVip,gmKind:ctx.gm.kind,
      ownedItems:owned.map(r=>'pet:'+r.item_id)})) fail('PET_LOCKED',403);
    const fallback = JSON.stringify({...readAppearance(avatar?.appearance),pet:species});
    changes.push(operation(`INSERT INTO community_avatars(member_id,appearance,seen) VALUES(?,?,?)
      ON CONFLICT(member_id) DO UPDATE SET appearance=json_set(
        CASE WHEN json_valid(appearance) THEN CASE WHEN json_extract(appearance,'$.character') IS NOT NULL THEN appearance ELSE excluded.appearance END ELSE excluded.appearance END,
        '$.pet',?),seen=excluded.seen`,actor.id,fallback,now,species));
    changes.push(operation('UPDATE community_pet_companions SET pet_name=?,pet_type=? WHERE member_id=?',cleaned,species,actor.id));
  } else {
    changes.push(operation('UPDATE community_pet_companions SET pet_name=? WHERE member_id=?',cleaned,actor.id));
  }
  await storage.batch(changes);
  return {ok:true,action:'rename',feedback:`ตั้งชื่อคู่หูเป็น “${cleaned}” แล้ว`,earnedCoins:0,spentCoins:0,pet:await getPetCompanionState(actor.id,now)};
}

const careActions = {
  pet: { column:'last_petted_at', exp:15, hunger:0, mood:15, coins:2, kind:'pet:care', label:'ลูบหัว', cooldown:'PET_COOLDOWN' },
  feed: { column:'last_fed_at', exp:25, hunger:35, mood:15, coins:-10, kind:'pet:feed', label:'ให้อาหาร', cooldown:'FEED_COOLDOWN' },
  train: { column:'last_trained_at', exp:55, hunger:-10, mood:20, coins:-20, kind:'pet:train', label:'ฝึก', cooldown:'TRAIN_COOLDOWN' },
};

export async function interactWithPet(actor, {action,petName,petType}={},now=Date.now()) {
  if (!actor) fail('LOGIN_REQUIRED',401);
  if (actor.demo || isDemoIdentity(actor)) fail('DEMO_READ_ONLY',403);
  const member = await storage.first('SELECT id FROM members WHERE id=?',actor.id);
  if (!member) fail('LOGIN_REQUIRED',401);
  const row = await ensurePetRow(member.id,now);
  if (action === 'rename') return renameCompanion(actor,row,petName,petType,now);
  if (!Object.hasOwn(careActions,action)) fail('INVALID_PET_ACTION',400);
  const move = careActions[action];
  if (row[move.column] && now < row[move.column]+PET_COOLDOWNS[action]) fail(move.cooldown,429);
  const day = bangkokDayKey(now);
  const latest = Math.max(row.last_petted_at,row.last_fed_at,row.last_trained_at);
  const streak = row.care_streak + (latest && bangkokDayKey(latest)===day ? 0 : 1);
  const stats = decayStats(row,now);
  const exp = row.exp + move.exp;
  const receipt = randomUUID();
  const ts = new Date(now).toISOString();
  const ref = action==='pet' ? day+':'+Math.floor(now/PET_COOLDOWNS.pet) : day+':'+now;
  // One ledger receipt gates both writes. Repeated taps or another tab changing
  // EXP cannot spend twice or overwrite an equipped species or a nickname.
  const [ , entry, , , wallet ] = await storage.batch([
    operation('INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,0,0,?)',member.id,ts),
    operation(`INSERT INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at)
      SELECT ?,w.member_id,?,w.balance+?,?,?,?,? FROM community_coin_wallets w
      JOIN community_pet_companions p ON p.member_id=w.member_id
      WHERE w.member_id=? AND w.balance>=? AND p.exp=? AND p.${move.column}=?
      AND NOT EXISTS(SELECT 1 FROM community_coin_ledger WHERE member_id=w.member_id AND kind=? AND ref_id=?)`,
      receipt,move.coins,move.coins,move.kind,ref,move.label,ts,member.id,Math.max(0,-move.coins),row.exp,row[move.column],move.kind,ref),
    operation('UPDATE community_coin_wallets SET balance=balance+?,lifetime_earned=lifetime_earned+?,updated_at=? WHERE member_id=? AND EXISTS(SELECT 1 FROM community_coin_ledger WHERE id=?)',
      move.coins,Math.max(0,move.coins),ts,member.id,receipt),
    operation(`UPDATE community_pet_companions SET exp=?,level=?,hunger=?,mood=?,care_streak=?,${move.column}=?,updated_at=?
      WHERE member_id=? AND EXISTS(SELECT 1 FROM community_coin_ledger WHERE id=?)`,
      exp,levelFromPetExp(exp).level,clampStat(stats.hunger+move.hunger),clampStat(stats.mood+move.mood,25),streak,now,now,member.id,receipt),
    operation('SELECT balance FROM community_coin_wallets WHERE member_id=?',member.id),
  ]);
  if (!entry.changes) {
    const current = await storage.first('SELECT * FROM community_pet_companions WHERE member_id=?',member.id);
    if (current[move.column] && now < current[move.column]+PET_COOLDOWNS[action]) fail(move.cooldown,429);
    if (wallet.results[0].balance < -move.coins) fail('INSUFFICIENT_COINS',402);
    fail('PET_STATE_CHANGED',409);
  }
  const pet = await getPetCompanionState(member.id,now);
  return { ok:true,action,feedback:`${move.label}${pet.petName}แล้ว · +${move.exp} EXP`,
    earnedCoins:Math.max(0,move.coins),spentCoins:Math.max(0,-move.coins),pet };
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
