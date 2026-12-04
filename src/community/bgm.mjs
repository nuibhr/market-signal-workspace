export const PLAZA_TRACKS = [
  { id: 'grand-capital-dawn', title: 'Grand Capital Dawn' },
  { id: 'golden-sand-bazaar', title: 'Golden Sand Bazaar' },
  { id: 'crystal-winter-village', title: 'Crystal Winter Village' },
  { id: 'breezy-trade-haven', title: 'Breezy Trade Haven' },
  { id: 'whispering-arcane-citadel', title: 'Whispering Arcane Citadel' },
];

// Finish the current round before drawing from the complete catalog again.
export function nextShuffleTrack(current, remaining, random = Math.random) {
  if (!remaining.length) {
    for (let index = 0; index < PLAZA_TRACKS.length; index++) remaining.push(index);
  }
  const choices = remaining.filter(index => index !== current);
  const next = choices[Math.floor(random() * choices.length)];
  remaining.splice(remaining.indexOf(next), 1);
  return next;
}

export function startShuffleRound(current) {
  return PLAZA_TRACKS.map((_, index) => index).filter(index => index !== current);
}

export function createPlazaMusic(context, fetchTrack = fetch) {
  const output = context.createGain();
  output.gain.value = 0;
  output.connect(context.destination);

  let request;
  let track;
  let buffer;
  let source;
  let offset = 0;
  let startedAt = 0;
  let guard = 0;
  let loop = true;

  function pause() {
    request?.abort();
    request = undefined;
    if (!source) return;
    offset = (offset + Math.max(0, context.currentTime - startedAt)) % (buffer.duration - 2 * guard);
    source.onended = null;
    source.stop();
    source.disconnect();
    source = undefined;
  }

  async function decodeTrack(url, signal) {
    const response = await fetchTrack(url, { signal });
    if (!response.ok) throw Error('BGM_FETCH_FAILED');
    return context.decodeAudioData(await response.arrayBuffer());
  }

  async function play(url, fallbackUrl, edgeGuard = 0, onEnded) {
    pause();
    if (url !== track) {
      track = url;
      buffer = undefined;
      offset = 0;
    }
    const controller = new AbortController();
    request = controller;
    const { signal } = controller;
    try {
      await context.resume();
      if (signal.aborted) return false;
      if (!buffer) {
        let decoded;
        let requestedGuard = edgeGuard;
        try {
          decoded = await decodeTrack(url, signal);
        } catch (error) {
          if (!fallbackUrl || signal.aborted) throw error;
          decoded = await decodeTrack(fallbackUrl, signal);
          requestedGuard = 0;
        }
        if (signal.aborted) return false;
        buffer = decoded;
        guard = requestedGuard;
      }
      const next = context.createBufferSource();
      next.buffer = buffer;
      next.loop = loop;
      next.onended = () => {
        if (source !== next) return;
        source = undefined;
        offset = 0;
        next.disconnect();
        onEnded?.();
      };
      next.loopStart = guard;
      next.loopEnd = buffer.duration - guard;
      next.connect(output);
      next.start(0, guard + offset);
      startedAt = context.currentTime;
      source = next;
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    } finally {
      if (request === controller) request = undefined;
    }
  }

  return {
    play,
    pause,
    setLoop(value) {
      loop = value;
      if (source) source.loop = value;
    },
    setVolume(volume) {
      output.gain.setTargetAtTime(volume, context.currentTime, .08);
    },
    resume() {
      return context.resume?.();
    },
    close() {
      pause();
      output.disconnect();
      return context.close();
    },
  };
}
