import { apiError, privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { currentMember } from '../../../membership/server.mjs';
import { membershipFor } from '../../../membership/rights.mjs';
import { BACKTEST_MARKETS, loadUniverseBacktest } from '../../../backtest/universe-backtest.mjs';
import { STRATEGY_VARIANTS, RR_VARIANTS } from '../../../backtest/calibrated-2r.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const url = new URL(request.url);
  const market = String(url.searchParams.get('market') || 'thai').trim().toLowerCase();
  if (!BACKTEST_MARKETS.includes(market)) {
    return apiError('INVALID_MARKET', 400);
  }
  const reqStrategy = String(url.searchParams.get('strategy') || 'balanced').trim().toLowerCase();
  const reqRr = String(url.searchParams.get('rr') || 'standard').trim().toLowerCase();
  const strategy = STRATEGY_VARIANTS[reqStrategy] ? reqStrategy : 'balanced';
  const rrMode = RR_VARIANTS[reqRr] ? reqRr : 'standard';

  const member = await currentMember();
  const rights = membershipFor(member);
  if (!rights.authenticated || !['subscriber', 'trial'].includes(rights.tier)) {
    return apiError('MEMBERSHIP_REQUIRED', 403);
  }
  if (!rights.markets.includes(market)) {
    return Response.json(
      { code: 'PRO_REQUIRED', error: 'ตลาดนี้สงวนสิทธิ์เฉพาะสมาชิก PRO VIP' },
      { status: 403, headers: privateHeaders }
    );
  }

  const refresh = url.searchParams.get('refresh') === '1';
  try {
    const result = await loadUniverseBacktest(market, { refresh, strategy, rrMode });
    return Response.json(result, { status: 200, headers: privateHeaders });
  } catch (error) {
    return Response.json(
      { code: 'BACKTEST_FAILED', error: error?.message || 'BACKTEST_FAILED' },
      { status: 500, headers: privateHeaders }
    );
  }
}
