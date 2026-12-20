// Dice Roller: pixel-art dice (coin, d6, d8, d10, d12, d20) with real 3D
// physics on a felt tray whose edges are the screen borders.
// Each die is a convex solid: its corners hit the floor and the walls, so it
// tumbles and lands flat on a face; the face pointing up is the result.
// Drawing follows the Solitaire Suite's D20: flat-shaded faces drawn small,
// then pixelated (hard alpha, fewer colours, dark outline).

// ---------------------------------------------------------------- vectors
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rnd = (a, b) => a + Math.random() * (b - a);
const randDir = () => norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]);

// quaternions [x, y, z, w]
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qnorm = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l); };
const axisAngle = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
function rotate(q, p) {
  const u = [q[0], q[1], q[2]];
  const t = mul(cross(u, p), 2);
  return add(add(p, mul(t, q[3])), cross(u, t));
}
const randQuat = () => qnorm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]);

// ---------------------------------------------------------------- the solids
// faces of a convex solid centred on 0: every plane through three corners
// with all corners on or behind it
function hull(V) {
  const faces = [];
  const seen = new Set();
  for (let a = 0; a < V.length; a++) for (let b = a + 1; b < V.length; b++) for (let c = b + 1; c < V.length; c++) {
    const raw = cross(sub(V[b], V[a]), sub(V[c], V[a]));
    if (len(raw) < 1e-9) continue;
    let n = norm(raw);
    let d = dot(n, V[a]);
    if (d < 0) { n = mul(n, -1); d = -d; }
    if (V.some((p) => dot(n, p) > d + 1e-6)) continue;
    const on = V.map((p, i) => (Math.abs(dot(n, p) - d) < 1e-5 ? i : -1)).filter((i) => i >= 0);
    const key = on.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    const c0 = mul(on.reduce((s, i) => add(s, V[i]), [0, 0, 0]), 1 / on.length);
    const u = norm(sub(V[on[0]], c0));
    const w = cross(n, u);
    on.sort((i, j) => {
      const pi = sub(V[i], c0);
      const pj = sub(V[j], c0);
      return Math.atan2(dot(pi, w), dot(pi, u)) - Math.atan2(dot(pj, w), dot(pj, u));
    });
    faces.push({ v: on, n, c: c0, num: 0 });
  }
  return faces;
}
// numbers: opposite faces add up to sides + 1, like real dice
function numberFaces(faces, sides) {
  let next = 1;
  for (const f of faces) {
    if (f.num) continue;
    const opp = faces.find((g) => !g.num && g !== f && dot(g.n, f.n) < -0.99);
    f.num = next;
    opp.num = sides + 1 - next;
    next += 1;
  }
}

const PHI = (1 + Math.sqrt(5)) / 2;
function solids() {
  const s = {};
  // d2: a gold doubloon, a 20-sided prism
  {
    const V = [];
    const N = 20;
    for (const z of [0.1, -0.1]) for (let k = 0; k < N; k++) V.push([Math.cos((k / N) * Math.PI * 2), Math.sin((k / N) * Math.PI * 2), z]);
    const F = hull(V);
    for (const f of F) if (Math.abs(f.n[2]) > 0.99) f.num = f.n[2] > 0 ? 2 : 1;
    s.d2 = { V, F };
  }
  // d4: a tetrahedron. It lands on a face with a corner pointing up; the corners
  // carry the numbers (each face prints them near its three corners)
  {
    const V = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(norm);
    const F = hull(V);
    s.d4 = { V, F, corner: [1, 2, 3, 4] };
  }
  // d6
  {
    const V = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) V.push(norm([x, y, z]));
    const F = hull(V);
    numberFaces(F, 6);
    s.d6 = { V, F };
  }
  // d8
  {
    const V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const F = hull(V);
    numberFaces(F, 8);
    s.d8 = { V, F };
  }
  // d10: pentagonal trapezohedron; the apex height makes every kite flat
  {
    const c36 = Math.cos(Math.PI / 5);
    const z0 = 0.1;
    const h = (z0 * (1 + c36)) / (1 - c36);
    const V = [[0, 0, h], [0, 0, -h]];
    for (let k = 0; k < 5; k++) V.push([Math.cos((k * 2 * Math.PI) / 5), Math.sin((k * 2 * Math.PI) / 5), z0]);
    for (let k = 0; k < 5; k++) V.push([Math.cos(((k + 0.5) * 2 * Math.PI) / 5), Math.sin(((k + 0.5) * 2 * Math.PI) / 5), -z0]);
    const r = Math.max(...V.map(len));
    const Vn = V.map((p) => mul(p, 1 / r));
    const F = hull(Vn);
    numberFaces(F, 10);
    s.d10 = { V: Vn, F };
  }
  // d12
  {
    const V = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) V.push([x, y, z]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) V.push([0, a / PHI, b * PHI], [a / PHI, b * PHI, 0], [a * PHI, 0, b / PHI]);
    const Vn = V.map(norm);
    const F = hull(Vn);
    numberFaces(F, 12);
    s.d12 = { V: Vn, F };
  }
  // d20
  {
    const V = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
      [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]].map(norm);
    const F = hull(V);
    numberFaces(F, 20);
    s.d20 = { V, F };
  }
  // which way is "up" for the number on each face
  for (const [id, sol] of Object.entries(s)) {
    for (const f of sol.F) {
      const pts = f.v.map((i) => sol.V[i]);
      let up;
      if (id === 'd6') up = sub(mul(add(pts[0], pts[1]), 0.5), f.c);                     // toward an edge: pips square to the face
      else if (id === 'd10') up = sub(pts.reduce((m, p) => (len(sub(p, f.c)) > len(sub(m, f.c)) ? p : m)), f.c);   // toward the far tip
      else up = sub(pts[0], f.c);
      f.up = norm(sub(up, mul(f.n, dot(up, f.n))));
      // the face's inner size, for the number's size
      f.size = Math.min(...pts.map((p, k) => {
        const q = pts[(k + 1) % pts.length];
        const e = norm(sub(q, p));
        const r = sub(f.c, p);
        return len(sub(r, mul(e, dot(r, e))));
      }));
    }
  }
  return s;
}
const SOLIDS = solids();

// look of each die: body colour, ink, outline, size (corner radius in art pixels)
export const TYPES = {
  d2: { name: 'Coin', sides: 2, base: [236, 182, 60], ink: '#8a5212', line: '#3a2208', size: 19, ball: 0.55, inertia: 0.5 },
  d4: { name: 'd4', sides: 4, base: [236, 128, 44], ink: '#fff6e8', line: '#3a1806', size: 25, ball: 0.55, inertia: 0.35 },
  d6: { name: 'd6', sides: 6, base: [238, 230, 212], ink: '#2b2b3a', line: '#2a2620', size: 22, ball: 0.72, inertia: 0.4 },
  d8: { name: 'd8', sides: 8, base: [56, 112, 218], ink: '#fff6e8', line: '#0d1838', size: 23, ball: 0.68, inertia: 0.4 },
  d10: { name: 'd10', sides: 10, base: [46, 168, 98], ink: '#fff6e8', line: '#0b2a18', size: 23, ball: 0.68, inertia: 0.4 },
  d12: { name: 'd12', sides: 12, base: [142, 94, 218], ink: '#fff6e8', line: '#1e1038', size: 23, ball: 0.8, inertia: 0.4 },
  d20: { name: 'd20', sides: 20, base: [214, 60, 60], ink: '#fff6e8', line: '#2a0d12', size: 24, ball: 0.82, inertia: 0.4 },
};
export const ORDER = ['d2', 'd4', 'd6', 'd8', 'd10', 'd12', 'd20'];
export const coinName = (v) => (v === 2 ? 'Heads' : 'Tails');

// ---------------------------------------------------------------- drawing one die
const LIGHT = norm([-0.5, 0.7, 0.8]);
const PIPS = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// draws die type t, turned by q, with corner radius rad, centred in canvas c
// smooth = the plain look: drawn at full screen resolution, no pixelating, a clear
// rounded font for the numbers
export const numFont = (size, smooth) => (smooth
  ? `800 ${Math.round(size * 1.08)}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`
  : `${size}px Silkscreen, monospace`);
export function paintDie(c, t, q, rad, smooth = false) {
  const T = TYPES[t];
  const sol = SOLIDS[t];
  const R = c.width;
  const ctx = c.getContext('2d', { willReadFrequently: !smooth });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, R, c.height);
  const cx = R / 2;
  const cy = c.height / 2;
  const P = sol.V.map((p) => rotate(q, p));
  const S = (p) => [cx + p[0] * rad, cy - p[1] * rad];
  const seen = sol.F.map((f) => ({ f, n: rotate(q, f.n) })).filter((x) => x.n[2] > 0.01).sort((a, b) => a.n[2] - b.n[2]);
  const shade = hex(T.line);
  const path = (f) => { ctx.beginPath(); f.v.forEach((i, j) => { const [x, y] = S(P[i]); if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); };
  if (smooth) {
    // a soft dark outline around the whole die, like the pixel look's
    ctx.fillStyle = ctx.strokeStyle = T.line;
    ctx.lineWidth = rad * 0.09;
    ctx.lineJoin = 'round';
    for (const { f } of seen) { path(f); ctx.fill(); ctx.stroke(); }
  }
  for (const { f, n } of seen) {
    let k = 0.45 + 0.65 * Math.max(0, dot(n, LIGHT));
    if (t === 'd2' && !f.num) k *= 0.82;   // the coin's milled edge is darker
    ctx.fillStyle = `rgb(${T.base.map((v) => Math.min(255, Math.round(v * k))).join(',')})`;
    ctx.strokeStyle = `rgba(${shade.join(',')},0.85)`;
    ctx.lineWidth = smooth ? Math.max(1, rad * 0.025) : 1;
    ctx.lineJoin = 'round';
    path(f);
    ctx.fill();
    if (t !== 'd2' || f.num) ctx.stroke();
    if (t === 'd4' && n[2] > 0.3) { cornerNumbers(ctx, sol, f, q, n, rad, S, T.ink, smooth); continue; }
    if (!f.num || n[2] < 0.3) continue;
    // the mark lies flat on its face: the face's own 2D frame on screen
    const fc = rotate(q, f.c);
    const up = rotate(q, f.up);
    const right = cross(up, n);
    const [fx, fy] = S(fc);
    ctx.save();
    ctx.setTransform(right[0], -right[1], -up[0], up[1], fx, fy);
    ctx.fillStyle = T.ink;
    const fs = f.size * rad;          // half the face's inner width, in art pixels
    if (t === 'd6') {
      const a = fs * 0.55;
      for (const [x, y] of PIPS[f.num]) { ctx.beginPath(); ctx.arc(x * a, y * a, fs * 0.2, 0, Math.PI * 2); ctx.fill(); }
    } else if (t === 'd2') {
      coinMark(ctx, f.num, rad * 0.98, T.ink);
    } else {
      const two = f.num >= 10;
      const size = Math.round(fs * (t === 'd10' ? 1.15 : two ? 0.95 : 1.15));
      ctx.font = numFont(Math.max(5, size), smooth);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const dy = t === 'd10' ? fs * 0.25 : 0;   // toward the wide part of the kite
      ctx.fillText(String(f.num), 0, dy + 0.5);
      // 6 and 9 get a line under them so they can't be mixed up
      if ((f.num === 6 || f.num === 9) && T.sides > 8) ctx.fillRect(-size * 0.3, dy + size * 0.55, size * 0.6, Math.max(1, size * 0.12));
    }
    ctx.restore();
  }
  if (!smooth) pixelate(ctx, R, c.height, hex(T.line));
}

// a d4 face: each corner's number near that corner, reading upright toward it
function cornerNumbers(ctx, sol, f, q, n, rad, S, ink, smooth) {
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const size = Math.max(5, Math.round(f.size * rad * 0.95));
  ctx.font = numFont(size, smooth);
  for (const i of f.v) {
    const toward = norm(sub(sol.V[i], f.c));
    const at = add(f.c, mul(sub(sol.V[i], f.c), 0.52));
    const up = rotate(q, toward);
    const right = cross(up, n);
    const [x, y] = S(rotate(q, at));
    ctx.save();
    ctx.setTransform(right[0], -right[1], -up[0], up[1], x, y);
    ctx.fillText(String(sol.corner[i]), 0, 0.5);
    ctx.restore();
  }
}

// the doubloon's two sides: a crown (heads) and a cross (tails), in a beaded rim
function coinMark(ctx, num, r, ink) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    ctx.fillRect(Math.cos(a) * r * 0.91 - r * 0.04, Math.sin(a) * r * 0.91 - r * 0.04, r * 0.08, r * 0.08);
  }
  ctx.beginPath();
  if (num === 2) {
    const p = [[-0.42, 0.28], [-0.48, -0.3], [-0.24, -0.04], [0, -0.42], [0.24, -0.04], [0.48, -0.3], [0.42, 0.28]];
    p.forEach(([x, y], i) => (i ? ctx.lineTo(x * r, y * r) : ctx.moveTo(x * r, y * r)));
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-0.42 * r, 0.33 * r, 0.84 * r, 0.12 * r);
  } else {
    const w = 0.13;
    ctx.fillRect(-w * r, -0.5 * r, 2 * w * r, r);
    ctx.fillRect(-0.5 * r, -w * r, r, 2 * w * r);
    for (const [x, y, ww, hh] of [[-0.25, -0.58, 0.5, 0.12], [-0.25, 0.46, 0.5, 0.12], [-0.58, -0.25, 0.12, 0.5], [0.46, -0.25, 0.12, 0.5]]) ctx.fillRect(x * r, y * r, ww * r, hh * r);
  }
}

// hard alpha, fewer colours, dark outline
function pixelate(ctx, W, H, line) {
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (d[i * 4 + 3] <= 110) { d[i * 4 + 3] = 0; continue; }
    solid[i] = 1;
    d[i * 4 + 3] = 255;
    for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.min(255, Math.round(d[i * 4 + k] / 36) * 36);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (solid[i]) continue;
    if ((x > 0 && solid[i - 1]) || (x < W - 1 && solid[i + 1]) || (y > 0 && solid[i - W]) || (y < H - 1 && solid[i + W])) {
      d[i * 4] = line[0]; d[i * 4 + 1] = line[1]; d[i * 4 + 2] = line[2]; d[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// a die's face-up value: the numbered face pointing most toward the viewer
// "up" is against gravity: straight at you with the phone flat, toward the top
// wall when it's held upright
function topFace(t, q, up = [0, 0, 1]) {
  if (SOLIDS[t].corner) {
    // d4: flat when a face lies against the floor; the value is the top corner
    const flat = Math.max(...SOLIDS[t].F.map((f) => -dot(rotate(q, f.n), up)));
    const V = SOLIDS[t].V;
    let top = 0;
    V.forEach((v, i) => { if (dot(rotate(q, v), up) > dot(rotate(q, V[top]), up)) top = i; });
    return { num: SOLIDS[t].corner[top], z: flat };
  }
  let best = null;
  for (const f of SOLIDS[t].F) {
    if (!f.num) continue;
    const z = dot(rotate(q, f.n), up);
    if (!best || z > best.z) best = { num: f.num, z };
  }
  return best;
}

// a nice resting pose for the picker buttons
export function showQuat(t, num) {
  const f = SOLIDS[t].F.find((x) => x.num === num) || SOLIDS[t].F[0];
  const right = cross(f.up, f.n);
  // rows -> quaternion: turn face f toward the viewer, number upright
  const m = [right, f.up, f.n];
  const [[m00, m01, m02], [m10, m11, m12], [m20, m21, m22]] = m;
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  return qmul(qmul(axisAngle([1, 0, 0], -0.32), axisAngle([0, 1, 0], 0.22)), q);
}

// ---------------------------------------------------------------- physics
export const G = 2600;   // gravity, art pixels / s²
const CEIL = 420;        // how high a die can fly
const MU = 0.45;         // friction
const STEP = 1 / 240;

export class Die {
  constructor(t, world) {
    this.t = t;
    this.T = TYPES[t];
    this.r = this.T.size;
    this.I = this.T.inertia * this.r * this.r;
    this.p = [rnd(world.x0 + this.r, world.x1 - this.r), rnd(world.y0 + this.r, world.y1 - this.r), rnd(80, 160)];
    this.v = [rnd(-200, 200), rnd(-200, 200), 0];
    this.w = mul(randDir(), rnd(8, 18));
    this.q = randQuat();
    this.sleep = false;
    this.still = 0;
    this.value = 0;
    this.held = false;
    this.pop = 0;
    this.lastHit = 0;
    this.sprite = document.createElement('canvas');
    this.sprite.width = this.sprite.height = Math.ceil(this.r * 2 * 1.5) + 6;
    this.dirty = true;
  }
  wake() { if (this.sleep) { this.sleep = false; this.value = 0; } this.still = 0; this.slow = 0; }
}

export class World {
  constructor() {
    this.dice = [];
    this.x0 = 0; this.x1 = 100; this.y0 = 0; this.y1 = 100;
    this.onHit = null;        // (speed, die, 'felt' | 'wood' | 'die' | 'coin') for sounds and buzzes
    this.onSettle = null;     // (die)
    this.acc = 0;
    this.g = [0, 0, -G];       // gravity; a phone's motion sensor turns it (tilt) and shakes it
    this.gRef = this.g;        // the gravity the sleeping dice settled under
  }
  // a new gravity (art pixels / s²); a real change wakes the dice so they slide and fall
  // deadzone: settled dice only wake for a tilt of about 10° or a real jolt, and
  // keep showing their value until they actually move
  setGravity(g) {
    this.g = g;
    const turn = Math.acos(Math.max(-1, Math.min(1, dot(norm(g), norm(this.gRef)))));
    const change = Math.abs(len(g) - len(this.gRef)) / G;
    if (turn > 0.17 || change > 0.35) {
      this.gRef = g;
      for (const d of this.dice) if (d.sleep) { d.sleep = false; d.still = 0; d.slow = 0; d.dirty = true; }
    }
  }
  get up() { return norm(mul(this.g, -1)); }
  bounds(x0, y0, x1, y1) {
    this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1;
    // only dice the new walls push need to move (and roll again)
    for (const d of this.dice) {
      // (a die lying against a wall sits closer to it than its corner radius: leave those be)
      const x = Math.min(Math.max(d.p[0], x0 + d.r * 0.3), x1 - d.r * 0.3);
      const y = Math.min(Math.max(d.p[1], y0 + d.r * 0.3), y1 - d.r * 0.3);
      if (x !== d.p[0] || y !== d.p[1]) { d.p[0] = x; d.p[1] = y; d.wake(); }
    }
  }
  // "Rolling…" only while a die really moves (or has no value yet)
  get moving() { return this.dice.some((d) => !d.sleep && (!d.value || len(d.v) > 25 || len(d.w) > 2.5)); }

  throwAll() {
    for (const d of this.dice) {
      d.wake();
      d.dirty = true;
      const a = rnd(0, Math.PI * 2);
      const s = rnd(350, 750);
      d.v = [Math.cos(a) * s, Math.sin(a) * s, rnd(500, 800)];
      d.w = mul(randDir(), rnd(18, 34));
    }
  }

  update(dt) {
    this.acc = Math.min(this.acc + dt, STEP * 10);
    let n = 0;
    while (this.acc >= STEP) { this.step(STEP); this.acc -= STEP; n += 1; }
    return n;
  }

  step(h) {
    for (const d of this.dice) if (!d.sleep && !d.held) this.move(d, h);
    this.collide();
  }

  move(d, h) {
    d.v = add(d.v, mul(this.g, h));
    d.p = add(d.p, mul(d.v, h));
    const wq = [d.w[0], d.w[1], d.w[2], 0];
    const dq = qmul(wq, d.q);
    d.q = qnorm(d.q.map((x, i) => x + 0.5 * h * dq[i]));
    d.w = mul(d.w, 1 - 0.4 * h);
    d.dirty = true;
    const arms = SOLIDS[d.t].V.map((v) => rotate(d.q, mul(v, d.r)));
    const planes = [
      [[0, 0, 1], 0, 0.3], [[1, 0, 0], this.x0, 0.5], [[-1, 0, 0], -this.x1, 0.5],
      [[0, 1, 0], this.y0, 0.5], [[0, -1, 0], -this.y1, 0.5], [[0, 0, -1], -CEIL, 0.3],
    ];
    let floor = d.touching;     // resting on another die counts too (a pile against a wall)
    d.touching = false;
    for (const [nrm, off, rest] of planes) {
      let deep = 0;
      const hits = [];
      for (const a of arms) {
        const pen = off - dot(nrm, add(d.p, a));
        if (pen > 0) { hits.push(a); deep = Math.max(deep, pen); }
      }
      if (!hits.length) continue;
      floor = true;
      d.p = add(d.p, mul(nrm, deep));
      for (let pass = 0; pass < 2; pass++) {
        for (const a of hits) {
          const vp = add(d.v, cross(d.w, a));
          const vn = dot(vp, nrm);
          if (vn >= 0) continue;
          if (pass === 0 && -vn > 160 && performance.now() - d.lastHit > 50) { d.lastHit = performance.now(); this.onHit?.(-vn, d, nrm[2] === 1 ? 'felt' : 'wood'); }
          const rn = cross(a, nrm);
          const kN = 1 + dot(rn, rn) / d.I;
          const e = pass === 0 && -vn > 90 ? rest : 0;
          const j = (-(1 + e) * vn) / kN;
          let J = mul(nrm, j);
          const vt = sub(vp, mul(nrm, vn));
          const vtl = len(vt);
          if (vtl > 1e-4) {
            const tdir = mul(vt, 1 / vtl);
            const rt = cross(a, tdir);
            const kT = 1 + dot(rt, rt) / d.I;
            J = add(J, mul(tdir, -Math.min(vtl / kT, MU * j)));
          }
          d.v = add(d.v, J);
          d.w = add(d.w, mul(cross(a, J), 1 / d.I));
        }
      }
    }
    // rest: slow enough against the floor, a wall or another die for a moment -> read the top face
    if (floor) {
      d.w = mul(d.w, 1 - 1.5 * h);
      if (len(d.v) < 10 && len(d.w) < 0.8) {
        d.still += h;
        if (d.still > 0.25) {
          const up = this.up;
          // phone tilted: dice lean in a corner between the back and a wall, so any rest
          // counts and the value is the face toward you; flat again, they roll on and settle
          const tilted = up[2] < 0.9;
          const top = topFace(d.t, d.q, tilted ? [0, 0, 1] : up);
          if (top.z > 0.95 || tilted) {
            d.sleep = true;
            d.v = [0, 0, 0];
            d.w = [0, 0, 0];
            if (d.value !== top.num) d.pop = performance.now();   // no pop when a nudged die keeps its value
            d.value = top.num;
            this.onSettle?.(d);
          } else if (d.still > 0.6) {
            // balanced on an edge (a coin on its rim): a little nudge
            d.w = mul(randDir(), 4);
            d.v = add(d.v, add(mul(randDir(), 40), mul(up, 120)));
            d.still = 0;
          }
        }
      } else d.still = 0;
    }
    // catch-all: dice leaning on each other can creep forever, so slow for long = settled
    d.slow = len(d.v) < 40 && len(d.w) < 3 ? (d.slow || 0) + h : 0;
    if (!d.sleep && d.slow > 2.5) {
      const up = this.up;
      d.sleep = true;
      d.v = [0, 0, 0];
      d.w = [0, 0, 0];
      const num = topFace(d.t, d.q, up[2] < 0.9 ? [0, 0, 1] : up).num;
      if (d.value !== num) d.pop = performance.now();
      d.value = num;
      this.onSettle?.(d);
    }
  }

  // dice against dice: as balls a little smaller than the dice
  collide() {
    const D = this.dice;
    for (let i = 0; i < D.length; i++) for (let k = i + 1; k < D.length; k++) {
      const a = D[i];
      const b = D[k];
      if (a.sleep && b.sleep) continue;
      const ra = a.r * a.T.ball;
      const rb = b.r * b.T.ball;
      const dv = sub(b.p, a.p);
      const dist = len(dv);
      if (dist >= ra + rb || dist < 1e-6) continue;
      const n = mul(dv, 1 / dist);
      const pen = ra + rb - dist;
      a.touching = true;
      b.touching = true;
      const ma = a.held ? 0 : 1;           // a held die doesn't get pushed
      const mb = b.held ? 0 : 1;
      if (!ma && !mb) continue;
      const share = pen / (ma + mb);
      a.p = sub(a.p, mul(n, share * ma));
      b.p = add(b.p, mul(n, share * mb));
      const va = add(a.v, cross(a.w, mul(n, ra)));
      const vb = add(b.v, cross(b.w, mul(n, -rb)));
      const rel = sub(va, vb);
      const vn = dot(rel, n);
      if (vn <= 0) continue;
      if (vn > 30) { if (a.sleep) a.wake(); if (b.sleep) b.wake(); }
      if (vn > 160 && performance.now() - a.lastHit > 50) { a.lastHit = performance.now(); this.onHit?.(vn, a, b.t === 'd2' || a.t === 'd2' ? 'coin' : 'die'); }
      const j = (1.4 * vn) / (ma + mb);
      let J = mul(n, j);
      const vt = sub(rel, mul(n, vn));
      const vtl = len(vt);
      if (vtl > 1e-4) J = add(J, mul(vt, Math.min(0.3 * j, vtl / 4) / vtl));
      if (ma) { a.v = sub(a.v, mul(J, ma)); a.w = sub(a.w, mul(cross(mul(n, ra), J), 1 / a.I)); a.dirty = true; }
      if (mb) { b.v = add(b.v, mul(J, mb)); b.w = add(b.w, mul(cross(mul(n, -rb), J), 1 / b.I)); b.dirty = true; }
    }
  }
}

export const _test = { SOLIDS, topFace, hull, rotate };
