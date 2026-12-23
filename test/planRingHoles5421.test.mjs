// TASKS.csv #5421 — which rings of a feature are holes: only rings whose box can hold another are compared with it. Counted, not timed.
import test from "node:test";
import assert from "node:assert/strict";
import { ringHoles } from "../src/lib/planLayers.js";

const rect = (x, y, w, h) => [x, y, x + w, y, x + w, y + h, x, y + h, x, y]; // flat, as the drawing keeps a ring
const inRing = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < p[j] + ((y - p[j + 1]) / (p[i + 1] - p[j + 1])) * (p[i] - p[j])) c = !c; return c; };
const box = (p) => { const xs = p.filter((_, i) => !(i % 2)), ys = p.filter((_, i) => i % 2); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
function byAllPairs(rings) {
  const boxes = rings.map(box);
  return rings.map((p, i) => {
    const b = boxes[i], x = (p[0] + p[2]) / 2, y = (p[1] + p[3]) / 2;
    return rings.filter((q, j) => { const o = boxes[j]; return j !== i && o[0] <= b[0] && o[1] <= b[1] && o[2] >= b[2] && o[3] >= b[3] && inRing(x, y, q); }).length % 2 === 1;
  });
}

test("the same holes as comparing every pair: nested, overlapping, touching, thin and negative rings", () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 20; round++) {
    const rings = [];
    for (let i = 0; i < 200; i++) {
      const s = 1 << rnd(12);
      rings.push(rect(rnd(3000) - 1500, rnd(3000) - 1500, rnd(8) ? 1 + rnd(s) : 4000, rnd(8) ? 1 + rnd(s) : 1 + rnd(4)));
    }
    rings.push(rect(-2000, -2000, 8000, 8000), rect(-1999, -1999, 7000, 7000), rect(0, 0, 0, 10));
    assert.deepEqual([...ringHoles(rings)], byAllPairs(rings), `round ${round}`);
  }
});

test("20,000 separate parts, long strips and an outer ring: a few comparisons each, not all of them", () => {
  const squares = [rect(-10, -10, 3000, 3000)];
  for (let i = 0; i < 141; i++) for (let j = 0; j < 142; j++) squares.push(rect(i * 20, j * 20, 9, 9));
  const a = ringHoles(squares);
  assert.equal(a.filter(Boolean).length, squares.length - 1);
  assert.ok(a.compared < 10 * squares.length, `squares ${a.compared}`);
  const strips = [];
  for (let j = 0; j < 20000; j++) strips.push(rect(0, j * 10, 5000, 3));
  const b = ringHoles(strips);
  assert.equal(b.filter(Boolean).length, 0);
  assert.ok(b.compared < 10 * strips.length, `strips ${b.compared}`);
});
