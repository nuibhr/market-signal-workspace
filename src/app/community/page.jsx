import { currentMember } from '../../membership/server.mjs';
import { getPlazaSnapshot } from '../../community/plaza.mjs';
import TraderPlaza from '../../components/community/trader-plaza.jsx';
import MarketQuay from '../../components/community/quay/market-quay.jsx';
import { quayLoadout } from '../../community/quay/loadout.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'NUGAOM WORLD · ท่าเรือนักลงทุนและลานน้ำพุ',
  description: 'เดินชมลานนักเทรด 2.5D แต่งตัวละครพร้อมสัตว์เลี้ยงคู่ใจ เช็กสัญญาณสแกนหุ้นไทย DR TFEX หุ้นสหรัฐฯ และทดลองใช้งานฟรี 7 วันผ่าน LINE',
};

export default async function Page({searchParams}) {
  const [query,member] = await Promise.all([searchParams,currentMember()]);
  if(query?.district==='fountain' || query?.coinTopup || query?.compose==='1') {
    return <TraderPlaza initialSnapshot={await getPlazaSnapshot(member)} initialPanel={query.panel} />;
  }
  return <MarketQuay snapshot={await quayLoadout(member)} />;
}
