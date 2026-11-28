import { privateHeaders } from '../../../../market-data/contracts/v1/http.mjs';
import {
  getWebullEtfHoldings,
  getWebullMarketSectors,
  getWebullMostActive,
  getWebullSmartMoneyRadar,
  getWebullSymbolIntel,
} from '../../../../market-data/webull-intel.mjs';
import { attachThaiDrSpread, fetchWatchlistQuotes } from '../../../../market-data/stock-doctor.mjs';
import { currentMember } from '../../../../membership/server.mjs';
import { membershipFor } from '../../../../membership/rights.mjs';
import { rateLimit } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_SMART_RADAR_SYMBOLS = [
  'NVDA', 'AAPL', 'MSFT', 'META', 'AMZN', 'GOOGL',
  'AVGO', 'AMD', 'TSLA', 'PLTR', 'MU', 'ORCL',
];

export async function GET(request) {
  const member = await currentMember(request);
  const rights = membershipFor(member);
  if (!rights?.authenticated || (!rights.markets.includes('us') && !member?.admin && !member?.brokerStaff)) {
    return Response.json(
      { status: 'forbidden', code: 'MEMBERSHIP_REQUIRED' },
      { status: 403, headers: privateHeaders }
    );
  }
  const limited = await rateLimit('us-intel', member.id, 60, 60_000);
  if (limited) return limited;

  const url = new URL(request.url);
  const view = url.searchParams.get('view') || 'intel';

  if (view === 'sectors') {
    const sectors = await getWebullMarketSectors();
    return Response.json(
      {
        status: sectors?.length ? 'available' : 'unavailable',
        provider: sectors?.length ? 'webull' : null,
        sectors: sectors || [],
      },
      { headers: privateHeaders }
    );
  }

  if (view === 'active') {
    const rankType = url.searchParams.get('rankType') || 'RELATIVE_VOLUME_10D';
    const items = await getWebullMostActive(rankType);
    return Response.json(
      {
        status: items?.length ? 'available' : 'unavailable',
        provider: items?.length ? 'webull' : null,
        items: items || [],
      },
      { headers: privateHeaders }
    );
  }

  if (view === 'etf') {
    const symbol = (url.searchParams.get('symbol') || 'SPY').trim().toUpperCase();
    const etf = await getWebullEtfHoldings(symbol);
    return Response.json(
      {
        status: etf?.holdings?.length ? 'available' : 'unavailable',
        provider: etf ? 'webull' : null,
        etf,
      },
      { headers: privateHeaders }
    );
  }

  if (view === 'radar') {
    const requested = (url.searchParams.get('symbols') || '')
      .split(',')
      .map(s => s.trim().toUpperCase())
      .filter(Boolean);
    const symbols = requested.length ? requested.slice(0, 16) : DEFAULT_SMART_RADAR_SYMBOLS;
    const [quotes, intelList] = await Promise.all([
      fetchWatchlistQuotes(symbols, 'us'),
      getWebullSmartMoneyRadar(symbols),
    ]);
    const intelBySym = new Map(intelList.map(i => [i.symbol, i]));
    const rows = quotes.map(q => {
      const intel = intelBySym.get(q.symbol) || null;
      const targetMean = intel?.targetPrice?.mean ?? null;
      const upsidePct = targetMean && Number.isFinite(q.price) && q.price > 0
        ? Number((((targetMean - q.price) / q.price) * 100).toFixed(1))
        : null;
      return {
        ...q,
        upsidePct,
        analystRating: intel?.analystRating || null,
        targetPrice: intel?.targetPrice || null,
        capitalFlow: intel?.capitalFlow || [],
        largeNet5d: intel?.largeNet5d ?? null,
        smallNet5d: intel?.smallNet5d ?? null,
        earnings: intel?.earnings || null,
        industryName: intel?.industryName || null,
      };
    });
    const enrichedRows = await attachThaiDrSpread(rows);
    return Response.json(
      {
        status: enrichedRows.length ? 'available' : 'unavailable',
        provider: enrichedRows.some(r => r.provider === 'webull') ? 'webull' : null,
        rows: enrichedRows,
      },
      { headers: privateHeaders }
    );
  }

  const symbol = (url.searchParams.get('symbol') || '').trim().toUpperCase();
  if (!symbol) {
    return Response.json({ status: 'invalid', code: 'MISSING_SYMBOL' }, { status: 400, headers: privateHeaders });
  }
  const intel = await getWebullSymbolIntel(symbol);
  return Response.json(
    {
      status: intel ? 'available' : 'unavailable',
      provider: intel ? 'webull' : null,
      intel: intel || null,
    },
    { headers: privateHeaders }
  );
}
