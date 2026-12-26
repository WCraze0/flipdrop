// Change these to rebalance the game.
export const VALUES = { front: 100, back: 125, barrel: 150, spin: 50 };
export const NAMES = { front: 'Front Flip', back: 'Backflip', barrel: 'Barrel Roll', spin: 'Flat Spin' };
export const MIXED_BONUS = 100;  // a flip and a spin in the same throw
export const SOFT_BONUS = 50;    // landing below SOFT_G after at least one turn
export const SOFT_G = 3;
const AIR_POINTS = 10;           // per 0.1 s
const MAX_COMBO = 5;

const turns = deg => Math.floor(deg / 360 + 0.2); // forgiving: your hand does part of the turn
const WORDS = ['', '', 'Double ', 'Triple ', 'Quad '];
const named = (n, kind) => (WORDS[n] ?? `${n}x `) + NAMES[kind];
const multiBonus = n => 25 * n * (n - 1);          // double 50, triple 150, quad 300

export function scoreThrow(t, streak) {
  const flips = turns(t.flipDeg), spins = turns(t.spinDeg), impactG = t.impact / 9.81;
  const tricks = [];               // [kind, how many]
  if (flips) tricks.push([t.kind, flips]);
  if (spins) tricks.push(['spin', spins]);
  const name = tricks.map(([k, n]) => named(n, k)).join(' + ') || 'Straight Toss';
  const base = { flips, spins, tricks, name, airtime: t.airtime, impactG,
    heightFt: (9.81 * t.airtime ** 2 / 8) * 3.281, caught: t.caught, reason: t.reason };
  if (!t.caught) return { ...base, streak: 0, multiplier: 1, parts: [], soft: false, points: 0 };

  const soft = tricks.length > 0 && impactG < SOFT_G;
  const parts = tricks.map(([k, n]) => [named(n, k), n * VALUES[k] + multiBonus(n)]);
  if (tricks.length > 1) parts.push(['Mixed trick', MIXED_BONUS]);
  if (soft) parts.push(['Soft hands', SOFT_BONUS]);
  parts.push(['Airtime', Math.floor(t.airtime / 0.1 + 1e-6) * AIR_POINTS]);
  const next = streak + 1, multiplier = Math.min(MAX_COMBO, next);
  return { ...base, streak: next, multiplier, parts, soft,
    points: parts.reduce((sum, [, p]) => sum + p, 0) * multiplier };
}
