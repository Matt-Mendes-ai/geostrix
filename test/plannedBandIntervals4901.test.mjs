// TASKS.csv #4901 (Codex audit 27, GS-253) — a 1 m target was reported as 0 or 3 m: each ~3 m stretch of trace counted whole or not at all, by its midpoint
import test from "node:test";
import assert from "node:assert/strict";
import { planChecks, targetBandIndex } from "../src/lib/plannedHoleChecks.js";

const hole = { id: "p", name: "P", x: 0, y: 0, z: 0, azimuth: 0, dip: -90, length: 120 };
const block = (z, extra = {}) => ({ x: 0, y: 0, z, dx: 2, dy: 2, dz: 1, value: 5, ...extra });
const hit = (cells) => planChecks([hole], [], [targetBandIndex({ id: "m", name: "M", min: 0, max: 9, threshold: 1, rangeMax: 6, cells, params: { tool: "idw" } })])[0].targetHits[0];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test("a 1 m block is 1 m of trace wherever it sits between the sample points", () => {
  for (const z of [-60, -61.5, -62.2, -0.5, -119.5]) near(hit([block(z)]).metres, 1);
  near(hit([block(-61.5, { x: 5 })]).metres, 0);
});

test("support is counted over the metres inside only", () => {
  const h = hit([block(-61.5, { nHoles: 1 }), block(-80, { nHoles: 4, support: "extrapolated" })]);
  near(h.metres, 2); near(h.oneHoleM, 1); near(h.extrapM, 1);
});

test("blocks end to end add up; a trace along a shared face counts once", () => {
  near(hit([block(-60), block(-61)]).metres, 2);
  near(hit([block(-60, { x: -1 }), block(-60, { x: 1 })]).metres, 1);
  near(hit([block(-60, { dz: 4 }), block(-60)]).metres, 4);
});
