import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  createSilentKeepAliveAudio,
  isIosSafari,
  isStandaloneDisplay,
  registerPwaServiceWorker,
  showBackgroundNotification,
  silentKeepAliveWavUrl,
  updateMediaSession,
} from './pwa.mjs';
import {
  backgroundAudioPreference,
  saveBackgroundAudioPreference,
} from './preferences.mjs';

test('manifest.webmanifest, service worker, and PWA icons are present and valid', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/thai');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  assert.ok(existsSync('public/icons/icon-192.png'));
  assert.ok(existsSync('public/icons/icon-512.png'));
  assert.ok(existsSync('public/icons/apple-touch-icon.png'));
  assert.ok(existsSync('public/sw.js'));
  const sw = readFileSync('public/sw.js', 'utf8');
  assert.match(sw, /self\.addEventListener\('fetch'/);
  assert.match(sw, /\/api\//);
});

test('silentKeepAliveWavUrl produces a valid base64 RIFF/WAVE data URI and keep-alive toggles cleanly', async () => {
  const url = silentKeepAliveWavUrl();
  assert.ok(url.startsWith('data:audio/wav;base64,'));
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  assert.equal(bytes.slice(0, 4).toString('ascii'), 'RIFF');
  assert.equal(bytes.slice(8, 12).toString('ascii'), 'WAVE');

  const instances = [];
  class FakeAudio {
    constructor(src) {
      this.src = src;
      this.paused = true;
      instances.push(this);
    }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  }
  const keepAlive = createSilentKeepAliveAudio({ Audio: FakeAudio });
  assert.equal(await keepAlive.start(), true);
  assert.equal(keepAlive.active, true);
  assert.equal(instances[0].loop, true);
  assert.equal(instances[0].paused, false);
  keepAlive.stop();
  assert.equal(keepAlive.active, false);
  assert.equal(instances[0].paused, true);
});

test('MediaSession updates metadata, playbackState, and action handlers safely', () => {
  const actions = new Map();
  let assignedMetadata = null;
  class FakeMetadata {
    constructor(data) { Object.assign(this, data); }
  }
  const fakeWindow = {
    MediaMetadata: FakeMetadata,
    navigator: {
      mediaSession: {
        set metadata(v) { assignedMetadata = v; },
        get metadata() { return assignedMetadata; },
        playbackState: 'none',
        setActionHandler(action, fn) { actions.set(action, fn); },
      },
    },
  };
  const ok = updateMediaSession(fakeWindow, {
    title: 'Grand Capital Dawn',
    artist: 'Nugaom Plaza BGM',
    playing: true,
    onPlay: () => {},
    onPause: () => {},
  });
  assert.equal(ok, true);
  assert.equal(assignedMetadata.title, 'Grand Capital Dawn');
  assert.equal(fakeWindow.navigator.mediaSession.playbackState, 'playing');
  assert.equal(typeof actions.get('play'), 'function');
  assert.equal(typeof actions.get('pause'), 'function');
});

test('standalone and iOS Safari detection, service worker registration, background notifications, and prefs work', async () => {
  assert.equal(isStandaloneDisplay({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(isStandaloneDisplay({ navigator: { standalone: true } }), true);
  assert.equal(isIosSafari({ navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' } }), true);
  assert.equal(isIosSafari({ navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130.0 Mobile/15E148 Safari/604.1' } }), false);

  let registered = null;
  await registerPwaServiceWorker({ navigator: { serviceWorker: { register: async (path, opts) => { registered = { path, opts }; return registered; } } } });
  assert.deepEqual(registered, { path: '/sw.js', opts: { scope: '/' } });

  const shown = [];
  const notifWin = {
    document: { visibilityState: 'hidden' },
    Notification: { permission: 'granted' },
    navigator: { serviceWorker: { ready: Promise.resolve({ showNotification: async (t, o) => shown.push([t, o]) }) } },
  };
  assert.equal(await showBackgroundNotification(notifWin, { title: 'PTT · เข้าแผน', body: '37.90', url: '/thai' }), true);
  assert.equal(shown[0][0], 'PTT · เข้าแผน');

  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(backgroundAudioPreference(storage), true);
  saveBackgroundAudioPreference(storage, false);
  assert.equal(backgroundAudioPreference(storage), false);
});
