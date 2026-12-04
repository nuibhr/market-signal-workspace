import { randomInt, randomUUID } from 'node:crypto';
import { operation, storage } from '../storage/database.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { BOX_PRICE, gear, gearById } from './gear.mjs';

export function ownedPlazaItems(memberId) {
  return storage.all(`SELECT item_type, item_id FROM community_owned_items WHERE member_id=?
    UNION ALL SELECT item_type, item_id FROM community_gear_unlocks WHERE member_id=?`, memberId, memberId);
}

// First available item in a weighted shuffle gives the displayed odds, even if
// another tab has unlocked something before this transaction takes the lock.
function drawOrder() {
  const pool = [...gear];
  const order = [];
  while (pool.length) {
    let ticket = randomInt(pool.reduce((sum, item) => sum + item.tier.weight, 0));
    const index = pool.findIndex(item => (ticket -= item.tier.weight) < 0);
    order.push(...pool.splice(index, 1));
  }
  return order;
}

export async function redeemGear(actor, { source, itemId, requestId }) {
  if (!actor) throw new RequestError('LOGIN_REQUIRED', 401);
  if (actor.demo) throw new RequestError('DEMO_READ_ONLY', 403);
  if (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId)) throw new RequestError('INVALID_REQUEST_ID', 400);
  const box = source === 'box';
  const selected = gearById.get(itemId);
  if (!box && (source !== 'direct' || !selected || selected.gachaOnly)) throw new RequestError('INVALID_SHOP_ITEM', 400);
  const price = box ? BOX_PRICE : selected.tier.price;
  const order = box ? drawOrder() : [selected];
  const grant = randomUUID();
  const member = actor.id;
  const now = new Date().toISOString();
  const [ , , , receipt, wallet ] = await storage.batch([
    operation(`WITH candidates(slot, item, priority) AS (VALUES ${order.map((_, priority) => `(?,?,${priority})`).join(',')})
      INSERT INTO community_gear_unlocks(member_id,item_type,item_id,source,request_id,grant_id)
      SELECT ?,slot,item,?,?,? FROM candidates
      WHERE EXISTS(SELECT 1 FROM community_coin_wallets WHERE member_id=? AND balance>=?)
        AND NOT EXISTS(SELECT 1 FROM community_gear_unlocks WHERE member_id=? AND request_id=?)
        AND NOT EXISTS(SELECT 1 FROM community_gear_unlocks WHERE member_id=? AND item_id=candidates.item)
      ORDER BY priority LIMIT 1`,
    ...order.flatMap(item => [item.slot, item.id]), member, source, requestId, grant, member, price, member, requestId, member),
    operation(`UPDATE community_coin_wallets SET balance=balance-?,updated_at=?
      WHERE member_id=? AND EXISTS(SELECT 1 FROM community_gear_unlocks WHERE grant_id=?)`, price, now, member, grant),
    operation(`INSERT INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at)
      SELECT g.grant_id,g.member_id,?,w.balance,?,g.request_id,g.item_type || ':' || g.item_id,?
      FROM community_gear_unlocks g JOIN community_coin_wallets w ON w.member_id=g.member_id WHERE g.grant_id=?`,
    -price, 'gear:' + source, now, grant),
    operation('SELECT item_id,source FROM community_gear_unlocks WHERE member_id=? AND request_id=?', member, requestId),
    operation('SELECT balance FROM community_coin_wallets WHERE member_id=?', member),
  ]);
  const result = receipt.results[0];
  const balance = wallet.results[0]?.balance ?? 0;
  if (!result) {
    if (balance < price) throw new RequestError('INSUFFICIENT_COINS', 402);
    throw new RequestError(box ? 'COLLECTION_COMPLETE' : 'ALREADY_OWNED', 409);
  }
  if (source !== result.source || (!box && result.item_id !== itemId)) throw new RequestError('REQUEST_CONFLICT', 409);
  const rows = await ownedPlazaItems(member);
  return { ok: true, itemId: result.item_id, balance, ownedItems: rows.map(r => r.item_type + ':' + r.item_id) };
}
