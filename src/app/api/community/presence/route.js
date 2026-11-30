import { recentBroadcasts } from '../../../../community/broadcasts.mjs';
import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { withBilling } from '../../../../billing/store.mjs';
import { membershipFor } from '../../../../membership/rights.mjs';
import { isAdmin } from '../../../../membership/store.mjs';
import { storage } from '../../../../storage/database.mjs';
import { listWalkers, pushPlazaShout, upsertWalker } from '../../../../community/presence.mjs';
import { resolveGmIdentity } from '../../../../community/gm.mjs';
import { levelFromDays } from '../../../../community/scan-level.mjs';
import { readAppearance } from '../../../../community/appearance.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_VISITOR = /^[a-zA-Z0-9_-]{8,48}$/;

export async function GET(request) {
  try {
    const q = new URL(request.url).searchParams;
    const exclude = q.get('self') || null;
    const presence = listWalkers({ excludeId: exclude });
    if (q.has('afterBroadcast')) {
      const seq = Number(q.get('afterBroadcast'));
      presence.broadcasts = await recentBroadcasts(Number.isSafeInteger(seq) && seq >= 0 ? seq : 0);
    }
    return Response.json(presence, { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  try {
    const member = await currentMember(request);
    const ip = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
    const rateKey = member?.id || `guest:${ip}`;
    const limited = await rateLimit('plaza-presence', rateKey, 180);
    if (limited) return limited;

    const body = await readJsonBody(request, 2048);
    let walkerId;
    let payload = {
      x: body?.x,
      y: body?.y,
      facing: body?.facing,
      pose: body?.pose,
      zone: body?.zone,
      emote: body?.emote,
      bubble: body?.bubble,
    };

    if (member) {
      walkerId = `m:${member.id}`;
      const [rawMember, profile] = await Promise.all([
        storage.first('SELECT * FROM members WHERE id=?', member.id),
        storage.first(
          `SELECT (SELECT appearance FROM community_avatars WHERE member_id=?) AS appearance,
                  (SELECT COUNT(*) FROM community_scan_days WHERE member_id=?) AS days`,
          member.id,
          member.id
        ),
      ]);
      const fullMember = rawMember ? await withBilling(rawMember) : member;
      const rights = membershipFor(fullMember);
      const gm = await resolveGmIdentity(fullMember);
      const isVip = gm.isGm || isAdmin(fullMember) || (rights.tier === 'subscriber' && (rights.planId === 'pro' || !rights.planId));
      const appearance = readAppearance(profile?.appearance, gm.kind);
      const lvl = levelFromDays(profile?.days || 0);
      payload = {
        ...payload,
        alias: appearance.alias || fullMember.display_name,
        isGm: gm.isGm,
        level: lvl.level,
        isVip,
        isGuest: false,
        appearance,
      };
    } else {
      const vid = String(body?.visitorId || '');
      if (!VALID_VISITOR.test(vid)) {
        return Response.json({ error: 'INVALID_VISITOR_ID' }, { status: 400, headers: privateHeaders });
      }
      walkerId = `g:${vid}`;
      payload = {
        ...payload,
        alias: typeof body?.alias === 'string' && body.alias.trim() ? body.alias.trim().slice(0, 20) : 'ผู้เยี่ยมชม',
        level: 1,
        isVip: false,
        isGuest: true,
        appearance: { ...readAppearance(body?.appearance), hat: 'none', hand: 'none' },
      };
    }

    const entry = upsertWalker(walkerId, payload);
    if (typeof body?.say === 'string' && body.say.trim()) {
      pushPlazaShout({
        senderId: walkerId,
        alias: entry?.alias || payload.alias,
        level: entry?.level || 1,
        isVip: entry?.isVip || false,
        text: body.say,
        x: entry?.x ?? 50,
        y: entry?.y ?? 70,
        kind: body?.sayKind === 'event' ? 'event' : 'say',
      });
    }
    return Response.json(listWalkers({ excludeId: walkerId }), { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
