import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { dailyPlazaCheckin, getPlazaSnapshot, savePlazaAppearance, voteMarketPoll } from '../../../../community/plaza.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const member = await currentMember(request);
    const key = member?.id || (request.headers.get('x-forwarded-for') || 'guest').split(',')[0].trim();
    const limited = await rateLimit('community-plaza-read', key, 90);
    if (limited) return limited;
    const data = await getPlazaSnapshot(member);
    return Response.json(data, { headers: privateHeaders });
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
    const limited = await rateLimit('community-plaza-write', member.id, 30);
    if (limited) return limited;
    const body = await readJsonBody(request, 2048);
    if (body?.action === 'checkin') {
      return Response.json(await dailyPlazaCheckin(member), { headers: privateHeaders });
    }
    if (body?.action === 'poll-vote') {
      return Response.json(await voteMarketPoll(member, body?.vote), { headers: privateHeaders });
    }
    if (body?.action === 'appearance') {
      return Response.json(await savePlazaAppearance(member, body.appearance), { headers: privateHeaders });
    }
    return Response.json({ error: 'INVALID_ACTION' }, { status: 400, headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
