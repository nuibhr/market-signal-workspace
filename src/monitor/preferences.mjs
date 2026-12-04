const KEY='nugaom-monitor-sound-v1';
const BG_KEY='nugaom-monitor-bg-audio-v1';
export const SOUND_PREFERENCE_KEY=KEY;
export const BACKGROUND_AUDIO_PREFERENCE_KEY=BG_KEY;
export const SOUND_CHANGE_EVENT='nugaom:sound-preference';
export const BACKGROUND_AUDIO_CHANGE_EVENT='nugaom:bg-audio-preference';

const subscribers = new Set();

export function soundPreference(storage) {
  try {
    return storage?.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveSoundPreference(storage, enabled) {
  try {
    storage?.setItem(KEY, enabled ? 'on' : 'off');
  } catch {}
  for (const callback of subscribers) {
    try {
      callback(Boolean(enabled));
    } catch {}
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(SOUND_CHANGE_EVENT, { detail: { enabled } }));
    } catch {}
  }
}

export function backgroundAudioPreference(storage) {
  try {
    return storage?.getItem(BG_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveBackgroundAudioPreference(storage, enabled) {
  try {
    storage?.setItem(BG_KEY, enabled ? 'on' : 'off');
  } catch {}
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(BACKGROUND_AUDIO_CHANGE_EVENT, { detail: { enabled: Boolean(enabled) } }));
    } catch {}
  }
}

export function subscribeSoundPreference(callback) {
  if (typeof callback !== 'function') return () => {};
  subscribers.add(callback);

  const storageHandler = (event) => {
    if (event.type === 'storage' && event.key === KEY) {
      let storage;
      try { storage = window.localStorage; } catch {}
      callback(soundPreference(storage));
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', storageHandler);
  }

  return () => {
    subscribers.delete(callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', storageHandler);
    }
  };
}
