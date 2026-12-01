'use client';

import { useEffect, useRef, useState } from 'react';
import { createPlazaMusic, nextShuffleTrack, PLAZA_TRACKS, startShuffleRound } from '../../community/bgm.mjs';
import { createSilentKeepAliveAudio, updateMediaSession } from '../../monitor/pwa.mjs';
import { useMonitor } from '../monitor/monitor-provider.jsx';
import styles from './plaza.module.css';

const STORAGE_KEY = 'nugaom_plaza_bgm_v1';

export default function BgmPlayer({ newsSpeaking = false }) {
  const [trackIdx, setTrackIdx] = useState(0);
  const [status, setStatus] = useState('paused');
  const [mode, setMode] = useState('single');
  const roundRef = useRef([]);
  const [volume, setVolume] = useState(0.32);
  const [restored, setRestored] = useState(false);
  const musicRef = useRef(null);
  const keepAliveRef = useRef(null);
  const monitor = useMonitor();
  const announcement = newsSpeaking || monitor?.audio === 'starting' || monitor?.audio === 'speaking';
  const musicVolume = announcement ? volume * 0.22 : volume;
  const playing = status === 'playing' || status === 'loading';

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      const savedIndex = PLAZA_TRACKS.findIndex(track => track.id === saved?.trackId);
      const index = savedIndex < 0 ? 0 : savedIndex;
      setTrackIdx(index);
      if (saved?.mode === 'shuffle') setMode('shuffle');
      roundRef.current = startShuffleRound(index);
      if (saved && typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) {
        setVolume(saved.volume);
      }
    } catch {}
    setRestored(true);
    keepAliveRef.current = createSilentKeepAliveAudio(window);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && musicRef.current) {
        musicRef.current.resume?.().catch?.(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      keepAliveRef.current?.dispose();
      keepAliveRef.current = null;
      musicRef.current?.close().catch(() => {});
      musicRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ trackId: PLAZA_TRACKS[trackIdx].id, mode, volume }));
    } catch {}
  }, [restored, trackIdx, mode, volume]);

  useEffect(() => {
    musicRef.current?.setVolume(musicVolume);
  }, [musicVolume]);

  useEffect(() => {
    if (!playing) {
      keepAliveRef.current?.stop();
      return;
    }
    keepAliveRef.current?.start();
    updateMediaSession(window, {
      title: PLAZA_TRACKS[trackIdx]?.title || 'Nugaom Plaza BGM',
      artist: 'Nugaom Plaza BGM',
      album: 'ลานนักเทรด',
      playing: true,
      onPlay: () => { void playTrack(trackIdx); },
      onPause: () => {
        musicRef.current?.pause();
        setStatus('paused');
      },
      onPrevious: () => stepTrack(-1),
      onNext: () => stepTrack(1),
    });
  }, [playing, trackIdx]);

  async function playTrack(index) {
    setStatus('loading');
    try {
      if (!musicRef.current) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        musicRef.current = createPlazaMusic(new AudioContext());
        musicRef.current.setVolume(musicVolume);
        musicRef.current.setLoop(mode === 'single');
      }
      const track = PLAZA_TRACKS[index];
      const played = await musicRef.current.play(`/community/bgm/${track.id}.mp3`, undefined, 0, () => {
        const next = nextShuffleTrack(index, roundRef.current);
        setTrackIdx(next);
        void playTrack(next);
      });
      if (played) setStatus('playing');
    } catch {
      setStatus('error');
    }
  }

  function selectTrack(index) {
    if (index === trackIdx) return;
    roundRef.current = startShuffleRound(index);
    setTrackIdx(index);
    if (playing) void playTrack(index);
    else setStatus('paused');
  }

  function changeMode(value) {
    setMode(value);
    roundRef.current = startShuffleRound(trackIdx);
    musicRef.current?.setLoop(value === 'single');
  }

  function toggleMusic() {
    if (playing) {
      musicRef.current.pause();
      setStatus('paused');
    } else {
      void playTrack(trackIdx);
    }
  }

  const stepTrack = delta => {
    const total = PLAZA_TRACKS.length;
    selectTrack((trackIdx + delta + total) % total);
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
      <button
        type="button"
        className={playing ? styles.btnPrimary : styles.btnGhost}
        style={{ padding: '4px 10px', fontSize: 12, borderRadius: 999 }}
        aria-pressed={playing}
        onClick={toggleMusic}
      >
        {status === 'loading' ? 'กำลังโหลดเพลง…' : playing ? '⏸️ พักเพลง' : '🎵 เปิดเพลงลาน'}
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
        onChange={e => selectTrack(Number(e.target.value))}
        style={{
          background: 'rgba(15, 23, 42, 0.9)',
          color: '#fde68a',
          border: '1px solid rgba(245, 194, 107, 0.3)',
          borderRadius: 8,
          padding: '3px 6px',
          fontSize: 11.5,
          maxWidth: '100%',
        }}
      >
        {PLAZA_TRACKS.map((t, idx) => (
          <option key={t.id} value={idx}>{t.title}</option>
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
      <select
        aria-label="โหมดเล่นเพลง"
        value={mode}
        onChange={e => changeMode(e.target.value)}
        style={{ background: '#0f172a', color: '#fde68a', borderRadius: 8, padding: '3px 6px' }}
      >
        <option value="single">วนเพลงเดียว</option>
        <option value="shuffle">สุ่มต่อเนื่อง</option>
      </select>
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
      {status === 'error' && <span role="status">เล่นเพลงไม่ได้ ลองกดเปิดเพลงอีกครั้ง</span>}
    </div>
  );
}
