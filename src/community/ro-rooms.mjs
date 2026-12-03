import { opaqueId } from './quay/session.mjs';
import { randomUUID } from 'node:crypto';
import { storage } from '../storage/database.mjs';
import { withBilling } from '../billing/store.mjs';
import { membershipFor } from '../membership/rights.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { plazaGmKind, isPlazaGm, plazaRoleColumns, resolveGmIdentity } from './gm.mjs';
import { plazaGmName, defaultAppearance, petSpritePath, readAppearance, spritePath } from './appearance.mjs';
import { bangkokDayKey, levelFromDays } from './scan-level.mjs';
import { consumePriorityPass, creditCoinsOnce } from './economy.mjs';
import { extractTickers, lookupTickers } from './ticker.mjs';
import { researchWithGrok, resolveGrokProvider } from '../analysis/grok-client.mjs';

const fail = (code, status = 400) => {
  throw new RequestError(code, status);
};

export const RO_ROOM_TAGS = {
  thai: 'หุ้นไทย',
  dr: 'DR โลก',
  tfex: 'TFEX',
  us: 'US & ETF',
  open_account: 'เปิดพอร์ต VIP',
  general: 'คุยทั่วไป',
};

const VALID_ID = v => typeof v === 'string' && /^[a-f0-9-]{16,64}$/i.test(v);

function cleanText(value, max, min = 1) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) {
    fail('INVALID_COMMUNITY_INPUT');
  }
  const masked = value
    .trim()
    .replace(/\b\d(?:[ -]?\d){4,23}\b/g, digits => '••••' + digits.replace(/[ -]/g, '').slice(-4));
  if (masked.length < min) fail('INVALID_COMMUNITY_INPUT');
  return masked;
}

function clampCoord(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(1))));
}

async function resolveActor(actor) {
  if (!actor) return null;
  const raw = await storage.first(`SELECT m.*, a.appearance AS plaza_look FROM members m
    LEFT JOIN community_avatars a ON a.member_id=m.id WHERE m.id=?`, actor.id);
  if (!raw) return null;
  const member = await withBilling(raw);
  const rights = membershipFor(member);
  const gm = await resolveGmIdentity(member);
  if (gm.isGm) gm.label = plazaGmName(readAppearance(raw.plaza_look).alias || member.display_name || 'ทีมงาน');
  const canCreate = !member.demo && (gm.isGm || Boolean(rights.capabilities.communityPosting) || rights.tier === 'trial' || rights.tier === 'subscriber');
  return { member, rights, gm, canCreate };
}

export async function listRoRooms(actor = null, { includeClosed = false } = {}) {
  const ctx = await resolveActor(actor);
  const isGm = Boolean(ctx?.gm?.isGm);
  const memberId = ctx?.member?.id || null;

  const statusClause = includeClosed ? "r.status IN ('waiting','claimed','answered','closed')" : "r.status IN ('waiting','claimed','answered')";
  const rows = await storage.all(
    `SELECT r.*, m.display_name AS owner_name, ${plazaRoleColumns},
       (SELECT a.appearance FROM community_avatars a WHERE a.member_id = r.owner_id) AS owner_appearance,
       (SELECT COUNT(*) FROM community_scan_days d WHERE d.member_id = r.owner_id) AS owner_days,
       (SELECT COUNT(*) FROM community_plaza_room_messages msg WHERE msg.room_id = r.id) AS reply_count,
       (SELECT msg.body FROM community_plaza_room_messages msg WHERE msg.room_id = r.id AND msg.sender_role != 'system' ORDER BY msg.created_at DESC LIMIT 1) AS last_message
     FROM community_plaza_rooms r
     JOIN members m ON m.id = r.owner_id
     WHERE ${statusClause} AND (r.is_private=0 OR ?=1 OR r.owner_id=?)
     ORDER BY
       CASE r.status WHEN 'waiting' THEN 0 WHEN 'claimed' THEN 1 WHEN 'answered' THEN 2 ELSE 3 END,
       COALESCE(r.priority, 0) DESC,
       r.updated_at DESC
     LIMIT 30`,isGm?1:0,memberId
  );

  return rows.map(r => {
      const av = readAppearance(r.owner_appearance, plazaGmKind(r.owner_id, r));
      const lvl = levelFromDays(r.owner_days);
      return {
        id: r.id,
        title: r.title,
        tag: r.tag,
        tagLabel: RO_ROOM_TAGS[r.tag] || 'คุยทั่วไป',
        status: r.status,
        claimedBy: r.claimed_by || null,
        claimedByLabel: r.claimed_by_label || null,
        isPrivate: Boolean(r.is_private),
        priority: Boolean(r.priority),
        x: Number(r.x || 50),
        y: Number(r.y || 66),
        ownerId: r.owner_id,
        actorId: opaqueId('m:'+r.owner_id),
        own: Boolean(memberId && r.owner_id === memberId),
        ownerIsGm: isPlazaGm(r.owner_id, r),
        ownerName: av.alias || r.owner_name,
        ownerAppearance: { title: av.title, character: av.character, pose: av.pose, hat: av.hat, hand: av.hand },
        ownerSprite: spritePath(av),
        ownerPetSprite: petSpritePath(av.pet),
        ownerLevel: lvl.level,
        replyCount: Number(r.reply_count || 0),
        lastMessage: r.last_message || '',
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });
}

export async function getRoRoomDetail(actor, roomId) {
  if (!VALID_ID(roomId)) fail('ROOM_NOT_FOUND', 404);
  const ctx = await resolveActor(actor);
  const isGm = Boolean(ctx?.gm?.isGm);
  const memberId = ctx?.member?.id || null;

  const row = await storage.first(
    `SELECT r.*, m.display_name AS owner_name, ${plazaRoleColumns},
       (SELECT a.appearance FROM community_avatars a WHERE a.member_id = r.owner_id) AS owner_appearance,
       (SELECT COUNT(*) FROM community_scan_days d WHERE d.member_id = r.owner_id) AS owner_days
     FROM community_plaza_rooms r
     JOIN members m ON m.id = r.owner_id
     WHERE r.id = ?`,
    roomId
  );
  if (!row) fail('ROOM_NOT_FOUND', 404);
  if (row.is_private && !isGm && row.owner_id !== memberId) {
    fail('FORBIDDEN', 403);
  }

  const msgRows = await storage.all(
    `SELECT msg.*, m.display_name AS sender_name, ${plazaRoleColumns},
       (SELECT a.appearance FROM community_avatars a WHERE a.member_id = msg.sender_id) AS sender_appearance,
       (SELECT COUNT(*) FROM community_scan_days d WHERE d.member_id = msg.sender_id) AS sender_days,
       EXISTS(SELECT 1 FROM community_coin_ledger l WHERE l.kind = 'thank_tip' AND l.ref_id = msg.id) AS thanked
     FROM community_plaza_room_messages msg
     JOIN members m ON m.id = msg.sender_id
     WHERE msg.room_id = ?
     ORDER BY msg.created_at DESC, msg.id DESC
     LIMIT 100`,
    roomId
  );

  const ownerAv = readAppearance(row.owner_appearance, plazaGmKind(row.owner_id, row));
  const ownerLvl = levelFromDays(row.owner_days);

  return {
    room: {
      id: row.id,
      title: row.title,
      tag: row.tag,
      tagLabel: RO_ROOM_TAGS[row.tag] || 'คุยทั่วไป',
      status: row.status,
      claimedBy: row.claimed_by || null,
      claimedByLabel: row.claimed_by_label || null,
      isPrivate: Boolean(row.is_private),
      priority: Boolean(row.priority),
      x: Number(row.x || 50),
      y: Number(row.y || 66),
      own: Boolean(memberId && row.owner_id === memberId),
      ownerName: ownerAv.alias || row.owner_name,
      ownerSprite: spritePath(ownerAv),
      ownerLevel: ownerLvl.level,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    messages: msgRows.reverse().map(m => {
      const av = readAppearance(m.sender_appearance, plazaGmKind(m.sender_id, m));
      const lvl = levelFromDays(m.sender_days);
      const isAi = m.sender_badge === '🤖 น้องออม AI';
      return {
        id: m.id,
        senderId: m.sender_id,
        senderRole: m.sender_role,
        senderBadge: m.sender_badge,
        senderName: isAi ? 'น้องออม AI' : (av.alias || m.sender_name),
        senderSprite: isAi ? '/nugaom-mascot.png' : spritePath(av || defaultAppearance),
        senderTitle: av.title,
        senderLevel: lvl.level,
        own: Boolean(memberId && m.sender_id === memberId && !isAi),
        canThank: Boolean(memberId && row.owner_id === memberId && m.sender_id !== memberId && !isAi && m.sender_role !== 'system' && !m.thanked),
        thanked: Boolean(m.thanked),
        body: m.body,
        createdAt: m.created_at,
      };
    }),
  };
}

export async function createRoRoom(actor, input = {}) {
  const ctx = await resolveActor(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  if (ctx.member.demo) fail('DEMO_READ_ONLY', 403);
  if (!ctx.canCreate) fail('MEMBERSHIP_REQUIRED', 403);

  const title = cleanText(input.title, 90, 3);
  const tag = Object.prototype.hasOwnProperty.call(RO_ROOM_TAGS, input.tag) ? input.tag : 'general';
  const isPrivate = input.isPrivate ? 1 : 0;
  const x = clampCoord(input.x, 12, 88, 50);
  const y = clampCoord(input.y, 24, 84, 68);
  const firstNote = typeof input.body === 'string' && input.body.trim() ? cleanText(input.body, 1200, 1) : null;

  // Limit active open rooms per non-GM member to 2 so the plaza doesn't get spammed
  if (!ctx.gm.isGm) {
    const activeCount = await storage.first(
      "SELECT COUNT(*) AS n FROM community_plaza_rooms WHERE owner_id=? AND status IN ('waiting','claimed','answered')",
      ctx.member.id
    );
    if (Number(activeCount?.n || 0) >= 2) {
      fail('TOO_MANY_OPEN_ROOMS', 409);
    }
  }

  const now = new Date().toISOString();
  const roomId = randomUUID();
  const wantPriority = Boolean(input.usePriority);
  if (wantPriority) {
    await consumePriorityPass(ctx.member.id, roomId);
  }
  await storage.run(
    `INSERT INTO community_plaza_rooms(id, owner_id, title, tag, status, is_private, priority, x, y, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'waiting', ?, ?, ?, ?, ?, ?)`,
    roomId,
    ctx.member.id,
    title,
    tag,
    isPrivate,
    wantPriority ? 1 : 0,
    x,
    y,
    now,
    now
  );

  if (firstNote) {
    await storage.run(
      `INSERT INTO community_plaza_room_messages(id, room_id, sender_id, sender_role, sender_badge, body, created_at)
       VALUES (?, ?, ?, 'member', 'เจ้าของห้อง', ?, ?)`,
      randomUUID(),
      roomId,
      ctx.member.id,
      firstNote,
      now
    );
  }

  try {
    await storage.run('INSERT OR IGNORE INTO community_scan_days(member_id, scan_day) VALUES (?, ?)', ctx.member.id, bangkokDayKey());
  } catch {}

  return { ok: true, roomId, detail: await getRoRoomDetail(actor, roomId) };
}

export async function knockRoRoom(actor, roomId) {
  if (!VALID_ID(roomId)) fail('ROOM_NOT_FOUND', 404);
  const ctx = await resolveActor(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  if (!ctx.gm.isGm) fail('GM_ONLY', 403);

  const room = await storage.first('SELECT * FROM community_plaza_rooms WHERE id=?', roomId);
  if (!room) fail('ROOM_NOT_FOUND', 404);
  if (room.status === 'closed') fail('ROOM_CLOSED', 409);

  const now = new Date().toISOString();
  const gmLabel = ctx.gm.label || ctx.member.display_name;

  // Atomic conditional claim: only claim if waiting, or re-enter if already claimed by self / super admin
  const updateRes = await storage.run(
    `UPDATE community_plaza_rooms
     SET status = CASE WHEN status = 'waiting' THEN 'claimed' ELSE status END,
         claimed_by = COALESCE(claimed_by, ?),
         claimed_by_label = COALESCE(claimed_by_label, ?),
         updated_at = ?
     WHERE id = ? AND (status = 'waiting' OR claimed_by = ? OR ? = 1)`,
    ctx.member.id,
    gmLabel,
    now,
    roomId,
    ctx.member.id,
    ctx.gm.canModerate ? 1 : 0
  );

  if (Number(updateRes?.changes || 0) === 0 && room.claimed_by && room.claimed_by !== ctx.member.id) {
    // Another GM already claimed it — still allow viewing & assisting, just don't overwrite owner claim
    return { ok: true, alreadyClaimedBy: room.claimed_by_label, detail: await getRoRoomDetail(actor, roomId) };
  }

  if (room.status === 'waiting') {
    await storage.run(
      `INSERT INTO community_plaza_room_messages(id, room_id, sender_id, sender_role, sender_badge, body, created_at)
       VALUES (?, ?, ?, 'system', ?, ?, ?)`,
      randomUUID(),
      roomId,
      ctx.member.id,
      ctx.gm.badge || 'GM',
      `🚪 ${gmLabel} (${ctx.gm.badge}) เคาะห้องเข้ามาดูแลแล้วครับ`,
      now
    );
  }

  return { ok: true, detail: await getRoRoomDetail(actor, roomId) };
}

export async function replyRoRoom(actor, roomId, body) {
  if (!VALID_ID(roomId)) fail('ROOM_NOT_FOUND', 404);
  const ctx = await resolveActor(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  if (ctx.member.demo) fail('DEMO_READ_ONLY', 403);

  const room = await storage.first('SELECT * FROM community_plaza_rooms WHERE id=?', roomId);
  if (!room) fail('ROOM_NOT_FOUND', 404);
  if (room.status === 'closed') fail('ROOM_CLOSED', 409);
  if (room.is_private && !ctx.gm.isGm && room.owner_id !== ctx.member.id) {
    fail('FORBIDDEN', 403);
  }
  if (!ctx.gm.isGm && !ctx.canCreate && room.owner_id !== ctx.member.id) {
    fail('MEMBERSHIP_REQUIRED', 403);
  }

  const text = cleanText(body, 1600, 1);
  const now = new Date().toISOString();
  const isGm = ctx.gm.isGm;
  const senderRole = isGm ? 'gm' : 'member';
  const senderBadge = isGm ? (ctx.gm.badge || 'GM') : (room.owner_id === ctx.member.id ? 'เจ้าของห้อง' : 'สมาชิก');

  await storage.run(
    `INSERT INTO community_plaza_room_messages(id, room_id, sender_id, sender_role, sender_badge, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    roomId,
    ctx.member.id,
    senderRole,
    senderBadge,
    text,
    now
  );

  if (isGm) {
    await storage.run(
      `UPDATE community_plaza_rooms
       SET status = 'answered',
           claimed_by = COALESCE(claimed_by, ?),
           claimed_by_label = COALESCE(claimed_by_label, ?),
           updated_at = ?
       WHERE id = ?`,
      ctx.member.id,
      ctx.gm.label || ctx.member.display_name,
      now,
      roomId
    );
  } else if (room.owner_id !== ctx.member.id && room.status === 'waiting') {
    await storage.run("UPDATE community_plaza_rooms SET status = 'answered', updated_at = ? WHERE id = ?", now, roomId);
  } else {
    await storage.run('UPDATE community_plaza_rooms SET updated_at = ? WHERE id = ?', now, roomId);
  }

  try {
    await storage.run('INSERT OR IGNORE INTO community_scan_days(member_id, scan_day) VALUES (?, ?)', ctx.member.id, bangkokDayKey());
  } catch {}

  return { ok: true, detail: await getRoRoomDetail(actor, roomId) };
}

export async function closeRoRoom(actor, roomId) {
  if (!VALID_ID(roomId)) fail('ROOM_NOT_FOUND', 404);
  const ctx = await resolveActor(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  const room = await storage.first('SELECT * FROM community_plaza_rooms WHERE id=?', roomId);
  if (!room) fail('ROOM_NOT_FOUND', 404);
  if (!ctx.gm.isGm && room.owner_id !== ctx.member.id) fail('FORBIDDEN', 403);

  const now = new Date().toISOString();
  await storage.run("UPDATE community_plaza_rooms SET status='closed', updated_at=? WHERE id=?", now, roomId);
  return { ok: true };
}

export async function moveRoRoom(actor, roomId, x, y) {
  if (!VALID_ID(roomId)) fail('ROOM_NOT_FOUND', 404);
  const ctx = await resolveActor(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  const nx = clampCoord(x, 8, 92, 50);
  const ny = clampCoord(y, 18, 90, 68);
  await storage.run(
    "UPDATE community_plaza_rooms SET x=?, y=?, updated_at=? WHERE id=? AND owner_id=? AND status IN ('waiting','claimed','answered')",
    nx,
    ny,
    new Date().toISOString(),
    roomId,
    ctx.member.id
  );
  return { ok: true, x: nx, y: ny };
}

export async function thankRoMessage(actor, roomId, messageId) {
  if (!VALID_ID(roomId) || !VALID_ID(messageId)) fail('MESSAGE_NOT_FOUND', 404);
  const ctx = await resolveActor(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  if (ctx.member.demo) fail('DEMO_READ_ONLY', 403);

  const room = await storage.first('SELECT * FROM community_plaza_rooms WHERE id=?', roomId);
  if (!room) fail('ROOM_NOT_FOUND', 404);
  if (room.owner_id !== ctx.member.id) fail('ONLY_OWNER_CAN_THANK', 403);

  const msg = await storage.first(
    'SELECT * FROM community_plaza_room_messages WHERE id=? AND room_id=?',
    messageId,
    roomId
  );
  if (!msg) fail('MESSAGE_NOT_FOUND', 404);
  if (msg.sender_id === ctx.member.id || msg.sender_role === 'system' || msg.sender_badge === '🤖 น้องออม AI') {
    fail('CANNOT_THANK_THIS_MESSAGE', 400);
  }

  // Daily cap: max 3 thank tips per day per room owner to prevent farming
  const today = bangkokDayKey();
  const givenToday = await storage.first(
    "SELECT COUNT(*) AS n FROM community_coin_ledger WHERE kind='thank_tip' AND note LIKE ? AND substr(created_at,1,10)=?",
    `ขอบคุณจาก:${ctx.member.id}%`,
    today
  ).catch(() => null);
  if (Number(givenToday?.n || 0) >= 3) fail('DAILY_THANK_LIMIT_REACHED', 429);

  const credited = await creditCoinsOnce(msg.sender_id, {
    amount: 5,
    kind: 'thank_tip',
    refId: messageId,
    note: `ขอบคุณจาก:${ctx.member.id} ในห้อง ${room.title.slice(0, 40)}`,
  });

  if (!credited.alreadyClaimed) {
    await storage.run(
      `INSERT INTO community_plaza_room_messages(id, room_id, sender_id, sender_role, sender_badge, body, created_at)
       VALUES (?, ?, ?, 'system', '🙏 ขอบคุณ', ?, ?)`,
      randomUUID(),
      roomId,
      ctx.member.id,
      `🙏 เจ้าของห้องกดขอบคุณและมอบ +5 🪙 ให้ผู้ช่วยตอบคำถามนี้แล้วครับ!`,
      new Date().toISOString()
    );
  }

  return {
    ok: true,
    alreadyThanked: credited.alreadyClaimed,
    detail: await getRoRoomDetail(actor, roomId),
  };
}

export async function askAiInRoRoom(actor, roomId, promptText = '') {
  if (!VALID_ID(roomId)) fail('ROOM_NOT_FOUND', 404);
  const ctx = await resolveActor(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  if (ctx.member.demo) fail('DEMO_READ_ONLY', 403);

  const room = await storage.first('SELECT * FROM community_plaza_rooms WHERE id=?', roomId);
  if (!room) fail('ROOM_NOT_FOUND', 404);
  if (room.status === 'closed') fail('ROOM_CLOSED', 409);
  if (room.owner_id !== ctx.member.id && !ctx.gm.isGm) fail('FORBIDDEN', 403);

  // Check & deduct 1 AI credit for non-GM members (GMs can summon freely to assist)
  let remainingCredits = null;
  if (!ctx.gm.isGm) {
    const acc = await storage.first('SELECT balance FROM ai_credit_accounts WHERE member_id=?', ctx.member.id).catch(() => null);
    const bal = Number(acc?.balance || 0);
    if (bal < 1) fail('INSUFFICIENT_AI_CREDITS', 402);
    const next = bal - 1;
    await storage.run(
      'UPDATE ai_credit_accounts SET balance=? WHERE member_id=? AND balance >= 1',
      next,
      ctx.member.id
    );
    await storage.run(
      'INSERT INTO ai_credit_events(id, member_id, actor_id, amount, balance_after, reason, created_at) VALUES(?,?,?,?,?,?,?)',
      randomUUID(),
      ctx.member.id,
      ctx.member.id,
      -1,
      next,
      `เรียกน้องออม AI ช่วยตอบในห้อง: ${room.title.slice(0, 40)}`,
      new Date().toISOString()
    );
    remainingCredits = next;
  }

  const combinedText = `${room.title} ${promptText || ''}`.trim();
  const symbols = extractTickers(combinedText, 3);
  const tickerInfo = symbols.length ? await lookupTickers(symbols) : {};
  const firstSym = symbols[0] || null;

  let aiAnswer = '';
  try {
    const grok = resolveGrokProvider();
    if (grok) {
      const q = `ตอบสั้นกระชับเป็นภาษาไทยไม่เกิน 6 บรรทัด ในฐานะ "น้องออม AI" ผู้ช่วยในลานนักเทรด Nugaom (ไม่ใช่คำแนะนำการลงทุน แต่ช่วยสรุปกรอบเช็กแนวรับ-แนวต้านและกฎ 2R): ${combinedText}`;
      const res = await researchWithGrok(q, firstSym, { includeLocalDev: false, history: [] });
      aiAnswer = String(res?.answer || res?.summary || '').trim().slice(0, 1200);
    }
  } catch {}

  if (!aiAnswer) {
    const tickerLines = Object.values(tickerInfo).map(t =>
      `• $${t.symbol} (${t.market.toUpperCase()})${t.metric ? ` — ข้อมูลสแกนล่าสุด: ${t.metric}` : ' — เปิดดูกราฟและแนวรับ-แนวต้านจริงได้จากปุ่มด้านล่าง'}`
    );
    aiAnswer = [
      `🤖 น้องออม AI ช่วยสรุปกรอบเช็กเบื้องต้นระหว่างรอ GM เคาะห้องนะครับ:`,
      ...(tickerLines.length ? tickerLines : [`• ประเด็นที่ถาม: "${room.title}"`]),
      `1) เช็กโครงสร้างเทรนด์หลัก (ยืนเหนือเส้น EMA50 / EMA200 หรือกำลังเข้า Stage 2 หรือไม่)`,
      `2) วางแผน Risk:Reward ≥ 1:2 เสมอ (กำหนดจุด SL ก่อนเข้า และแบ่งไม้ตามความเสี่ยงพอร์ต)`,
      `3) รอทีม GM หรือเพื่อนนักเทรดมาช่วยเสริมมุมมองเพิ่มเติมในห้องนี้ได้เลยครับ ✨`,
    ].join('\n');
  }

  const now = new Date().toISOString();
  await storage.run(
    `INSERT INTO community_plaza_room_messages(id, room_id, sender_id, sender_role, sender_badge, body, created_at)
     VALUES (?, ?, ?, 'gm', '🤖 น้องออม AI', ?, ?)`,
    randomUUID(),
    roomId,
    ctx.member.id,
    aiAnswer,
    now
  );
  await storage.run('UPDATE community_plaza_rooms SET updated_at=? WHERE id=?', now, roomId);

  return {
    ok: true,
    remainingCredits,
    detail: await getRoRoomDetail(actor, roomId),
  };
}
