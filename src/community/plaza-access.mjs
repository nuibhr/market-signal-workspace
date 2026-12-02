import { withBilling } from '../billing/store.mjs';
import { membershipFor } from '../membership/rights.mjs';
import { isAdmin } from '../membership/store.mjs';
import { storage } from '../storage/database.mjs';
import { resolveGmIdentity } from './gm.mjs';

export async function resolveMemberContext(actor) {
  if (!actor) return null;
  const raw = await storage.first('SELECT * FROM members WHERE id=?', actor.id);
  if (!raw) return null;
  const member = await withBilling(raw);
  const rights = membershipFor(member);
  const admin = isAdmin(member);
  const roles = (await storage.all('SELECT role FROM community_staff WHERE member_id=?', member.id)).map(r => r.role);
  const gm = await resolveGmIdentity(member);
  const team = admin || roles.length > 0;
  const isVip = admin || team || gm.isGm || (rights.tier === 'subscriber' && (rights.planId === 'pro' || !rights.planId));
  const canInteract = admin || team || gm.isGm || Boolean(rights.capabilities.communityPosting);
  const canPost = canInteract && !member.demo;
  return { member, rights, admin, roles, team, gm, isVip, canInteract, canPost };
}
