import { redirect } from 'next/navigation';
import { currentMember } from '../../membership/server.mjs';
import { communityAccess } from '../../community/store.mjs';
import { readAppearance } from '../../community/appearance.mjs';
import { storage } from '../../storage/database.mjs';
import CommunityShell from '../../components/community-shell.jsx';
import MemberHub from './member-hub.jsx';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Community | Nugaom AI Pick', robots: { index: false, follow: false } };

export default async function Page() {
  const member = await currentMember();
  if (!member) redirect('/account');
  const access = await communityAccess(member);
  const profile = access.rooms ? await storage.first(
    `SELECT (SELECT appearance FROM community_avatars WHERE member_id=?) AS appearance,
            (SELECT COUNT(*) FROM community_scan_days WHERE member_id=?) AS days`,
    member.id, member.id
  ) : null;
  return <CommunityShell><MemberHub appearance={readAppearance(profile?.appearance)} days={profile?.days ?? 0} /></CommunityShell>;
}
