import { ownedPlazaItems } from './gear-store.mjs';
import { randomUUID } from 'node:crypto';
import { storage, operation } from '../storage/database.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { bangkokDayKey, levelFromDays } from './scan-level.mjs';
import { costumes, defaultAppearance, pets, readAppearance, spritePath } from './appearance.mjs';
import { withBilling } from '../billing/store.mjs';
import { membershipFor } from '../membership/rights.mjs';
import { plazaGmKind, plazaRoleColumns, resolveGmIdentity } from './gm.mjs';
import { WEEKLY_2R_TITLE_PREFIX, WEEKLY_2R_MIN_RANKED_PLANS, weekly2RAsset, weekly2RSourceAllowed } from './weekly-2r-rules.mjs';

const fail = (code, status = 400) => {
  throw new RequestError(code, status);
};

export const SHOP_PERKS = [
  {
    id: 'ai_credits_3',
    itemType: 'perk',
    name: '🤖 +3 เครดิตถามน้องออม AI',
    detail: 'เพิ่มโควต้าถาม AI วิเคราะห์กราฟทันที +3 ครั้ง (แลกได้สัปดาห์ละ 1 ครั้ง)',
    coinPrice: 100,
    weeklyLimit: 1,
  },
  {
    id: 'priority_gm_pass',
    itemType: 'perk',
    name: '⚡ บัตรคิวพิเศษ GM 1-on-1',
    detail: 'ดันห้องถามบนหัวขึ้นบนสุดของคิว GM พร้อมป้ายทองเรืองแสง',
    coinPrice: 150,
    weeklyLimit: 3,
  },
];

export const SHOP_PRICES = {
  costume: Object.fromEntries(costumes.filter(c => c.coinPrice > 0).map(c => [c.id, c.coinPrice])),
  pet: Object.fromEntries(pets.filter(p => p.coinPrice > 0).map(p => [p.id, p.coinPrice])),
  perk: Object.fromEntries(SHOP_PERKS.map(p => [p.id, p.coinPrice])),
};

export function bangkokWeekKey(now = Date.now()) {
  const day = bangkokDayKey(now);
  const d = new Date(`${day}T00:00:00Z`);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function currentSupplyDropSlot(now = Date.now()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hour12: false }).format(new Date(now)));
  if (hour < 12) {
    return { slot: 'morning', label: 'รอบเช้า', spot: { id: 'drop-morning', label: '🎁 กล่องเสบียงเช้า +5🪙', x: 24, y: 52 }, tip: 'เปิดกล่องรอบเช้า +5 🪙! ลองกดเช็กโพลตลาดหรือส่องหุ้นเด่นบนป้ายกลางลาน' };
  }
  if (hour < 17) {
    return { slot: 'afternoon', label: 'รอบบ่าย', spot: { id: 'drop-afternoon', label: '🎁 กล่องเสบียงบ่าย +5🪙', x: 52, y: 66 }, tip: 'เปิดกล่องรอบบ่าย +5 🪙! เตรียมแผนรับมือรอบบ่ายและคุม Stop Loss กระชับ 1.5R–2.5R' };
  }
  return { slot: 'evening', label: 'รอบค่ำ', spot: { id: 'drop-evening', label: '🎁 กล่องเสบียงค่ำ +5🪙', x: 75, y: 49 }, tip: 'เปิดกล่องรอบค่ำ +5 🪙! ได้เวลาทำการบ้านหุ้นและดู DR80/US รอบดึก' };
}

async function getWallet(memberId) {
  const row = await storage.first('SELECT balance, lifetime_earned FROM community_coin_wallets WHERE member_id=?', memberId).catch(() => null);
  return {
    balance: Number(row?.balance || 0),
    lifetimeEarned: Number(row?.lifetime_earned || 0),
  };
}

function aiCreditOperations(memberId, credits, reason, now, id) {
  return [
    operation(`INSERT INTO ai_credit_accounts(member_id, balance)
      SELECT ?, ? WHERE EXISTS(SELECT 1 FROM community_coin_ledger WHERE id=?)
      ON CONFLICT(member_id) DO UPDATE SET balance=balance+excluded.balance`, memberId, credits, id),
    operation(`INSERT INTO ai_credit_events(id, member_id, actor_id, amount, balance_after, reason, created_at)
      SELECT ?, member_id, member_id, ?, balance, ?, ? FROM ai_credit_accounts
      WHERE member_id=? AND EXISTS(SELECT 1 FROM community_coin_ledger WHERE id=?)`,
    id, credits, reason, now, memberId, id),
  ];
}

export async function creditCoinsOnce(memberId, { amount, kind, refId, note = '', aiCredits = 0 }) {
  if (!memberId || !refId || !Number.isSafeInteger(amount) || amount <= 0) fail('INVALID_COIN_AMOUNT', 400);
  const id = randomUUID();
  const now = new Date().toISOString();
  const [entry, , wallet] = await storage.batch([
    operation(`INSERT INTO community_coin_ledger(id, member_id, amount, balance_after, kind, ref_id, note, created_at)
      SELECT ?, ?, ?, COALESCE((SELECT balance FROM community_coin_wallets WHERE member_id=?),0)+?, ?, ?, ?, ?
      WHERE NOT EXISTS(SELECT 1 FROM community_coin_ledger WHERE member_id=? AND kind=? AND ref_id=?)`,
    id, memberId, amount, memberId, amount, kind, refId, note, now, memberId, kind, refId),
    operation(`INSERT INTO community_coin_wallets(member_id, balance, lifetime_earned, updated_at)
      SELECT ?, ?, ?, ? WHERE EXISTS(SELECT 1 FROM community_coin_ledger WHERE id=?)
      ON CONFLICT(member_id) DO UPDATE SET balance=balance+excluded.balance,
        lifetime_earned=lifetime_earned+excluded.lifetime_earned, updated_at=excluded.updated_at`,
    memberId, amount, amount, now, id),
    operation('SELECT balance FROM community_coin_wallets WHERE member_id=?', memberId),
    ...(aiCredits ? aiCreditOperations(memberId, aiCredits, note, now, id) : []),
  ]);
  return { alreadyClaimed: !entry.changes, amount: entry.changes ? amount : 0, balance: wallet.results[0]?.balance ?? 0 };
}

export function awardWeekly2RTp(memberId, hitAt) {
  return creditCoinsOnce(memberId, {
    amount: 100,
    kind: 'claim:weekly_tp_bonus',
    refId: bangkokWeekKey(hitAt),
    note: 'รางวัลศึก 2R แผนถึงเป้า TP',
    aiCredits: 2,
  });
}

export async function getWeekly2RLeaderboard(now = Date.now(), { authorId = null } = {}) {
  const since = new Date(now - 21 * 86400_000).toISOString();
  const rows = await storage.all(
    `SELECT i.id, i.symbol, i.market, i.direction, i.entry_price, i.stop_loss, i.target_price,
       i.title, i.status, i.created_at, p.data_state, p.evidence_json IS NOT NULL AS verified,
       i.author_id, m.display_name, a.appearance, ${plazaRoleColumns}
     FROM community_weekly_2r_plans p
     JOIN community_trade_ideas i ON i.id=p.idea_id
     JOIN members m ON m.id=i.author_id
     LEFT JOIN community_avatars a ON a.member_id=i.author_id
     WHERE i.hidden=0 AND i.created_at>=? AND (? IS NULL OR i.author_id=?)
     ORDER BY i.created_at DESC, i.id DESC LIMIT 12`,
    since, authorId, authorId,
  );

  return rows.map(row => {
    const sign = row.direction === 'SHORT' ? -1 : 1;
    const risk = sign * (row.entry_price - row.stop_loss);
    const reward = sign * (row.target_price - row.entry_price);
    const appearance = readAppearance(row.appearance, plazaGmKind(row.author_id, row));
    return {
      id: row.id,
      symbol: row.symbol,
      market: row.market,
      direction: row.direction,
      rr: Number((reward / risk).toFixed(2)),
      title: row.title,
      status: row.status,
      dataState: row.data_state ?? (row.status !== 'active' && !row.verified ? 'unverified' : null),
      hasEvidence: Boolean(row.verified) && weekly2RSourceAllowed(row.market, now),
      authorName: appearance.alias || row.display_name,
      authorSprite: spritePath(appearance || defaultAppearance),
      createdAt: row.created_at,
    };
  });
}

function bangkokWeekStart(now) {
  const start = new Date(`${bangkokDayKey(now)}T00:00:00+07:00`);
  const weekday = new Date(`${bangkokDayKey(now)}T00:00:00Z`).getUTCDay() || 7;
  return start.valueOf() - (weekday - 1) * 86400_000;
}

export async function getWeekly2RAccuracy(now = Date.now()) {
  const weekStart = bangkokWeekStart(now);
  const rows = await storage.all(`
    WITH verified AS (
      SELECT i.author_id, p.result,
        ROW_NUMBER() OVER (PARTITION BY i.author_id,i.market,i.symbol ORDER BY i.created_at,i.id) AS first_plan
      FROM community_weekly_2r_plans p
      JOIN community_trade_ideas i ON i.id=p.idea_id
      WHERE i.hidden=0 AND p.evidence_json IS NOT NULL
        AND p.result IN ('hit_tp','hit_sl') AND p.result_ms>=? AND p.result_ms<=?
    ), scores AS (
      SELECT author_id, COUNT(*) AS decided, SUM(CASE WHEN result='hit_tp' THEN 1 ELSE 0 END) AS wins
      FROM verified WHERE first_plan=1 GROUP BY author_id HAVING COUNT(*)>=?
    )
    SELECT s.decided, s.wins, m.display_name, a.appearance
    FROM scores s JOIN members m ON m.id=s.author_id LEFT JOIN community_avatars a ON a.member_id=s.author_id
    ORDER BY 1.0*s.wins/s.decided DESC, s.decided DESC, m.display_name, s.author_id LIMIT 12
  `, weekStart, now, WEEKLY_2R_MIN_RANKED_PLANS);
  return {
    minPlans: WEEKLY_2R_MIN_RANKED_PLANS,
    week: bangkokWeekKey(now),
    rows: rows.map(row => ({
      name: readAppearance(row.appearance, plazaGmKind(row.author_id, row)).alias || row.display_name,
      wins: Number(row.wins),
      decided: Number(row.decided),
    })),
  };
}

export async function getMemberEconomyState(memberId, now = Date.now()) {
  const today = bangkokDayKey(now);
  const week = bangkokWeekKey(now);
  const weekSince = new Date(bangkokWeekStart(now)).toISOString();
  const midnight = Date.parse(today + 'T00:00:00+07:00');
  const startOfDay = new Date(midnight).toISOString();
  const endOfDay = new Date(midnight + 86400_000).toISOString();

  const drop = currentSupplyDropSlot(now);
  if (!memberId) {
    return {
      balance: 0,
      lifetimeEarned: 0,
      priorityPasses: 0,
      supplyDrop: { ...drop, coins: 5, claimed: false },
      claimables: [
        { id: 'daily_checkin', title: '⚡ เช็กอินประจำวัน', coins: 10, ready: false, claimed: false, hint: 'เข้า LINE แล้วกดเช็กอินรับทันที' },
        { id: 'daily_poll', title: '🐂 โหวตทิศทางตลาดวันนี้', coins: 10, ready: false, claimed: false, hint: 'โหวต Bull/Bear ด้านล่าง' },
        { id: 'daily_social', title: '💬 ทักทายซุ้ม / ตั้งห้องถามบนหัว', coins: 15, ready: false, claimed: false, hint: 'ส่งข้อความหรือตั้งห้องถาม GM' },
        { id: 'daily_pet_care', title: '🐾 ดูแลสัตว์เลี้ยงคู่ใจวันนี้', coins: 10, ready: false, claimed: false, hint: 'ลูบหัว ให้อาหาร หรือฝึกน้องคู่ใจ 1 ครั้ง' },
      ],
      readyCount: 0,
    };
  }

  const [wallet, ledgerRows, pollRow, socialRow, weekly2RRow, priorityRow, petCareRow] = await Promise.all([
    getWallet(memberId),
    storage.all(
      'SELECT kind, ref_id FROM community_coin_ledger WHERE member_id=? AND ref_id IN (?, ?, ?)',
      memberId,
      today,
      week,
      `${today}:${drop.slot}`
    ).catch(() => []),
    storage.first('SELECT vote FROM community_daily_polls WHERE day_key=? AND member_id=?', today, memberId).catch(() => null),
    storage.first(
      `SELECT
         EXISTS(SELECT 1 FROM community_messages WHERE sender_id=? AND created_at>=? AND created_at<?) AS chatted,
         EXISTS(SELECT 1 FROM community_plaza_rooms WHERE owner_id=? AND created_at>=? AND created_at<?) AS ro_opened,
         EXISTS(SELECT 1 FROM community_plaza_room_messages WHERE sender_id=? AND created_at>=? AND created_at<?) AS ro_replied,
         EXISTS(SELECT 1 FROM community_trade_ideas WHERE author_id=? AND created_at>=? AND created_at<?) AS posted`,
      memberId, startOfDay, endOfDay, memberId, startOfDay, endOfDay,
      memberId, startOfDay, endOfDay, memberId, startOfDay, endOfDay
    ).catch(() => null),
    storage.first(
      `SELECT COUNT(*) AS n,
         SUM(CASE WHEN i.status='hit_tp' AND p.idea_id IS NULL THEN 1 ELSE 0 END) AS tp_n
       FROM community_trade_ideas i
       LEFT JOIN community_weekly_2r_plans p ON p.idea_id=i.id
       WHERE i.author_id=? AND i.hidden=0 AND i.created_at >= ?
         AND (i.title LIKE ? OR p.idea_id IS NOT NULL)
         AND i.entry_price IS NOT NULL AND i.stop_loss IS NOT NULL AND i.target_price IS NOT NULL`,
      memberId,
      weekSince,
      `${WEEKLY_2R_TITLE_PREFIX}%`
    ).catch(() => null),
    storage.first(
      `SELECT
         SUM(CASE WHEN kind='buy:priority_gm_pass' THEN 1 ELSE 0 END) AS bought,
         SUM(CASE WHEN kind='use:priority_gm_pass' THEN 1 ELSE 0 END) AS used
       FROM community_coin_ledger WHERE member_id=?`,
      memberId
    ).catch(() => null),
    storage.first(
      `SELECT 1 AS cared
       FROM community_pet_companions
       WHERE member_id=? AND (last_petted_at >= ? OR last_fed_at >= ? OR last_trained_at >= ?)`,
      memberId, midnight, midnight, midnight
    ).catch(() => null),
  ]);

  const claimedSet = new Set(ledgerRows.map(r => `${r.kind}:${r.ref_id}`));
  const didSocial = Boolean(socialRow?.chatted || socialRow?.ro_opened || socialRow?.ro_replied || socialRow?.posted);
  const didPetCare = Boolean(petCareRow?.cared);
  const did2R = Number(weekly2RRow?.n || 0) > 0;
  const didTp = Number(weekly2RRow?.tp_n || 0) > 0;
  const priorityPasses = Math.max(0, Number(priorityRow?.bought || 0) - Number(priorityRow?.used || 0));

  const claimables = [
    {
      id: 'daily_checkin',
      title: '⚡ เช็กอินประจำวัน (+1 วัน EXP)',
      coins: 10,
      ready: !claimedSet.has(`claim:daily_checkin:${today}`),
      claimed: claimedSet.has(`claim:daily_checkin:${today}`),
      hint: 'กดรับได้เลยวันละ 1 ครั้ง (ครบทุก 7 วันโบนัส +50 🪙)',
    },
    {
      id: 'daily_poll',
      title: '🐂 โหวตทิศทางตลาดวันนี้',
      coins: 10,
      ready: Boolean(pollRow?.vote) && !claimedSet.has(`claim:daily_poll:${today}`),
      claimed: claimedSet.has(`claim:daily_poll:${today}`),
      hint: pollRow?.vote ? 'โหวตแล้ว! กดรับเหรียญได้เลย' : 'กดโหวต Bull / Bear ด้านล่างก่อน',
    },
    {
      id: 'daily_social',
      title: '💬 ทักทายในซุ้มหรือตั้งห้องถามบนหัว',
      coins: 15,
      ready: didSocial && !claimedSet.has(`claim:daily_social:${today}`),
      claimed: claimedSet.has(`claim:daily_social:${today}`),
      hint: didSocial ? 'ทำภารกิจแล้ว! กดรับเหรียญได้เลย' : 'ส่งข้อความในซุ้มหรือตั้งห้องถามบนหัว 1 ครั้ง',
    },
    {
      id: 'daily_pet_care',
      title: '🐾 ดูแลสัตว์เลี้ยงคู่ใจวันนี้',
      coins: 10,
      ready: didPetCare && !claimedSet.has(`claim:daily_pet_care:${today}`),
      claimed: claimedSet.has(`claim:daily_pet_care:${today}`),
      hint: didPetCare ? 'ดูแลน้องแล้ว! กดรับโบนัส +10 🪙' : 'เปิดมุม "🐾 เลี้ยงน้อง" แล้วกดลูบหัว / ให้อาหาร / ฝึกสกิล',
    },
    ...(did2R
      ? [{
          id: 'weekly_2r_submit',
          title: '🏆 โบนัสแผนเทรด R:R สัปดาห์นี้',
          coins: 30,
          ready: !claimedSet.has(`claim:weekly_2r_submit:${week}`),
          claimed: claimedSet.has(`claim:weekly_2r_submit:${week}`),
          hint: 'กดรับโบนัส +30 🪙',
        }]
      : []),
    ...(didTp
      ? [{
          id: 'weekly_tp_bonus',
          title: '🎯 โบนัสแผนถึงเป้า TP สัปดาห์นี้ (+2 AI ฟรี!)',
          coins: 100,
          aiBonus: 2,
          ready: !claimedSet.has(`claim:weekly_tp_bonus:${week}`),
          claimed: claimedSet.has(`claim:weekly_tp_bonus:${week}`),
          hint: 'สุดยอด! กดรับ +100 🪙 และ +2 เครดิตถามน้องออม AI ฟรี',
        }]
      : []),
  ];

  const readyCount = claimables.filter(c => c.ready).length;
  return {
    balance: wallet.balance,
    lifetimeEarned: wallet.lifetimeEarned,
    priorityPasses,
    supplyDrop: {
      ...drop,
      coins: 5,
      claimed: claimedSet.has(`claim:supply_drop:${today}:${drop.slot}`),
    },
    claimables,
    readyCount,
  };
}

export async function consumePriorityPass(memberId, roomId) {
  if (!memberId) fail('LOGIN_REQUIRED', 401);
  const row = await storage.first(
    `SELECT
       SUM(CASE WHEN kind='buy:priority_gm_pass' THEN 1 ELSE 0 END) AS bought,
       SUM(CASE WHEN kind='use:priority_gm_pass' THEN 1 ELSE 0 END) AS used
     FROM community_coin_ledger WHERE member_id=?`,
    memberId
  ).catch(() => null);
  const remaining = Math.max(0, Number(row?.bought || 0) - Number(row?.used || 0));
  if (remaining < 1) fail('NO_PRIORITY_PASS', 409);
  const wallet = await getWallet(memberId);
  await storage.run(
    `INSERT INTO community_coin_ledger(id, member_id, amount, balance_after, kind, ref_id, note, created_at)
     VALUES (?, ?, 0, ?, 'use:priority_gm_pass', ?, 'ใช้บัตรคิวพิเศษ GM 1-on-1', ?)`,
    randomUUID(),
    memberId,
    wallet.balance,
    roomId,
    new Date().toISOString()
  );
  return { ok: true, remaining: remaining - 1 };
}

export async function claimPlazaReward(actor, rewardId, now = Date.now()) {
  if (!actor) fail('LOGIN_REQUIRED', 401);
  if (actor.demo) fail('DEMO_READ_ONLY', 403);
  const member = await storage.first('SELECT * FROM members WHERE id=?', actor.id);
  if (!member) fail('LOGIN_REQUIRED', 401);

  const today = bangkokDayKey(now);
  const week = bangkokWeekKey(now);
  const state = await getMemberEconomyState(member.id, now);
  const target = state.claimables.find(c => c.id === rewardId);
  if (!target) fail('INVALID_REWARD', 400);
  if (target.claimed) return { ok: true, alreadyClaimed: true, balance: state.balance, economy: state };
  if (!target.ready) fail('REWARD_NOT_READY', 409);

  let bonusCoins = 0;

  if (rewardId === 'daily_checkin') {
    await storage.run('INSERT OR IGNORE INTO community_scan_days(member_id, scan_day) VALUES (?, ?)', member.id, today);
    const dayRow = await storage.first('SELECT COUNT(*) AS days FROM community_scan_days WHERE member_id=?', member.id);
    if (Number(dayRow?.days || 0) > 0 && Number(dayRow.days) % 7 === 0) {
      bonusCoins = 50;
    }
  }

  const refId = rewardId.startsWith('weekly_') ? week : today;
  const totalAmount = target.coins + bonusCoins;
  const credited = rewardId === 'weekly_tp_bonus'
    ? await awardWeekly2RTp(member.id, now)
    : await creditCoinsOnce(member.id, {
      amount: totalAmount,
      kind: `claim:${rewardId}`,
      refId,
      note: target.title,
    });
  const aiGranted = !credited.alreadyClaimed && rewardId === 'weekly_tp_bonus' ? 2 : 0;

  const nextEconomy = await getMemberEconomyState(member.id, now);
  return {
    ok: true,
    alreadyClaimed: credited.alreadyClaimed,
    earnedCoins: credited.amount,
    bonusCoins,
    aiGranted,
    balance: nextEconomy.balance,
    economy: nextEconomy,
  };
}

export async function claimPlazaSupplyDrop(actor, now = Date.now()) {
  if (!actor) fail('LOGIN_REQUIRED', 401);
  if (actor.demo) fail('DEMO_READ_ONLY', 403);
  const member = await storage.first('SELECT * FROM members WHERE id=?', actor.id);
  if (!member) fail('LOGIN_REQUIRED', 401);

  const today = bangkokDayKey(now);
  const drop = currentSupplyDropSlot(now);
  const refId = `${today}:${drop.slot}`;
  const credited = await creditCoinsOnce(member.id, {
    amount: 5,
    kind: 'claim:supply_drop',
    refId,
    note: `กล่องเสบียงลานนักเทรด (${drop.label})`,
  });
  const nextEconomy = await getMemberEconomyState(member.id, now);
  return {
    ok: true,
    alreadyClaimed: credited.alreadyClaimed,
    earnedCoins: credited.amount,
    tip: drop.tip,
    balance: nextEconomy.balance,
    economy: nextEconomy,
  };
}

export async function purchasePlazaItem(actor, { itemType, itemId }, now = Date.now()) {
  if (!actor) fail('LOGIN_REQUIRED', 401);
  if (actor.demo) fail('DEMO_READ_ONLY', 403);
  const member = await storage.first('SELECT * FROM members WHERE id=?', actor.id);
  if (!member) fail('LOGIN_REQUIRED', 401);

  const price = SHOP_PRICES[itemType]?.[itemId];
  if (!Number.isInteger(price) || price <= 0) fail('INVALID_SHOP_ITEM', 400);

  const week = bangkokWeekKey(now);
  const ts = new Date(now).toISOString();
  const kind = `buy:${itemId}`;
  const collectsItem = itemType === 'costume' || itemType === 'pet';
  const buysAiCredits = itemType === 'perk' && itemId === 'ai_credits_3';
  const id = randomUUID();
  const ownedCheck = operation('SELECT 1 AS owned FROM community_owned_items WHERE member_id=? AND item_type=? AND item_id=?', member.id, itemType, itemId);
  const weeklyCheck = operation('SELECT 1 AS bought FROM community_coin_ledger WHERE member_id=? AND kind=? AND ref_id=?', member.id, kind, week);
  const guard = collectsItem ? ownedCheck : buysAiCredits ? weeklyCheck : operation('SELECT 1 WHERE 0');

  const purchase = await storage.batch([
    operation('SELECT balance FROM community_coin_wallets WHERE member_id=?', member.id),
    guard,
    operation(`INSERT INTO community_coin_ledger(id, member_id, amount, balance_after, kind, ref_id, note, created_at)
      SELECT ?, member_id, ?, balance-?, ?, ?, ?, ? FROM community_coin_wallets
      WHERE member_id=? AND balance>=? AND NOT EXISTS(${guard.sql})`,
    id, -price, price, kind, itemType === 'perk' ? week : `${itemType}:${itemId}`, `แลกซื้อ ${itemType}:${itemId}`, ts,
    member.id, price, ...guard.params),
    operation(`UPDATE community_coin_wallets SET balance=balance-?, updated_at=?
      WHERE member_id=? AND EXISTS(SELECT 1 FROM community_coin_ledger WHERE id=?)`, price, ts, member.id, id),
    ...(collectsItem ? [operation(`INSERT INTO community_owned_items(member_id, item_type, item_id, source, acquired_at)
      SELECT ?, ?, ?, 'coins', ? WHERE EXISTS(SELECT 1 FROM community_coin_ledger WHERE id=?)`, member.id, itemType, itemId, ts, id)] : []),
    ...(buysAiCredits ? [
      ...aiCreditOperations(member.id, 3, 'แลกด้วยเหรียญนักออม 100 เหรียญ', ts, id),
      operation('SELECT balance FROM ai_credit_accounts WHERE member_id=?', member.id),
    ] : []),
  ]);
  const [wallet, blocked, debit] = purchase;
  const previousBalance = wallet.results[0]?.balance ?? 0;
  if (!debit.changes) {
    if (previousBalance < price) fail('INSUFFICIENT_COINS', 402);
    if (blocked.results.length) fail(collectsItem ? 'ALREADY_OWNED' : 'WEEKLY_PERK_LIMIT_REACHED', 409);
    fail('PURCHASE_FAILED', 409);
  }

  const ownedRows = await ownedPlazaItems(member.id);
  return {
    ok: true,
    balance: previousBalance - price,
    aiBalance: buysAiCredits ? purchase.at(-1).results[0]?.balance ?? null : null,
    ownedItems: ownedRows.map(r => `${r.item_type}:${r.item_id}`),
    economy: await getMemberEconomyState(member.id, now),
  };
}

export async function submitWeekly2RPlan(actor, input = {}) {
  if (!actor) fail('LOGIN_REQUIRED', 401);
  if (actor.demo) fail('DEMO_READ_ONLY', 403);
  const raw = await storage.first('SELECT * FROM members WHERE id=?', actor.id);
  if (!raw) fail('LOGIN_REQUIRED', 401);
  const member = await withBilling(raw);
  const rights = membershipFor(member);
  const gm = await resolveGmIdentity(member);
  if (!gm.isGm && !rights.capabilities.communityPosting && rights.tier !== 'trial' && rights.tier !== 'subscriber') {
    fail('MEMBERSHIP_REQUIRED', 403);
  }

  const market = ['thai', 'dr', 'tfex', 'us'].includes(input.market) ? input.market : 'thai';
  const symbol = String(input.symbol || '').trim().toUpperCase();
  if (!weekly2RAsset(market, symbol)) fail('INVALID_SYMBOL', 400);
  if (!weekly2RSourceAllowed(market)) fail('WEEKLY_2R_SOURCE_UNAVAILABLE', 503);
  const direction = ['LONG', 'SHORT'].includes(String(input.direction || '').toUpperCase())
    ? String(input.direction).toUpperCase()
    : 'LONG';
  const levels = [input.entryPrice, input.stopLoss, input.targetPrice]
    .map(value => Math.round(Number(value) * 10_000));
  if (levels.some(value => !Number.isSafeInteger(value) || value <= 0)) fail('INVALID_PRICE_LEVELS', 400);
  const [entryTicks, stopTicks, targetTicks] = levels;
  const sign = direction === 'SHORT' ? -1 : 1;
  const risk = sign * (entryTicks - stopTicks);
  const reward = sign * (targetTicks - entryTicks);
  if (risk <= 0 || reward <= 0) fail('INVALID_2R_DIRECTION', 400);
  if (reward / 2 < risk) fail('RR_BELOW_2R', 400);
  const rr = Number((reward / risk).toFixed(2));
  const [entry, sl, tp] = levels.map(value => value / 10_000);

  const thesis = String(input.thesis || `แผนศึก 2R ประจำสัปดาห์ ${symbol} (${direction}) อัตรา R:R 1:${rr}`).trim().slice(0, 1000);
  const title = `${WEEKLY_2R_TITLE_PREFIX}${rr}] ${symbol} ${direction} · เป้า ${tp}`.slice(0, 120);
  const now = new Date().toISOString();
  const id = randomUUID();

  await storage.batch([
    operation(`INSERT INTO community_trade_ideas
      (id, room_id, author_id, market, symbol, direction, timeframe, entry_price, stop_loss, target_price, title, thesis, status, pinned, hidden, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, '1d', ?, ?, ?, ?, ?, 'active', 0, 0, ?, ?)`,
    id, market, member.id, market, symbol, direction, entry, sl, tp, title, thesis, now, now),
    operation('INSERT INTO community_weekly_2r_plans(idea_id) VALUES (?)', id),
    operation('INSERT OR IGNORE INTO community_scan_days(member_id, scan_day) VALUES (?, ?)', member.id, bangkokDayKey()),
  ]);
  const leaderboard = await getWeekly2RLeaderboard();
  const economy = await getMemberEconomyState(member.id);
  return { ok: true, ideaId: id, rr, leaderboard, economy };
}
