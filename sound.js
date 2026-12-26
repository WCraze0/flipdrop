// Every sound is made on the spot, so there are no audio files to load.
let ctx = null, out = null, noise = null, muted = false;

// Must be called from a tap, or phones keep audio off.
export function unlock() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createDynamicsCompressor();
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    ctx.resume()?.catch(() => {});
  } catch { ctx = null; }
}
export const resume = () => ctx?.resume()?.catch(() => {});
export const setMuted = m => { muted = m; };

function play(source, at, len, vol) {
  const t = ctx.currentTime + at, g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  source.connect(g).connect(out);
  return t;
}
function tone(from, { to = from, at = 0, len = 0.2, vol = 0.3, type = 'triangle' } = {}) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), t = play(o, at, len, vol);
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  o.start(t); o.stop(t + len);
}
function hiss(from, to, { at = 0, len = 0.3, vol = 0.4, kind = 'bandpass' } = {}) {
  if (!ctx || muted) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = play(f, at, len, vol);
  s.buffer = noise; f.type = kind;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  s.connect(f); s.start(t); s.stop(t + len);
}
const semis = n => 2 ** (n / 12);
const TUNES = { front: [0, 4, 7], back: [7, 4, 12], barrel: [0, 7, 4, 12], spin: [0, 2, 4, 7], none: [0, 5] };

export const sfx = {
  click: () => tone(700, { to: 900, len: 0.06, vol: 0.2 }),
  start: () => [0, 7, 12].forEach((n, i) => tone(392 * semis(n), { at: i * 0.09, type: 'square', vol: 0.12 })),
  launch: () => hiss(400, 3500, { len: 0.35 }),
  turn: n => tone(440 * semis(Math.min(n, 10) * 3), { len: 0.09, type: 'square', vol: 0.15 }),
  // Each trick has its own tune, and longer combos play it higher.
  caught(kind, combo) {
    tone(160, { to: 55, len: 0.14, vol: 0.6, type: 'sine' });
    TUNES[kind].forEach((n, i) => tone(523 * semis(n + (combo - 1) * 2), { at: 0.05 + i * 0.08, len: 0.24 }));
  },
  soft: () => [24, 28, 31].forEach((n, i) => tone(523 * semis(n), { at: 0.4 + i * 0.05, len: 0.3, vol: 0.1, type: 'sine' })),
  newTrick: () => tone(880, { to: 1760, at: 0.5, len: 0.25, vol: 0.2 }),
  record: () => [0, 0, 0, 5, 9, 12].forEach((n, i) => tone(523 * semis(n), { at: 0.6 + i * 0.1, len: 0.28, type: 'square', vol: 0.14 })),
  dropped() {
    hiss(5000, 300, { len: 0.45, vol: 0.6, kind: 'lowpass' });
    [0, -1, -2, -6].forEach((n, i) => tone(233 * semis(n), { at: 0.15 + i * 0.2, len: 0.26, type: 'sawtooth', vol: 0.16 }));
  },
  finish: () => [0, 4, 7, 12, 16].forEach((n, i) => tone(392 * semis(n), { at: i * 0.1, len: 0.35 })),
};
