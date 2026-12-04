import styles from '../../components/tfex-intelligence/intelligence.module.css';

export default function LoadingTfex() {
  return <div className={styles.routeLoading} role="status" aria-live="polite"><span>กำลังเปิดพื้นที่ TFEX…</span><div className={styles.skeleton}/></div>;
}
