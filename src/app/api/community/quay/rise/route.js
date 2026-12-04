import { privateHeaders, sameOrigin } from '../../../../../membership/server.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../../security/request-guard.mjs';
import { requestQuayIdentity } from '../../../../../community/quay/request.mjs';
import { currentWalker } from '../../../../../community/quay/players.mjs';
import { applyRiseAction, riseSnapshot } from '../../../../../community/quay/rise-store.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await requestQuayIdentity(request);
    const now = Date.now();
    currentWalker(identity, now);
    const limited = await rateLimit('quay-rise-view', identity.id, 60);
    if (limited) return limited;
    return Response.json(await riseSnapshot(identity, now), { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  try {
    const identity = await requestQuayIdentity(request);
    const now = Date.now();
    currentWalker(identity, now);
    const limited = await rateLimit('quay-rise-action', identity.id, 48);
    if (limited) return limited;
    const body = await readJsonBody(request, 4096);
    return Response.json(await applyRiseAction(identity, body, now), { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
