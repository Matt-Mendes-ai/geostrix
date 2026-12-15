// TASKS.csv #5018 (Codex audit 34, GS-364) — unsampled metres inside an intercept carry no metal when it is diluted to a mining width
import test from "node:test";
import assert from "node:assert/strict";
import { miningWidthRows } from "../src/lib/miningWidthIntercepts.js";
import { row, units, near } from "./helpers/interceptRef.mjs";

const gap = [row("H1", 0, 1, 3), row("H1", 3, 4, 3)];
const run = (assays, o = {}, traces = new Map()) => miningWidthRows(assays, traces, { element: "Au", unit: "ppm", units, cutoff: 1, minWidth: 5, ...o })[0];

test("#5018 3 g/t over 0-1 and 3-4 m, diluted to 5 m, is 1.2 g/t and 6 gram-metres", () => {
  const r = run(gap);
  assert.ok(near(r.grade, 3) && near(r.downholeM, 4) && near(r.sampledM, 2));
  assert.ok(near(r.gramMetres, 6), String(r.gramMetres));
  assert.ok(near(r.dilutedGrade, 1.2), String(r.dilutedGrade));
});

test("#5018 wider than the mining width, the unsampled metres are still at no grade", () => {
  const r = run(gap, { minWidth: 2 });
  assert.ok(!r.diluted && near(r.widthM, 4) && near(r.dilutedGrade, 1.5), String(r.dilutedGrade));
});

test("#5018 with a dip, the width factor applies to the sampled metres", () => {
  // a vertical hole through a plane dipping 60 degrees: true width = half the downhole length
  const traces = new Map([["H1", [{ md: 0, x: 0, y: 0, z: 0 }, { md: 10, x: 0, y: 0, z: -10 }]]]);
  const r = run(gap, { dipDeg: 60, dipDirDeg: 90 }, traces);
  assert.ok(near(r.trueWidthM, 2), String(r.trueWidthM));
  assert.ok(near(r.gramMetres, 3) && near(r.dilutedGrade, 0.6), `${r.gramMetres} ${r.dilutedGrade}`);
});

test("#5018 a fully sampled intercept is as before", () => {
  const r = run([row("H1", 0, 1, 3), row("H1", 1, 2, 3)]);
  assert.ok(near(r.sampledM, 2) && near(r.gramMetres, 6) && near(r.dilutedGrade, 1.2));
});
