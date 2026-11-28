'use client';

import styles from './plaza.module.css';

const stalls = {
  lounge: '☕', thai: '🌿', dr: '🧭', us: '🌎', tfex: '⚖️', forex: '🪙',
};

export default function Plaza({ rooms, onEnter }) {
  return (
    <section className={styles.plaza} aria-labelledby="plaza-title">
      <header>
        <h2 id="plaza-title">ลานนักเทรด</h2>
        <p>แวะที่ซุ้ม แล้วเลือกห้องที่อยากคุย</p>
      </header>
      <div className={styles.market}>
        {rooms.map(room => (
          <button key={room.id} className={styles.stall} onClick={() => onEnter(room.id)}>
            <span aria-hidden="true" className={styles.emblem}>{stalls[room.id] || '💬'}</span>
            <strong>{room.name}</strong>
            <span>{room.description}</span>
            {room.locked && <small>เปิดอ่าน · พักการส่ง</small>}
            {room.unread > 0 && <small>ยังไม่อ่าน {room.unread}</small>}
          </button>
        ))}
      </div>
      {rooms.length === 0 && <p>ยังไม่มีห้องเปิดในลาน</p>}
    </section>
  );
}
