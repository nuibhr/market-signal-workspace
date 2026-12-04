import { isAdmin } from '../../../../membership/roles.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';
import { recentGmBroadcasts, publishBroadcast } from '../../../../community/broadcasts.mjs';
import { privateHeaders, currentMember, sameOrigin } from '../../../../membership/server.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const q = new URL(request.url).searchParams;
    if (q.has('audio')) {
      return new Response(null, { status: 404, headers: privateHeaders });
    }
    const rawAfter = Number(q.get('after'));
    const after = Number.isSafeInteger(rawAfter) && rawAfter >= 0 ? rawAfter : 0;
    const rows = await recentGmBroadcasts(after);
    const broadcasts = rows.map(row => ({
      id: `gm-broadcast:${row.seq}`,
      seq: row.seq,
      type: 'GM_BROADCAST',
      market: 'community',
      symbol: row.alias ? `GM ${row.alias}` : 'GM',
      alias: row.alias || 'หนุ่ย',
      body: row.body,
      href: row.linkedRoom ? '/community?panel=social&room=' + encodeURIComponent(row.linkedRoom) : '/community?panel=social',
      audioUrl: null,
      cost: row.cost ?? 0,
      createdAt: Number.isFinite(Number(row.createdAt))
        ? new Date(Number(row.createdAt)).toISOString()
        : new Date().toISOString(),
    }));
    return Response.json({ status: 'available', broadcasts }, { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  try {
    const member = await currentMember(request);
    if (!isAdmin(member)) return Response.json({ error: 'GM_OWNER_ONLY' }, { status: 403, headers: privateHeaders });
    const limited = await rateLimit('site-gm-radio', member.id, 10);
    if (limited) return limited;
    const body = await readJsonBody(request, 8192);
    return Response.json(await publishBroadcast(member, { text: body?.text, requestId: body?.requestId, linkedRoom: body?.linkedRoom ?? null, expectedCost: 0, siteWide: true }), { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
