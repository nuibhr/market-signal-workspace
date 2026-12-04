import { marketHandler } from '../../../market-data/contracts/v1/runtime.mjs';
import { apiError, privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { currentMember, sameOrigin } from '../../../membership/server.mjs';
import { membershipFor } from '../../../membership/rights.mjs';
import { enrichRowsWithLiveQuotes } from '../../../market-data/stock-doctor.mjs';
import { scanThaiUniverseByStrategy } from '../../../market-data/strategy-screener.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const baseGet = marketHandler('thai', 'thai');

export async function GET(request) {
  const url = new URL(request.url);
  const preset = url.searchParams.get('preset') || 'all';
  const sectorGroup = url.searchParams.get('sectorGroup') || 'all';
  const offset = Number(url.searchParams.get('offset') || 0);
  const isCustomStrategyFilter = preset !== 'all' || sectorGroup !== 'all' || (Number.isFinite(offset) && offset > 0);

  // Only invoke strategy-specific screener when user explicitly chooses a strategy preset / sector filter.
  // Default main view (preset=all, sectorGroup=all, offset=0) MUST serve the exact canonical daily scan
  // used by /api/daily-scan & /playbook?market=thai so the main Thai desk and sent Playbook stay 100% synced.
  if (url.searchParams.get('format') !== 'canonical' && isCustomStrategyFilter) {
    try {
      const member = await currentMember();
      const rights = membershipFor(member);
      if (rights.capabilities.autoPickFeed) {
        const tierCap = Math.max(3, Math.min(8, Number(rights.limits?.dailyScanSymbols) || 8));
        const scanned = await scanThaiUniverseByStrategy({
          preset,
          sectorGroup,
          offset: Number.isFinite(offset) ? offset : 0,
          limit: tierCap,
        });
        if (scanned && Array.isArray(scanned.rows) && scanned.rows.length > 0) {
          scanned.rows = await enrichRowsWithLiveQuotes(scanned.rows, 'thai');
          return Response.json(scanned, { status: 200, headers: privateHeaders });
        }
      }
    } catch {
      // Fall through cleanly to canonical base handler
    }
  }

  const res = await baseGet(request);
  if (!res.ok || url.searchParams.get('format') === 'canonical') return res;
  try {
    const body = await res.json();
    if (Array.isArray(body?.rows) && body.rows.length > 0) {
      body.rows = await enrichRowsWithLiveQuotes(body.rows, 'thai');
    }
    return Response.json(body, { status: res.status, headers: privateHeaders });
  } catch {
    return res;
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) return apiError('INVALID_ORIGIN');
  if (!membershipFor(await currentMember()).capabilities.autoPickFeed) return apiError('MEMBERSHIP_REQUIRED');
  return GET(request);
}
