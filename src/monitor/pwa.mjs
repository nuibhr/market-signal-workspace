// PWA registration, Media Session lock-screen controls, and background audio keep-alive.

// 1-second 8kHz mono PCM silence WAV (valid minimal RIFF header, ~8 KB base64 would be noisy;
// 0.25s 8kHz 8-bit unsigned silence = 2000 samples of 0x80).
const SILENT_PCM_SAMPLES = 2000;
let cachedSilentWavUrl = null;

export function silentKeepAliveWavUrl() {
  if (cachedSilentWavUrl) return cachedSilentWavUrl;
  const totalBytes = 44 + SILENT_PCM_SAMPLES;
  const bytes = new Uint8Array(totalBytes);
  const view = new DataView(bytes.buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) bytes[offset + i] = str.charCodeAt(i);
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, totalBytes - 8, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, 8000, true); // Sample rate
  view.setUint32(28, 8000, true); // Byte rate
  view.setUint16(32, 1, true); // Block align
  view.setUint16(34, 8, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, SILENT_PCM_SAMPLES, true);
  bytes.fill(0x80, 44);

  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  cachedSilentWavUrl = `data:audio/wav;base64,${b64}`;
  return cachedSilentWavUrl;
}

export function isStandaloneDisplay(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  try {
    if (win.matchMedia?.('(display-mode: standalone)')?.matches) return true;
    if (win.navigator?.standalone === true) return true;
  } catch {}
  return false;
}

export function isIosSafari(win = typeof window !== 'undefined' ? window : null) {
  const ua = win?.navigator?.userAgent || '';
  if (!ua) return false;
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (win?.navigator?.maxTouchPoints ?? 0) > 1);
  if (!isIos) return false;
  return !/CriOS|FxiOS|EdgiOS|OPiOS|Line\//i.test(ua);
}

export async function registerPwaServiceWorker(win = typeof window !== 'undefined' ? window : null) {
  const sw = win?.navigator?.serviceWorker;
  if (!sw || typeof sw.register !== 'function') return null;
  try {
    return await sw.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

export function updateMediaSession(
  win = typeof window !== 'undefined' ? window : null,
  {
    title = 'Nugaom AI Pick · เฝ้าตลาดพื้นหลัง',
    artist = 'Nugaom Monitor',
    album = 'สัญญาณเทรดและข่าวตลาด',
    playing = true,
    onPlay = null,
    onPause = null,
    onPrevious = null,
    onNext = null,
  } = {}
) {
  const session = win?.navigator?.mediaSession;
  if (!session) return false;
  try {
    const Metadata = win.MediaMetadata || globalThis.MediaMetadata;
    if (typeof Metadata === 'function') {
      session.metadata = new Metadata({
        title,
        artist,
        album,
        artwork: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
    }
    session.playbackState = playing ? 'playing' : 'paused';
    const bind = (action, handler) => {
      try {
        session.setActionHandler(action, handler || null);
      } catch {}
    };
    bind('play', onPlay);
    bind('pause', onPause);
    bind('previoustrack', onPrevious);
    bind('nexttrack', onNext);
    return true;
  } catch {
    return false;
  }
}

export function createSilentKeepAliveAudio(win = typeof window !== 'undefined' ? window : null) {
  let audio = null;
  let active = false;

  const ensureAudio = () => {
    if (audio) return audio;
    const AudioCtor = win?.Audio;
    if (!AudioCtor) return null;
    audio = new AudioCtor(silentKeepAliveWavUrl());
    audio.loop = true;
    audio.playsInline = true;
    audio.volume = 0.001;
    return audio;
  };

  return {
    get active() {
      return active;
    },
    async start() {
      const el = ensureAudio();
      if (!el) return false;
      try {
        await el.play?.();
        active = true;
        return true;
      } catch {
        active = false;
        return false;
      }
    },
    stop() {
      active = false;
      if (!audio) return;
      try {
        audio.pause?.();
        audio.currentTime = 0;
      } catch {}
    },
    dispose() {
      this.stop();
      audio = null;
    },
  };
}

export async function showBackgroundNotification(
  win = typeof window !== 'undefined' ? window : null,
  { title, body, url = '/thai', tag = 'nugaom-signal' } = {}
) {
  if (!win || !title) return false;
  const Notif = win.Notification;
  if (!Notif || Notif.permission !== 'granted') return false;
  if (win.document?.visibilityState === 'visible') return false;

  const options = {
    body: body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag,
    renotify: true,
    data: { url },
  };
  try {
    const reg = await win.navigator?.serviceWorker?.ready;
    if (reg?.showNotification) {
      await reg.showNotification(title, options);
      return true;
    }
  } catch {}
  try {
    const n = new Notif(title, options);
    n.onclick = () => {
      try { win.focus?.(); } catch {}
    };
    return true;
  } catch {
    return false;
  }
}
