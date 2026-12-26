import { ThrowDetector } from './detector.js';
import { scoreThrow } from './scoring.js';

const $ = id => document.getElementById(id);
const RAD = Math.PI / 180;
const BEST_KEY = 'flipdrop.best';
const loadBest = () => { try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; } };
const saveBest = n => { try { localStorage.setItem(BEST_KEY, n); } catch { /* private mode */ } };

let best = loadBest(), run = null, audio = null, wakeLock = null, sensorTimer = 0;
const newRun = () => ({ total: 0, streak: 0, topStreak: 0, catches: 0, top: 0, topTrick: '' });
$('startBest').textContent = best;

// ---------- sound and buzz ----------
function tone(freq, at, len, type = 'triangle', to = freq) {
  if (!audio) return;
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.35, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + len);
}
const buzz = p => navigator.vibrate?.(p); // Android only; iPhone browsers don't offer it

// ---------- screens ----------
function show(name) {
  for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name;
  document.body.dataset.screen = name;
  mood('');
}
const mood = m => { document.body.dataset.mood = m; };
function card(title, points = '', trick = '', stats = '') {
  $('title').textContent = title; $('points').textContent = points;
  $('trick').textContent = trick; $('stats').textContent = stats;
}
function header() {
  $('total').textContent = run.total; $('best').textContent = best;
  $('combo').textContent = `x${Math.min(5, run.streak + 1)}`;
}
function problem(text) {
  $('problem').textContent = text; $('problem').hidden = false;
}

// ---------- game ----------
const count = (n, word) => n ? `${n} ${word}${n > 1 ? 's' : ''}` : '';
const detector = new ThrowDetector(e => {
  if (e.type === 'air') { mood('air'); card('Airborne!'); }
  else if (e.type === 'land') { card('Did you catch it?'); }
  else if (e.type === 'cancel') { mood(''); card('Throw it!'); }
  else if (e.type === 'throw') result(scoreThrow(e, run.streak));
});

function result(r) {
  run.streak = r.streak;
  const stats = [
    [count(r.flips, 'flip'), count(r.spins, 'spin'), r.multiplier > 1 ? `combo x${r.multiplier}` : ''].filter(Boolean).join(' • '),
    `${r.airtime.toFixed(2)}s air • about ${r.heightFt.toFixed(1)} ft • ${r.impactG.toFixed(1)}g landing`,
  ].filter(Boolean).join('\n');
  if (r.caught) {
    const record = r.points > best;
    run.total += r.points; run.catches++;
    run.topStreak = Math.max(run.topStreak, r.streak);
    if (r.points > run.top) { run.top = r.points; run.topTrick = r.name; }
    if (record) saveBest(best = r.points);
    mood('');
    card(record ? 'New best!' : 'Clean catch!', `+${r.points}`, r.name, stats);
    [523, 659, 784, 1047].slice(0, 2 + Math.min(2, r.flips)).forEach((f, i) => tone(f, i * 0.09, 0.22));
    buzz([40, 40, 80]);
  } else {
    mood('drop');
    card(r.reason === 'hard' ? 'Ouch. Dropped!' : 'No catch!', '0', 'Combo gone', stats);
    tone(300, 0, 0.6, 'sawtooth', 60);
    buzz(300);
  }
  header();
  $('card').classList.remove('pop'); void $('card').offsetWidth; $('card').classList.add('pop');
}

function onMotion(e) {
  const a = e.accelerationIncludingGravity, w = e.rotationRate;
  if (!a || a.x === null || !w || w.alpha === null) return;
  clearTimeout(sensorTimer);
  // Browsers report alpha, beta, gamma here as turning about the phone's x, y, z axes.
  detector.push({ t: e.timeStamp / 1000, ax: a.x, ay: a.y, az: a.z,
    wx: w.alpha * RAD, wy: w.beta * RAD, wz: w.gamma * RAD });
}

async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* low battery etc. */ }
}

async function start() {
  $('problem').hidden = true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audio ??= AC ? new AC() : null;
    audio?.resume()?.catch(() => {});
  } catch { audio = null; }
  if (typeof DeviceMotionEvent === 'undefined') return noSensor();
  // iPhones only show this prompt straight from a tap, so it has to come first.
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    let answer = 'denied';
    try { answer = await DeviceMotionEvent.requestPermission(); } catch { /* treated as denied */ }
    if (answer !== 'granted') {
      show('start');
      return problem('FlipDrop needs motion access. Close this tab all the way, open the link again in Safari, then tap Allow.');
    }
  }
  run = newRun();
  detector.reset();
  header(); card('Throw it!', '', '', 'Flip it and catch it');
  show('play');
  keepAwake();
  window.addEventListener('devicemotion', onMotion);
  clearTimeout(sensorTimer);
  sensorTimer = setTimeout(noSensor, 2000);
}

function stop() {
  window.removeEventListener('devicemotion', onMotion);
  clearTimeout(sensorTimer);
  detector.reset();
  wakeLock?.release().catch(() => {}); wakeLock = null;
}
function noSensor() {
  stop(); show('start');
  problem("Can't feel any motion. Open this on your phone in Safari or Chrome, not inside another app.");
}

function finish() {
  stop();
  $('endScore').textContent = run.total; $('endCatches').textContent = run.catches;
  $('endBest').textContent = run.top; $('endCombo').textContent = run.topStreak;
  $('endTrick').textContent = run.topTrick ? `Top trick: ${run.topTrick}` : 'No catches yet. Go again!';
  $('startBest').textContent = best;
  $('share').textContent = 'Share score';
  show('end');
}

async function share() {
  const text = `I scored ${run.total} on FlipDrop${run.topTrick ? ` and landed a ${run.topTrick}` : ''}. Beat that!`;
  const url = location.origin + location.pathname;
  try {
    if (navigator.share) return await navigator.share({ title: 'FlipDrop', text, url });
    await navigator.clipboard.writeText(`${text} ${url}`);
    $('share').textContent = 'Copied!';
  } catch (e) {
    if (e.name !== 'AbortError') $('share').textContent = "Couldn't share";
  }
}

$('go').onclick = start;
$('again').onclick = start;
$('share').onclick = share;

// Catching the phone means grabbing the screen, so ending a run takes a deliberate hold.
let holdTimer = 0;
const release = () => { clearTimeout(holdTimer); $('finish').classList.remove('holding'); };
const press = () => { release(); $('finish').classList.add('holding'); holdTimer = setTimeout(() => { release(); finish(); }, 800); };
$('finish').addEventListener('pointerdown', press);
for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) $('finish').addEventListener(ev, release);
$('finish').addEventListener('keydown', e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) press(); });
$('finish').addEventListener('keyup', release);
$('finish').addEventListener('contextmenu', e => e.preventDefault());

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !$('play').hidden) { keepAwake(); audio?.resume()?.catch(() => {}); }
});
