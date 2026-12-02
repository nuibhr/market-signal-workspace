import { currentMember } from '../../membership/server.mjs';
import { getPlazaSnapshot } from '../../community/plaza.mjs';
import TraderPlaza from '../../components/community/trader-plaza.jsx';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'NUGAOM WORLD 2.0 · ย่านลานน้ำพุ',
  description: 'เดินชมลานนักเทรด 2.5D แต่งตัวละครพร้อมสัตว์เลี้ยงคู่ใจ เช็กสัญญาณสแกนหุ้นไทย DR TFEX หุ้นสหรัฐฯ และทดลองใช้งานฟรี 7 วันผ่าน LINE',
};

export default async function Page() {
  const member = await currentMember();
  const initialSnapshot = await getPlazaSnapshot(member);
  return <TraderPlaza initialSnapshot={initialSnapshot} />;
}
