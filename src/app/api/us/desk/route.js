import { marketHandler } from '../../../../market-data/contracts/v1/runtime.mjs';
import { privateHeaders } from '../../../../market-data/contracts/v1/http.mjs';
import { diagnoseStock, enrichRowsWithLiveQuotes } from '../../../../market-data/stock-doctor.mjs';
import { US_STOCKS, US_ETFS } from '../../../../markets/catalog.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const baseGet = marketHandler('us', 'rows');
export async function GET(request) {
    const url = new URL(request.url);
    if (url.searchParams.get('format') === 'canonical') return baseGet(request);
    const view = url.searchParams.get('view') || 'focus';
    const q = (url.searchParams.get('q') || '').trim().toUpperCase();
    const symbol = (url.searchParams.get('symbol') || '').trim().toUpperCase();

    // If view is 'rotation' (Thematic ETF Rotation), scan the ETF universe
    let targetRequest = request;
    if (view === 'rotation' && !url.searchParams.has('universe')) {
        const nextUrl = new URL(request.url);
        nextUrl.searchParams.set('universe', 'etf');
        targetRequest = new Request(nextUrl.toString(), request);
    }

    const res = await baseGet(targetRequest);
    if (!res.ok) return res;
    try {
        const body = await res.json();
        let rows = Array.isArray(body?.rows) ? body.rows : [];
        if (rows.length > 0) {
            rows = await enrichRowsWithLiveQuotes(rows, 'us');
        }
        // If a specific symbol (e.g. view=diagnostic&symbol=NVDA) or search query q is requested and not in today's rotated slice, diagnose it on demand
        const lookupTarget = symbol || (q && /^[A-Z0-9._-]{1,10}$/.test(q) ? q : '');
        if (lookupTarget && !rows.some(r => r.symbol === lookupTarget)) {
            const pool = view === 'rotation' ? US_ETFS : [...US_STOCKS, ...US_ETFS];
            const matches = pool.filter(a => a.symbol === lookupTarget || a.symbol.includes(lookupTarget) || a.name.toUpperCase().includes(lookupTarget)).slice(0, 4);
            const targets = matches.length ? matches.map(m => m.symbol) : [lookupTarget];
            const diagnosed = await Promise.all(
                targets.map(async sym => {
                    try {
                        const d = await diagnoseStock(sym, { market: 'us' });
                        return d.status === 'available' ? d.row : null;
                    } catch {
                        return null;
                    }
                })
            );
            const valid = diagnosed.filter(Boolean);
            if (valid.length > 0) {
                rows = [...valid, ...rows.filter(r => !valid.some(v => v.symbol === r.symbol))];
            }
        }
        return Response.json({ ...body, rows, totalRows: rows.length }, { status: res.status, headers: privateHeaders });
    } catch {
        return res;
    }
}
