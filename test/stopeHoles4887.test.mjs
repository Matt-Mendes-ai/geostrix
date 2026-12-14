// TASKS.csv #4887 (Codex audit 26, GS-239) — a filled hole was in the solid but not in the tonnes; a pit-excluded one was in the solid too
import test from "node:test";
import assert from "node:assert/strict";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { stopeValue } from "../src/lib/stopeEconomics.js";
import { isMeshClosed, buildMeshQuery, isPointInsideMesh } from "../src/lib/meshQuery.js";
import { opts, near, block, viaWorker } from "./helpers/stopeRef.mjs";

// a 3 x 3 layer of the reference block, the centre barren
const layer = () => { const cells = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cells.push(block({ x: i + 0.5, y: j + 0.5, value: i === 1 && j === 1 ? 0 : 5 })); return { cells }; };
const value = (r) => stopeValue(r, { revenuePerGrade: 1.6, perTonne: { total: 3 } }).totals; // 2 per gram at 80 %, 2 + 1 per diluted tonne
const inside = (s, p) => isPointInsideMesh(buildMeshQuery(s.positions, s.indices), { x: p[0], y: p[1], z: p[2] });

test("#4887 a filled barren centre is in the tonnes, the grade and the margin, as it is in the solid", async () => {
  for (const r of [stopeOutlines(layer(), opts), await viaWorker(layer())]) {
    const [s] = r.levels[0].stopes;
    assert.ok(near(s.volume, 9), `volume ${s.volume}`);
    assert.ok(near(s.tonnes, 18), `tonnes ${s.tonnes}`);
    assert.ok(near(s.grade, 80 / 18), `grade ${s.grade}`);
    assert.ok(near(s.oreTonnes, 16));
    assert.ok(near(value(r).margin, 74), `margin ${value(r).margin}`);
    assert.equal(s.holesFilled, 1);
    assert.equal(s.columns, 9);
  }
});

test("#4887 a centre inside a pit stays a hole in the solid, the tonnes and the outlines", () => {
  const ceilingAt = (x, y) => (x > 1 && x < 2 && y > 1 && y < 2 ? 0 : NaN);
  const r = stopeOutlines(layer(), { ...opts, ceilingAt });
  const [s] = r.levels[0].stopes;
  assert.ok(near(s.volume, 8), `volume ${s.volume}`);
  assert.ok(near(s.tonnes, 16), `tonnes ${s.tonnes}`);
  assert.ok(isMeshClosed(s.positions, s.indices).closed);
  assert.equal(inside(s, [1.5, 1.5, 0.5]), false, "the pit's centre is outside the solid");
  assert.equal(inside(s, [0.5, 0.4, 0.5]), true);
  assert.equal(s.holesFilled, 0);
  assert.equal(s.holes.length, 1, "the excluded centre is kept as an inner outline");
  assert.equal(s.holes[0].length, 4);
});

test("#4887 ore inside a ring's barren hole is one stope, counted once", () => {
  const cells = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const ring = i === 0 || j === 0 || i === 4 || j === 4, core = i === 2 && j === 2; cells.push(block({ x: i + 0.5, y: j + 0.5, value: ring || core ? 5 : 0 })); }
  const r = stopeOutlines({ cells }, opts);
  assert.equal(r.levels[0].stopes.length, 1);
  assert.ok(near(r.totals.tonnes, 50), `tonnes ${r.totals.tonnes}`);
  assert.ok(near(r.levels[0].stopes[0].volume, 25));
});
