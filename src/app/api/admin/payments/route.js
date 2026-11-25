import { currentMember, privateHeaders } from '../../../../membership/server.mjs';
import { isAdmin } from '../../../../membership/store.mjs';
import { adminStripePayments } from '../../../../admin/operations.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  let member = null;
  try { member = await currentMember(request); } catch {}
  if (!isAdmin(member)) {
    return Response.json({ error: 'FORBIDDEN' }, { status: 403, headers: privateHeaders });
  }
  try {
    const params = new URL(request.url).searchParams;
    const data = await adminStripePayments(member, {
      q: params.get('q') || '',
      plan: params.get('plan') || 'all',
      interval: params.get('interval') || 'all',
      view: params.get('view') || 'customers',
      page: params.get('page') || 1,
      limit: params.get('limit') || 15,
    });
    return Response.json(data, { headers: privateHeaders });
  } catch {
    return Response.json({ error: 'PAYMENTS_UNAVAILABLE' }, { status: 503, headers: privateHeaders });
  }
}
