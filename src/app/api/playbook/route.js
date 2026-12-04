import { currentMember, privateHeaders } from '../../../membership/server.mjs';
import { membershipFor } from '../../../membership/rights.mjs';
import { playbookPickLimit } from '../../../playbook/access.mjs';
import { playbookQuery } from '../../../playbook/links.mjs';
import { playbookFeed, playbookScorecard } from '../../../playbook/store.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const query = playbookQuery(params.get('market'), params.get('post'));
  if (!query) return Response.json({ code: 'INVALID_PLAYBOOK' }, { status: 400, headers: privateHeaders });
  const rights = membershipFor(await currentMember(request));
  const limit = playbookPickLimit(rights, query.market);
  if (!limit) return Response.json({ code: 'MEMBERSHIP_REQUIRED' }, { status: 403, headers: privateHeaders });
  const [posts, scorecard] = await Promise.all([
    playbookFeed({ ...query, limit }),
    playbookScorecard({ market: query.market }),
  ]);
  return Response.json({ posts, scorecard }, { headers: privateHeaders });
}
