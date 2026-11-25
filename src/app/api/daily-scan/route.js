import { marketHandler, rightsEvidence } from '../../../market-data/contracts/v1/runtime.mjs';
import { projectEnvelope } from '../../../market-data/contracts/v1/pipeline.mjs';
import { compatibility } from '../../../market-data/contracts/v1/adapters.mjs';
import { loadFullUniverseInputs } from '../../../market-data/contracts/v1/universe-scanner.mjs';
import { apiError, privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { currentMember, sameOrigin } from '../../../membership/server.mjs';
import { isAdmin } from '../../../membership/store.mjs';
import { readJsonBody, requestErrorResponse } from '../../../security/request-guard.mjs';
import { broadcastMarketScanPlaybook } from '../../../notifications/scan-playbook.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = marketHandler('thai', 'results');

const VIEW_BY_MARKET = { thai: 'thai', dr: 'radar', us: 'rows' };

export async function POST(request) {
  if (!sameOrigin(request)) return apiError('INVALID_ORIGIN');
  const member = await currentMember(request);
  if (!isAdmin(member)) return apiError('FORBIDDEN');

  let body;
  try {
    body = await readJsonBody(request, 8192);
  } catch (err) {
    return requestErrorResponse(err);
  }

  const reqMarkets = Array.isArray(body?.markets)
    ? body.markets
    : body?.market === 'all' || !body?.market
      ? ['thai', 'dr', 'us']
      : [body.market];
  const markets = reqMarkets.filter((m) => ['thai', 'dr', 'us'].includes(m));
  if (!markets.length) return apiError('INVALID_MARKET');

  const round = ['morning_0930', 'afternoon_1330', 'evening_1730'].includes(body?.round) ? body.round : 'morning_0930';
  const sendTelegram = body?.broadcastTelegram !== false;
  const force = body?.force === true;
  const now = Date.now();
  const evidence = rightsEvidence();

  const results = [];
  for (const m of markets) {
    const inputs = await loadFullUniverseInputs(m, { now, evidence, allowBackfill: false });
    const envelope = projectEnvelope(inputs, { market: m, tier: 'PRO', now, evidence });
    const compatPayload = compatibility(envelope, VIEW_BY_MARKET[m], { scanSummary: inputs?.scanSummary ?? null });
    const telegram = sendTelegram
      ? await broadcastMarketScanPlaybook(m, {
          round,
          compatPayload,
          force,
          actorId: member.id,
          now,
        })
      : { sent: false, reason: 'SKIPPED_BY_REQUEST' };

    results.push({
      market: m,
      scanSummary: inputs?.scanSummary ?? null,
      pickedSymbols: (compatPayload.rows || compatPayload.scoredDRs || []).map((r) => r.symbol),
      telegram,
    });
  }

  return Response.json({ ok: true, round, results }, { headers: privateHeaders });
}
