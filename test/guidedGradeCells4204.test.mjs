// TASKS.csv #4204 (Kendal review, High) — the guided Grade model sized its cells at half the pad spacing on a few holes fanned from pads hundreds of metres apart (a
// 4 x 2 x 2 grid, a 'shell' of 2 triangles), and its card printed a volume for that open sheet. Synthetic data: made-up pads, azimuths and grades.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { autoGradeShell, sampleGap, drilledExtent, MIN_CELLS_ACROSS } from "../src/lib/auto/autoGradeShell.js";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";

const RAD = Math.PI / 180;
// three pads about 500 m apart, five inclined holes of 480 m, 2 m samples; grade high in the upper half of every hole
function fanned() {
  const holes = [["DH-23-001", 0, 0, 240, 62], ["DH-23-002", 0, 0, 300, 50], ["DH-23-003", 430, 270, 160, 57], ["DH-23-004", 424, 268, 265, 61], ["DH-23-005", -470, 330, 200, 70]];
  const collars = [], samples = [];
  let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (const [hole_id, x0, y0, az, dip] of holes) {
    collars.push({ hole_id, x: x0, y: y0, z: 500, azimuth: az, dip, length: 480 });
    const h = Math.cos(dip * RAD), ex = Math.sin(az * RAD) * h, ny = Math.cos(az * RAD) * h, dz = -Math.sin(dip * RAD);
    for (let d = 10; d < 480; d += 2) { const m = d + 1; samples.push({ hole_id, from: d, to: d + 2, x: x0 + ex * m, y: y0 + ny * m, z: 500 + dz * m, value: d < 240 ? 300 + 400 * rnd() : 20 + 60 * rnd() }); }
  }
  return { collars, samples };
}

test("#4204 (a) the cells follow the spacing between the holes' samples and the drilled ground, not the pad spacing alone", () => {
  const { collars, samples } = fanned();
  const r = autoGradeShell({ collars, samples, unit: "ppm" });
  assert.equal(r.ok, true, JSON.stringify(r.problems));
  assert.ok(r.values.spacing > 400, `the pad spacing ${r.values.spacing}`);
  const ext = drilledExtent(samples), gap = sampleGap(samples);
  assert.ok(gap < r.values.spacing, `samples of neighbouring holes ${gap} m apart`);
  assert.ok(r.values.cellSize <= gap / 2 + 1e-9, `cells ${r.values.cellSize} m: not half the ${r.values.spacing} m pad spacing`);
  assert.ok(ext.dims[1] / r.values.cellSize >= MIN_CELLS_ACROSS, `${ext.dims[1] / r.values.cellSize} cells across the drilled ground`);
  assert.ok(r.values.cellSize >= 2 * ext.sampleM, "never finer than two samples down the holes");
  assert.ok(r.values.searchRadius <= Math.max(ext.dims[2], gap) + 1e-9, `search ${r.values.searchRadius} m`);
  assert.ok(r.reasons.some((x) => x.field === "cellSize" && /between samples of neighbouring holes/.test(x.text)), JSON.stringify(r.reasons));
});

// a flat quadrilateral: 4 vertices, 2 faces, open on every edge
const sheet = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 250, 0, 0, 250, 0, 100, 0, 0, 100], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
// a closed tetrahedron
const tet = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 30, 0, 0, 0, 30, 0, 0, 0, 30], 3)); g.setIndex([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]); return g; };

test("#4204 (b) an open sheet gets no volume and the card does not say 'Built'; a closed shell keeps its volume", () => {
  const made = [{ id: "s1", name: "Cu > 240 ppm shell", params: {} }];
  const api = (geo) => ({ meshOf: () => ({ geometry: geo }), numeric: { now: ["Cu", 240, 25, "", 200, 2] } });
  const open = GRADE.result(made, {}, api(sheet()));
  assert.ok(!open.some((l) => /m³ above the cut-off/.test(l)), JSON.stringify(open));
  assert.ok(open.some((l) => /is an open surface of 2 faces, not a closed shell: no volume/.test(l)), JSON.stringify(open));
  assert.equal(GRADE.weak(made, api(sheet())), true);
  const closed = GRADE.result(made, {}, api(tet()));
  assert.ok(closed.some((l) => /m³ above the cut-off/.test(l)), JSON.stringify(closed));
  assert.equal(GRADE.weak(made, api(tet())), false);
  assert.match(readFileSync(new URL("../src/modules/viewer/guided/GuidedTool.jsx", import.meta.url), "utf8"), /out\.weak \? tr\("Not a shell yet: \{list\}", \{ list: out\.built\.join\(", "\) \}\)/);
});
