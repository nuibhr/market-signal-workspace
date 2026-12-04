'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Moon, Sun } from 'lucide-react';
import styles from './community-showcase.module.css';

export default function CommunityShowcase() {
  const [day, setDay] = useState(false);
  const scene = useRef(null);

  function point(event) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = scene.current.getBoundingClientRect();
    scene.current.style.setProperty('--dx', String((event.clientX - box.left) / box.width - 0.5));
    scene.current.style.setProperty('--dy', String((event.clientY - box.top) / box.height - 0.5));
  }
  function reset() {
    scene.current.style.removeProperty('--dx');
    scene.current.style.removeProperty('--dy');
  }

  return (
    <section id="trader-plaza" aria-labelledby="plaza-showcase-title" className={styles.wrap}>
      <div className={styles.panel} ref={scene} onPointerMove={point} onPointerDown={point} onPointerLeave={reset}>
        <img
          className={styles.landscape}
          src={`/community/scenes/plaza-world-${day ? 'day' : 'night'}-v2.webp`}
          alt=""
          loading="eager"
          decoding="sync"
        />
        <div className={styles.shade} />
        <div className={styles.people} aria-hidden="true">
          <img className={styles.knight} src="/community/costumes/braid-knight-standing.webp" alt="" loading="eager" />
          <img className={styles.host} src="/community/costumes/npc-gm-nui.webp" alt="" loading="eager" />
          <img className={styles.pet} src="/community/pets/pet-bull.webp" alt="" loading="eager" />
        </div>
        <div className={styles.copy}>
          <h2 id="plaza-showcase-title">ลานนักเทรด<br /><span>Nugaom</span></h2>
          <p>เลือกตัวละครแล้วออกเดินเล่น เลี้ยงสัตว์คู่ใจ ฟังข่าวหุ้นเสียง AI และส่งคำถามถึง GM ในลานเดียว</p>
          <Link href="/community" className={styles.enter}>เข้าลานนักเทรด <ArrowUpRight size={20} /></Link>
          <Link href="/open-account" className={styles.vip}>ดูสิทธิ์รับชุดแม่ทัพทอง VIP ↗</Link>
        </div>
        <div className={styles.switcher} role="group" aria-label="แสงในตัวอย่างลาน">
          <button type="button" aria-pressed={day} onClick={() => setDay(true)}><Sun size={15} /> กลางวัน</button>
          <button type="button" aria-pressed={!day} onClick={() => setDay(false)}><Moon size={15} /> กลางคืน</button>
        </div>
      </div>
    </section>
  );
}
