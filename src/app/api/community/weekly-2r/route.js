import { getWeekly2RAccuracy, getWeekly2RLeaderboard } from '../../../../community/economy.mjs';
import { weekly2RAsset, weekly2RSourceAllowed } from '../../../../community/weekly-2r-rules.mjs';
import { canonicalTier } from '../../../../market-data/contracts/v1/pipeline.mjs';
import { scanAssets } from '../../../../market-data/contracts/v1/runtime.mjs';
import { ENTITLEMENT_CAPS } from '../../../../market-data/contracts/v1/status-codes.mjs';
import { membershipFor } from '../../../../membership/rights.mjs';
import { currentMember, privateHeaders } from '../../../../membership/server.mjs';
import { rateLimit, RequestError, requestErrorResponse } from '../../../../security/request-guard.mjs';
import { storage } from '../../../../storage/database.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function getEvidence(ideaId, member) {
  if (!member || member.demo) throw new RequestError('LOGIN_REQUIRED', 401);
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(ideaId)) throw new RequestError('IDEA_NOT_FOUND', 404);
  const row = await storage.first(`
    SELECT i.market, i.symbol, i.entry_price, i.stop_loss, i.target_price, p.evidence_json
    FROM community_weekly_2r_plans p JOIN community_trade_ideas i ON i.id=p.idea_id
    WHERE p.idea_id=? AND i.hidden=0 AND p.evidence_json IS NOT NULL
  `, ideaId);
  if (!row) throw new RequestError('EVIDENCE_UNAVAILABLE', 404);
  const asset = weekly2RAsset(row.market, row.symbol);
  if (!asset || !weekly2RSourceAllowed(row.market)) throw new RequestError('EVIDENCE_UNAVAILABLE', 404);
  const tier = canonicalTier(membershipFor(member), row.market);
  const cap = ENTITLEMENT_CAPS[tier].maxFullCards;
  const entitled = tier === 'PRO' || scanAssets(row.market, asset.sectionId === 'US_ETFS' ? 'etf' : 'default')
    .slice(0, cap).some(candidate => candidate.symbol === row.symbol);
  if (tier === 'GUEST' || !entitled) throw new RequestError('MEMBERSHIP_REQUIRED', 403);
  const evidence = JSON.parse(row.evidence_json);
  return {
    ...evidence,
    symbol: row.symbol,
    entryPrice: row.entry_price,
    stopLoss: row.stop_loss,
    targetPrice: row.target_price,
  };
}

export async function GET(request) {
  try {
    const member = await currentMember(request);
    const ip = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
    const limited = await rateLimit('weekly-2r', member?.id || ip, 60);
    if (limited) return limited;
    const id = new URL(request.url).searchParams.get('idea');
    if (id !== null) return Response.json(await getEvidence(id, member), { headers: privateHeaders });

    const now = Date.now();
    const [plans, accuracy, ownPlans] = await Promise.all([
      getWeekly2RLeaderboard(now),
      getWeekly2RAccuracy(now),
      member && !member.demo ? getWeekly2RLeaderboard(now, { authorId: member.id }) : [],
    ]);
    return Response.json({ plans, accuracy, ownPlans }, { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
