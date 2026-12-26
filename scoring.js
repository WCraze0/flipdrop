// Catches earn points; every catch in a row raises the multiplier, up to x5.
const turns = deg => Math.floor(deg / 360 + 0.2); // forgiving: your hand does part of the turn
const WORDS = ['', '', 'Double ', 'Triple ', 'Quad '];

export function trickName(flips, spins) {
  const part = (n, word) => n ? (WORDS[n] ?? `${n}x `) + word : '';
  if (flips && spins) return `${part(flips, 'Flip')} + ${part(spins, 'Spin')}`;
  return part(flips, 'Flip') || part(spins, 'Spin') || 'Straight Toss';
}

export function scoreThrow(t, streak) {
  const flips = turns(t.flipDeg), spins = turns(t.spinDeg);
  const base = { flips, spins, airtime: t.airtime, impactG: t.impact / 9.81,
    heightFt: (9.81 * t.airtime ** 2 / 8) * 3.281, name: trickName(flips, spins), caught: t.caught, reason: t.reason };
  if (!t.caught) return { ...base, streak: 0, multiplier: 1, points: 0 };
  const next = streak + 1, multiplier = Math.min(5, next);
  const raw = flips * 100 + spins * 50 + Math.floor(t.airtime / 0.1 + 1e-6) * 10;
  return { ...base, streak: next, multiplier, points: raw * multiplier };
}
