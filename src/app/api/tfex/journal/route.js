import { currentMember, sameOrigin } from '../../../../membership/server.mjs';
import { membershipFor } from '../../../../membership/rights.mjs';
import { isAdmin } from '../../../../membership/store.mjs';
import { createTfexJournalHandlers } from '../../../../tfex/handlers.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const { GET, POST } = createTfexJournalHandlers({
  currentMember,
  sameOrigin,
  membershipFor,
  isAdmin,
});
