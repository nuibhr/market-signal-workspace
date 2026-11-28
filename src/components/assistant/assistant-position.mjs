export const MASCOT_WIDTH = 52;
export const MASCOT_HEIGHT = 52;

export function clampMascot(p, viewport) {
  const reserveBottom = viewport.width <= 960 && viewport.height >= 420 ? 92 : 14;
  const maxX = Math.max(8, viewport.width - MASCOT_WIDTH - 12);
  const maxY = Math.max(8, viewport.height - MASCOT_HEIGHT - reserveBottom);
  const defaultY = viewport.width <= 960 ? maxY - 8 : maxY - 16;
  return {
    x: Math.max(8, Math.min(maxX, Number.isFinite(p?.x) ? p.x : maxX)),
    y: Math.max(8, Math.min(maxY, Number.isFinite(p?.y) ? p.y : defaultY)),
  };
}

export function restoreMascot(raw, viewport) {
  let saved;
  try {
    saved = JSON.parse(raw);
  } catch {}
  if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.y) || saved.x < 0 || saved.x > 1 || saved.y < 0 || saved.y > 1) {
    return clampMascot(null, viewport);
  }
  return clampMascot(
    {
      x: saved.x * Math.max(1, viewport.width - MASCOT_WIDTH),
      y: saved.y * Math.max(1, viewport.height - MASCOT_HEIGHT),
    },
    viewport
  );
}

export function saveMascot(p, v) {
  return JSON.stringify({
    x: p.x / Math.max(1, v.width - MASCOT_WIDTH),
    y: p.y / Math.max(1, v.height - MASCOT_HEIGHT),
  });
}

export const CHAT_MAX_WIDTH = 440;

export function chatPlacement(p, v) {
  const width = Math.min(CHAT_MAX_WIDTH, v.width - 24);
  const height = Math.max(100, Math.min(600, v.height - 130));
  return {
    left: Math.max(
      12,
      Math.min(v.width - width - 12, p.x + MASCOT_WIDTH + 12 + width <= v.width ? p.x + MASCOT_WIDTH + 12 : p.x - width - 12)
    ),
    top: Math.max(12, Math.min(v.height - height - 12, p.y - height - 12 >= 12 ? p.y - height - 12 : p.y)),
    width,
    height,
  };
}

export function dockedChatPlacement(v) {
  const width = Math.min(CHAT_MAX_WIDTH, v.width - 24);
  const reserveBottom = v.width <= 960 && v.height >= 420 ? 84 : 24;
  const height = Math.max(100, Math.min(600, v.height - reserveBottom - 24));
  const left = Math.max(12, Math.min(v.width - width - 12, v.width - width - 48));
  const top = Math.max(12, Math.min(v.height - height - 12, v.height - height - reserveBottom));
  return { left, top, width, height };
}

export function resolveInitialDocked({ pathname = '/', storedPreference = null } = {}) {
  if (pathname === '/') return true;
  if (storedPreference === '1') return true;
  if (storedPreference === '0') return false;
  return false;
}
