// Ultra-lightweight Zero-MB Web Audio SFX synthesizer for NUGAOM WORLD (no audio buffers, zero RAM bloat)
let sharedCtx = null;

function ctx() {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try { sharedCtx = new AudioCtx(); } catch { return null; }
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function note(ac, freq, startOffset, duration, { type = 'triangle', gain = 0.06, slideTo = null } = {}) {
  const t0 = ac.currentTime + startOffset;
  const osc = ac.createOscillator();
  const vol = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  vol.gain.setValueAtTime(0.0001, t0);
  vol.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  vol.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(vol);
  vol.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playGameSfx(kind, detail = '', muted = false) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  try {
    if (kind === 'coin') {
      note(ac, 880, 0, 0.09, { type: 'sine', gain: 0.06 });
      note(ac, 1318.5, 0.065, 0.14, { type: 'sine', gain: 0.065 });
    } else if (kind === 'cheer') {
      note(ac, 587.3, 0, 0.1, { type: 'triangle', gain: 0.055 });
      note(ac, 880, 0.07, 0.16, { type: 'triangle', gain: 0.06 });
    } else if (kind === 'gacha_shake') {
      note(ac, 320, 0, 0.16, { type: 'triangle', gain: 0.045, slideTo: 480 });
      note(ac, 440, 0.22, 0.18, { type: 'triangle', gain: 0.05, slideTo: 660 });
      note(ac, 580, 0.48, 0.22, { type: 'triangle', gain: 0.055, slideTo: 880 });
    } else if (kind === 'gacha_reveal') {
      if (detail === 'SSR') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => note(ac, f, i * 0.07, 0.34, { type: 'triangle', gain: 0.075 }));
      } else if (detail === 'SR' || detail === 'R') {
        [523.25, 659.25, 987.77].forEach((f, i) => note(ac, f, i * 0.075, 0.24, { type: 'triangle', gain: 0.065 }));
      } else {
        note(ac, 523.25, 0, 0.12, { type: 'sine', gain: 0.05 });
        note(ac, 659.25, 0.06, 0.14, { type: 'sine', gain: 0.05 });
      }
    } else if (kind === 'forge_ok') {
      note(ac, 740, 0, 0.09, { type: 'sawtooth', gain: 0.04 });
      note(ac, 1108.7, 0.07, 0.2, { type: 'triangle', gain: 0.065 });
      note(ac, 1480, 0.15, 0.26, { type: 'sine', gain: 0.06 });
    } else if (kind === 'forge_fail') {
      note(ac, 240, 0, 0.18, { type: 'sawtooth', gain: 0.055, slideTo: 110 });
      note(ac, 160, 0.12, 0.22, { type: 'triangle', gain: 0.05, slideTo: 82 });
    }
  } catch {}
}
