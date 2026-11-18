import { readJsonBody, rateLimit, requestErrorResponse } from '../security/request-guard.mjs';
import { getTradeIdeaDetail, listTradeIdeas, mutateTradeIdeas } from './ideas.mjs';

const privateHeaders = { 'Cache-Control': 'private, no-store' };

export function createCommunityIdeasHandlers({ currentMember, sameOrigin }) {
  return {
    async GET(request) {
      try {
        const actor = await currentMember(request);
        if (!actor) return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
        const limited = await rateLimit('community-ideas-read', actor.id, 90);
        if (limited) return limited;

        const q = new URL(request.url).searchParams;
        const ideaId = q.get('id');
        if (ideaId) {
          const detail = await getTradeIdeaDetail(actor, ideaId);
          return Response.json(detail, { headers: privateHeaders });
        }

        const data = await listTradeIdeas(actor, {
          roomId: q.get('roomId') || 'all',
          market: q.get('market') || 'all',
          symbol: q.get('symbol') || '',
          q: q.get('q') || '',
          sort: q.get('sort') || 'pinned',
          bookmarked: q.get('bookmarked') === '1',
          mine: q.get('mine') === '1',
          page: q.get('page') || 1,
        });
        return Response.json(data, { headers: privateHeaders });
      } catch (error) {
        return requestErrorResponse(error);
      }
    },

    async POST(request) {
      if (!sameOrigin(request)) {
        return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
      }
      try {
        const actor = await currentMember(request);
        if (!actor) return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
        if (actor.demo) return Response.json({ error: 'DEMO_READ_ONLY' }, { status: 403, headers: privateHeaders });

        const body = await readJsonBody(request, 12000);
        const limited = await rateLimit('community-ideas-write', actor.id, 30);
        if (limited) return limited;

        const result = await mutateTradeIdeas(actor, body);
        return Response.json(result, { headers: privateHeaders });
      } catch (error) {
        return requestErrorResponse(error);
      }
    },
  };
}
