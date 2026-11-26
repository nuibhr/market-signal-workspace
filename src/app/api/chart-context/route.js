import { ALL_ASSETS } from '../../../markets/catalog.mjs';
import { fetchChartMarketContext } from '../../../analysis/chart-market-context.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0' };

export async function GET(request) {
  const url = new URL(request.url);
  const market = String(url.searchParams.get('market') || '').trim().toLowerCase();
  const symbol = String(url.searchParams.get('symbol') || '').trim().toUpperCase();
  const rawPrice = Number(url.searchParams.get('price'));
  const currentPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : null;

  if (!['thai', 'dr', 'us'].includes(market) || !symbol) {
    return Response.json({ status: 'unavailable', code: 'INVALID_INPUT' }, { status: 400, headers: NO_STORE });
  }
  const asset = ALL_ASSETS.find((a) => a.id === market && a.symbol === symbol);
  if (!asset) {
    return Response.json({ status: 'unavailable', code: 'UNKNOWN_SYMBOL' }, { status: 404, headers: NO_STORE });
  }

  const context = await fetchChartMarketContext({ market, symbol, currentPrice }).catch(() => null);
  if (!context) {
    return Response.json({ status: 'unavailable', code: 'CONTEXT_UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
  return Response.json({ status: 'available', context }, { headers: NO_STORE });
}
