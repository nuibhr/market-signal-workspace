import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { sqliteDatabase } from '../storage/sqlite.mjs';
import { defaultAppearance, readAppearance, validAppearance } from './appearance.mjs';
import { getMemberAvatarsMap, getPlazaSnapshot, savePlazaAppearance } from './plaza.mjs';
import { gear, gearOdds, BOX_PRICE } from './gear.mjs';
import { redeemGear } from './gear-store.mjs';

test('catalog assets, initial odds, legacy looks and slot validation', async () => {
  assert.equal(gear.length, new Set(gear.map(i => i.id)).size);
  assert.deepEqual(['hat', 'hand'].map(slot => gear.filter(i => i.slot === slot && i.tier.id === 'common').length), [10, 10]);
  assert.deepEqual(gearOdds([]).map(t => +t.percent.toFixed(2)), [88.24, 7.94, 2.94, 0.88]);
  assert.deepEqual(gearOdds(['hat:reed']).map(t => +t.percent.toFixed(2)), [87.69, 8.31, 3.08, 0.92]);
  assert.ok(gearOdds(gear.map(i => i.key)).every(t => t.percent === 0));
  assert.equal(gearOdds(gear.filter(i => i.tier.id !== 'legend').map(i => i.key)).at(-1).percent, 100);
  for (const item of gear) assert.ok((await stat('public' + item.image)).size < 32768);
  await assert.rejects(redeemGear({ id: 'test-gacha-guard' }, { source: 'direct', itemId: 'xmas_gold_crown', requestId: randomUUID() }), /INVALID_SHOP_ITEM/);
  assert.equal(readAppearance({ character: 'short', costume: 'scholar' }).hat, 'none');
  assert.equal(validAppearance({ ...defaultAppearance, hand: 'reed' }), false);
});

test('exchange, replay, concurrent orders, equip and collection completion', async () => {
  const db = sqliteDatabase();
  const id = randomUUID();
  const actor = { id };
  const now = new Date().toISOString();
  db.prepare('INSERT INTO members(id,line_id,display_name,created_at,updated_at) VALUES (?,?,?,?,?)').run(id,id,'Gear test',now,now);
  const direct = { source: 'direct', itemId: 'reed', requestId: randomUUID() };
  const box = () => ({ source: 'box', requestId: randomUUID() });
  try {
    await assert.rejects(redeemGear(null, direct), /LOGIN_REQUIRED/);
    await assert.rejects(redeemGear({ ...actor, demo: true }, direct), /DEMO_READ_ONLY/);
    await assert.rejects(redeemGear(actor, direct), /INSUFFICIENT_COINS/);
    await assert.rejects(savePlazaAppearance(actor, { ...defaultAppearance, hat: 'reed' }), /GEAR_LOCKED/);
    db.prepare('INSERT INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES (?,?,?,?)').run(id,30,30,now);
    await Promise.all([redeemGear(actor, direct), redeemGear(actor, direct)]);
    assert.equal((await redeemGear(actor, direct)).balance, 0);
    assert.equal((await savePlazaAppearance(actor, { ...defaultAppearance, hat: 'reed' })).appearance.hat, 'reed');
    db.prepare('UPDATE community_coin_wallets SET balance=? WHERE member_id=?').run((gear.length - 1) * BOX_PRICE + 50,id);
    await assert.rejects(redeemGear(actor, { ...direct, requestId: randomUUID() }), /ALREADY_OWNED/);
    await assert.rejects(redeemGear(actor, { ...direct, itemId: 'lotus' }), /REQUEST_CONFLICT/);
    const first = box();
    const [a,b] = await Promise.all([redeemGear(actor, first), redeemGear(actor, first)]);
    assert.equal(a.itemId, b.itemId);
    const others = await Promise.all(Array.from({ length: gear.length - 2 }, () => redeemGear(actor, box())));
    assert.equal(new Set(['reed',a.itemId,...others.map(r => r.itemId)]).size, gear.length);
    assert.equal((await redeemGear(actor, first)).balance, 50);
    await assert.rejects(redeemGear(actor, box()), /COLLECTION_COMPLETE/);
    assert.deepEqual({...db.prepare('SELECT COUNT(*) n, SUM(amount) total FROM community_coin_ledger WHERE member_id=?').get(id)},
      { n:gear.length, total:-30-(gear.length-1)*BOX_PRICE });
    const saved = await savePlazaAppearance(actor, { ...defaultAppearance, hand: 'solar', hat: 'phoenix' });
    assert.equal(saved.appearance.hand, 'solar');
    assert.equal(readAppearance(db.prepare('SELECT appearance FROM community_avatars WHERE member_id=?').get(id).appearance).hat, 'phoenix');
    assert.equal((await savePlazaAppearance(actor, defaultAppearance)).appearance.hand, 'none');
  } finally {
    db.prepare('DELETE FROM members WHERE id=?').run(id);
  }
});

test('GM equipment follows the server role, including existing VIP and owned items', async t => {
  const db = sqliteDatabase();
  const id = randomUUID();
  const lineId = randomUUID();
  const actor = { id };
  const now = new Date().toISOString();
  const oldAdmins = process.env.ADMIN_LINE_IDS;
  const oldBrokers = process.env.BROKER_003_ADMIN_LINE_IDS;
  t.after(() => {
    db.prepare('DELETE FROM members WHERE id=?').run(id);
    for (const [key, value] of [['ADMIN_LINE_IDS', oldAdmins], ['BROKER_003_ADMIN_LINE_IDS', oldBrokers]]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  db.prepare('INSERT INTO members(id,line_id,display_name,created_at,updated_at) VALUES (?,?,?,?,?)')
    .run(id, lineId, 'Fixture', now, now);
  const full = { ...defaultAppearance, hat: 'phoenix', hand: 'solar', costume: 'commander', pet: 'bull',
    alias: 'เจ้าลาน', job: 'portfolio_commander', title: 'ตำนานมงกุฎทอง' };
  // Regular members cannot grant themselves an equipment role in the request.
  await assert.rejects(savePlazaAppearance(actor, { ...full, gmKind: 'super_admin' }), /GEAR_LOCKED/);
  process.env.ADMIN_LINE_IDS = lineId;
  process.env.BROKER_003_ADMIN_LINE_IDS = lineId;
  assert.deepEqual((await savePlazaAppearance(actor, full)).appearance, full);
  assert.equal((await getPlazaSnapshot(actor)).viewer.gmKind, 'super_admin');
  assert.equal(db.prepare('SELECT count(*) AS n FROM community_gear_unlocks WHERE member_id=?').get(id).n, 0);
  // After a role change, ownership of a legendary item does not override the common-only rule.
  process.env.ADMIN_LINE_IDS = '';
  db.prepare("INSERT INTO community_gear_unlocks VALUES (?, 'hat', 'phoenix', 'box', ?, ?)").run(id, randomUUID(), randomUUID());
  const allowed = { ...full, costume: 'traveler', pet: 'none', hat: 'none', hand: 'none' };
  const view = (await getPlazaSnapshot(actor)).viewer;
  assert.equal(view.gmKind, 'broker_staff');
  assert.deepEqual(view.appearance, allowed);
  assert.deepEqual((await getMemberAvatarsMap([id])).get(id).appearance, allowed);
  const stored = JSON.parse(db.prepare('SELECT appearance FROM community_avatars WHERE member_id=?').get(id).appearance);
  assert.deepEqual(stored, { ...full, gmLoanedSlots: ['hat', 'hand'] });
  // A legacy record written before role-based equips is filtered on display as well.
  db.prepare('UPDATE community_avatars SET appearance=? WHERE member_id=?').run(JSON.stringify(full), id);
  assert.deepEqual((await getMemberAvatarsMap([id])).get(id).appearance, allowed);
  for (const [field, value, reason] of [
    ['hat', 'phoenix', /GEAR_LOCKED/], ['hand', 'quill', /GEAR_LOCKED/],
    ['costume', 'scholar', /LEVEL_ITEM_LOCKED/], ['pet', 'bull', /VIP_ITEM_LOCKED/],
  ]) await assert.rejects(savePlazaAppearance(actor, { ...allowed, [field]: value }), reason);
  const common = { ...allowed, pet: 'cat', hat: 'beanie', hand: 'journal' };
  assert.deepEqual((await savePlazaAppearance(actor, common)).appearance, common);
  process.env.BROKER_003_ADMIN_LINE_IDS = '';
  const formerGm = (await getMemberAvatarsMap([id])).get(id).appearance;
  assert.equal(formerGm.hat, 'none');
  assert.equal(formerGm.hand, 'none');
  assert.equal(db.prepare('SELECT count(*) AS n FROM community_coin_ledger WHERE member_id=?').get(id).n, 0);
});
