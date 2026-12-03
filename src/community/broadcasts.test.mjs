import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sqliteDatabase } from '../storage/sqlite.mjs';
import { publishBroadcast, recentBroadcasts, recentGmBroadcasts } from './broadcasts.mjs';
import { eventLabel, eventSpeech } from '../monitor/records.mjs';

test('broadcast price, permissions, replay, simultaneous orders and public feed', async () => {
  const db = sqliteDatabase();
  const member = { id: randomUUID(), display_name:'ทดสอบ' };
  const now = new Date().toISOString();
  const order = { requestId: randomUUID(), expectedCost:2, text:'ข้อความทดสอบ' };
  const send = (changes = {}) => publishBroadcast(member, { ...order, ...changes });
  db.prepare('INSERT INTO members(id,line_id,display_name,created_at,updated_at) VALUES (?,?,?,?,?)').run(member.id,member.id,member.display_name,now,now);
  try {
    await assert.rejects(publishBroadcast(null, order), /LOGIN_REQUIRED/);
    await assert.rejects(publishBroadcast({ ...member, demo:true }, order), /DEMO_READ_ONLY/);
    await assert.rejects(send({text:' '}), /INVALID_MESSAGE/);
    await assert.rejects(send({expectedCost:0, isGm:true}), /PRICE_CHANGED/);
    await assert.rejects(send(), /INSUFFICIENT_COINS/);
    db.prepare('INSERT INTO community_coin_wallets VALUES (?,?,?,?)').run(member.id,2,2,now);
    const [a,b] = await Promise.all([send(),send()]);
    assert.equal(a.seq,b.seq);
    assert.equal(b.balance,0);
    await assert.rejects(send({text:'อื่น'}), /REQUEST_CONFLICT/);
    await assert.rejects(send({requestId:randomUUID()}), /INSUFFICIENT_COINS/);
    db.prepare("INSERT INTO community_staff(member_id,role) VALUES (?,'analyst')").run(member.id);
    const gm = await send({requestId:randomUUID(),expectedCost:0});
    assert.equal(gm.balance,0);
    const feed = await recentBroadcasts(a.seq);
    assert.ok(feed.some(row=>row.seq===gm.seq && row.cost===0 && row.body===order.text));
    assert.ok(!feed.some(row=>row.seq===a.seq));
    const gmFeed = await recentGmBroadcasts(a.seq);
    assert.ok(!gmFeed.some(row=>row.seq===gm.seq));
    await assert.rejects(send({requestId:randomUUID(),expectedCost:0,siteWide:true}),/GM_OWNER_ONLY/);
    assert.ok(!gmFeed.some(row=>row.seq===a.seq));
    assert.equal(eventLabel({ type: 'GM_BROADCAST' }), 'ประกาศจาก GM');
    assert.equal(eventSpeech({ type: 'GM_BROADCAST', alias: 'หนุ่ย', body: order.text }), `จีเอ็มหนุ่ย บอกว่า[[PAUSE:500]]${order.text}`);
    assert.equal(db.prepare('SELECT SUM(amount) total FROM community_coin_ledger WHERE member_id=?').get(member.id).total,-2);
  } finally {
    db.prepare('DELETE FROM community_staff WHERE member_id=?').run(member.id);
    db.prepare('DELETE FROM members WHERE id=?').run(member.id);
  }
});
