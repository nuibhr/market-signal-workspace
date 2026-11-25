'use client';
import {pollAfterCompletion} from '../../monitor/poll.mjs';
import {useEffect,useState} from 'react';
import BacktestPerformanceHub from '../signals/backtest-performance-hub.jsx';
import styles from './dr-strategy.module.css';
export default function SignalWorkflow({market,onSelect,viewRequest,onSnapshot,trackRecord=null}) {
  const [health,setHealth]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    const read=()=>fetch('/api/health',{cache:'no-store',signal:controller.signal}).then(r=>r.ok?r.json():null).then(setHealth).catch(()=>{});
    const stop=pollAfterCompletion(read);return()=>{controller.abort();stop();};
  },[market]);
  return <section id="section-results" className={styles.workflowPanel} aria-label="ศูนย์ตรวจสอบ Backtest กฎ 2R และบันทึกผลงานเดินหน้า">
    <p role="status">{health?.dataMode==='daily-snapshot'?'ข้อมูลส่วนกลางสแกนรอบรายวัน (EOD) ใช้ผลชุดเดียวกันตลอดวัน · ตรวจสอบ Backtest จากแท่งปิดจริงและบันทึกเดินหน้าได้ที่นี่':`สถานะระบบสแกน: ${health?.scanner==='running'?'มี heartbeat ล่าสุด':health?'พร้อมตรวจข้อมูล EOD':'กำลังตรวจสถานะ'}`}</p>
    <BacktestPerformanceHub fixedMarket={market} initialTrackRecord={trackRecord} onSelect={onSelect} sectionId="section-signal-ledger" viewRequest={viewRequest} onSnapshot={onSnapshot}/>
  </section>;
}
