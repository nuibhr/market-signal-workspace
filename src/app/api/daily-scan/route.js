import { createHash, timingSafeEqual } from 'node:crypto';
import { marketHandler, rightsEvidence } from '../../../market-data/contracts/v1/runtime.mjs';
import { projectEnvelope } from '../../../market-data/contracts/v1/pipeline.mjs';
import { compatibility } from '../../../market-data/contracts/v1/adapters.mjs';
import { loadFullUniverseInputs } from '../../../market-data/contracts/v1/universe-scanner.mjs';
import { apiError, privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { currentMember, sameOrigin } from '../../../membership/server.mjs';
import { isAdmin } from '../../../membership/store.mjs';
import { readJsonBody, requestErrorResponse } from '../../../security/request-guard.mjs';
import { broadcastMarketScanPlaybook, extractPlaybookPicks } from '../../../notifications/scan-playbook.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = marketHandler('thai', 'results');

const VIEW_BY_MARKET = { thai: 'thai', dr: 'radar', us: 'rows' };

function validCronBearer(request) {
  const expected = String(process.env.DAILY_SCAN_CRON_SECRET || process.env.AUTO_PICK_RUN_SECRET || '').trim();
  if (expected.length < 32) return false;
  const auth = request.headers.get('authorization') || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const a = createHash('sha256').update(m[1].trim()).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function defaultBangkokRound(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(now));
  const map = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  const mins = (map.hour || 0) * 60 + (map.minute || 0);
  if (mins >= 16 * 60) return 'evening_1730';
  if (mins >= 12 * 60 + 30) return 'afternoon_1330';
  return 'morning_0930';
}

export async function POST(request) {
  const isCron = validCronBearer(request);
  let actorId = 'system-cron';
  if (!isCron) {
    if (!sameOrigin(request)) return apiError('INVALID_ORIGIN');
    const member = await currentMember(request);
    if (!isAdmin(member)) return apiError('FORBIDDEN');
    actorId = member.id;
  }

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
  const markets = [...new Set(reqMarkets.filter(m => ['thai', 'dr', 'us'].includes(m)))];
  if (!markets.length) return apiError('INVALID_MARKET');

  const now = Date.now();
  const round = ['morning_0930', 'afternoon_1330', 'evening_1730'].includes(body?.round)
    ? body.round
    : defaultBangkokRound(now);
  const sendTelegram = body?.broadcastTelegram !== false;
  const force = body?.force === true;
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
          actorId,
          now,
          evidence,
        })
      : { sent: false, reason: 'SKIPPED_BY_REQUEST', picksCount: extractPlaybookPicks(m, compatPayload, 5, round).length };

    results.push({
      market: m,
      scanSummary: inputs?.scanSummary ?? null,
      pickedSymbols: (compatPayload.rows || compatPayload.scoredDRs || []).map((r) => r.symbol),
      telegram,
    });
  }

  return Response.json({ ok: true, round, results }, { headers: privateHeaders });
}
