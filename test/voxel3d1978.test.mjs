// TASKS.csv #1978 — the true 3D inversion offers the Extrapolated voxel (the whole model to its depth) beside Observed, as the 2D lines do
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

test("voxel3dModels: observed and extrapolated, named, see-through and honest about the extrapolation", () => {
  const fields = [["resistivity", "dc", "Resistivity (ohm·m)", "Resistivity (ohm·m) — 3D inversion (2 lines)"], ["chargeability", "ip", "Chargeability (mV/V)", "Chargeability (mV/V) — 3D inversion (2 lines)"]];
  const params = { tool: "3D", supportCutoff: 0.02, interpretation: "cut below the deepest seen cell" };
  const made = voxel3dModels(result, { cut: 0.02, request, kinds: ["observed", "extrapolated"], fields, params });
  assert.deepEqual(made.map((m) => `${m.field}/${m.kind}`), ["resistivity/observed", "resistivity/extrapolated", "chargeability/observed", "chargeability/extrapolated"]);
  const [obs, ext] = made;
  const deepest = (m) => Math.min(...m.model.cells.map((c) => c.z - c.dz / 2));
  assert.equal(deepest(obs), -25); assert.equal(deepest(ext), -40); // interpolated support reaches the cut-off in the next 5 m layer; no cut on the extrapolated one
  assert.ok(ext.model.cells.every((c) => c.support >= 0)); // each cell keeps its support
  assert.equal(obs.model.name, "Resistivity (ohm·m) — 3D inversion (2 lines)");
  assert.equal(ext.model.name, "Resistivity (ohm·m) — 3D inversion (2 lines), extrapolated to the model depth");
  assert.equal(obs.model.opacity, 0.85); assert.equal(ext.model.opacity, 0.6);
  // the observed block is already cut: a per-cell cut-off in the view would punch holes into it (#5395)
  assert.equal(obs.model.supportCutoff, 0); assert.equal(obs.model.params.supportCutoff, 0.02); assert.equal(ext.model.supportCutoff, 0);
  assert.ok(obs.model.params.interpretation.startsWith(params.interpretation));
  assert.match(ext.model.params.interpretation, /extrapolation, a prediction to test, not a measurement/);
  assert.equal(ext.model.params.supportCutoff, 0);
  assert.equal(ext.model.method, "dc-3d");
  assert.deepEqual(voxel3dModels(result, { cut: 0.02, request, fields, params }).map((m) => m.kind), ["observed", "observed"]); // the default: as before
});

test("both 3D panels offer the choice and use it", () => {
  const p = readFileSync(new URL("../src/components/Dcip3dPanel.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const a = readFileSync(new URL("../src/components/Dcip3dArrayPanel.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(p, /export function VoxelChoice\(/);
  assert.match(p, /Extrapolated \(the whole model, to its depth\)/);
  for (const s of [p, a]) {
    assert.match(s, /<VoxelChoice o=\{o\} setO=\{setO\}/);
    assert.match(s, /voxel3dModels\(result, \{ cut, request: req, kinds: voxKinds\(o\)/);
    assert.match(s, /voxObserved: true, voxExtrapolated: false/);
    assert.match(s, /if \(!voxKinds\(o\)\.length\) p\.push/);
  }
  // TASKS.csv #5395: the comparison still skips what the data do not see (the block's own supportCutoff is 0)
  assert.match(a, /minSupport: made\[field\]\.params\?\.supportCutoff \|\| null/);
});
