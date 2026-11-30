import { LockKeyhole } from 'lucide-react';
import { lineLoginHref, lineReturnPath } from '../../membership/return-path.mjs';
import styles from './access-notice.module.css';

const options = {
  line: {
    heading: 'เข้าสู่ระบบด้วย LINE',
    detail: 'บัญชีใหม่เริ่มทดลองใช้บนเว็บ 7 วันได้จากหน้าบัญชี โดยไม่ต้องเปิดพอร์ต',
    label: 'เข้าสู่ระบบ LINE',
  },
  member: {
    heading: 'ต้องใช้สิทธิ์สมาชิกที่ยังใช้งานอยู่',
    detail: 'เปิดหน้าบัญชีเพื่อตรวจช่วงทดลองหรือแพ็กเกจของคุณ',
    label: 'ตรวจสิทธิ์สมาชิก',
  },
  vip: {
    heading: 'ต้องใช้สิทธิ์ PRO VIP',
    detail: 'เลือกแพ็กเกจ PRO VIP หรือยืนยันพอร์ตพันธมิตรที่เข้าเงื่อนไข',
    label: 'ดูแพ็กเกจ PRO VIP',
  },
  restricted: {
    heading: 'หน้านี้สำหรับผู้ดูแลที่ได้รับสิทธิ์',
    detail: 'ตรวจสิทธิ์ของบัญชีได้ที่หน้าบัญชี',
    label: 'เปิดหน้าบัญชี',
  },
  staff: {
    heading: 'หน้านี้สำหรับทีมงานที่ได้รับสิทธิ์',
    detail: 'เข้าสู่ระบบด้วยบัญชี LINE ของทีมงาน',
    label: 'เข้าสู่ระบบ LINE',
  },
};

export default function AccessNotice({ kind = 'line', feature, detail, returnTo, loginHref, children }) {
  const option = options[kind];
  const target = lineReturnPath(returnTo);
  const accountHref = target ? `/account?from=${encodeURIComponent(target)}` : '/account';
  const primaryHref = kind === 'vip' ? `${accountHref}#membership-plans`
    : ['member', 'restricted'].includes(kind) ? accountHref : loginHref || lineLoginHref(target);
  return (
    <div className={styles.notice} role="status">
      <LockKeyhole size={19} aria-hidden="true" />
      <div className={styles.content}>
        <strong>{feature ? `${feature} · ${option.heading}` : option.heading}</strong>
        <p>{detail || option.detail}</p>
        <div className={styles.actions}>
          <a className={styles.action} href={primaryHref}>{option.label}</a>
          {kind === 'vip' && <a className={styles.secondary} href="/open-account">มีพอร์ตพันธมิตร / เปิดพอร์ตใหม่</a>}
          {children}
        </div>
      </div>
    </div>
  );
}
