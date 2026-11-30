import { storage } from '../storage/database.mjs';
import { getBrokerStaffRole, isAdmin } from '../membership/roles.mjs';
import { isDemoIdentity } from '../membership/demo-policy.mjs';

/**
 * Unified GM role resolver for Nugaom Trader Plaza.
 * Recognizes:
 * 1. Super Admin (ADMIN_LINE_IDS)
 * 2. Broker Partner Staff (Pi / Trinity / ASL teams)
 * 3. Active Affiliate Partners (affiliate_partners.status = 'active')
 * 4. Community Staff (community_staff table)
 *
 * Strictly least-privilege: Affiliate/Broker GMs can knock, claim, and answer
 * plaza floating chatrooms & chat in stalls, without gaining super-admin moderation.
 */
export async function resolveGmIdentity(member, env = process.env) {
  if (!member || !member.id || isDemoIdentity(member)) {
    return { isGm: false, kind: null, badge: null, label: null, affiliateCode: null, canModerate: false };
  }

  if (isAdmin(member, env)) {
    return {
      isGm: true,
      kind: 'super_admin',
      badge: 'GM หัวหน้าลาน',
      label: member.display_name ? `GM ${member.display_name}` : 'GM หนุ่ย',
      affiliateCode: null,
      canModerate: true,
    };
  }

  const brokerRole = getBrokerStaffRole(member, env);
  if (brokerRole && !brokerRole.isSuper) {
    return {
      isGm: true,
      kind: 'broker_staff',
      badge: `GM · ${brokerRole.brokerName}`,
      label: `GM ${member.display_name || brokerRole.brokerName}`,
      brokerId: brokerRole.brokerId,
      affiliateCode: null,
      canModerate: false,
    };
  }

  const [affiliate, staffRows] = await Promise.all([
    storage.first(
      "SELECT code, status FROM affiliate_partners WHERE member_id = ? AND status = 'active'",
      member.id
    ).catch(() => null),
    storage.all('SELECT role FROM community_staff WHERE member_id = ?', member.id).catch(() => []),
  ]);

  if (staffRows.length > 0) {
    return {
      isGm: true,
      kind: 'community_staff',
      badge: 'GM ทีมงาน',
      label: `GM ${member.display_name || 'ทีมงาน'}`,
      affiliateCode: affiliate?.code || null,
      canModerate: false,
    };
  }

  if (affiliate) {
    return {
      isGm: true,
      kind: 'affiliate_gm',
      badge: 'GM พาร์ทเนอร์',
      label: `GM ${member.display_name || affiliate.code}`,
      affiliateCode: affiliate.code,
      canModerate: false,
    };
  }

  return { isGm: false, kind: null, badge: null, label: null, affiliateCode: null, canModerate: false };
}

// Project public role markers for a whole page together; line IDs stay on the server.
export const plazaRoleColumns = `m.line_id,
  EXISTS(SELECT 1 FROM community_staff st WHERE st.member_id=m.id) AS has_staff,
  EXISTS(SELECT 1 FROM affiliate_partners ap WHERE ap.member_id=m.id AND ap.status='active') AS has_partner`;

export function plazaGmKind(memberId, row) {
  if (!row) return null;
  const member = { id: memberId, line_id: row.line_id };
  if (isDemoIdentity(member)) return null;
  const broker = getBrokerStaffRole(member);
  if (broker) return broker.isSuper ? 'super_admin' : 'broker_staff';
  if (row.has_staff) return 'community_staff';
  return row.has_partner ? 'affiliate_gm' : null;
}

export function isPlazaGm(memberId, row) {
  return Boolean(plazaGmKind(memberId, row));
}
