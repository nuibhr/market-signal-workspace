import { validateRadioClip } from './radio-clip.mjs';
import { randomUUID } from 'node:crypto';
import { operation, storage } from '../storage/database.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { isDemoIdentity } from '../membership/demo-policy.mjs';
import { resolveGmIdentity } from './gm.mjs';
import { readAppearance } from './appearance.mjs';

export function recentBroadcasts(after = 0) {
  return storage.all(`SELECT seq,alias,body,cost,created_at AS createdAt FROM plaza_broadcasts
    WHERE created_at >= ? AND seq > ? ORDER BY seq LIMIT 40`, Date.now() - 60000, after);
}

export function recentGmBroadcasts(after = 0, windowMs = 15 * 60_000) {
  return storage.all(`SELECT b.seq,b.alias,b.body,b.cost,b.created_at AS createdAt,
    (SELECT id FROM community_plaza_rooms WHERE id=b.linked_room AND is_private=0 AND status<>'closed') AS linkedRoom,
    EXISTS(SELECT 1 FROM quay_gm_audio WHERE seq=b.seq) AS hasAudio FROM plaza_broadcasts b
    WHERE owner_broadcast=1 AND created_at >= ? AND seq > ? ORDER BY seq LIMIT 20`, Date.now() - windowMs, after);
}

export async function publishBroadcast(member, { text, requestId, expectedCost, linkedRoom=null, clip=null, siteWide=false }) {
  if (!member) throw new RequestError('LOGIN_REQUIRED', 401);
  if (member.demo || isDemoIdentity(member)) throw new RequestError('DEMO_READ_ONLY', 403);
  const body = typeof text === 'string' ? text.trim().replace(/\s+/gu, ' ') : '';
  if (!body || body.length > 140) throw new RequestError('INVALID_MESSAGE', 400);
  if (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId)) throw new RequestError('INVALID_REQUEST_ID', 400);
  const gm = await resolveGmIdentity(member);
  const owner=gm.kind==='super_admin';
  if((siteWide||clip||linkedRoom)&&!owner)throw new RequestError('GM_OWNER_ONLY',403);
  if(linkedRoom&&!await storage.first("SELECT id FROM community_plaza_rooms WHERE id=? AND is_private=0 AND status<>'closed'",linkedRoom))throw new RequestError('ROOM_NOT_FOUND',404);
  const audio=clip?validateRadioClip(clip):null;
  const cost = gm.isGm ? 0 : 2;
  if (expectedCost !== cost) throw new RequestError('PRICE_CHANGED', 409);
  const avatar = await storage.first('SELECT appearance FROM community_avatars WHERE member_id=?', member.id);
  const alias = readAppearance(avatar?.appearance).alias || member.display_name || 'นักเดินทาง';
  const receipt = randomUUID();
  const ts = new Date();
  const [, , , , result, wallet] = await storage.batch([
    operation(`INSERT INTO plaza_broadcasts(member_id,request_id,receipt_id,alias,body,cost,created_at,linked_room,owner_broadcast)
      SELECT ?,?,?,?,?,?,?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM community_coin_wallets WHERE member_id=? AND balance>=?)
      ON CONFLICT(member_id,request_id) DO NOTHING`, member.id,requestId,receipt,alias.slice(0,24),body,cost,ts.getTime(),linkedRoom,owner?1:0,cost,member.id,cost),
    operation(`UPDATE community_coin_wallets SET balance=balance-?, updated_at=? WHERE member_id=?
      AND EXISTS(SELECT 1 FROM plaza_broadcasts WHERE receipt_id=? AND cost>0)`, cost,ts.toISOString(),member.id,receipt),
    operation(`INSERT INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at)
      SELECT b.receipt_id,b.member_id,-b.cost,w.balance,'plaza_broadcast',b.request_id,'ประกาศผ่านลาน',?
      FROM plaza_broadcasts b JOIN community_coin_wallets w ON w.member_id=b.member_id WHERE b.receipt_id=? AND b.cost>0`,ts.toISOString(),receipt),
    operation('INSERT INTO quay_gm_audio(seq,mime,data) SELECT seq,?,? FROM plaza_broadcasts WHERE receipt_id=? AND ? IS NOT NULL',audio?.mime??null,audio?.data??null,receipt,audio?.mime??null),
    operation(`SELECT p.seq,p.body,p.linked_room, COALESCE(a.mime,'')=? AND COALESCE(a.data,'')=? AS matchesAudio
      FROM plaza_broadcasts p LEFT JOIN quay_gm_audio a USING(seq) WHERE p.member_id=? AND p.request_id=?`,audio?.mime??'',audio?.data??'',member.id,requestId),
    operation('SELECT balance FROM community_coin_wallets WHERE member_id=?',member.id),
  ]);
  const record = result.results[0];
  if (!record) throw new RequestError('INSUFFICIENT_COINS', 402);
  if (record.body !== body || record.linked_room !== linkedRoom || !record.matchesAudio) throw new RequestError('REQUEST_CONFLICT', 409);
  return { ok:true, seq:record.seq, balance:wallet.results[0]?.balance ?? 0 };
}
