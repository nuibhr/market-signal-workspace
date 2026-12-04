import AccessNotice from '../../components/account/access-notice.jsx';
import { currentMember } from '../../membership/server.mjs';
import CoachHub from '../../components/coach/coach-dashboard.jsx';
import CoachPageShell from '../../components/coach/coach-page-shell.jsx';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const metadata={title:'จัดการพอร์ตจำลองของโค้ช | Nugaom AI Pick',robots:{index:false,follow:false}};
export default async function Page(){
  if (!await currentMember()) return <CoachPageShell management><AccessNotice kind="line" feature="จัดการพอร์ตโค้ช" returnTo="/coach" /></CoachPageShell>;
  return <CoachPageShell management><CoachHub mode="own"/></CoachPageShell>;
}
