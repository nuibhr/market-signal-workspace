import { currentMember } from '../../membership/server.mjs';
import { isAdmin } from '../../membership/roles.mjs';
import GmConsole from '../../components/community/gm/gm-console.jsx';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'NUGAOM GM Console',
  robots: { index: false, follow: false },
};

export default async function GmPage() {
  const member = await currentMember();
  if (!member || !isAdmin(member)) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b1620', color: '#e8f3f9', padding: 24, textAlign: 'center' }}>
        <div style={{ maxWidth: 420, padding: 24, borderRadius: 16, background: '#122431', border: '1px solid #2b4455', display: 'grid', gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>จำกัดสิทธิ์เฉพาะ GM</h1>
          <p style={{ margin: 0, color: '#a9c1cf', fontSize: 14 }}>
            หน้านี้สงวนไว้สำหรับทีม GM และผู้ดูแลระบบ NUGAOM เท่านั้น ผู้เล่นทั่วไปสามารถกลับเข้าสู่เมืองนักลงทุนได้ทันที
          </p>
          <a href="/community" style={{ display: 'inline-block', padding: '10px 16px', borderRadius: 10, background: '#7ee6d4', color: '#0d2429', fontWeight: 700, textDecoration: 'none' }}>
            กลับเข้าสู่ NUGAOM WORLD
          </a>
        </div>
      </main>
    );
  }
  return <GmConsole gmName={member.display_name || 'GM หนุ่ย'} />;
}
