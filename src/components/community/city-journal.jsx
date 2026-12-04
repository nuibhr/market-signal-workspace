'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, Compass, Footprints, Leaf, Shirt, X } from 'lucide-react';
import { cityChapters, cityDialogue, cityProgress, citySites, gardenerAt } from '../../community/world-city.mjs';
import styles from './city.module.css';

const art = '/community/world-2/';
const guestKey = 'nugaom.city.canal.guest.v1';

export function useCityJournal(viewer) {
  const local = !viewer.authenticated || viewer.cityReadOnly;
  const [localStep, setLocalStep] = useState(0);
  const [receipt, setReceipt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const step = local ? localStep : Math.max(receipt, cityProgress(viewer.ownedItems));
  useEffect(() => {
    if (!local) return;
    function restore() {
      try {
        const n = Number(localStorage.getItem(guestKey));
        if (Number.isInteger(n) && n >= 0 && n <= cityChapters.length) setLocalStep(n);
      } catch {}
    }
    restore();
    window.addEventListener('storage', restore);
    return () => window.removeEventListener('storage', restore);
  }, [local]);

  async function discover(site, confirmVisit) {
    const chapter = cityChapters[step];
    if (pending.current || !chapter || chapter.site !== site) return;
    setError('');
    pending.current = true;
    setBusy(true);
    try {
      if (local) {
        setLocalStep(step + 1);
        try { localStorage.setItem(guestKey, String(step + 1)); } catch {}
      } else {
        if (!await confirmVisit()) throw Error('VISIT_SITE_FIRST');
        const response = await fetch('/api/community/economy', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'city_discover', stamp: chapter.stamp }),
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error);
        setReceipt(result.step);
      }
    } catch (cause) {
      setError(cause.message === 'VISIT_SITE_FIRST' ? 'เดินเข้าใกล้จุดสำรวจแล้วลองอีกครั้ง'
        : 'ยังบันทึกหน้าสมุดไม่ได้ ลองอีกครั้งได้ที่นี่');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { step, local, busy, error, discover, clearError: () => setError('') };
}

export function CityWelcome({ step, guest, onJournal, onWardrobe, onCareer }) {
  return <section className={styles.welcome} aria-labelledby="city-title">
    <div className={styles.welcomeArt} aria-hidden="true" />
    <div className={styles.welcomeCopy}>
      <span className={styles.imprint}>NUGAOM WORLD <span>2.0</span></span>
      <h1 id="city-title">ย่านลานน้ำพุ</h1>
      <p>{['ป้าบัวกำลังตามหาเมล็ดจำปาที่หายไปริมลาน', 'ใต้ต้นจำปามีม้านั่งที่สลักรูปใบไม้ ลองสำรวจดูสิ', 'ป้าบัวรอฟังข่าวของซองเมล็ดที่เรือนเพาะเมล็ด', 'เมล็ดจำปาของคุณเริ่มออกรากที่เรือนเพาะเมล็ด'][step]}</p>
      <div className={styles.actions}>
        <button className={styles.gold} onClick={onJournal}><BookOpen size={17} />{step === 0 ? 'เปิดสมุดสำรวจ' : 'สมุดสำรวจของฉัน'}</button>
        <button className={styles.glass} onClick={onCareer}>คลาสและคู่หู</button>
        <button className={styles.glass} onClick={onWardrobe}><Shirt size={17} />{guest ? 'ลองแต่งตัวละครฟรี' : 'แต่งตัวละคร'}</button>
      </div>
    </div>
  </section>;
}

export function CityScenery({ onVisit, ambient, night, zoom }) {
  const [gardener, setGardener] = useState(() => gardenerAt(0, night));
  useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      if (document.hidden) return;
      const next = gardenerAt(Date.now(), night);
      setGardener(next);
      timer = setTimeout(update, next.nextMs + 10);
    }
    update();
    document.addEventListener('visibilitychange', update);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', update); };
  }, [night]);
  return <div className={styles.scenery} data-night={night} data-ambient={ambient}
    style={{ '--world-hit': (44 / zoom) + 'px' }}>
    <span className={styles.ripple} aria-hidden="true" />
    {Object.entries(citySites).map(([id, site]) => <button key={id} type="button" className={styles.site}
      data-site={id} data-interactive="1" aria-label={site.label} title={site.label}
      onClick={() => onVisit(id)} style={{ left: (id === 'gardener' ? gardener.x : site.x) + '%', top: (id === 'gardener' ? gardener.y : site.y) + '%', zIndex: Math.round(site.y) }}>
      <img src={art + site.asset + '.webp'} alt="" draggable="false" />
      {id === 'gardener' && <span className={styles.npcTag}>ป้าบัว <span>· {gardener.activity}</span></span>}
    </button>)}
  </div>;
}

export function CityJournal({ panel, journal, night, walking, onClose, onVisit, onRest, onWave, onConfirmVisit }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (panel && !dialog.current.open) dialog.current.showModal();
    if (!panel && dialog.current.open) dialog.current.close();
  }, [panel]);
  const site = citySites[panel];
  const { step, busy, error, local } = journal;
  const chapter = cityChapters[step];
  const canDiscover = site && chapter?.site === panel;
  const completed = step === cityChapters.length;
  const cover = site?.asset || (completed ? 'seed-envelope' : 'greenhouse');

  return <dialog ref={dialog} className={styles.journal} aria-labelledby="journal-title"
    onCancel={onClose} onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    {panel && <div className={styles.paper}>
      <header className={styles.paperHead}>
        <span><BookOpen size={17} /> สมุดสำรวจลานน้ำพุ</span>
        <button aria-label="ปิดสมุดสำรวจ" onClick={onClose}><X size={20} /></button>
      </header>
      <div className={styles.plate}>
        <span className={styles.chapterLabel}>บันทึกของคนสวน</span>
        <h2 id="journal-title">{site ? site.label : 'เมล็ดจำปาที่หายไป'}</h2>
        <img src={art + cover + '.webp'} alt="" />
      </div>
      <div className={styles.paperText} aria-live="polite">
        {site ? <p className={styles.dialogue}>{cityDialogue(panel, step, night)}</p> :
          <ol className={styles.trail}>{cityChapters.map((c,i) => <li key={c.stamp} data-state={i < step ? 'done' : i === step ? 'current' : 'later'}>
            <span>{i < step ? <Check size={14} /> : i + 1}</span>{c.title}</li>)}</ol>}
        {completed && <div className={styles.keepsake}><img src={art + 'seed-envelope.webp'} alt="" />
          <div><strong>ซองเมล็ดตราใบจำปา</strong><small>{local ? 'ของที่ระลึกในเครื่องนี้' : 'ของที่ระลึกในคลังของคุณ'}</small></div></div>}
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <div className={styles.paperActions}>
          {canDiscover ? <button className={styles.inkButton} disabled={busy || walking}
            onClick={() => journal.discover(panel, onConfirmVisit)}>
            <Leaf size={17} />{busy ? 'กำลังบันทึก…' : walking ? 'กำลังเดินไปถึง…' : chapter.action}</button> :
            chapter && <button className={styles.inkButton} onClick={() => onVisit(chapter.site)}>
              <Footprints size={17} />ไปที่{citySites[chapter.site].label}<ArrowRight size={15} /></button>}
          {panel === 'bench' && <>
            <button className={styles.lineButton} onClick={() => onRest('seated')}>นั่งที่ม้านั่ง</button>
            <button className={styles.lineButton} onClick={() => onRest('sleeping')}>นอนพัก</button></>}
          {panel === 'gardener' && <button className={styles.lineButton} onClick={onWave}>โบกมือทักทาย</button>}
          {completed && !site && <button className={styles.inkButton} onClick={() => onVisit('nursery')}><Compass size={17} />ชมเรือนเพาะเมล็ด</button>}
        </div>
      </div>
      <footer className={styles.paperFoot}><span>{local ? 'บันทึกบนเบราว์เซอร์นี้' : 'สมุดประจำบัญชี'}</span><strong>ค้นพบ {step} / {cityChapters.length}</strong></footer>
    </div>}
  </dialog>;
}
