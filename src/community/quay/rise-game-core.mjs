import { randomInt, randomUUID } from 'node:crypto';
import { storage } from '../../storage/database.mjs';
import { RequestError } from '../../security/request-guard.mjs';
import { cityDay } from './market-exercise.mjs';
import { profileIdForPublicId } from './players.mjs';
import {
  ACTIVE_GACHA_SEASON,
  FUSION_BY_FROM,
  GACHA_BY_ID,
  GACHA_POOL,
  LIMIT_BREAK_COIN_COST,
  LIMIT_BREAK_MAX_STARS,
  SALVAGE_VALUES,
  SEASON_PASS_EXP_PER_LEVEL,
  SEASON_PASS_MAX_LEVEL,
  SEASON_PASS_TIERS,
  playerLevelFromTotalExp,
  rankForLevel,
  refineTierFor,
} from './rise-gacha-catalog.mjs';

const fail = (code, status = 409) => { throw new RequestError(code, status); };
const monthKey = (now = Date.now()) => cityDay(now).slice(0, 7);

async function hasTable(name) {
  try {
    return Boolean(await storage.first("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", name));
  } catch {
    return false;
  }
}

export async function resolveActorName(identity) {
  if (!identity) return 'นักลงทุนปริศนา';
  try {
    if (!identity.guest && identity.member?.id) {
      const av = await storage.first('SELECT appearance FROM community_avatars WHERE member_id=?', identity.member.id);
      if (av?.appearance) {
        const parsed = JSON.parse(av.appearance);
        if (parsed?.alias) return String(parsed.alias).slice(0, 24);
      }
      if (identity.member.display_name) return String(identity.member.display_name).slice(0, 24);
    }
    const qp = await storage.first('SELECT guest_look FROM quay_profiles WHERE id=?', identity.id);
    if (qp?.guest_look) {
      const parsed = JSON.parse(qp.guest_look);
      if (parsed?.alias) return String(parsed.alias).slice(0, 24);
    }
  } catch {}
  return 'นักเดินทาง';
}

export async function recordWorldBroadcast({ channel = 1, kind, actorName, message, now = Date.now() }) {
  try {
    await storage.run(
      'INSERT INTO quay_rise_broadcasts(id,channel,kind,actor_name,message,created_at) VALUES(?,?,?,?,?,?)',
      randomUUID(),
      Number(channel) || 1,
      kind,
      String(actorName || 'นักลงทุน').slice(0, 32),
      String(message || '').slice(0, 180),
      now
    );
  } catch {}
}

export async function recentWorldBroadcasts(limit = 8) {
  try {
    return await storage.all(
      'SELECT id,channel,kind,actor_name AS actorName,message,created_at AS createdAt FROM quay_rise_broadcasts ORDER BY created_at DESC LIMIT ?',
      limit
    );
  } catch {
    return [];
  }
}

export async function addSeasonPassExp(identity, expDelta, now = Date.now()) {
  const delta = Math.max(0, Math.round(Number(expDelta) || 0));
  if (!delta || !identity?.id) return;
  const seasonMonth = monthKey(now);
  try {
    await storage.run(
      `INSERT INTO quay_rise_season_pass(profile,season_month,pass_exp,claimed_free,claimed_vip,updated_at)
       VALUES(?,?,?,'[]','[]',?)
       ON CONFLICT(profile,season_month) DO UPDATE SET pass_exp=pass_exp+excluded.pass_exp,updated_at=excluded.updated_at`,
      identity.id,
      seasonMonth,
      delta,
      now
    );
  } catch {}
}

function parseIntList(raw) {
  try {
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr.map(Number).filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

export async function seasonPassSnapshot(identity, { month = monthKey(), membership, now = Date.now() }) {
  await storage.run(
    "INSERT OR IGNORE INTO quay_rise_season_pass(profile,season_month,pass_exp,claimed_free,claimed_vip,updated_at) VALUES(?,?,0,'[]','[]',?)",
    identity.id,
    month,
    now
  );
  const row = await storage.first(
    'SELECT pass_exp,claimed_free,claimed_vip FROM quay_rise_season_pass WHERE profile=? AND season_month=?',
    identity.id,
    month
  );
  const exp = row?.pass_exp || 0;
  const level = Math.min(SEASON_PASS_MAX_LEVEL, Math.floor(exp / SEASON_PASS_EXP_PER_LEVEL));
  const claimedFree = new Set(parseIntList(row?.claimed_free));
  const claimedVip = new Set(parseIntList(row?.claimed_vip));
  const vipUnlocked = membership?.tier === 'pro';

  const tiers = SEASON_PASS_TIERS.map((t) => ({
    ...t,
    unlocked: level >= t.level,
    freeClaimed: claimedFree.has(t.level),
    freeReady: level >= t.level && !claimedFree.has(t.level),
    vipClaimed: claimedVip.has(t.level),
    vipReady: vipUnlocked && level >= t.level && !claimedVip.has(t.level),
  }));

  const readyCount = tiers.reduce((acc, t) => acc + (t.freeReady ? 1 : 0) + (t.vipReady ? 1 : 0), 0);

  return {
    month,
    exp,
    level,
    maxLevel: SEASON_PASS_MAX_LEVEL,
    expPerLevel: SEASON_PASS_EXP_PER_LEVEL,
    expInCurrentLevel: exp % SEASON_PASS_EXP_PER_LEVEL,
    vipUnlocked,
    readyCount,
    tiers,
  };
}

async function grantAiCredits(identity, credits, reason, now) {
  if (!credits || identity.guest || !identity.member?.id) return;
  if (!(await hasTable('ai_credit_accounts'))) return;
  await storage.run('INSERT OR IGNORE INTO ai_credit_accounts(member_id,balance) VALUES(?,0)', identity.member.id);
  await storage.run('UPDATE ai_credit_accounts SET balance=balance+? WHERE member_id=?', credits, identity.member.id);
  const bal = (await storage.first('SELECT balance FROM ai_credit_accounts WHERE member_id=?', identity.member.id))?.balance ?? credits;
  await storage.run(
    'INSERT INTO ai_credit_events(id,member_id,actor_id,amount,balance_after,reason,created_at) VALUES(?,?,?,?,?,?,?)',
    randomUUID(),
    identity.member.id,
    identity.member.id,
    credits,
    bal,
    reason,
    new Date(now).toISOString()
  );
}

export async function claimSeasonPassRewards(identity, { track, level, claimAll = false, membership, now = Date.now(), adjustUnifiedCoins, addPetExp }) {
  const month = monthKey(now);
  const snap = await seasonPassSnapshot(identity, { month, membership, now });
  const claimedFree = new Set(snap.tiers.filter((t) => t.freeClaimed).map((t) => t.level));
  const claimedVip = new Set(snap.tiers.filter((t) => t.vipClaimed).map((t) => t.level));

  const toClaim = [];
  if (claimAll) {
    for (const t of snap.tiers) {
      if (t.freeReady) toClaim.push({ track: 'free', level: t.level, reward: t.free });
      if (t.vipReady) toClaim.push({ track: 'vip', level: t.level, reward: t.vip });
    }
  } else {
    const t = snap.tiers.find((item) => item.level === Number(level));
    if (!t || !t.unlocked) fail('PASS_TIER_LOCKED', 409);
    if (track === 'vip') {
      if (!snap.vipUnlocked) fail('PASS_VIP_REQUIRED', 403);
      if (t.vipClaimed) fail('PASS_ALREADY_CLAIMED', 409);
      toClaim.push({ track: 'vip', level: t.level, reward: t.vip });
    } else {
      if (t.freeClaimed) fail('PASS_ALREADY_CLAIMED', 409);
      toClaim.push({ track: 'free', level: t.level, reward: t.free });
    }
  }

  if (!toClaim.length) fail('PASS_NOTHING_READY', 409);

  let coins = 0;
  let scrolls = 0;
  let dust = 0;
  let petExp = 0;
  let aiCredits = 0;

  for (const c of toClaim) {
    if (c.track === 'vip') claimedVip.add(c.level);
    else claimedFree.add(c.level);
    coins += c.reward.coins || 0;
    scrolls += c.reward.scrolls || 0;
    dust += c.reward.dust || 0;
    petExp += c.reward.petExp || 0;
    aiCredits += c.reward.aiCredits || 0;
  }

  await storage.run(
    'UPDATE quay_rise_season_pass SET claimed_free=?,claimed_vip=?,updated_at=? WHERE profile=? AND season_month=?',
    JSON.stringify([...claimedFree].sort((a, b) => a - b)),
    JSON.stringify([...claimedVip].sort((a, b) => a - b)),
    now,
    identity.id,
    month
  );

  if (coins > 0 || scrolls > 0) {
    await adjustUnifiedCoins(identity, coins, `season_pass:${month}:${toClaim.length}`, now, scrolls);
  }
  if (dust > 0) {
    await storage.run(
      'INSERT OR IGNORE INTO quay_rise_gacha_state(profile,season_id,total_pulls,pity_ssr,star_dust,updated_at) VALUES(?,?,0,0,0,?)',
      identity.id,
      ACTIVE_GACHA_SEASON.id,
      now
    );
    await storage.run(
      'UPDATE quay_rise_gacha_state SET star_dust=star_dust+?,updated_at=? WHERE profile=? AND season_id=?',
      dust,
      now,
      identity.id,
      ACTIVE_GACHA_SEASON.id
    );
  }
  if (petExp > 0) await addPetExp(identity, petExp, now);
  if (aiCredits > 0) await grantAiCredits(identity, aiCredits, `season_pass_vip:${month}`, now);

  const parts = [];
  if (coins) parts.push(`+${coins} 🪙`);
  if (scrolls) parts.push(`+${scrolls} ใบกันแตก`);
  if (dust) parts.push(`+${dust} MUST`);
  if (aiCredits) parts.push(`+${aiCredits} AI Credit`);

  return {
    claimedCount: toClaim.length,
    coins,
    scrolls,
    dust,
    aiCredits,
    message: `รับรางวัล Season Pass (${toClaim.length} รายการ): ${parts.join(' · ')}!`,
  };
}

async function unlockGachaWearable(identity, item) {
  if (identity.guest || !identity.member?.id) return;
  if (!item?.wearGearId || (item.wearSlot !== 'hat' && item.wearSlot !== 'hand')) return;
  const exists = await storage.first(
    'SELECT 1 AS ok FROM community_gear_unlocks WHERE member_id=? AND item_type=? AND item_id=?',
    identity.member.id,
    item.wearSlot,
    item.wearGearId
  );
  if (exists) return;
  await storage.run(
    `INSERT OR IGNORE INTO community_gear_unlocks(member_id,item_type,item_id,source,request_id,grant_id)
     VALUES(?,?,?,'box',?,?)`,
    identity.member.id,
    item.wearSlot,
    item.wearGearId,
    `gacha:${item.id}:${randomUUID()}`,
    randomUUID()
  );
}

export async function burnDuplicateFusion(identity, fromRarity, now, { adjustUnifiedCoins, actorName }) {
  const recipe = FUSION_BY_FROM.get(String(fromRarity || '').toUpperCase());
  if (!recipe) fail('FUSION_INVALID_RANK', 400);

  const spares = await storage.all(
    'SELECT item_id,count FROM quay_rise_gacha_inventory WHERE profile=? AND rarity=? AND count>1 ORDER BY count DESC, acquired_at ASC',
    identity.id,
    recipe.from
  );
  const totalSpare = spares.reduce((sum, r) => sum + (r.count - 1), 0);
  if (totalSpare < recipe.need) fail('FUSION_NOT_ENOUGH_DUPLICATES', 409);

  // Burn coins atomically first
  await adjustUnifiedCoins(identity, -recipe.coinCost, `dup_fusion:${recipe.from}->${recipe.to}`, now);

  // Consume exactly 3 spare copies (always keeping at least count=1 on every item!)
  let remaining = recipe.need;
  for (const row of spares) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, row.count - 1);
    await storage.run(
      'UPDATE quay_rise_gacha_inventory SET count=count-? WHERE profile=? AND item_id=? AND count>?',
      take,
      identity.id,
      row.item_id,
      take
    );
    remaining -= take;
  }

  await addSeasonPassExp(identity, 25, now);

  const roll = randomInt(0, 100);
  const success = roll < recipe.rate;

  if (!success) {
    await storage.run(
      'INSERT OR IGNORE INTO quay_rise_gacha_state(profile,season_id,total_pulls,pity_ssr,star_dust,updated_at) VALUES(?,?,0,0,0,?)',
      identity.id,
      ACTIVE_GACHA_SEASON.id,
      now
    );
    await storage.run(
      'UPDATE quay_rise_gacha_state SET star_dust=star_dust+?,updated_at=? WHERE profile=? AND season_id=?',
      recipe.failDust,
      now,
      identity.id,
      ACTIVE_GACHA_SEASON.id
    );
    if (recipe.failScrolls > 0) {
      await adjustUnifiedCoins(identity, 0, `dup_fusion_consolation:${recipe.from}`, now, recipe.failScrolls);
    }
    return {
      success: false,
      from: recipe.from,
      to: recipe.to,
      failDust: recipe.failDust,
      failScrolls: recipe.failScrolls,
      message: `หลอม ${recipe.from} → ${recipe.to} พลาด! เผาของซ้ำ 3 ชิ้นแล้ว แต่รับปลอบใจ +${recipe.failDust} MUST${recipe.failScrolls ? ` · +${recipe.failScrolls} ใบกันแตก` : ''}`,
    };
  }

  // Pick a permanent item from target rarity (fallback to any item in target rarity)
  const targetPool = GACHA_POOL.filter((i) => i.rarity === recipe.to && i.slot !== 'consumable');
  const pool = targetPool.length ? targetPool : GACHA_POOL.filter((i) => i.rarity === recipe.to);
  const won = pool[randomInt(0, pool.length)] || GACHA_POOL[0];

  if (won.slot === 'consumable') {
    await adjustUnifiedCoins(identity, 0, `dup_fusion_win:${won.id}`, now, won.effect === 'scrolls_2' ? 2 : 0);
  } else {
    const owned = await storage.first('SELECT count FROM quay_rise_gacha_inventory WHERE profile=? AND item_id=?', identity.id, won.id);
    if (owned) {
      await storage.run('UPDATE quay_rise_gacha_inventory SET count=count+1 WHERE profile=? AND item_id=?', identity.id, won.id);
    } else {
      await storage.run(
        'INSERT INTO quay_rise_gacha_inventory(profile,item_id,rarity,count,equipped,stars,acquired_at) VALUES(?,?,?,1,0,0,?)',
        identity.id,
        won.id,
        won.rarity,
        now
      );
      if (won.slot === 'mount') {
        await storage.run('UPDATE quay_rise_pet_state SET mount_unlocked=1,updated_at=? WHERE profile=?', now, identity.id);
      }
      await unlockGachaWearable(identity, won);
    }
  }

  if (won.rarity === 'SSR' || won.rarity === 'SR') {
    await recordWorldBroadcast({
      kind: 'fusion_high',
      actorName,
      message: `${actorName} หลอมของซ้ำติดแรงค์ [${won.rarity}] ${won.name}!`,
      now,
    });
  }

  return {
    success: true,
    from: recipe.from,
    to: recipe.to,
    won,
    message: `🔥 หลอมสำเร็จ! เผาของซ้ำ ${recipe.from} ×3 → ได้รับ [${won.rarity}] ${won.name}!`,
  };
}

export async function burnDuplicateSalvage(identity, itemId, now, { adjustUnifiedCoins }) {
  const row = await storage.first(
    'SELECT item_id,rarity,count FROM quay_rise_gacha_inventory WHERE profile=? AND item_id=?',
    identity.id,
    String(itemId || '')
  );
  if (!row || row.count <= 1) fail('SALVAGE_NO_DUPLICATE', 409);
  const val = SALVAGE_VALUES[row.rarity] || SALVAGE_VALUES.E;

  const updated = await storage.run(
    'UPDATE quay_rise_gacha_inventory SET count=count-1 WHERE profile=? AND item_id=? AND count>1',
    identity.id,
    row.item_id
  );
  if (!updated.changes) fail('SALVAGE_NO_DUPLICATE', 409);

  await storage.run(
    'INSERT OR IGNORE INTO quay_rise_gacha_state(profile,season_id,total_pulls,pity_ssr,star_dust,updated_at) VALUES(?,?,0,0,0,?)',
    identity.id,
    ACTIVE_GACHA_SEASON.id,
    now
  );
  await storage.run(
    'UPDATE quay_rise_gacha_state SET star_dust=star_dust+?,updated_at=? WHERE profile=? AND season_id=?',
    val.dust,
    now,
    identity.id,
    ACTIVE_GACHA_SEASON.id
  );
  if (val.scrolls > 0) {
    await adjustUnifiedCoins(identity, 0, `salvage:${row.item_id}`, now, val.scrolls);
  }
  await addSeasonPassExp(identity, 15, now);

  const meta = GACHA_BY_ID.get(row.item_id);
  return {
    itemId: row.item_id,
    dust: val.dust,
    scrolls: val.scrolls,
    message: `ย่อยของซ้ำ ${meta?.name || row.item_id} → รับ ${val.label}!`,
  };
}

export async function burnDuplicateLimitBreak(identity, itemId, now, { adjustUnifiedCoins, actorName }) {
  const row = await storage.first(
    'SELECT item_id,rarity,count,stars FROM quay_rise_gacha_inventory WHERE profile=? AND item_id=?',
    identity.id,
    String(itemId || '')
  );
  if (!row || row.count <= 1) fail('LB_NO_DUPLICATE', 409);
  if ((row.stars || 0) >= LIMIT_BREAK_MAX_STARS) fail('LB_MAX_STARS', 409);

  await adjustUnifiedCoins(identity, -LIMIT_BREAK_COIN_COST, `limit_break:${row.item_id}:s${(row.stars || 0) + 1}`, now);
  const updated = await storage.run(
    'UPDATE quay_rise_gacha_inventory SET count=count-1,stars=stars+1 WHERE profile=? AND item_id=? AND count>1 AND stars<?',
    identity.id,
    row.item_id,
    LIMIT_BREAK_MAX_STARS
  );
  if (!updated.changes) fail('LB_NO_DUPLICATE', 409);

  const nextStars = (row.stars || 0) + 1;
  await addSeasonPassExp(identity, 30, now);
  const meta = GACHA_BY_ID.get(row.item_id);

  if (nextStars === LIMIT_BREAK_MAX_STARS) {
    await recordWorldBroadcast({
      kind: 'limit_break_5',
      actorName,
      message: `${actorName} ปลุกพลัง ${meta?.name || row.item_id} ถึงระดับสูงสุด ★5 MAX!`,
      now,
    });
  }

  return {
    itemId: row.item_id,
    stars: nextStars,
    message: `★ ปลุกพลัง ${meta?.name || row.item_id} ขึ้นเป็น ★${nextStars}${nextStars === 5 ? ' MAX!' : ''} (โบนัสรายได้กิจการ Idle +2% ถาวร!)`,
  };
}

export async function inspectPlayerProfile(viewerIdentity, targetProfileId, now = Date.now()) {
  const raw = String(targetProfileId || '').trim();
  const targetId = profileIdForPublicId(raw) || raw;
  if (!targetId) fail('INSPECT_INVALID_TARGET', 400);

  const [qp, rpg, bizCountRow, gachaRows, titleRow, quizRow, cheersRow, cheeredTodayRow] = await Promise.all([
    storage.first('SELECT id,member_id,guest_look FROM quay_profiles WHERE id=?', targetId),
    storage.first('SELECT exp,refine_level,coins FROM quay_rpg_profiles WHERE profile=?', targetId),
    storage.first('SELECT COUNT(*) AS n FROM quay_rise_businesses WHERE profile=?', targetId),
    storage.all('SELECT item_id AS itemId,rarity,stars,count FROM quay_rise_gacha_inventory WHERE profile=? ORDER BY stars DESC, acquired_at DESC', targetId),
    storage.first('SELECT active_title FROM quay_rise_titles WHERE profile=?', targetId),
    storage.first('SELECT total_correct,best_streak FROM quay_rise_quiz_streaks WHERE profile=?', targetId),
    storage.first('SELECT COUNT(*) AS n FROM quay_rise_cheers WHERE to_profile=?', targetId),
    storage.first('SELECT 1 AS ok FROM quay_rise_cheers WHERE from_profile=? AND to_profile=? AND day=?', viewerIdentity.id, targetId, cityDay(now)),
  ]);

  if (!qp) fail('INSPECT_NOT_FOUND', 404);

  let alias = 'นักเดินทาง';
  let look = null;
  if (qp.member_id) {
    const [m, av] = await Promise.all([
      storage.first('SELECT display_name FROM members WHERE id=?', qp.member_id),
      storage.first('SELECT appearance FROM community_avatars WHERE member_id=?', qp.member_id),
    ]);
    if (m?.display_name) alias = m.display_name;
    if (av?.appearance) {
      try {
        look = JSON.parse(av.appearance);
        if (look?.alias) alias = look.alias;
      } catch {}
    }
  } else if (qp.guest_look) {
    try {
      look = JSON.parse(qp.guest_look);
      if (look?.alias) alias = look.alias;
    } catch {}
  }

  const totalExp = (rpg?.exp || 0) + (quizRow?.total_correct || 0) * 35;
  const lv = playerLevelFromTotalExp(totalExp);
  const refineLevel = rpg?.refine_level || 0;
  const topStarItem = gachaRows.find((r) => (r.stars || 0) > 0);
  const totalStars = gachaRows.reduce((acc, r) => acc + (r.stars || 0), 0);

  return {
    profileId: raw,
    isSelf: viewerIdentity.id === targetId,
    alias,
    look,
    level: lv.level,
    rankTitle: rankForLevel(lv.level),
    activeTitle: titleRow?.active_title || 'นักเดินทางมือใหม่',
    refineLevel,
    refineTier: refineTierFor(refineLevel),
    businessesOwned: bizCountRow?.n || 0,
    quizCorrect: quizRow?.total_correct || 0,
    bestStreak: quizRow?.best_streak || 0,
    rareGachaCount: gachaRows.filter((r) => ['SSR', 'SR', 'R'].includes(r.rarity)).length,
    totalStars,
    topStarItem: topStarItem ? { ...topStarItem, name: GACHA_BY_ID.get(topStarItem.itemId)?.name || topStarItem.itemId } : null,
    cheersCount: cheersRow?.n || 0,
    cheeredToday: Boolean(cheeredTodayRow?.ok),
  };
}

export async function cheerPlayerProfile(viewerIdentity, targetProfileId, now = Date.now(), { adjustUnifiedCoins }) {
  const raw = String(targetProfileId || '').trim();
  const targetId = profileIdForPublicId(raw) || raw;
  if (!targetId || targetId === viewerIdentity.id) fail('CHEER_INVALID_TARGET', 400);
  const exists = await storage.first('SELECT 1 AS ok FROM quay_profiles WHERE id=?', targetId);
  if (!exists) fail('INSPECT_NOT_FOUND', 404);

  const day = cityDay(now);
  const ins = await storage.run(
    'INSERT OR IGNORE INTO quay_rise_cheers(from_profile,to_profile,day,created_at) VALUES(?,?,?,?)',
    viewerIdentity.id,
    targetId,
    day,
    now
  );
  if (!ins.changes) fail('CHEER_ALREADY_TODAY', 409);

  await adjustUnifiedCoins(viewerIdentity, 5, `cheer:${targetId}:${day}`, now);
  await addSeasonPassExp(viewerIdentity, 15, now);

  const profile = await inspectPlayerProfile(viewerIdentity, targetId, now);
  return {
    profile,
    message: `ส่งกำลังใจให้ ${profile.alias} แล้ว! (+1 ชื่อเสียงให้เพื่อน · คุณรับ +5 🪙 & +15 Pass EXP)`,
  };
}
