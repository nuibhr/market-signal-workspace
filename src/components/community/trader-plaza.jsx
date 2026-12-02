'use client';
import {browserId} from '../../security/browser-id.mjs';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import MarketNavigation from '../layout/market-navigation.jsx';
import SmartBackLink from '../layout/smart-back-link.jsx';
import { CityWelcome, CityScenery, CityJournal, useCityJournal } from './city-journal.jsx';
import { CityPet } from './city-sprite.jsx';
import { citySites } from '../../community/world-city.mjs';
import EquippedSprite, { PeerSprite } from './equipped-sprite.jsx';
import { gear } from '../../community/gear.mjs';
import { characters, costumes, isJobUnlocked, jobMeta, jobName, normalizeAppearance, restrictGmLook, validAppearance, petSpritePath, pets, spritePath } from '../../community/appearance.mjs';
import WardrobeModal, { PLAZA_DRAFT_KEY } from './wardrobe-modal.jsx';
import ShareCardModal from './share-card-modal.jsx';
import RoomDrawer from './room-drawer.jsx';
import IdeasBoard from './ideas-board.jsx';
import RoRoomModal from './ro-room-modal.jsx';
import NewsEventBoard from './news-event-board.jsx';
import EventGuideModal from './event-guide-modal.jsx';
import BgmPlayer from './bgm-player.jsx';
import PlazaScannerBriefs from './plaza-scanner-briefs.jsx';
import { NotificationBell, SoundControl, useMonitor } from '../monitor/monitor-provider.jsx';
import TickerMessageBody from './ticker-message.jsx';
import PlazaNameplate, { PlazaName } from './plaza-nameplate.jsx';
import BroadcastComposer, { BroadcastRibbon } from './plaza-broadcast.jsx';
import { soundPreference } from '../../monitor/preferences.mjs';
import useMapGestures from './use-map-gestures.js';
import styles from './plaza.module.css';

const WORLD_W = 3200;
const WORLD_H = 2100;
const WALK_DURATION_MS = 850;

// Interactive physical landmarks aligned with the 2560x1680 v2 Day & Night Plaza maps
const PLAZA_INTERACTABLES = [
  { id: 'bench-nw', kind: 'sit', label: '🪑 นั่งม้านั่ง (ซ้ายบน)', x: 39, y: 40, bubble: 'นั่งพักชมวิวริมน้ำพุ ☕' },
  { id: 'bench-ne', kind: 'sit', label: '🪑 นั่งม้านั่ง (ขวาบน)', x: 61, y: 40, bubble: 'นั่งส่องกราฟสบายๆ ริมลาน 📈' },
  { id: 'bench-sw', kind: 'sit', label: '🪑 นั่งม้านั่ง (ซ้ายล่าง)', x: 39, y: 58, bubble: 'นั่งรอดูสัญญาณ Stage 2 ✨' },
  { id: 'bench-se', kind: 'sit', label: '🪑 นั่งม้านั่ง (ขวาล่าง)', x: 62, y: 58, bubble: 'พักสายตา เตรียมแผน 2R 🎯' },
  { id: 'cafe', kind: 'cafe', label: '☕ จิบกาแฟระเบียงลาน', x: 20, y: 74, bubble: 'จิบกาแฟอุ่นๆ รอตลาดเปิด ☕✨' },
  { id: 'bell', kind: 'bell', label: '🔔 ลั่นระฆังเปิดตลาด', x: 78, y: 26, bubble: '🔔 ลั่นระฆังเปิดตลาด! ขอให้เขียวทั้งพอร์ต!' },
  { id: 'fountain', kind: 'wish', label: '⛲ น้ำพุเสี่ยงทาย', x: 50, y: 49, bubble: '' },
  { id: 'gazebo', kind: 'gazebo', label: '📚 ศาลาอ่านแผน 2R', x: 79, y: 76, bubble: 'กำลังอ่านแผนเทรด 2R ในศาลาซากุระ 🌸' },
];

const TRADER_FORTUNES = [
  '🌟 ดวงเทรดวันนี้: เจอหุ้น Stage 2 ต้นเทรนด์ — คุม SL เป๊ะ มีลุ้นทะลุ 2R!',
  '🍀 ดวงเทรดวันนี้: ใจเย็นรอดูแท่งปิด ไม่ไล่ราคา — พอร์ตนิ่งกำไรยั่งยืน!',
  '🔥 ดวงเทรดวันนี้: จังหวะ DR หุ้นโลก & หุ้นไทยปันผลเด่น — เช็ก Fair Value ก่อนเข้า!',
  '💎 ดวงเทรดวันนี้: รักษาวินัย Position Sizing 1% ต่อไม้ — ชนะระยะยาวแน่นอน!',
  '🎯 ดวงเทรดวันนี้: โฟกัสแค่ 2-3 ตัวที่ชัดที่สุด ไม่ต้องเฝ้าทั้งกระดาน!',
];

function playPlazaChime(kind = 'ding') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = kind === 'bell' ? [523.25, 659.25, 1046.5] : kind === 'wish' ? [587.33, 880, 1174.66] : [660, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'bell' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + (kind === 'bell' ? 1.1 : 0.45));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 1.2);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch {}
}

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
const CROWD_EMBLEMS = ['🌱', '🥉', '🥈', '🥇', '💎', '👑'];

function generateCrowdSimulation(count = 94) {
  const list = [];
  const charIds = characters.map(c => c.id);
  const costIds = costumes.map(c => c.id);
  const hats = gear.filter(item => item.slot === 'hat');
  const hands = gear.filter(item => item.slot === 'hand');
  const petIds = ['none', 'none', 'cat', 'owl', 'bull'];
  for (let i = 0; i < count; i++) {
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
      rank: { emblem: CROWD_EMBLEMS[i % CROWD_EMBLEMS.length] },
      appearance: { character, hat: hats[i % hats.length].id,
        hand: hands[(i + 3) % hands.length].id, job: 'explorer', costume, pose: 'standing', pet, title: 'นักเดินทางมือใหม่' },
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

function roRoomVisual(room) {
  const answered = room.status === 'answered' || room.replyCount > 0;
  if (room.status === 'claimed') {
    return { cls: styles.roSignBoardClaimed, label: '🔵 GM กำลังคุย', tone: '#38bdf8' };
  }
  if (answered) {
    return { cls: styles.roSignBoardAnswered, label: '🟢 มีคนตอบแล้ว', tone: '#34d399' };
  }
  return { cls: styles.roSignBoardWaiting, label: '🟠 รอคน/GM ตอบ', tone: '#fbbf24' };
}

const AMBIENT_MOTES = [
  { x: 18, y: 34, delay: '0s', size: 6 },
  { x: 30, y: 58, delay: '-1.4s', size: 7 },
  { x: 47, y: 45, delay: '-2.8s', size: 6 },
  { x: 54, y: 52, delay: '-0.8s', size: 8 },
  { x: 65, y: 38, delay: '-3.5s', size: 6 },
  { x: 76, y: 56, delay: '-2.1s', size: 7 },
  { x: 41, y: 74, delay: '-4.2s', size: 6 },
  { x: 68, y: 72, delay: '-1.1s', size: 7 },
  { x: 24, y: 70, delay: '-3.0s', size: 6 },
  { x: 82, y: 42, delay: '-0.5s', size: 6 },
];

export default function TraderPlaza({ initialSnapshot, initialPanel }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const monitor = useMonitor();
  const [timeOfDay, setTimeOfDay] = useState(initialSnapshot.timeOfDay || 'night');
  const [appearance, setAppearance] = useState(initialSnapshot.viewer.appearance);
  const [zoom, setZoom] = useState(0.65);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const [mobileTools, setMobileTools] = useState(false);
  const [mobilePanel, setMobilePanel] = useState('');
  const [mobileLabels, setMobileLabels] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const fullscreenButtonRef = useRef(null);
  const [scrollLocked, setScrollLocked] = useState(true);
  const [cam, setCam] = useState({ x: 0, y: 0 });
  const [draggingCam, setDraggingCam] = useState(false);
  const [crowdTest, setCrowdTest] = useState(false);
  const [selectPlayers, setSelectPlayers] = useState(false);
  const [ambientFx, setAmbientFx] = useState(true);
  const [newsSpeaking, setNewsSpeaking] = useState(false);
  const [eventModalTab, setEventModalTab] = useState(null); // null | 'quests' | 'petcare' | 'shop' | 'guide'
  const [quickPetting, setQuickPetting] = useState(false);

  // Walkable character position (% of 3200x2100 world)
  const [pos, setPos] = useState({ x: 56, y: 65 });
  const [facing, setFacing] = useState('right');
  const [livePose, setLivePose] = useState(initialSnapshot.viewer.appearance?.pose || 'standing');
  const [walking, setWalking] = useState(false);
  const [walkTarget, setWalkTarget] = useState(null);
  const [activeEmote, setActiveEmote] = useState('');
  const [cityPanel, setCityPanel] = useState(null);
  const [onlineCount, setOnlineCount] = useState(initialSnapshot.onlineCount ?? 0);
  const [liveWalkers, setLiveWalkers] = useState(initialSnapshot.liveWalkers || []);
  const broadcastSeq = useRef(0);
  const [broadcasts, setBroadcasts] = useState([]);
  const activeBroadcast = broadcasts[0];
  const finishBroadcast = useCallback(() => setBroadcasts(items => items.slice(1)), []);
  const [shouts, setShouts] = useState(initialSnapshot.liveShouts || []);
  const [sayText, setSayText] = useState('');
  const [chatLogOpen, setChatLogOpen] = useState(true);
  const [bellRipple, setBellRipple] = useState(null);
  const [gmAlert, setGmAlert] = useState('');
  const prevMyRoomStateRef = useRef(null);

  // Modals & Drawers
  const [wardrobeOpen, setWardrobeOpen] = useState(initialPanel === 'gear' ? 'gear' : false);
  const [shareOpen, setShareOpen] = useState(false);
  const [gmModalOpen, setGmModalOpen] = useState(false);
  const [inspectResident, setInspectResident] = useState(null);
  const [activeStall, setActiveStall] = useState(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [questTarget, setQuestTarget] = useState(null);
  const [focusReward, setFocusReward] = useState(null);
  const [navigation, setNavigation] = useState(null);
  useEffect(() => {
    if (!navigation) return;
    const target = document.getElementById(navigation.id);
    if (!target) return;
    const header = document.querySelector('header.' + styles.topbar);
    const top = target.getBoundingClientRect().top + window.scrollY - (header?.offsetHeight || 0) - 12;
    target.focus({ preventScroll: true });
    window.scrollTo({ top, behavior: 'instant' });
  }, [navigation]);
  const [roModal, setRoModal] = useState(null);
  const [roRooms, setRoRooms] = useState(initialSnapshot.roRooms || []);
  const [checkingIn, setCheckingIn] = useState(false);
  const [voting, setVoting] = useState(false);
  const [claimingDrop, setClaimingDrop] = useState(false);
  const [notice, setNotice] = useState('');
  const [ideaSearch, setIdeaSearch] = useState('');
  const [coinTopupReturn, setCoinTopupReturn] = useState(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const checkout = url.searchParams.get('coinTopup');
    if (!['returned', 'cancelled'].includes(checkout)) return;
    url.searchParams.delete('coinTopup');
    url.searchParams.set('district','fountain');
    window.history.replaceState(window.history.state, '', url);
    setEventModalTab('shop');
    setCoinTopupReturn(checkout);
  }, []);

  const viewportRef = useRef(null);
  const worldCanvasRef = useRef(null);
  const walkTimerRef = useRef(null);
  const emoteTimerRef = useRef(null);
  const visitorIdRef = useRef(null);
  const dragRef = useRef(null);
  const keyMoveAt = useRef(0);
  const suppressClickRef = useRef(false);
  const camRef = useRef(cam);
  camRef.current = cam;
  const posRef = useRef(pos);
  posRef.current = pos;

  const viewer = snapshot.viewer;
  const journal = useCityJournal(viewer);
  const simCrowd = useMemo(() => (crowdTest ? generateCrowdSimulation(94) : []), [crowdTest]);

  // Attach YOUR own open chatroom directly above YOUR OWN walking character's head!
  const myOpenRoom = useMemo(
    () => roRooms.find(r => r.own && r.status !== 'closed') || null,
    [roRooms]
  );
  const myOpenRoomRef = useRef(myOpenRoom);
  myOpenRoomRef.current = myOpenRoom;

  const otherRoRooms = useMemo(
    () => roRooms.filter(r => !r.own && r.status !== 'closed'),
    [roRooms]
  );

  // Clamp camera offset so map centers cleanly at 40% and never leaves dead space when zoomed in
  const clampCamera = useCallback((rawX, rawY, z = zoomRef.current) => {
    const vp = viewportRef.current;
    if (!vp) return { x: 0, y: 0 };
    const mapW = WORLD_W * z;
    const mapH = WORLD_H * z;
    const vpW = vp.clientWidth;
    const vpH = vp.clientHeight;
    const x = mapW <= vpW
      ? Math.round((vpW - mapW) / 2)
      : -Math.max(0, Math.min(mapW - vpW, -rawX));
    const y = mapH <= vpH
      ? Math.round((vpH - mapH) / 2)
      : -Math.max(0, Math.min(mapH - vpH, -rawY));
    return { x, y };
  }, []);

  const centerCameraOn = useCallback((xPct, yPct, z = zoomRef.current) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const mapW = WORLD_W * z;
    const mapH = WORLD_H * z;
    const rawX = vp.clientWidth / 2 - (xPct / 100) * mapW;
    const rawY = vp.clientHeight / 2 - (yPct / 100) * mapH;
    setCam(clampCamera(rawX, rawY, z));
  }, [clampCamera]);

  // Keep character visible smoothly ONLY when walking near the viewport edge (no jarring jumps!)
  const keepInView = useCallback((xPct, yPct) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const mapW = WORLD_W * zoom;
    const mapH = WORLD_H * zoom;
    const vpW = vp.clientWidth;
    const vpH = vp.clientHeight;
    const px = (xPct / 100) * mapW;
    const py = (yPct / 100) * mapH;
    const cur = camRef.current;
    let nextX = cur.x;
    let nextY = cur.y;
    const padX = Math.min(130, vpW * 0.2);
    const padY = Math.min(115, vpH * 0.2);

    if (mapW > vpW) {
      const screenX = px + cur.x;
      if (screenX < padX) nextX = padX - px;
      else if (screenX > vpW - padX) nextX = vpW - padX - px;
    }
    if (mapH > vpH) {
      const screenY = py + cur.y;
      if (screenY < padY) nextY = padY - py;
      else if (screenY > vpH - padY) nextY = vpH - padY - py;
    }
    const clamped = clampCamera(nextX, nextY, zoom);
    if (clamped.x !== cur.x || clamped.y !== cur.y) {
      setCam(clamped);
    }
  }, [zoom, clampCamera]);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 820px)');
    const adapt = () => setScrollLocked(!mobile.matches);
    if (mobile.matches) setZoom(.46);
    adapt();
    mobile.addEventListener('change', adapt);
    return () => mobile.removeEventListener('change', adapt);
  }, []);

  useMapGestures({ viewportRef, worldCanvasRef, clampCamera, setCam, setZoom, dragRef, setDraggingCam });

  useEffect(() => {
    const observer = new ResizeObserver(() => centerCameraOn(posRef.current.x, posRef.current.y));
    observer.observe(viewportRef.current);
    return () => observer.disconnect();
  }, [centerCameraOn]);

  function leaveFullscreen() {
    setFullscreen(false);
    if (document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {});
    fullscreenButtonRef.current?.focus({ preventScroll: true });
  }

  function enterFullscreen() {
    setFullscreen(true);
    // Mobile browsers without the Fullscreen API use the same viewport-filling layout.
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function changed() { if (!document.fullscreenElement) leaveFullscreen(); }
    function key(event) { if (event.key === 'Escape') leaveFullscreen(); }
    document.addEventListener('fullscreenchange', changed);
    window.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('fullscreenchange', changed);
      window.removeEventListener('keydown', key);
      if (document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {});
    };
  }, [fullscreen]);

  useEffect(() => {
    try {
      let vid = sessionStorage.getItem('nugaom_visitor_id');
      if (!vid) {
        vid = `v_${browserId().replace(/-/g, '').slice(0, 16)}`;
        sessionStorage.setItem('nugaom_visitor_id', vid);
      }
      visitorIdRef.current = vid;
    } catch {
      visitorIdRef.current = `v_${Math.random().toString(36).slice(2, 14)}`;
    }
  }, []);

  useEffect(() => {
    if (viewer.authenticated && viewer.hasSavedAvatar) return;
    try {
      const raw = localStorage.getItem(PLAZA_DRAFT_KEY);
      if (!raw) return;
      const savedDraft = JSON.parse(raw);
      if (!savedDraft || typeof savedDraft !== 'object' || Array.isArray(savedDraft)) return;
      const restored = { ...initialSnapshot.viewer.appearance, ...savedDraft };
      if (!validAppearance(restored)) return;
      const look = restrictGmLook(normalizeAppearance(restored), viewer.gmKind);
      setAppearance(look);
      setLivePose(look.pose);
      if (viewer.authenticated && !viewer.hasSavedAvatar) {
        setWardrobeOpen(true);
        setNotice('นำตัวละครที่คุณแต่งไว้กลับมาให้แล้ว — กด "สวมชุดและบันทึกเข้าลาน" ได้เลยครับ!');
      }
    } catch {}
  }, [viewer.authenticated, viewer.hasSavedAvatar, viewer.gmKind, initialSnapshot.viewer.appearance]);

  const monitorRef = useRef(monitor);
  monitorRef.current = monitor;
  const spokenBroadcastSeqsRef = useRef(new Set());

  const speakBroadcast = useCallback((item, manual = false) => {
    if (!item?.body) return;
    const body = String(item.body).trim();
    if (!body) return;
    const seq = Number(item.seq);
    if (!manual && Number.isFinite(seq) && seq > 0) {
      if (spokenBroadcastSeqsRef.current.has(seq)) return;
      spokenBroadcastSeqsRef.current.add(seq);
      // GM broadcasts (cost === 0) are already spoken globally by MonitorProvider across all pages.
      // Play only the subtle plaza chime here so the voice NEVER speaks twice!
      if (item.cost === 0) {
        playPlazaChime('bell');
        return;
      }
    }
    const rawAlias = String(item.alias || 'หนุ่ย').trim().replace(/^(?:GM|จีเอ็ม)\s*/i, '');
    const gmName = !rawAlias || rawAlias === 'ทีมงาน' ? 'หนุ่ย' : rawAlias;
    const script = item.cost === 0
      ? `จีเอ็ม${gmName} บอกว่า[[PAUSE:500]]${body}`
      : `${rawAlias || 'สมาชิก'} บอกว่า[[PAUSE:500]]${body}`;
    playPlazaChime('bell');
    const mon = monitorRef.current;
    if (mon?.speak) {
      mon.speak(script, () => {}, () => true, manual ? `plaza-replay:${seq || Date.now()}` : `gm-broadcast:${seq || Date.now()}`);
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(script.replace(/\[\[PAUSE:\d+\]\]/g, ' '));
        u.lang = 'th-TH';
        window.speechSynthesis.speak(u);
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (!activeBroadcast) return;
    if (soundPreference(window.localStorage)) {
      speakBroadcast(activeBroadcast, false);
    }
  }, [activeBroadcast?.seq, speakBroadcast]);

  const presenceQueue = useRef(Promise.resolve());
  const moveRevision = useRef(0);
  const readRevision = useRef(0);
  const lastApplied = useRef(0);
  const applyPresence = useCallback((revision, data) => {
    if (revision < lastApplied.current) return;
    lastApplied.current = revision;
    setLiveWalkers(data.walkers || []);
    setOnlineCount(data.onlineCount);
    if (Array.isArray(data.shouts)) setShouts(data.shouts);
  }, []);

  const syncPresence = useCallback((nextPos, nextFacing, nextEmote = '', customBubble = null, extra = {}) => {
    const vid = visitorIdRef.current;
    if (!viewer.authenticated && !vid) return Promise.resolve(false);
    const version = ++moveRevision.current;
    const payload = {
      visitorId: vid, x: nextPos.x, y: nextPos.y, facing: nextFacing,
      pose: extra.pose ?? livePose, emote: nextEmote, bubble: customBubble ?? appearance.bubble,
      alias: (extra.look ?? appearance).alias || viewer.displayName || 'ผู้เยี่ยมชม',
      appearance: extra.look ?? appearance,
      ...(extra.say ? { say: extra.say, sayKind: extra.sayKind || 'say' } : {}),
    };
    async function send() {
      // Collapse unsent footsteps on a slow connection, but retain each chat,
      // emote, wardrobe change and the presence acknowledgement for a discovery.
      if (version !== moveRevision.current && !nextEmote && !extra.say && !extra.ensure && !extra.look) return false;
      const revision = ++readRevision.current;
      try {
        const res = await fetch('/api/community/presence', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload), signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return false;
        applyPresence(revision, await res.json());
        return true;
      } catch { return false; }
    }
    presenceQueue.current = presenceQueue.current.then(send);
    return presenceQueue.current;
  }, [viewer.authenticated, viewer.displayName, appearance, livePose, applyPresence]);

  const heartbeat = useRef(null);
  heartbeat.current = () => syncPresence(posRef.current, facing);
  useEffect(() => {
    const beat = () => { if (!document.hidden) heartbeat.current(); };
    beat();
    const timer = setInterval(beat, 45000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [viewer.memberId]);

  useEffect(() => {
    const selfId = viewer.authenticated ? `m:${viewer.memberId}` : (visitorIdRef.current ? `g:${visitorIdRef.current}` : '');
    let stopped = false;
    const tick = async () => {
      if (document.hidden) return;
      const revision = ++readRevision.current;
      try {
        const [presRes, roRes] = await Promise.all([
          fetch(`/api/community/presence?self=${encodeURIComponent(selfId)}&afterBroadcast=${broadcastSeq.current}`, { cache: 'no-store' }),
          fetch('/api/community/ro-rooms', { cache: 'no-store' }),
        ]);
        if (presRes.ok) {
          const data = await presRes.json();
          if (stopped) return;
          const incoming = (data.broadcasts || []).filter(item => item.seq > broadcastSeq.current);
          if (incoming.length) {
            broadcastSeq.current = incoming.at(-1).seq;
            setBroadcasts(items => [...items, ...incoming]);
          }
          applyPresence(revision, data);
        }
        if (roRes.ok) {
          const roData = await roRes.json();
          setRoRooms(roData.rooms || []);
        }
      } catch {}
    };
    tick();
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') tick();
    }, 8000);
    return () => {
      stopped = true;
      clearInterval(id);
      clearTimeout(walkTimerRef.current);
      clearTimeout(emoteTimerRef.current);
    };
  }, [viewer.authenticated, viewer.memberId, applyPresence]);

  // Chime & live notification banner whenever a GM knocks on or replies to your open head room!
  useEffect(() => {
    if (!myOpenRoom) {
      prevMyRoomStateRef.current = null;
      return;
    }
    const prev = prevMyRoomStateRef.current;
    if (prev && prev.id === myOpenRoom.id) {
      if (prev.status === 'waiting' && myOpenRoom.status === 'claimed') {
        playPlazaChime('ding');
        setGmAlert(`🚪 ${myOpenRoom.claimedByLabel || 'ทีม GM'} เคาะห้อง "${myOpenRoom.title}" แล้ว!`);
      } else if (myOpenRoom.replyCount > prev.replyCount) {
        playPlazaChime('ding');
        setGmAlert(`💬 มีคำตอบใหม่ในห้อง "${myOpenRoom.title}" (${myOpenRoom.replyCount} ตอบ)`);
      }
    }
    prevMyRoomStateRef.current = { id: myOpenRoom.id, status: myOpenRoom.status, replyCount: myOpenRoom.replyCount };
  }, [myOpenRoom]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = (gmAlert ? '(1) ' : '') + 'NUGAOM WORLD 2.0 · ย่านลานน้ำพุ';
  }, [gmAlert]);

  const walkTo = useCallback((nx, ny, { pan = 'edge', targetPose = 'standing', customBubble = null, extra = {} } = {}) => {
    const x = Math.max(5, Math.min(95, Number(nx.toFixed(1))));
    const y = Math.max(14, Math.min(93, Number(ny.toFixed(1))));
    const nextFacing = x < posRef.current.x ? 'left' : x > posRef.current.x ? 'right' : facing;
    setFacing(nextFacing);
    setPos({ x, y });
    setLivePose(targetPose);
    setWalkTarget({ x, y, key: Date.now() });
    setWalking(true);
    clearTimeout(walkTimerRef.current);
    walkTimerRef.current = setTimeout(() => setWalking(false), WALK_DURATION_MS);
    if (pan === true || pan === 'center') centerCameraOn(x, y);
    else if (pan === 'edge') keepInView(x, y);
    syncPresence({ x, y }, nextFacing, extra.emote || '', customBubble, { ...extra, pose: targetPose });

    // If you have an open chatroom floating on your head, move it with you!
    if (myOpenRoomRef.current?.id) {
      fetch('/api/community/ro-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'move', roomId: myOpenRoomRef.current.id, x, y }),
      }).catch(() => {});
    }
  }, [facing, centerCameraOn, keepInView, syncPresence]);

  function visitCitySite(id) {
    const site = citySites[id];
    journal.clearError();
    walkTo(site.x + 1.5, site.y + 1.4, { pan: 'center' });
    setCityPanel(id);
  }

  function restAtBench(pose) {
    setCityPanel(null);
    walkTo(citySites.bench.x, citySites.bench.y - 0.3, { pan: 'center', targetPose: pose });
    viewportRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    viewportRef.current?.focus({ preventScroll: true });
  }

  const handleInteractProp = prop => {
    if (prop.kind === 'sit' || prop.kind === 'cafe') {
      setAppearance(prev => ({ ...prev, pose: 'seated', bubble: prop.bubble }));
      walkTo(prop.x, prop.y, { pan: 'edge', targetPose: 'seated', customBubble: prop.bubble, extra: { emote: prop.kind === 'cafe' ? 'coffee' : '' } });
      setNotice(`${prop.label} — ตัวละครเดินมานั่งพักเรียบร้อยแล้ว (แตะพื้นหรือกดลูกศรเพื่อลุกเดินต่อ)`);
      return;
    }
    if (prop.kind === 'bell') {
      playPlazaChime('bell');
      setBellRipple({ x: prop.x, y: prop.y, key: Date.now() });
      setAppearance(prev => ({ ...prev, bubble: prop.bubble }));
      walkTo(prop.x - 2, prop.y + 4, { pan: 'edge', targetPose: 'standing', customBubble: prop.bubble, extra: { emote: 'bull', say: prop.bubble, sayKind: 'event' } });
      setNotice('🔔 ลั่นระฆังเปิดตลาดดังกังวานทั่วลาน! ขอให้พอร์ตเขียวสดใสครับ');
      return;
    }
    if (prop.kind === 'wish') {
      playPlazaChime('wish');
      const fortune = TRADER_FORTUNES[Math.floor(Math.random() * TRADER_FORTUNES.length)];
      setAppearance(prev => ({ ...prev, bubble: fortune.slice(0, 60) }));
      walkTo(prop.x, prop.y + 9, { pan: 'edge', targetPose: 'standing', customBubble: fortune.slice(0, 60), extra: { emote: 'fire', say: `⛲ อธิษฐานน้ำพุ: ${fortune}`, sayKind: 'event' } });
      setNotice(fortune);
      return;
    }
    if (prop.kind === 'gazebo') {
      if (fullscreen) leaveFullscreen();
      setAppearance(prev => ({ ...prev, pose: 'seated', bubble: prop.bubble }));
      walkTo(prop.x, prop.y, { pan: 'edge', targetPose: 'seated', customBubble: prop.bubble });
      setNotice('📚 นั่งพักที่ศาลาอ่านแผน 2R — พาคุณลงไปดูแผนเทรดเพื่อนสมาชิกด้านล่างครับ');
      setTimeout(() => document.getElementById('plaza-ideas-board')?.scrollIntoView({ behavior: 'smooth' }), 450);
    }
  };

  const handleQuickSaySubmit = e => {
    e.preventDefault();
    const clean = sayText.trim();
    if (!clean) return;
    const shortBubble = clean.slice(0, 60);
    setAppearance(prev => ({ ...prev, bubble: shortBubble }));
    setShouts(prev => [
      ...prev.slice(-17),
      {
        id: `local-${Date.now()}`,
        senderId: viewer.authenticated ? `m:${viewer.memberId}` : 'self',
        alias: appearance.alias?.trim() || viewer.displayName || 'นักเดินทาง (คุณ)',
        level: viewer.level || 1,
        isVip: viewer.isVip || false,
        text: clean,
        x: posRef.current.x,
        y: posRef.current.y,
        kind: 'say',
        createdAt: Date.now(),
      },
    ]);
    syncPresence(posRef.current, facing, 'wave', shortBubble, { say: clean, pose: livePose });
    setSayText('');
  };

  const handleSendHeart = person => {
    playPlazaChime('ding');
    const msg = `❤️ ส่งหัวใจทักทายคุณ ${person.alias}!`;
    setAppearance(prev => ({ ...prev, bubble: msg.slice(0, 60) }));
    syncPresence(posRef.current, facing, 'wave', msg.slice(0, 60), { say: msg, sayKind: 'event', pose: livePose });
    setNotice(`ส่งหัวใจทักทาย ${person.alias} เรียบร้อยแล้ว ❤️`);
    setInspectResident(null);
  };

  // Arrow keys ONLY (no WASD so Thai keyboard layout never conflicts; prevents page scroll!)
  useEffect(() => {
    const onKey = e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (cityPanel || wardrobeOpen || shareOpen || gmModalOpen || inspectResident || roModal || eventModalTab) return;
      const step = 4.2;
      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else return;
      e.preventDefault();
      if (e.repeat && performance.now() - keyMoveAt.current < 450) return;
      keyMoveAt.current = performance.now();
      walkTo(posRef.current.x + dx, posRef.current.y + dy, { pan: 'edge' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [walkTo, cityPanel, wardrobeOpen, shareOpen, gmModalOpen, inspectResident, roModal, eventModalTab]);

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

  const shoutNewsInPlaza = article => {
    const text = `📰 ${article.title}`.slice(0, 60);
    setAppearance(prev => ({ ...prev, bubble: text }));
    syncPresence(posRef.current, facing, 'wave', text);
    setNotice('ยกหัวข้อข่าวสดขึ้นป้ายคำพูดบนหัวของคุณแล้ว!');
  };

  const handleStallClick = stall => {
    if (fullscreen) leaveFullscreen();
    if (stall.kind === 'news_event' || stall.id === 'news_event') {
      document.getElementById('plaza-news-events')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setSupportOpen(false);
    setActiveStall(stall);
    setNavigation({ id: 'plaza-room-drawer' });
  };

  function openCoach() {
    if (fullscreen) leaveFullscreen();
    setGmModalOpen(false);
    setActiveStall(null);
    setSupportOpen(true);
    setNavigation({ id: 'plaza-room-drawer' });
  }

  function startQuest(id) {
    setEventModalTab(null);
    setQuestTarget(id);
    if (id === 'daily_poll') setNavigation({ id: 'plaza-market-poll' });
    if (id === 'daily_social') {
      const lounge = snapshot.stalls.find(stall => stall.id === 'lounge' && !stall.locked);
      if (viewer.canPost && lounge) handleStallClick(lounge);
      else openCoach();
    }
  }

  function returnToReward() {
    setFocusReward(questTarget);
    setQuestTarget(null);
    setEventModalTab('quests');
    refreshPlaza();
  }

  function returnAction(id) {
    if (questTarget !== id) return null;
    const ready = snapshot.economy?.claimables?.find(q => q.id === id)?.ready;
    return <button type="button" className={ready ? styles.btnPrimary : styles.btnGhost} onClick={returnToReward}>
      {ready ? '🎁 กลับไปรับเหรียญ' : '← กลับบอร์ดภารกิจ'}
    </button>;
  }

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
    if (!room.own) {
      walkTo(Math.min(92, room.x + 4.5), room.y, { pan: true });
    }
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

  useEffect(() => {
    if (coinTopupReturn !== 'returned' || eventModalTab !== 'shop') return;
    const checks = [2000, 7000, 15000, 30000].map(delay => setTimeout(refreshPlaza, delay));
    return () => checks.forEach(clearTimeout);
  }, [coinTopupReturn, eventModalTab, refreshPlaza]);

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
        await refreshPlaza();
      } else {
        setNotice('บันทึกโหวตไม่สำเร็จ กรุณาลองอีกครั้ง');
      }
    } catch {
      setNotice('เชื่อมต่อไม่สำเร็จ กรุณาลองโหวตอีกครั้ง');
    } finally {
      setVoting(false);
    }
  }

  async function handleClaimSupplyDrop() {
    const drop = snapshot.economy?.supplyDrop;
    if (drop?.spot) {
      walkTo(drop.spot.x, drop.spot.y, { pan: 'center', customBubble: '+5 🪙!' });
    }
    if (!viewer.authenticated) {
      setNotice('เข้า LINE 1 คลิกเพื่อเก็บกล่องเสบียง +5 🪙 ฟรีวันละ 3 รอบ!');
      return;
    }
    if (claimingDrop || drop?.claimed) return;
    setClaimingDrop(true);
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'supply_drop' }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        playPlazaChime('ding');
        setSnapshot(prev => ({
          ...prev,
          economy: data.economy || { ...prev.economy, balance: data.balance },
          viewer: { ...prev.viewer, coins: data.balance },
        }));
        setNotice(data.alreadyClaimed ? 'รับกล่องเสบียงรอบนี้ไปแล้ว รอเปิดรอบถัดไปได้เลย' : `${data.tip} (ยอดรวม 🪙 ${data.balance})`);
      } else {
        setNotice('เปิดกล่องเสบียงไม่สำเร็จ กรุณาลองอีกครั้ง');
      }
    } catch {
      setNotice('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setClaimingDrop(false);
    }
  }

  async function handleQuickPet() {
    if (!viewer.authenticated) {
      setEventModalTab('petcare');
      return;
    }
    if (quickPetting) return;
    setQuickPetting(true);
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pet_care', petAction: 'pet' }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        playPlazaChime('ding');
        setActiveEmote('❤️');
        setTimeout(() => setActiveEmote(''), 1800);
        setSnapshot(prev => ({
          ...prev,
          economy: data.economy || prev.economy,
          petCompanion: data.pet || prev.petCompanion,
          topPets: data.topPets || prev.topPets,
          viewer: { ...prev.viewer, coins: data.balance ?? prev.viewer.coins },
        }));
        setNotice(data.feedback || 'ลูบหัวน้องคู่ใจเรียบร้อย! ♥');
      } else {
        setEventModalTab('petcare');
      }
    } catch {
      setNotice('เชื่อมต่อไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      setQuickPetting(false);
    }
  }

  const displayedResidents = useMemo(() => {
    const byId = new Map();
    const roomOwners = new Set(otherRoRooms.map(room => room.ownerId));
    for (const r of snapshot.residents || []) byId.set(r.id, r);
    for (const w of liveWalkers) {
      byId.set(w.id.startsWith('m:') ? w.id.slice(2) : w.id, {
        ...w,
        badge: w.isGuest ? 'ผู้เยี่ยมชม' : w.isVip ? 'PRO VIP' : 'ออนไลน์',
        rank: { emblem: w.isVip ? '💎' : '🌱' },
        appearance: w.appearance || { costume: w.costume, title: w.title },
      });
    }
    for (const s of simCrowd) byId.set(s.id, s);
    for (const owner of roomOwners) byId.delete(owner);
    return [...byId.values()].slice(0, Math.max(0, 98 - otherRoRooms.length));
  }, [snapshot.residents, liveWalkers, simCrowd, otherRoRooms]);

  const liveById = useMemo(() => new Map(liveWalkers.map(w => [w.id, w])), [liveWalkers]);
  const compactCrowd = displayedResidents.length > 24;
  const nearbyCount = useMemo(
    () => liveWalkers.filter(r => Math.hypot(r.x - pos.x, r.y - pos.y) <= 22).length,
    [liveWalkers, pos.x, pos.y]
  );
  const totalUnread = (snapshot.stalls || []).reduce((sum, s) => sum + (s.unread || 0), 0);
  const mySprite = spritePath({ ...appearance, pose: livePose });
  const myPetSprite = petSpritePath(appearance.pet);
  const myAlias = appearance.alias?.trim() || viewer.displayName || 'นักเดินทาง (คุณ)';
  const myJob = jobMeta(appearance.job);
  const canAdvanceFromNovice = viewer.authenticated && myJob.id === 'novice' && isJobUnlocked('explorer', { level: viewer.level, isVip: viewer.isVip, isGm: viewer.isGm });
  const myRankEmblem = viewer.rank?.emblem || '🌱';
  const xpPct = Math.round(((viewer.progress || 0) / 3) * 100);

  const poll = snapshot.dailyPoll || { bull: 0, bear: 0, sideway: 0, total: 0, myVote: null };
  const bullPct = poll.total ? Math.round((poll.bull / poll.total) * 100) : 50;
  const bearPct = poll.total ? Math.round((poll.bear / poll.total) * 100) : 25;
  const sidePct = poll.total ? Math.max(0, 100 - bullPct - bearPct) : 25;
  const myRoomVis = myOpenRoom ? roRoomVisual(myOpenRoom) : null;

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.brand} href="/">
          <Image src="/nugaom-mascot.png" width={38} height={38} alt="Nugaom AI Pick" />
          <span>
            <strong>Nugaom AI Pick</strong>
            <small>NUGAOM WORLD · ลานนักเทรด</small>
          </span>
        </Link>
        <div className={styles.topActions}>
          <Link className={styles.btnGhost} href="/community">⚓ ไปท่าเรือนักลงทุน</Link>
          <SmartBackLink fallback="/thai" currentPathname="/community" className={styles.btnGhost} />
          {viewer.authenticated && (
            <button type="button" className={styles.btnGhost} onClick={() => setEventModalTab('shop')} title="เปิดร้านแลกเหรียญ & ภารกิจรับเหรียญ">
              🪙 {snapshot.economy?.balance ?? viewer.coins ?? 0} เหรียญ
              {(snapshot.economy?.readyCount || 0) > 0 && (
                <span style={{ marginLeft: 4, padding: '1px 6px', borderRadius: 999, background: '#ef4444', color: '#fff', fontSize: 10.5, fontWeight: 800 }}>
                  +{snapshot.economy.readyCount}
                </span>
              )}
            </button>
          )}
          {viewer.isTeam && (
            <Link href="/team" className={styles.btnGhost}>🛠️ กล่องงานทีม</Link>
          )}
          <Link href="/open-account" className={styles.btnVip}>🎁 เปิดพอร์ต VIP ฟรี</Link>
          {viewer.authenticated ? (
            <Link href="/account" className={styles.btnGhost}>
              {myRankEmblem} บัญชี ({viewer.planName}) →
            </Link>
          ) : (
            <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>💚 เข้า LINE (ฟรี 7 วัน)</a>
          )}
        </div>
      </header>

      <main className={styles.container}>
        <MarketNavigation current="community" />

        <CityWelcome step={journal.step} guest={!viewer.authenticated} onCareer={() => setWardrobeOpen('class')}
          onJournal={() => { journal.clearError(); setCityPanel('journal'); }} onWardrobe={() => setWardrobeOpen(true)} />

        {gmAlert && myOpenRoom && (
          <div
            className={styles.noticeBanner}
            role="alert"
            style={{ background: 'rgba(245, 194, 107, 0.2)', borderColor: '#f59e0b', color: '#fef3c7' }}
          >
            <span>🔔 {gmAlert}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => {
                  setGmAlert('');
                  setRoModal({ mode: 'view', roomId: myOpenRoom.id });
                }}
              >
                💬 เปิดห้องคุยเลย
              </button>
              <button type="button" className={styles.btnGhost} onClick={() => setGmAlert('')}>ปิด</button>
            </div>
          </div>
        )}

        {notice && (
          <div className={styles.noticeBanner} role="status">
            <span>{notice}</span>
            <button type="button" className={styles.btnGhost} onClick={() => setNotice('')}>ปิด</button>
          </div>
        )}

        {/* GIANT WALKABLE 2.5D WORLD PLAZA */}
        <section className={styles.plazaFrame} aria-label="ลานนักเทรดขนาดใหญ่รองรับ 100 คน">
          <div className={styles.plazaHud}>
            <div className={styles.plazaTitleGroup}>
              <h2>{timeOfDay === 'day' ? '☀️ ลานนักเทรดยามเช้า' : '🌙 ลานนักเทรดใต้แสงจันทร์'}</h2>
              <span className={styles.livePill}>
                <span className={styles.liveDot} />
                ออนไลน์ {onlineCount} / 100 คน{crowdTest && ' · เปิดฝูงชนจำลอง'}
              </span>
              {totalUnread > 0 && <span className={styles.optionBadge}>ข้อความใหม่ {totalUnread}</span>}
            </div>

            <div className={styles.hudControls} data-expanded={mobileTools}>
              <button type="button" data-journal className={styles.btnGhost}
                onClick={() => { journal.clearError(); setCityPanel('journal'); }}>สมุดสำรวจ</button>
              <button type="button" className={styles.mobileToolbarToggle} aria-expanded={mobileTools}
                onClick={() => setMobileTools(open => !open)}>เครื่องมือลาน {mobileTools ? '▴' : '▾'}</button>
              <button type="button" className={styles.btnGhost} onClick={() => setWardrobeOpen('gear')}>🎒 หมวกและของถือ</button>
              <button type="button" className={styles.btnGhost} onClick={openCoach}>🎧 คุยกับโค้ช</button>
              <BgmPlayer timeOfDay={timeOfDay} newsSpeaking={newsSpeaking} />
              <NotificationBell />
              <SoundControl live />
              <PlazaScannerBriefs allowed={viewer.scannerBriefAccess} />
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => myOpenRoom ? setRoModal({ mode: 'view', roomId: myOpenRoom.id }) : setRoModal({ mode: 'create' })}
              >
                {myOpenRoom ? '💬 เปิดห้องบนหัวฉัน' : '💬 ตั้งห้องถามบนหัว'}
              </button>
              <button
                type="button"
                className={styles.btnGhost}
                style={{ borderColor: (snapshot.economy?.readyCount || 0) > 0 ? '#f59e0b' : undefined }}
                onClick={() => setEventModalTab('quests')}
              >
                📋 บอร์ดกิจกรรม &amp; คู่มือ
                {(snapshot.economy?.readyCount || 0) > 0 && (
                  <span style={{ marginLeft: 4, padding: '1px 6px', borderRadius: 999, background: '#ef4444', color: '#fff', fontSize: 10.5, fontWeight: 800 }}>
                    {snapshot.economy.readyCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                className={styles.btnGhost}
                onClick={() => setAmbientFx(v => !v)}
                title="เปิด/ปิดแสงหิ่งห้อยและละอองแสงในลาน"
              >
                {ambientFx ? '✨ แสงลาน: เปิด' : '✨ แสงลาน: ปิด'}
              </button>
              <button
                type="button"
                className={crowdTest ? styles.btnPrimary : styles.btnGhost}
                onClick={() => setCrowdTest(v => !v)}
              >
                {crowdTest ? '👥 ลาน 100 คน' : '👥 ทดสอบ 100 คน'}
              </button>
              <div className={styles.zoomGroup} role="group" aria-label="การคลิกบนแผนที่">
                <button type="button" aria-pressed={!selectPlayers}
                  className={`${styles.zoomBtn} ${!selectPlayers ? styles.zoomBtnActive : ''}`}
                  onClick={() => setSelectPlayers(false)}>👣 เดิน</button>
                <button type="button" aria-pressed={selectPlayers}
                  className={`${styles.zoomBtn} ${selectPlayers ? styles.zoomBtnActive : ''}`}
                  onClick={() => setSelectPlayers(true)}>👤 เลือกคน</button>
              </div>
              <button type="button" data-fullscreen ref={fullscreenButtonRef} className={styles.btnGhost} onClick={enterFullscreen}>
                ⛶ เต็มจอ
              </button>
              <button
                type="button"
                className={scrollLocked ? styles.btnGhost : styles.btnPrimary}
                onClick={() => setScrollLocked(v => !v)}
                title="ล็อกแมพไม่ให้เลื่อนเองเวลาสกรอลล์หน้าเว็บ หรือปลดล็อกเพื่อลากดูแมพ"
              >
                {scrollLocked ? '🔒 ล็อกแมพ' : '✋ ลากดูแมพ'}
              </button>
              <button type="button" className={styles.btnGhost} onClick={() => centerCameraOn(pos.x, pos.y)}>
                🎯 หาตัวฉัน
              </button>
              <button
                type="button"
                className={livePose === 'seated' ? styles.btnPrimary : styles.btnGhost}
                onClick={() => {
                  const nextPose = livePose === 'seated' ? 'standing' : 'seated';
                  setLivePose(nextPose);
                  setAppearance(prev => ({ ...prev, pose: nextPose }));
                  syncPresence(posRef.current, facing, '', null, { pose: nextPose });
                }}
              >
                {livePose === 'seated' ? '🧍 ลุกขึ้นยืน' : '🪑 นั่งพัก'}
              </button>
              <button type="button" className={styles.btnGhost} onClick={() => setTimeOfDay(t => (t === 'night' ? 'day' : 'night'))}>
                {timeOfDay === 'night' ? '☀️ กลางวัน' : '🌙 กลางคืน'}
              </button>
              <button
                type="button"
                className={canAdvanceFromNovice ? styles.btnPrimary : styles.btnGhost}
                onClick={() => setWardrobeOpen('class')}
              >
                {canAdvanceFromNovice ? '⚔️ เปลี่ยนคลาสได้แล้ว!' : '🎨 แต่งตัว & คลาส'}
              </button>
            </div>
          </div>

          <div className={`${styles.mapShell} ${fullscreen ? styles.mapFullscreen : ''}`}
            data-panel={mobilePanel} data-labels={mobileLabels}>
            <div className={styles.mobileDock} aria-label="ตัวเลือกแผนที่">
              {[['chat', 'แชต'], ['emotes', 'อีโมต'], ['map', 'แผนที่ย่อ']].map(([key, label]) => (
                <button key={key} type="button" aria-expanded={mobilePanel === key}
                  onClick={() => setMobilePanel(value => value === key ? '' : key)}>{label}</button>
              ))}
              <button type="button" aria-pressed={mobileLabels}
                onClick={() => setMobileLabels(show => !show)}>ป้ายชื่อ</button>
            </div>
            <CityJournal panel={cityPanel} journal={journal} night={timeOfDay === 'night'} walking={walking}
              onClose={() => setCityPanel(null)} onVisit={visitCitySite} onRest={restAtBench}
              onConfirmVisit={() => syncPresence(posRef.current, facing, '', null, { ensure: true })}
              onWave={() => { setCityPanel(null); triggerEmote('wave'); }} />
            {fullscreen && <button type="button" autoFocus className={styles.leaveFullscreen} onClick={leaveFullscreen}>✕ ออกจากเต็มจอ</button>}
            {activeBroadcast && <BroadcastRibbon key={activeBroadcast.seq} announcement={activeBroadcast} onFinished={finishBroadcast} onSpeak={(item) => speakBroadcast(item, true)} />}

            <div className={styles.emoteOverlay} role="toolbar" aria-label="อีโมตด่วน">
              {EMOTES.map(em => (
                <button key={em.id} type="button" className={styles.emoteBtn} onClick={() => { triggerEmote(em.id); setMobilePanel(''); }}>
                  {em.label}
                </button>
              ))}
            </div>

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
                src={timeOfDay === 'day' ? '/community/scenes/plaza-world-day-v2.webp' : '/community/scenes/plaza-world-night-v2.webp'}
                alt=""
                className={styles.miniMapBg}
              />
              <span className={`${styles.miniDot} ${styles.miniDotGm}`} style={{ left: '47%', top: '63%' }} />
              {displayedResidents.map(r => (
                <span key={`m-${r.id}`} className={styles.miniDot} style={{ left: `${r.x}%`, top: `${r.y}%` }} />
              ))}
              <span className={`${styles.miniDot} ${styles.miniDotSelf}`} style={{ left: `${pos.x}%`, top: `${pos.y}%` }} />
              <span className={styles.miniMapLabel}>MINI-MAP · ออนไลน์ {onlineCount} คน</span>
            </div>

            {/* Semi-transparent Live Plaza Chat Log Overlay */}
            <div className={styles.plazaChatLog} aria-label="แชตสดหน้าลาน">
              <div className={styles.plazaChatLogHeader}>
                <span>💬 แชตลานสด · ใกล้คุณ {nearbyCount} คน</span>
                <button
                  type="button"
                  style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
                  onClick={() => setChatLogOpen(v => !v)}
                >
                  {chatLogOpen ? 'ซ่อน ▾' : 'เปิด ▴'}
                </button>
              </div>
              {chatLogOpen && (
                <div className={styles.plazaChatLogBody}>
                  {shouts.length > 0 ? (
                    shouts.slice(-6).map(s => (
                      <div key={s.id}>
                        <strong style={{ color: s.isVip ? '#fde68a' : '#6ee7b7' }}>{s.alias}</strong>
                        <span style={{ color: '#64748b' }}> (Lv.{s.level}): </span>
                        <TickerMessageBody text={s.text} compact />
                      </div>
                    ))
                  ) : (
                    <span style={{ color: '#94a3b8' }}>พิมพ์พูดคุยด้านล่าง หรือพิมพ์ $PTT #NVDA80 เพื่อแชร์การ์ดหุ้นสด!</span>
                  )}
                </div>
              )}
            </div>

            <div
              ref={viewportRef}
              tabIndex={0}
              aria-label="แผนที่ลานนักเทรด ใช้บวกหรือลบเพื่อซูม และลูกศรเพื่อเดิน"
              style={{ '--walk-duration': `${WALK_DURATION_MS}ms` }}
              className={`${styles.viewportWrap} ${!scrollLocked ? styles.viewportPanMode : ''} ${draggingCam ? styles.viewportPanDragging : ''}`}
              onPointerDown={e => {
                if (scrollLocked || !e.isPrimary || e.button !== 0) return;
                if (e.pointerType !== 'touch' && e.target.closest('button, [data-interactive="1"]')) return;
                dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false };
              }}
              onPointerMove={e => {
                const drag = dragRef.current;
                if (!drag || drag.pointerId !== e.pointerId) return;
                const dx = e.clientX - drag.startX;
                const dy = e.clientY - drag.startY;
                if (!drag.moved) {
                  if (Math.hypot(dx, dy) <= 6) return;
                  // Start from the visible camera position if the map is still following a walk.
                  const transform = getComputedStyle(worldCanvasRef.current).transform;
                  const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
                  drag.camX = matrix.m41;
                  drag.camY = matrix.m42;
                  drag.moved = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDraggingCam(true);
                }
                setCam(clampCamera(drag.camX + dx, drag.camY + dy));
              }}
              onClickCapture={event => {
                if (suppressClickRef.current) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }}
              onPointerUp={e => {
                if (dragRef.current?.pointerId !== e.pointerId) return;
                if (dragRef.current.moved) {
                  suppressClickRef.current = true;
                  setTimeout(() => { suppressClickRef.current = false; }, 60);
                }
                dragRef.current = null;
                setDraggingCam(false);
              }}
              onPointerCancel={e => {
                if (dragRef.current?.pointerId !== e.pointerId) return;
                dragRef.current = null;
                setDraggingCam(false);
              }}
              onPointerLeave={e => {
                if (dragRef.current?.pointerId === e.pointerId && !dragRef.current.moved) dragRef.current = null;
              }}
              onLostPointerCapture={e => {
                if (e.target !== e.currentTarget || dragRef.current?.pointerId !== e.pointerId) return;
                dragRef.current = null;
                setDraggingCam(false);
              }}
            >
              <div
                ref={worldCanvasRef}
                className={`${styles.worldCanvas} ${selectPlayers ? '' : styles.walkMode} ${walking ? styles.worldCanvasWalking : ''} ${draggingCam ? styles.worldCanvasDragging : ''}`}
                style={{
                  width: WORLD_W,
                  height: WORLD_H,
                  transform: `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${zoom})`,
                }}
                onClick={e => {
                  if (suppressClickRef.current) return;
                  if (e.target.closest('button') || e.target.closest('[data-interactive="1"]')) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width) * 100;
                  const ny = ((e.clientY - rect.top) / rect.height) * 100;
                  walkTo(nx, ny, { pan: 'center' });
                }}
              >
                {/* Crisp rock-solid expanded 3200x2100 2.5D Plaza v2 map */}
                <img
                  src={timeOfDay === 'day' ? '/community/scenes/plaza-world-day-v2.webp' : '/community/scenes/plaza-world-night-v2.webp'}
                  alt="ลานนักเทรดขนาดใหญ่ Nugaom"
                  className={styles.stageBg}
                />
                <div className={styles.stageVignette} />
                <CityScenery onVisit={visitCitySite} ambient={ambientFx} night={timeOfDay === 'night'} zoom={zoom} />
                {bellRipple && (
                  <span
                    key={bellRipple.key}
                    className={styles.bellWave}
                    style={{ left: `${bellRipple.x}%`, top: `${bellRipple.y}%` }}
                  />
                )}
                {/* 8 Interactive Map Objects: Benches, Café Terrace, Market Bell, Wishing Fountain & Reading Gazebo */}
                {PLAZA_INTERACTABLES.map(prop => (
                  <button
                    key={prop.id}
                    type="button"
                    aria-label={prop.label}
                    className={styles.propHotspot}
                    style={{ left: `${prop.x}%`, top: `${prop.y}%` }}
                    onClick={() => handleInteractProp(prop)}
                  >
                    <span aria-hidden="true">{prop.label.split(' ')[0]}</span> <span className={styles.propCaption}>{prop.label.slice(prop.label.indexOf(' ') + 1)}</span>
                  </button>
                ))}
                {snapshot.economy?.supplyDrop && !snapshot.economy.supplyDrop.claimed && (
                  <button
                    type="button"
                    data-interactive="1"
                    className={styles.supplyDropHotspot}
                    style={{ left: `${snapshot.economy.supplyDrop.spot.x}%`, top: `${snapshot.economy.supplyDrop.spot.y}%` }}
                    onClick={handleClaimSupplyDrop}
                    disabled={claimingDrop}
                  >
                    <span>{snapshot.economy.supplyDrop.spot.label}</span>
                  </button>
                )}
                {ambientFx && (
                  <div className={styles.ambientLayer} aria-hidden="true">
                    {AMBIENT_MOTES.map((m, i) => (
                      <span
                        key={i}
                        className={styles.ambientMote}
                        style={{
                          left: `${m.x}%`,
                          top: `${m.y}%`,
                          width: m.size,
                          height: m.size,
                          animationDelay: m.delay,
                          background: timeOfDay === 'night'
                            ? 'radial-gradient(circle, #fde68a 0%, rgba(251,191,36,0.2) 70%, transparent 100%)'
                            : 'radial-gradient(circle, #ffffff 0%, rgba(254,243,199,0.3) 70%, transparent 100%)',
                          boxShadow: timeOfDay === 'night' ? '0 0 12px rgba(251,191,36,0.9)' : '0 0 8px rgba(255,255,255,0.75)',
                        }}
                      />
                    ))}
                  </div>
                )}

                {walkTarget && (
                  <span
                    key={walkTarget.key}
                    className={styles.walkTarget}
                    style={{ left: `${walkTarget.x}%`, top: `${walkTarget.y}%` }}
                  />
                )}

                {/* 5 Outer Market Pavilions (news_event is now a physical 2.5D mid-plaza Radio News Kiosk!) */}
                {snapshot.stalls.filter(s => s.kind !== 'news_event').map(stall => (
                  <button
                    key={stall.id}
                    type="button"
                    className={styles.stallPin}
                    style={{ left: `${stall.x}%`, top: `${stall.y}%`, '--accent': stall.accent }}
                    onClick={() => handleStallClick(stall)}
                  >
                    {stall.unread > 0 && <span className={styles.stallUnread}>{stall.unread}</span>}
                    <strong>{stall.label}</strong>
                    <small>{stall.short}{stall.locked ? ' · พักส่ง' : ''}</small>
                  </button>
                ))}

                {/* MID-PLAZA PHYSICAL 2.5D KIOSK #1: 📡 กระดานสแกนหุ้นสด (West Mid-Plaza, Day & Night!) */}
                <button
                  type="button"
                  className={styles.eventBoardPin}
                  style={{ left: '27%', top: '49%', zIndex: 66 }}
                  onClick={() => {
                    if (fullscreen) leaveFullscreen();
                    walkTo(31, 52, { pan: false });
                    document.getElementById('plaza-scanner-board')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <span className={styles.eventBoardWrap}>
                    <span className={styles.eventBoardShadow} />
                    <img
                      src="/community/props/kiosk-scanner-board.webp"
                      alt="กระดานสแกนหุ้นสด"
                      className={styles.midKioskImg}
                    />
                    {timeOfDay === 'night' && (
                      <span
                        className={styles.eventBoardLanternGlow}
                        style={{ left: 6, right: 'auto', top: '42%', background: 'radial-gradient(circle, rgba(56,189,248,0.72) 0%, rgba(56,189,248,0.18) 52%, transparent 72%)' }}
                      />
                    )}
                  </span>
                  <span className={styles.eventBoardLabel} style={{ borderColor: '#38bdf8' }}>
                    <span>📡 กระดานสแกนหุ้นสด</span>
                    <small style={{ color: '#7dd3fc' }}>เชื่อมระบบสแกนจริง</small>
                  </span>
                </button>

                {/* MID-PLAZA PHYSICAL 2.5D KIOSK #2: 📻 ซุ้มข่าวเสียงสด (East Mid-Plaza, Day & Night!) */}
                <button
                  type="button"
                  className={styles.eventBoardPin}
                  style={{ left: '74%', top: '49%', zIndex: 66 }}
                  onClick={() => {
                    if (fullscreen) leaveFullscreen();
                    walkTo(70, 52, { pan: false });
                    document.getElementById('plaza-news-events')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <span className={styles.eventBoardWrap}>
                    <span className={styles.eventBoardShadow} />
                    <img
                      src="/community/props/kiosk-radio-news.webp"
                      alt="ซุ้มข่าวเสียงสด"
                      className={styles.midKioskImg}
                    />
                    {timeOfDay === 'night' && (
                      <span
                        className={styles.eventBoardLanternGlow}
                        style={{ left: 10, right: 'auto', top: '52%', background: 'radial-gradient(circle, rgba(244,114,182,0.68) 0%, rgba(251,191,36,0.22) 52%, transparent 72%)' }}
                      />
                    )}
                  </span>
                  <span className={styles.eventBoardLabel} style={{ borderColor: '#f472b6' }}>
                    <span>📻 ซุ้มข่าวเสียงสด</span>
                    <small style={{ color: '#f9a8d4' }}>ข่าวหุ้น + เสียง AI</small>
                  </span>
                </button>

                {/* MID-PLAZA PHYSICAL 2.5D MINI-HOUSE #3: 👑 บ้านน้อยเปิดพอร์ต VIP (South-Center Plaza, Day & Night!) */}
                <button
                  type="button"
                  className={styles.eventBoardPin}
                  style={{ left: '50%', top: '76%', zIndex: 74 }}
                  onClick={() => setGmModalOpen(true)}
                >
                  <span className={styles.eventBoardWrap}>
                    <span className={styles.eventBoardShadow} style={{ width: 112 }} />
                    <img
                      src="/community/props/kiosk-vip-pavilion.webp"
                      alt="ซุ้มเปิดพอร์ต VIP"
                      className={styles.vipHouseImg}
                    />
                    {timeOfDay === 'night' && (
                      <span
                        className={styles.eventBoardLanternGlow}
                        style={{ left: '50%', right: 'auto', top: '48%', transform: 'translateX(-50%)', width: 64, height: 64, background: 'radial-gradient(circle, rgba(251,191,36,0.65) 0%, rgba(192,132,252,0.24) 55%, transparent 75%)' }}
                      />
                    )}
                  </span>
                  <span className={styles.eventBoardLabel} style={{ borderColor: '#c084fc' }}>
                    <span>👑 ซุ้มเปิดพอร์ต VIP</span>
                    <small style={{ color: '#e9d5ff' }}>ASL · Trinity · Pi</small>
                  </span>
                </button>

                {/* REAL PHYSICAL 2.5D CENTRAL EVENT & QUEST BULLETIN BOARD (north of central fountain) */}
                <button
                  type="button"
                  className={styles.eventBoardPin}
                  style={{ left: '50%', top: '31%' }}
                  onClick={() => setEventModalTab('quests')}
                >
                  {(snapshot.economy?.readyCount || 0) > 0 && (
                    <span className={styles.stallUnread} style={{ top: -6, right: -4 }}>{snapshot.economy.readyCount}</span>
                  )}
                  <span className={styles.eventBoardWrap}>
                    <span className={styles.eventBoardShadow} />
                    <img
                      src="/community/props/central-event-board.webp"
                      alt="บอร์ดกิจกรรมกลางลาน"
                      className={styles.eventBoardImg}
                    />
                    {timeOfDay === 'night' && <span className={styles.eventBoardLanternGlow} />}
                  </span>
                  <span className={styles.eventBoardLabel}>
                    <span>📋 บอร์ดกิจกรรมกลางลาน</span>
                    <small>รับเหรียญ · เลี้ยงน้อง · คู่มือ &amp; คลาส</small>
                  </span>
                </button>

                {/* NPC GM NUI standing neatly south-left of the central fountain */}
                <button
                  type="button"
                  className={`${styles.actorPin} ${styles.actorPinGm}`}
                  style={{ left: '44%', top: '64%', zIndex: 60 }}
                  onClick={() => setGmModalOpen(true)}
                >
                  <span className={`${styles.speechBubble} ${styles.speechBubbleGm}`}>
                    ยินดีต้อนรับครับ! ตั้งห้องบนหัวแล้วเดินเล่นได้เลย ✨
                  </span>
                  <span className={styles.spriteGroup}>
                    <span className={styles.groundShadow} />
                    <span className={styles.vipAura} />
                    <img src="/community/costumes/npc-gm-nui.webp" alt="GM หนุ่ย" className={`${styles.spriteImg} ${styles.spriteImgGm}`} />
                  </span>
                  <PlazaNameplate name="หนุ่ย" isGm />
                </button>

                {/* Live Active Walkers + Residents */}
                {displayedResidents.map(person => (
                  <button
                    key={person.id}
                    type="button"
                    data-walker={person.id}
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
                      <PeerSprite appearance={person.appearance} src={person.sprite} alt={person.alias}
                        x={person.x} y={person.y} facing={person.facing} emote={person.emote} pet={person.petSprite} />
                    </span>
                    <PlazaNameplate name={person.alias} isGm={person.isGm} title={person.appearance?.title}
                      tone={person.isVip ? styles.nameplateVip : ''}>
                      <span>{person.rank?.emblem || '🌱'}</span>
                      <span className={styles.lvTag}>Lv.{person.level}</span>
                    </PlazaNameplate>
                  </button>
                ))}

                {/* OTHER Players' Open RO Chatrooms (changes color automatically when answered!) */}
                {otherRoRooms.map(room => {
                  const vis = roRoomVisual(room);
                  const walker = liveById.get('m:' + room.ownerId);
                  const look = walker?.appearance || room.ownerAppearance;
                  const x = walker?.x ?? room.x;
                  const y = walker?.y ?? room.y;
                  return (
                    <button
                      key={`ro-${room.id}`}
                      data-walker={walker?.id}
                      type="button"
                      className={styles.roSignPin}
                      style={{ left: `${x}%`, top: `${y}%`, zIndex: Math.round(y) + 8 }}
                      onClick={() => handleGmQuickKnock(room)}
                    >
                      <span className={`${styles.roSignBoard} ${vis.cls}`} style={room.priority ? { borderColor: '#fbbf24', boxShadow: '0 0 18px rgba(251,191,36,0.55)' } : undefined}>
                        <span className={styles.roSignTop}>
                          <span style={{ color: room.priority ? '#fde68a' : vis.tone }}>
                            {room.priority ? '⚡ คิวพิเศษ · ' : ''}{vis.label}
                          </span>
                          <span style={{ color: '#94a3b8' }}>#{room.tagLabel} · {room.replyCount} ตอบ</span>
                        </span>
                        <span className={styles.roSignTitle}>
                          {room.isPrivate ? '🔒 ' : '💬 '}
                          {room.title}
                        </span>
                      </span>
                      <span className={styles.spriteGroup}>
                        <span className={styles.groundShadow} />
                        <PeerSprite appearance={look} src={walker?.sprite || room.ownerSprite} pet={walker ? walker.petSprite : room.ownerPetSprite}
                          x={x} y={y} facing={walker?.facing} emote={walker?.emote} alt={room.ownerName} />
                      </span>
                      <PlazaNameplate name={room.ownerName} isGm={room.ownerIsGm} title={room.ownerAppearance.title}>
                        <span className={styles.lvTag}>Lv.{room.ownerLevel}</span>
                      </PlazaNameplate>
                    </button>
                  );
                })}

                {/* YOUR WALKABLE CHARACTER — WITH AUTOMATIC FLOATING RO ROOM ON YOUR HEAD! */}
                <div
                  data-interactive="1" data-city-self="" data-pose={livePose}
                  className={`${styles.actorPin} ${styles.actorPinSelf} ${styles.walkingActor}`}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                >
                  {activeEmote && EMOTE_TEXT[activeEmote] && (
                    <span className={styles.emotePop}>{EMOTE_TEXT[activeEmote]}</span>
                  )}

                  {myOpenRoom && myRoomVis ? (
                    <button
                      type="button"
                      className={`${styles.roSignBoard} ${myRoomVis.cls}`}
                      style={{ cursor: 'pointer', marginBottom: 4 }}
                      onClick={e => {
                        e.stopPropagation();
                        setRoModal({ mode: 'view', roomId: myOpenRoom.id });
                      }}
                    >
                      <span className={styles.roSignTop}>
                        <span style={{ color: myRoomVis.tone }}>{myRoomVis.label}</span>
                        <span style={{ color: '#94a3b8' }}>#{myOpenRoom.tagLabel} · {myOpenRoom.replyCount} ตอบ</span>
                      </span>
                      <span className={styles.roSignTitle}>
                        {myOpenRoom.isPrivate ? '🔒 ' : '💬 '}
                        {myOpenRoom.title}
                      </span>
                    </button>
                  ) : (
                    <span className={styles.speechBubble}>
                      {appearance.bubble?.trim()
                        ? appearance.bubble.trim()
                        : viewer.authenticated
                          ? 'แตะพื้นเดิน · กด "ตั้งห้องบนหัว" ได้เลย ✨'
                          : 'แตะพื้นเพื่อเดิน · เปิดตู้เสื้อผ้าเพื่อแต่งตัว ✨'}
                    </span>
                  )}

                  <button
                    type="button"
                    className={myOpenRoom ? styles.roomOwnerBody : undefined}
                    onClick={e => {
                      e.stopPropagation();
                      if (myOpenRoom && !selectPlayers) setRoModal({ mode: 'view', roomId: myOpenRoom.id });
                      else setWardrobeOpen(true);
                    }}
                    style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
                  >
                    <span className={`${styles.spriteGroup} ${walking ? styles.walkingSprite : ''}`}>
                      <span className={styles.groundShadow} />
                      {(viewer.isVip || viewer.isGm || appearance.costume === 'commander') && <span className={styles.vipAura} />}
                      <EquippedSprite appearance={{ ...appearance, pose: livePose }} facing={facing} walking={walking} emote={activeEmote}
                        src={mySprite}
                        alt={myAlias}
                        className={`${styles.spriteImg} ${styles.spriteImgSelf}`}
                      />
                      <CityPet appearance={appearance} fallback={myPetSprite} facing={facing} walking={walking} className={styles.petImg} />
                    </span>
                    <PlazaNameplate name={myAlias} isGm={viewer.isGm} title={appearance.title}
                      tone={viewer.isVip || appearance.costume === 'commander' ? styles.nameplateVip : styles.nameplateSelf}>
                      <span>{myRankEmblem}</span><span className={styles.lvTag}>Lv.{viewer.level}</span>
                    </PlazaNameplate>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* In-Game 1-Click Quick Activity Strip (Zero-Modal Gameplay) */}
          <div className={styles.quickActivityStrip} role="region" aria-label="กิจกรรมด่วนในลาน">
            <button
              type="button"
              className={viewer.checkedInToday ? styles.btnGhost : styles.btnPrimary}
              disabled={!viewer.authenticated || checkingIn || viewer.checkedInToday}
              onClick={handleCheckin}
            >
              {viewer.checkedInToday ? `✓ เช็กอินแล้ว (${viewer.days} วัน)` : checkingIn ? 'กำลังเช็กอิน…' : '⚡ เช็กอินวันนี้'}
            </button>
            <div className={styles.quickPollGroup} role="group" aria-label="โหวตทิศทางตลาดวันนี้">
              <span>โหวตตลาด:</span>
              <button
                type="button"
                className={`${styles.quickPollBtn} ${poll.myVote === 'bull' ? styles.quickPollActive : ''}`}
                disabled={voting}
                onClick={() => handlePollVote('bull')}
              >
                🐂 ขึ้น {bullPct}%
              </button>
              <button
                type="button"
                className={`${styles.quickPollBtn} ${poll.myVote === 'sideway' ? styles.quickPollActive : ''}`}
                disabled={voting}
                onClick={() => handlePollVote('sideway')}
              >
                ⚖️ นิ่ง {sidePct}%
              </button>
              <button
                type="button"
                className={`${styles.quickPollBtn} ${poll.myVote === 'bear' ? styles.quickPollActive : ''}`}
                disabled={voting}
                onClick={() => handlePollVote('bear')}
              >
                🐻 ลง {bearPct}%
              </button>
            </div>
            {snapshot.economy?.supplyDrop && !snapshot.economy.supplyDrop.claimed && (
              <button type="button" className={styles.btnPrimary} onClick={handleClaimSupplyDrop} disabled={claimingDrop}>
                🎁 เก็บกล่องเสบียง +5🪙
              </button>
            )}
            {snapshot.petCompanion?.petReady && viewer.authenticated && (
              <button type="button" className={styles.btnPrimary} onClick={handleQuickPet} disabled={quickPetting}>
                {quickPetting ? 'กำลังลูบหัว…' : '🤚 ลูบหัวน้อง +2🪙'}
              </button>
            )}
            <button type="button" className={styles.btnGhost} onClick={() => setEventModalTab('petcare')}>
              {snapshot.petCompanion?.petEmoji || '🐾'} เลี้ยงน้อง {snapshot.petCompanion ? `Lv.${snapshot.petCompanion.level}` : ''}
            </button>
          </div>

          {/* Quick Say Bar directly below the Map */}
          <form className={styles.quickSayBar} onSubmit={handleQuickSaySubmit}>
            <input
              type="text"
              maxLength={140}
              className={styles.quickSayInput}
              value={sayText}
              onChange={e => setSayText(e.target.value)}
              placeholder="💬 พิมพ์พูดด่วนบนหัวกลางลาน... (ลองพิมพ์ $PTT หรือ #NVDA80 เพื่อแนบการ์ดกราฟสด!)"
            />
            <button type="submit" className={styles.btnPrimary} disabled={!sayText.trim()}>
              ส่งคำพูด ↵
            </button>
          </form>

          <BroadcastComposer viewer={viewer} onBalance={coins => setSnapshot(prev => ({
            ...prev, economy: { ...prev.economy, balance: coins }, viewer: { ...prev.viewer, coins },
          }))} />

          {/* Progress & Action Dock */}
          <div className={styles.dock}>
            <div className={styles.progressBlock}>
              <span className={styles.lvBadgeBig}>
                {myRankEmblem} Lv.{viewer.level}
              </span>
              <div className={styles.xpTrackWrap}>
                <div className={styles.xpBar}>
                  <div className={styles.xpFill} style={{ width: `${xpPct}%` }} />
                </div>
                <span className={styles.xpText}>
                  {viewer.authenticated
                    ? `${viewer.rank?.label || 'นักฝึกหัด'} · ${jobName(appearance.job)} · สะสม ${viewer.days} วัน · 🪙 ${viewer.coins || 0} เหรียญ`
                    : 'เข้า LINE เช็กอิน/สแกนหุ้นสะสม EXP เพื่อเลื่อนระดับ 🥉→🥈→🥇→💎→👑'}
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
                  {viewer.checkedInToday ? '✓ เช็กอินวันนี้แล้ว' : checkingIn ? 'กำลังเช็กอิน…' : '⚡ เช็กอินรับ EXP'}
                </button>
              ) : (
                <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>💚 เข้า LINE รับฟรี 7 วัน</a>
              )}
              <button type="button" className={styles.btnGhost} onClick={() => setWardrobeOpen(true)}>🎨 ตู้เสื้อผ้า &amp; อาชีพ</button>
              <button type="button" className={styles.btnGhost} onClick={() => setShareOpen(true)}>🪪 แชร์การ์ด</button>
              {!viewer.isVip && (
                <Link href="/open-account" className={styles.btnVip}>👑 รับชุดแม่ทัพทอง VIP ฟรี</Link>
              )}
            </div>
          </div>
        </section>

        {/* GM Knock-to-Answer Queue Panel */}
        {(viewer.isGm || roRooms.length > 0) && (
          <section className={styles.gmQueueStrip} aria-label="คิวห้องถามบนหัวในลาน">
            <div className={styles.sectionHeader}>
              <div>
                <h3 style={{ margin: 0, color: '#fef3c7', fontSize: 17 }}>
                  {viewer.isGm
                    ? `👑 คิวห้องรอ GM เคาะตอบ (${viewer.gmBadge}) · รอรับเรื่อง ${roRooms.filter(r => r.status === 'waiting').length} ห้อง`
                    : `💬 ห้องถาม-ตอบบนหัวสมาชิกในลาน (${roRooms.length} ห้อง)`}
                </h3>
                <p className={styles.sectionSub}>
                  {viewer.isGm
                    ? 'คลิก "🚪 เคาะห้องเข้าไปตอบ" เพื่อเดินตัวละคร GM ไปหาเจ้าของห้องและตอบคำถามทันที'
                    : 'ตั้งห้องแล้วป้ายจะลอยติดบนหัวคุณ เดินไปมาได้อิสระ และเปลี่ยนเป็นสีเขียวทันทีเมื่อมีคนมาตอบ'}
                </p>
              </div>
              <button type="button" className={styles.btnPrimary} onClick={() => setRoModal({ mode: 'create' })}>
                💬 ตั้งห้องบนหัวใหม่
              </button>
            </div>
            {roRooms.length > 0 ? (
              <div className={styles.gmQueueGrid}>
                {roRooms.slice(0, 6).map(room => {
                  const vis = roRoomVisual(room);
                  return (
                    <div key={`q-${room.id}`} className={styles.gmQueueCard} style={{ borderColor: vis.tone }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
                        <span className={styles.optionBadge} style={{ color: room.priority ? '#fde68a' : vis.tone }}>
                          {room.priority ? '⚡ คิวพิเศษ · ' : ''}{vis.label}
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
                        {viewer.isGm && room.status === 'waiting' ? '🚪 เคาะห้องเข้าไปตอบ →' : '💬 เข้าห้องร่วมคุย →'}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className={styles.sectionSub} style={{ margin: 0 }}>
                ยังไม่มีห้องค้างรอตอบในลานตอนนี้ — สมาชิกที่ตั้งป้ายถามจะขึ้นแจ้งเตือนในคิวนี้ทันทีครับ
              </p>
            )}
          </section>
        )}

        {/* Active Room Chat Drawer or Support Drawer */}
        <div id="plaza-room-drawer" tabIndex={-1}>
          {returnAction('daily_social')}
          {(activeStall || supportOpen) && (
            <RoomDrawer key={supportOpen ? 'support' : activeStall.id}
              mode={supportOpen ? 'support' : 'room'}
              stall={activeStall}
              viewer={viewer}
              onClose={() => { setActiveStall(null); setSupportOpen(false); }}
              onActivity={refreshPlaza}
            />
          )}
        </div>

        {/* LIVE AUDIO NEWS + EVENT BILLBOARD + PRESTIGE RANK GUIDE */}
        <NewsEventBoard onOpenActivity={(tab, reward) => { setFocusReward(reward); setEventModalTab(tab); }} events={snapshot.events || []} onShoutNews={shoutNewsInPlaza} onSpeechChange={setNewsSpeaking} />

        {/* LIVE SCANNER BILLBOARD + BULL/BEAR POLL + DAILY QUESTS */}
        <section id="plaza-scanner-board" className={styles.widgetsGrid}>
          <div className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <div>
                <h3>📡 กระดานสัญญาณสแกน &amp; เป้านักวิเคราะห์ (เชื่อมระบบจริง)</h3>
                <p className={styles.sectionSub}>
                  ดึงข้อมูลจริงจาก AutoPick / Signal Desk / Research Consensus · กด &ldquo;ขึ้นป้าย&rdquo; เพื่อยกหุ้นขึ้นบนหัวทันที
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
                ยังไม่มีรอบสแกนล่าสุด — เปิดกระดาน <Link href="/thai" style={{ color: '#34d399' }}>หุ้นไทย</Link>, <Link href="/dr" style={{ color: '#f5c26b' }}>DR โลก</Link> หรือ <Link href="/research" style={{ color: '#38bdf8' }}>Research Consensus</Link>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gap: 16 }}>
            <div id="plaza-market-poll" tabIndex={-1} className={styles.sectionCard}>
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
              {returnAction('daily_poll')}
            </div>

            <div className={styles.sectionCard}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16.5 }}>✅ ภารกิจนักเทรดประจำวัน</h3>
                <p className={styles.sectionSub}>สะสมวันใช้งานเพื่อเลื่อนระดับ 🥉→🥈→🥇→💎→👑</p>
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {(snapshot.dailyQuests || []).map(q => (
                  <div key={q.id} className={`${styles.questRow} ${q.done ? styles.questDone : ''}`}>
                    <span>{q.done ? '✅' : '⬜'} {q.label}</span>
                    <button type="button" className={styles.btnGhost} onClick={() => {
                      const id = 'daily_' + q.id;
                      if (viewer.authenticated && !q.done && q.id !== 'checkin') startQuest(id);
                      else { setFocusReward(id); setEventModalTab('quests'); }
                    }}>
                      {snapshot.economy?.claimables?.find(r => r.id === 'daily_' + q.id)?.claimed
                        ? '✓ รับแล้ว' : q.done || q.id === 'checkin' ? 'ดูรางวัล' : 'ไปทำภารกิจ →'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Quick Stall Cards (Zero Forex; every card clickable!) */}
        <section aria-label="ทางเข้าซุ้มตลาดและป้ายข่าว">
          <div className={styles.stallsGrid}>
            {snapshot.stalls.map(stall => (
              <button
                key={stall.id}
                type="button"
                className={`${styles.stallCard} ${activeStall?.id === stall.id ? styles.stallCardActive : ''}`}
                style={{ '--accent': stall.accent }}
                onClick={() => handleStallClick(stall)}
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
                  <span>{stall.kind === 'news_event' ? 'ข่าวสดพร้อมเสียง AI + Event' : `${stall.messageCount} ข้อความในซุ้ม`}</span>
                  <span>{stall.kind === 'news_event' ? 'ฟังข่าว →' : 'เข้าซุ้ม →'}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Trade Ideas Board */}
        <div id="plaza-ideas-board">
          <IdeasBoard
            viewer={viewer}
            guestIdeas={snapshot.ideasPreview}
            onNotice={setNotice}
            initialSearch={ideaSearch}
          />
        </div>

        {/* Floating Question Chatroom Modal */}
        {roModal && (
          <RoRoomModal
            mode={roModal.mode}
            roomId={roModal.roomId}
            initialDetail={roModal.detail || null}
            viewer={viewer}
            priorityPasses={snapshot.economy?.priorityPasses || 0}
            playerPos={pos}
            onClose={() => setRoModal(null)}
            onChanged={() => { refreshRoRooms(); refreshPlaza(); }}
            onGmWalkToRoom={room => {
              if (room && !room.own) walkTo(Math.min(92, room.x + 4.5), room.y, { pan: true });
            }}
          />
        )}

        {/* Central Event Board, Pet Care, Coin Shop & Interactive Guide Modal */}
        {eventModalTab && (
          <EventGuideModal
            initialTab={eventModalTab}
            initialReward={focusReward}
            onStartQuest={startQuest}
            viewer={{ ...viewer, coins: snapshot.economy?.balance ?? viewer.coins }}
            economy={snapshot.economy}
            petCompanion={snapshot.petCompanion || null}
            topPets={snapshot.topPets || []}
            shopPerks={snapshot.shopPerks || []}
            onOpenGear={() => { setEventModalTab(null); setWardrobeOpen('gear'); }}
            onOpenPets={() => { setEventModalTab(null); setWardrobeOpen('pets'); }}
            coinTopupReturn={coinTopupReturn}
            onClose={() => { setCoinTopupReturn(null); setFocusReward(null); setEventModalTab(null); }}
            onNotice={setNotice}
            onEconomyUpdated={({ economy: nextEcon, balance, ownedItems, petCompanion: nextPet, topPets: nextTopPets }) => {
              setSnapshot(prev => ({
                ...prev,
                economy: nextEcon || prev.economy,
                petCompanion: nextPet || prev.petCompanion,
                topPets: nextTopPets || prev.topPets,
                viewer: {
                  ...prev.viewer,
                  coins: balance ?? nextEcon?.balance ?? prev.viewer.coins,
                  ownedItems: ownedItems || prev.viewer.ownedItems,
                },
              }));
              refreshPlaza();
            }}
          />
        )}

        {/* Wardrobe Modal */}
        {wardrobeOpen && (
          <WardrobeModal
            initialSection={typeof wardrobeOpen === 'string' ? wardrobeOpen : 'look'}
            petCompanion={snapshot.petCompanion}
            initialAppearance={appearance}
            viewer={{ ...viewer, coins: snapshot.economy?.balance ?? viewer.coins }}
            onClose={() => setWardrobeOpen(false)}
            onOpenEventBoard={tab => setEventModalTab(tab)}
            onCoinUnlocked={data => {
              setSnapshot(prev => ({
                ...prev,
                economy: data.economy || { ...prev.economy, balance: data.balance },
                viewer: {
                  ...prev.viewer,
                  coins: data.balance ?? prev.viewer.coins,
                  ownedItems: data.ownedItems || prev.viewer.ownedItems,
                },
              }));
              setNotice('ปลดล็อกไอเทมถาวรด้วยเหรียญนักออมเรียบร้อย! กดบันทึกเพื่อสวมลงลานได้เลย ✨');
            }}
            onGuestDraftApply={draft => {
              setAppearance(draft);
              setLivePose(draft.pose || 'standing');
              syncPresence(posRef.current, facing, 'wave', draft.bubble, { pose: draft.pose || 'standing', look: draft });
              setNotice('เปลี่ยนลุคพรีวิวบนลานแล้ว! กดเข้า LINE เพื่อบันทึกตัวละครจริง + รับฟรี 7 วัน');
            }}
            onSaved={saved => {
              setAppearance(saved);
              setLivePose(saved.pose || 'standing');
              setWardrobeOpen(false);
              syncPresence(posRef.current, facing, 'wave', saved.bubble, { pose: saved.pose || 'standing', look: saved });
              setNotice('บันทึกชุด อาชีพ และฉายาของคุณลงลานแล้ว ✨');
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
                <h3>👑 GM หนุ่ย · เจ้าของลานนักเทรด</h3>
                <button type="button" className={styles.closeBtn} onClick={() => setGmModalOpen(false)}>×</button>
              </div>
              <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                <img src="/community/costumes/npc-gm-nui.webp" alt="GM หนุ่ย" style={{ height: 130, width: 'auto', objectFit: 'contain' }} />
                <div style={{ flex: 1, minWidth: 220 }}>
                  <p style={{ margin: '0 0 8px', fontSize: 14, lineHeight: 1.65, color: '#e2e8f0' }}>
                    “สวัสดีครับ! ตั้งห้องถามบนหัวแล้วเดินเล่นได้เลย ทีม GM และพาร์ทเนอร์จะวิ่งมาเคาะห้องตอบให้ หรือจะกดฟังข่าวสดมีเสียงไปพร้อมดูกราฟก็ได้ครับ”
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
                  👑 เปิดพอร์ตฟรี 3 โบรก (ASL / Trinity / Pi) รับชุดแม่ทัพทอง + กระทิงทอง + VIP ฟรี
                </Link>
                <button
                  type="button"
                  className={styles.btnGhost}
                  onClick={openCoach}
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
                <h3>{!inspectResident.isGm && (inspectResident.rank?.emblem || '🌱')} <PlazaName name={inspectResident.alias} isGm={inspectResident.isGm} /></h3>
                <button type="button" className={styles.closeBtn} onClick={() => setInspectResident(null)}>×</button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 6 }}>
                <EquippedSprite appearance={inspectResident.appearance} src={inspectResident.sprite} alt={inspectResident.alias} style={{ height: 152, width: 'auto', objectFit: 'contain' }} />
                {inspectResident.petSprite && (
                  <img src={inspectResident.petSprite} alt="" style={{ height: 64, width: 'auto', objectFit: 'contain', marginLeft: -16 }} />
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={styles.lvBadgeBig}>{inspectResident.rank?.emblem || '🌱'} Lv.{inspectResident.level}</span>
                <span className={styles.optionBadge}>{inspectResident.badge}</span>
              </div>
              <p style={{ margin: 0, color: '#6ee7b7', fontSize: 13, fontWeight: 700 }}>
                {jobName(inspectResident.appearance?.job)}
              </p>
              <p style={{ margin: 0, color: '#fde68a', fontSize: 13 }}>
                « {inspectResident.appearance?.title || 'นักเดินทางมือใหม่'} »
              </p>
              <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>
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
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => handleSendHeart(inspectResident)}
                >
                  ❤️ ส่งหัวใจทักทาย
                </button>
                <button
                  type="button"
                  className={styles.btnGhost}
                  onClick={() => {
                    setInspectResident(null);
                    setWardrobeOpen(true);
                  }}
                >
                  🎨 แต่งตัวของฉันบ้าง
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
