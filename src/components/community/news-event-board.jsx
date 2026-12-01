'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import styles from './plaza.module.css';

function buildSpeechScript(article) {
  const dirLabel = article.direction === 'pos' ? 'มุมมองบวก' : article.direction === 'neg' ? 'มุมมองลบ' : 'อัปเดตตลาด';
  const raw = `${dirLabel}จาก ${article.source} ครับ ${article.title} ${article.brief ? article.brief.slice(0, 220) : ''}`;
  return raw.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
}

export default function NewsEventBoard({ events = [], onOpenActivity, onShoutNews, onSpeechChange }) {
  const [marketTab, setMarketTab] = useState('thai');
  const [newsData, setNewsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [playingId, setPlayingId] = useState(null);
  const [audioLoadingId, setAudioLoadingId] = useState(null);
  const [audioError, setAudioError] = useState('');
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);

  useEffect(() => {
    onSpeechChange?.(playingId !== null);
  }, [onSpeechChange, playingId]);

  useEffect(() => {
    let alive = true;
    fetch('/api/news?alerts=1', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (alive) {
          setNewsData(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPlayingId(null);
    setAudioLoadingId(null);
  }

  async function playArticleAudio(article) {
    if (playingId === article.id) {
      stopAudio();
      return;
    }
    stopAudio();
    setAudioError('');
    setAudioLoadingId(article.id);
    try {
      const text = buildSpeechScript(article);
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, engine: 'auto' }),
      });
      if (!res.ok) {
        // Clean browser speechSynthesis fallback if server TTS is temporarily unavailable
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'th-TH';
          u.onend = u.onerror = () => setPlayingId(null);
          window.speechSynthesis.speak(u);
          setPlayingId(article.id);
          setAudioLoadingId(null);
          return;
        }
        throw new Error('TTS_UNAVAILABLE');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => setPlayingId(null);
      audio.onerror = () => {
        setPlayingId(null);
        setAudioError('เล่นเสียงไม่สำเร็จ ลองกดฟังอีกครั้ง');
      };
      await audio.play();
      setPlayingId(article.id);
    } catch {
      setAudioError('เบราว์เซอร์บล็อกเสียงอัตโนมัติ หรือระบบเสียงไม่พร้อมใช้งานชั่วคราว');
    } finally {
      setAudioLoadingId(null);
    }
  }

  const markets = Array.isArray(newsData?.markets) ? newsData.markets : [];
  const activeMarket = markets.find(m => m.id === marketTab) || markets[0];
  const articles = activeMarket?.articles || [];

  async function playBriefingAll() {
    if (playingId === '__briefing__') {
      stopAudio();
      return;
    }
    if (!articles.length) return;
    const summary = `สรุปข่าวสดประจำลานนักเทรดครับ ${articles
      .slice(0, 3)
      .map((a, idx) => `ข่าวที่ ${idx + 1} ${a.title}`)
      .join(' ... ')}`;
    await playArticleAudio({
      id: '__briefing__',
      title: summary,
      source: 'ห้องข่าวหนุ่มนักออม',
      brief: '',
      direction: 'ambiguous',
    });
  }

  return (
    <section id="plaza-news-events" className={styles.widgetsGrid} aria-label="ป้าย Event และข่าวสดพร้อมเสียง">
      {/* Left: Live Market News with AI Voice Reader */}
      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <div>
            <h3>📻 ข่าวสดตลาดหุ้นพร้อมเสียงอ่าน (AI Voice News)</h3>
            <p className={styles.sectionSub}>
              เชื่อมตรงกับฟีดข่าวสดของระบบ — กดฟังเสียงอ่านข่าวไปพร้อมเดินเล่นในลานได้เลย
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`${styles.pill} ${marketTab === 'thai' ? styles.pillActive : ''}`}
              onClick={() => setMarketTab('thai')}
            >
              🇹🇭 ข่าวหุ้นไทย
            </button>
            <button
              type="button"
              className={`${styles.pill} ${marketTab === 'us' ? styles.pillActive : ''}`}
              onClick={() => setMarketTab('us')}
            >
              🇺🇸 ข่าวหุ้นสหรัฐฯ
            </button>
            <button
              type="button"
              className={playingId === '__briefing__' ? styles.btnPrimary : styles.btnGhost}
              disabled={!articles.length || audioLoadingId === '__briefing__'}
              onClick={playBriefingAll}
            >
              {audioLoadingId === '__briefing__'
                ? '⏳ สร้างเสียง…'
                : playingId === '__briefing__'
                  ? '⏹️ หยุดฟังสรุป'
                  : '🔊 ฟังสรุป 3 ข่าวเด่น'}
            </button>
          </div>
        </div>

        {audioError && <div className={styles.errorBanner}>{audioError}</div>}

        {loading ? (
          <p className={styles.sectionSub}>กำลังโหลดข่าวสดจากตลาด…</p>
        ) : articles.length > 0 ? (
          <div style={{ display: 'grid', gap: 10 }}>
            {articles.slice(0, 4).map(article => {
              const isPlaying = playingId === article.id;
              const isLoading = audioLoadingId === article.id;
              const dirTone = article.direction === 'pos' ? '#34d399' : article.direction === 'neg' ? '#fb7185' : '#94a3b8';
              return (
                <article
                  key={article.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: isPlaying ? 'rgba(16, 185, 129, 0.14)' : 'rgba(15, 23, 42, 0.84)',
                    border: `1px solid ${isPlaying ? 'rgba(52, 211, 153, 0.5)' : 'rgba(148, 163, 184, 0.18)'}`,
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.5 }}>
                    <span style={{ color: dirTone, fontWeight: 700 }}>
                      {article.breaking ? '🚨 BREAKING · ' : ''}
                      {article.source}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={isPlaying ? styles.btnPrimary : styles.btnGhost}
                        style={{ padding: '4px 9px', fontSize: 11.5 }}
                        disabled={isLoading}
                        onClick={() => playArticleAudio(article)}
                      >
                        {isLoading ? '⏳…' : isPlaying ? '⏹️ หยุด' : '🔊 ฟังข่าว'}
                      </button>
                      <button
                        type="button"
                        className={styles.btnGhost}
                        style={{ padding: '4px 9px', fontSize: 11.5 }}
                        onClick={() => onShoutNews?.(article)}
                      >
                        💬 แชร์ขึ้นหัว
                      </button>
                    </div>
                  </div>
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: '#f8fafc', fontWeight: 700, fontSize: 14, lineHeight: 1.45, textDecoration: 'none' }}
                  >
                    {article.title} ↗
                  </a>
                  {article.brief && (
                    <p style={{ margin: 0, fontSize: 12.5, color: '#94a3b8', lineHeight: 1.55 }}>
                      {article.brief.slice(0, 170)}{article.brief.length > 170 ? '…' : ''}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <p className={styles.sectionSub}>
            ยังไม่มีข่าวใหม่ในรอบนี้ — เปิดดูปฏิทินข่าวเศรษฐกิจได้ที่ <Link href="/calendar" style={{ color: '#38bdf8' }}>/calendar ↗</Link>
          </p>
        )}
      </div>

      {/* Right: Event Billboard & Prestige Rank Guide */}
      <div style={{ display: 'grid', gap: 16 }}>
        <div className={styles.sectionCard}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, color: '#fef3c7' }}>🎪 ป้าย Event &amp; กิจกรรมชิงตรามงกุฎ</h3>
            <p className={styles.sectionSub}>เข้าร่วมกิจกรรมเพื่อสะสมเหรียญนักออม 🪙 และปลดล็อกตรา 💎 เพชร / 👑 มงกุฎทอง</p>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {events.map(ev => (
              <div
                key={ev.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, rgba(245, 194, 107, 0.12), rgba(15, 23, 42, 0.88))',
                  border: '1px solid rgba(245, 194, 107, 0.35)',
                  display: 'grid',
                  gap: 5,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14, color: '#fff7e6' }}>{ev.title}</strong>
                  {ev.coinReward > 0 && <span className={styles.optionBadge}>🪙 +{ev.coinReward} เหรียญ</span>}
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>{ev.summary}</p>
                {(ev.id === 'ev-pet-care' || ev.id === 'ev-2r-weekly') && <button type="button" className={styles.btnGhost} onClick={() => onOpenActivity('petcare')}>🐾 ไปมุมเลี้ยงน้อง →</button>}
                {ev.id === 'ev-vip-broker' && <Link href="/open-account" className={styles.btnGhost}>ไปเปิดพอร์ต →</Link>}
                {ev.id === 'ev-7day-streak' && <button type="button" className={styles.btnGhost} onClick={() => onOpenActivity('quests', 'daily_checkin')}>ไปเช็กอินรับเหรียญ →</button>}
                {ev.badgeReward && (
                  <small style={{ color: '#fde68a', fontWeight: 700 }}>รางวัลเกียรติยศ: {ev.badgeReward}</small>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className={styles.sectionCard}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>💎 ตราระดับเกียรติยศข้างหน้าชื่อ</h3>
            <p className={styles.sectionSub}>อัปเกรดอัตโนมัติตามผลงานจริง แผนเทรดถึงเป้า TP และกิจกรรม</p>
          </div>
          <div style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#cbd5e1' }}>
            <div>🌱 <b>นักฝึกหัด</b> — เริ่มต้นเข้าลาน</div>
            <div>🥉 <b>ทองแดง</b> — สะสมวันเข้าลาน/สแกน 3 วัน (Lv.2)</div>
            <div>🥈 <b>เงิน</b> — Lv.3 หรือแชร์แผนเทรดแรกสำเร็จ</div>
            <div>🥇 <b>ทอง</b> — แผนเทรดถึงเป้า TP ≥ 1 ครั้ง หรือ Lv.5</div>
            <div>💎 <b>เพชร</b> — แผนถึงเป้า TP ≥ 3 ครั้ง หรือ Lv.8 / PRO VIP</div>
            <div>👑 <b>มงกุฎทอง</b> — TP ≥ 5 ครั้ง, ผู้ชนะ Event, หรือทีม GM</div>
          </div>
        </div>
      </div>
    </section>
  );
}
