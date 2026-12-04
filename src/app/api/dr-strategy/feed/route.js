import { marketHandler } from '../../../../market-data/contracts/v1/runtime.mjs';
import { apiError, privateHeaders } from '../../../../market-data/contracts/v1/http.mjs';
import { currentMember, sameOrigin } from '../../../../membership/server.mjs';
import { membershipFor } from '../../../../membership/rights.mjs';
import { enrichRadarFeedWithLiveQuotes } from '../../../../market-data/stock-doctor.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request) {
    const url = new URL(request.url);
    const market = url.searchParams.get('market') ?? 'dr';
    if (!['thai', 'dr'].includes(market)) return apiError('INVALID_MARKET');
    const res = await marketHandler(market, 'radar')(request);
    if (!res.ok || url.searchParams.get('format') === 'canonical') return res;
    try {
        const body = await res.json();
        const enriched = await enrichRadarFeedWithLiveQuotes(body, market);
        return Response.json(enriched, { status: res.status, headers: privateHeaders });
    } catch {
        return res;
    }
}
export async function POST(request) {
    if (!sameOrigin(request)) return apiError('INVALID_ORIGIN');
    if (!membershipFor(await currentMember()).capabilities.manualDailyScan) return apiError('MEMBERSHIP_REQUIRED');
    return GET(request);
}
