import { ThrowDetector } from './detector.js';
import { scoreThrow, VALUES, NAMES } from './scoring.js';
import { sfx, unlock, resume, setMuted } from './sound.js';
import { burst } from './confetti.js';

const $ = id => document.getElementById(id);
const RAD = Math.PI / 180;
const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(`flipdrop.${key}`)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(`flipdrop.${key}`, JSON.stringify(value)); } catch { /* private mode */ } };

let best = load('best', 0), muted = load('muted', false), run = null, wakeLock = null, sensorTimer = 0;
const landed = new Set(load('tricks', []));   // e.g. "back2" = double backflip
const newRun = () => ({ total: 0, streak: 0, topStreak: 0, catches: 0, top: 0, topTrick: '' });

function home() {
  $('startBest').textContent = best;
  $('landed').textContent = `${landed.size}/12`;
  $('tricks').innerHTML = Object.keys(VALUES).map(k => `<li><span>${NAMES[k]}</span>${[1, 2, 3].map(n => {
    const got = landed.has(k + n);
    return `<i class="${got ? 'got' : ''}" aria-label="${n} in one throw${got ? ', landed' : ''}">x${n}</i>`;
  }).join('')}<b>${VALUES[k]}</b></li>`).join('');
  $('mute').textContent = `Sound: ${muted ? 'off' : 'on'}`;
  $('mute').setAttribute('aria-pressed', muted);
  setMuted(muted);
}
home();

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
  $('trick').textContent = trick; $('stats').textContent = stats; $('parts').innerHTML = '';
}
function header() {
  $('total').textContent = run.total; $('best').textContent = best;
  $('combo').textContent = `x${Math.min(5, run.streak + 1)}`;
}
function problem(text) {
  $('problem').textContent = text; $('problem').hidden = false;
}

// ---------- game ----------
const detector = new ThrowDetector(e => {
  if (e.type === 'air') { mood('air'); card('Airborne!'); sfx.launch(); }
  else if (e.type === 'turn') { card('Airborne!', e.n, e.n > 1 ? 'turns' : 'turn'); sfx.turn(e.n); }
  else if (e.type === 'land') { card('Did you catch it?'); }
  else if (e.type === 'cancel') { mood(''); card('Throw it!'); }
  else if (e.type === 'throw') result(scoreThrow(e, run.streak));
});

function result(r) {
  run.streak = r.streak;
  const stats = `${r.airtime.toFixed(2)}s air • about ${r.heightFt.toFixed(1)} ft • ${r.impactG.toFixed(1)}g landing`;
  if (r.caught) {
    const record = r.points > best;
    const fresh = r.tricks.map(([k, n]) => k + Math.min(3, n)).filter(id => !landed.has(id));
    fresh.forEach(id => landed.add(id));
    if (fresh.length) save('tricks', [...landed]);
    run.total += r.points; run.catches++;
    run.topStreak = Math.max(run.topStreak, r.streak);
    if (r.points > run.top) { run.top = r.points; run.topTrick = r.name; }
    if (record) save('best', best = r.points);
    mood('');
    card(record ? 'New best!' : fresh.length ? 'New trick!' : 'Clean catch!', `+${r.points}`, r.name, stats);
    const rows = r.parts.map(([label, p]) => [label, `+${p}`]);
    if (r.multiplier > 1) rows.push(['Combo', `x${r.multiplier}`]);
    $('parts').innerHTML = rows.map(([a, b]) => `<li><span>${a}</span><span>${b}</span></li>`).join('');
    sfx.caught(r.tricks[0]?.[0] ?? 'none', r.multiplier);
    if (r.soft) sfx.soft();
    if (record) sfx.record(); else if (fresh.length) sfx.newTrick();
    burst(record || fresh.length ? 90 : 25 + 10 * (r.flips + r.spins));
    buzz([40, 40, 80]);
  } else {
    mood('drop');
    card(r.reason === 'hard' ? 'Ouch. Dropped!' : 'No catch!', '0', 'Combo gone', stats);
    sfx.dropped();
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
  unlock();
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
  sfx.start();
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
  home();
  sfx.finish();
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
$('mute').onclick = () => { muted = !muted; save('muted', muted); home(); unlock(); sfx.click(); };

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
  if (document.visibilityState === 'visible' && !$('play').hidden) { keepAwake(); resume(); }
});
