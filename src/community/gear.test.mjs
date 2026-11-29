import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { sqliteDatabase } from '../storage/sqlite.mjs';
import { defaultAppearance, readAppearance, validAppearance } from './appearance.mjs';
import { savePlazaAppearance } from './plaza.mjs';
import { gear, gearOdds, BOX_PRICE } from './gear.mjs';
import { redeemGear } from './gear-store.mjs';

test('catalog assets, initial odds, legacy looks and slot validation', async () => {
  assert.equal(gear.length, new Set(gear.map(i => i.id)).size);
  assert.deepEqual(['hat', 'hand'].map(slot => gear.filter(i => i.slot === slot && i.tier.id === 'common').length), [10, 10]);
  assert.deepEqual(gearOdds([]).map(t => +t.percent.toFixed(2)), [88.24, 7.94, 2.94, 0.88]);
  assert.deepEqual(gearOdds(['hat:reed']).map(t => +t.percent.toFixed(2)), [87.69, 8.31, 3.08, 0.92]);
  assert.ok(gearOdds(gear.map(i => i.key)).every(t => t.percent === 0));
  assert.equal(gearOdds(gear.filter(i => i.tier.id !== 'legend').map(i => i.key)).at(-1).percent, 100);
  for (const item of gear) assert.ok((await stat('public' + item.image)).size < 4096);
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
