import { currentMember, sameOrigin } from '../../../../membership/server.mjs';
import { createIntelligenceHandlers } from '../../../../tfex-intelligence/handlers.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const handlers = createIntelligenceHandlers({ currentMember, sameOrigin });
export const GET = handlers.GET;
export const POST = handlers.POST;
