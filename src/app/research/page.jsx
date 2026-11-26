import { Suspense } from 'react';
import ResearchScannerPage from '../../components/research/research-scanner-page.jsx';

export const metadata = {
  title: 'ห้อง Research อัตโนมัติ · เป้านักวิเคราะห์ ข่าว & AI ออนไลน์ | Nugaom AI Pick',
  description: 'ดึงเป้านักวิเคราะห์ ตัวเลขงบสำคัญ ข่าวล่าสุด และสรุปบทวิเคราะห์หุ้นด้วย AI ออนไลน์อัตโนมัติ ไม่ต้องแนบเอกสาร',
};

export default function ResearchPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: '#020617', color: '#94a3b8', padding: '40px', textAlign: 'center' }}>กำลังโหลดหน้า Scan Research…</div>}>
      <ResearchScannerPage />
    </Suspense>
  );
}
