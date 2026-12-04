import { randomInt, randomUUID } from 'node:crypto';
import { storage } from '../../storage/database.mjs';
import { RequestError } from '../../security/request-guard.mjs';
import {
  INVESTING_QUIZ_BANK,
  QUIZ_ROUNDS_PER_DAY,
  questionForRound,
  quizScheduleState,
  rewardForStreak,
} from './rise-quiz-bank.mjs';
import {
  ACTIVE_GACHA_SEASON,
  BURN_UTILITY_ITEMS,
  FUSION_RECIPES,
  GACHA_BY_ID,
  GACHA_POOL,
  GACHA_RARITIES,
  LIMIT_BREAK_COIN_COST,
  LIMIT_BREAK_MAX_STARS,
  PRESTIGE_MIN_LEVEL,
  REFINE_TIERS,
  RISE_TITLES,
  SALVAGE_VALUES,
  playerLevelFromTotalExp,
  prestigeCostFor,
  rankForLevel,
  refineTierFor,
  rollGachaRarity,
} from './rise-gacha-catalog.mjs';
import {
  addSeasonPassExp,
  burnDuplicateFusion,
  burnDuplicateLimitBreak,
  burnDuplicateSalvage,
  cheerPlayerProfile,
  claimSeasonPassRewards,
  inspectPlayerProfile,
  recentWorldBroadcasts,
  recordWorldBroadcast,
  resolveActorName,
  seasonPassSnapshot,
} from './rise-game-core.mjs';

const fail = (code, status = 409) => { throw new RequestError(code, status); };

async function hasTable(name) {
  try {
    return Boolean(await storage.first("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", name));
  } catch {
    return false;
  }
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

export async function phase2Snapshot(identity, { profile, businesses, portfolio, membership, now = Date.now(), allowPreviewRound = false }) {
  const sched = quizScheduleState(now);
  const effectiveOpen = sched.isOpen || (allowPreviewRound && sched.roundSlot != null);
  const activeSlot = sched.roundSlot;

  const [todayQuizRows, streakRow, gachaInv, gachaStateRow, prestigeRows, titleRow, broadcasts, seasonPass] = await Promise.all([
    storage.all('SELECT round_slot,choice,correct,coins_earned,streak_after FROM quay_rise_quiz_rounds WHERE profile=? AND day=? ORDER BY round_slot', identity.id, sched.day),
    storage.first('SELECT * FROM quay_rise_quiz_streaks WHERE profile=?', identity.id),
    storage.all('SELECT item_id AS itemId,rarity,count,equipped,stars FROM quay_rise_gacha_inventory WHERE profile=? ORDER BY acquired_at DESC', identity.id),
    storage.first('SELECT * FROM quay_rise_gacha_state WHERE profile=? AND season_id=?', identity.id, ACTIVE_GACHA_SEASON.id),
    storage.all('SELECT business_id,prestige FROM quay_rise_business_prestige WHERE profile=?', identity.id),
    storage.first('SELECT active_title FROM quay_rise_titles WHERE profile=?', identity.id),
    recentWorldBroadcasts(8),
    seasonPassSnapshot(identity, { membership, now }),
  ]);

  // Backfill any previously pulled wearable Gacha items into real community_gear_unlocks so they always appear in the Bag!
  if (!identity.guest && identity.member?.id && gachaInv.length > 0) {
    for (const inv of gachaInv) {
      const meta = GACHA_BY_ID.get(inv.itemId);
      if (meta?.wearGearId) {
        try { await unlockGachaWearable(identity, meta); } catch {}
      }
    }
  }

  const answeredMap = new Map(todayQuizRows.map((r) => [r.round_slot, r]));
  const rounds = Array.from({ length: QUIZ_ROUNDS_PER_DAY }, (_, slot) => {
    const ans = answeredMap.get(slot);
    if (ans) return { slot, hour: 9 + slot, status: ans.correct ? 'correct' : 'wrong', coins: ans.coins_earned };
    if (activeSlot === slot && effectiveOpen) return { slot, hour: 9 + slot, status: 'open', coins: 0 };
    if (sched.hour > 9 + slot || (activeSlot === slot && !effectiveOpen)) return { slot, hour: 9 + slot, status: 'missed', coins: 0 };
    return { slot, hour: 9 + slot, status: 'upcoming', coins: 0 };
  });

  const activeAnswered = activeSlot != null ? answeredMap.get(activeSlot) : null;
  const activeQuestionRaw = activeSlot != null && effectiveOpen ? questionForRound(sched.day, activeSlot) : null;
  const currentStreak = streakRow?.current_streak || 0;
  const nextRewardCoins = rewardForStreak(currentStreak + 1);

  const prestigeMap = Object.fromEntries(prestigeRows.map((r) => [r.business_id, r.prestige]));
  const ownedBizCount = businesses.filter((b) => b.owned).length;
  const hasTopGacha = gachaInv.some((i) => i.rarity === 'SSR' || i.rarity === 'SR');
  const hasMaxStar = gachaInv.some((i) => (i.stars || 0) >= LIMIT_BREAK_MAX_STARS);
  const totalStars = gachaInv.reduce((sum, i) => sum + (i.stars || 0), 0);
  const starIdleBonusPct = Math.min(20, totalStars * 2);

  const unlockedTitleSet = new Set(['นักเดินทางมือใหม่']);
  if (ownedBizCount >= 2) unlockedTitleSet.add('เถ้าแก่ย่านกิจการ');
  if ((streakRow?.total_correct || 0) >= 5) unlockedTitleSet.add('นักปราชญ์ตอบไว');
  if ((streakRow?.best_streak || 0) >= 5) unlockedTitleSet.add('เจ้าแห่งสตรีค');
  if ((profile.refine_level || 0) >= 7) unlockedTitleSet.add('นักสแกนห้องวาฬ +7');
  if ((profile.refine_level || 0) >= 10) unlockedTitleSet.add('Master Forger +10');
  if ((portfolio?.length || 0) >= 1) unlockedTitleSet.add('ผู้พิทักษ์พอร์ต');
  if (hasTopGacha) unlockedTitleSet.add('ตำนานคริสต์มาส SSR');
  if (hasMaxStar) unlockedTitleSet.add('นักปลุกพลัง ★5');
  if (membership?.tier === 'pro') unlockedTitleSet.add('สมาชิก VIP คุ้ม 2 เด้ง');

  const activeTitle = titleRow?.active_title && unlockedTitleSet.has(titleRow.active_title)
    ? titleRow.active_title
    : 'นักเดินทางมือใหม่';

  const refineTier = refineTierFor(profile.refine_level || 0);
  const totalExp = (profile.exp || 0) + (streakRow?.total_correct || 0) * 35;
  const lvInfo = playerLevelFromTotalExp(totalExp);
  if (lvInfo.level >= 99) unlockedTitleSet.add('ตำนาน Lv.99 แห่ง NUGAOM');

  return {
    timedQuiz: {
      day: sched.day,
      isOpen: effectiveOpen && !activeAnswered,
      windowOpen: effectiveOpen,
      roundSlot: activeSlot,
      roundNumber: activeSlot != null ? activeSlot + 1 : null,
      remainingSec: sched.remainingSec,
      nextRoundLabel: activeAnswered ? `ตอบรอบที่ ${activeSlot + 1} ไปแล้ว · รอรอบชั่วโมงถัดไป` : sched.nextRoundLabel,
      currentStreak,
      bestStreak: streakRow?.best_streak || 0,
      totalCorrect: streakRow?.total_correct || 0,
      nextRewardCoins,
      rounds,
      question: activeQuestionRaw
        ? {
            id: activeQuestionRaw.id,
            topic: activeQuestionRaw.topic,
            q: activeQuestionRaw.q,
            opts: activeQuestionRaw.opts,
            answered: activeAnswered
              ? { choice: activeAnswered.choice, correct: Boolean(activeAnswered.correct), coins: activeAnswered.coins_earned, tip: activeQuestionRaw.tip }
              : null,
          }
        : null,
    },
    gacha: {
      season: ACTIVE_GACHA_SEASON,
      rarities: Object.values(GACHA_RARITIES),
      pool: GACHA_POOL,
      inventory: gachaInv,
      mantleEquipped: gachaInv.some((i) => i.itemId === 'xmas_ssr_armor' && Boolean(i.equipped)),
      totalPulls: gachaStateRow?.total_pulls || 0,
      pitySsr: gachaStateRow?.pity_ssr || 0,
      starDust: gachaStateRow?.star_dust || 0,
      totalStars,
      starIdleBonusPct,
      fusionRecipes: FUSION_RECIPES,
      salvageValues: SALVAGE_VALUES,
      limitBreakCost: LIMIT_BREAK_COIN_COST,
      limitBreakMaxStars: LIMIT_BREAK_MAX_STARS,
    },
    broadcasts,
    seasonPass,
    starIdleBonusPct,
    burnStore: BURN_UTILITY_ITEMS,
    prestigeMap,
    refineTier,
    refineTiers: REFINE_TIERS,
    whaleUnlocked: (profile.refine_level || 0) >= 7,
    identity: {
      level: lvInfo.level,
      expInLevel: lvInfo.expInLevel,
      nextLevelExp: lvInfo.nextLevelExp,
      rankTitle: rankForLevel(lvInfo.level),
      activeTitle,
      titles: RISE_TITLES.map((t) => ({ ...t, unlocked: unlockedTitleSet.has(t.id) })),
    },
  };
}

export async function applyPhase2Action(identity, body, now, { adjustUnifiedCoins, addPetExp, bumpQuestStyle, snapshot, membership }) {
  const action = body?.action;

  if (action === 'answerTimedQuiz') {
    const sched = quizScheduleState(now);
    const forceSlot = body._testSlot != null && process.env.NODE_ENV === 'test' ? Number(body._testSlot) : null;
    const slot = forceSlot != null ? forceSlot : sched.roundSlot;
    const openNow = forceSlot != null ? true : sched.isOpen;
    if (slot == null || !openNow) fail('QUIZ_ROUND_CLOSED', 409);

    const q = questionForRound(sched.day, slot);
    const choice = Number(body.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice >= q.opts.length) fail('QUIZ_INVALID_CHOICE', 400);

    const prevStreak = await storage.first('SELECT * FROM quay_rise_quiz_streaks WHERE profile=?', identity.id);
    const correct = choice === q.ans ? 1 : 0;
    const nextStreak = correct ? (prevStreak?.current_streak || 0) + 1 : 0;
    const bestStreak = Math.max(prevStreak?.best_streak || 0, nextStreak);
    const totalCorrect = (prevStreak?.total_correct || 0) + correct;
    const coins = correct ? rewardForStreak(nextStreak) : 2;

    const inserted = await storage.run(
      'INSERT OR IGNORE INTO quay_rise_quiz_rounds(profile,day,round_slot,question_id,choice,correct,coins_earned,streak_after,answered_at) VALUES(?,?,?,?,?,?,?,?,?)',
      identity.id, sched.day, slot, q.id, choice, correct, coins, nextStreak, now
    );
    if (!inserted.changes) fail('QUIZ_ALREADY_ANSWERED', 409);

    await storage.run(
      `INSERT INTO quay_rise_quiz_streaks(profile,current_streak,best_streak,total_correct,last_day,last_round,updated_at)
       VALUES(?,?,?,?,?,?,?)
       ON CONFLICT(profile) DO UPDATE SET current_streak=excluded.current_streak,best_streak=excluded.best_streak,
       total_correct=excluded.total_correct,last_day=excluded.last_day,last_round=excluded.last_round,updated_at=excluded.updated_at`,
      identity.id, nextStreak, bestStreak, totalCorrect, sched.day, slot, now
    );
    await adjustUnifiedCoins(identity, coins, `rise_quiz:${sched.day}:R${slot + 1}`, now);
    await addPetExp(identity, correct ? 20 + Math.min(25, nextStreak * 3) : 5, now);
    await addSeasonPassExp(identity, correct ? 30 : 10, now);
    await bumpQuestStyle(identity, ['flash_quiz'], now);

    return {
      correct: Boolean(correct),
      coinsEarned: coins,
      streak: nextStreak,
      tip: q.tip,
      message: correct
        ? `ตอบถูก! Streak ${nextStreak} รับ +${coins} NUGA Coin · ${q.tip}`
        : `เกือบถูก! รีเซ็ต Streak (รับค่าความรู้ +${coins} 🪙) · ${q.tip}`,
      state: await snapshot(),
    };
  }

  if (action === 'pullGacha') {
    const count = Number(body.count) === 10 ? 10 : 1;
    const totalCost = count === 10 ? ACTIVE_GACHA_SEASON.pullCost * 9 : ACTIVE_GACHA_SEASON.pullCost; // 10-pull = 720 (save 80!)
    await adjustUnifiedCoins(identity, -totalCost, `rise_gacha_${ACTIVE_GACHA_SEASON.id}:${count}x`, now);

    await storage.run(
      'INSERT OR IGNORE INTO quay_rise_gacha_state(profile,season_id,total_pulls,pity_ssr,star_dust,updated_at) VALUES(?,?,0,0,0,?)',
      identity.id, ACTIVE_GACHA_SEASON.id, now
    );
    const st = await storage.first('SELECT * FROM quay_rise_gacha_state WHERE profile=? AND season_id=?', identity.id, ACTIVE_GACHA_SEASON.id);
    let pity = st?.pity_ssr || 0;
    let dustGain = count * ACTIVE_GACHA_SEASON.mustTokenPerPull; // MUST 100% guaranteed Season Token every pull!
    let coinRefund = 0;
    let scrollsBonus = 0;
    let petExpBonus = count * 6;
    const pulls = [];

    for (let i = 0; i < count; i++) {
      const rollPct = randomInt(0, 10000) / 100; // 0.00% .. 99.99% precision for 0.15% SSR & 0.65% SR
      const rarity = rollGachaRarity(rollPct, pity);
      if (['SSR', 'SR', 'R'].includes(rarity)) pity = 0;
      else pity += 1;

      const candidates = GACHA_POOL.filter((item) => item.rarity === rarity);
      const item = candidates[randomInt(0, candidates.length)] || GACHA_POOL[0];
      let isDuplicate = false;

      if (item.slot === 'consumable') {
        if (item.effect === 'scrolls_2') scrollsBonus += 2;
        if (item.effect === 'pet_exp_120') petExpBonus += 120;
        if (item.effect === 'pet_exp_15') petExpBonus += 15;
        if (item.effect === 'coins_20') coinRefund += 20;
      } else {
        const owned = await storage.first('SELECT count FROM quay_rise_gacha_inventory WHERE profile=? AND item_id=?', identity.id, item.id);
        if (owned) {
          isDuplicate = true;
          // Keep spare copy in inventory for the Duplicate Burn Forge (Fusion / Salvage / Limit Break ★1-★5)
          await storage.run('UPDATE quay_rise_gacha_inventory SET count=count+1 WHERE profile=? AND item_id=?', identity.id, item.id);
          await unlockGachaWearable(identity, item);
        } else {
          await storage.run(
            'INSERT INTO quay_rise_gacha_inventory(profile,item_id,rarity,count,equipped,stars,acquired_at) VALUES(?,?,?,1,0,0,?)',
            identity.id, item.id, rarity, now
          );
          if (item.slot === 'mount') {
            await storage.run('UPDATE quay_rise_pet_state SET mount_unlocked=1,updated_at=? WHERE profile=?', now, identity.id);
          }
          await unlockGachaWearable(identity, item);
        }
      }
      pulls.push({ ...item, isDuplicate });
    }

    await storage.run(
      'UPDATE quay_rise_gacha_state SET total_pulls=total_pulls+?,pity_ssr=?,star_dust=star_dust+?,updated_at=? WHERE profile=? AND season_id=?',
      count, pity, dustGain, now, identity.id, ACTIVE_GACHA_SEASON.id
    );
    if (coinRefund > 0 || scrollsBonus > 0) {
      await adjustUnifiedCoins(identity, coinRefund, `rise_gacha_bonus:${ACTIVE_GACHA_SEASON.id}`, now, scrollsBonus);
    }
    await addPetExp(identity, petExpBonus, now);
    await addSeasonPassExp(identity, count === 10 ? 90 : 15, now);
    const rankOrder = ['SSR', 'SR', 'R', 'B', 'C', 'E'];
    const best = rankOrder.map((r) => pulls.find((p) => p.rarity === r)).find(Boolean) || pulls[0];
    if (best && (best.rarity === 'SSR' || best.rarity === 'SR')) {
      const actorName = await resolveActorName(identity);
      await recordWorldBroadcast({
        kind: best.rarity === 'SSR' ? 'gacha_ssr' : 'gacha_sr',
        actorName,
        message: `${actorName} เปิดกาชาได้ [${best.rarity}] ${best.name}!`,
        now,
      });
    }
    return {
      pulls,
      bestRarity: best?.rarity || 'E',
      mustTokens: count * ACTIVE_GACHA_SEASON.mustTokenPerPull,
      dustGain,
      coinRefund,
      scrollsBonus,
      petExpBonus,
      message: `สุ่ม ${count} ครั้ง! การันตี MUST +${count * ACTIVE_GACHA_SEASON.mustTokenPerPull} เหรียญเทศกาล · ไฮไลต์: [${best.rarity}] ${best.name}${scrollsBonus ? ` · +${scrollsBonus} ใบกันแตก` : ''}${coinRefund ? ` · คืน ${coinRefund} 🪙` : ''}`,
      state: await snapshot(),
    };
  }

  if (action === 'exchangeGachaDust') {
    const item = GACHA_BY_ID.get(body.itemId);
    if (!item) fail('GACHA_INVALID_ITEM', 400);
    const st = await storage.first('SELECT star_dust FROM quay_rise_gacha_state WHERE profile=? AND season_id=?', identity.id, ACTIVE_GACHA_SEASON.id);
    if (!st || st.star_dust < item.dustCost) fail('GACHA_NO_DUST', 409);
    const owned = await storage.first('SELECT 1 FROM quay_rise_gacha_inventory WHERE profile=? AND item_id=?', identity.id, item.id);
    if (owned) fail('GACHA_ALREADY_OWNED', 409);
    const updated = await storage.run(
      'UPDATE quay_rise_gacha_state SET star_dust=star_dust-?,updated_at=? WHERE profile=? AND season_id=? AND star_dust>=?',
      item.dustCost, now, identity.id, ACTIVE_GACHA_SEASON.id, item.dustCost
    );
    if (!updated.changes) fail('GACHA_NO_DUST', 409);
    await storage.run(
      'INSERT INTO quay_rise_gacha_inventory(profile,item_id,rarity,count,equipped,acquired_at) VALUES(?,?,?,1,0,?)',
      identity.id, item.id, item.rarity, now
    );
    if (item.slot === 'mount') {
      await storage.run('UPDATE quay_rise_pet_state SET mount_unlocked=1,updated_at=? WHERE profile=?', now, identity.id);
    }
    await unlockGachaWearable(identity, item);
    return { message: `แลก [${item.rarity}] ${item.name} ด้วย ${item.dustCost} เหรียญเทศกาลสำเร็จ!`, state: await snapshot() };
  }

  if (action === 'toggleGachaMantle') {
    const owned = await storage.first("SELECT equipped FROM quay_rise_gacha_inventory WHERE profile=? AND item_id='xmas_ssr_armor'", identity.id);
    if (!owned) fail('GACHA_ITEM_NOT_OWNED', 409);
    const next = owned.equipped ? 0 : 1;
    await storage.run("UPDATE quay_rise_gacha_inventory SET equipped=? WHERE profile=? AND item_id='xmas_ssr_armor'", next, identity.id);
    return {
      equipped: Boolean(next),
      message: next ? 'สวมเสื้อคลุมนายทุนหิมะบนตัวละครแล้ว!' : 'ถอดเสื้อคลุมนายทุนหิมะออกแล้ว',
      state: await snapshot(),
    };
  }

  if (action === 'burnUtility') {
    const item = BURN_UTILITY_ITEMS.find((i) => i.id === body.itemId);
    if (!item) fail('BURN_INVALID_ITEM', 400);
    if (item.id === 'ai_credits_3') {
      if (identity.guest || !identity.member?.id) fail('RISE_LOGIN_REQUIRED', 403);
      await adjustUnifiedCoins(identity, -item.cost, 'burn_ai_credits_3', now);
      if (await hasTable('ai_credit_accounts')) {
        await storage.run('INSERT OR IGNORE INTO ai_credit_accounts(member_id,balance) VALUES(?,0)', identity.member.id);
        await storage.run('UPDATE ai_credit_accounts SET balance=balance+3 WHERE member_id=?', identity.member.id);
        const bal = (await storage.first('SELECT balance FROM ai_credit_accounts WHERE member_id=?', identity.member.id))?.balance ?? 3;
        await storage.run(
          'INSERT INTO ai_credit_events(id,member_id,actor_id,amount,balance_after,reason,created_at) VALUES(?,?,?,?,?,?,?)',
          randomUUID(), identity.member.id, identity.member.id, 3, bal, 'nuga_coin_burn', new Date(now).toISOString()
        );
      }
      return { message: 'เบิร์น 300 NUGA Coin → รับ +3 เครดิตถาม AI Research เข้าบัญชีแล้ว!', state: await snapshot() };
    }
    if (item.id === 'protect_scroll_1') {
      await adjustUnifiedCoins(identity, -item.cost, 'burn_protect_scroll_1', now, 1);
      return { message: 'เบิร์น 150 NUGA Coin → รับ +1 ใบกันแตกตีบวกเข้าคลังแล้ว!', state: await snapshot() };
    }
  }

  if (action === 'prestigeBusiness') {
    const bizId = String(body.businessId || '');
    const row = await storage.first('SELECT * FROM quay_rise_businesses WHERE profile=? AND business_id=?', identity.id, bizId);
    if (!row || row.level < PRESTIGE_MIN_LEVEL) fail('PRESTIGE_LEVEL_REQUIRED', 409);
    const pRow = await storage.first('SELECT prestige FROM quay_rise_business_prestige WHERE profile=? AND business_id=?', identity.id, bizId);
    const currentPrestige = pRow?.prestige || 0;
    const cost = prestigeCostFor(currentPrestige);
    await adjustUnifiedCoins(identity, -cost, `burn_prestige:${bizId}:P${currentPrestige + 1}`, now);
    await storage.run(
      `INSERT INTO quay_rise_business_prestige(profile,business_id,prestige,updated_at) VALUES(?,?,1,?)
       ON CONFLICT(profile,business_id) DO UPDATE SET prestige=prestige+1,updated_at=excluded.updated_at`,
      identity.id, bizId, now
    );
    await storage.run('UPDATE quay_rise_businesses SET level=1,collected_at=? WHERE profile=? AND business_id=?', now, identity.id, bizId);
    await addPetExp(identity, 100, now);
    return { message: `รีแบรนด์กิจการเป็น Prestige ★${currentPrestige + 1} สำเร็จ! รายได้พื้นฐานคูณ ×${Math.pow(2, currentPrestige + 1)} ถาวร`, state: await snapshot() };
  }

  if (action === 'fuseDuplicates') {
    const actorName = await resolveActorName(identity);
    const res = await burnDuplicateFusion(identity, body.fromRarity, now, { adjustUnifiedCoins, actorName });
    return { ...res, state: await snapshot() };
  }

  if (action === 'salvageDuplicate') {
    const res = await burnDuplicateSalvage(identity, body.itemId, now, { adjustUnifiedCoins });
    return { ...res, state: await snapshot() };
  }

  if (action === 'limitBreakItem') {
    const actorName = await resolveActorName(identity);
    const res = await burnDuplicateLimitBreak(identity, body.itemId, now, { adjustUnifiedCoins, actorName });
    return { ...res, state: await snapshot() };
  }

  if (action === 'claimSeasonPass') {
    const res = await claimSeasonPassRewards(identity, {
      track: body.track,
      level: body.level,
      claimAll: Boolean(body.claimAll),
      membership,
      now,
      adjustUnifiedCoins,
      addPetExp,
    });
    return { ...res, state: await snapshot() };
  }

  if (action === 'inspectPlayer') {
    const profile = await inspectPlayerProfile(identity, body.targetProfile, now);
    return { profile };
  }

  if (action === 'cheerPlayer') {
    const res = await cheerPlayerProfile(identity, body.targetProfile, now, { adjustUnifiedCoins });
    return { ...res, state: await snapshot() };
  }

  if (action === 'setTitle') {
    const title = String(body.title || '').trim();
    const valid = RISE_TITLES.some((t) => t.id === title);
    if (!valid) fail('INVALID_TITLE', 400);
    await storage.run(
      'INSERT INTO quay_rise_titles(profile,active_title,updated_at) VALUES(?,?,?) ON CONFLICT(profile) DO UPDATE SET active_title=excluded.active_title,updated_at=excluded.updated_at',
      identity.id, title, now
    );
    return { message: `เปลี่ยนฉายาเป็น "${title}" แล้ว!`, state: await snapshot() };
  }

  return null;
}
