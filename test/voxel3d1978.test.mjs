// TASKS.csv #1978 — the true 3D inversion gave an Observed and an Extrapolated voxel, as the 2D lines do; one model with its unmeasured blocks marked since #5863
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voxel3dModels } from "../src/lib/dcip3d.js";

// a 100 m square of 10 m mesh cells, 40 m deep: the top 20 m seen by the data, the rest not (a filled block since #5395)
const cells = { x: [], y: [], z: [], dx: [], dy: [], dz: [], support: [], resistivity: [], chargeability: [] };
for (let x = 5; x < 100; x += 10) for (let y = 5; y < 100; y += 10) for (const [z, s, r] of [[-5, 0.5, 100], [-15, 0.1, 200], [-25, 0.004, 300], [-35, 0.001, 400]]) {
  cells.x.push(x); cells.y.push(y); cells.z.push(z); cells.dx.push(10); cells.dy.push(10); cells.dz.push(10);
  cells.support.push(s); cells.resistivity.push(r); cells.chargeability.push(r / 100);
}
const result = { cells, mesh: { core: 10, depth: 40 } };
const request = { readings: [[20, 20, 0, 40, 20, 0, 60, 20, 0, 80, 20, 0], [20, 80, 0, 40, 80, 0, 60, 80, 0, 80, 80, 0]], topo: [], mesh: { core: 10, depth: 40 } };

test("voxel3dModels: one model per property, whole to its depth, with the ground below the depth of investigation marked", () => {
  const fields = [["resistivity", "dc", "Resistivity (ohm·m)", "Resistivity (ohm·m) — 3D inversion (2 lines)"], ["chargeability", "ip", "Chargeability (mV/V)", "Chargeability (mV/V) — 3D inversion (2 lines)"]];
  const params = { tool: "3D", supportCutoff: 0.02, interpretation: "one of many" };
  const made = voxel3dModels(result, { cut: 0.02, request, fields, params });
  assert.deepEqual(made.map((m) => m.field), ["resistivity", "chargeability"]);
  const [{ model }] = made, deepest = (cells) => Math.min(...cells.map((c) => c.z - c.dz / 2));
  assert.equal(deepest(model.cells), -40);
  assert.equal(deepest(model.cells.filter((c) => !c.unmeasured)), -25); // interpolated support reaches the cut-off in the next 5 m layer
  assert.ok(model.cells.every((c) => c.support >= 0)); // each cell keeps its support
  assert.deepEqual([model.name, model.method, model.opacity, model.unmeasured], ["Resistivity (ohm·m) — 3D inversion (2 lines)", "dc-3d", 0.85, "grey"]);
  // a per-cell cut-off in the view would punch holes into it (#5395)
  assert.equal(model.supportCutoff, 0); assert.equal(model.params.supportCutoff, 0.02);
  assert.ok(model.params.interpretation.startsWith(params.interpretation));
  assert.match(model.params.unmeasured, /extrapolation, a prediction to test, not a measurement/);
});

test("the 3D panels no longer ask for the two entries; the 2D lines still do", () => {
  const read = (f) => readFileSync(new URL(`../src/components/${f}`, import.meta.url), "utf8");
  for (const f of ["Dcip3dPanel.jsx", "Dcip3dArrayPanel.jsx"]) assert.doesNotMatch(read(f), /voxObserved|voxExtrapolated|VoxelChoice|voxKinds/, f);
  assert.match(read("DcipPanel.jsx"), /voxObserved/);
  // TASKS.csv #5395: the comparison with a contractor's model still skips what the data do not see
  assert.match(read("Dcip3dArrayPanel.jsx"), /compareBlockModels\(made\[field\]\.cells, bCells/); // the measured blocks of both: inside it (#5907, test/dcip3dFindings5896.test.mjs)
});
