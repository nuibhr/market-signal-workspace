import { randomUUID } from 'node:crypto';
import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { isAdmin } from '../../../../membership/roles.mjs';
import { rateLimit, readJsonBody, requestErrorResponse, RequestError } from '../../../../security/request-guard.mjs';
import { storage } from '../../../../storage/database.mjs';
import { publishBroadcast } from '../../../../community/broadcasts.mjs';
import { settleRpgRounds } from '../../../../community/quay/rpg-store.mjs';
import { gmConsoleSnapshot, gmGrantBonus, gmLaunchFlashEvent } from '../../../../community/quay/rise-store.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const member = await currentMember();
    if (!member || !isAdmin(member)) throw new RequestError('GM_FORBIDDEN', 403);
    const limited = await rateLimit('gm-console-view', member.id, 60);
    if (limited) return limited;
    return Response.json(await gmConsoleSnapshot(member), { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  try {
    const member = await currentMember();
    if (!member || !isAdmin(member)) throw new RequestError('GM_FORBIDDEN', 403);
    const limited = await rateLimit('gm-console-action', member.id, 30);
    if (limited) return limited;
    const body = await readJsonBody(request, 8192);
    const now = Date.now();
    const action = body?.action;

    if (action === 'broadcast') {
      const text = String(body.body || '').trim();
      const linkedRoom = typeof body.linkedRoom === 'string' && body.linkedRoom.trim() ? body.linkedRoom.trim() : null;
      const result = await publishBroadcast(member, { text, requestId: body.requestId || randomUUID(), expectedCost: 0, linkedRoom, siteWide: true });
      return Response.json({ ok: true, broadcast: result, message: 'ส่งประกาศเสียง GM หนุ่ยทั่วเมืองแล้ว!', snapshot: await gmConsoleSnapshot(member, now) }, { headers: privateHeaders });
    }
    if (action === 'launchFlash') {
      const result = await gmLaunchFlashEvent(member, body, now);
      return Response.json({ ok: true, ...result, snapshot: await gmConsoleSnapshot(member, now) }, { headers: privateHeaders });
    }
    if (action === 'grantBonus') {
      const result = await gmGrantBonus(member, body, now);
      return Response.json({ ok: true, ...result, snapshot: await gmConsoleSnapshot(member, now) }, { headers: privateHeaders });
    }
    if (action === 'settleArena') {
      const settled = await settleRpgRounds(now);
      return Response.json({ ok: true, settled, message: 'สั่งตรวจปิดรอบ Daily Pick เรียบร้อยแล้ว', snapshot: await gmConsoleSnapshot(member, now) }, { headers: privateHeaders });
    }
    if (action === 'closeRoom' && typeof body.roomId === 'string') {
      await storage.run("UPDATE community_plaza_rooms SET status='closed',updated_at=? WHERE id=?", new Date(now).toISOString(), body.roomId);
      return Response.json({ ok: true, message: 'ปิดห้องสนทนาแล้ว', snapshot: await gmConsoleSnapshot(member, now) }, { headers: privateHeaders });
    }
    if (action === 'pinRoom' && typeof body.roomId === 'string') {
      await storage.run('UPDATE community_plaza_rooms SET priority=CASE WHEN priority>0 THEN 0 ELSE 10 END,updated_at=? WHERE id=?', new Date(now).toISOString(), body.roomId);
      return Response.json({ ok: true, message: 'สลับสถานะปักหมุดห้องแล้ว', snapshot: await gmConsoleSnapshot(member, now) }, { headers: privateHeaders });
    }
    if (action === 'knockRoom' && typeof body.roomId === 'string') {
      await storage.run("UPDATE community_plaza_rooms SET status='claimed',claimed_by=?,claimed_by_label=?,updated_at=? WHERE id=? AND status='waiting'",
        member.id, 'GM หนุ่ย', new Date(now).toISOString(), body.roomId);
      return Response.json({ ok: true, message: 'GM เข้าดูแลห้องแล้ว', snapshot: await gmConsoleSnapshot(member, now) }, { headers: privateHeaders });
    }

    throw new RequestError('GM_INVALID_ACTION', 400);
  } catch (error) {
    return requestErrorResponse(error);
  }
}
