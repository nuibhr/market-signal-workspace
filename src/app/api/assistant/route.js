import { rateLimit, readJsonBody, requestErrorResponse, RequestError } from '../../../security/request-guard.mjs';
import { ALL_ASSETS } from '../../../markets/catalog.mjs';
import { resolveCatalogOrDynamicAsset } from '../../../market-data/stock-doctor.mjs';
import { researchWithBigdata } from '../../../analysis/bigdata-research.mjs';
import { researchWithGrok, resolveGrokProvider } from '../../../analysis/grok-client.mjs';
import { isLocalOllamaAvailable, researchWithLocalOllama } from '../../../analysis/local-assistant.mjs';
import { isLocalDevRequest } from '../../../membership/dev-mode-policy.mjs';
import { currentAccount, currentMember, privateHeaders, sameOrigin } from '../../../membership/server.mjs';
import { aiConversation, aiHistory, aiQuota, completeAiQuestion, latestAiConversation, releaseAiQuestion, reserveAiQuestion } from '../../../membership/store.mjs';
import { membershipFor } from '../../../membership/rights.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

export async function GET(request) {
  const member = await currentMember(request);
  const state = await currentAccount(member);
  const conversationId = (await latestAiConversation(member));
  const grok = resolveGrokProvider();
  const hasBigdata = Boolean(process.env.BIGDATA_API_KEY?.trim());
  let aiConfigured = Boolean(grok || hasBigdata);
  let aiMode = grok ? grok.id : hasBigdata ? 'bigdata' : null;
  if (!aiConfigured && request && isLocalDevRequest(request)) {
    const ollamaUp = await isLocalOllamaAvailable();
    if (ollamaUp) {
      aiConfigured = true;
      aiMode = 'local-ollama';
    }
  }
  return Response.json({ ...state, aiConfigured, aiMode, conversationId, history: (await aiHistory(member, conversationId)) }, { headers: privateHeaders });
}

export async function POST(request) {
  if (!sameOrigin(request)) return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  if (Number(request.headers.get('content-length') ?? 0) > 2500) return Response.json({ error: 'PAYLOAD_TOO_LARGE' }, { status: 413, headers: privateHeaders });
  const member = await currentMember();
  if (!member) return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
  if (!membershipFor(member).capabilities.aiQuestions) return Response.json({ error: 'MEMBERSHIP_REQUIRED', quota: (await aiQuota(member)) }, { status: 403, headers: privateHeaders });

  const grok = resolveGrokProvider();
  const hasBigdata = Boolean(process.env.BIGDATA_API_KEY?.trim());
  const localDev = isLocalDevRequest(request);
  const allowLocalOllama = !grok && !hasBigdata && localDev;
  if (!grok && !hasBigdata && !allowLocalOllama) {
    return Response.json({ error: 'BIGDATA_NOT_CONFIGURED', quota: (await aiQuota(member)) }, { status: 503, headers: privateHeaders });
  }

  const limited = (await rateLimit('assistant', member.id, 8)); if (limited) return limited;
  let input;
  try { input = await readJsonBody(request, 2500); } catch (error) { return requestErrorResponse(error); }
  const question = typeof input?.question === 'string' ? input.question.trim() : '';
  const requestId = typeof input?.requestId === 'string' ? input.requestId : '';
  const conversationId = typeof input?.conversationId === 'string' ? input.conversationId : '';
  const rawSelected = typeof input?.selectedSymbol === 'string' ? input.selectedSymbol.trim().toUpperCase() : '';
  const selectedSymbol = rawSelected && (ALL_ASSETS.some(item => item.symbol === rawSelected) || Boolean(resolveCatalogOrDynamicAsset(rawSelected)))
    ? rawSelected.replace(/\.BK$/i, '')
    : null;
  if (question.length < 3 || question.length > 700 || !/^[a-f0-9-]{36}$/i.test(requestId) || !/^[a-f0-9-]{36}$/i.test(conversationId)) {
    return Response.json({ error: 'INVALID_QUESTION' }, { status: 400, headers: privateHeaders });
  }
  let conversation;
  try { conversation = (await aiConversation(member, conversationId)); }
  catch { return Response.json({ error: 'INVALID_CONVERSATION_ID' }, { status: 400, headers: privateHeaders }); }
  let reservation;
  try { reservation = (await reserveAiQuestion(member, requestId, question, conversationId)); }
  catch (error) {
    const code = ['INSUFFICIENT_AI_CREDITS', 'QUESTION_IN_PROGRESS','AI_QUOTA_EXHAUSTED'].includes(error.message) ? error.message : 'INVALID_REQUEST';
    return Response.json({ error: code, quota: (await aiQuota(member)) }, { status: code === 'AI_QUOTA_EXHAUSTED' ? 429 : code === 'INSUFFICIENT_AI_CREDITS' ? 402 : code === 'QUESTION_IN_PROGRESS' ? 409 : 400, headers: privateHeaders });
  }
  if (reservation.kind === 'cached') return Response.json({ ...reservation.response, quota: reservation.quota }, { headers: privateHeaders });
  if (reservation.kind === 'pending') return Response.json({ error: 'QUESTION_IN_PROGRESS', quota: reservation.quota }, { status: 409, headers: privateHeaders });
  try {
    const history = (await aiHistory(member, conversationId).catch(() => []));
    const result = grok
      ? await researchWithGrok(question, selectedSymbol, { includeLocalDev: localDev, history })
      : hasBigdata
        ? await researchWithBigdata(question, selectedSymbol, conversation)
        : await researchWithLocalOllama(question, selectedSymbol, { history });
    const { chatId, checkpointId, ...publicResult } = result;
    const payload = { status: 'available', ...publicResult, chargeType: reservation.chargeType };
    const quota = (await completeAiQuestion(member, requestId, payload, { id: conversationId, chatId, checkpointId }, reservation.reservationToken));
    return Response.json({ ...payload, quota }, { headers: privateHeaders });
  } catch (error) {
    const quota = (await releaseAiQuestion(member, requestId, reservation.reservationToken));
    const known = new Set([
      'BIGDATA_AUTH_FAILED', 'BIGDATA_RATE_LIMIT', 'BIGDATA_EMPTY_RESPONSE', 'BIGDATA_INCOMPLETE_RESPONSE',
      'BIGDATA_UNGROUNDED', 'BIGDATA_RESPONSE_TOO_LONG', 'OLLAMA_NOT_RUNNING',
      'GROK_AUTH_FAILED', 'GROK_RATE_LIMIT', 'GROK_EMPTY_RESPONSE', 'GROK_TIMEOUT', 'GROK_UNAVAILABLE', 'GROK_NOT_CONFIGURED',
    ]);
    const code = known.has(error?.message) ? error.message : error?.name === 'TimeoutError' ? 'BIGDATA_TIMEOUT' : 'BIGDATA_UNAVAILABLE';
    return Response.json({ error: code, quota }, { status: 503, headers: privateHeaders });
  }
}
