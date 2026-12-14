// TASKS.csv #4907 (Codex audit 27, GS-259) — a second hole inside the minimum spacing was taken when the spacing is wider than the variogram range
import test from "node:test";
import assert from "node:assert/strict";
import { fitGradeModel } from "../src/lib/drillPlanner/holePrediction.js";
import { selectProgram } from "../src/lib/drillPlanner/program.js";
import { plannedTrace } from "../src/lib/plannedTrace.js";

const points = [];
for (const z of [-1, -19]) for (const x of [0, 0.5, 1]) points.push({ x, y: 0, z, value: 1 + x + z / -10, hole_id: `D${x}` }, { x, y: 0.5, z: z - 0.5, value: 2 + x, hole_id: `E${x}` });
const base = fitGradeModel(points);
const candidate = (id, x) => { const h = { x, y: 0, z: 0, azimuth: 0, dip: -90, length: 20 }; return { id, pad: id, ...h, trace: plannedTrace(h), inside: null }; };
const run = (range, minSpacing) => selectProgram({ ...base, vg: { ...base.vg, range } }, [candidate("a", 0), candidate("b", 7)], { cutoff: 1, maxInternalDilution: 0, minLength: 0 }, { rule: "learn", runs: 20, step: 2, searchRadius: 12, minSpacing, limits: { maxHoles: 2 } });

test("7 m from a chosen hole is inside a 10 m spacing whatever the range", () => {
  for (const range of [5, 10, 30]) {
    const r = run(range, 10);
    assert.equal(r.chosen.length, 1, `range ${range}`);
    assert.equal(r.counts.twins, 1);
  }
  assert.equal(run(5, 6).chosen.length, 2);
});
