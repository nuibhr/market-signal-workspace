import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { isAdmin } from '../../../../membership/store.mjs';
import { isLocalDevRequest } from '../../../../membership/dev-mode-policy.mjs';
import { readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';
import {
  deleteConsensusRecord,
  fetchExternalConsensus,
  importIaaRecords,
  ingestBrokerReport,
  listAdminResearch,
  reviewBrokerReport,
} from '../../../../research/consensus-store.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const member = await currentMember(request);
  if (!isAdmin(member)) {
    return Response.json({ error: 'FORBIDDEN' }, { status: 403, headers: privateHeaders });
  }
  const symbol = new URL(request.url).searchParams.get('symbol') || '';
  const data = await listAdminResearch({ symbol });
  return Response.json({ ok: true, ...data }, { headers: privateHeaders });
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  const member = await currentMember(request);
  if (!isAdmin(member)) {
    return Response.json({ error: 'FORBIDDEN' }, { status: 403, headers: privateHeaders });
  }

  let body;
  try {
    body = await readJsonBody(request, 250_000);
  } catch (err) {
    return requestErrorResponse(err);
  }

  try {
    const action = String(body?.action || '').trim();
    if (action === 'import-iaa') {
      const result = await importIaaRecords(body.payload ?? body.records ?? '', {
        sourceProvider: body.sourceProvider || 'iaa_export',
        rightsStatus: body.rightsStatus === 'UNCONFIRMED' ? 'UNCONFIRMED' : 'CONFIRMED',
        actorId: member.id,
      });
      return Response.json({ ok: true, ...result }, { headers: privateHeaders });
    }

    if (action === 'ingest-report') {
      const result = await ingestBrokerReport(body, { actorId: member.id });
      return Response.json({ ok: true, ...result }, { headers: privateHeaders });
    }

    if (action === 'review-report') {
      const result = await reviewBrokerReport(body.documentId, body.decision || 'approve', {
        targetPrice: body.targetPrice,
        recommendation: body.recommendation,
        evidenceQuote: body.evidenceQuote,
        evidencePage: body.evidencePage,
      });
      return Response.json({ ok: true, ...result }, { headers: privateHeaders });
    }

    if (action === 'fetch-dev-consensus') {
      const localDev = isLocalDevRequest(request);
      const result = await fetchExternalConsensus(body.symbol, { localDev });
      return Response.json({ ok: result.ok, ...result }, { status: result.ok ? 200 : 400, headers: privateHeaders });
    }

    if (action === 'delete-consensus') {
      if (!body.id) return Response.json({ error: 'ID_REQUIRED' }, { status: 400, headers: privateHeaders });
      await deleteConsensusRecord(body.id);
      return Response.json({ ok: true }, { headers: privateHeaders });
    }

    return Response.json({ error: 'INVALID_ACTION' }, { status: 400, headers: privateHeaders });
  } catch (err) {
    return Response.json({ error: err.message || 'RESEARCH_ACTION_FAILED' }, { status: 400, headers: privateHeaders });
  }
}
