import AccessNotice from '../../components/account/access-notice.jsx';
import { notFound } from 'next/navigation';
import { currentMember } from '../../membership/server.mjs';
import { communityAccess } from '../../community/store.mjs';
import TeamDesk from '../../components/community/team-desk.jsx';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'กล่องงานทีม | Nugaom AI Pick', robots: { index: false, follow: false } };

export default async function Page() {
  const actor = await currentMember();
  if (!actor) return <main className="protected-page"><AccessNotice kind="staff" feature="กล่องงานทีม" returnTo="/team" /></main>;
  const access = await communityAccess(actor);
  if (!access.admin && !access.roles.length) notFound();
  return <TeamDesk />;
}
