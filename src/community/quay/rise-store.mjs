import { createHash, randomUUID } from 'node:crypto';
import { storage } from '../../storage/database.mjs';
import { RequestError } from '../../security/request-guard.mjs';
import { membershipFor } from '../../membership/rights.mjs';
import { isAdmin } from '../../membership/roles.mjs';
import { cityDay } from './market-exercise.mjs';
import { applyPhase2Action, phase2Snapshot } from './rise-phase2-store.mjs';
import { addSeasonPassExp } from './rise-game-core.mjs';
import { prestigeCostFor, PRESTIGE_MIN_LEVEL } from './rise-gacha-catalog.mjs';
import {
  BUILTIN_FLASH_QUESTS,
  BUSINESS_BY_ID,
  COMBO_REWARDS,
  IDLE_BUSINESSES,
  MAX_BUSINESS_LEVEL,
  MONTHLY_CHEST_TIERS,
  PET_EDU_TIPS,
  PET_MOUNT_LEVEL,
  QUEST_BY_ID,
  QUEST_POOL,
  businessIncomePerHour,
  businessUpgradeCost,
  computePendingIncome,
  petExpForNextLevel,
  petStageFor,
} from './rise-catalog.mjs';

const fail = (code, status = 409) => { throw new RequestError(code, status); };
const monthKey = (now = Date.now()) => cityDay(now).slice(0, 7);

async function hasTable(name) {
  try {
    return Boolean(await storage.first("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", name));
  } catch {
    return false;
  }
}

async function ensureRpgProfile(identity) {
  await storage.run('INSERT OR IGNORE INTO quay_rpg_profiles(profile) VALUES(?)', identity.id);
  let row = await storage.first('SELECT * FROM quay_rpg_profiles WHERE profile=?', identity.id);
  const memberId = !identity.guest ? identity.member?.id : null;
  if (memberId && await hasTable('community_coin_wallets')) {
    const nowIso = new Date().toISOString();
    let wallet = await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?', memberId);
    if (!wallet) {
      const seed = Number.isFinite(row?.coins) ? row.coins : 100;
      await storage.run(
        'INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,?,?,?)',
        memberId, seed, seed, nowIso
      );
      wallet = await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?', memberId);
    }
    if (wallet && row && wallet.balance !== row.coins) {
      await storage.run('UPDATE quay_rpg_profiles SET coins=? WHERE profile=?', wallet.balance, identity.id);
      row = { ...row, coins: wallet.balance };
    }
  }
  return row;
}

export async function adjustUnifiedCoins(identity, delta, reason, now = Date.now(), scrollsDelta = 0) {
  const profile = await ensureRpgProfile(identity);
  const nextCoins = (profile?.coins ?? 0) + delta;
  if (nextCoins < 0) fail('RISE_NO_COINS', 409);
  const memberId = !identity.guest ? identity.member?.id : null;
  const nowIso = new Date(now).toISOString();

  if (memberId && await hasTable('community_coin_wallets')) {
    await storage.run(
      'INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,?,?,?)',
      memberId, profile?.coins ?? 100, profile?.coins ?? 100, nowIso
    );
    if (delta < 0) {
      const debited = await storage.run(
        'UPDATE community_coin_wallets SET balance=balance+?,updated_at=? WHERE member_id=? AND balance>=?',
        delta, nowIso, memberId, Math.abs(delta)
      );
      if (!debited.changes) fail('RISE_NO_COINS', 409);
    } else if (delta > 0) {
      await storage.run(
        'UPDATE community_coin_wallets SET balance=balance+?,lifetime_earned=lifetime_earned+?,updated_at=? WHERE member_id=?',
        delta, delta, nowIso, memberId
      );
    }
    const wallet = await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?', memberId);
    const syncedBalance = wallet?.balance ?? nextCoins;
    if (delta !== 0) {
      await storage.run(
        'INSERT OR IGNORE INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at) VALUES(?,?,?,?,?,?,?,?)',
        'rise:' + randomUUID(), memberId, delta, syncedBalance, 'rise', reason, reason, nowIso
      );
    }
    await storage.run(
      'UPDATE quay_rpg_profiles SET coins=?,protection_scrolls=protection_scrolls+?,revision=revision+1 WHERE profile=?',
      syncedBalance, scrollsDelta, identity.id
    );
    return syncedBalance;
  }

  const updated = await storage.run(
    'UPDATE quay_rpg_profiles SET coins=coins+?,protection_scrolls=protection_scrolls+?,revision=revision+1 WHERE profile=? AND coins+?>=0',
    delta, scrollsDelta, identity.id, delta
  );
  if (!updated.changes) fail('RISE_NO_COINS', 409);
  return nextCoins;
}

export function memberTierFor(identity) {
  if (identity.guest || !identity.member) return MONTHLY_CHEST_TIERS.free;
  const rights = membershipFor(identity.member);
  if (rights.tier === 'subscriber') {
    if (rights.planId === 'starter') return MONTHLY_CHEST_TIERS.starter;
    return MONTHLY_CHEST_TIERS.pro;
  }
  return MONTHLY_CHEST_TIERS.free;
}

async function ensurePetState(identity, now) {
  await storage.run(
    'INSERT OR IGNORE INTO quay_rise_pet_state(profile,level,exp,mount_unlocked,mount_active,mood_tip_index,last_talk_at,updated_at) VALUES(?,1,0,0,0,0,0,?)',
    identity.id, now
  );
  return storage.first('SELECT * FROM quay_rise_pet_state WHERE profile=?', identity.id);
}

export async function addPetExp(identity, gain, now = Date.now()) {
  const row = await ensurePetState(identity, now);
  let level = row.level || 1;
  let exp = (row.exp || 0) + Math.max(0, Math.round(gain));
  while (level < 30 && exp >= petExpForNextLevel(level)) {
    exp -= petExpForNextLevel(level);
    level += 1;
  }
  const mountUnlocked = row.mount_unlocked || (level >= PET_MOUNT_LEVEL ? 1 : 0);
  await storage.run(
    'UPDATE quay_rise_pet_state SET level=?,exp=?,mount_unlocked=?,updated_at=? WHERE profile=?',
    level, exp, mountUnlocked, now, identity.id
  );
  return { level, exp, mountUnlocked: Boolean(mountUnlocked) };
}

function pickDailyQuests(profileId, day) {
  const seed = createHash('sha256').update(`${profileId}:${day}:rise-v1`).digest();
  const pool = [...QUEST_POOL];
  const chosen = [];
  const usedStyles = new Set();
  for (let i = 0; i < 4 && pool.length; i++) {
    const start = seed[i * 2] % pool.length;
    let pickIdx = start;
    for (let step = 0; step < pool.length; step++) {
      const cand = pool[(start + step) % pool.length];
      if (!usedStyles.has(cand.style)) {
        pickIdx = (start + step) % pool.length;
        break;
      }
    }
    const [picked] = pool.splice(pickIdx, 1);
    usedStyles.add(picked.style);
    chosen.push(picked);
  }
  return chosen;
}

async function ensureDailyQuests(identity, day) {
  const existing = await storage.all(
    'SELECT slot,quest_id,progress,target,claimed_at,rerolled FROM quay_rise_quests WHERE profile=? AND day=? ORDER BY slot',
    identity.id, day
  );
  if (existing.length === 4) return existing;
  const picks = pickDailyQuests(identity.id, day);
  for (let slot = 0; slot < picks.length; slot++) {
    const q = picks[slot];
    await storage.run(
      'INSERT OR IGNORE INTO quay_rise_quests(profile,day,slot,quest_id,progress,target,claimed_at,rerolled) VALUES(?,?,?,?,0,?,NULL,0)',
      identity.id, day, slot, q.id, q.target
    );
  }
  return storage.all(
    'SELECT slot,quest_id,progress,target,claimed_at,rerolled FROM quay_rise_quests WHERE profile=? AND day=? ORDER BY slot',
    identity.id, day
  );
}

export async function bumpQuestStyle(identity, questIds, now = Date.now()) {
  const day = cityDay(now);
  const rows = await ensureDailyQuests(identity, day);
  const set = new Set(Array.isArray(questIds) ? questIds : [questIds]);
  for (const r of rows) {
    if (set.has(r.quest_id) && r.progress < r.target) {
      await storage.run(
        'UPDATE quay_rise_quests SET progress=MIN(target,progress+1) WHERE profile=? AND day=? AND slot=?',
        identity.id, day, r.slot
      );
    }
  }
}

async function ensureStarterBusiness(identity, now) {
  await storage.run(
    'INSERT OR IGNORE INTO quay_rise_businesses(profile,business_id,level,has_manager,collected_at,created_at) VALUES(?,?,?,?,?,?)',
    identity.id, 'cafe', 1, 0, now, now
  );
}

async function lookupLatestPriceAndPlan(symbol, market = 'thai') {
  const clean = String(symbol || '').trim().toUpperCase();
  if (!clean) return null;
  if (!(await hasTable('scanner_candles'))) return null;
  const candidates = market === 'thai' ? [clean, `${clean}.BK`] : [clean];
  for (const sym of candidates) {
    const rawBars = await storage.all(
      'SELECT time,bar_json,source FROM scanner_candles WHERE symbol=? AND timeframe=? ORDER BY time DESC LIMIT 21',
      sym, '1d'
    );
    const bars = (rawBars || []).map((row) => {
      try {
        const parsed = JSON.parse(row.bar_json);
        return { ...parsed, time: row.time, source: row.source || 'scanner_candles' };
      } catch {
        return null;
      }
    }).filter(Boolean);
    if (bars.length > 0) {
      const latest = bars[0];
      const price = Number(latest.close);
      if (!(price > 0)) continue;
      const lows = bars.slice(0, 10).map((b) => Number(b.low)).filter((n) => Number.isFinite(n) && n > 0);
      const recentLow = lows.length ? Math.min(...lows) : price * 0.94;
      const stopLoss = Number(Math.max(0.01, Math.min(price * 0.96, recentLow * 0.99)).toFixed(2));
      const risk = Math.max(price * 0.02, price - stopLoss);
      const takeProfit = Number((price + risk * 2).toFixed(2));
      return {
        symbol: clean,
        price,
        asOf: latest.time,
        suggestedStop: stopLoss,
        suggestedTarget: takeProfit,
        source: latest.source || 'scanner_candles',
      };
    }
  }
  return null;
}

async function buildPortfolioWithAlerts(identity, petRow) {
  const holdings = await storage.all(
    'SELECT id,symbol,market,avg_cost AS avgCost,shares,stop_loss AS stopLoss,take_profit AS takeProfit,plan_source AS planSource,notes,updated_at AS updatedAt FROM quay_rise_portfolio WHERE profile=? ORDER BY updated_at DESC LIMIT 25',
    identity.id
  );
  const enriched = [];
  const alerts = [];
  for (const h of holdings) {
    const quote = await lookupLatestPriceAndPlan(h.symbol, h.market);
    const livePrice = quote?.price ?? null;
    const pnlPct = livePrice && h.avgCost > 0 ? Number((((livePrice - h.avgCost) / h.avgCost) * 100).toFixed(2)) : null;
    let status = 'OK';
    if (livePrice && h.stopLoss && livePrice <= h.stopLoss) {
      status = 'STOP_LOSS_HIT';
      alerts.push({
        severity: 'danger',
        symbol: h.symbol,
        market: h.market,
        livePrice,
        level: h.stopLoss,
        message: `⚠️ เจ้านาย! ${h.symbol} แตะจุดคัท ${h.stopLoss.toFixed(2)} (ล่าสุด ${livePrice.toFixed(2)}) กดตรวจกราฟด่วน!`,
      });
    } else if (livePrice && h.stopLoss && livePrice <= h.stopLoss * 1.025) {
      status = 'NEAR_STOP';
      alerts.push({
        severity: 'warn',
        symbol: h.symbol,
        market: h.market,
        livePrice,
        level: h.stopLoss,
        message: `👀 ระวังนะเจ้านาย! ${h.symbol} (${livePrice.toFixed(2)}) ใกล้จุดคัท ${h.stopLoss.toFixed(2)} แล้ว`,
      });
    } else if (livePrice && h.takeProfit && livePrice >= h.takeProfit) {
      status = 'TARGET_HIT';
      alerts.push({
        severity: 'success',
        symbol: h.symbol,
        market: h.market,
        livePrice,
        level: h.takeProfit,
        message: `🎯 เย้! ${h.symbol} ทะลุเป้า ${h.takeProfit.toFixed(2)} (ล่าสุด ${livePrice.toFixed(2)}) ล็อกกำไรไหม?`,
      });
    }
    enriched.push({
      ...h,
      livePrice,
      asOf: quote?.asOf ?? null,
      pnlPct,
      status,
    });
  }

  const stage = petStageFor(petRow.level, Boolean(petRow.mount_unlocked));
  let petBubble = null;
  if (alerts.length > 0) {
    const top = alerts.find((a) => a.severity === 'danger') || alerts.find((a) => a.severity === 'success') || alerts[0];
    petBubble = {
      kind: top.severity,
      symbol: top.symbol,
      market: top.market,
      text: top.message,
    };
  } else if (stage.stage >= 2) {
    const idx = (petRow.mood_tip_index || 0) % PET_EDU_TIPS.length;
    petBubble = {
      kind: 'tip',
      symbol: null,
      market: 'thai',
      text: PET_EDU_TIPS[idx],
    };
  }
  return { holdings: enriched, alerts, petBubble };
}

async function activeFlashQuest(identity, now) {
  const day = cityDay(now);
  const custom = await storage.first(
    'SELECT * FROM quay_rise_flash_events WHERE active=1 AND expires_at>? ORDER BY created_at DESC LIMIT 1',
    now
  );
  const event = custom
    ? {
        id: custom.id,
        symbol: custom.symbol || 'SET',
        question: custom.question,
        options: JSON.parse(custom.options_json),
        correctIndex: custom.correct_index,
        rewardCoins: custom.reward_coins,
        explain: custom.explain || '',
        isGmEvent: true,
        expiresAt: custom.expires_at,
      }
    : (() => {
        const idx = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000) % BUILTIN_FLASH_QUESTS.length;
        const base = BUILTIN_FLASH_QUESTS[idx];
        return { ...base, id: `${base.id}:${day}`, isGmEvent: false };
      })();

  const answered = await storage.first(
    'SELECT choice,correct,answered_at FROM quay_rise_flash_answers WHERE event_id=? AND profile=?',
    event.id, identity.id
  );
  return {
    id: event.id,
    symbol: event.symbol,
    question: event.question,
    options: event.options,
    rewardCoins: event.rewardCoins,
    isGmEvent: event.isGmEvent,
    answered: answered ? { choice: answered.choice, correct: Boolean(answered.correct), explain: event.explain } : null,
  };
}

export async function riseSnapshot(identity, now = Date.now()) {
  const day = cityDay(now);
  const month = monthKey(now);
  const [profile, petRow] = await Promise.all([
    ensureRpgProfile(identity),
    ensurePetState(identity, now),
  ]);
  await ensureStarterBusiness(identity, now);
  const tier = memberTierFor(identity);
  const bonusMult = 1 + (tier.idleBonusPct || 0) / 100;

  const [bizRows, questRows, comboRows, flash, portfolio, memberClaims] = await Promise.all([
    storage.all('SELECT business_id,level,has_manager,collected_at FROM quay_rise_businesses WHERE profile=?', identity.id),
    ensureDailyQuests(identity, day),
    storage.all('SELECT tier FROM quay_rise_combos WHERE profile=? AND day=?', identity.id, day),
    activeFlashQuest(identity, now),
    buildPortfolioWithAlerts(identity, petRow),
    !identity.guest && identity.member?.id
      ? storage.all('SELECT month_key,plan_tier FROM quay_rise_member_claims WHERE member_id=? ORDER BY month_key DESC', identity.member.id)
      : [],
  ]);

  const bizMap = new Map(bizRows.map((r) => [r.business_id, r]));
  const phase2 = await phase2Snapshot(identity, {
    profile,
    businesses: IDLE_BUSINESSES.map((b) => ({ id: b.id, owned: bizMap.has(b.id) })),
    portfolio: portfolio.holdings,
    membership: { tier: tier.id },
    now,
  });
  const refineDiscount = (profile.refine_level || 0) >= 4 ? 0.95 : 1;
  const starMult = 1 + (phase2.starIdleBonusPct || 0) / 100;
  let totalPending = 0;
  let totalRatePerHour = 0;
  const businesses = IDLE_BUSINESSES.map((b) => {
    const owned = bizMap.get(b.id);
    const prestige = phase2.prestigeMap[b.id] || 0;
    const prestigeMult = Math.pow(2, prestige);
    const pending = owned ? Math.round(computePendingIncome(b, owned, now) * bonusMult * prestigeMult * starMult) : 0;
    const rate = owned ? Math.round(businessIncomePerHour(b, owned.level, Boolean(owned.has_manager)) * bonusMult * prestigeMult * starMult) : b.baseIncomePerHour;
    if (owned) {
      totalPending += pending;
      totalRatePerHour += rate;
    }
    return {
      ...b,
      owned: Boolean(owned),
      level: owned?.level || 0,
      prestige,
      canPrestige: Boolean(owned && owned.level >= PRESTIGE_MIN_LEVEL),
      prestigeCost: prestigeCostFor(prestige),
      hasManager: Boolean(owned?.has_manager),
      incomePerHour: rate,
      pending,
      upgradeCost: owned ? Math.round(businessUpgradeCost(b, owned.level) * refineDiscount) : b.unlockCost,
      maxed: Boolean(owned && owned.level >= MAX_BUSINESS_LEVEL),
    };
  });

  const quests = questRows.map((row) => {
    const meta = QUEST_BY_ID.get(row.quest_id) || QUEST_POOL[0];
    return {
      slot: row.slot,
      id: row.quest_id,
      title: meta.title,
      style: meta.style,
      actionHint: meta.actionHint,
      landmark: meta.landmark,
      coins: meta.coins,
      petExp: meta.petExp,
      progress: row.progress,
      target: row.target,
      ready: row.progress >= row.target && !row.claimed_at,
      claimed: Boolean(row.claimed_at),
      rerolled: Boolean(row.rerolled),
    };
  });
  const claimedCount = quests.filter((q) => q.claimed).length;
  const claimedCombos = new Set(comboRows.map((r) => r.tier));
  const combos = [2, 4].map((t) => ({
    tier: t,
    ...COMBO_REWARDS[t],
    ready: claimedCount >= t && !claimedCombos.has(t),
    claimed: claimedCombos.has(t),
  }));

  const claimedThisMonth = memberClaims.some((c) => c.month_key === month);
  const paidMonths = memberClaims.length;
  const mountUnlocked = Boolean(petRow.mount_unlocked || petRow.level >= PET_MOUNT_LEVEL || (tier.id === 'pro' && paidMonths >= 3));
  if (mountUnlocked && !petRow.mount_unlocked) {
    await storage.run('UPDATE quay_rise_pet_state SET mount_unlocked=1,updated_at=? WHERE profile=?', now, identity.id);
  }
  const petStage = petStageFor(petRow.level, mountUnlocked);

  return {
    day,
    month,
    coins: profile.coins,
    scrolls: profile.protection_scrolls,
    refine: profile.refine_level,
    guest: identity.guest,
    businesses,
    idleSummary: { totalPending, totalRatePerHour, bonusPct: tier.idleBonusPct },
    quests,
    claimedCount,
    canReroll: !quests.some((q) => q.rerolled),
    combos,
    flash,
    membership: {
      tier: tier.id,
      label: tier.label,
      coins: tier.coins,
      scrolls: tier.scrolls,
      petExp: tier.petExp,
      maxHoldings: tier.maxHoldings,
      perkSummary: tier.perkSummary,
      claimedThisMonth,
      canClaim: !identity.guest && tier.id !== 'free' && !claimedThisMonth,
      paidMonths,
    },
    portfolio: portfolio.holdings,
    alerts: portfolio.alerts,
    pet: {
      level: petRow.level,
      exp: petRow.exp,
      nextExp: petExpForNextLevel(petRow.level),
      stage: petStage.stage,
      stageTitle: petStage.title,
      stagePerk: petStage.perk,
      mountUnlocked,
      mountActive: Boolean(mountUnlocked && petRow.mount_active),
      bubble: portfolio.petBubble,
    },
    ...phase2,
  };
}

export async function applyRiseAction(identity, body, now = Date.now()) {
  const action = body?.action;
  const day = cityDay(now);
  const month = monthKey(now);
  await ensureStarterBusiness(identity, now);

  if (action === 'buyBusiness') {
    const biz = BUSINESS_BY_ID.get(body.businessId);
    if (!biz) fail('RISE_INVALID_BUSINESS', 400);
    const existing = await storage.first('SELECT 1 FROM quay_rise_businesses WHERE profile=? AND business_id=?', identity.id, biz.id);
    if (existing) fail('RISE_ALREADY_OWNED', 409);
    await adjustUnifiedCoins(identity, -biz.unlockCost, `rise_buy_biz:${biz.id}`, now);
    await storage.run(
      'INSERT INTO quay_rise_businesses(profile,business_id,level,has_manager,collected_at,created_at) VALUES(?,?,1,0,?,?)',
      identity.id, biz.id, now, now
    );
    await addPetExp(identity, 25, now);
    await bumpQuestStyle(identity, ['upgrade_biz'], now);
    return { message: `เปิดกิจการ ${biz.name} แล้ว!`, state: await riseSnapshot(identity, now) };
  }

  if (action === 'upgradeBusiness') {
    const biz = BUSINESS_BY_ID.get(body.businessId);
    if (!biz) fail('RISE_INVALID_BUSINESS', 400);
    const row = await storage.first('SELECT * FROM quay_rise_businesses WHERE profile=? AND business_id=?', identity.id, biz.id);
    if (!row) fail('RISE_NOT_OWNED', 409);
    if (row.level >= MAX_BUSINESS_LEVEL) fail('RISE_MAX_LEVEL', 409);
    const cost = businessUpgradeCost(biz, row.level);
    const tier = memberTierFor(identity);
    const pending = Math.round(computePendingIncome(biz, row, now) * (1 + (tier.idleBonusPct || 0) / 100));
    await adjustUnifiedCoins(identity, pending - cost, `rise_upgrade_biz:${biz.id}:L${row.level + 1}`, now);
    await storage.run(
      'UPDATE quay_rise_businesses SET level=level+1,collected_at=? WHERE profile=? AND business_id=?',
      now, identity.id, biz.id
    );
    await addPetExp(identity, 20, now);
    await bumpQuestStyle(identity, ['upgrade_biz', ...(pending > 0 ? ['collect_idle'] : [])], now);
    return { message: `อัปเกรด ${biz.name} เป็น Lv.${row.level + 1} แล้ว!`, state: await riseSnapshot(identity, now) };
  }

  if (action === 'hireManager') {
    const biz = BUSINESS_BY_ID.get(body.businessId);
    if (!biz) fail('RISE_INVALID_BUSINESS', 400);
    const row = await storage.first('SELECT * FROM quay_rise_businesses WHERE profile=? AND business_id=?', identity.id, biz.id);
    if (!row) fail('RISE_NOT_OWNED', 409);
    if (row.has_manager) fail('RISE_MANAGER_HIRED', 409);
    await adjustUnifiedCoins(identity, -biz.managerCost, `rise_manager:${biz.id}`, now);
    await storage.run('UPDATE quay_rise_businesses SET has_manager=1 WHERE profile=? AND business_id=?', identity.id, biz.id);
    await addPetExp(identity, 35, now);
    await bumpQuestStyle(identity, ['upgrade_biz'], now);
    return { message: `จ้างผู้จัดการประจำ ${biz.name} แล้ว (+${Math.round((biz.managerBonus - 1) * 100)}% รายได้)!`, state: await riseSnapshot(identity, now) };
  }

  if (action === 'collectBusinesses') {
    const rows = await storage.all('SELECT * FROM quay_rise_businesses WHERE profile=?', identity.id);
    const tier = memberTierFor(identity);
    const mult = 1 + (tier.idleBonusPct || 0) / 100;
    let collected = 0;
    for (const row of rows) {
      const biz = BUSINESS_BY_ID.get(row.business_id);
      if (!biz) continue;
      collected += Math.round(computePendingIncome(biz, row, now) * mult);
    }
    if (collected <= 0) {
      // Allow at least 1 starter coin after 60s so immediate playtesting feels responsive
      const oldest = rows.reduce((min, r) => Math.min(min, r.collected_at || now), now);
      if (now - oldest >= 60_000) collected = 2;
      else fail('RISE_NOTHING_TO_COLLECT', 409);
    }
    await storage.run('UPDATE quay_rise_businesses SET collected_at=? WHERE profile=?', now, identity.id);
    await adjustUnifiedCoins(identity, collected, `rise_idle_collect:${day}`, now);
    await addPetExp(identity, Math.min(35, Math.max(8, Math.floor(collected / 5))), now);
    await addSeasonPassExp(identity, 20, now);
    await bumpQuestStyle(identity, ['collect_idle'], now);
    return { collected, message: `เก็บรายได้กิจการ +${collected.toLocaleString('th-TH')} NUGA Coin แล้ว!`, state: await riseSnapshot(identity, now) };
  }

  if (action === 'trackQuest') {
    const qid = String(body.questId || '');
    if (!QUEST_BY_ID.has(qid)) fail('RISE_INVALID_QUEST', 400);
    await bumpQuestStyle(identity, [qid], now);
    return { state: await riseSnapshot(identity, now) };
  }

  if (action === 'claimQuest') {
    const slot = Number(body.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) fail('RISE_INVALID_QUEST', 400);
    await ensureDailyQuests(identity, day);
    const row = await storage.first('SELECT * FROM quay_rise_quests WHERE profile=? AND day=? AND slot=?', identity.id, day, slot);
    if (!row || row.claimed_at) fail('RISE_ALREADY_CLAIMED', 409);
    if (row.progress < row.target) fail('RISE_QUEST_INCOMPLETE', 409);
    const meta = QUEST_BY_ID.get(row.quest_id) || QUEST_POOL[0];
    const claimed = await storage.run(
      'UPDATE quay_rise_quests SET claimed_at=? WHERE profile=? AND day=? AND slot=? AND claimed_at IS NULL',
      now, identity.id, day, slot
    );
    if (!claimed.changes) fail('RISE_ALREADY_CLAIMED', 409);
    await adjustUnifiedCoins(identity, meta.coins, `rise_quest:${day}:${row.quest_id}`, now);
    await addPetExp(identity, meta.petExp, now);
    await addSeasonPassExp(identity, 35, now);
    return { message: `รับรางวัล +${meta.coins} NUGA Coin และ +${meta.petExp} Pet XP!`, state: await riseSnapshot(identity, now) };
  }

  if (action === 'rerollQuest') {
    const slot = Number(body.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) fail('RISE_INVALID_QUEST', 400);
    const rows = await ensureDailyQuests(identity, day);
    if (rows.some((r) => r.rerolled)) fail('RISE_REROLL_USED', 409);
    const targetRow = rows.find((r) => r.slot === slot);
    if (!targetRow || targetRow.claimed_at) fail('RISE_ALREADY_CLAIMED', 409);
    const currentIds = new Set(rows.map((r) => r.quest_id));
    const alternatives = QUEST_POOL.filter((q) => !currentIds.has(q.id));
    const replacement = alternatives[(now + slot) % alternatives.length] || QUEST_POOL[0];
    await storage.run(
      'UPDATE quay_rise_quests SET quest_id=?,progress=0,target=?,rerolled=1 WHERE profile=? AND day=? AND slot=? AND claimed_at IS NULL',
      replacement.id, replacement.target, identity.id, day, slot
    );
    return { message: `เปลี่ยนเควสใหม่เป็น "${replacement.title}" แล้ว!`, state: await riseSnapshot(identity, now) };
  }

  if (action === 'claimCombo') {
    const tier = Number(body.tier);
    const reward = COMBO_REWARDS[tier];
    if (!reward) fail('RISE_INVALID_COMBO', 400);
    const rows = await ensureDailyQuests(identity, day);
    const done = rows.filter((r) => r.claimed_at).length;
    if (done < tier) fail('RISE_COMBO_LOCKED', 409);
    const inserted = await storage.run(
      'INSERT OR IGNORE INTO quay_rise_combos(profile,day,tier,claimed_at) VALUES(?,?,?,?)',
      identity.id, day, tier, now
    );
    if (!inserted.changes) fail('RISE_ALREADY_CLAIMED', 409);
    await adjustUnifiedCoins(identity, reward.coins, `rise_combo:${day}:${tier}`, now, reward.scrolls);
    await addPetExp(identity, reward.petExp, now);
    await addSeasonPassExp(identity, 45, now);
    return {
      message: `เปิดกล่อง ${reward.label} รับ +${reward.coins} NUGA Coin${reward.scrolls ? ` + ${reward.scrolls} ใบกันแตก` : ''} และ +${reward.petExp} Pet XP!`,
      state: await riseSnapshot(identity, now),
    };
  }

  if (action === 'answerFlash') {
    const choice = Number(body.choice);
    const custom = await storage.first('SELECT * FROM quay_rise_flash_events WHERE active=1 AND expires_at>? ORDER BY created_at DESC LIMIT 1', now);
    const event = custom
      ? { id: custom.id, correctIndex: custom.correct_index, rewardCoins: custom.reward_coins, explain: custom.explain || '', optionsLen: JSON.parse(custom.options_json).length }
      : (() => {
          const idx = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000) % BUILTIN_FLASH_QUESTS.length;
          const b = BUILTIN_FLASH_QUESTS[idx];
          return { id: `${b.id}:${day}`, correctIndex: b.correctIndex, rewardCoins: b.rewardCoins, explain: b.explain, optionsLen: b.options.length };
        })();
    if (!Number.isInteger(choice) || choice < 0 || choice >= event.optionsLen) fail('RISE_INVALID_CHOICE', 400);
    const correct = choice === event.correctIndex ? 1 : 0;
    const inserted = await storage.run(
      'INSERT OR IGNORE INTO quay_rise_flash_answers(event_id,profile,choice,correct,answered_at) VALUES(?,?,?,?,?)',
      event.id, identity.id, choice, correct, now
    );
    if (!inserted.changes) fail('RISE_ALREADY_ANSWERED', 409);
    const coins = correct ? event.rewardCoins : 5;
    await adjustUnifiedCoins(identity, coins, `rise_flash:${event.id}`, now);
    await addPetExp(identity, correct ? 30 : 10, now);
    await bumpQuestStyle(identity, ['flash_quiz'], now);
    return {
      correct: Boolean(correct),
      message: correct ? `ตอบถูก! รับ +${coins} NUGA Coin · ${event.explain}` : `เกือบถูก! รับค่าความรู้ +${coins} NUGA Coin · ${event.explain}`,
      state: await riseSnapshot(identity, now),
    };
  }

  if (action === 'claimMonthlyChest') {
    if (identity.guest || !identity.member?.id) fail('RISE_LOGIN_REQUIRED', 403);
    const tier = memberTierFor(identity);
    if (tier.id === 'free') fail('RISE_SUBSCRIPTION_REQUIRED', 403);
    const inserted = await storage.run(
      'INSERT OR IGNORE INTO quay_rise_member_claims(member_id,month_key,plan_tier,coins_granted,scrolls_granted,claimed_at) VALUES(?,?,?,?,?,?)',
      identity.member.id, month, tier.id, tier.coins, tier.scrolls, now
    );
    if (!inserted.changes) fail('RISE_MONTHLY_ALREADY_CLAIMED', 409);
    await adjustUnifiedCoins(identity, tier.coins, `rise_monthly_chest:${tier.id}:${month}`, now, tier.scrolls);
    await addPetExp(identity, tier.petExp, now);
    return {
      message: `เปิดกล่องสมาชิก ${tier.label} ประจำเดือน ${month} รับ +${tier.coins} NUGA Coin + ${tier.scrolls} ใบกันแตก + ${tier.petExp} Pet XP!`,
      state: await riseSnapshot(identity, now),
    };
  }

  if (action === 'saveHolding') {
    const symbol = String(body.symbol || '').trim().toUpperCase();
    if (!/^[A-Z0-9._-]{1,16}$/.test(symbol)) fail('RISE_INVALID_SYMBOL', 400);
    const market = ['thai', 'dr', 'us', 'tfex'].includes(body.market) ? body.market : 'thai';
    const avgCost = Number(body.avgCost);
    const shares = Number(body.shares || 100);
    const stopLoss = body.stopLoss !== '' && body.stopLoss != null ? Number(body.stopLoss) : null;
    const takeProfit = body.takeProfit !== '' && body.takeProfit != null ? Number(body.takeProfit) : null;
    if (!Number.isFinite(avgCost) || avgCost <= 0 || !Number.isFinite(shares) || shares <= 0) fail('RISE_INVALID_HOLDING', 400);
    if (stopLoss != null && (!Number.isFinite(stopLoss) || stopLoss <= 0)) fail('RISE_INVALID_HOLDING', 400);
    if (takeProfit != null && (!Number.isFinite(takeProfit) || takeProfit <= 0)) fail('RISE_INVALID_HOLDING', 400);
    const tier = memberTierFor(identity);
    const existing = await storage.first('SELECT id FROM quay_rise_portfolio WHERE profile=? AND symbol=? AND market=?', identity.id, symbol, market);
    if (!existing) {
      const count = (await storage.first('SELECT COUNT(*) AS n FROM quay_rise_portfolio WHERE profile=?', identity.id))?.n ?? 0;
      if (count >= tier.maxHoldings) fail('RISE_PORTFOLIO_LIMIT', 409);
    }
    const id = existing?.id || randomUUID();
    const notes = String(body.notes || '').trim().slice(0, 140);
    const planSource = body.planSource === 'scanner' ? 'scanner' : 'manual';
    if (existing) {
      await storage.run(
        'UPDATE quay_rise_portfolio SET avg_cost=?,shares=?,stop_loss=?,take_profit=?,plan_source=?,notes=?,updated_at=? WHERE id=? AND profile=?',
        avgCost, shares, stopLoss, takeProfit, planSource, notes, now, id, identity.id
      );
    } else {
      await storage.run(
        'INSERT INTO quay_rise_portfolio(id,profile,symbol,market,avg_cost,shares,stop_loss,take_profit,plan_source,notes,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        id, identity.id, symbol, market, avgCost, shares, stopLoss, takeProfit, planSource, notes, now
      );
    }
    await addPetExp(identity, 20, now);
    await bumpQuestStyle(identity, ['portfolio_guard'], now);
    return { message: `บันทึก ${symbol} เข้าพอร์ตเฝ้าสัญญาณแล้ว! คู่หูจะคอยเตือนทันทีเมื่อแตะจุดคัทหรือเป้า`, state: await riseSnapshot(identity, now) };
  }

  if (action === 'syncPlan') {
    const symbol = String(body.symbol || '').trim().toUpperCase();
    const market = ['thai', 'dr', 'us', 'tfex'].includes(body.market) ? body.market : 'thai';
    if (!/^[A-Z0-9._-]{1,16}$/.test(symbol)) fail('RISE_INVALID_SYMBOL', 400);
    const suggestion = await lookupLatestPriceAndPlan(symbol, market);
    if (!suggestion) fail('RISE_SYMBOL_NO_DATA', 404);
    await bumpQuestStyle(identity, ['portfolio_guard', 'scanner_open'], now);
    return { suggestion, message: `ดึงแผนเทคนิค 2R ของ ${symbol} แล้ว (SL ${suggestion.suggestedStop} / TP ${suggestion.suggestedTarget})`, state: await riseSnapshot(identity, now) };
  }

  if (action === 'deleteHolding') {
    const id = String(body.id || '');
    await storage.run('DELETE FROM quay_rise_portfolio WHERE id=? AND profile=?', id, identity.id);
    return { message: 'ลบรายการออกจากพอร์ตเฝ้าสัญญาณแล้ว', state: await riseSnapshot(identity, now) };
  }

  if (action === 'feedPet') {
    const cost = 15;
    await adjustUnifiedCoins(identity, -cost, `rise_pet_train:${day}`, now);
    const updated = await addPetExp(identity, 45, now);
    await storage.run('UPDATE quay_rise_pet_state SET mood_tip_index=mood_tip_index+1,last_talk_at=?,updated_at=? WHERE profile=?', now, now, identity.id);
    await bumpQuestStyle(identity, ['pet_bond'], now);
    return {
      message: updated.mountUnlocked
        ? `ฝึกคู่หูสำเร็จ (Lv.${updated.level})! ปลดล็อกร่างสัตว์ขี่แล้ว!`
        : `ฝึกคู่หูสำเร็จ (+45 Pet XP · Lv.${updated.level})!`,
      state: await riseSnapshot(identity, now),
    };
  }

  if (action === 'toggleMount') {
    const petRow = await ensurePetState(identity, now);
    const tier = memberTierFor(identity);
    const paidMonths = !identity.guest && identity.member?.id
      ? ((await storage.first('SELECT COUNT(*) AS n FROM quay_rise_member_claims WHERE member_id=?', identity.member.id))?.n ?? 0)
      : 0;
    const unlocked = Boolean(petRow.mount_unlocked || petRow.level >= PET_MOUNT_LEVEL || (tier.id === 'pro' && paidMonths >= 3));
    if (!unlocked) fail('RISE_MOUNT_LOCKED', 409);
    const nextActive = petRow.mount_active ? 0 : 1;
    await storage.run('UPDATE quay_rise_pet_state SET mount_unlocked=1,mount_active=?,updated_at=? WHERE profile=?', nextActive, now, identity.id);
    return {
      message: nextActive ? 'ขึ้นขี่สัตว์เลี้ยงแล้ว! วิ่งไวขึ้น +35% บนลาน' : 'ลงจากสัตว์ขี่แล้ว',
      state: await riseSnapshot(identity, now),
    };
  }

  const p2 = await applyPhase2Action(identity, body, now, {
    adjustUnifiedCoins,
    addPetExp,
    bumpQuestStyle,
    membership: { tier: memberTierFor(identity).id },
    snapshot: () => riseSnapshot(identity, now),
  });
  if (p2) return p2;

  fail('RISE_INVALID_ACTION', 400);
}

// --- Dedicated GM Console Operations (strictly Admin / GM only) ---

export async function gmConsoleSnapshot(member, now = Date.now()) {
  if (!isAdmin(member)) fail('GM_FORBIDDEN', 403);
  const day = cityDay(now);
  const [rooms, broadcasts, activeFlash, stats] = await Promise.all([
    storage.all(
      `SELECT r.id,r.title,r.tag,r.status,r.is_private AS isPrivate,r.priority,r.created_at AS createdAt,r.updated_at AS updatedAt,
        m.display_name AS ownerName,
        (SELECT COUNT(*) FROM community_plaza_room_messages msg WHERE msg.room_id=r.id) AS replyCount
       FROM community_plaza_rooms r LEFT JOIN members m ON m.id=r.owner_id
       WHERE r.status<>'closed' ORDER BY r.priority DESC, r.updated_at DESC LIMIT 30`
    ),
    storage.all(
      'SELECT seq,alias,body,linked_room AS linkedRoom,created_at AS createdAt FROM plaza_broadcasts WHERE owner_broadcast=1 ORDER BY seq DESC LIMIT 15'
    ),
    storage.first('SELECT * FROM quay_rise_flash_events WHERE active=1 AND expires_at>? ORDER BY created_at DESC LIMIT 1', now),
    storage.first(
      `SELECT
        (SELECT COUNT(*) FROM quay_profiles WHERE last_visit>?) AS activeWalkers,
        (SELECT COUNT(*) FROM quay_rise_businesses) AS totalBusinesses,
        (SELECT COUNT(*) FROM quay_rise_quests WHERE day=? AND claimed_at IS NOT NULL) AS questsClaimedToday,
        (SELECT COUNT(*) FROM quay_rise_portfolio) AS trackedHoldings,
        (SELECT COUNT(*) FROM quay_rpg_scans WHERE day=?) AS scansToday`,
      now - 15 * 60_000, day, day
    ),
  ]);
  return {
    day,
    stats: stats || { activeWalkers: 0, totalBusinesses: 0, questsClaimedToday: 0, trackedHoldings: 0, scansToday: 0 },
    rooms,
    broadcasts,
    activeFlash: activeFlash
      ? {
          id: activeFlash.id,
          symbol: activeFlash.symbol,
          question: activeFlash.question,
          options: JSON.parse(activeFlash.options_json),
          correctIndex: activeFlash.correct_index,
          rewardCoins: activeFlash.reward_coins,
          explain: activeFlash.explain,
          expiresAt: activeFlash.expires_at,
        }
      : null,
  };
}

export async function gmLaunchFlashEvent(member, body, now = Date.now()) {
  if (!isAdmin(member)) fail('GM_FORBIDDEN', 403);
  const question = String(body.question || '').trim().slice(0, 180);
  const options = Array.isArray(body.options) ? body.options.map((o) => String(o || '').trim().slice(0, 80)).filter(Boolean) : [];
  const correctIndex = Number(body.correctIndex);
  const rewardCoins = Math.min(200, Math.max(10, Number(body.rewardCoins) || 30));
  const symbol = String(body.symbol || 'SET').trim().toUpperCase().slice(0, 16);
  const explain = String(body.explain || '').trim().slice(0, 220);
  const hours = Math.min(24, Math.max(1, Number(body.hours) || 4));
  if (question.length < 8 || options.length < 2 || options.length > 4 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
    fail('GM_INVALID_FLASH_EVENT', 400);
  }
  await storage.run('UPDATE quay_rise_flash_events SET active=0 WHERE active=1');
  const id = randomUUID();
  await storage.run(
    'INSERT INTO quay_rise_flash_events(id,question,options_json,correct_index,reward_coins,symbol,explain,created_by,active,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)',
    id, question, JSON.stringify(options), correctIndex, rewardCoins, symbol, explain, member.id, now + hours * 3600_000, now
  );
  return { id, message: 'ปล่อยมินิเควสสดเข้าลานนักลงทุนแล้ว!' };
}

export async function gmGrantBonus(member, body, now = Date.now()) {
  if (!isAdmin(member)) fail('GM_FORBIDDEN', 403);
  const coins = Math.min(2000, Math.max(0, Math.round(Number(body.coins) || 0)));
  const scrolls = Math.min(10, Math.max(0, Math.round(Number(body.scrolls) || 0)));
  const targetMemberId = String(body.memberId || '').trim();
  const reason = `gm_bonus:${String(body.reason || 'event').trim().slice(0, 40)}`;
  if (!coins && !scrolls) fail('GM_EMPTY_BONUS', 400);
  if (!targetMemberId) fail('GM_TARGET_REQUIRED', 400);

  const target = await storage.first('SELECT id,display_name FROM members WHERE id=? OR line_id=?', targetMemberId, targetMemberId);
  if (!target) fail('GM_MEMBER_NOT_FOUND', 404);
  const profileRow = await storage.first('SELECT id FROM quay_profiles WHERE member_id=?', target.id);
  const profileId = profileRow?.id || `member:${target.id}`;
  const nowIso = new Date(now).toISOString();

  await storage.run('INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,100,100,?)', target.id, nowIso);
  if (coins > 0) {
    await storage.run('UPDATE community_coin_wallets SET balance=balance+?,lifetime_earned=lifetime_earned+?,updated_at=? WHERE member_id=?', coins, coins, nowIso, target.id);
    const wallet = await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?', target.id);
    await storage.run('INSERT OR IGNORE INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at) VALUES(?,?,?,?,?,?,?,?)',
      'gm:' + randomUUID(), target.id, coins, wallet?.balance ?? coins, 'gm_bonus', reason, 'โบนัสจาก GM', nowIso);
    await storage.run('UPDATE quay_rpg_profiles SET coins=?,protection_scrolls=protection_scrolls+?,revision=revision+1 WHERE profile=?',
      wallet?.balance ?? coins, scrolls, profileId);
  } else if (scrolls > 0) {
    await storage.run('UPDATE quay_rpg_profiles SET protection_scrolls=protection_scrolls+?,revision=revision+1 WHERE profile=?', scrolls, profileId);
  }
  return { message: `มอบโบนัสให้ ${target.display_name} (+${coins} NUGA Coin, +${scrolls} ใบกันแตก) แล้ว!` };
}
