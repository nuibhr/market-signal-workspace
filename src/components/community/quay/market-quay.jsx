'use client';
import { useEffect, useRef, useState } from 'react';
import {
  Anchor, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bell, Building2, ChartCandlestick,
  ChevronRight, Coins, Compass, Crown, Eye, EyeOff, Footprints, Gift, Hammer, Hand, HelpCircle, Map, MessagesSquare,
  Minus, PawPrint, Plus, ScrollText, Settings2, Swords, Trophy, UserRound, Volume2, VolumeX, X,
} from 'lucide-react';
import { atlasRoot, distance } from '../../../community/quay/terrain.mjs';
import { RISE_LANDMARKS } from '../../../community/quay/rise-catalog.mjs';
import { fieldRank } from '../../../community/quay/progress.mjs';
import { browserId } from '../../../security/browser-id.mjs';
import QuayRpg, { LuckyCatWidget, useQuayRpg } from './quay-rpg.jsx';
import QuayCharacter from './quay-character.jsx';
import HarborHeader from './harbor-header.jsx';
import QuaySocial, { useCityRooms } from './quay-social.jsx';
import QuayScene from './quay-scene.jsx';
import QuayScannerOverlay from './quay-scanner-overlay.jsx';
import { RiseBusinessHub, RisePortfolioPetHub, RiseQuestHub, useQuayRise } from './quay-rise-panels.jsx';
import { RiseChristmasGachaPanel, RiseTimedQuizPanel, RiseWhaleBoothPanel } from './quay-phase2-panels.jsx';
import { RiseInspectPlayerCard, RiseSeasonPassPanel, WorldBroadcastBanner } from './quay-game-core-panels.jsx';
import { playGameSfx } from './quay-sfx.js';
import useDistrict from './use-district.js';
import { QuayAnnouncements, useQuayBroadcasts } from './quay-activities.jsx';
import { useMonitor } from '../../monitor/monitor-provider.jsx';
import s from './quay.module.css';

const panels = {
  quests: 'ภารกิจรายวัน & กล่องสมาชิก',
  business: 'ย่านกิจการ Idle',
  portfolio: '🐾 คู่หู · ให้อาหาร · สัตว์ขี่ & เฝ้าหุ้น',
  rpg: 'โรงตีบวก & อาวุธสแกน',
  character: '🎒 กระเป๋าของสวมใส่ & ตัวละคร',
  gacha: '🎄 ตู้กาชาคริสต์มาส & เตาเผาของซ้ำ',
  pass: '🏆 Season Pass ประจำเดือน (PRO VIP 399฿)',
  quiz: '❓ ปราชญ์คำถามการลงทุน 10 รอบ',
  whale: '👑 VIP ห้องวาฬ (+7)',
  channels: 'สลับแชนแนลเมือง (รองรับ 200+ คน)',
  map: 'แผนที่เมืองนักลงทุน',
  bench: 'ม้านั่งริมน้ำ',
  settings: 'ตั้งค่าเกม',
  social: '💬 กระทู้ถาม-ตอบ & ร้านผู้เล่น',
  gm: 'ประกาศเสียงจาก GM หนุ่ย',
};

const iconsFor = {
  quests: ScrollText,
  business: Building2,
  portfolio: PawPrint,
  rpg: Swords,
  character: UserRound,
  gacha: Gift,
  pass: Trophy,
  quiz: HelpCircle,
  whale: Crown,
  channels: Compass,
  map: Map,
  bench: Footprints,
  settings: Settings2,
  social: MessagesSquare,
  gm: Bell,
};

const dockItems = [
  ['quests', 'ภารกิจ', ScrollText],
  ['business', 'กิจการ', Building2],
  ['portfolio', 'คู่หู & หุ้น', PawPrint],
  ['character', 'กระเป๋า & สวมใส่', UserRound],
  ['rpg', 'ตีบวก & สแกน', Swords],
];

function Dialog({ panel, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  const Icon = iconsFor[panel] || Anchor;
  const monitor = useMonitor();
  const note = monitor?.gmToast;
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      onCancel={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-labelledby="quay-dialog-title"
    >
      <div className={s.sheet}>
        <HarborHeader title={panels[panel] || 'NUGAOM WORLD'} Icon={Icon} onClose={onClose} radio={panel === 'gm'} />
        {note && (
          <aside className={s.radioFlash} role="status">
            <Bell size={16} />
            <div>
              <strong>GM {note.alias}</strong>
              <p>{note.body}</p>
              <button type="button" onClick={() => monitor.playGm(note)}>ฟังเสียงประกาศ</button>
            </div>
            <button type="button" aria-label="ปิดแจ้งเตือน GM" onClick={monitor.dismissToast}><X size={17} /></button>
          </aside>
        )}
        {children}
      </div>
    </dialog>
  );
}

function Dpad({ scene }) {
  return (
    <div className={s.dpad} aria-label="ปุ่มเดิน">
      {[[0, -1, 'เดินขึ้น', ArrowUp], [-1, 0, 'เดินซ้าย', ArrowLeft], [1, 0, 'เดินขวา', ArrowRight], [0, 1, 'เดินลง', ArrowDown]].map(
        ([dx, dy, label, Icon], i) => (
          <button
            key={label}
            className={s['d' + i]}
            aria-label={label}
            onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); scene.current.direction(dx, dy); }}
            onPointerUp={() => scene.current.release()}
            onLostPointerCapture={() => scene.current.release()}
            onClick={(e) => { if (e.detail === 0) scene.current.step(dx, dy); }}
          >
            <Icon size={16} />
          </button>
        )
      )}
    </div>
  );
}

export default function MarketQuay({ snapshot, initialArea, initialRoom, initialMarket, initialSymbol, autoScan = false }) {
  const [viewer, setViewer] = useState(snapshot.viewer);
  const [pet, setPet] = useState(snapshot.petCompanion);
  const { world, live, clock, send, connection, notice, setNotice } = useDistrict(viewer);
  const announcements = useQuayBroadcasts();
  const directory = useCityRooms(connection === 'ready');
  const [roomId, setRoomId] = useState(initialRoom || '');
  const [socialTab, setSocialTab] = useState(initialArea === 'stalls' ? 'stalls' : 'rooms');
  const [rpgTab, setRpgTab] = useState(initialArea === 'arena' ? 'arena' : 'loadout');
  const [rpgMode, setRpgMode] = useState('rpg'); // 'rpg' | 'character'
  const [launchScan, setLaunchScan] = useState(autoScan);
  const [panel, setPanel] = useState(
    initialArea === 'rpg' || initialArea === 'arena'
      ? 'rpg'
      : ['social', 'stalls'].includes(initialArea)
        ? 'social'
        : initialArea === 'gear' || initialArea === 'pets'
          ? 'character'
          : ''
  );
  const [scannerOverlay, setScannerOverlay] = useState({ open: false, market: initialMarket || 'thai', symbol: initialSymbol || '' });
  const [guideLandmark, setGuideLandmark] = useState(null);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const scene = useRef(null);
  const [muted, setMuted] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [dpad, setDpad] = useState(false);
  const [showHeadSigns, setShowHeadSigns] = useState(true);
  const [hideQuestPill, setHideQuestPill] = useState(false);

  useEffect(() => {
    try {
      setMuted(localStorage.getItem('quay.audio') !== 'on');
      setDpad(localStorage.getItem('quay.pad') === 'on');
      setShowHeadSigns(localStorage.getItem('quay.headSigns') !== 'off');
    } catch {}
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(t);
  }, [notice, setNotice]);

  const appearance = world.self.look;
  const guest = world.guest;
  const done = world.contracts.filter((m) => m.completed).length;
  const rank = fieldRank(done);
  const allow = connection === 'ready';
  const rpg = useQuayRpg(allow);
  const rise = useQuayRise(allow);
  const coins = rise.data?.coins ?? rpg.data?.profile?.coins ?? viewer.coins ?? 0;

  // Auto-select next active quest landmark for the glowing ground trail
  const nextQuest = rise.data?.quests?.find((q) => !q.claimed) || null;
  const activeGuide = guideLandmark || (nextQuest ? RISE_LANDMARKS[nextQuest.landmark] : null);

  function city(tab = 'rooms', id = '') {
    setRoomId(id);
    setSocialTab(tab);
    setPanel('social');
  }
  function openScanner(market = 'thai', symbol = '') {
    setPanel('');
    setScannerOverlay({ open: true, market, symbol });
    if (allow) void rise.act({ action: 'trackQuest', questId: 'scanner_open' });
  }
  function openRpg(tab = 'loadout', scan = false) {
    setRpgMode('rpg');
    setRpgTab(tab);
    setLaunchScan(scan);
    setPanel('rpg');
  }
  function go(point, action) {
    setPanel('');
    setTarget(point);
    scene.current?.walk(point, action);
  }
  function guideToLandmark(landmark) {
    setGuideLandmark(landmark);
    setPanel('');
    setTarget(landmark);
    scene.current?.walk(landmark, { kind: landmark.id });
  }

  async function act(payload, success) {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    try {
      const ok = await send(payload);
      if (ok && success) setNotice(success);
      return ok;
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function interact(action) {
    setTarget(null);
    if (action.kind === 'scanner') { openScanner('thai'); return; }
    if (action.kind === 'arena') { openRpg('arena'); return; }
    if (action.kind === 'forge') { openRpg('refine'); return; }
    if (action.kind === 'business') { setPanel('business'); return; }
    if (action.kind === 'gacha') { setPanel('gacha'); return; }
    if (action.kind === 'quiz') { setPanel('quiz'); return; }
    if (action.kind === 'whale') { setPanel('whale'); return; }
    setPanel(action.kind);
  }

  function nearest(here) {
    const choices = Object.values(RISE_LANDMARKS).map((lm) => ({ point: lm, action: { kind: lm.id } }));
    choices.sort((a, b) => distance(here, a.point) - distance(here, b.point));
    const pick = choices[0];
    if (distance(here, pick.point) > 220) {
      setNotice('แตะซุ้มที่อยากเข้า หรือกดปุ่มจากแถบเมนูด้านล่าง');
      return;
    }
    go(pick.point, pick.action);
  }

  async function memberRequest(url, method, body) {
    const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    return data;
  }
  async function accountAction(fn) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try { await fn(); } catch { setNotice('บันทึกไม่ได้ โปรดตรวจสิทธิ์ ยอดเหรียญ และการเชื่อมต่อ'); }
    finally { working.current = false; setBusy(false); }
  }
  const reloadAccount = async () => {
    const res = await fetch('/api/community/plaza', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const snap = data.snapshot || data;
    if (snap.viewer) setViewer(snap.viewer);
    if (snap.petCompanion) setPet(snap.petCompanion);
    void rise.reload();
    void rpg.load('summary');
  };
  function saveLook(draft, { close = true, message = 'บันทึกและสวมใส่เรียบร้อยแล้ว!' } = {}) {
    return accountAction(async () => {
      if (!guest) await memberRequest('/api/community/appearance', 'PUT', draft);
      if (await send({ type: 'look', look: draft })) {
        playGameSfx('coin', '', muted);
        setNotice(message);
        if (close) setPanel('');
        if (!guest) await reloadAccount();
      }
    });
  }
  function care(petAction, petName) {
    return accountAction(async () => {
      const r = await memberRequest('/api/community/economy', 'POST', { action: 'pet_care', petAction, petName });
      if (r.pet) setPet(r.pet);
      setNotice(r.feedback || 'ดูแลคู่หูแล้ว');
      await reloadAccount();
    });
  }
  function buy(itemType, itemId) {
    return accountAction(async () => {
      await memberRequest('/api/community/economy', 'POST', { action: 'buy', itemType, itemId });
      await reloadAccount();
      setNotice('เพิ่มของที่ปลดล็อกในคลังแล้ว');
    });
  }
  const gearIntent = useRef(null);
  function gearPurchase(source, itemId) {
    return accountAction(async () => {
      const operation = source + ':' + (itemId || '');
      if (gearIntent.current?.operation !== operation) gearIntent.current = { operation, id: browserId() };
      const result = await memberRequest('/api/community/economy', 'POST', { action: 'gear', source, itemId, requestId: gearIntent.current.id });
      gearIntent.current = null;
      await reloadAccount();
      setNotice(result.item?.name ? 'ปลดล็อก ' + result.item.name + ' แล้ว' : 'เพิ่มอุปกรณ์ในคลังแล้ว');
    });
  }

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    try { localStorage.setItem('quay.audio', next ? 'off' : 'on'); } catch {}
  }
  function togglePad() {
    setDpad((v) => { try { localStorage.setItem('quay.pad', v ? 'off' : 'on'); } catch {} return !v; });
  }
  function toggleHeadSigns() {
    setShowHeadSigns((v) => { try { localStorage.setItem('quay.headSigns', v ? 'off' : 'on'); } catch {} return !v; });
  }

  useEffect(() => {
    rise.clearNotice();
    if (!guest && (panel === 'character' || panel === 'rpg')) {
      void reloadAccount();
    }
    // Clear Rise banner notice & refresh owned gear whenever opening Wardrobe/Bag
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel]);
  const avatar = atlasRoot + 'face-' + (appearance.character === 'short' ? 'hero-' + rank.id : appearance.character) + '.webp';
  const readyQuestsCount = (rise.data?.quests?.filter((q) => q.ready).length || 0) + (rise.data?.combos?.filter((c) => c.ready).length || 0) + (rise.data?.membership?.canClaim ? 1 : 0);
  const pendingIdle = rise.data?.idleSummary?.totalPending || 0;
  const alertCount = rise.data?.alerts?.length || 0;
  const petMountActive = Boolean(rise.data?.pet?.mountActive);
  const mantleEquipped = Boolean(rise.data?.gacha?.mantleEquipped);
  const hasXmasMantle = Boolean(rise.data?.gacha?.inventory?.some((i) => i.itemId === 'xmas_ssr_armor'));
  const passReadyCount = rise.data?.seasonPass?.readyCount || 0;
  const [floatingPopup, setFloatingPopup] = useState(null);
  const floatTimer = useRef(null);
  const [inspectedProfile, setInspectedProfile] = useState(null);

  useEffect(() => () => clearTimeout(floatTimer.current), []);

  function triggerFloat(text) {
    if (!text) return;
    setFloatingPopup({ id: Date.now() + Math.random(), text });
    clearTimeout(floatTimer.current);
    floatTimer.current = setTimeout(() => setFloatingPopup(null), 1650);
  }

  async function inspectActor(targetProfile) {
    const res = await rise.act({ action: 'inspectPlayer', targetProfile });
    if (res?.profile) setInspectedProfile(res.profile);
  }

  async function cheerActor(targetProfile) {
    const res = await rise.act({ action: 'cheerPlayer', targetProfile });
    if (res?.profile) {
      setInspectedProfile(res.profile);
      playGameSfx('cheer', '', muted);
      triggerFloat('♥ +5 🪙 เชียร์เพื่อน!');
      void rpg.load('summary');
    }
  }

  async function equipGachaWearable(item, isWearing) {
    if (item.wearSlot === 'mantle') {
      await rise.act({ action: 'toggleGachaMantle' });
      return;
    }
    if (item.wearSlot === 'hat' || item.wearSlot === 'hand') {
      const next = { ...appearance, [item.wearSlot]: isWearing ? 'none' : item.wearGearId };
      await saveLook(next, { close: false, message: isWearing ? 'ถอดออกแล้ว' : `สวม ${item.name} บนตัวละครแล้ว!` });
    }
  }

  return (
    <main className={s.game} data-quay-game data-district="quay" data-ready={allow}>
      <QuayScene
        ref={scene}
        world={world}
        live={live}
        clock={clock}
        send={send}
        onInteract={interact}
        onNearest={nearest}
        blocked={!!panel || scannerOverlay.open || !allow}
        rooms={directory.data?.rooms || []}
        onRoom={(id) => city('rooms', id)}
        target={target}
        guide={hideQuestPill ? null : activeGuide}
        zoom={zoom}
        muted={muted}
        showHeadSigns={showHeadSigns}
        mountActive={petMountActive}
        petBubble={rise.data?.pet?.bubble || null}
        refineTier={rise.data?.refineTier?.id || 'none'}
        activeTitle={rise.data?.identity?.activeTitle || ''}
        quizOpen={Boolean(rise.data?.timedQuiz?.isOpen)}
        mantleEquipped={mantleEquipped}
        floatingPopup={floatingPopup}
        onInspect={inspectActor}
        onPetBubbleClick={(b) => {
          if (b.symbol) openScanner(b.market || 'thai', b.symbol);
          else setPanel('portfolio');
        }}
      />
      <div className={s.vignette} aria-hidden="true" />

      {/* Clean Player-Only Top HUD (Zero GM tools, Zero outside-game nav links) */}
      <header className={s.top}>
        <div className={s.brand}>
          <div className={s.brandIcon}><Anchor /></div>
          <div>
            <span>NUGAOM WORLD</span>
            <h1>เมืองนักลงทุน</h1>
          </div>
        </div>
        <div className={s.topControls}>
          <button type="button" className={s.online} onClick={() => setPanel('channels')} aria-label="สลับแชนแนลเมือง" title="สลับแชนแนล Ch.1–Ch.5 (รองรับ 200+ คน)">
            <Compass size={15} />
            <span>Ch.{world.channel || 1} · {world.districtCount}/40</span>
          </button>
          <button type="button" className={s.online} onClick={() => setPanel('pass')} aria-label="เปิด Season Pass ประจำเดือน" title="Season Pass ประจำเดือน Lv.1–30 (PRO 399 ปลดล็อกฟรี)">
            <Trophy size={15} />
            <span>Pass{passReadyCount > 0 ? ` (${passReadyCount})` : ''}</span>
          </button>
          <button type="button" className={s.online + ' ' + s.rpgShortcut} onClick={() => setPanel('gacha')} aria-label="ตู้กาชาคริสต์มาสและเหรียญ" title="ตู้กาชาคริสต์มาส SSR–E + เตาเผาของซ้ำ">
            <Gift size={15} />
            <span>{Number(coins).toLocaleString('th-TH')} 🪙</span>
          </button>
          <button type="button" className={s.online} onClick={() => city('rooms')} aria-label="เปิดสภานักลงทุน" title="สภานักลงทุน · ห้องคุย · ร้านผู้เล่น">
            <MessagesSquare size={16} />
            <span>สภา</span>
          </button>
          <button type="button" className={s.icon} onClick={toggleHeadSigns} aria-pressed={showHeadSigns} aria-label={showHeadSigns ? 'ซ่อนป้ายห้องบนหัว' : 'แสดงป้ายห้องบนหัว'} title={showHeadSigns ? 'ป้ายห้องบนหัว: เปิด' : 'ป้ายห้องบนหัว: ปิด'}>
            {showHeadSigns ? <Eye /> : <EyeOff />}
          </button>
          <button type="button" className={s.icon} data-indicator={announcements.length > 0} onClick={() => setPanel('gm')} aria-label="ประกาศเสียง GM" title="ประกาศเสียงจาก GM หนุ่ย">
            <Bell />
          </button>
          <button type="button" className={s.icon} onClick={() => setPanel('settings')} aria-label="ตั้งค่าเกม" title="ตั้งค่าเกม">
            <Settings2 />
          </button>
        </div>
      </header>

      {/* Server-Wide Live World Broadcast Pill (SSR / +7..+10 / ★5 MAX) */}
      {!panel && !scannerOverlay.open && <WorldBroadcastBanner broadcasts={rise.data?.broadcasts} />}

      {/* Compact Dismissible Guiding Quest Pill */}
      {!hideQuestPill && (
        <div className={s.questPill} role="region" aria-label="ภารกิจนำทาง">
          <button type="button" className={s.questPillMain} onClick={() => setPanel('quests')}>
            <Trophy size={15} />
            <span>
              {nextQuest ? (
                <><strong>เควสต่อไป</strong> · {nextQuest.title} (+{nextQuest.coins} 🪙)</>
              ) : (
                <><strong>คอมโบครบแล้ว!</strong> · เปิดกล่องรางวัลหรือเก็บรายได้กิจการ</>
              )}
            </span>
            <ChevronRight size={14} />
          </button>
          {activeGuide && (
            <button
              type="button"
              className={s.questGuideGo}
              onClick={() => guideToLandmark(activeGuide)}
              title={'เดินตามเส้นนำทางไป ' + activeGuide.name}
            >
              เดินไป
            </button>
          )}
          <button type="button" className={s.questPillClose} aria-label="ซ่อนแถบภารกิจ" onClick={() => setHideQuestPill(true)}>
            <X size={13} />
          </button>
        </div>
      )}

      <div className={s.zoom}>
        <button aria-label="ซูมเข้า" disabled={zoom >= 1.45} onClick={() => setZoom((v) => Math.min(1.45, v + 0.16))}><Plus /></button>
        <button aria-label="ซูมออก" disabled={zoom <= 0.68} onClick={() => setZoom((v) => Math.max(0.68, v - 0.16))}><Minus /></button>
      </div>

      {/* Bottom Profile & In-Game Scanner Trigger */}
      <div className={s.underHud}>
        <button type="button" className={s.profile} onClick={() => { setRpgMode('character'); setPanel('character'); }} aria-label="ดูตัวละครของฉัน">
          <img src={avatar} alt="" />
          <span>
            <small>{rise.data?.identity?.rankTitle || 'Beginner'} · Lv.{rise.data?.identity?.level || viewer.level || 1} · +{rpg.data?.profile?.refine ?? 0}{petMountActive ? ' · 🐎' : ''}</small>
            <strong>{appearance.alias || viewer.displayName || 'นักเดินทาง'}</strong>
          </span>
        </button>
        <div className={s.quick}>
          {rpg.data?.profile?.weapon && (
            <button type="button" className={s.icon + ' ' + s.rpgShortcut} onClick={() => openRpg('loadout', true)} aria-label="สแกนด้วยอาวุธ 1 คลิก" title="สแกนด้วยอาวุธ 1 คลิก">
              <Swords size={18} />
            </button>
          )}
          <button type="button" className={s.interact} data-scan-overlay onClick={() => openScanner('thai')} aria-label="เปิดหน้าสแกนหุ้นในเกม">
            <ChartCandlestick size={17} />
            <span>สแกนหุ้น</span>
          </button>
          <button
            type="button"
            className={s.icon}
            aria-label="โบกมือ"
            disabled={!allow}
            onClick={async () => {
              if (await act({ type: 'emote', mood: 'wave' }, 'โบกมือทักทายเพื่อนในลานแล้ว')) {
                void rise.act({ action: 'trackQuest', questId: 'social_wave' });
              }
            }}
          >
            <Hand />
          </button>
          <button type="button" className={s.interact} disabled={!allow} onClick={() => scene.current.nearest()}>
            <Hand size={17} />โต้ตอบ <kbd>E</kbd>
          </button>
        </div>
      </div>

      {/* Focused 4-Item Rise Bottom Dock */}
      <nav className={s.dock} aria-label="เมนูเกม">
        {dockItems.map(([id, title, Icon]) => {
          const badge = id === 'quests' ? readyQuestsCount : id === 'business' ? (pendingIdle > 0 ? `+${pendingIdle}` : 0) : id === 'portfolio' ? alertCount : 0;
          return (
            <button
              data-nav={id}
              key={id}
              onClick={() => {
                if (id === 'rpg') openRpg('loadout');
                else setPanel(id);
              }}
            >
              <Icon size={20} />
              <span>{title}</span>
              {badge ? <b>{badge}</b> : null}
            </button>
          );
        })}
      </nav>

      <LuckyCatWidget rpg={rpg} open={() => openRpg()} notify={(msg) => { setNotice(msg); void rise.reload(); }} />
      {dpad && <Dpad scene={scene} />}
      {connection !== 'ready' && <div className={s.connection} role="status">{connection === 'joining' ? 'กำลังเปิดเมืองนักลงทุน…' : 'ขาดการเชื่อมต่อ · กำลังกลับเข้าลาน'}</div>}
      {notice && !panel && !scannerOverlay.open && <div className={s.toast} role="status">{notice}</div>}

      {/* In-Game Scanner Overlay — Zero Page Reload, Exact Position Preserved! */}
      <QuayScannerOverlay
        open={scannerOverlay.open}
        initialMarket={scannerOverlay.market}
        initialSymbol={scannerOverlay.symbol}
        onClose={() => setScannerOverlay((o) => ({ ...o, open: false }))}
      />

      {panel && (
        <Dialog key={panel} panel={panel} onClose={() => setPanel('')}>
          {notice && <p role="status" className={s.message}>{notice}</p>}

          {panel === 'quests' && (
            <RiseQuestHub
              rise={rise}
              onGuide={guideToLandmark}
              onOpenArena={() => openRpg('arena')}
              onOpenBusiness={() => setPanel('business')}
              onOpenScanner={(m, sym) => openScanner(m, sym)}
              onOpenForge={() => openRpg('refine')}
              onOpenPortfolio={() => setPanel('portfolio')}
              onCoinsChanged={() => { void rpg.load('summary'); }}
            />
          )}

          {panel === 'business' && (
            <RiseBusinessHub rise={rise} onCoinsChanged={() => { void rpg.load('summary'); }} />
          )}

          {panel === 'portfolio' && (
            <RisePortfolioPetHub
              rise={rise}
              viewer={viewer}
              look={appearance}
              petCompanion={pet}
              progress={world.self.progress?.market}
              busy={busy}
              guest={guest}
              muted={muted}
              onOpenScanner={(m, sym) => openScanner(m, sym)}
              onCoinsChanged={() => { void rpg.load('summary'); }}
              onCare={care}
              onBuy={buy}
              onSelectPetSpecies={(speciesId) => saveLook({ ...appearance, pet: speciesId, chooseCompanion: true }, { close: false, message: 'เปลี่ยนคู่หูบนลานแล้ว!' })}
              onFloat={triggerFloat}
            />
          )}

          {panel === 'gacha' && (
            <RiseChristmasGachaPanel
              rise={rise}
              look={appearance}
              muted={muted}
              onCoinsChanged={() => { void rpg.load('summary'); }}
              onReloadAccount={reloadAccount}
              onEquipWearable={equipGachaWearable}
              onFloat={triggerFloat}
            />
          )}

          {panel === 'pass' && (
            <RiseSeasonPassPanel
              rise={rise}
              muted={muted}
              onCoinsChanged={() => { void rpg.load('summary'); }}
              onFloat={triggerFloat}
            />
          )}

          {panel === 'quiz' && (
            <RiseTimedQuizPanel rise={rise} muted={muted} onCoinsChanged={() => { void rpg.load('summary'); }} onFloat={triggerFloat} />
          )}

          {panel === 'whale' && (
            <RiseWhaleBoothPanel
              rise={rise}
              rpg={rpg}
              onOpenForge={() => openRpg('refine')}
              onOpenScanner={(m, sym) => openScanner(m, sym)}
            />
          )}

          {panel === 'channels' && (
            <div className={s.panelBody}>
              <div className={s.sectionIntro}><span>ระบบแชนแนล MMORPG</span><strong>รองรับ 200+ คนพร้อมกันแบบไม่แออัด</strong></div>
              <p>แต่ละแชนแนลออกแบบให้เดินสบายตาที่ 40 คน/ห้อง คุณสามารถสลับแชนแนลไปเจอกลุ่มเพื่อนได้ทันทีโดยไม่เสียตำแหน่งยืน</p>
              <div className={s.destinations}>
                {(world.channels || [1, 2, 3, 4, 5].map((id) => ({ id, count: id === 1 ? world.districtCount : 0, comfortMax: 40 }))).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    aria-pressed={(world.channel || 1) === ch.id}
                    disabled={busy || !allow}
                    onClick={async () => {
                      if (await act({ type: 'channel', channel: ch.id }, `ย้ายมาที่แชนแนล ${ch.id} แล้ว`)) setPanel('');
                    }}
                  >
                    <Compass />
                    <span>
                      แชนแนล {ch.id} {(world.channel || 1) === ch.id ? '· อยู่ห้องนี้' : ''}
                      <small>{ch.count} / {ch.comfortMax} คน (สบายตา)</small>
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            </div>
          )}

          {panel === 'rpg' && (
            <div>
              <div className={s.cityTabs} role="tablist" aria-label="สลับโหมดตีบวกและแต่งตัว">
                <button type="button" aria-pressed={rpgMode === 'rpg'} onClick={() => setRpgMode('rpg')}><Swords size={15} /> อาวุธ · ตีบวก · Arena</button>
                <button type="button" aria-pressed={rpgMode === 'character'} onClick={() => setRpgMode('character')}><UserRound size={15} /> แต่งตัว · หมวก · ฉายา</button>
              </div>
              {rpgMode === 'rpg' ? (
                <QuayRpg
                  rpg={rpg}
                  initialTab={rpgTab}
                  autoScan={launchScan}
                  avatar={avatar}
                  alias={appearance.alias || viewer.displayName || 'นักเดินทาง'}
                  guest={guest}
                  onStalls={() => city('stalls')}
                  onOpenWhale={() => setPanel('whale')}
                  onOpenScanner={(m, sym) => openScanner(m, sym)}
                />
              ) : (
                <div className={s.panelBody}>
                  <QuayCharacter
                    viewer={viewer}
                    look={appearance}
                    rank={rank}
                    progress={world.self.progress?.market}
                    guest={guest}
                    busy={busy}
                    ready={allow}
                    identity={rise.data?.identity}
                    mantleEquipped={mantleEquipped}
                    hasXmasMantle={hasXmasMantle}
                    onToggleMantle={() => rise.act({ action: 'toggleGachaMantle' })}
                    onSelectTitle={(title) => rise.act({ action: 'setTitle', title })}
                    onSave={saveLook}
                    onInstantEquip={(next) => saveLook(next, { close: false, message: 'สวมใส่บนตัวละครทันทีแล้ว!' })}
                    onBuy={buy}
                    onGear={gearPurchase}
                    onOpenCompanion={() => setPanel('portfolio')}
                    onRewards={() => setPanel('quests')}
                  />
                </div>
              )}
            </div>
          )}

          {panel === 'character' && (
            <div className={s.panelBody}>
              <QuayCharacter
                viewer={viewer}
                look={appearance}
                rank={rank}
                progress={world.self.progress?.market}
                initialArea="gear"
                guest={guest}
                busy={busy}
                ready={allow}
                identity={rise.data?.identity}
                mantleEquipped={mantleEquipped}
                hasXmasMantle={hasXmasMantle}
                onToggleMantle={() => rise.act({ action: 'toggleGachaMantle' })}
                onSelectTitle={(title) => rise.act({ action: 'setTitle', title })}
                onSave={saveLook}
                onInstantEquip={(next) => saveLook(next, { close: false, message: 'สวมใส่บนตัวละครทันทีแล้ว!' })}
                onBuy={buy}
                onGear={gearPurchase}
                onOpenCompanion={() => setPanel('portfolio')}
                onRewards={() => setPanel('quests')}
              />
            </div>
          )}

          {panel === 'map' && (
            <div className={s.panelBody}>
              <div className={s.sectionIntro}><span>แผนที่เมืองเดียว</span><strong>5 จุดหลักที่กดเล่นได้จริง</strong></div>
              <div className={s.mapCard}>
                <img src={atlasRoot + 'district-mobile.webp'} alt="แผนที่เมืองนักลงทุน" />
                {Object.values(RISE_LANDMARKS).map((place) => (
                  <button
                    key={place.id}
                    aria-label={'เดินไป' + place.name}
                    style={{ left: place.x / 15 + '%', top: Math.min(92, place.y / 10) + '%' }}
                    onClick={() => guideToLandmark(place)}
                  >
                    <Compass size={16} />
                  </button>
                ))}
              </div>
              <div className={s.destinations}>
                {Object.values(RISE_LANDMARKS).map((place) => (
                  <button key={place.id} onClick={() => guideToLandmark(place)}>
                    <Compass />
                    <span>{place.name}<small>{place.detail}</small></span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            </div>
          )}

          {panel === 'bench' && (
            <div className={s.panelBody}>
              <h3>พักที่ม้านั่งริมน้ำ</h3>
              <p>เลือกท่าพัก หรือสลับโหมดขี่สัตว์เลี้ยงของคุณ</p>
              <div className={s.row}>
                {[['seated', 'นั่งพัก'], ['sleeping', 'นอนพัก']].map(([pose, label]) => (
                  <button key={pose} className={s.primary} onClick={async () => { if (await act({ type: 'rest', pose })) setPanel(''); }}>
                    {label}
                  </button>
                ))}
                {rise.data?.pet?.mountUnlocked && (
                  <button className={s.secondary} onClick={async () => { await rise.act({ action: 'toggleMount' }); setPanel(''); }}>
                    {petMountActive ? 'ลงจากสัตว์ขี่' : '🐎 ขึ้นขี่สัตว์เลี้ยง'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Player-Only GM Broadcast Log (NO GM Studio controls on /community!) */}
          {panel === 'gm' && <QuayAnnouncements announcements={announcements} />}

          {panel === 'social' && (
            <QuaySocial
              initialMarket={initialMarket}
              initialSymbol={initialSymbol}
              directory={directory}
              roomId={roomId}
              openRoom={setRoomId}
              initialTab={socialTab}
              world={world}
              viewer={viewer}
              ready={allow}
            >
              <div className={s.panelBody}>
                <div className={s.sectionIntro}><span>{guest ? 'ลานฝึกส่วนตัว' : 'เมืองนักลงทุนส่วนกลาง'}</span><strong>{world.districtCount} คน</strong></div>
                <div className={s.socialList}>
                  {[world.self, ...world.peers].map((p) => (
                    <div key={p.id}>
                      <img src={atlasRoot + 'face-' + (p.look.character === 'short' ? 'hero-rookie' : p.look.character) + '.webp'} alt="" />
                      <span>{p.look.alias || 'นักเดินทาง'}<small>นักลงทุน NUGAOM</small></span>
                    </div>
                  ))}
                </div>
                {guest ? (
                  <a className={s.primary} href="/api/auth/line/start?returnTo=%2Fcommunity">เข้า LINE เพื่อพบเพื่อนในลาน</a>
                ) : (
                  <div className={s.row}>
                    {[['wave', 'โบกมือ'], ['heart', 'ส่งหัวใจ'], ['idea', 'แชร์ไอเดีย']].map(([m, l]) => (
                      <button key={m} onClick={async () => { await act({ type: 'emote', mood: m }); setPanel(''); }}>{l}</button>
                    ))}
                  </div>
                )}
              </div>
            </QuaySocial>
          )}

          {panel === 'settings' && (
            <div className={s.panelBody}>
              <div className={s.destinations}>
                <button onClick={toggleSound}>{muted ? <VolumeX /> : <Volume2 />}<span>เสียงฝีเท้าในเมือง<small>{muted ? 'ปิดอยู่' : 'เปิดอยู่'}</small></span></button>
                <button onClick={togglePad}><Footprints /><span>แผงปุ่มเดินสี่ทิศบนจอ<small>{dpad ? 'เปิดอยู่' : 'ปิดอยู่'}</small></span></button>
                <button onClick={toggleHeadSigns}>{showHeadSigns ? <Eye /> : <EyeOff />}<span>ป้ายห้องคุยบนหัวตัวละคร<small>{showHeadSigns ? 'แสดงอยู่' : 'ซ่อนอยู่'}</small></span></button>
                <button onClick={() => openScanner('thai')}><ChartCandlestick /><span>เปิดสแกนหุ้นแบบไม่หลุดเกม<small>Overlay ซ้อนบนหน้าเมือง</small></span><ChevronRight /></button>
              </div>
              <div className={s.paperNote}>
                <strong>การควบคุม</strong>
                <p>แตะพื้นเพื่อเดิน หรือใช้ปุ่มลูกศร (↑ ↓ ← →) · กด E เพื่อโต้ตอบกับซุ้มใกล้ตัว · เส้นประเรืองแสงบนพื้นจะชี้ไปยังจุดทำเควสถัดไปเสมอ</p>
              </div>
            </div>
          )}
        </Dialog>
      )}
      <RiseInspectPlayerCard
        profile={inspectedProfile}
        busy={rise.busy}
        onCheer={cheerActor}
        onClose={() => setInspectedProfile(null)}
      />
    </main>
  );
}
