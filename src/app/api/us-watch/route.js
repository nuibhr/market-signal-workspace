import { marketHandler } from '../../../market-data/contracts/v1/runtime.mjs';
import { privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { fetchWatchlistQuotes } from '../../../market-data/stock-doctor.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const baseGet = marketHandler('us', 'quotes');
export async function GET(request) {
    const params = new URL(request.url).searchParams;
    if (params.get('format') === 'canonical') return baseGet(request);
    const symbols = (params.get('symbols') ?? params.get('symbol') ?? '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    if (!symbols.length) return baseGet(request);
    const quotes = await fetchWatchlistQuotes(symbols, 'us');
    const hasAvailable = quotes.some(q => q.status === 'available');
    const liveProvider = quotes.find(q => q.provider === 'webull' || q.provider === 'fmp')?.provider ?? null;
    return Response.json({
        status: hasAvailable ? 'available' : 'unavailable',
        isLiveFeed: Boolean(liveProvider),
        provider: liveProvider || (hasAvailable ? 'eod-or-yahoo' : null),
        generatedAt: new Date().toISOString(),
        market: 'us',
        quotes,
        underlying: null,
        sourceTimeKnown: true,
    }, { headers: privateHeaders });
}
