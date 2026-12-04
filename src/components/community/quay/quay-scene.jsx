'use client';
import { forwardRef, memo, useEffect, useImperativeHandle, useRef } from 'react';
import { Armchair, Building2, ChartCandlestick, Crown, Gift, Hammer, HelpCircle, MapPin, Trophy } from 'lucide-react';
import { atlasRoot, distance, inDirection, travelAt, WORLD } from '../../../community/quay/terrain.mjs';
import { itemImage } from '../../../community/quay/catalog.mjs';
import { RISE_LANDMARKS } from '../../../community/quay/rise-catalog.mjs';
import foreground from '../../../community/quay/occlusion.json';
import { gearById, quayHatVars } from '../../../community/gear.mjs';
import s from './quay.module.css';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const coords = (point) => ({ left: point.x, top: point.y, zIndex: Math.round(point.y) });
const emotes = { wave: '👋', heart: '♥', idea: '✦' };
const keyDirections = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

const LANDMARK_LIST = [
  { ...RISE_LANDMARKS.business, Icon: Building2, action: { kind: 'business' }, npc: 'actor-braid.webp', mascot: 'pet-cat-form-2.webp', prop: 'rpg/cat.webp', tone: 'gold', tag: 'เก็บ 🪙 อัตโนมัติ' },
  { ...RISE_LANDMARKS.scanner, Icon: ChartCandlestick, action: { kind: 'scanner' }, npc: 'actor-glasses.webp', mascot: 'pet-owl-form-2.webp', prop: 'rpg/trend.webp', tone: 'cyan', tag: 'สแกน 4 ตลาด' },
  { ...RISE_LANDMARKS.arena, Icon: Trophy, action: { kind: 'arena' }, npc: 'actor-veteran.webp', mascot: 'pet-bull-form-2.webp', prop: 'rpg/bull.webp', tone: 'amber', tag: 'Daily Pick +200' },
  { ...RISE_LANDMARKS.forge, Icon: Hammer, action: { kind: 'forge' }, npc: 'actor-alchemist.webp', mascot: null, prop: 'rpg/breakout.webp', tone: 'violet', tag: 'ตีบวก +10' },
  { ...RISE_LANDMARKS.whale, Icon: Crown, action: { kind: 'whale' }, npc: 'actor-lady.webp', mascot: 'pet-bull-form-1.webp', prop: 'rpg/volume.webp', tone: 'gold', tag: 'เข้าได้เมื่อ +7' },
  { ...RISE_LANDMARKS.gacha, Icon: Gift, action: { kind: 'gacha' }, npc: null, mascot: null, prop: '/community/gear/xmas_gold_crown.webp', tone: 'festive', tag: '🎄 สุ่ม SSR–E' },
  { ...RISE_LANDMARKS.quiz, Icon: HelpCircle, action: { kind: 'quiz' }, npc: 'actor-short.webp', mascot: 'pet-owl-idle.webp', prop: 'rpg/scroll.webp', tone: 'cyan', tag: '❓ 10 รอบ/วัน' },
  { ...RISE_LANDMARKS.bench, Icon: Armchair, action: { kind: 'bench' }, npc: null, mascot: 'pet-cat-idle.webp', prop: null, tone: 'warm', tag: 'พัก / ขี่สัตว์เลี้ยง' },
];

const Actor = memo(function Actor({ walker, self, nodes, room, onRoom, showHeadSigns, mountActive, petBubble, onPetBubbleClick, refineTier = 'none', activeTitle = '', mantleEquipped = false, floatingPopup = null, onInspect }) {
  const look = walker.look;
  const rank = walker.progress?.rank || 'rookie';
  const hero = look.character === 'short';
  const relic = walker.progress?.relic;
  const petForm = walker.progress?.market?.form || 0;
  const art = hero ? 'hero-' + rank : look.character;
  const hatStyle = gearById.has(look.hat) ? quayHatVars(look.character, rank, look.hat) : undefined;
  const mounted = Boolean(self && mountActive && look.pet !== 'none');

  return (
    <div
      ref={(el) => { if (el) nodes.current.set(walker.id, el); else nodes.current.delete(walker.id); }}
      className={s.actor}
      data-q-actor={walker.id}
      data-self={self || undefined}
      data-hero={hero || undefined}
      data-mounted={mounted ? 'true' : undefined}
      data-pose={walker.pose}
      data-has-mood={walker.mood ? 'true' : undefined}
      aria-label={look.alias || 'นักเดินทาง'}
    >
      <span className={s.shadow} />
      <span className={s.feet} />
      <span className={s.rankAura} data-rank={mounted ? 'harbormaster' : rank} data-refine={self ? refineTier : 'none'} />
      <span className={s.figurine}>
        <span className={s.body} data-hero={hero || undefined} style={{ backgroundImage: 'url(' + atlasRoot + 'actor-' + art + '.webp)' }} />
      </span>
      {relic && <img className={s.relic} src={itemImage(relic.kind)} alt="" data-relic={relic.kind} data-level={relic.itemLevel} />}
      <span
        className={s.poseArt}
        style={{
          '--pickup': 'url(' + atlasRoot + 'pose-' + art + '-pickup.webp)',
          '--seated': 'url(' + atlasRoot + 'pose-' + art + '-seated.webp)',
          '--sleeping': 'url(' + atlasRoot + 'pose-' + art + '-sleeping.webp)',
        }}
      />
      <span className={s.outfit} aria-hidden="true">
        {(self && mantleEquipped) ? (
          <span
            className={s.clothing}
            data-mantle="true"
            style={{
              '--cloth-front': 'url(' + atlasRoot + 'wear-xmas_noble-front.webp)',
              '--cloth-back': 'url(' + atlasRoot + 'wear-xmas_noble-back.webp)',
            }}
          />
        ) : look.costume !== 'traveler' && (
          <span
            className={s.clothing}
            style={{
              '--cloth-front': 'url(' + atlasRoot + 'wear-' + look.costume + '-front.webp)',
              '--cloth-back': 'url(' + atlasRoot + 'wear-' + look.costume + '-back.webp)',
            }}
          />
        )}
        {['hat', 'hand'].map((slot) => {
          const item = gearById.get(look[slot]);
          return item && (
            <img
              key={slot}
              className={s[slot]}
              data-tier={item.tier?.glow || 'none'}
              style={slot === 'hat' ? hatStyle : undefined}
              alt=""
              src={item.image}
            />
          );
        })}
      </span>
      {look.pet !== 'none' && (
        <span
          className={s.pet}
          data-form={mounted ? 2 : petForm}
          data-mounted={mounted ? 'true' : undefined}
          style={{
            '--idle': 'url(' + atlasRoot + 'pet-' + look.pet + (petForm ? '-form-' + petForm : '-idle') + '.webp)',
            '--walking': 'url(' + atlasRoot + 'pet-' + look.pet + (petForm ? '-form-' + petForm : '-walk') + '.webp)',
          }}
        />
      )}
      {self && petBubble && (
        <button
          type="button"
          className={s.petBubble}
          data-kind={petBubble.kind}
          onClick={() => onPetBubbleClick?.(petBubble)}
        >
          <span>{petBubble.text}</span>
        </button>
      )}
      {showHeadSigns && room && (
        <button className={s.headSign} aria-label={'เข้าห้อง ' + room.title} onClick={() => onRoom(room.id)}>
          <span>●</span>{room.title}
        </button>
      )}
      <span className={s.name}>{self ? (mounted ? 'คุณ · 🐎' : 'คุณ') : look.alias || 'นักเดินทาง'}</span>
      {self && activeTitle && activeTitle !== 'นักเดินทางมือใหม่' && <span className={s.actorTitle}>{activeTitle}</span>}
      {walker.mood && <span className={s.mood}>{emotes[walker.mood]}</span>}
      {self && floatingPopup && <span key={floatingPopup.id} className={s.floatPopup}>{floatingPopup.text}</span>}
      {onInspect && walker.id && walker.id !== 'local' && (
        <button
          type="button"
          className={s.actorInspectHit}
          aria-label={`ส่องโปรไฟล์ ${self ? 'ของคุณ' : look.alias || 'นักเดินทาง'}`}
          title={self ? 'คลิกดูการ์ดโปรไฟล์ของคุณ' : `คลิกส่องโปรไฟล์ & ส่งกำลังใจให้ ${look.alias || 'นักเดินทาง'}`}
          onClick={(e) => { e.stopPropagation(); onInspect(walker.id); }}
        />
      )}
    </div>
  );
});

const QuayScene = forwardRef(function QuayScene(
  { world, live, clock, send, onInteract, onNearest, blocked, target, guide, zoom, muted, rooms, onRoom, showHeadSigns = true, mountActive = false, petBubble = null, onPetBubbleClick, refineTier = 'none', activeTitle = '', quizOpen = false, mantleEquipped = false, floatingPopup = null, onInspect },
  ref
) {
  const roomByActor = new Map();
  for (const room of rooms) {
    const current = roomByActor.get(room.actorId);
    if (!current || room.createdAt > current.createdAt) roomByActor.set(room.actorId, room);
  }
  const stage = useRef(null), terrain = useRef(null), position = useRef(null), camera = useRef(null);
  const trailLine = useRef(null), trailDot = useRef(null);
  const intent = useRef(null), hold = useRef(null), keys = useRef(new Set()), pendingPickup = useRef(0);
  const config = useRef({});
  config.current = { live, clock, send, onInteract, onNearest, blocked, zoom, muted, guide, mountActive };
  const nodes = useRef(new Map());
  const wakeRef = useRef(null);
  const footSounds = useRef(null);

  function stopSound() { if (footSounds.current) { footSounds.current.close().catch(() => {}); footSounds.current = null; } }
  function enableSound() {
    if (config.current.muted || footSounds.current) return;
    const Engine = window.AudioContext || window.webkitAudioContext;
    if (Engine) { try { footSounds.current = new Engine(); void footSounds.current.resume().catch(() => {}); } catch {} }
  }
  function tone(freq, length = 0.045) {
    const audio = footSounds.current;
    if (!audio || config.current.muted || audio.state !== 'running') return;
    const oscillator = audio.createOscillator(), volume = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(freq, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(32, freq * 0.55), audio.currentTime + length);
    volume.gain.setValueAtTime(0.05, audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
    oscillator.connect(volume); volume.connect(audio.destination);
    oscillator.start(); oscillator.stop(audio.currentTime + length);
  }
  function here() { return travelAt(config.current.live.current.self.route, Date.now() + config.current.clock.current); }
  function walk(point, after = null) {
    if (!point) return;
    enableSound();
    wakeRef.current?.();
    const current = here();
    intent.current = null;
    if (after && distance(current, point) < 42) { onArrival(after); return; }
    intent.current = { point, after };
    void config.current.send({ type: 'move', x: point.x, y: point.y }).then((ok) => {
      if (!ok && intent.current?.point === point) intent.current = null;
    });
    stage.current?.focus({ preventScroll: true });
  }
  function onArrival(action) {
    if (action.kind === 'item') { pendingPickup.current = performance.now() + 540; tone(540, 0.12); }
    config.current.onInteract(action);
  }
  function step(dx, dy, range) {
    const boost = config.current.mountActive ? 1.35 : 1;
    const point = inDirection(here(), dx, dy, range * boost, 'quay');
    walk(point);
  }
  function release() {
    const wasHeld = hold.current?.long;
    clearTimeout(hold.current?.timer); hold.current = null; keys.current.clear();
    if (wasHeld) { intent.current = null; void config.current.send({ type: 'stop' }); }
  }
  function direction(dx, dy) {
    clearTimeout(hold.current?.timer);
    step(dx, dy, WORLD.stride);
    const key = { long: false }; hold.current = key;
    key.timer = setTimeout(() => { key.long = true; step(dx, dy, 1800); }, 150);
  }
  useImperativeHandle(ref, () => ({
    walk,
    step: (dx, dy) => step(dx, dy, WORLD.stride),
    direction,
    release,
    nearest: () => config.current.onNearest(here()),
    here,
    enableSound,
  }), []);

  useEffect(() => {
    const node = stage.current, plane = terrain.current, pin = position.current;
    let raf = 0, idleTimer = 0, last = 0, w = node.clientWidth, h = node.clientHeight, prevStep = -1, previousMotion = null;
    let latestWorld = null, people = new Map(), lastCamera = '', lastPinKey = '', lastTrailKey = '';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const observer = new ResizeObserver(() => { w = node.clientWidth; h = node.clientHeight; wake(); });
    observer.observe(node);

    function scheduleNext(isIdle) {
      if (document.hidden) return;
      if (isIdle) {
        idleTimer = setTimeout(() => { raf = requestAnimationFrame(render); }, 140);
      } else {
        raf = requestAnimationFrame(render);
      }
    }
    function wake() {
      clearTimeout(idleTimer);
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(render);
    }
    wakeRef.current = wake;

    function render(stamp) {
      const cfg = config.current, current = cfg.live.current, now = Date.now() + cfg.clock.current;
      const self = travelAt(current.self.route, now), phone = w < 720;
      const k = Math.max(w / WORLD.width, h / WORLD.height, (phone ? 0.91 : 1.02) * cfg.zoom);
      const destX = clamp(w * (phone ? 0.5 : 0.52) - self.x * k, Math.min(0, w - WORLD.width * k), 0);
      const destY = clamp(h * (phone ? 0.56 : 0.60) - self.y * k, Math.min(0, h - WORLD.height * k), 0);
      if (!camera.current) camera.current = { x: destX, y: destY, k };
      const cam = camera.current;
      const damping = reduced.matches ? 1 : 1 - Math.exp(-Math.min(stamp - last || 16, 80) / 85);
      last = stamp;
      const camDelta = Math.abs(destX - cam.x) + Math.abs(destY - cam.y);
      if (camDelta < 0.25) { cam.x = destX; cam.y = destY; }
      else { cam.x += (destX - cam.x) * damping; cam.y += (destY - cam.y) * damping; }
      cam.k = k;
      const transform = 'translate3d(' + cam.x.toFixed(1) + 'px,' + cam.y.toFixed(1) + 'px,0) scale(' + k.toFixed(3) + ')';
      if (transform !== lastCamera) { plane.style.transform = transform; lastCamera = transform; }
      const pinKey = self.x.toFixed(1) + ',' + self.y.toFixed(1);
      if (pin && pinKey !== lastPinKey) {
        lastPinKey = pinKey;
        pin.style.left = (self.x / WORLD.width) * 100 + '%';
        pin.style.top = (self.y / WORLD.height) * 100 + '%';
      }

      // Update guiding trail ONLY when player position or active guide actually changes (0 idle SVG churn!)
      const g = cfg.guide;
      const trailKey = g ? `${pinKey}:${g.x},${g.y}` : 'none';
      if (trailLine.current && trailDot.current && trailKey !== lastTrailKey) {
        lastTrailKey = trailKey;
        if (g && distance(self, g) > 36) {
          trailLine.current.setAttribute('x1', self.x.toFixed(1));
          trailLine.current.setAttribute('y1', self.y.toFixed(1));
          trailLine.current.setAttribute('x2', String(g.x));
          trailLine.current.setAttribute('y2', String(g.y));
          trailLine.current.style.opacity = '1';
          trailDot.current.setAttribute('cx', String(g.x));
          trailDot.current.setAttribute('cy', String(g.y));
          trailDot.current.style.opacity = '1';
        } else {
          trailLine.current.style.opacity = '0';
          trailDot.current.style.opacity = '0';
        }
      }

      if (current !== latestWorld) {
        people = new Map(current.peers.map((p) => [p.id, p]));
        people.set(current.self.id, current.self);
        latestWorld = current;
      }
      let anyMoving = self.moving || camDelta >= 0.25;
      for (const [id, el] of nodes.current) {
        const who = people.get(id); if (!who) continue;
        const me = who === current.self, p = me ? self : travelAt(who.route, now);
        if (p.moving) anyMoving = true;
        const picking = me ? stamp < pendingPickup.current : false;
        if (picking) anyMoving = true;
        const action = picking ? 'pickup' : who.pose;
        if (!p.moving && el.dataset.idle === String(who.route.start) && el.dataset.action === action) continue;
        el.dataset.idle = p.moving ? '' : String(who.route.start);
        const frame = p.moving && !reduced.matches ? 1 + (Math.floor(p.traveled / (WORLD.stride / 2)) % 3) : 0;
        const back = p.dy < -1, flipped = p.dx < -0.1;
        el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0)';
        el.style.zIndex = Math.round(p.y);
        el.style.setProperty('--col', (frame * 100) / 3 + '%');
        el.style.setProperty('--row', back ? '100%' : '0%');
        el.style.setProperty('--hero-col', frame % 2 ? '100%' : '0%');
        el.style.setProperty('--facing', flipped ? '-1' : '1');
        el.style.setProperty('--pet-x', flipped ? '19px' : '-55px');
        el.dataset.back = String(back);
        el.dataset.walking = String(p.moving);
        el.dataset.action = action;
        if (me) { el.dataset.x = p.x.toFixed(1); el.dataset.y = p.y.toFixed(1); }
      }
      const stride = Math.floor(self.traveled / WORLD.stride);
      if (previousMotion !== current.self.route.start) { previousMotion = current.self.route.start; prevStep = 0; }
      if (self.moving && stride > prevStep) { prevStep = stride; tone(stride % 2 ? 105 : 90); }
      const nav = intent.current;
      if (nav && !self.moving && distance(self, nav.point) < 46) { intent.current = null; if (nav.after) onArrival(nav.after); }
      scheduleNext(!anyMoving);
    }

    function visible() { if (document.hidden) { clearTimeout(idleTimer); cancelAnimationFrame(raf); release(); } else { wake(); } }
    function keyDown(e) {
      if (config.current.blocked || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input,textarea,select,dialog,[contenteditable=true]')) return;
      const d = keyDirections[e.key];
      if (!d) { if (e.key.toLowerCase() === 'e' && !e.repeat) { e.preventDefault(); config.current.onNearest(here()); } return; }
      e.preventDefault(); if (e.repeat || keys.current.has(e.key)) return;
      keys.current.add(e.key);
      wake();
      const vector = [...keys.current].reduce((p, k) => [p[0] + keyDirections[k][0], p[1] + keyDirections[k][1]], [0, 0]);
      direction(...vector);
    }
    function keyUp(e) {
      if (!keys.current.delete(e.key)) return; e.preventDefault();
      const remaining = [...keys.current];
      if (!remaining.length) { release(); return; }
      const vector = remaining.reduce((p, k) => [p[0] + keyDirections[k][0], p[1] + keyDirections[k][1]], [0, 0]);
      direction(...vector);
    }
    raf = requestAnimationFrame(render);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', release);
    return () => {
      clearTimeout(idleTimer);
      cancelAnimationFrame(raf);
      clearTimeout(hold.current?.timer);
      observer.disconnect();
      stopSound();
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', release);
    };
  }, []);

  const finger = useRef(null);
  return (
    <>
      <div
        ref={stage}
        className={s.stage}
        tabIndex={0}
        aria-label="แผนที่เมืองนักลงทุน แตะพื้นเพื่อเดิน หรือใช้ปุ่มลูกศร"
        onPointerDown={(e) => { if (!e.target.closest('button')) finger.current = [e.clientX, e.clientY]; }}
        onPointerUp={(e) => {
          const down = finger.current; finger.current = null;
          if (blocked || !down || e.target.closest('button') || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 12 || !camera.current) return;
          const box = stage.current.getBoundingClientRect(), c = camera.current;
          walk({ x: clamp((e.clientX - box.left - c.x) / c.k, 0, WORLD.width), y: clamp((e.clientY - box.top - c.y) / c.k, 0, WORLD.height) });
        }}
        onPointerCancel={() => { finger.current = null; }}
      >
        <div className={s.terrain} data-district="quay" ref={terrain} style={{ width: WORLD.width, height: WORLD.height }}>
          <svg className={s.guideTrail} viewBox={`0 0 ${WORLD.width} ${WORLD.height}`} aria-hidden="true">
            <line ref={trailLine} x1="0" y1="0" x2="0" y2="0" className={s.guideTrailLine} style={{ opacity: 0 }} />
            <circle ref={trailDot} cx="0" cy="0" r="14" className={s.guideTrailPulse} style={{ opacity: 0 }} />
          </svg>
          {foreground.map((prop) => {
            const xs = prop.points.map((p) => Math.round((p[0] * 5) / 3)), ys = prop.points.map((p) => Math.round((p[1] * 5) / 3));
            return (
              <img
                alt=""
                decoding="async"
                className={s.front}
                key={prop.id}
                src={atlasRoot + 'front-' + prop.id + '.webp'}
                style={{ left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs) + 1, zIndex: Math.round((prop.foot * 5) / 3) }}
              />
            );
          })}
          <span className={s.water} aria-hidden="true" />
          <div className={s.ambientMotion} aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
          {LANDMARK_LIST.map(({ id, name, x, y, Icon, action, npc, mascot, prop, tone, tag }) => (
            <button
              key={id}
              type="button"
              data-landmark={id}
              data-tone={tone}
              data-guided={guide?.id === id || (id === 'quiz' && quizOpen) ? 'true' : undefined}
              className={s.boothStation}
              style={coords({ x, y })}
              onClick={() => walk({ x, y }, action)}
            >
              <span className={s.boothPad} aria-hidden="true" />
              {npc && <span className={s.boothNpc} aria-hidden="true" style={{ backgroundImage: `url(${atlasRoot}${npc})` }} />}
              {mascot && <img decoding="async" className={s.boothMascot} src={atlasRoot + mascot} alt="" aria-hidden="true" />}
              {prop && <img decoding="async" className={s.boothProp} src={prop.startsWith('/') ? prop : atlasRoot + prop} alt="" aria-hidden="true" />}
              <span className={s.boothSign}>
                <Icon size={14} />
                <span>
                  <strong>{name}</strong>
                  <small>{id === 'quiz' && quizOpen ? '🔥 กำลังเปิดตอบ!' : tag}</small>
                </span>
              </span>
            </button>
          ))}
          {target && <span className={s.beacon} style={coords(target)} aria-hidden="true"><MapPin size={21} /></span>}
          {world.peers.map((p) => (
            <Actor key={p.id} walker={p} nodes={nodes} room={roomByActor.get(p.id)} onRoom={onRoom} showHeadSigns={showHeadSigns} onInspect={onInspect} />
          ))}
          <Actor
            self
            walker={world.self}
            nodes={nodes}
            room={roomByActor.get(world.self.id)}
            onRoom={onRoom}
            showHeadSigns={showHeadSigns}
            mountActive={mountActive}
            petBubble={petBubble}
            onPetBubbleClick={onPetBubbleClick}
            refineTier={refineTier}
            activeTitle={activeTitle}
            mantleEquipped={mantleEquipped}
            floatingPopup={floatingPopup}
            onInspect={onInspect}
          />
        </div>
      </div>
      <button type="button" className={s.mini} aria-label="เปิดแผนที่เมือง" onClick={() => onInteract({ kind: 'map' })}>
        <span className={s.miniMap} data-district="quay">
          <i ref={position} className={s.youPin} />
          {LANDMARK_LIST.map((place) => (
            <b key={place.id} className={s.sitePin} style={{ left: place.x / 15 + '%', top: place.y / 10 + '%' }} />
          ))}
          {guide && <em style={{ left: guide.x / 15 + '%', top: guide.y / 10 + '%' }} />}
        </span>
        <span>แผนที่เมือง <span>↗</span></span>
      </button>
    </>
  );
});

export default QuayScene;
