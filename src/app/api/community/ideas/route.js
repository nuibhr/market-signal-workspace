import { currentMember, sameOrigin } from '../../../../membership/server.mjs';
import { createCommunityIdeasHandlers } from '../../../../community/ideas-handlers.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const { GET, POST } = createCommunityIdeasHandlers({ currentMember, sameOrigin });
