import { Suspense } from 'react';
import ResearchScannerPage from '../../components/research/research-scanner-page.jsx';

export const metadata = {
  title: 'Scan Research · IAA Consensus & บทวิเคราะห์โบรกเกอร์ | Nugaom AI Pick',
  description: 'ศูนย์รวม Settrade IAA Consensus บทวิเคราะห์โบรกเกอร์ และระบบวิเคราะห์หุ้นด้วย AI (Grok)',
};

export default function ResearchPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: '#020617', color: '#94a3b8', padding: '40px', textAlign: 'center' }}>กำลังโหลดหน้า Scan Research…</div>}>
      <ResearchScannerPage />
    </Suspense>
  );
}
