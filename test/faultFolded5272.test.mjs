// TASKS.csv #5272 (study #5266) — Likely faults in a folded pile. A fold's tops follow the folding, so #5262 said nothing once bedding
// dipped both ways, and the faults that cut the fold were not found. With the fold's axis known, holes at nearly the same place across the
// fold have their tops at the same height in the fold's profile; a step there, the same in every shared top, is a fault the fold cannot
// explain. Mirror repeats stay the fold's (a hole is read down to the first unit that comes back), so they are never a fault; a repeat the
// same way up is a thrust, found in a line of holes even along the axis, unless the fold mirrors the units in holes (then it can repeat one
// unit about its core too). Made-up holes and a synthetic cylindrical fold only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { faultSuggestions, foldAxisOf } from "../src/lib/faultSuggest.js";

const N = 5, THICK = 30;
// an upright fold about a horizontal axis trending north: the stack's first top at 450 + 90 sin(2 pi x / 1000); vertical holes in columns
// along the axis (x every 125 m, y every 200 m). drop(x, y) lowers the stack (a fault); noise: a few metres on each contact
function foldHoles({ drop = () => 0, noise = 2, overturn = [], thrust = [] } = {}) {
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  const holes = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
    const x = 125 * i, y = 200 * j, id = `DH-23-${String(holes.length + 1).padStart(3, "0")}`;
    const top0 = 450 + 90 * Math.sin((2 * Math.PI * x) / 1000) - drop(x, y);
    const runs = [{ k: 0, top: { x, y, z: 600 }, base: null }];
    for (let k = 1; k < N; k++) { const z = top0 - THICK * (k - 1) + rnd(); runs[k - 1].base = { x, y, z }; runs.push({ k, top: { x, y, z }, base: null }); }
    runs[N - 1].base = { x, y, z: top0 - THICK * N };
    if (overturn.includes(holes.length)) [3, 2, 1].forEach((k, m) => runs.push({ k, top: { x, y, z: top0 - THICK * (N + m) }, base: { x, y, z: top0 - THICK * (N + m + 1) } }));
    if (thrust.includes(holes.length)) [3, 4].forEach((k, m) => runs.push({ k, top: { x, y, z: top0 - THICK * (N + m) }, base: { x, y, z: top0 - THICK * (N + m + 1) } })); // 3, 4, 3, 4
    holes.push({ id, x, y, runs });
  }
  return holes;
}
const axis = { trend: 0, plunge: 0 };

test("#5272 a normal fault across the fold: one step fault, its strike, down side and throw", () => {
  const r = faultSuggestions({ holes: foldHoles({ drop: (x, y) => (y > 500 ? 40 : 0) }), n: N, foldedBedding: true, foldAxis: axis });
  assert.equal(r.folded, true);
  assert.equal(r.faults.length, 1, JSON.stringify(r.faults.map((f) => [f.kind, f.strikeAz, f.downAz, f.throwM])));
  const f = r.faults[0];
  assert.equal(f.kind, "step");
  assert.ok(Math.abs(((f.strikeAz - 90 + 270) % 180) - 90) < 15, `strike ${f.strikeAz}`);
  assert.ok(f.downAz < 30 || f.downAz > 330, `down to ${f.downAz}`);
  assert.ok(Math.abs(f.throwM - 40) < 8, `throw ${f.throwM}`);
});

test("#5272 the fold alone, and its mirror repeats, suggest nothing", () => {
  assert.deepEqual(faultSuggestions({ holes: foldHoles(), n: N, foldedBedding: true, foldAxis: axis }).faults, []);
  const r = faultSuggestions({ holes: foldHoles({ overturn: [3, 12, 30] }), n: N, foldedBedding: true, foldAxis: axis });
  assert.deepEqual(r.faults, []);
  assert.ok(r.foldRepeats >= 3);
});

test("#5272 units repeated the same way up in a line of holes along the axis: a reverse fault along it, which no step finds", () => {
  const r = faultSuggestions({ holes: foldHoles({ thrust: [10, 11, 12, 13] }), n: N, foldedBedding: true, foldAxis: axis });
  assert.equal(r.faults.length, 1, JSON.stringify(r.faults.map((f) => [f.kind, f.holes])));
  const f = r.faults[0];
  assert.deepEqual([f.kind, f.sign, f.signs.length], ["repeat", "reverse", 4]);
  assert.ok(Math.abs(((f.strikeAz + 90) % 180) - 90) < 5, `strike ${f.strikeAz}`);
});

test("#5272 in a fold that mirrors the units in two holes, the same one-unit repeats are the fold's: nothing", () => {
  const r = faultSuggestions({ holes: foldHoles({ overturn: [3, 30], thrust: [10, 11, 12, 13] }), n: N, foldedBedding: true, foldAxis: axis });
  assert.deepEqual(r.faults, []);
  assert.ok(r.foldRepeats >= 6);
});

test("#5272 without an axis a folded pile is as before: nothing", () => {
  assert.deepEqual(faultSuggestions({ holes: foldHoles({ drop: (x, y) => (y > 500 ? 40 : 0) }), n: N, foldedBedding: true }).faults, []);
});

test("#5272 the axis from the bedding: a girdle gives it, a homocline none", () => {
  const limbs = Array.from({ length: 30 }, (_, i) => ({ value: "BED", dip: 10 + 2 * i, azimuth: i % 2 ? 90 : 270 }));
  const a = foldAxisOf(limbs, []);
  assert.ok(a && Math.abs(((a.trend + 90) % 180) - 90) < 10 && a.plunge < 10, JSON.stringify(a));
  assert.equal(foldAxisOf(Array.from({ length: 30 }, () => ({ value: "BED", dip: 30, azimuth: 90 })), []), null);
});

test("#5272 wiring: the Faults step passes the bedding's fold axis", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/ModellingPanes.jsx", import.meta.url), "utf8");
  assert.match(src, /foldAxis: foldAxisOf\(layers\.structure, surfaceStructures, isOverturnedValue\)/);
});
