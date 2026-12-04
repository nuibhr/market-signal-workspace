import AccessNotice from '../../components/account/access-notice.jsx';
import { notFound } from 'next/navigation';
import { currentMember } from '../../membership/server.mjs';
import { isAdmin } from '../../membership/store.mjs';
import CoachHub from '../../components/coach/coach-dashboard.jsx';
import CoachPageShell from '../../components/coach/coach-page-shell.jsx';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const metadata={title:'จัดการพอร์ตจำลองของโค้ช (สำหรับแอดมิน) | Nugaom AI Pick',robots:{index:false,follow:false}};
export default async function Page(){
  const member = await currentMember();
  if (!member) return <CoachPageShell management><AccessNotice kind="staff" feature="จัดการพอร์ตโค้ช" returnTo="/coaches" /></CoachPageShell>;
  if (!isAdmin(member)) notFound();
  return <CoachPageShell management><CoachHub mode="admin"/></CoachPageShell>;
}
