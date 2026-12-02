import { Suspense } from 'react';
import ResearchStudioShell from '../../components/research-studio/research-studio-shell.jsx';

export const metadata = {
  title: 'NUGAOM Global Research Studio · วิเคราะห์หุ้น กราฟ งบ ประเมินมูลค่า และสร้าง Research Paper | Nugaom',
  description: 'NUGAOM Global Research Studio: ห้องทำงานวิเคราะห์หุ้นทั่วโลก กราฟเทคนิค งบการเงิน Valuation Studio แผนเทรด และ Research Paper Editor ใน Workspace เดียว',
};

export default function ResearchPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '100vh',
            background: '#070c14',
            color: '#9aa8bc',
            padding: '48px 20px',
            textAlign: 'center',
            fontFamily: 'var(--font-apple)',
          }}
        >
          กำลังโหลด NUGAOM Global Research Studio…
        </div>
      }
    >
      <ResearchStudioShell />
    </Suspense>
  );
}
