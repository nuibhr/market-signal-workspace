import { defaultAppearance, petSpritePath, readAppearance, spritePath } from './appearance.mjs';

const MAX_PLAYERS = 100;
const TTL_MS = 120_000;
const EMOTE_TTL_MS = 7_000;
const VALID_EMOTES = new Set(['', 'bull', 'bear', 'tp', 'fire', 'coffee', 'wave']);
const VALID_ZONES = new Set(['courtyard', 'thai', 'dr', 'tfex', 'us', 'lounge', 'forex', 'fountain']);

function store() {
  if (!globalThis.__nugaomPlazaPresence) {
    globalThis.__nugaomPlazaPresence = new Map();
  }
  return globalThis.__nugaomPlazaPresence;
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

  // Soft throttle: ignore bursts faster than 250ms unless emote/bubble changed
  const emote = VALID_EMOTES.has(payload.emote) ? payload.emote : '';
  const hasEmote = Boolean(emote);
  if (prev && !hasEmote && now - prev.updatedAt < 250) {
    return prev;
  }

  const appearance = payload.appearance ? readAppearance(payload.appearance) : prev?.appearance || defaultAppearance;
  const x = clamp(payload.x, 4, 96, prev?.x ?? 50);
  const y = clamp(payload.y, 18, 94, prev?.y ?? 72);
  const facing = payload.facing === 'left' ? 'left' : payload.facing === 'right' ? 'right' : (prev?.facing || 'right');
  const zone = VALID_ZONES.has(payload.zone) ? payload.zone : (prev?.zone || 'courtyard');
  const bubble = typeof payload.bubble === 'string'
    ? payload.bubble.trim().slice(0, 60)
    : (appearance.bubble || prev?.bubble || '');

  const entry = {
    id,
    alias: (payload.alias || appearance.alias || prev?.alias || 'นักเดินทาง').trim().slice(0, 24),
    level: Math.max(1, Math.min(99, Math.floor(Number(payload.level ?? prev?.level ?? 1)))),
    isVip: Boolean(payload.isVip ?? prev?.isVip ?? false),
    isGuest: Boolean(payload.isGuest ?? prev?.isGuest ?? false),
    appearance,
    sprite: spritePath(appearance),
    petSprite: petSpritePath(appearance.pet),
    x,
    y,
    facing,
    zone,
    bubble,
    emote: hasEmote ? emote : (prev && now < prev.emoteUntil ? prev.emote : ''),
    emoteUntil: hasEmote ? now + EMOTE_TTL_MS : (prev?.emoteUntil || 0),
    updatedAt: now,
  };
  map.set(id, entry);
  return entry;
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
      sprite: entry.sprite,
      petSprite: entry.petSprite,
      costume: entry.appearance?.costume || 'traveler',
      title: entry.appearance?.title || 'นักเดินทางตลาดหุ้น',
      x: entry.x,
      y: entry.y,
      facing: entry.facing,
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
  };
}
