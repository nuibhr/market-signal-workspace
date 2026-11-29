import { currentMember } from '../../../membership/server.mjs';
import { membershipFor } from '../../../membership/rights.mjs';
import { scanIntradayPlans } from '../../../monitor/intraday-plan-watch.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0' };

export async function GET(request) {
  const member = await currentMember(request);
  const rights = membershipFor(member);
  const allowed = rights.authenticated && (rights.capabilities.voiceAlerts || rights.capabilities.autoPickFeed);
  const url = new URL(request.url);
  if (url.searchParams.get('view') === 'access') {
    return Response.json({ allowed }, { headers: NO_STORE });
  }
  if (!allowed) {
    return Response.json(
      { status: 'locked', code: 'MEMBERSHIP_REQUIRED', events: [] },
      { status: 403, headers: NO_STORE }
    );
  }

  const extraRaw = url.searchParams.get('symbols') || '';
  const extraSymbols = extraRaw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z0-9._-]{1,12}$/.test(s))
    .slice(0, 10);
  const force = url.searchParams.get('force') === '1';

  const payload = await scanIntradayPlans({ member, extraSymbols, force });
  return Response.json(
    {
      ...payload,
      notificationScope: `intraday-plans:${member.id}:v1`,
    },
    { headers: NO_STORE }
  );
}
