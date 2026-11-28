import { apiError, privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { currentMember } from '../../../membership/server.mjs';
import { membershipFor } from '../../../membership/rights.mjs';
import { rateLimit } from '../../../security/request-guard.mjs';
import { buildWeeklyReview, REVIEW_MARKETS } from '../../../signals/weekly-review.mjs';
import { enrichWeeklyReport } from '../../../signals/weekly-enrichment.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const member = await currentMember(request);
  const rights = membershipFor(member);
  const limited = await rateLimit('weekly-review', member?.id || 'guest', 45);
  if (limited) return limited;

  const url = new URL(request.url);
  const reqMarket = String(url.searchParams.get('market') || 'all').trim().toLowerCase();
  const refresh = url.searchParams.get('refresh') === '1';

  const hasUsPro =
    rights.markets?.includes('us') ||
    Boolean(member?.admin || member?.brokerStaff);

  if (reqMarket === 'us' && !hasUsPro) {
    return Response.json(
      { code: 'MEMBERSHIP_REQUIRED', error: 'สรุปรายสัปดาห์ตลาดสหรัฐฯ เฉพาะสมาชิก PRO VIP' },
      { status: 403, headers: privateHeaders }
    );
  }

  let targetMarkets = REVIEW_MARKETS;
  if (reqMarket !== 'all') {
    if (!REVIEW_MARKETS.includes(reqMarket)) {
      return apiError('INVALID_MARKET', 400);
    }
    targetMarkets = [reqMarket];
  } else if (!hasUsPro) {
    targetMarkets = ['thai', 'dr'];
  }

  try {
    const rawReport = await buildWeeklyReview({ markets: targetMarkets, refresh });
    const report = enrichWeeklyReport(rawReport);
    return Response.json(
      {
        ...report,
        usLocked: reqMarket === 'all' && !hasUsPro,
      },
      { status: 200, headers: privateHeaders }
    );
  } catch (error) {
    return Response.json(
      { code: 'WEEKLY_REVIEW_FAILED', error: error?.message || 'WEEKLY_REVIEW_FAILED' },
      { status: 500, headers: privateHeaders }
    );
  }
}
