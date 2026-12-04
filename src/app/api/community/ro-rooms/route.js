import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { askAiInRoRoom, closeRoRoom, createRoRoom, getRoRoomDetail, knockRoRoom, listRoRooms, moveRoRoom, replyRoRoom, thankRoMessage } from '../../../../community/ro-rooms.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const member = await currentMember(request);
    const key = member?.id || (request.headers.get('x-forwarded-for') || 'guest').split(',')[0].trim();
    const limited = await rateLimit('plaza-ro-rooms-read', key, 90);
    if (limited) return limited;

    const q = new URL(request.url).searchParams;
    const id = q.get('id');
    if (id) {
      return Response.json(await getRoRoomDetail(member, id), { headers: privateHeaders });
    }
    const rooms = await listRoRooms(member, { includeClosed: q.get('closed') === '1' });
    return Response.json({ rooms }, { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  try {
    const member = await currentMember(request);
    if (!member) {
      return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
    }
    const limited = await rateLimit('plaza-ro-rooms-write', member.id, 40);
    if (limited) return limited;

    const body = await readJsonBody(request, 6000);
    const action = body?.action;
    if (action === 'create') {
      return Response.json(await createRoRoom(member, body), { headers: privateHeaders });
    }
    if (action === 'knock') {
      return Response.json(await knockRoRoom(member, body?.roomId), { headers: privateHeaders });
    }
    if (action === 'reply') {
      return Response.json(await replyRoRoom(member, body?.roomId, body?.body), { headers: privateHeaders });
    }
    if (action === 'close') {
      return Response.json(await closeRoRoom(member, body?.roomId), { headers: privateHeaders });
    }
    if (action === 'move') {
      return Response.json(await moveRoRoom(member, body?.roomId, body?.x, body?.y), { headers: privateHeaders });
    }
    if (action === 'thank') {
      return Response.json(await thankRoMessage(member, body?.roomId, body?.messageId), { headers: privateHeaders });
    }
    if (action === 'ai-assist') {
      return Response.json(await askAiInRoRoom(member, body?.roomId, body?.prompt), { headers: privateHeaders });
    }
    return Response.json({ error: 'INVALID_ACTION' }, { status: 400, headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
