'use client';
import {useState} from 'react';
import IdeasBoard from './ideas-board.jsx';
import RoomDrawer from './room-drawer.jsx';
import styles from './plaza.module.css';

export default function CommunityServices({snapshot}){
  const [room,setRoom]=useState(null),[notice,setNotice]=useState('');
  return <main className={styles.page}>
    <header className={styles.topbar}><h1>บริการชุมชน NUGAOM</h1><div className={styles.topActions}>
      <a className={styles.btnGhost} href="/community">กลับเข้าเมือง</a><a className={styles.btnGhost} href="/thai">สแกนหุ้นไทย</a>
    </div></header>
    <section className={styles.stallsGrid} aria-label="ห้องสนทนา">
      {snapshot.stalls.filter(stall=>stall.kind!=='news_event').map(stall=><button key={stall.id} className={styles.btnGhost} onClick={()=>setRoom(stall)}>{stall.name}</button>)}
    </section>
    {notice&&<p role="status">{notice}</p>}
    <div id="plaza-ideas-board"><IdeasBoard viewer={snapshot.viewer} guestIdeas={snapshot.ideasPreview} onNotice={setNotice}/></div>
    {room&&<RoomDrawer stall={room} viewer={snapshot.viewer} onClose={()=>setRoom(null)}/>}
  </main>;
}
