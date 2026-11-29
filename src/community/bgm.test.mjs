import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlazaMusic, nextShuffleTrack, startShuffleRound } from './bgm.mjs';

function audioFixture() {
  const sources = [];
  const levels = [];
  const context = {
    currentTime: 0,
    destination: {},
    createGain: () => ({
      gain: { value: 1, setTargetAtTime: value => levels.push(value) },
      connect() {},
      disconnect() {},
    }),
    createBufferSource() {
      const source = {
        connect() {},
        disconnect() {},
        start(_, offset) { source.offset = offset; },
        stop() { source.stopped = true; },
      };
      sources.push(source);
      return source;
    },
    resume: async () => {},
    close: async () => {},
    decodeAudioData: async bytes => {
      if (bytes === 'unsupported Opus') throw Error('unsupported');
      return { duration: bytes === 'guarded.ogg' ? 91 : 90, bytes };
    },
  };
  return { context, levels, sources };
}

const available = bytes => ({ ok: true, arrayBuffer: async () => bytes });

test('the music player loops the buffer and resumes at the correct offset after a wrap', async () => {
  const { context, levels, sources } = audioFixture();
  const requested = [];
  const player = createPlazaMusic(context, async url => { requested.push(url); return available(url); });
  player.setVolume(.32);
  assert.equal(await player.play('guarded.ogg', undefined, .5), true);
  assert.equal(sources[0].loop, true);
  assert.equal(sources[0].loopStart, .5);
  assert.equal(sources[0].loopEnd, 90.5);
  context.currentTime = 93;
  player.pause();
  assert.equal(sources[0].stopped, true);
  assert.equal(await player.play('guarded.ogg', undefined, .5), true);
  assert.equal(sources[1].offset, 3.5);
  assert.deepEqual(requested, ['guarded.ogg']);
  player.setVolume(.07);
  assert.deepEqual(levels, [.32, .07]);
  await player.close();
  assert.equal(sources[1].stopped, true);
});

test('switching rapidly cancels the previous download and decodes the lossless fallback when needed', async () => {
  const { context, sources } = audioFixture();
  let finishFirst, firstSignal;
  const requested = [];
  const player = createPlazaMusic(context, (url, { signal }) => {
    requested.push(url);
    if (url === 'first.ogg') {
      firstSignal = signal;
      return new Promise(resolve => { finishFirst = resolve; });
    }
    return Promise.resolve(available(url === 'second.ogg' ? 'unsupported Opus' : url));
  });

  const outdated = player.play('first.ogg', undefined, .5);
  await Promise.resolve();
  assert.ok(firstSignal);
  assert.equal(await player.play('second.ogg', 'second.flac', .5), true);
  assert.equal(firstSignal.aborted, true);
  finishFirst(available('first.ogg'));
  assert.equal(await outdated, false);
  assert.deepEqual(requested, ['first.ogg', 'second.ogg', 'second.flac']);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].buffer.bytes, 'second.flac');
  assert.equal(sources[0].loopStart, 0);
  assert.equal(sources[0].loopEnd, 90);
  await player.play('second.ogg', 'second.flac', .5);
  assert.equal(sources[1].loopStart, 0);
  await player.close();
});

test('shuffling plays every track in a round and avoids repeats at the boundary', () => {
  for (const random of [() => 0, () => .999, Math.random]) {
    let current = 2;
    const queue = startShuffleRound(current);
    const heard = [current];
    for (let i = 1; i < 50; i++) {
      const next = nextShuffleTrack(current, queue, random);
      assert.notEqual(next, current);
      heard.push(next);
      current = next;
    }
    for (let i = 0; i < heard.length; i += 5) {
      assert.equal(new Set(heard.slice(i, i + 5)).size, 5);
    }
  }
});

test('mode changes apply to the active source and only a natural end advances', async () => {
  const { context, sources } = audioFixture();
  const player = createPlazaMusic(context, async () => available('music.mp3'));
  let advances = 0;
  const ended = () => advances++;
  await player.play('music.mp3', undefined, 0, ended);
  player.setLoop(false);
  assert.equal(sources[0].loop, false);
  const staleEnd = sources[0].onended;
  player.pause();
  staleEnd();
  assert.equal(advances, 0);
  await player.play('music.mp3', undefined, 0, ended);
  assert.equal(sources[1].loop, false);
  player.setLoop(true);
  assert.equal(sources[1].loop, true);
  player.setLoop(false);
  sources[1].onended();
  assert.equal(advances, 1);
  await player.close();
});
