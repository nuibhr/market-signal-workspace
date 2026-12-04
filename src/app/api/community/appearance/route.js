import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { savePlazaAppearance } from '../../../../community/plaza.mjs';
import { readJsonBody, rateLimit, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  try {
    const member = await currentMember(request);
    if (!member) {
      return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
    }
    const limited = await rateLimit('community-appearance', member.id, 30);
    if (limited) return limited;
    const input = await readJsonBody(request, 2048);
    return Response.json(await savePlazaAppearance(member, input), { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
