'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import MarketNavigation from '../layout/market-navigation.jsx';
import SmartBackLink from '../layout/smart-back-link.jsx';
import { characters, costumes, petSpritePath, pets, spritePath } from '../../community/appearance.mjs';
import WardrobeModal, { PLAZA_DRAFT_KEY } from './wardrobe-modal.jsx';
import ShareCardModal from './share-card-modal.jsx';
import RoomDrawer from './room-drawer.jsx';
import IdeasBoard from './ideas-board.jsx';
import RoRoomModal from './ro-room-modal.jsx';
import styles from './plaza.module.css';

const WORLD_W = 2000;
const WORLD_H = 1500;

const EMOTES = [
  { id: 'bull', label: '🐂 กระทิงมา!' },
  { id: 'bear', label: '🐻 ระวังย่อ' },
  { id: 'tp', label: '🎯 ถึงเป้า TP!' },
  { id: 'fire', label: '🔥 เจอหุ้นสวย' },
  { id: 'coffee', label: '☕ นั่งเฝ้าจอ' },
  { id: 'wave', label: '👋 ทักทาย' },
];

const EMOTE_TEXT = Object.fromEntries(EMOTES.map(e => [e.id, e.label]));

const CROWD_NAMES = [
  'เสือกราฟ', 'หมูสายออม', 'ป้าแดงปันผล', 'ลุงชัยSET', 'น้องมายด์DR', 'ต้นTFEX', 'เบิร์ดWallSt',
  'ฟ้าสแกน', 'โก๋ทองคำ', 'นัทStage2', 'แอนถือยาว', 'บอส2R', 'จิมมี่S50', 'มิ้นท์ETF', 'เป้ปันผล',
];
const CROWD_BUBBLES = [
  'วันนี้สแกนเจอหุ้นสวยหลายตัวเลย!', 'รอดูแนวรับ SET เช้านี้ครับ', 'DR80 ราคาน่าสนใจนะ',
  'ตั้ง SL ทุกไม้ สบายใจสุด', 'เพิ่งเก็บปันผลเข้าพอร์ต ✨', 'ใครเล็ง TFEX บ่ายนี้บ้าง?',
];

function generateCrowdSimulation(count = 94) {
  const list = [];
  const charIds = characters.map(c => c.id);
  const costIds = costumes.map(c => c.id);
  const petIds = ['none', 'none', 'cat', 'owl', 'bull'];
  for (let i = 0; i < count; i++) {
    // Spread deterministically in rings around the 2000x1500 courtyard (avoiding center fountain 44..56, 42..58)
    const angle = (i * 2.39996) % (Math.PI * 2);
    const radiusX = 16 + ((i * 7) % 28);
    const radiusY = 14 + ((i * 11) % 27);
    const x = Math.max(8, Math.min(92, Number((50 + Math.cos(angle) * radiusX).toFixed(1))));
    const y = Math.max(20, Math.min(89, Number((52 + Math.sin(angle) * radiusY).toFixed(1))));
    const character = charIds[i % charIds.length];
    const costume = costIds[i % costIds.length];
    const pet = costume === 'commander' ? 'bull' : petIds[i % petIds.length];
    list.push({
      id: `sim-${i}`,
      isGuide: true,
      alias: `${CROWD_NAMES[i % CROWD_NAMES.length]}#${i + 1}`,
      badge: costume === 'commander' ? 'PRO VIP' : 'สมาชิกจำลอง',
      level: 1 + (i % 9),
      isVip: costume === 'commander',
      appearance: { character, costume, pose: 'standing', pet, title: 'นักเดินทางตลาดหุ้น' },
      sprite: spritePath({ character, costume, pose: 'standing' }),
      petSprite: petSpritePath(pet),
      bubble: i % 4 === 0 ? CROWD_BUBBLES[i % CROWD_BUBBLES.length] : '',
      x,
      y,
      facing: Math.cos(angle) < 0 ? 'left' : 'right',
    });
  }
  return list;
}

export default function TraderPlaza({ initialSnapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [timeOfDay, setTimeOfDay] = useState(initialSnapshot.timeOfDay || 'night');
  const [appearance, setAppearance] = useState(initialSnapshot.viewer.appearance);
  const [zoom, setZoom] = useState(0.85);
  const [crowdTest, setCrowdTest] = useState(false);

  // Walkable character position (% of 2000x1500 world)
  const [pos, setPos] = useState({ x: 50, y: 70 });
  const [facing, setFacing] = useState('right');
  const [walking, setWalking] = useState(false);
  const [walkTarget, setWalkTarget] = useState(null);
  const [activeEmote, setActiveEmote] = useState('');
  const [liveWalkers, setLiveWalkers] = useState(initialSnapshot.liveWalkers || []);

  // Modals & Drawers
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [gmModalOpen, setGmModalOpen] = useState(false);
  const [inspectResident, setInspectResident] = useState(null);
  const [activeStall, setActiveStall] = useState(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [roModal, setRoModal] = useState(null); // { mode: 'create' | 'view', roomId?, detail? }
  const [roRooms, setRoRooms] = useState(initialSnapshot.roRooms || []);
  const [checkingIn, setCheckingIn] = useState(false);
  const [voting, setVoting] = useState(false);
  const [notice, setNotice] = useState('');
  const [ideaSearch, setIdeaSearch] = useState('');

  const viewportRef = useRef(null);
  const walkTimerRef = useRef(null);
  const emoteTimerRef = useRef(null);
  const visitorIdRef = useRef(null);
  const posRef = useRef(pos);
  posRef.current = pos;

  const viewer = snapshot.viewer;
  const simCrowd = useMemo(() => (crowdTest ? generateCrowdSimulation(94) : []), [crowdTest]);

  // Center camera smoothly on (xPct, yPct)
  const centerCameraOn = useCallback((xPct, yPct, smooth = true) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const targetLeft = (xPct / 100) * WORLD_W * zoom - vp.clientWidth / 2;
    const targetTop = (yPct / 100) * WORLD_H * zoom - vp.clientHeight / 2;
    vp.scrollTo({
      left: Math.max(0, targetLeft),
      top: Math.max(0, targetTop),
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, [zoom]);

  useEffect(() => {
    centerCameraOn(50, 62, false);
  }, [centerCameraOn]);

  // Persistent ephemeral visitor ID for guests in memory presence
  useEffect(() => {
    try {
      let vid = sessionStorage.getItem('nugaom_visitor_id');
      if (!vid) {
        vid = `v_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
        sessionStorage.setItem('nugaom_visitor_id', vid);
      }
      visitorIdRef.current = vid;
    } catch {
      visitorIdRef.current = `v_${Math.random().toString(36).slice(2, 14)}`;
    }
  }, []);

  // Restore guest draft after LINE Login
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PLAZA_DRAFT_KEY);
      if (!raw) return;
      const savedDraft = JSON.parse(raw);
      if (!savedDraft || typeof savedDraft !== 'object') return;
      setAppearance(prev => ({ ...prev, ...savedDraft }));
      if (viewer.authenticated && !viewer.hasSavedAvatar) {
        setWardrobeOpen(true);
        setNotice('นำตัวละครที่คุณแต่งไว้กลับมาให้แล้ว — กด "สวมชุดและบันทึกเข้าลาน" ได้เลยครับ!');
      }
    } catch {}
  }, [viewer.authenticated, viewer.hasSavedAvatar]);

  // Sync presence lightly to Node in-memory store (zero DB write per step!)
  const syncPresence = useCallback(async (nextPos, nextFacing, nextEmote = '', customBubble = null) => {
    if (typeof window === 'undefined') return;
    const vid = visitorIdRef.current;
    if (!viewer.authenticated && !vid) return;
    try {
      const res = await fetch('/api/community/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: vid,
          x: nextPos.x,
          y: nextPos.y,
          facing: nextFacing,
          emote: nextEmote,
          bubble: customBubble ?? appearance.bubble,
          alias: appearance.alias || viewer.displayName || 'ผู้เยี่ยมชม',
          appearance,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setLiveWalkers(data.walkers || []);
      }
    } catch {}
  }, [viewer.authenticated, viewer.displayName, appearance]);

  // Poll other walkers + RO rooms every 4s only while tab is visible
  useEffect(() => {
    const selfId = viewer.authenticated ? `m:${viewer.memberId}` : (visitorIdRef.current ? `g:${visitorIdRef.current}` : '');
    const tick = async () => {
      if (document.hidden) return;
      try {
        const [presRes, roRes] = await Promise.all([
          fetch(`/api/community/presence?self=${encodeURIComponent(selfId)}`, { cache: 'no-store' }),
          fetch('/api/community/ro-rooms', { cache: 'no-store' }),
        ]);
        if (presRes.ok) {
          const data = await presRes.json();
          setLiveWalkers(data.walkers || []);
        }
        if (roRes.ok) {
          const roData = await roRes.json();
          setRoRooms(roData.rooms || []);
        }
      } catch {}
    };
    const id = setInterval(tick, 4000);
    return () => {
      clearInterval(id);
      clearTimeout(walkTimerRef.current);
      clearTimeout(emoteTimerRef.current);
    };
  }, [viewer.authenticated, viewer.memberId]);

  const walkTo = useCallback((nx, ny, { pan = true } = {}) => {
    const x = Math.max(5, Math.min(95, Number(nx.toFixed(1))));
    const y = Math.max(16, Math.min(92, Number(ny.toFixed(1))));
    const nextFacing = x < posRef.current.x ? 'left' : x > posRef.current.x ? 'right' : facing;
    setFacing(nextFacing);
    setPos({ x, y });
    setWalkTarget({ x, y, key: Date.now() });
    setWalking(true);
    clearTimeout(walkTimerRef.current);
    walkTimerRef.current = setTimeout(() => setWalking(false), 880);
    if (pan) centerCameraOn(x, y, true);
    syncPresence({ x, y }, nextFacing);
  }, [facing, centerCameraOn, syncPresence]);

  // WASD / Arrow Keys walking
  useEffect(() => {
    const onKey = e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (wardrobeOpen || shareOpen || gmModalOpen || inspectResident) return;
      const step = 4.2;
      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dy = -step;
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dy = step;
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dx = -step;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dx = step;
      else return;
      e.preventDefault();
      walkTo(posRef.current.x + dx, posRef.current.y + dy, { pan: true });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [walkTo, wardrobeOpen, shareOpen, gmModalOpen, inspectResident]);

  const triggerEmote = emoteId => {
    setActiveEmote(emoteId);
    clearTimeout(emoteTimerRef.current);
    emoteTimerRef.current = setTimeout(() => setActiveEmote(''), 6500);
    syncPresence(posRef.current, facing, emoteId);
  };

  const shoutStockInPlaza = item => {
    const text = `กำลังดู #${item.symbol} (${item.metric}) ใครตามอยู่บ้าง?`;
    setAppearance(prev => ({ ...prev, bubble: text.slice(0, 60) }));
    syncPresence(posRef.current, facing, 'fire', text.slice(0, 60));
    setNotice(`ยกหุ้น #${item.symbol} ขึ้นป้ายคำพูดบนหัวของคุณแล้ว!`);
  };

  const refreshRoRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/community/ro-rooms', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setRoRooms(data.rooms || []);
      }
    } catch {}
  }, []);

  const handleGmQuickKnock = async room => {
    // Walk GM character right beside the member's RO room!
    walkTo(Math.min(92, room.x + 4.5), room.y, { pan: true });
    if (viewer.isGm && room.status === 'waiting') {
      try {
        const res = await fetch('/api/community/ro-rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'knock', roomId: room.id }),
        });
        const data = await res.json();
        if (res.ok && data.detail) {
          setRoModal({ mode: 'view', roomId: room.id, detail: data.detail });
          refreshRoRooms();
          return;
        }
      } catch {}
    }
    setRoModal({ mode: 'view', roomId: room.id });
  };

  const refreshPlaza = useCallback(async () => {
    try {
      const res = await fetch('/api/community/plaza', { cache: 'no-store' });
      if (!res.ok) return;
      const next = await res.json();
      setSnapshot(next);
      if (Array.isArray(next.roRooms)) setRoRooms(next.roRooms);
      if (next.viewer.authenticated && next.viewer.hasSavedAvatar) {
        setAppearance(next.viewer.appearance);
      }
    } catch {}
  }, []);

  async function handleCheckin() {
    if (!viewer.authenticated || checkingIn || viewer.checkedInToday) return;
    setCheckingIn(true);
    try {
      const res = await fetch('/api/community/plaza', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'checkin' }),
      });
      const data = await res.json();
      if (res.ok) {
        setSnapshot(prev => ({
          ...prev,
          viewer: { ...prev.viewer, days: data.days, level: data.level, progress: data.progress, remaining: data.remaining, checkedInToday: true },
          dailyQuests: prev.dailyQuests.map(q => (q.id === 'checkin' ? { ...q, done: true } : q)),
        }));
        setNotice(`เช็กอินรับ EXP สำเร็จ! สะสม ${data.days} วัน (Lv.${data.level}) ✨`);
      }
    } finally {
      setCheckingIn(false);
    }
  }

  async function handlePollVote(vote) {
    if (!viewer.authenticated) {
      setNotice('เข้าสู่ระบบ LINE 1 คลิกเพื่อโหวตทิศทางตลาด + รับ EXP รายวันฟรี 7 วัน!');
      return;
    }
    if (voting) return;
    setVoting(true);
    try {
      const res = await fetch('/api/community/plaza', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'poll-vote', vote }),
      });
      const data = await res.json();
      if (res.ok && data.poll) {
        setSnapshot(prev => ({
          ...prev,
          dailyPoll: data.poll,
          dailyQuests: prev.dailyQuests.map(q => (q.id === 'poll' ? { ...q, done: true } : q)),
        }));
        setNotice('บันทึกโหวตทิศทางตลาดวันนี้แล้ว ✓');
      }
    } finally {
      setVoting(false);
    }
  }

  // Merge live real walkers + baseline residents + optional 100-player simulation
  const displayedResidents = useMemo(() => {
    const byId = new Map();
    for (const r of snapshot.residents || []) byId.set(r.id, r);
    for (const w of liveWalkers) {
      byId.set(w.id, {
        ...w,
        badge: w.isGuest ? 'ผู้เยี่ยมชม' : w.isVip ? 'PRO VIP' : 'ออนไลน์',
        appearance: { costume: w.costume, title: w.title },
      });
    }
    for (const s of simCrowd) byId.set(s.id, s);
    return [...byId.values()].slice(0, 100);
  }, [snapshot.residents, liveWalkers, simCrowd]);

  const compactCrowd = displayedResidents.length > 24;
  const totalVisibleInPlaza = displayedResidents.length + 2; // + you + GM Nui
  const totalUnread = (snapshot.stalls || []).reduce((sum, s) => sum + (s.unread || 0), 0);
  const mySprite = spritePath(appearance);
  const myPetSprite = petSpritePath(appearance.pet);
  const myAlias = appearance.alias?.trim() || viewer.displayName || 'นักเดินทาง (คุณ)';
  const xpPct = Math.round(((viewer.progress || 0) / 3) * 100);

  const poll = snapshot.dailyPoll || { bull: 0, bear: 0, sideway: 0, total: 0, myVote: null };
  const bullPct = poll.total ? Math.round((poll.bull / poll.total) * 100) : 50;
  const bearPct = poll.total ? Math.round((poll.bear / poll.total) * 100) : 25;
  const sidePct = poll.total ? Math.max(0, 100 - bullPct - bearPct) : 25;

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.brand} href="/">
          <Image src="/nugaom-mascot.png" width={38} height={38} alt="Nugaom AI Pick" />
          <span>
            <strong>Nugaom AI Pick</strong>
            <small>TRADER PLAZA · ลานนักเทรดหนุ่มนักออม</small>
          </span>
        </Link>
        <div className={styles.topActions}>
          <SmartBackLink fallback="/thai" currentPathname="/community" className={styles.btnGhost} />
          {viewer.isTeam && (
            <Link href="/team" className={styles.btnGhost}>🛠️ กล่องงานทีม</Link>
          )}
          <Link href="/open-account" className={styles.btnVip}>🎁 เปิดพอร์ต VIP ฟรี</Link>
          {viewer.authenticated ? (
            <Link href="/account" className={styles.btnGhost}>บัญชี ({viewer.planName}) →</Link>
          ) : (
            <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>💚 เข้า LINE (ฟรี 7 วัน)</a>
          )}
        </div>
      </header>

      <main className={styles.container}>
        <MarketNavigation current="community" />

        {!viewer.authenticated && (
          <section className={styles.guestHero}>
            <div>
              <h1>🏮 ลานนักเทรด Nugaom — คลิกเดินสำรวจลาน &amp; แต่งตัวละครได้ฟรีทันที!</h1>
              <p>
                คลิกตรงไหนก็ได้บนพื้นลาน (หรือกดปุ่มลูกศร / W A S D) เพื่อเดินไปตามซุ้มหุ้นไทย DR TFEX หุ้นสหรัฐฯ แต่งตัวละครพร้อมสัตว์เลี้ยงฟรี แล้วเข้า LINE เพื่อรับสิทธิ์ทดลองเต็มรูปแบบ 7 วัน
              </p>
            </div>
            <div className={styles.guestHeroActions}>
              <button type="button" className={styles.btnPrimary} onClick={() => setWardrobeOpen(true)}>
                ✨ ลองแต่งตัวละครฟรี
              </button>
              <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>
                💚 เข้า LINE รับฟรี 7 วัน →
              </a>
            </div>
          </section>
        )}

        {notice && (
          <div className={styles.noticeBanner} role="status">
            <span>{notice}</span>
            <button type="button" className={styles.btnGhost} onClick={() => setNotice('')}>ปิด</button>
          </div>
        )}

        {/* GIANT WALKABLE 2.5D WORLD PLAZA (Supports 100 Players) */}
        <section className={styles.plazaFrame} aria-label="ลานนักเทรดขนาดใหญ่รองรับ 100 คน">
          <div className={styles.plazaHud}>
            <div className={styles.plazaTitleGroup}>
              <h2>{timeOfDay === 'day' ? '☀️ ลานนักเทรดยามเช้า' : '🌙 ลานนักเทรดใต้แสงจันทร์'}</h2>
              <span className={styles.livePill}>
                <span className={styles.liveDot} />
                ในลานตอนนี้ {totalVisibleInPlaza} / 100 คน
              </span>
              {totalUnread > 0 && <span className={styles.optionBadge}>ข้อความใหม่ {totalUnread}</span>}
            </div>

            <div className={styles.hudControls}>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => setRoModal({ mode: 'create' })}
              >
                💬 ตั้งห้องถาม GM
              </button>
              <button
                type="button"
                className={crowdTest ? styles.btnPrimary : styles.btnGhost}
                onClick={() => setCrowdTest(v => !v)}
                title="ทดสอบจำลองคนในลาน 100 คนพร้อมกัน"
              >
                {crowdTest ? '👥 ลาน 100 คน' : '👥 ทดสอบ 100 คน'}
              </button>
              <button type="button" className={styles.btnGhost} onClick={() => setZoom(z => (z >= 1.15 ? 0.65 : Number((z + 0.2).toFixed(2))))}>
                🔍 {Math.round(zoom * 100)}%
              </button>
              <button type="button" className={styles.btnGhost} onClick={() => centerCameraOn(pos.x, pos.y, true)}>
                🎯 หาตัวฉัน
              </button>
              <button type="button" className={styles.btnGhost} onClick={() => setTimeOfDay(t => (t === 'night' ? 'day' : 'night'))}>
                {timeOfDay === 'night' ? '☀️ กลางวัน' : '🌙 กลางคืน'}
              </button>
              <button type="button" className={styles.btnGhost} onClick={() => setWardrobeOpen(true)}>
                🎨 แต่งตัวละคร
              </button>
            </div>
          </div>

          <div className={styles.mapShell}>
            <div className={styles.walkHint}>
              👣 แตะพื้นเพื่อเดิน · กด W A S D / ลูกศร · ลากหรือคลิก Mini-Map เพื่อย้ายมุมกล้อง
            </div>

            {/* Quick Emotes Overlay */}
            <div className={styles.emoteOverlay} role="toolbar" aria-label="อีโมตด่วน">
              {EMOTES.map(em => (
                <button key={em.id} type="button" className={styles.emoteBtn} onClick={() => triggerEmote(em.id)}>
                  {em.label}
                </button>
              ))}
            </div>

            {/* Interactive Mini-Map Radar */}
            <div
              className={styles.miniMap}
              title="คลิกบน Mini-Map เพื่อเดินไปจุดนั้นทันที"
              onClick={e => {
                const rect = e.currentTarget.getBoundingClientRect();
                const nx = ((e.clientX - rect.left) / rect.width) * 100;
                const ny = ((e.clientY - rect.top) / rect.height) * 100;
                walkTo(nx, ny, { pan: true });
              }}
            >
              <img
                src={timeOfDay === 'day' ? '/community/scenes/plaza-world-day.webp' : '/community/scenes/plaza-world-night.webp'}
                alt=""
                className={styles.miniMapBg}
              />
              <span className={`${styles.miniDot} ${styles.miniDotGm}`} style={{ left: '50%', top: '59%' }} />
              {displayedResidents.map(r => (
                <span key={`m-${r.id}`} className={styles.miniDot} style={{ left: `${r.x}%`, top: `${r.y}%` }} />
              ))}
              <span className={`${styles.miniDot} ${styles.miniDotSelf}`} style={{ left: `${pos.x}%`, top: `${pos.y}%` }} />
              <span className={styles.miniMapLabel}>MINI-MAP · {totalVisibleInPlaza} คน</span>
            </div>

            {/* Scrollable / Pannable 2000x1500 World */}
            <div ref={viewportRef} className={styles.viewportWrap}>
              <div
                className={styles.worldCanvas}
                style={{ width: WORLD_W * zoom, height: WORLD_H * zoom }}
                onClick={e => {
                  if (e.target.closest('button')) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width) * 100;
                  const ny = ((e.clientY - rect.top) / rect.height) * 100;
                  walkTo(nx, ny, { pan: false });
                }}
              >
                <img
                  src={timeOfDay === 'day' ? '/community/scenes/plaza-world-day.webp' : '/community/scenes/plaza-world-night.webp'}
                  alt="ลานนักเทรดขนาดใหญ่ Nugaom"
                  className={styles.stageBg}
                />
                <div className={styles.stageVignette} />

                {walkTarget && (
                  <span
                    key={walkTarget.key}
                    className={styles.walkTarget}
                    style={{ left: `${walkTarget.x}%`, top: `${walkTarget.y}%` }}
                  />
                )}

                {/* 6 Market Stalls */}
                {snapshot.stalls.map(stall => (
                  <button
                    key={stall.id}
                    type="button"
                    className={styles.stallPin}
                    style={{ left: `${stall.x}%`, top: `${stall.y}%`, '--accent': stall.accent }}
                    onClick={() => {
                      setSupportOpen(false);
                      setActiveStall(stall);
                    }}
                  >
                    {stall.unread > 0 && <span className={styles.stallUnread}>{stall.unread}</span>}
                    <strong>{stall.label}</strong>
                    <small>{stall.short}{stall.locked ? ' · พักส่ง' : ''}</small>
                  </button>
                ))}

                {/* 2 Extra Interactive Landmark Pavilions at bottom */}
                <button
                  type="button"
                  className={styles.stallPin}
                  style={{ left: '34%', top: '89%', '--accent': '#38bdf8' }}
                  onClick={() => document.getElementById('plaza-scanner-board')?.scrollIntoView({ behavior: 'smooth' })}
                >
                  <strong>📡 กระดานสแกนหุ้นสด</strong>
                  <small>เชื่อมระบบสแกนจริง</small>
                </button>
                <button
                  type="button"
                  className={styles.stallPin}
                  style={{ left: '66%', top: '89%', '--accent': '#fbbf24' }}
                  onClick={() => setGmModalOpen(true)}
                >
                  <strong>👑 ซุ้มเปิดพอร์ต VIP</strong>
                  <small>Pi · Trinity · ASL</small>
                </button>

                {/* NPC GM NUI near center fountain */}
                <button
                  type="button"
                  className={`${styles.actorPin} ${styles.actorPinGm}`}
                  style={{ left: '50%', top: '59%' }}
                  onClick={() => setGmModalOpen(true)}
                >
                  <span className={`${styles.speechBubble} ${styles.speechBubbleGm}`}>
                    ยินดีต้อนรับครับ! เดินชมลาน หรือแตะคุยกับ GM ✨
                  </span>
                  <span className={styles.spriteGroup}>
                    <span className={styles.groundShadow} />
                    <span className={styles.vipAura} />
                    <img src="/community/costumes/npc-gm-nui.webp" alt="GM หนุ่ย" className={`${styles.spriteImg} ${styles.spriteImgGm}`} />
                  </span>
                  <span className={`${styles.nameplate} ${styles.nameplateGm}`}>
                    <span className={styles.lvTag}>GM</span>
                    <span>GM หนุ่ย · เจ้าของลาน</span>
                  </span>
                </button>

                {/* Live Active Walkers + Residents (Up to 100 with auto LOD!) */}
                {displayedResidents.map(person => (
                  <button
                    key={person.id}
                    type="button"
                    className={`${styles.actorPin} ${styles.walkingActor} ${compactCrowd ? styles.actorCompact : ''}`}
                    style={{ left: `${person.x}%`, top: `${person.y}%`, zIndex: Math.round(person.y) }}
                    onClick={() => setInspectResident(person)}
                  >
                    {person.emote && EMOTE_TEXT[person.emote] && (
                      <span className={styles.emotePop}>{EMOTE_TEXT[person.emote]}</span>
                    )}
                    {person.bubble && <span className={styles.speechBubble}>{person.bubble}</span>}
                    <span className={styles.spriteGroup}>
                      <span className={styles.groundShadow} />
                      {(person.isVip || person.appearance?.costume === 'commander') && <span className={styles.vipAura} />}
                      <img
                        src={person.sprite}
                        alt={person.alias}
                        className={`${styles.spriteImg} ${person.facing === 'left' ? styles.flipLeft : ''}`}
                      />
                      {person.petSprite && <img src={person.petSprite} alt="" className={styles.petImg} />}
                    </span>
                    <span className={`${styles.nameplate} ${person.isVip ? styles.nameplateVip : ''}`}>
                      <span className={styles.lvTag}>Lv.{person.level}</span>
                      <span>{person.alias}</span>
                    </span>
                  </button>
                ))}

                {/* RO-Style Floating Question Chatroom Signboards */}
                {roRooms.map(room => {
                  const statusClass =
                    room.status === 'waiting'
                      ? styles.roSignBoardWaiting
                      : room.status === 'claimed'
                        ? styles.roSignBoardClaimed
                        : styles.roSignBoardAnswered;
                  const statusLabel =
                    room.status === 'waiting'
                      ? '🟠 รอ GM'
                      : room.status === 'claimed'
                        ? '🔵 GM กำลังคุย'
                        : '🟢 GM ตอบแล้ว';
                  return (
                    <button
                      key={`ro-${room.id}`}
                      type="button"
                      className={styles.roSignPin}
                      style={{ left: `${room.x}%`, top: `${room.y}%` }}
                      onClick={() => handleGmQuickKnock(room)}
                    >
                      <span className={`${styles.roSignBoard} ${statusClass}`}>
                        <span className={styles.roSignTop}>
                          <span style={{ color: '#fde68a' }}>{statusLabel}</span>
                          <span style={{ color: '#94a3b8' }}>#{room.tagLabel} · {room.replyCount} ตอบ</span>
                        </span>
                        <span className={styles.roSignTitle}>
                          {room.isPrivate ? '🔒 ' : '💬 '}
                          {room.title}
                        </span>
                      </span>
                      <span className={styles.spriteGroup}>
                        <span className={styles.groundShadow} />
                        <img src={room.ownerSprite} alt={room.ownerName} className={styles.spriteImg} style={{ width: 78 }} />
                        {room.ownerPetSprite && <img src={room.ownerPetSprite} alt="" className={styles.petImg} />}
                      </span>
                      <span className={styles.nameplate}>
                        <span className={styles.lvTag}>Lv.{room.ownerLevel}</span>
                        <span>{room.ownerName}</span>
                      </span>
                    </button>
                  );
                })}

                {/* YOUR WALKABLE CHARACTER */}
                <button
                  type="button"
                  className={`${styles.actorPin} ${styles.actorPinSelf} ${styles.walkingActor}`}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%`, zIndex: Math.round(pos.y) + 5 }}
                  onClick={() => setWardrobeOpen(true)}
                >
                  {activeEmote && EMOTE_TEXT[activeEmote] && (
                    <span className={styles.emotePop}>{EMOTE_TEXT[activeEmote]}</span>
                  )}
                  <span className={styles.speechBubble}>
                    {appearance.bubble?.trim()
                      ? appearance.bubble.trim()
                      : viewer.authenticated
                        ? 'แตะพื้นเพื่อเดิน · แตะตัวฉันเพื่อเปลี่ยนชุด ✨'
                        : 'แตะพื้นเพื่อเดิน · แตะฉันแต่งตัวละครฟรี! ✨'}
                  </span>
                  <span className={`${styles.spriteGroup} ${walking ? styles.walkingSprite : ''}`}>
                    <span className={styles.groundShadow} />
                    {(viewer.isVip || appearance.costume === 'commander') && <span className={styles.vipAura} />}
                    <img
                      src={mySprite}
                      alt={myAlias}
                      className={`${styles.spriteImg} ${styles.spriteImgSelf} ${facing === 'left' ? styles.flipLeft : ''}`}
                    />
                    {myPetSprite && <img src={myPetSprite} alt="" className={styles.petImg} />}
                  </span>
                  <span className={`${styles.nameplate} ${viewer.isGm ? styles.nameplateGm : viewer.isVip || appearance.costume === 'commander' ? styles.nameplateVip : styles.nameplateSelf}`}>
                    <span className={styles.lvTag}>{viewer.isGm ? 'GM' : `Lv.${viewer.level}`}</span>
                    <span>{viewer.isGm ? `${viewer.gmLabel || myAlias}` : myAlias}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Progress & Action Dock */}
          <div className={styles.dock}>
            <div className={styles.progressBlock}>
              <span className={styles.lvBadgeBig}>Lv.{viewer.level}</span>
              <div className={styles.xpTrackWrap}>
                <div className={styles.xpBar}>
                  <div className={styles.xpFill} style={{ width: `${xpPct}%` }} />
                </div>
                <span className={styles.xpText}>
                  {viewer.authenticated
                    ? `สะสม ${viewer.days} วัน · อีก ${viewer.remaining} วันขึ้น Lv.${viewer.level + 1} (ปลดล็อกชุด & สัตว์เลี้ยง)`
                    : 'เข้า LINE เช็กอิน/สแกนหุ้นสะสมครบ 3 วันอัป Lv. ปลดล็อกชุด & สัตว์เลี้ยงฟรี'}
                </span>
              </div>
            </div>

            <div className={styles.dockActions}>
              {viewer.authenticated ? (
                <button
                  type="button"
                  className={viewer.checkedInToday ? styles.btnGhost : styles.btnPrimary}
                  disabled={checkingIn || viewer.checkedInToday}
                  onClick={handleCheckin}
                >
                  {viewer.checkedInToday ? '✓ เช็กอินวันนี้แล้ว' : checkingIn ? 'กำลังเช็กอิน…' : '⚡ เช็กอินรับ EXP วันนี้'}
                </button>
              ) : (
                <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>💚 เข้า LINE รับฟรี 7 วัน</a>
              )}
              <button type="button" className={styles.btnGhost} onClick={() => setWardrobeOpen(true)}>🎨 ตู้เสื้อผ้า</button>
              <button type="button" className={styles.btnGhost} onClick={() => setShareOpen(true)}>🪪 แชร์การ์ดนักเทรด</button>
              {!viewer.isVip && (
                <Link href="/open-account" className={styles.btnVip}>👑 รับชุดแม่ทัพทอง VIP ฟรี</Link>
              )}
            </div>
          </div>
        </section>

        {/* GM Knock-to-Answer Queue Panel (Visible to Admin, Staff, Broker Staff & Active Affiliate Partners!) */}
        {(viewer.isGm || roRooms.length > 0) && (
          <section className={styles.gmQueueStrip} aria-label="คิวห้องถามสไตล์ RO">
            <div className={styles.sectionHeader}>
              <div>
                <h3 style={{ margin: 0, color: '#fef3c7', fontSize: 17 }}>
                  {viewer.isGm
                    ? `🧙 คิวห้องรอ GM เคาะตอบ (${viewer.gmBadge}) · รอรับเรื่อง ${roRooms.filter(r => r.status === 'waiting').length} ห้อง`
                    : `💬 ห้องถาม-ตอบ GM บนลานตอนนี้ (${roRooms.length} ห้อง)`}
                </h3>
                <p className={styles.sectionSub}>
                  {viewer.isGm
                    ? 'คลิก "🚪 เคาะห้องเข้าไปตอบ" เพื่อเดินตัวละคร GM ไปหาเจ้าของห้องและเปิดแชทตอบทันที'
                    : 'กดปุ่ม "ตั้งห้องถาม GM" ด้านบนเพื่อวางป้ายคำถามบนหัว หรือคลิกเข้าไปอ่านคำตอบจากทีม GM ได้เลย'}
                </p>
              </div>
              <button type="button" className={styles.btnPrimary} onClick={() => setRoModal({ mode: 'create' })}>
                💬 ตั้งห้องถามใหม่
              </button>
            </div>
            {roRooms.length > 0 ? (
              <div className={styles.gmQueueGrid}>
                {roRooms.slice(0, 6).map(room => (
                  <div key={`q-${room.id}`} className={styles.gmQueueCard}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
                      <span className={styles.optionBadge}>
                        {room.status === 'waiting' ? '🟠 รอ GM' : room.status === 'claimed' ? '🔵 กำลังคุย' : '🟢 GM ตอบแล้ว'}
                      </span>
                      <span style={{ color: '#94a3b8' }}>#{room.tagLabel} · {room.replyCount} ตอบ</span>
                    </div>
                    <strong style={{ fontSize: 14, color: '#f8fafc', lineHeight: 1.35 }}>
                      {room.isPrivate ? '🔒 ' : ''}{room.title}
                    </strong>
                    <small style={{ color: '#94a3b8', fontSize: 12 }}>
                      โดย {room.ownerName} (Lv.{room.ownerLevel})
                      {room.claimedByLabel ? ` · ${room.claimedByLabel}` : ''}
                    </small>
                    <button
                      type="button"
                      className={viewer.isGm && room.status === 'waiting' ? styles.btnPrimary : styles.btnGhost}
                      onClick={() => handleGmQuickKnock(room)}
                    >
                      {viewer.isGm && room.status === 'waiting' ? '🚪 เคาะห้องเข้าไปตอบ →' : '💬 เปิดห้องดูคำตอบ →'}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.sectionSub} style={{ margin: 0 }}>
                ยังไม่มีห้องค้างรอตอบในลานตอนนี้ — สมาชิกที่ตั้งป้ายถามจะขึ้นแจ้งเตือนในคิวนี้ทันทีครับ
              </p>
            )}
          </section>
        )}

        {/* Active Room Chat Drawer or Support Drawer */}
        {(activeStall || supportOpen) && (
          <RoomDrawer
            mode={supportOpen ? 'support' : 'room'}
            stall={activeStall}
            viewer={viewer}
            onClose={() => { setActiveStall(null); setSupportOpen(false); }}
            onActivity={refreshPlaza}
          />
        )}

        {/* REAL-WORKING FEATURES: Live Scanner Billboard + Daily Market Poll & Quests */}
        <section id="plaza-scanner-board" className={styles.widgetsGrid}>
          {/* Left: Live Scanner Billboard connected directly to Nugaom Scanner/Consensus DB */}
          <div className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <div>
                <h3>📡 กระดานสัญญาณสแกน &amp; เป้านักวิเคราะห์ (เชื่อมระบบจริง)</h3>
                <p className={styles.sectionSub}>
                  ดึงข้อมูลจริงจาก AutoPick / Signal Desk / Research Consensus · กด &ldquo;ขึ้นป้ายบนหัว&rdquo; เพื่อชวนเพื่อนในลานคุยหุ้นตัวนั้นทันที
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Link href="/thai" className={styles.btnGhost}>สแกนหุ้นไทย ↗</Link>
                <Link href="/dr" className={styles.btnGhost}>DR ↗</Link>
                <Link href="/tfex" className={styles.btnGhost}>TFEX ↗</Link>
                <Link href="/us" className={styles.btnGhost}>US ↗</Link>
              </div>
            </div>

            {snapshot.scannerFeed?.length > 0 ? (
              <div className={styles.scannerList}>
                {snapshot.scannerFeed.map(item => (
                  <div key={`${item.source}:${item.market}:${item.symbol}`} className={styles.scannerItem}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 15, color: '#38bdf8' }}>{item.symbol}</strong>
                      <span className={styles.optionBadge}>{item.source}</span>
                    </div>
                    <small style={{ color: '#e2e8f0', fontSize: 12.5 }}>{item.metric}</small>
                    <small style={{ color: '#94a3b8', fontSize: 11 }}>{item.market.toUpperCase()} · {item.label}</small>
                    <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                      <Link href={item.href} className={styles.btnGhost} style={{ padding: '5px 9px', fontSize: 11.5, flex: 1 }}>
                        เปิดกราฟ ↗
                      </Link>
                      <button
                        type="button"
                        className={styles.btnPrimary}
                        style={{ padding: '5px 9px', fontSize: 11.5 }}
                        onClick={() => shoutStockInPlaza(item)}
                      >
                        💬 ขึ้นป้าย
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: 14, borderRadius: 14, background: 'rgba(15,23,42,0.7)', color: '#cbd5e1', fontSize: 13.5 }}>
                ยังไม่มีรอบสแกนล่าสุดในฐานข้อมูลเครื่องนี้ — กดเปิดกระดาน <Link href="/thai" style={{ color: '#34d399' }}>สแกนหุ้นไทย</Link>, <Link href="/dr" style={{ color: '#f5c26b' }}>DR โลก</Link> หรือ <Link href="/research" style={{ color: '#38bdf8' }}>Research Consensus</Link> เพื่อให้สัญญาณจริงขึ้นมาโชว์กลางลานอัตโนมัติ
              </div>
            )}
          </div>

          {/* Right: Daily Sentiment Poll + Daily Trader Quests */}
          <div style={{ display: 'grid', gap: 16 }}>
            <div className={styles.sectionCard}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16.5 }}>📊 โหวตมุมมองตลาดวันนี้ (Bull vs Bear)</h3>
                <p className={styles.sectionSub}>โหวตแล้วรับ EXP ประจำวันทันที · โหวตไปแล้ว {poll.total} คนวันนี้</p>
              </div>

              <div className={styles.pollBar} aria-label="ผลโหวตทิศทางตลาด">
                <div style={{ width: `${bullPct}%`, background: '#10b981' }} />
                <div style={{ width: `${sidePct}%`, background: '#94a3b8' }} />
                <div style={{ width: `${bearPct}%`, background: '#f43f5e' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#cbd5e1' }}>
                <span>🐂 มองขึ้น {bullPct}%</span>
                <span>⚖️ ไซด์เวย์ {sidePct}%</span>
                <span>🐻 มองลง {bearPct}%</span>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  ['bull', '🐂 มองขึ้น'],
                  ['sideway', '⚖️ ไซด์เวย์'],
                  ['bear', '🐻 มองลง'],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    disabled={voting}
                    className={poll.myVote === k ? styles.btnPrimary : styles.btnGhost}
                    style={{ flex: 1 }}
                    onClick={() => handlePollVote(k)}
                  >
                    {label}{poll.myVote === k ? ' ✓' : ''}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.sectionCard}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16.5 }}>✅ ภารกิจนักเทรดประจำวัน</h3>
                <p className={styles.sectionSub}>สะสมวันใช้งานครบ 3 วันอัป Lv. ปลดล็อกชุดและสัตว์เลี้ยง</p>
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {(snapshot.dailyQuests || []).map(q => (
                  <div key={q.id} className={`${styles.questRow} ${q.done ? styles.questDone : ''}`}>
                    <span>{q.done ? '✅' : '⬜'} {q.label}</span>
                    <small style={{ fontWeight: 700, color: q.done ? '#34d399' : '#94a3b8' }}>
                      {q.done ? 'สำเร็จ' : 'รอทำ'}
                    </small>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Quick 6-Stall Access Cards */}
        <section aria-label="ทางเข้าซุ้มตลาดทั้ง 6 แห่ง">
          <div className={styles.stallsGrid}>
            {snapshot.stalls.map(stall => (
              <button
                key={stall.id}
                type="button"
                className={`${styles.stallCard} ${activeStall?.id === stall.id ? styles.stallCardActive : ''}`}
                style={{ '--accent': stall.accent }}
                onClick={() => {
                  setSupportOpen(false);
                  setActiveStall(stall);
                }}
              >
                <div className={styles.stallCardTop}>
                  <strong>{stall.label}</strong>
                  {stall.unread > 0 ? (
                    <span className={styles.optionBadge}>ใหม่ {stall.unread}</span>
                  ) : (
                    <small style={{ color: stall.accent, fontWeight: 700 }}>{stall.short}</small>
                  )}
                </div>
                <span className={styles.stallCardDesc}>{stall.description}</span>
                <div className={styles.stallCardMeta}>
                  <span>{stall.messageCount} ข้อความในซุ้ม</span>
                  <span>เข้าซุ้ม →</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Trade Ideas Board */}
        <IdeasBoard
          viewer={viewer}
          guestIdeas={snapshot.ideasPreview}
          onNotice={setNotice}
          initialSearch={ideaSearch}
        />

        {/* RO-Style Question Chatroom Modal */}
        {roModal && (
          <RoRoomModal
            mode={roModal.mode}
            roomId={roModal.roomId}
            initialDetail={roModal.detail || null}
            viewer={viewer}
            playerPos={pos}
            onClose={() => setRoModal(null)}
            onChanged={refreshRoRooms}
            onGmWalkToRoom={room => {
              if (room) walkTo(Math.min(92, room.x + 4.5), room.y, { pan: true });
            }}
          />
        )}

        {/* Wardrobe Modal */}
        {wardrobeOpen && (
          <WardrobeModal
            initialAppearance={appearance}
            viewer={viewer}
            onClose={() => setWardrobeOpen(false)}
            onGuestDraftApply={draft => {
              setAppearance(draft);
              syncPresence(posRef.current, facing, 'wave', draft.bubble);
              setNotice('เปลี่ยนลุคพรีวิวบนลานแล้ว! กดเข้า LINE เพื่อบันทึกตัวละครจริง + รับฟรี 7 วัน');
            }}
            onSaved={saved => {
              setAppearance(saved);
              setWardrobeOpen(false);
              syncPresence(posRef.current, facing, 'wave', saved.bubble);
              setNotice('บันทึกชุดและตัวละครของคุณลงลานแล้ว ✨');
              refreshPlaza();
            }}
          />
        )}

        {/* Viral Share Card Modal */}
        {shareOpen && (
          <ShareCardModal
            appearance={appearance}
            viewer={viewer}
            timeOfDay={timeOfDay}
            onClose={() => setShareOpen(false)}
          />
        )}

        {/* GM Nui Concierge Modal */}
        {gmModalOpen && (
          <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="GM หนุ่ย">
            <div className={styles.modalCard} style={{ maxWidth: 540 }}>
              <div className={styles.modalHeader}>
                <h3>🧙 GM หนุ่ย · เจ้าของลานนักเทรด</h3>
                <button type="button" className={styles.closeBtn} onClick={() => setGmModalOpen(false)}>×</button>
              </div>
              <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                <img src="/community/costumes/npc-gm-nui.webp" alt="GM หนุ่ย" width={110} height={130} style={{ objectFit: 'contain' }} />
                <div style={{ flex: 1, minWidth: 220 }}>
                  <p style={{ margin: '0 0 8px', fontSize: 14, lineHeight: 1.65, color: '#e2e8f0' }}>
                    “สวัสดีครับ! เดินชมลาน คุยเรื่องหุ้นไทย DR TFEX หรือดูสัญญาณสแกนจริงจากกระดานกลางลานได้เลยครับ”
                  </p>
                  <small style={{ color: '#fde68a' }}>เลือกบริการด่วนด้านล่างได้เลยครับ ↓</small>
                </div>
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {!viewer.authenticated && (
                  <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>
                    💚 เข้าสู่ระบบ LINE รับสิทธิ์ทดลองเต็มรูปแบบ 7 วันฟรี
                  </a>
                )}
                <Link href="/open-account" className={styles.btnPrimary}>
                  👑 เปิดพอร์ตฟรี 3 โบรก (Pi / Trinity / ASL) รับชุดแม่ทัพทอง + กระทิงทอง + VIP ฟรี
                </Link>
                <button
                  type="button"
                  className={styles.btnGhost}
                  onClick={() => {
                    setGmModalOpen(false);
                    setActiveStall(null);
                    setSupportOpen(true);
                  }}
                >
                  🎧 ส่งข้อความส่วนตัวคุยกับทีมงาน / โค้ช
                </button>
                <button
                  type="button"
                  className={styles.btnGhost}
                  onClick={() => {
                    setGmModalOpen(false);
                    setShareOpen(true);
                  }}
                >
                  🪪 สร้างการ์ดนักเทรดชวนเพื่อนเข้าลาน
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Resident Inspection Modal */}
        {inspectResident && (
          <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label={inspectResident.alias}>
            <div className={styles.modalCard} style={{ maxWidth: 420, textAlign: 'center' }}>
              <div className={styles.modalHeader}>
                <h3>{inspectResident.alias}</h3>
                <button type="button" className={styles.closeBtn} onClick={() => setInspectResident(null)}>×</button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 6 }}>
                <img src={inspectResident.sprite} alt={inspectResident.alias} width={140} height={166} style={{ objectFit: 'contain' }} />
                {inspectResident.petSprite && (
                  <img src={inspectResident.petSprite} alt="" width={68} height={68} style={{ objectFit: 'contain', marginLeft: -16 }} />
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={styles.lvBadgeBig}>Lv.{inspectResident.level}</span>
                <span className={styles.optionBadge}>{inspectResident.badge}</span>
              </div>
              <p style={{ margin: 0, color: '#fde68a', fontSize: 13.5 }}>
                {inspectResident.appearance?.title || 'นักเดินทางตลาดหุ้น'}
              </p>
              <p style={{ margin: 0, color: '#94a3b8', fontSize: 12.5 }}>
                {costumes.find(c => c.id === inspectResident.appearance?.costume)?.name || 'ชุดนักเดินทาง'}
                {inspectResident.appearance?.pet && inspectResident.appearance.pet !== 'none'
                  ? ` · คู่ใจ: ${pets.find(p => p.id === inspectResident.appearance.pet)?.name || ''}`
                  : ''}
              </p>
              {inspectResident.bubble && (
                <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255,251,240,0.94)', color: '#1e1b18', fontWeight: 600, fontSize: 13.5 }}>
                  “{inspectResident.bubble}”
                </div>
              )}
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => {
                  setInspectResident(null);
                  setWardrobeOpen(true);
                }}
              >
                🎨 แต่งตัวละครของฉันบ้าง!
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
