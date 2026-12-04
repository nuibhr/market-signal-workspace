import { headers } from 'next/headers.js';
import { notFound } from 'next/navigation.js';
import { currentMember } from '../../membership/server.mjs';
import { isAdmin, getBrokerStaffRole } from '../../membership/store.mjs';
import { getAffiliateProfile } from '../../membership/affiliates.mjs';
import { membershipFor } from '../../membership/rights.mjs';
import { DEV_PROFILES, isLocalDevHeaders } from '../../membership/dev-mode-policy.mjs';
import DevPortal from '../../components/dev/dev-portal.jsx';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Local Developer Portal | Nugaom AI Pick',
  robots: { index: false, follow: false },
};

export default async function DevPage() {
  const headerStore = await headers();
  if (!isLocalDevHeaders(headerStore)) {
    notFound();
  }

  const member = await currentMember();
  let initialSession = null;
  if (member) {
    const brokerRole = getBrokerStaffRole(member);
    const affProfile = await getAffiliateProfile(member);
    const rights = membershipFor(member);
    const roleSummary = isAdmin(member)
      ? 'Super Admin (Owner)'
      : brokerRole
        ? brokerRole.brokerName
        : affProfile?.status === 'active'
          ? `Affiliate Partner (${affProfile.code})`
          : 'Customer Member';
    initialSession = {
      id: member.id,
      displayName: member.display_name,
      roleSummary,
      tier: rights.planName || rights.label || rights.tier,
      marketsCount: Array.isArray(rights.markets) ? rights.markets.length : 0,
    };
  }

  return <DevPortal initialSession={initialSession} profiles={DEV_PROFILES} />;
}
