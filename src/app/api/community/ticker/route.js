import { lookupTickers } from '../../../../community/ticker.mjs';
import { privateHeaders } from '../../../../membership/server.mjs';
import { rateLimit, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const ip = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
    const limited = await rateLimit('plaza-ticker', ip, 120);
    if (limited) return limited;
    const raw = new URL(request.url).searchParams.get('symbols') || '';
    const symbols = raw.split(',').map(s => s.trim()).filter(Boolean).slice(0, 8);
    const tickers = await lookupTickers(symbols);
    return Response.json({ tickers }, { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
