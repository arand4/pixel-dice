// Dice Roller page: the tray canvas, the dice picker, results, sound, buzz and shake.
import { World, Die, TYPES, ORDER, G, paintDie, showQuat, coinName, numFont, qmul } from './dice.js';

const KEY = 'dice.v1';
const MAX = 30;
const FRAME = 5;   // the tray's wooden rim, in art pixels
const saved = Object.assign({ counts: { d6: 2, d20: 1 }, sound: true, shake: false, pixel: true }, JSON.parse(localStorage.getItem(KEY) || '{}'));
const store = () => localStorage.setItem(KEY, JSON.stringify({ counts: countAll(), sound: saved.sound, shake: saved.shake, pixel: saved.pixel }));

const stage = document.getElementById('stage');
const cv = document.getElementById('tray');
const ctx = cv.getContext('2d');
const bg = document.createElement('canvas');
const world = new World();
let PIX = 3;
let W = 100;
let H = 100;
let K = 1;   // canvas pixels per art pixel: 1 for the pixel look, screen resolution for the plain look

// ---------------------------------------------------------------- the tray
function resize() {
  const r = stage.getBoundingClientRect();
  const pix = Math.max(2, Math.min(4, Math.round(Math.min(r.width, r.height) / 280)));
  const k = saved.pixel ? 1 : pix * Math.min(3, devicePixelRatio || 1);
  if (pix === PIX && k === K && Math.floor(r.width / pix) === W && Math.floor(r.height / pix) === H) return;   // nothing changed
  PIX = pix;
  K = k;
  W = Math.floor(r.width / PIX);
  H = Math.floor(r.height / PIX);
  bg.width = W;
  bg.height = H;
  cv.width = W * K;
  cv.height = H * K;
  cv.classList.toggle('smooth', !saved.pixel);
  for (const d of world.dice) d.dirty = true;
  cv.style.width = `${W * PIX}px`;
  cv.style.height = `${H * PIX}px`;
  paintFelt();
  world.bounds(FRAME, FRAME, W - FRAME, H - FRAME);
  draw();
}

function paintFelt() {
  const g = bg.getContext('2d');
  g.fillStyle = '#1c5641';
  g.fillRect(0, 0, W, H);
  // speckled felt, darker toward the rim
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
    const r = rand();
    if (edge < 14 && r < 0.5 - edge * 0.03) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, y, 1, 1); }
    else if (r < 0.06) { g.fillStyle = '#226449'; g.fillRect(x, y, 1, 1); }
    else if (r > 0.95) { g.fillStyle = '#184c39'; g.fillRect(x, y, 1, 1); }
  }
  // wooden rim
  const rings = ['#24140b', '#6b4224', '#8a5a32', '#6b4224', '#3a2213'];
  rings.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 1; g.strokeRect(i + 0.5, i + 0.5, W - 1 - 2 * i, H - 1 - 2 * i); });
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(FRAME, FRAME, W - 2 * FRAME, 2);
  g.fillRect(FRAME, FRAME, 2, H - 2 * FRAME);
}

// ---------------------------------------------------------------- drawing
function draw(now = performance.now()) {
  ctx.setTransform(K, 0, 0, K, 0, 0);
  ctx.imageSmoothingEnabled = false;   // the felt stays crisp either way
  ctx.drawImage(bg, 0, 0);
  ctx.imageSmoothingEnabled = !saved.pixel;
  const snap = saved.pixel ? Math.round : (x) => x;
  const list = world.dice.slice().sort((a, b) => a.p[2] - b.p[2]);
  for (const d of list) {
    const z = Math.max(0, d.p[2] - d.r * 0.6);
    const sr = d.r * 0.8 * Math.max(0.5, 1 - z / 600);
    ctx.fillStyle = `rgba(0,0,0,${Math.max(0.12, 0.32 - z / 1500)})`;
    ctx.beginPath();
    ctx.ellipse(snap(d.p[0] + 3 + z * 0.22), snap(H - d.p[1] + 3 + z * 0.22), sr, sr * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const d of list) {
    const scale = Math.min(1.45, 1 + Math.max(0, d.p[2] - d.r) / 450);
    // plain look: the die is drawn K times larger and scaled down into place
    const size = Math.ceil(d.sprite.width * K);
    if (!saved.pixel && d.hi?.width !== size) { d.hi = document.createElement('canvas'); d.hi.width = d.hi.height = size; d.dirty = true; }
    const img = saved.pixel ? d.sprite : d.hi;
    if (d.dirty || d.scale !== scale) { paintDie(img, d.t, d.q, d.r * scale * (saved.pixel ? 1 : K), !saved.pixel); d.dirty = false; d.scale = scale; }
    const S = d.sprite.width;
    ctx.drawImage(img, snap(d.p[0] - S / 2), snap(H - d.p[1] - S / 2), S, S);
  }
  // the value pops up over a die when it lands
  ctx.font = numFont(8, !saved.pixel);
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const d of list) {
    const age = now - d.pop;
    if (!d.value || age > 1300) continue;
    const label = d.t === 'd2' ? coinName(d.value) : String(d.value);
    const x = snap(d.p[0]);
    const y = snap(H - d.p[1] - d.r - 4 - Math.min(8, age / 60));
    ctx.fillStyle = '#1a1014';
    if (saved.pixel) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) ctx.fillText(label, x + dx, y + dy);
    else { ctx.strokeStyle = '#1a1014'; ctx.lineWidth = 2; ctx.strokeText(label, x, y); }
    ctx.fillStyle = d.t === 'd2' ? '#f5c04a' : '#fff6e8';
    ctx.fillText(label, x, y);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  world.update(dt);
  if (world.dice.some((d) => !d.sleep) || held || world.dice.some((d) => d.value && now - d.pop < 1400)) draw(now);
  showResult();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- results
const resEl = document.getElementById('result');
// equal results of one dice type are counted: [6, 2, 6, 6] -> "3× 6", "2"  (highest first)
function grouped(vals, label) {
  const n = new Map();
  for (const v of vals) n.set(v, (n.get(v) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[0] - a[0]).map(([v, k]) => (k > 1 ? `${k}× ${label(v)}` : label(v)));
}
let shown = '';
function showResult() {
  let html;
  if (!world.dice.length) html = '<span class="hint">Pick some dice below, then roll</span>';
  else if (world.moving) html = '<span class="hint">Rolling…</span>';
  else {
    const parts = [];
    let total = 0;
    let numbered = 0;
    for (const t of ORDER) {
      const vals = world.dice.filter((d) => d.t === t).map((d) => d.value);
      if (!vals.length) continue;
      if (t === 'd2') {
        parts.push(`<span class="grp g-${t}"><b>${vals.length > 1 ? `${vals.length} coins` : 'Coin'}</b> ${grouped(vals, coinName).join(', ')}</span>`);
        continue;
      }
      const sum = vals.reduce((s, v) => s + v, 0);
      total += sum;
      numbered += vals.length;
      parts.push(`<span class="grp g-${t}"><b>${vals.length}${t}</b> ${grouped(vals, String).join(' + ')}${vals.length > 1 ? ` = ${sum}` : ''}</span>`);
    }
    html = `${parts.join('')}${numbered > 1 || (numbered && parts.length > 1) ? `<span class="total">Total <b>${total}</b></span>` : ''}`;
  }
  if (html !== shown) { resEl.innerHTML = html; shown = html; }
}

// ---------------------------------------------------------------- picking dice
const pickEl = document.getElementById('pick');
const countAll = () => Object.fromEntries(ORDER.map((t) => [t, world.dice.filter((d) => d.t === t).length]));
function buildPicker() {
  pickEl.innerHTML = ORDER.map((t) => `
    <div class="pk" data-t="${t}">
      <button class="pk-add" data-add="${t}" title="Add a ${TYPES[t].name}" aria-label="Add a ${TYPES[t].name}"><canvas width="44" height="44"></canvas><span class="pk-name">${t === 'd2' ? 'Coin' : t}</span></button>
      <span class="pk-n" data-n="${t}">0</span>
      <button class="pk-minus" data-minus="${t}" title="Remove one" aria-label="Remove a ${TYPES[t].name}">−</button>
    </div>`).join('');
  paintIcons();
}
function paintIcons() {
  const m = saved.pixel ? 1 : 4;   // the plain look draws the buttons sharp too
  for (const t of ORDER) {
    const c = pickEl.querySelector(`[data-add="${t}"] canvas`);
    c.width = c.height = 44 * m;
    c.classList.toggle('smooth', !saved.pixel);
    paintDie(c, t, showQuat(t, TYPES[t].sides), (t === 'd2' ? 17 : 19) * m, !saved.pixel);
  }
}
function refreshCounts() {
  const n = countAll();
  for (const t of ORDER) {
    pickEl.querySelector(`[data-n="${t}"]`).textContent = n[t];
    pickEl.querySelector(`[data-t="${t}"]`).classList.toggle('on', n[t] > 0);
    pickEl.querySelector(`[data-minus="${t}"]`).disabled = !n[t];
  }
  document.getElementById('roll').disabled = !world.dice.length;
  document.querySelectorAll('[data-add]').forEach((b) => { b.disabled = world.dice.length >= MAX; });
  store();
}
function addDie(t) {
  if (world.dice.length >= MAX) return;
  world.dice.push(new Die(t, world));
  refreshCounts();
}
function removeDie(t) {
  const i = world.dice.map((d) => d.t).lastIndexOf(t);
  if (i < 0) return;
  world.dice.splice(i, 1);
  for (const d of world.dice) { d.sleep = false; d.still = 0; d.slow = 0; }   // the rest may fall into the gap; they keep their values unless they move
  refreshCounts();
  draw();
}
pickEl.addEventListener('click', (e) => {
  unlockAudio();
  const a = e.target.closest('[data-add]');
  if (a) { addDie(a.dataset.add); return; }
  const m = e.target.closest('[data-minus]');
  if (m) removeDie(m.dataset.minus);
});

function roll() {
  unlockAudio();
  if (!world.dice.length) return;
  world.throwAll();
  buzz(15);
}
document.getElementById('roll').addEventListener('click', roll);
document.getElementById('clear').addEventListener('click', () => { world.dice.length = 0; refreshCounts(); draw(); });
addEventListener('keydown', (e) => {
  if (e.target.closest?.('button')) return;   // Enter/Space on a focused button presses that button
  if (e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') { e.preventDefault(); roll(); }
});

// ---------------------------------------------------------------- grab and throw
let held = null;
let trail = [];
const toWorld = (e) => {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left) / PIX, H - (e.clientY - r.top) / PIX];
};
cv.addEventListener('pointerdown', (e) => {
  if (held) return;   // one finger at a time: a second one would orphan the held die
  unlockAudio();
  const [x, y] = toWorld(e);
  let best = null;
  for (const d of world.dice) {
    const dist = Math.hypot(d.p[0] - x, d.p[1] - y);
    if (dist < d.r * 1.1 && (!best || d.p[2] > best.p[2])) best = d;
  }
  trail = [[x, y, performance.now()]];
  if (!best) { held = 'tap'; return; }
  held = best;
  best.wake();
  best.held = true;
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', (e) => {
  if (!held) return;
  const [x, y] = toWorld(e);
  const now = performance.now();
  trail.push([x, y, now]);
  trail = trail.filter((p) => now - p[2] < 90);
  if (held === 'tap') return;
  const d = held;
  const nx = Math.min(Math.max(x, world.x0 + d.r), world.x1 - d.r);
  const ny = Math.min(Math.max(y, world.y0 + d.r), world.y1 - d.r);
  const dx = nx - d.p[0];
  const dy = ny - d.p[1];
  d.p = [nx, ny, d.r * 2.2];
  // it turns as it's dragged, like rolling under a finger
  const dist = Math.hypot(dx, dy);
  if (dist > 0.01) {
    const ax = [-dy / dist, dx / dist, 0];
    const s = Math.sin(dist / d.r / 2);
    const c = Math.cos(dist / d.r / 2);
    const q = [ax[0] * s, ax[1] * s, 0, c];
    d.q = qmul(q, d.q);
  }
  d.dirty = true;
  draw();
});
function release() {
  if (!held) return;
  const f = trail[0];
  const l = trail[trail.length - 1];
  const dt = Math.max(16, l[2] - f[2]) / 1000;
  let vx = (l[0] - f[0]) / dt;
  let vy = (l[1] - f[1]) / dt;
  const sp = Math.hypot(vx, vy);
  if (held === 'tap') {
    // a tap on the empty felt rolls everything
    if (Math.hypot(l[0] - f[0], l[1] - f[1]) < 4) roll();
  } else {
    const d = held;
    if (sp > 2400) { vx *= 2400 / sp; vy *= 2400 / sp; }
    d.held = false;
    d.v = [vx, vy, 250 + Math.min(500, sp * 0.2)];
    const spin = Math.max(6, Math.hypot(vx, vy) / d.r);
    d.w = [-vy / (sp || 1) * spin + (Math.random() - 0.5) * 8, vx / (sp || 1) * spin + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 10];
    d.wake();
  }
  held = null;
}
cv.addEventListener('pointerup', release);
cv.addEventListener('pointercancel', release);

// ---------------------------------------------------------------- sound
// Soft felt-tray sounds: muffled thuds on the felt, a dull wooden knock on the rim,
// a quiet click when dice meet. All through a gentle limiter so a handful of dice
// landing together never gets loud or harsh.
let audio = null;
let noise = null;
let master = null;
function unlockAudio() {
  if (audio || !saved.sound) { audio?.resume(); return; }
  try {
    audio = new AudioContext();
    noise = audio.createBuffer(1, audio.sampleRate * 0.25, audio.sampleRate);
    const ch = noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const limit = audio.createDynamicsCompressor();
    limit.threshold.value = -24;
    limit.knee.value = 18;
    limit.ratio.value = 6;
    limit.attack.value = 0.003;
    limit.release.value = 0.2;
    const soften = audio.createBiquadFilter();    // takes the edge off everything
    soften.type = 'lowpass';
    soften.frequency.value = 5000;
    master = audio.createGain();
    master.gain.value = 0.9;
    master.connect(soften).connect(limit).connect(audio.destination);
  } catch { audio = null; }
}
// one shaped burst: filtered noise or a sine, quick soft attack, smooth decay
function burst(t, { kind = 'noise', type = 'lowpass', freq, q = 0.7, gain, decay, glide = 1 }) {
  const env = audio.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  let src;
  if (kind === 'noise') {
    src = audio.createBufferSource();
    src.buffer = noise;
    const f = audio.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f).connect(env);
  } else {
    src = audio.createOscillator();
    src.frequency.setValueAtTime(freq, t);
    src.frequency.exponentialRampToValueAtTime(freq * glide, t + decay);
    src.connect(env);
  }
  env.connect(master);
  src.start(t);
  src.stop(t + decay + 0.02);
}
// heavier dice sound a little deeper
const BODY = { d2: 1.3, d4: 1.1, d6: 0.95, d8: 1.05, d10: 1.0, d12: 0.9, d20: 0.85 };
let clicks = 0;
function clack(speed, d, surface = 'felt') {
  buzz(Math.min(18, speed / 90));
  if (!audio || !saved.sound || clicks > 5) return;
  clicks += 1;
  setTimeout(() => { clicks -= 1; }, 70);
  const t = audio.currentTime + 0.002;
  const v = Math.min(1, (speed / 1800) ** 1.4);      // soft hits stay very quiet
  const b = BODY[d.t] * (0.92 + Math.random() * 0.16);
  if (surface === 'felt') {
    burst(t, { freq: (260 + 340 * v) * b, gain: 0.32 * v, decay: 0.09 + 0.05 * v });
    burst(t, { kind: 'sine', freq: 150 * b, glide: 0.7, gain: 0.22 * v, decay: 0.08 });
    if (d.t === 'd2') burst(t, { kind: 'sine', freq: 1900, gain: 0.025 * v, decay: 0.06 });
  } else if (surface === 'wood') {
    burst(t, { type: 'bandpass', freq: 700 * b, q: 2.5, gain: 0.22 * v, decay: 0.07 });
    burst(t, { kind: 'sine', freq: 330 * b, glide: 0.85, gain: 0.16 * v, decay: 0.06 });
  } else if (surface === 'coin') {
    burst(t, { kind: 'sine', freq: 2100 + Math.random() * 300, gain: 0.05 * v, decay: 0.12 });
    burst(t, { type: 'bandpass', freq: 1600, q: 3, gain: 0.08 * v, decay: 0.03 });
  } else {
    burst(t, { type: 'bandpass', freq: 1500 * b, q: 4, gain: 0.12 * v, decay: 0.035 });
    burst(t, { kind: 'sine', freq: 900 * b, gain: 0.04 * v, decay: 0.04 });
  }
}
world.onHit = clack;
const pixelBtn = document.getElementById('pixel');
function showPixel() { pixelBtn.textContent = saved.pixel ? 'Pixel on' : 'Pixel off'; pixelBtn.classList.toggle('off', !saved.pixel); }
pixelBtn.addEventListener('click', () => { saved.pixel = !saved.pixel; store(); showPixel(); paintIcons(); W = 0; resize(); });
showPixel();
const soundBtn = document.getElementById('sound');
function showSound() { soundBtn.textContent = saved.sound ? 'Sound on' : 'Sound off'; soundBtn.classList.toggle('off', !saved.sound); }
soundBtn.addEventListener('click', () => { saved.sound = !saved.sound; store(); showSound(); unlockAudio(); });
showSound();

// ---------------------------------------------------------------- buzz and shake (phones)
let lastBuzz = 0;
function buzz(ms) {
  if (!navigator.vibrate || ms < 4) return;
  const now = performance.now();
  if (now - lastBuzz < 70) return;
  lastBuzz = now;
  navigator.vibrate(Math.round(ms));
}
// The phone's motion sensor is the tray's gravity. accelerationIncludingGravity is
// what the phone feels (gravity's pull plus its own moves); the dice feel the
// opposite of it, so tilting makes them slide to the low side and shaking throws
// them against the walls, with no extra rules.
const shakeBtn = document.getElementById('shake');
const MS2 = G / 9.81;              // m/s² -> art pixels / s²
let calm = null;                   // the sensor smoothed: gravity alone
let sign = 0;                      // +1 as the standard says; -1 for Safari versions that report it the other way round
let firstZ = [];
let lastJolt = 0;
// How far the screen is turned from the device's own upright (the sensor's frame).
// window.orientation counts from portrait on iPhone and iPad alike. iPad Safari's
// screen.orientation.angle counts from landscape (it treats the iPad as a landscape
// device), which put the dice 90° off there, so window.orientation comes first.
// Without it (iPad Safari in desktop mode) the offset is learned from how the iPad
// is held when Tilt starts: people hold a tablet with the screen's bottom edge lower.
const turn = (v, deg) => {
  const a = (deg * Math.PI) / 180;
  return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
};
const iPadDesktop = navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent);
let offset = Number(localStorage.getItem('dice.tiltOffset') ?? (iPadDesktop ? 90 : 0));
let learned = false;
function screenAngle() {
  if (typeof window.orientation === 'number') return window.orientation;
  return (screen.orientation?.angle ?? 0) + offset;
}
function learnOffset(v) {
  if (typeof window.orientation === 'number') { learned = true; return; }
  const flat = Math.hypot(v[0], v[1]);
  if (flat < 3) return;               // lying flat: nothing to learn from yet
  const base = screen.orientation?.angle ?? 0;
  let best = null;
  for (const k of [0, 90, 180, 270]) {
    const up = turn(v, base + k)[1];  // the sensor's push points to the screen's top when held normally
    if (!best || up > best.up) best = { k, up };
  }
  learned = true;
  if (best.up > flat * 0.7) { offset = best.k; localStorage.setItem('dice.tiltOffset', String(offset)); }
}
function onMotion(e) {
  const s = e.accelerationIncludingGravity;
  if (!s || s.x == null) return;
  let v = [s.x, s.y, s.z];
  if (!sign) {
    // the first readings: a phone held normally faces up, so its z should be positive
    firstZ.push(v[2]);
    if (firstZ.length < 6) return;
    sign = firstZ.reduce((a, b) => a + b, 0) / firstZ.length < -2 ? -1 : 1;
  }
  v = v.map((x) => x * sign);
  if (!learned) learnOffset(v);
  // device axes -> screen axes, for a phone or iPad turned sideways
  v = turn(v, screenAngle());
  calm = calm ? calm.map((x, i) => x + (v[i] - x) * 0.15) : v;
  // deadzone: hand tremble and sensor noise under 1.5 m/s² is not a shake
  let jolt = v.map((x, i) => x - calm[i]);
  const jm = Math.hypot(...jolt);
  jolt = jm < 1.5 ? [0, 0, 0] : jolt.map((x) => (x * (jm - 1.5)) / jm);
  // the shaking part is made a little stronger: a phone moves less than a real dice cup
  let g = calm.map((x, i) => -(x + jolt[i] * 1.8) * MS2);
  const m = Math.hypot(...g);
  if (m > G * 4) g = g.map((x) => (x * G * 4) / m);
  world.setGravity(g);
  // a hard shake also knocks the dice off balance, as a real cup does
  const j = Math.hypot(...jolt);
  const now = performance.now();
  if (j > 6 && now - lastJolt > 120) {
    lastJolt = now;
    for (const d of world.dice) {
      if (d.held) continue;
      d.wake();
      d.w = d.w.map((x) => x + (Math.random() - 0.5) * Math.min(40, j * 2.5));
    }
    buzz(Math.min(25, j * 1.5));
  }
}
async function setShake(on) {
  if (on && typeof DeviceMotionEvent.requestPermission === 'function') {
    try { if ((await DeviceMotionEvent.requestPermission()) !== 'granted') on = false; } catch { on = false; }
  }
  saved.shake = on;
  store();
  removeEventListener('devicemotion', onMotion);
  calm = null;
  learned = false;
  if (on) addEventListener('devicemotion', onMotion);
  else world.setGravity([0, 0, -G]);
  shakeBtn.textContent = on ? 'Tilt on' : 'Tilt off';
  shakeBtn.title = 'Tilt and shake the phone to move the dice';
  shakeBtn.classList.toggle('off', !on);
}
window.dice_motion = (x, y, z) => onMotion({ accelerationIncludingGravity: { x, y, z } });   // for tests
// not 'DeviceMotionEvent' in window: browsers drop it entirely on http, which hid the button
const touch = matchMedia('(any-pointer: coarse)').matches;
if (!touch) shakeBtn.hidden = true;
else if (!isSecureContext) {
  shakeBtn.disabled = true;
  shakeBtn.textContent = 'Tilt';
  shakeBtn.title = 'Tilt and shake need the page on https:// (a browser rule for motion sensors)';
} else {
  shakeBtn.addEventListener('click', () => setShake(!saved.shake));
  // iPhone/iPad only allow it after a tap, so a saved "on" waits for the button
  if (saved.shake && typeof DeviceMotionEvent.requestPermission !== 'function') setShake(true); else setShake(false);
}

// ---------------------------------------------------------------- start
new ResizeObserver(() => resize()).observe(stage);
buildPicker();
resize();
for (const t of ORDER) for (let k = 0; k < (saved.counts[t] || 0); k++) world.dice.push(new Die(t, world));
refreshCounts();
document.fonts.load('10px Silkscreen').then(() => { paintIcons(); for (const d of world.dice) d.dirty = true; draw(); });
requestAnimationFrame(frame);
window.dice = { world, roll, addDie, removeDie };
