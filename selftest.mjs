// Checks the dice geometry: run with  node selftest.mjs
// Every die has faces 1..n, opposite faces add up to n + 1, and a die turned
// to show face k reads back k.
import assert from 'node:assert/strict';
import { _test, TYPES, ORDER, showQuat } from './dice.js';

const { SOLIDS, topFace, rotate } = _test;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

for (const t of ORDER) {
  const { F, V, corner } = SOLIDS[t];
  const n = TYPES[t].sides;
  if (corner) {
    // d4: four faces, four numbered corners; showing corner k on top reads k
    assert.equal(F.length, 4, t);
    assert.deepEqual([...corner].sort(), [1, 2, 3, 4], t);
    for (let i = 0; i < V.length; i++) {
      const f = F.find((x) => !x.v.includes(i));          // the face opposite corner i
      const q = showQuat(t, 0);                           // any pose, then check with "up" = away from that face
      const up = rotate(q, f.n).map((x) => -x);
      assert.equal(topFace(t, q, up).num, corner[i], `${t} corner ${i}`);
    }
    continue;
  }
  const nums = F.filter((f) => f.num).map((f) => f.num).sort((a, b) => a - b);
  assert.deepEqual(nums, Array.from({ length: n }, (_, i) => i + 1), `${t} numbers`);
  for (const f of F) {
    if (!f.num) continue;
    const opp = F.find((g) => g.num && dot(g.n, f.n) < -0.99);
    assert.equal(f.num + opp.num, n + 1, `${t} opposite of ${f.num}`);
    assert.equal(topFace(t, showQuat(t, f.num)).num, f.num, `${t} shows ${f.num}`);
  }
}
console.log('dice ok:', ORDER.join(' '));
