import { currentMember, sameOrigin } from '../../../../membership/server.mjs';
import { createIntelligenceHandlers } from '../../../../tfex-intelligence/handlers.mjs';
import { loadLiveTfexSnapshot } from '../../../../tfex-intelligence/live-feed.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const handlers = createIntelligenceHandlers({ currentMember, sameOrigin, liveFallback: loadLiveTfexSnapshot });
export const GET = handlers.GET;
export const POST = handlers.POST;
