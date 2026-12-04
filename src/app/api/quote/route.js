import { marketHandler } from '../../../market-data/contracts/v1/runtime.mjs';
import { apiError, privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { ALL_ASSETS } from '../../../markets/catalog.mjs';
import { fetchWatchlistQuotes } from '../../../market-data/stock-doctor.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request) {
    const params = new URL(request.url).searchParams;
    const symbols = (params.get('symbols') ?? params.get('symbol') ?? '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    if (!symbols.length) return apiError('INVALID_SYMBOL');
    const assets = symbols.map(symbol => ALL_ASSETS.find(a => a.symbol === symbol));
    if (assets.some(a => !a)) return apiError('INVALID_SYMBOL');
    const market = assets[0].id;
    if (assets.some(a => a.id !== market)) return apiError('INVALID_MARKET');
    if (params.get('format') === 'canonical') return marketHandler(market, 'single')(request);
    const quotes = await fetchWatchlistQuotes([symbols[0]], market);
    const first = quotes[0];
    if (!first || first.status !== 'available') {
        return Response.json({ status: 'unavailable', isLiveFeed: false, generatedAt: new Date().toISOString(), market }, { headers: privateHeaders });
    }
    return Response.json({
        ...first,
        isLiveFeed: first.provider === 'webull' || first.provider === 'fmp',
        generatedAt: new Date().toISOString(),
    }, { headers: privateHeaders });
}
