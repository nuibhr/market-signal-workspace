'use client';
import {useRef} from 'react';
import {ChevronDown} from 'lucide-react';
import {NavEmblem} from './nav-emblems.jsx';
import styles from './command-dock.module.css';

export default function MobileDeskNav({views,primary,active,onNavigate,actions}) {
  const more = useRef(null);
  const secondary = views.filter(view => !Object.hasOwn(primary,view.id));
  function link(view,label) {
    return <a key={view.id} href={view.hash} aria-current={active===view.id?'location':undefined}
      onClick={event=>{
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        more.current.open = false;
        onNavigate(view.id);
      }}><NavEmblem kind={view.emblem} size={19}/><span>{label}</span></a>;
  }
  const selected = secondary.find(view=>view.id===active);
  return <nav className={styles.mobileTools} aria-label="เครื่องมือในตลาดนี้">
    <div className={styles.quickTools}>{Object.entries(primary).map(([id,label])=>link(views.find(view=>view.id===id),label))}</div>
    <details ref={more}>
      <summary>{selected?.label || 'เครื่องมืออื่น'}<ChevronDown size={16} aria-hidden="true"/></summary>
      <div className={styles.extraTools}>{secondary.map(view=>link(view,view.label))}{actions}</div>
    </details>
  </nav>;
}
