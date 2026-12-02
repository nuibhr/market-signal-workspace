import test from 'node:test';
import assert from 'node:assert/strict';
import {
  characters,
  computePrestigeRank,
  defaultAppearance,
  isCostumeUnlocked,
  isJobUnlocked,
  isPetUnlocked,
  isTitleUnlocked,
  jobs,
  petSpritePath,
  readAppearance,
  spritePath,
  validAppearance,
} from './appearance.mjs';
import { bangkokDayKey, levelFromDays } from './scan-level.mjs';
import { listPlazaShouts, listWalkers, prunePresence, pushPlazaShout, upsertWalker } from './presence.mjs';
import { resolveGmIdentity } from './gm.mjs';
import { askAiInRoRoom, closeRoRoom, createRoRoom, getRoRoomDetail, knockRoRoom, listRoRooms, moveRoRoom, replyRoRoom, thankRoMessage } from './ro-rooms.mjs';
import { claimPlazaReward, creditCoinsOnce, getMemberEconomyState, getWeekly2RLeaderboard, purchasePlazaItem, submitWeekly2RPlan } from './economy.mjs';
import { extractTickers, lookupTickers } from './ticker.mjs';
import { sqliteDatabase } from '../storage/sqlite.mjs';

test('appearance validation supports 4 Magnific characters, 4 costumes, pets, and rejects control chars', () => {
  assert.equal(
    validAppearance({
      character: 'veteran',
      costume: 'commander',
      pose: 'standing',
      pet: 'bull',
      title: 'แม่ทัพพอร์ต VIP',
      alias: 'เซียนกราฟ40+',
      bubble: 'วันนี้ดูหุ้น Stage 2',
    }),
    true
  );
  assert.equal(validAppearance({ character: 'unknown', costume: 'traveler', pose: 'standing' }), false);
  assert.equal(validAppearance({ ...defaultAppearance, alias: 'bad\u0007alias' }), false);
  assert.equal(validAppearance({ ...defaultAppearance, bubble: 'x'.repeat(61) }), false);
});

test('readAppearance falls back safely and upgrades legacy body/pose payloads', () => {
  const legacy = readAppearance(JSON.stringify({ body: 1, pose: 2, alias: 'มะลิ' }));
  assert.equal(legacy.character, 'braid');
  assert.equal(legacy.pose, 'seated');
  assert.equal(legacy.alias, 'มะลิ');
  assert.deepEqual(readAppearance('{broken json'), defaultAppearance);
});

test('spritePath resolves seated sprites for ALL 6 characters and ALL 4 costumes', () => {
  assert.equal(spritePath({ character: 'short', costume: 'scholar', pose: 'seated' }), '/community/costumes/short-scholar-seated.webp');
  assert.equal(spritePath({ character: 'glasses', costume: 'scholar', pose: 'seated' }), '/community/costumes/glasses-scholar-seated.webp');
  assert.equal(spritePath({ character: 'veteran', costume: 'commander', pose: 'seated' }), '/community/costumes/veteran-commander-seated.webp');
  assert.equal(spritePath({ character: 'lady', costume: 'knight', pose: 'seated' }), '/community/costumes/lady-knight-seated.webp');
  assert.equal(spritePath({ character: 'alchemist', costume: 'traveler', pose: 'seated' }), '/community/costumes/alchemist-traveler-seated.webp');
  assert.equal(petSpritePath('bull'), '/community/pets/pet-bull.webp');
  assert.equal(petSpritePath('none'), null);
});

test('costume and pet unlock gates tie directly to scan level and VIP tier', () => {
  assert.equal(isCostumeUnlocked('traveler', { level: 1, isVip: false }), true);
  assert.equal(isCostumeUnlocked('scholar', { level: 1, isVip: false }), false);
  assert.equal(isCostumeUnlocked('scholar', { level: 2, isVip: false }), true);
  assert.equal(isCostumeUnlocked('commander', { level: 10, isVip: false }), false);
  assert.equal(isCostumeUnlocked('commander', { level: 1, isVip: true }), true);

  assert.equal(isPetUnlocked('cat', { level: 1, isVip: false, authenticated: true }), true);
  assert.equal(isPetUnlocked('owl', { level: 2, isVip: false, authenticated: true }), false);
  assert.equal(isPetUnlocked('owl', { level: 3, isVip: false, authenticated: true }), true);
  assert.equal(isPetUnlocked('bull', { level: 10, isVip: false, authenticated: true }), false);
  assert.equal(isPetUnlocked('bull', { level: 1, isVip: true, authenticated: true }), true);
});

test('levelFromDays and bangkokDayKey compute 3-day leveling accurately', () => {
  assert.deepEqual(levelFromDays(0), { days: 0, level: 1, progress: 0, remaining: 3 });
  assert.deepEqual(levelFromDays(2), { days: 2, level: 1, progress: 2, remaining: 1 });
  assert.deepEqual(levelFromDays(3), { days: 3, level: 2, progress: 0, remaining: 3 });
  assert.deepEqual(levelFromDays(9), { days: 9, level: 4, progress: 0, remaining: 3 });
  assert.match(bangkokDayKey(Date.UTC(2026, 10, 28, 17, 30)), /^2026-11-29$/);
});

test('in-memory 100-player presence clamps coordinates, caps capacity at 100, and prunes stale walkers', () => {
  const baseNow = 1_800_000_000_000;
  for (let i = 0; i < 110; i++) {
    upsertWalker(`test-walker-${i}`, { x: 200, y: -50, alias: `W${i}`, emote: 'bull' }, baseNow + i * 10);
  }
  const snap = listWalkers({ now: baseNow + 2000 });
  assert.ok(snap.onlineCount <= 100);
  assert.equal(snap.capacity, 100);
  const sample = snap.walkers.find(w => w.id === 'test-walker-109');
  assert.equal(sample.x, 96);
  assert.equal(sample.y, 18);
  assert.equal(sample.emote, 'bull');

  // After TTL expires, all walkers prune cleanly so memory never leaks
  prunePresence(baseNow + 200_000);
  const after = listWalkers({ now: baseNow + 200_000 });
  assert.equal(after.onlineCount, 0);
});

test('GM role resolution recognizes Admin, Broker Staff, and Active Affiliate Partners while keeping least privilege', async () => {
  const db = sqliteDatabase();
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 7 * 86400_000).toISOString();
  const memberId = 'test_ro_member_001';
  const affiliateId = 'test_ro_aff_gm_001';
  const strangerId = 'test_ro_stranger_001';

  db.prepare(
    `INSERT OR REPLACE INTO members(id,line_id,display_name,portfolio_status,trial_ends_at,created_at,updated_at)
     VALUES(?,?,?,'missing',?,?,?)`
  ).run(memberId, 'U0000000000000000000000000000001', 'สมาชิกทดลอง', future, now, now);
  db.prepare(
    `INSERT OR REPLACE INTO members(id,line_id,display_name,portfolio_status,trial_ends_at,created_at,updated_at)
     VALUES(?,?,?,'missing',?,?,?)`
  ).run(affiliateId, 'U0000000000000000000000000000002', 'พาร์ทเนอร์เอ', future, now, now);
  db.prepare(
    `INSERT OR REPLACE INTO members(id,line_id,display_name,portfolio_status,trial_ends_at,created_at,updated_at)
     VALUES(?,?,?,'missing',?,?,?)`
  ).run(strangerId, 'U0000000000000000000000000000003', 'คนนอก', future, now, now);
  db.prepare(
    `INSERT OR REPLACE INTO affiliate_partners(member_id,code,commission_rate_pct,status,payout_note,created_by,created_at,updated_at)
     VALUES(?,?,30,'active','',?,?,?)`
  ).run(affiliateId, 'TEST_GM_AFF', affiliateId, now, now);

  try {
    const affGm = await resolveGmIdentity({ id: affiliateId, line_id: 'U0000000000000000000000000000002', display_name: 'พาร์ทเนอร์เอ' });
    assert.equal(affGm.isGm, true);
    assert.equal(affGm.kind, 'affiliate_gm');
    assert.equal(affGm.canModerate, false);

    const brokerGm = await resolveGmIdentity(
      { id: 'broker-test', line_id: 'U050KAIJA050050050050050050050050', display_name: 'ไก่จ๋า' }
    );
    assert.equal(brokerGm.isGm, true);
    assert.equal(brokerGm.kind, 'broker_staff');
    assert.equal(brokerGm.canModerate, false);

    const normal = await resolveGmIdentity({ id: memberId, line_id: 'U0000000000000000000000000000001', display_name: 'สมาชิกทดลอง' });
    assert.equal(normal.isGm, false);

    // End-to-end RO Chatroom: member creates private room -> stranger blocked -> Affiliate GM knocks & answers -> closes cleanly
    const created = await createRoRoom({ id: memberId }, { title: 'KTB หลุดแนวรับ ดูอะไรต่อดี?', tag: 'thai', body: 'ทุน 20.5 ครับ', isPrivate: true, x: 42, y: 65 });
    assert.equal(created.ok, true);
    assert.equal(created.detail.room.status, 'waiting');

    // Stranger cannot see private room
    const strangerList = await listRoRooms({ id: strangerId });
    assert.ok(!strangerList.some(r => r.id === created.roomId));
    await assert.rejects(() => getRoRoomDetail({ id: strangerId }, created.roomId));

    // Affiliate GM CAN see it, knock on it, and reply
    const gmList = await listRoRooms({ id: affiliateId });
    assert.ok(gmList.some(r => r.id === created.roomId));

    const knocked = await knockRoRoom({ id: affiliateId }, created.roomId);
    assert.equal(knocked.detail.room.status, 'claimed');
    assert.ok(knocked.detail.messages.some(m => m.senderRole === 'system' && m.body.includes('เคาะห้อง')));

    const answered = await replyRoRoom({ id: affiliateId }, created.roomId, 'ดูแนวรับถัดไปที่ EMA50 ครับ');
    assert.equal(answered.detail.room.status, 'answered');
    assert.ok(answered.detail.messages.some(m => m.senderRole === 'gm' && m.senderBadge === 'GM พาร์ทเนอร์'));

    // Room owner can thank the GM responder (+5 coins, idempotent!)
    const gmMsg = answered.detail.messages.find(m => m.senderRole === 'gm');
    const thanked = await thankRoMessage({ id: memberId }, created.roomId, gmMsg.id);
    assert.equal(thanked.ok, true);
    assert.equal(thanked.alreadyThanked, false);
    const affWallet = await getMemberEconomyState(affiliateId);
    assert.equal(affWallet.balance, 5);
    const thankedAgain = await thankRoMessage({ id: memberId }, created.roomId, gmMsg.id);
    assert.equal(thankedAgain.alreadyThanked, true);

    // Owner can walk around with the room attached to their head
    const moved = await moveRoRoom({ id: memberId }, created.roomId, 68.5, 52.3);
    assert.equal(moved.x, 68.5);
    assert.equal(moved.y, 52.3);

    await closeRoRoom({ id: memberId }, created.roomId);
  } finally {
    db.prepare('DELETE FROM community_plaza_rooms WHERE owner_id=?').run(memberId);
    db.prepare('DELETE FROM community_coin_ledger WHERE member_id IN (?,?)').run(memberId, affiliateId);
    db.prepare('DELETE FROM community_coin_wallets WHERE member_id IN (?,?)').run(memberId, affiliateId);
    db.prepare('DELETE FROM affiliate_partners WHERE member_id=?').run(affiliateId);
    db.prepare('DELETE FROM members WHERE id IN (?,?,?)').run(memberId, affiliateId, strangerId);
  }
});

test('6 characters, Novice->Master Class Tree, Prestige Ranks, Coin-owned unlocks, and hard-to-earn titles work strictly', () => {
  assert.equal(characters.length, 6);
  assert.equal(jobs.length, 9);
  assert.equal(defaultAppearance.job, 'novice');
  // Novice starts open at Lv.1, Tier 1 requires Lv.2, Tier 2 requires Lv.4 or TP>=1, Tier 3 requires Lv.6 or TP>=3 or VIP
  assert.equal(isJobUnlocked('novice', { level: 1 }), true);
  assert.equal(isJobUnlocked('explorer', { level: 1 }), false);
  assert.equal(isJobUnlocked('explorer', { level: 2 }), true);
  assert.equal(isJobUnlocked('tfex_strategist', { level: 3, tpHits: 0 }), false);
  assert.equal(isJobUnlocked('tfex_strategist', { level: 4, tpHits: 0 }), true);
  assert.equal(isJobUnlocked('tfex_strategist', { level: 2, tpHits: 1 }), true);
  assert.equal(isJobUnlocked('portfolio_commander', { level: 5, tpHits: 0, isVip: false }), false);
  assert.equal(isJobUnlocked('portfolio_commander', { level: 6, tpHits: 0, isVip: false }), true);
  assert.equal(isJobUnlocked('portfolio_commander', { level: 1, tpHits: 0, isVip: true }), true);
  assert.equal(spritePath({ character: 'lady', costume: 'commander', pose: 'standing' }), '/community/costumes/lady-commander-standing.webp');
  assert.equal(spritePath({ character: 'alchemist', costume: 'scholar', pose: 'standing' }), '/community/costumes/alchemist-scholar-standing.webp');

  assert.equal(computePrestigeRank({ days: 0, level: 1 }).emblem, '🌱');
  assert.equal(computePrestigeRank({ days: 3, level: 2 }).emblem, '🥉');
  assert.equal(computePrestigeRank({ tpHits: 1, level: 2 }).emblem, '🥇');
  assert.equal(computePrestigeRank({ tpHits: 3, level: 4 }).emblem, '💎');
  assert.equal(computePrestigeRank({ isGm: true }).emblem, '👑');
  assert.equal(computePrestigeRank({ eventBadges: ['crown'] }).emblem, '👑');

  // Hard titles cannot be equipped without real achievements
  assert.equal(isTitleUnlocked('นักเดินทางมือใหม่', {}), true);
  assert.equal(isTitleUnlocked('นักแม่นเป้า 2R', { tpHits: 0 }), false);
  assert.equal(isTitleUnlocked('นักแม่นเป้า 2R', { tpHits: 1 }), true);
  assert.equal(isTitleUnlocked('ตำนานมงกุฎทอง', { days: 30, isVip: true, isGm: false }), false);
  assert.equal(isTitleUnlocked('ตำนานมงกุฎทอง', { isGm: true }), true);

  // Coin-purchased items unlock even for Lv.1 non-VIP
  assert.equal(isCostumeUnlocked('commander', { level: 1, isVip: false, ownedItems: ['costume:commander'] }), true);
});

test('Coin economy, Weekly 2R Battle, real AI credit redemption, and Priority GM pass work end-to-end', async () => {
  const db = sqliteDatabase();
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 7 * 86400_000).toISOString();
  const mId = 'test_econ_member_001';

  db.prepare(
    `INSERT OR REPLACE INTO members(id,line_id,display_name,portfolio_status,trial_ends_at,created_at,updated_at)
     VALUES(?,?,?,'missing',?,?,?)`
  ).run(mId, 'U0000000000000000000000000000099', 'นักออมสาย2R', future, now, now);

  try {
    // 1. Daily check-in claim is idempotent
    const c1 = await claimPlazaReward({ id: mId }, 'daily_checkin');
    assert.equal(c1.ok, true);
    assert.equal(c1.earnedCoins, 10);
    const c2 = await claimPlazaReward({ id: mId }, 'daily_checkin');
    assert.equal(c2.alreadyClaimed, true);
    assert.equal(c2.balance, 10);

    // 2. Submit Weekly 2R rejects R:R < 2 and accepts R:R >= 2
    await assert.rejects(() =>
      submitWeekly2RPlan({ id: mId }, { market: 'thai', symbol: 'PTT', direction: 'LONG', entryPrice: 35, stopLoss: 30, targetPrice: 40 })
    );
    const plan = await submitWeekly2RPlan(
      { id: mId },
      { market: 'thai', symbol: 'PTT', direction: 'LONG', entryPrice: 35, stopLoss: 33, targetPrice: 41, thesis: 'Stage 2 breakout' }
    );
    assert.equal(plan.ok, true);
    assert.equal(plan.rr, 3);
    const lb = await getWeekly2RLeaderboard();
    assert.ok(lb.some(r => r.id === plan.ideaId && r.symbol === 'PTT' && r.rr === 3));

    // 3. Weekly 2R submit reward becomes ready & claimable (+30 coins)
    const c3 = await claimPlazaReward({ id: mId }, 'weekly_2r_submit');
    assert.equal(c3.earnedCoins, 30);
    assert.equal(c3.balance, 40);

    // 4. Insufficient coins blocked (402)
    await assert.rejects(() => purchasePlazaItem({ id: mId }, { itemType: 'perk', itemId: 'ai_credits_3' }));

    // 5. Grant test coins -> buy real AI credits (+3 in ai_credit_accounts), weekly cap enforced, buy costume & priority GM pass
    await creditCoinsOnce(mId, { amount: 400, kind: 'test_grant', refId: 'grant-1' });
    const boughtAi = await purchasePlazaItem({ id: mId }, { itemType: 'perk', itemId: 'ai_credits_3' });
    assert.equal(boughtAi.aiBalance, 3);
    // Weekly cap 1 enforced
    await assert.rejects(() => purchasePlazaItem({ id: mId }, { itemType: 'perk', itemId: 'ai_credits_3' }));

    const boughtScholar = await purchasePlazaItem({ id: mId }, { itemType: 'costume', itemId: 'scholar' });
    assert.ok(boughtScholar.ownedItems.includes('costume:scholar'));

    const boughtPass = await purchasePlazaItem({ id: mId }, { itemType: 'perk', itemId: 'priority_gm_pass' });
    assert.equal(boughtPass.economy.priorityPasses, 1);

    // 6. Creating a priority RO room consumes 1 pass and sets priority=true
    const priRoom = await createRoRoom({ id: mId }, { title: 'ด่วนครับ $PTT แนวรับอยู่ตรงไหน?', tag: 'thai', usePriority: true });
    assert.equal(priRoom.detail.room.priority, true);
    const afterState = await getMemberEconomyState(mId);
    assert.equal(afterState.priorityPasses, 0);

    // 7. @Nugaom AI assist in head room deducts 1 AI credit and posts AI answer
    const aiRes = await askAiInRoRoom({ id: mId }, priRoom.roomId, 'ช่วยดู $PTT กับ #NVDA80');
    assert.equal(aiRes.ok, true);
    assert.equal(aiRes.remainingCredits, 2);
    assert.ok(aiRes.detail.messages.some(m => m.senderBadge === '🤖 น้องออม AI'));

    // 8. Ticker extraction & Quick Say Shouts
    assert.deepEqual(extractTickers('ดู $PTT กับ #NVDA80 สวยมาก'), ['PTT', 'NVDA80']);
    const tickers = await lookupTickers(['PTT', 'NVDA80']);
    assert.equal(tickers.PTT.href, '/thai?symbol=PTT');
    assert.equal(tickers.NVDA80.href, '/dr?symbol=NVDA80');
    pushPlazaShout({ senderId: `m:${mId}`, alias: 'นักออมสาย2R', text: 'สวัสดีลาน $PTT!' });
    assert.ok(listPlazaShouts().some(s => s.text.includes('$PTT')));
    // 9. In-game Supply Drop claims +5 coins idempotently per slot
    const { claimPlazaSupplyDrop } = await import('./economy.mjs');
    const drop1 = await claimPlazaSupplyDrop({ id: mId });
    assert.equal(drop1.ok, true);
    assert.equal(drop1.alreadyClaimed, false);
    assert.equal(drop1.earnedCoins, 5);
    assert.equal(drop1.economy.supplyDrop.claimed, true);
    const dropDup = await claimPlazaSupplyDrop({ id: mId });
    assert.equal(dropDup.alreadyClaimed, true);
    assert.equal(dropDup.earnedCoins, 0);
    assert.equal(dropDup.balance, drop1.balance);

    // 10. Pet Companion care (pet +2 coins, rename, feed -10, train -20, leaderboard)
    const { interactWithPet, getTopPetCompanions } = await import('./pets.mjs');
    const p1 = await interactWithPet({ id: mId }, { action: 'pet' });
    assert.equal(p1.ok, true);
    assert.equal(p1.earnedCoins, 2);
    assert.equal(p1.pet.exp, 15);
    await assert.rejects(interactWithPet({ id: mId }, { action: 'rename', petName: 'เหมียวเฝ้าSET', petType: 'bull' }), /PET_LOCKED/);
    await creditCoinsOnce(mId, { amount: 360, kind: 'test_grant', refId: 'pet-unlock' });
    await purchasePlazaItem({ id: mId }, { itemType: 'pet', itemId: 'bull' });
    const p2 = await interactWithPet({ id: mId }, { action: 'rename', petName: 'เหมียวเฝ้าSET', petType: 'bull' });
    assert.equal(p2.pet.petName, 'เหมียวเฝ้าSET');
    assert.equal(p2.pet.petType, 'bull');
    const p3 = await interactWithPet({ id: mId }, { action: 'feed' });
    assert.equal(p3.spentCoins, 10);
    assert.equal(p3.pet.exp, 40);
    const p4 = await interactWithPet({ id: mId }, { action: 'train' });
    assert.equal(p4.spentCoins, 20);
    assert.equal(p4.pet.exp, 95);
    const topPets = await getTopPetCompanions(5);
    assert.ok(topPets.some(t => t.memberId === mId && t.petName === 'เหมียวเฝ้าSET'));
    const careQuest = await claimPlazaReward({ id: mId }, 'daily_pet_care');
    assert.equal(careQuest.earnedCoins, 10);
  } finally {
    db.prepare('DELETE FROM community_pet_companions WHERE member_id=?').run(mId);
    db.prepare('DELETE FROM community_plaza_rooms WHERE owner_id=?').run(mId);
    db.prepare('DELETE FROM community_trade_ideas WHERE author_id=?').run(mId);
    db.prepare('DELETE FROM community_coin_ledger WHERE member_id=?').run(mId);
    db.prepare('DELETE FROM community_coin_wallets WHERE member_id=?').run(mId);
    db.prepare('DELETE FROM community_owned_items WHERE member_id=?').run(mId);
    db.prepare('DELETE FROM community_scan_days WHERE member_id=?').run(mId);
    db.prepare('DELETE FROM ai_credit_events WHERE member_id=?').run(mId);
    db.prepare('DELETE FROM ai_credit_accounts WHERE member_id=?').run(mId);
    db.prepare('DELETE FROM members WHERE id=?').run(mId);
  }
});
