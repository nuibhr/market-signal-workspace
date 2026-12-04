import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { enrollSelfAffiliatePartner, getSelfAffiliateSummary } from '../../../../membership/affiliates.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  let member = null;
  try { member = await currentMember(request); } catch {}
  if (!member?.id) {
    return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
  }
  const summary = await getSelfAffiliateSummary(member);
  return Response.json(summary, { headers: privateHeaders });
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  let member = null;
  try { member = await currentMember(request); } catch {}
  if (!member?.id) {
    return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
  }
  const limited = await rateLimit('affiliate-self', member.id, 15);
  if (limited) return limited;

  let body;
  try {
    body = await readJsonBody(request, 2048);
  } catch (error) {
    return requestErrorResponse(error);
  }

  try {
    await enrollSelfAffiliatePartner(member, {
      customCode: body?.code || '',
      payoutNote: body?.payoutNote || '',
    });
    const summary = await getSelfAffiliateSummary(member);
    return Response.json({ ok: true, ...summary }, { headers: privateHeaders });
  } catch (error) {
    const code = error?.message || 'AFFILIATE_ENROLL_FAILED';
    const status = code === 'DEMO_READ_ONLY' ? 403 : ['INVALID_REFERRAL_CODE', 'REFERRAL_CODE_TAKEN'].includes(code) ? 400 : 500;
    return Response.json({ error: code }, { status, headers: privateHeaders });
  }
}
