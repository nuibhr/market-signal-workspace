import { rateLimit, readJsonBody, requestErrorResponse } from '../security/request-guard.mjs';
import {
  createTfexPlan,
  deleteTfexPlan,
  getTfexWorkspace,
  saveTfexRiskProfile,
  syncTfexPlansWithLivePrices,
  updateTfexPlan,
} from './store.mjs';
import { loadLiveTfexQuotes } from '../tfex-intelligence/live-feed.mjs';

const NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0' };

function canUseTfex(member, membershipFor, isAdmin) {
  if (!member) return { ok: false, status: 401, error: 'LOGIN_REQUIRED' };
  if (isAdmin(member)) return { ok: true };
  const rights = membershipFor(member);
  if (Array.isArray(rights?.markets) && rights.markets.includes('tfex')) return { ok: true };
  return { ok: false, status: 403, error: 'MEMBERSHIP_REQUIRED' };
}

export function createTfexJournalHandlers({ currentMember, sameOrigin, membershipFor, isAdmin }) {
  return {
    async GET(request) {
      try {
        const member = await currentMember(request);
        const access = canUseTfex(member, membershipFor, isAdmin);
        if (!access.ok) {
          return Response.json({ error: access.error }, { status: access.status, headers: NO_STORE });
        }
        const limited = await rateLimit('tfex-journal-read', member.id, 60);
        if (limited) return limited;
        const url = new URL(request.url);
        let syncResult = null;
        if (url.searchParams.get('sync') === '1') {
          try {
            const live = await loadLiveTfexQuotes({ force: false });
            const priceMap = {};
            for (const q of live?.quotes || []) {
              if (Number.isFinite(q?.price) && q.price > 0) {
                priceMap[q.symbol] = q.price;
                priceMap[q.root] = q.price;
              }
            }
            syncResult = await syncTfexPlansWithLivePrices(priceMap, { memberId: member.id });
          } catch {}
        }
        const workspace = await getTfexWorkspace(member.id);
        return Response.json({ ok: true, syncResult, ...workspace }, { headers: NO_STORE });
      } catch (error) {
        return requestErrorResponse(error);
      }
    },

    async POST(request) {
      if (!sameOrigin(request)) {
        return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
      }
      try {
        const member = await currentMember(request);
        const access = canUseTfex(member, membershipFor, isAdmin);
        if (!access.ok) {
          return Response.json({ error: access.error }, { status: access.status, headers: NO_STORE });
        }
        if (member.demo) {
          return Response.json({ error: 'DEMO_READ_ONLY' }, { status: 403, headers: NO_STORE });
        }
        const limited = await rateLimit('tfex-journal-write', member.id, 30);
        if (limited) return limited;

        const body = await readJsonBody(request, 16384);
        const action = body?.action;
        let result = null;
        if (action === 'create-plan') {
          result = await createTfexPlan(member.id, body);
        } else if (action === 'update-plan') {
          result = await updateTfexPlan(member.id, body.id, body);
        } else if (action === 'delete-plan') {
          result = await deleteTfexPlan(member.id, body.id);
        } else if (action === 'save-risk-profile') {
          result = await saveTfexRiskProfile(member.id, body);
        } else if (action === 'sync-live') {
          const live = await loadLiveTfexQuotes({ force: false }).catch(() => null);
          const priceMap = {};
          for (const q of live?.quotes || []) {
            if (Number.isFinite(q?.price) && q.price > 0) {
              priceMap[q.symbol] = q.price;
              priceMap[q.root] = q.price;
            }
          }
          result = await syncTfexPlansWithLivePrices(priceMap, { memberId: member.id });
        } else {
          return Response.json({ error: 'INVALID_ACTION' }, { status: 400, headers: NO_STORE });
        }

        const workspace = await getTfexWorkspace(member.id);
        return Response.json({ ok: true, result, ...workspace }, { headers: NO_STORE });
      } catch (error) {
        return requestErrorResponse(error);
      }
    },
  };
}
