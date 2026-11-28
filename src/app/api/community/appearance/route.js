import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { communityAccess } from '../../../../community/store.mjs';
import { validAppearance } from '../../../../community/appearance.mjs';
import { storage } from '../../../../storage/database.mjs';
import { readJsonBody, rateLimit, requestErrorResponse } from '../../../../security/request-guard.mjs';

export async function PUT(request) {
  const json = (data, status = 200) => Response.json(data, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return json({}, 403);
  try {
    const member = await currentMember();
    if (!member) return json({}, 401);
    if (!(await communityAccess(member)).rooms) return json({}, 403);
    const limited = await rateLimit('community-appearance', member.id, 30);
    if (limited) return limited;
    const input = await readJsonBody(request, 1024);
    if (!validAppearance(input)) return json({ error: 'INVALID_APPEARANCE' }, 400);
    const { character, costume, pose, alias } = input;
    const appearance = { character, costume, pose, alias: alias.trim() };
    await storage.run(
      'INSERT INTO community_avatars(member_id, appearance, seen) VALUES(?,?,?) ON CONFLICT(member_id) DO UPDATE SET appearance=excluded.appearance, seen=excluded.seen',
      member.id, JSON.stringify(appearance), Date.now()
    );
    return json({ appearance });
  } catch (error) { return requestErrorResponse(error); }
}
