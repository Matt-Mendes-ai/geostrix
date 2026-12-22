// TASKS.csv #5341 — the Grade x thickness plan with a DIPPING body: the vertical thickness is length x |hole direction . body normal| / |normal z|,
// which the intercept's own vertical extent (#5313) equals only for a flat body or a vertical hole. Synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../src/lib/accumulation.js";
import { computeBestIntercepts } from "../src/lib/geochem.js";
import { desurveyHole, pointOnTrace } from "../src/lib/desurvey.js";

const RAD = Math.PI / 180;
const T = 10; // the body's true thickness, m
const near = (a, b, what, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} against ${b}`);
const bestIntercepts = (assays) => computeBestIntercepts(assays, "Au", "ppm", { Au: "ppm" }, { cutoff: 1, maxInternalDilution: 2, minLength: 0 });
// upward unit normal of a plane dipping `dip` towards azimuth `dipDir`; a hole's unit direction
const normal = (dip, dipDir) => [Math.sin(dip * RAD) * Math.sin(dipDir * RAD), Math.sin(dip * RAD) * Math.cos(dipDir * RAD), Math.cos(dip * RAD)];
const direction = (azimuth, down) => [Math.cos(down * RAD) * Math.sin(azimuth * RAD), Math.cos(down * RAD) * Math.cos(azimuth * RAD), -Math.sin(down * RAD)];

// a slab of true thickness T whose top passes through (0, 0, 0), drilled by a 5 x 5 grid of holes at one azimuth and plunge
function slab({ dip, dipDir = 90, azimuth, down = 60 }) {
  const n = normal(dip, dipDir), u = direction(azimuth, down), un = u[0] * n[0] + u[1] * n[1] + u[2] * n[2];
  const collars = [], assays = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    const c = [i * 50, j * 50, 600], h = `h${i}_${j}`;
    const top = -(c[0] * n[0] + c[1] * n[1] + c[2] * n[2]) / un, len = T / Math.abs(un);
    collars.push({ hole_id: h, x: c[0], y: c[1], z: c[2], azimuth, dip: down, length: top + len + 30 });
    assays.push({ hole_id: h, from: 0, to: top, values: { Au: 0.01 } }, { hole_id: h, from: top, to: top + len, values: { Au: 2 } }, { hole_id: h, from: top + len, to: top + len + 20, values: { Au: 0.01 } });
  }
  const traces = new Map(collars.map((c) => [c.hole_id, desurveyHole(c, [])]));
  return A.holeTotals(bestIntercepts(assays), (h, md) => pointOnTrace(traces.get(h), md));
}
const trueVertical = (dip) => T / Math.cos(dip * RAD);

// Main's table: a -60 hole drilled against the dip reads this share of the true vertical thickness with no dip given
const TABLE = [[10, 0.908], [20, 0.826], [30, 0.750], [45, 0.634]];

test("with the body's dip and dip direction the plan's thickness and GT are exact, drilling either way across the dip", () => {
  for (const [dip, read] of TABLE) {
    for (const azimuth of [270, 90]) {
      const holes = slab({ dip, azimuth });
      if (azimuth === 270) near(holes[0].vertThicknessM / trueVertical(dip), read, `flat reading at ${dip}`, 1e-3);
      const planned = A.planHoles(holes, { dip, dipDir: 90 });
      assert.equal(planned.length, 25, `dip ${dip}, azimuth ${azimuth}`);
      for (const h of planned) { near(h.thicknessM, trueVertical(dip), `thickness, dip ${dip}, azimuth ${azimuth}`); near(h.gt, 2 * trueVertical(dip), `GT, dip ${dip}, azimuth ${azimuth}`); }
    }
  }
});

test("a dipping slab's volume, tonnes and metal match the exact ones", () => {
  for (const azimuth of [270, 90, 0, 143]) {
    const planned = A.planHoles(slab({ dip: 35, dipDir: 90, azimuth, down: 70 }), { dip: 35, dipDir: 90 });
    const s = A.planSummary(A.planGrid(planned, { cell: 12.5, radius: 125, pad: 25 }), 1, 2.7, "ppm");
    const exact = s.areaM2 * trueVertical(35); // the slab under that plan area
    near(s.volumeM3, exact, `volume, azimuth ${azimuth}`); near(s.tonnes, exact * 2.7, `tonnes, azimuth ${azimuth}`); near(s.metal, exact * 2.7 * 2, `metal, azimuth ${azimuth}`);
  }
});

test("a vertical hole is exact with or without the dip, and a blank dip is the flat reading of #5313", () => {
  const vertical = slab({ dip: 30, azimuth: 0, down: 90 });
  for (const body of [null, { dip: 30, dipDir: 90 }]) near(A.planHoles(vertical, body)[0].thicknessM, trueVertical(30), `vertical hole, ${body ? "with" : "without"} the dip`);
  const holes = slab({ dip: 30, azimuth: 270 });
  for (const body of [null, undefined, { dip: 0, dipDir: 200 }]) { const [p] = A.planHoles(holes, body); near(p.thicknessM, holes[0].vertThicknessM, "flat"); near(p.gt, holes[0].vertGt, "flat GT"); }
});

test("holes running nearly along the body are left out and named, not used", () => {
  // drilled down the dip at -60: at a 53 degree body they meet it at 7 degrees, at 45 degrees at 15
  const along = slab({ dip: 53, azimuth: 90 }), body = { dip: 53, dipDir: 90 };
  assert.deepEqual(A.planHoles(along, body), []);
  assert.equal(A.parallelHoles(along, body).length, 25);
  assert.ok(A.parallelHoles(along, body).includes("h0_0"));
  assert.deepEqual(A.parallelHoles(slab({ dip: 45, azimuth: 90 }), { dip: 45, dipDir: 90 }), []);
  const oriented = A.orientHoles(along, body);
  assert.equal(oriented.length, 25);
  assert.equal(oriented[0].parallel, true);
});

test("holes between 10 and 20 degrees of the body are used but marked sensitive to the dip", () => {
  const at = (dip) => A.orientHoles(slab({ dip, azimuth: 90 }), { dip, dipDir: 90 })[0]; // down the dip at -60: they meet the body at 60 - dip
  assert.deepEqual([at(45).sensitive, at(45).parallel], [true, false]); // 15 degrees
  assert.deepEqual([at(35).sensitive, at(35).parallel], [false, false]); // 25
  assert.deepEqual([at(53).sensitive, at(53).parallel], [false, true]); // 7: left out, not merely sensitive
  assert.match(readFileSync(new URL("../src/components/GradeThicknessModal.jsx", import.meta.url), "utf8"), /title=\{h\.sensitive \? tr\("Sensitive to the dip"\)/);
});

test("holes are called inclined when an intercept is off vertical", () => {
  assert.equal(A.inclinedHoles(slab({ dip: 0, azimuth: 0, down: 90 })), false);
  assert.equal(A.inclinedHoles(slab({ dip: 0, azimuth: 0, down: 60 })), true);
});

test("a surface's orientation is offered only when it has one", () => {
  const n = normal(35, 120);
  // a slab-shaped closed box: top and bottom faces 200 x 200, 10 thick, tilted; its sides are small
  const e1 = [Math.cos(120 * RAD), -Math.sin(120 * RAD), 0]; // along strike
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  const vertices = [], at = (a, b, c) => [0, 1, 2].map((k) => [421000, 7010000, 900][k] + a * e1[k] + b * e2[k] + c * n[k]);
  for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]) vertices.push(...at(a * 200, b * 200, c * 10));
  const indices = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  const o = A.surfaceOrientation(vertices, indices);
  near(o.dip, 35, "dip", 1e-6); near(o.dipDir, 120, "dip direction", 1e-6);
  const cube = []; for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]) cube.push(a * 10, b * 10, c * 10);
  assert.equal(A.surfaceOrientation(cube, indices), null);
  assert.equal(A.surfaceOrientation([], []), null);
});

test("the dialog passes the body to the plan and writes it in both export headers", () => {
  const src = readFileSync(new URL("../src/components/GradeThicknessModal.jsx", import.meta.url), "utf8");
  assert.match(src, /planHoles\(totals\.holes, body\)/);
  assert.match(src, /# Grade x thickness plan grid[^\n]*bodyText/);
  assert.match(src, /# Grade x thickness per hole[^\n]*bodyText/);
});
