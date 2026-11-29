'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './plaza.module.css';

export const PLAZA_BGM_TRACKS = [
  { id: 'morning', label: '☀️ แสงเช้าลานนักออม', src: '/community/bgm/bgm-morning-plaza.mp3' },
  { id: 'moonlight', label: '🌙 ลานตลาดใต้แสงจันทร์', src: '/community/bgm/bgm-moonlight-plaza.mp3' },
  { id: 'zen', label: '🎋 ศาลาสงบสายปันผล', src: '/community/bgm/bgm-zen-pavilion.mp3' },
  { id: 'starlight', label: '✨ หอคอยนักวิเคราะห์', src: '/community/bgm/bgm-starlight-tower.mp3' },
];

const STORAGE_KEY = 'nugaom_plaza_bgm_v1';

export default function BgmPlayer({ timeOfDay = 'night' }) {
  const defaultIdx = timeOfDay === 'day' ? 0 : 1;
  const [trackIdx, setTrackIdx] = useState(defaultIdx);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.32);
  const audioRef = useRef(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && Number.isInteger(saved.trackIdx) && saved.trackIdx >= 0 && saved.trackIdx < PLAZA_BGM_TRACKS.length) {
        setTrackIdx(saved.trackIdx);
      }
      if (saved && typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) {
        setVolume(saved.volume);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ trackIdx, volume }));
    } catch {}
  }, [trackIdx, volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => setPlaying(false));
      }
    } else {
      audio.pause();
    }
  }, [playing, trackIdx]);

  const current = PLAZA_BGM_TRACKS[trackIdx] || PLAZA_BGM_TRACKS[0];

  const stepTrack = delta => {
    setTrackIdx(i => (i + delta + PLAZA_BGM_TRACKS.length) % PLAZA_BGM_TRACKS.length);
  };

  return (
    <div
      role="region"
      aria-label="เครื่องเล่นเพลง BGM ลานนักเทรด"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px',
        borderRadius: 999,
        background: playing ? 'rgba(245, 194, 107, 0.16)' : 'rgba(15, 23, 42, 0.85)',
        border: `1px solid ${playing ? 'rgba(245, 194, 107, 0.55)' : 'rgba(148, 163, 184, 0.28)'}`,
        fontSize: 12,
        color: '#f8fafc',
        flexWrap: 'wrap',
      }}
    >
      <audio ref={audioRef} src={current.src} loop preload="none" />
      <button
        type="button"
        className={playing ? styles.btnPrimary : styles.btnGhost}
        style={{ padding: '4px 10px', fontSize: 12, borderRadius: 999 }}
        onClick={() => setPlaying(p => !p)}
      >
        {playing ? '⏸️ พักเพลง' : '🎵 เปิดเพลงลาน'}
      </button>
      <button
        type="button"
        className={styles.btnGhost}
        style={{ padding: '3px 7px', fontSize: 11, borderRadius: 999 }}
        onClick={() => stepTrack(-1)}
        title="เพลงก่อนหน้า"
      >
        ◀
      </button>
      <select
        aria-label="เลือกเพลง BGM"
        value={trackIdx}
        onChange={e => setTrackIdx(Number(e.target.value))}
        style={{
          background: 'rgba(15, 23, 42, 0.9)',
          color: '#fde68a',
          border: '1px solid rgba(245, 194, 107, 0.3)',
          borderRadius: 8,
          padding: '3px 6px',
          fontSize: 11.5,
          maxWidth: 165,
        }}
      >
        {PLAZA_BGM_TRACKS.map((t, idx) => (
          <option key={t.id} value={idx}>{t.label}</option>
        ))}
      </select>
      <button
        type="button"
        className={styles.btnGhost}
        style={{ padding: '3px 7px', fontSize: 11, borderRadius: 999 }}
        onClick={() => stepTrack(1)}
        title="เพลงถัดไป"
      >
        ▶
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={volume}
        aria-label="ระดับเสียงเพลง BGM"
        onChange={e => setVolume(Number(e.target.value))}
        style={{ width: 54, accentColor: '#f5c26b', cursor: 'pointer' }}
      />
    </div>
  );
}
