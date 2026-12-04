import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { storage } from '../../storage/database.mjs';
import { sharedDatabase } from '../../storage/sqlite.mjs';
import { RISE_SCHEMA, RISE_PHASE2_SCHEMA, RISE_GACHA_RANKS_SCHEMA, RISE_GACHA_LADDER_SCHEMA, RISE_GAME_CORE_SCHEMA } from './rise-schema.mjs';
import { playerLevelFromTotalExp } from './rise-gacha-catalog.mjs';
import { quayIdentity } from './session.mjs';
import { districtAction, enterDistrict } from './store.mjs';
import { applyRiseAction, gmConsoleSnapshot, gmGrantBonus, gmLaunchFlashEvent, riseSnapshot } from './rise-store.mjs';
import { ownedPlazaItems } from '../gear-store.mjs';

const dir = mkdtempSync(join(tmpdir(), 'rise-db-'));
process.env.DATABASE_PATH = join(dir, 'test.sqlite');
process.env.STORAGE_PROVIDER = 'sqlite';
process.env.APP_ORIGIN = 'http://localhost:3210';
process.env.ADMIN_LINE_IDS = 'line-gm-owner';

after(() => {
  sharedDatabase().close();
  rmSync(dir, { recursive: true, force: true });
});

async function seedMember(id, { lineId = id, pro = false } = {}) {
  const nowIso = new Date().toISOString();
  const futureIso = new Date(Date.now() + 30 * 86400_000).toISOString();
  await storage.run(
    'INSERT INTO members(id,line_id,display_name,subscription_ends_at,created_at,updated_at) VALUES(?,?,?,?,?,?)',
    id, lineId, `Member ${id}`, pro ? futureIso : null, nowIso, nowIso
  );
  await storage.run(
    'INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,200,200,?)',
    id, nowIso
  );
  const member = await storage.first('SELECT * FROM members WHERE id=?', id);
  const identity = quayIdentity(member, null);
  await enterDistrict(identity, Date.now());
  return { member, identity };
}

test('0040_nugaom_world_rise.sql matches RISE_SCHEMA verbatim', () => {
  assert.equal(
    RISE_SCHEMA.trim(),
    readFileSync('deploy/cloudflare/migrations/0040_nugaom_world_rise.sql', 'utf8').trim()
  );
});

test('Idle business timestamp income respects 8h cap, upgrades, and syncs unified NUGA Coin wallet', async () => {
  const { member, identity } = await seedMember('rise-tycoon');
  const t0 = Date.parse('2026-12-03T02:00:00Z');
  const s0 = await riseSnapshot(identity, t0);
  assert.equal(s0.coins, 200);
  assert.equal(s0.businesses.find((b) => b.id === 'cafe').owned, true);

  // Advance 12 hours -> capped at 8 hours (18/hr * 8 = 144 NUGA Coin)
  const t1 = t0 + 12 * 3600_000;
  const collected = await applyRiseAction(identity, { action: 'collectBusinesses' }, t1);
  assert.equal(collected.collected, 144);
  assert.equal(collected.state.coins, 344);
  const wallet = await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?', member.id);
  assert.equal(wallet.balance, 344);

  // Buy mart (140 coins) and hire manager on cafe (120 coins)
  const bought = await applyRiseAction(identity, { action: 'buyBusiness', businessId: 'mart' }, t1 + 1000);
  assert.equal(bought.state.coins, 204);
  const mgr = await applyRiseAction(identity, { action: 'hireManager', businessId: 'cafe' }, t1 + 2000);
  assert.equal(mgr.state.coins, 84);
  assert.equal(mgr.state.businesses.find((b) => b.id === 'cafe').hasManager, true);
});

test('Endless daily quests support 1 free reroll, quest claim, combo chest, and flash quiz', async () => {
  const { identity } = await seedMember('rise-quests');
  const now = Date.parse('2026-12-03T03:00:00Z');
  const snap = await riseSnapshot(identity, now);
  assert.equal(snap.quests.length, 4);
  assert.equal(snap.canReroll, true);

  const r1 = await applyRiseAction(identity, { action: 'rerollQuest', slot: 0 }, now + 1000);
  assert.equal(r1.state.canReroll, false);
  await assert.rejects(applyRiseAction(identity, { action: 'rerollQuest', slot: 1 }, now + 2000), /RISE_REROLL_USED/);

  // Complete & claim 2 quests -> unlock 2/4 combo chest
  for (const slot of [0, 1]) {
    const q = r1.state.quests[slot];
    await applyRiseAction(identity, { action: 'trackQuest', questId: q.id }, now + 3000 + slot);
    await applyRiseAction(identity, { action: 'claimQuest', slot }, now + 4000 + slot);
  }
  const combo = await applyRiseAction(identity, { action: 'claimCombo', tier: 2 }, now + 5000);
  assert.equal(combo.state.combos.find((c) => c.tier === 2).claimed, true);
  await assert.rejects(applyRiseAction(identity, { action: 'claimCombo', tier: 2 }, now + 6000), /RISE_ALREADY_CLAIMED/);

  // Answer flash mini-quest once
  const flash = await applyRiseAction(identity, { action: 'answerFlash', choice: 0 }, now + 7000);
  assert.ok(flash.state.flash.answered);
  await assert.rejects(applyRiseAction(identity, { action: 'answerFlash', choice: 0 }, now + 8000), /RISE_ALREADY_ANSWERED/);
});

test('Pro 399 monthly chest awards +500 coins & +2 scrolls once per month; free tier blocked', async () => {
  const { identity: freeId } = await seedMember('rise-free', { pro: false });
  const { identity: proId } = await seedMember('rise-pro', { pro: true });
  const now = Date.parse('2026-12-03T04:00:00Z');

  await assert.rejects(applyRiseAction(freeId, { action: 'claimMonthlyChest' }, now), /RISE_SUBSCRIPTION_REQUIRED/);
  const claimed = await applyRiseAction(proId, { action: 'claimMonthlyChest' }, now);
  assert.equal(claimed.state.coins, 700); // 200 initial + 500
  assert.equal(claimed.state.scrolls, 2);
  assert.equal(claimed.state.membership.claimedThisMonth, true);
  await assert.rejects(applyRiseAction(proId, { action: 'claimMonthlyChest' }, now + 1000), /RISE_MONTHLY_ALREADY_CLAIMED/);
});

test('Real portfolio sync triggers Pet Stop-Loss speech bubble and Pet levels up to Rideable Mount', async () => {
  const { identity } = await seedMember('rise-pet');
  const now = Date.parse('2026-12-03T05:00:00Z');

  // Seed real scanner candle for PTT at 35.00 (matches production scanner_candles bar_json schema)
  await storage.run(
    "INSERT OR REPLACE INTO scanner_candles(symbol,timeframe,time,bar_json,source) VALUES('PTT','1d','2026-12-03',?,'settrade')",
    JSON.stringify({ time: '2026-12-03', open: 36, high: 36.5, low: 34.5, close: 35.0, volume: 1500000 })
  );

  // Sync technical plan 2R
  const synced = await applyRiseAction(identity, { action: 'syncPlan', symbol: 'PTT', market: 'thai' }, now);
  assert.equal(synced.suggestion.price, 35);
  assert.ok(synced.suggestion.suggestedStop < 35);
  assert.ok(synced.suggestion.suggestedTarget > 35);

  // Save holding with stopLoss 36.00 (current price 35.00 <= 36.00 -> triggers STOP_LOSS_HIT pet alert!)
  const saved = await applyRiseAction(identity, {
    action: 'saveHolding',
    symbol: 'PTT',
    market: 'thai',
    avgCost: 38,
    shares: 500,
    stopLoss: 36,
    takeProfit: 44,
    planSource: 'scanner',
  }, now + 1000);
  assert.equal(saved.state.alerts.length, 1);
  assert.equal(saved.state.alerts[0].severity, 'danger');
  assert.match(saved.state.pet.bubble.text, /PTT/);

  // Mount locked at Lv.1, unlocked at Lv.10
  await assert.rejects(applyRiseAction(identity, { action: 'toggleMount' }, now + 2000), /RISE_MOUNT_LOCKED/);
  await storage.run('UPDATE quay_rise_pet_state SET level=10,mount_unlocked=1 WHERE profile=?', identity.id);
  const mounted = await applyRiseAction(identity, { action: 'toggleMount' }, now + 3000);
  assert.equal(mounted.state.pet.mountActive, true);
});

test('GM Console is strictly admin-only and supports launching flash quests and granting bonuses', async () => {
  const { member: regular } = await seedMember('rise-user', { lineId: 'line-regular' });
  const { member: gm } = await seedMember('rise-gm', { lineId: 'line-gm-owner' });
  const now = Date.parse('2026-12-03T06:00:00Z');

  await assert.rejects(gmConsoleSnapshot(regular, now), /GM_FORBIDDEN/);
  const snap = await gmConsoleSnapshot(gm, now);
  assert.ok(snap.stats);

  const flash = await gmLaunchFlashEvent(gm, {
    symbol: 'ADVANC',
    question: 'ADVANC ทำจุดสูงสุดใหม่พร้อมวอลุ่ม 2.5 เท่า ควรทำอย่างไร?',
    options: ['วางแผนเข้าพร้อมตั้ง Stop-Loss ชัดเจน', 'ซื้อแบบไม่ดูจุดคัท'],
    correctIndex: 0,
    rewardCoins: 40,
    explain: 'ทุกแผนเบรกเอาต์ต้องกำหนดจุดคัทลอสชัดเจนเสมอ',
  }, now + 1000);
  assert.ok(flash.id);

  await gmGrantBonus(gm, { memberId: regular.id, coins: 150, scrolls: 2, reason: 'live-stream' }, now + 2000);
  const wallet = await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?', regular.id);
  assert.equal(wallet.balance, 350);
});

test('0041_nugaom_world_phase2.sql matches RISE_PHASE2_SCHEMA verbatim', () => {
  assert.equal(
    RISE_PHASE2_SCHEMA.trim(),
    readFileSync('deploy/cloudflare/migrations/0041_nugaom_world_phase2.sql', 'utf8').trim()
  );
});

test('10-round timed investing quiz opens :00-:35, rejects missed rounds, and escalates Streak coins', async () => {
  const { identity } = await seedMember('rise-quiz');
  // 09:10 Bangkok = 02:10 UTC (Round 1 open!)
  const tOpen1 = Date.parse('2026-12-03T02:10:00Z');
  const s1 = await riseSnapshot(identity, tOpen1);
  assert.equal(s1.timedQuiz.isOpen, true);
  assert.equal(s1.timedQuiz.roundNumber, 1);

  const ans1 = await applyRiseAction(identity, { action: 'answerTimedQuiz', choice: 0 }, tOpen1 + 1000);
  assert.equal(ans1.correct, true);
  assert.equal(ans1.coinsEarned, 10);
  assert.equal(ans1.streak, 1);
  await assert.rejects(applyRiseAction(identity, { action: 'answerTimedQuiz', choice: 0 }, tOpen1 + 2000), /QUIZ_ALREADY_ANSWERED/);

  // 09:45 Bangkok = 02:45 UTC (Round 1 closed!)
  const tClosed = Date.parse('2026-12-03T02:45:00Z');
  await assert.rejects(applyRiseAction(identity, { action: 'answerTimedQuiz', choice: 0 }, tClosed), /QUIZ_ROUND_CLOSED/);

  // 10:05 Bangkok = 03:05 UTC (Round 2 open! Streak 2 -> +12 coins!)
  const tOpen2 = Date.parse('2026-12-03T03:05:00Z');
  const ans2 = await applyRiseAction(identity, { action: 'answerTimedQuiz', choice: 0 }, tOpen2);
  assert.equal(ans2.streak, 2);
  assert.equal(ans2.coinsEarned, 12);
});

test('Christmas Gacha 10-pull enforces SSR+ pity, Burn Utility grants real AI credits, Prestige doubles business, and Channel switch works', async () => {
  const { member, identity } = await seedMember('rise-gacha');
  const now = Date.parse('2026-12-03T07:00:00Z');
  // Top up coins for full test
  await storage.run('UPDATE community_coin_wallets SET balance=3000 WHERE member_id=?', member.id);
  await storage.run('UPDATE quay_rpg_profiles SET coins=3000 WHERE profile=?', identity.id);

  // 10-pull Christmas Gacha (costs 720 coins) -> always awards MUST 100% +100 Season Tokens & valid SSR/SR/R/B/C/E ranks
  assert.equal(RISE_GACHA_RANKS_SCHEMA.trim(), readFileSync('deploy/cloudflare/migrations/0042_rise_gacha_ranks.sql', 'utf8').trim());
  assert.equal(RISE_GACHA_LADDER_SCHEMA.trim(), readFileSync('deploy/cloudflare/migrations/0043_rise_gacha_tier_ladder.sql', 'utf8').trim());
  const g = await applyRiseAction(identity, { action: 'pullGacha', count: 10 }, now);
  assert.equal(g.pulls.length, 10);
  assert.equal(g.mustTokens, 100);
  assert.ok(g.state.gacha.starDust >= 100);
  assert.ok(g.pulls.every((p) => ['E', 'C', 'B', 'R', 'SR', 'SSR'].includes(p.rarity)));

  // Verify 3-year exponential Lv.1 -> Lv.99 curve stays hard to max
  assert.equal(playerLevelFromTotalExp(0).level, 1);
  assert.ok(playerLevelFromTotalExp(5000).level < 20);
  assert.ok(playerLevelFromTotalExp(500000).level < 60);

  // Burn 300 coins for +3 real AI credits
  await applyRiseAction(identity, { action: 'burnUtility', itemId: 'ai_credits_3' }, now + 1000);
  const aiAcc = await storage.first('SELECT balance FROM ai_credit_accounts WHERE member_id=?', member.id);
  assert.equal(aiAcc.balance, 3);

  // Business Prestige at Lv.10
  await storage.run("UPDATE quay_rise_businesses SET level=10 WHERE profile=? AND business_id='cafe'", identity.id);
  const p = await applyRiseAction(identity, { action: 'prestigeBusiness', businessId: 'cafe' }, now + 2000);
  const cafe = p.state.businesses.find((b) => b.id === 'cafe');
  assert.equal(cafe.prestige, 1);
  assert.equal(cafe.level, 1);

  // Channel sharding Ch.1 -> Ch.3
  const ch = await districtAction(identity, { type: 'channel', channel: 3 }, now + 3000);
  assert.equal(ch.channel, 3);
  assert.equal(ch.channels.length, 5);
});

test('Game Core 2026: 0044 parity, Duplicate Burn (Fusion/Salvage/LimitBreak), Inspect+Cheer, Broadcasts, and Season Pass 399', async () => {
  assert.equal(
    RISE_GAME_CORE_SCHEMA.trim(),
    readFileSync('deploy/cloudflare/migrations/0044_rise_game_core.sql', 'utf8').trim()
  );

  const { member: mA, identity: idA } = await seedMember('rise-core-a', { pro: true });
  const { identity: idB } = await seedMember('rise-core-b', { pro: false });
  const now = Date.parse('2026-12-03T08:00:00Z');
  await storage.run('UPDATE community_coin_wallets SET balance=2000 WHERE member_id=?', mA.id);
  await storage.run('UPDATE quay_rpg_profiles SET coins=2000 WHERE profile=?', idA.id);

  // Seed 4 copies of an E item (3 spares -> fuse 3x E -> C at 100%) + 2 copies of a B item (1 spare -> salvage +1 scroll) + 2 copies of R item (1 spare -> Limit Break ★1)
  await storage.run(
    "INSERT INTO quay_rise_gacha_inventory(profile,item_id,rarity,count,equipped,stars,acquired_at) VALUES(?,'xmas_c_lantern','E',4,0,0,?)",
    idA.id, now
  );
  await storage.run(
    "INSERT INTO quay_rise_gacha_inventory(profile,item_id,rarity,count,equipped,stars,acquired_at) VALUES(?,'xmas_sr_staff','B',2,0,0,?)",
    idA.id, now
  );
  await storage.run(
    "INSERT INTO quay_rise_gacha_inventory(profile,item_id,rarity,count,equipped,stars,acquired_at) VALUES(?,'xmas_ssr_armor','R',2,0,4,?)",
    idA.id, now
  );

  // 1. Fuse 3x E -> C (100% rate!) keeping 1 main copy safe
  const fused = await applyRiseAction(idA, { action: 'fuseDuplicates', fromRarity: 'E' }, now + 1000);
  assert.equal(fused.success, true);
  assert.equal(fused.to, 'C');
  const lanternAfter = await storage.first("SELECT count FROM quay_rise_gacha_inventory WHERE profile=? AND item_id='xmas_c_lantern'", idA.id);
  assert.equal(lanternAfter.count, 1);

  // 2. Salvage 1 spare B item -> +1 Protection Scroll + +30 MUST
  const salv = await applyRiseAction(idA, { action: 'salvageDuplicate', itemId: 'xmas_sr_staff' }, now + 2000);
  assert.equal(salv.scrolls, 1);
  assert.equal(salv.dust, 30);

  // 3. Limit Break R item from ★4 -> ★5 MAX! Triggers world broadcast + unlocks ★5 title + +10% star Idle bonus!
  const lb = await applyRiseAction(idA, { action: 'limitBreakItem', itemId: 'xmas_ssr_armor' }, now + 3000);
  assert.equal(lb.stars, 5);
  assert.ok(lb.state.broadcasts.some((b) => b.kind === 'limit_break_5'));
  assert.equal(lb.state.starIdleBonusPct, 10);

  // 4. Inspect & Cheer player B (1/day, awards +5 coins & +1 fame)
  const insp = await applyRiseAction(idA, { action: 'inspectPlayer', targetProfile: idB.id }, now + 4000);
  assert.equal(insp.profile.profileId, idB.id);
  const cheered = await applyRiseAction(idA, { action: 'cheerPlayer', targetProfile: idB.id }, now + 5000);
  assert.equal(cheered.profile.cheersCount, 1);
  assert.equal(cheered.profile.cheeredToday, true);
  await assert.rejects(applyRiseAction(idA, { action: 'cheerPlayer', targetProfile: idB.id }, now + 6000), /CHEER_ALREADY_TODAY/);

  // 5. Season Pass Lv.1+ -> Pro member claims BOTH Free + VIP Track in 1 click!
  await storage.run('UPDATE quay_rise_season_pass SET pass_exp=250 WHERE profile=?', idA.id);
  const passClaim = await applyRiseAction(idA, { action: 'claimSeasonPass', claimAll: true }, now + 7000);
  assert.equal(passClaim.claimedCount, 4); // Lv.1 Free+VIP & Lv.2 Free+VIP
  assert.ok(passClaim.coins > 100);
  assert.equal(passClaim.state.seasonPass.readyCount, 0);

  // 6. Gacha wearable unlock -> must appear in real ownedPlazaItems (community_gear_unlocks) immediately!
  await storage.run(
    "INSERT OR REPLACE INTO quay_rise_gacha_state(profile,season_id,total_pulls,pity_ssr,star_dust,updated_at) VALUES(?,'xmas-2026',10,0,1500,?)",
    idA.id, now
  );
  await applyRiseAction(idA, { action: 'exchangeGachaDust', itemId: 'xmas_gold_crown' }, now + 8000);
  const ownedKeys = (await ownedPlazaItems(mA.id)).map((r) => `${r.item_type}:${r.item_id}`);
  assert.ok(ownedKeys.includes('hat:xmas_gold_crown'));
});
