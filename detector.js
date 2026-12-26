// Turns raw motion samples into throws. No browser code here, so it can be tested in Node.
// Sample: {t seconds, ax ay az m/s² INCLUDING gravity, wx wy wz rad/s}, phone axes:
// x = across the screen, y = up the screen, z = out of the screen.
export const TUNING = {
  freefall: 4,       // a phone in the air reads about 0; one in a hand reads about 9.8
  sensorArm: 0.1,    // metres. The sensor is off-centre, so spinning adds up to w² * arm
  minAir: 0.25,      // seconds; shorter hops are ignored
  startSamples: 3,
  maxAir: 3,
  dropImpact: 60,    // m/s² (about 6 g): harder landings are drops
  settle: 0.8,       // seconds watched after landing
  stillGyro: 0.012,  // rad/s: quieter than this means lying on something, not in a hand
};
const DEG = 180 / Math.PI;

// The loose freefall limit lets a bit of the throw and catch in at each end. In real flight,
// every reading is explained by one fixed sensor offset: a = w x (w x r) + w' x r. Fit r on
// the middle of the flight, then cut end samples that don't match it (a hand is pushing).
function trimToFlight(run, endT) {
  const n = run.length;
  const rows = run.map((s, i) => {
    const p = run[Math.max(0, i - 1)], q = run[Math.min(n - 1, i + 1)], dt = q.t - p.t || 1;
    const { wx: x, wy: y, wz: z } = s, w2 = x * x + y * y + z * z;
    const ex = (q.wx - p.wx) / dt, ey = (q.wy - p.wy) / dt, ez = (q.wz - p.wz) / dt;
    return [[x * x - w2, x * y - ez, x * z + ey, s.ax],
            [x * y + ez, y * y - w2, y * z - ex, s.ay],
            [x * z - ey, y * z + ex, z * z - w2, s.az]];
  });
  const A = [[50, 0, 0, 0], [0, 50, 0, 0], [0, 0, 50, 0]]; // small pull to 0 for slow tosses
  for (const m of rows.slice(Math.floor(n * 0.25), Math.ceil(n * 0.75)))
    for (const e of m) for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) A[i][j] += e[i] * e[j];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) if (k !== i) {
    const f = A[k][i] / A[i][i];
    for (let j = i; j < 4; j++) A[k][j] -= f * A[i][j];
  }
  const arm = A.map((e, i) => e[3] / e[i]);
  const fits = m => Math.hypot(...m.map(e => e[3] - e[0] * arm[0] - e[1] * arm[1] - e[2] * arm[2])) < 5;
  let a = 0, b = n - 1;
  while (a < n * 0.4 && !fits(rows[a])) a++;
  while (b > n * 0.6 && !fits(rows[b])) b--;
  return { r: run.slice(a, b + 1), end: b < n - 1 ? run[b + 1].t : endT };
}

export class ThrowDetector {
  constructor(onEvent, tuning = {}) {
    this.emit = onEvent;
    this.k = { ...TUNING, ...tuning };
    this.reset();
  }
  reset() { this.state = 'held'; this.run = []; this.after = []; this.lastT = null; this.turned = 0; this.turns = 0; }

  push(s) {
    // A long gap (app in background, phone call) means we missed what happened.
    if (this.lastT !== null && (s.t - this.lastT > 0.25 || s.t < this.lastT)) {
      if (this.state !== 'held') this.emit({ type: 'cancel' });
      this.reset();
    }
    const step = this.lastT === null ? 0 : s.t - this.lastT;
    this.lastT = s.t;
    const w2 = s.wx ** 2 + s.wy ** 2 + s.wz ** 2;
    const a = Math.hypot(s.ax, s.ay, s.az);
    const floating = a < this.k.freefall + this.k.sensorArm * w2;

    if (this.state === 'landing') {
      this.after.push({ t: s.t, a, w: Math.sqrt(w2) });
      if (s.t - this.landT >= this.k.settle) this.finish();
      return;
    }
    if (floating) {
      if (!this.run.length) this.turned = this.turns = 0;
      this.run.push({ ...s, a, w: Math.sqrt(w2) });
      this.turned += Math.sqrt(w2) * step / (2 * Math.PI);
      if (this.state === 'held' && this.run.length >= this.k.startSamples) {
        this.state = 'air';
        this.emit({ type: 'air' });
      }
      // Live count, only for the sound of each turn. Points come from measure().
      if (this.state === 'air' && this.turned >= this.turns + 1) this.emit({ type: 'turn', n: ++this.turns });
      if (this.state === 'air' && s.t - this.run[0].t > this.k.maxAir) {
        this.emit({ type: 'cancel' });
        this.reset();
      }
      return;
    }
    if (this.state === 'air') {
      const flight = this.measure(s.t);
      if (flight) {
        this.flight = flight;
        this.state = 'landing';
        this.landT = s.t;
        this.after = [{ t: s.t, a, w: Math.sqrt(w2) }];
        this.emit({ type: 'land' });
      } else {
        this.state = 'held';
        this.emit({ type: 'cancel' });
      }
    }
    this.run = [];
  }

  measure(endT) {
    if (endT - this.run[0].t < this.k.minAir) return null;
    const { r, end } = trimToFlight(this.run, endT);
    const airtime = end - r[0].t;
    if (airtime < this.k.minAir) return null;
    let flip = 0, spin = 0, along = 0, unsure = 0, x = 0, y = 0, early = 0;
    r.forEach((s, i) => {
      const dt = (i + 1 < r.length ? r[i + 1].t : end) - s.t;
      flip += Math.hypot(s.wx, s.wy) * dt;
      spin += Math.abs(s.wz) * dt;
      x += Math.abs(s.wx) * dt;
      y += Math.abs(s.wy) * dt;
      // Phones twist partway through a flip, which swaps front and back, so only trust the start.
      if (i < r.length / 3) early += s.wx * dt;
      // Spinning can only push the sensor sideways to the spin axis. A steady pull ALONG
      // the axis is gravity, so the phone is being held up (e.g. twirling on a table).
      if (s.w > 1) along += (s.ax * s.wx + s.ay * s.wy + s.az * s.wz) / s.w;
      if (s.a > 6) unsure++;
    });
    if (Math.abs(along / r.length) > 6) return null;
    // Mostly-unsure readings with little rotation are a wrist flick, not a throw.
    if (unsure > r.length / 2 && (flip + spin) * DEG < 200) return null;
    // Turning + about x brings the top edge toward you: a backflip.
    const kind = y > x ? 'barrel' : early > 0 ? 'back' : 'front';
    return { airtime, flipDeg: flip * DEG, spinDeg: spin * DEG, kind };
  }

  finish() {
    const impact = Math.max(...this.after.filter(s => s.t - this.landT < 0.3).map(s => s.a));
    const tail = this.after.filter(s => s.t - this.landT > this.k.settle - 0.35);
    const still = tail.length > 5 &&
      Math.sqrt(tail.reduce((n, s) => n + s.w ** 2, 0) / tail.length) < this.k.stillGyro;
    const hard = impact >= this.k.dropImpact;
    const f = this.flight;
    this.reset();
    this.emit({ type: 'throw', ...f, impact, caught: !hard && !still, reason: hard ? 'hard' : still ? 'still' : null });
  }
}
