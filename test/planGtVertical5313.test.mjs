// TASKS.csv #5313 (numbers review, finding 1) — the Grade x thickness plan multiplies thickness by PLAN area, so the thickness must be vertical.
// A flat 10 m bed at 2 g/t drilled by parallel holes holds the same tonnes whatever the holes' dip. Synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../src/lib/accumulation.js";
import { computeBestIntercepts } from "../src/lib/geochem.js";
import { desurveyHole, pointOnTrace } from "../src/lib/desurvey.js";
import { planGridOK, planVariogram } from "../src/lib/planKriging.js";

const RAD = Math.PI / 180;
const bestIntercepts = (assays) => computeBestIntercepts(assays, "Au", "ppm", { Au: "ppm" }, { cutoff: 1, maxInternalDilution: 2, minLength: 0 });

// bed between elevation 50 and 40, collars at 100 on a 50 m grid, every hole the same dip
function flatBed(dip) {
  const collars = [], assays = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    const h = `h${i}_${j}`;
    collars.push({ hole_id: h, x: i * 50, y: j * 50, z: 100, azimuth: 90, dip, length: 200 });
    const f = 50 / Math.sin(dip * RAD), t = 60 / Math.sin(dip * RAD);
    assays.push({ hole_id: h, from: 0, to: f, values: { Au: 0.01 } }, { hole_id: h, from: f, to: t, values: { Au: 2 } }, { hole_id: h, from: t, to: t + 20, values: { Au: 0.01 } });
  }
  const traces = new Map(collars.map((c) => [c.hole_id, desurveyHole(c, [])]));
  return A.holeTotals(bestIntercepts(assays), (h, md) => pointOnTrace(traces.get(h), md));
}
// what GradeThicknessModal.jsx hands the plan
const planPts = (holes) => (A.planHoles ? A.planHoles(holes) : holes);
const summarize = (grid) => A.planSummary(grid, 1, 2.7, "ppm");
const idw = (holes) => summarize(A.planGrid(planPts(holes), { cell: 12.5, radius: 125, pad: 62.5 }));
const near = (a, b, rel, what) => assert.ok(Math.abs(a - b) <= rel * Math.max(Math.abs(b), 1), `${what}: ${a} against ${b}`);

test("a flat bed gives the same tonnes, metal and thickness at -90, -75, -60 and -45 (inverse distance)", () => {
  const vertical = idw(flatBed(90));
  near(vertical.tonnes, vertical.areaM2 * 10 * 2.7, 1e-9, "-90 tonnes");
  for (const dip of [75, 60, 45]) {
    const s = idw(flatBed(dip));
    near(s.tonnes, vertical.tonnes, 1e-9, `-${dip} tonnes`);
    near(s.metal, vertical.metal, 1e-9, `-${dip} metal`);
    near(s.meanThicknessM, 10, 1e-9, `-${dip} thickness`);
    near(s.meanGrade, 2, 1e-9, `-${dip} grade`);
  }
});

test("the kriged plan uses the same vertical thickness", () => {
  for (const dip of [90, 60, 45]) {
    const pts = planPts(flatBed(dip)), spacing = A.planSpacing(pts);
    const vgGT = planVariogram(pts, "gt", spacing), vgTh = planVariogram(pts, "thicknessM", spacing);
    const s = summarize(planGridOK(pts, { cell: 12.5, radius: 125, pad: 62.5, vgGT: vgGT.fit, vgTh: vgTh.fit }));
    near(s.tonnes, s.areaM2 * 10 * 2.7, 1e-9, `-${dip} kriged tonnes`);
    near(s.meanThicknessM, 10, 1e-9, `-${dip} kriged thickness`);
  }
});

test("the per-hole totals stay downhole, with the vertical values beside them", () => {
  const h = flatBed(45)[0];
  near(h.thicknessM, 10 * Math.SQRT2, 1e-9, "downhole thickness");
  near(h.gt, 20 * Math.SQRT2, 1e-9, "downhole GT");
  near(h.vertThicknessM, 10, 1e-9, "vertical thickness");
  near(h.vertGt, 20, 1e-9, "vertical GT");
  assert.equal(h.noDirection, 0);
});

const oneHole = [{ hole_id: "a", from: 0, to: 10, values: { Au: 2 } }];
test("an intercept with no direction keeps its downhole length in the plan, and is counted", () => {
  const [h] = A.holeTotals(bestIntercepts(oneHole), () => ({ x: 0, y: 0, z: 0 })); // top and base at one place: no direction
  assert.equal(h.noDirection, 1);
  near(h.vertThicknessM, 10, 1e-9, "kept length");
  near(h.vertGt, 20, 1e-9, "kept GT");
  const [p] = A.planHoles([h]);
  assert.equal(p.thicknessM, h.vertThicknessM);
  assert.equal(p.gt, h.vertGt);
});

test("a horizontal intercept has no vertical thickness", () => {
  const [h] = A.holeTotals(bestIntercepts(oneHole), (_h, md) => ({ x: md, y: 0, z: -5 }));
  assert.equal(h.vertThicknessM, 0);
  assert.equal(h.vertGt, 0);
  assert.equal(h.noDirection, 0);
});

test("the dialog hands the plan the vertical values, oxide factor included", () => {
  const src = readFileSync(new URL("../src/components/GradeThicknessModal.jsx", import.meta.url), "utf8");
  assert.match(src, /planHoles\(totals\.holes, body\)/); // the body: #5341
  assert.match(src, /vertGt: h\.vertGt \* f/);
});
