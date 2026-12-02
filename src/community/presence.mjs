import { defaultAppearance, petSpritePath, readAppearance, spritePath } from './appearance.mjs';

const MAX_PLAYERS = 100;
const TTL_MS = 120_000;
const WALK_MS = 850;
const EMOTE_TTL_MS = 7_000;
const SHOUT_TTL_MS = 15 * 60_000;
const MAX_SHOUTS = 25;
const VALID_EMOTES = new Set(['', 'bull', 'bear', 'tp', 'fire', 'coffee', 'wave', 'heart', 'bell']);
const VALID_ZONES = new Set(['courtyard', 'thai', 'dr', 'tfex', 'us', 'lounge', 'forex', 'fountain', 'cafe', 'bench', 'gazebo']);

function store() {
  if (!globalThis.__nugaomPlazaPresence) {
    globalThis.__nugaomPlazaPresence = new Map();
  }
  return globalThis.__nugaomPlazaPresence;
}

function shoutStore() {
  if (!globalThis.__nugaomPlazaShouts) {
    globalThis.__nugaomPlazaShouts = [];
  }
  return globalThis.__nugaomPlazaShouts;
}

export function pushPlazaShout({ id, senderId, alias, level = 1, isVip = false, text, x = 50, y = 70, kind = 'say' }, now = Date.now()) {
  const clean = String(text || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 140);
  if (!clean) return null;
  const list = shoutStore();
  const entry = {
    id: id || `${now}-${Math.random().toString(36).slice(2, 8)}`,
    senderId,
    alias: String(alias || 'นักเดินทาง').slice(0, 24),
    level: Math.max(1, Math.floor(Number(level) || 1)),
    isVip: Boolean(isVip),
    text: clean,
    x: Number(x) || 50,
    y: Number(y) || 70,
    kind,
    createdAt: now,
  };
  list.push(entry);
  while (list.length > MAX_SHOUTS) list.shift();
  return entry;
}

export function listPlazaShouts(now = Date.now()) {
  const list = shoutStore();
  while (list.length && now - list[0].createdAt > SHOUT_TTL_MS) {
    list.shift();
  }
  return list.slice(-18);
}

function clamp(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(2))));
}

export function prunePresence(now = Date.now()) {
  const map = store();
  for (const [id, entry] of map.entries()) {
    if (now - entry.updatedAt > TTL_MS) {
      map.delete(id);
    }
  }
  if (map.size > MAX_PLAYERS) {
    const oldest = [...map.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    while (map.size > MAX_PLAYERS && oldest.length) {
      const [id] = oldest.shift();
      map.delete(id);
    }
  }
}

export function upsertWalker(id, payload = {}, now = Date.now()) {
  if (!id || typeof id !== 'string' || id.length > 80) return null;
  prunePresence(now);
  const map = store();
  const prev = map.get(id);

  const emote = VALID_EMOTES.has(payload.emote) ? payload.emote : '';
  const hasEmote = Boolean(emote);
  const appearance = payload.appearance ? readAppearance(payload.appearance) : prev?.appearance || defaultAppearance;
  const pose = ['standing', 'seated', 'sleeping'].includes(payload.pose) ? payload.pose : appearance.pose;
  const effectiveAppearance = { ...appearance, pose };
  const x = clamp(payload.x, 4, 96, prev?.x ?? 50);
  const y = clamp(payload.y, 18, 94, prev?.y ?? 72);
  const facing = payload.facing === 'left' ? 'left' : payload.facing === 'right' ? 'right' : (prev?.facing || 'right');
  const zone = VALID_ZONES.has(payload.zone) ? payload.zone : (prev?.zone || 'courtyard');
  const bubble = typeof payload.bubble === 'string'
    ? payload.bubble.trim().slice(0, 60)
    : (appearance.bubble || prev?.bubble || '');

  const moved = prev && (prev.x !== x || prev.y !== y);
  const entry = {
    id,
    alias: (payload.alias || appearance.alias || prev?.alias || 'นักเดินทาง').trim().slice(0, 24),
    level: Math.max(1, Math.min(99, Math.floor(Number(payload.level ?? prev?.level ?? 1)))),
    isVip: Boolean(payload.isVip ?? prev?.isVip ?? false),
    isGm: Boolean(payload.isGm),
    isGuest: Boolean(payload.isGuest ?? prev?.isGuest ?? false),
    appearance: effectiveAppearance,
    sprite: spritePath(effectiveAppearance),
    petSprite: petSpritePath(effectiveAppearance.pet),
    x,
    y,
    facing,
    pose,
    zone,
    bubble,
    emote: hasEmote ? emote : (prev && now < prev.emoteUntil ? prev.emote : ''),
    emoteUntil: hasEmote ? now + EMOTE_TTL_MS : (prev?.emoteUntil || 0),
    walkUntil: moved ? now + WALK_MS : (prev?.walkUntil ?? 0),
    updatedAt: now,
  };
  map.set(id, entry);
  if (map.size > MAX_PLAYERS) prunePresence(now);
  return entry;
}

export function walkerNear(id, site, now = Date.now()) {
  const walker = store().get(id);
  return Boolean(walker && now - walker.updatedAt <= TTL_MS
    && Math.hypot(walker.x - site.x, walker.y - site.y) <= 4);
}

export function listWalkers({ excludeId = null, limit = MAX_PLAYERS, now = Date.now() } = {}) {
  prunePresence(now);
  const map = store();
  const out = [];
  for (const entry of map.values()) {
    if (excludeId && entry.id === excludeId) continue;
    out.push({
      id: entry.id,
      alias: entry.alias,
      level: entry.level,
      isVip: entry.isVip,
      isGuest: entry.isGuest,
      isGm: entry.isGm,
      sprite: entry.sprite,
      petSprite: entry.petSprite,
      appearance: { character: entry.appearance.character, costume: entry.appearance.costume, job: entry.appearance.job,
        pose: entry.pose, pet: entry.appearance.pet, title: entry.appearance.title, hat: entry.appearance.hat, hand: entry.appearance.hand },
      costume: entry.appearance?.costume || 'traveler',
      title: entry.appearance?.title || 'นักเดินทางตลาดหุ้น',
      x: entry.x,
      y: entry.y,
      facing: entry.facing,
      walking: now < entry.walkUntil,
      zone: entry.zone,
      bubble: entry.bubble,
      emote: now < entry.emoteUntil ? entry.emote : '',
      updatedAt: entry.updatedAt,
    });
    if (out.length >= limit) break;
  }
  return {
    onlineCount: map.size,
    capacity: MAX_PLAYERS,
    walkers: out,
    shouts: listPlazaShouts(now),
  };
}
