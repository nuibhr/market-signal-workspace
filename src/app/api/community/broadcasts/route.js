import { recentGmBroadcasts } from '../../../../community/broadcasts.mjs';
import { privateHeaders } from '../../../../membership/server.mjs';
import { requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const q = new URL(request.url).searchParams;
    const rawAfter = Number(q.get('after'));
    const after = Number.isSafeInteger(rawAfter) && rawAfter >= 0 ? rawAfter : 0;
    const rows = await recentGmBroadcasts(after);
    const broadcasts = rows.map(row => ({
      id: `gm-broadcast:${row.seq}`,
      seq: row.seq,
      type: 'GM_BROADCAST',
      market: 'community',
      symbol: row.alias ? `GM ${row.alias}` : 'GM',
      alias: row.alias || 'ทีมงาน',
      body: row.body,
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
