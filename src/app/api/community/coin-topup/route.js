import { coinTopupAllowed, coinTopupOffer, createCoinTopupCheckout } from '../../../../billing/coin-topup.mjs';
import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { rateLimit, readJsonBody, RequestError, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const member = await currentMember(request);
    if (!coinTopupAllowed(member)) return Response.json({ offer: null }, { headers: privateHeaders });
    const limited = await rateLimit('community-coin-offer', member.id, 30);
    if (limited) return limited;
    return Response.json({ offer: await coinTopupOffer() }, { headers: privateHeaders });
  } catch {
    return requestErrorResponse(new RequestError('COIN_TOPUP_UNAVAILABLE', 503));
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) return requestErrorResponse(new RequestError('INVALID_ORIGIN', 403));
  try {
    const member = await currentMember(request);
    if (!member) throw new RequestError('LOGIN_REQUIRED', 401);
    if (!coinTopupAllowed(member)) throw new RequestError('DEMO_READ_ONLY', 403);
    const limited = await rateLimit('community-coin-checkout', member.id, 10);
    if (limited) return limited;
    const { amount } = await readJsonBody(request, 1024);
    return Response.json(await createCoinTopupCheckout(member, amount), { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error instanceof RequestError ? error : new RequestError('COIN_TOPUP_UNAVAILABLE', 503));
  }
}
