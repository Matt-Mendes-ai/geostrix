// TASKS.csv #4830 — the flat-lying (layer-cake) run dropped a fault's targets (the Stack pane's "Offsets {unit} and the units below it", sent
// as the fault's offsets): runLayerCake kept only its points and orientations, and the solver split every unit at every fault, so a younger
// cover laid down after the fault stepped at it too. The targets now reach the solver, and a unit a fault does not offset is fitted across
// it (its picks on both sides). A fault offsetting another fault was ignored by the layer-cake and not offered for it; since TASKS.csv #5264
// the fault it offsets is two planes (test/cakeFaultTips5264), and the link is ignored and said only where that fault has no evidence on
// one side, and the Stack pane offers it for the layer-cake too. Since TASKS.csv #5275 only where it also offsets no top (no step to carry
// the fault across by; test/cakeCutHalf5275).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runLayerCake } from "../src/lib/layerCakeClient.js";

const EXT = [0, 100, 0, 100, 0, 100];
const unit = (name, west, east) => ({ meshName: name, points: [[10, west], [20, west], [80, east], [90, east]].flatMap(([x, z]) => [20, 50, 80].map((y) => ({ x, y, z, hole_id: `DH-23-${x}-${y}` }))) });
const F = (offsets) => ({ meshName: "F", points: [0, 50, 100].map((y) => ({ x: 50, y, z: 50 })), orientations: [{ dip: 90, azimuth: 90 }], ...(offsets ? { offsets } : {}) });
// a top's elevation just west and just east of the fault, read from its block's surface
const step = (r, name) => {
  const s = r.surfaces.find((m) => m.name === name), near = (x0) => s.faces.flat().map((i) => s.vertices[i]).filter((v) => Math.abs(v[0] - x0) < 3 && Math.abs(v[1] - 50) < 5);
  const mean = (vs) => vs.reduce((t, v) => t + v[2], 0) / vs.length;
  return mean(near(47)) - mean(near(53));
};

test("a fault offsetting only the older unit leaves the cover continuous; both selected step both", async () => {
  const specs = [unit("Young", 85, 65), unit("Old", 50, 30)];
  const old = await runLayerCake(specs, EXT, [10, 10, 10], { faults: [F(["Old"])] });
  const both = await runLayerCake(specs, EXT, [10, 10, 10], { faults: [F(["Young", "Old"])] });
  const every = await runLayerCake(specs, EXT, [10, 10, 10], { faults: [F()] });
  assert.ok(Math.abs(step(old, "Young")) < 3, `cover stepped ${step(old, "Young")} m`);
  assert.ok(Math.abs(step(both, "Young") - 20) < 2, `${step(both, "Young")}`);
  assert.ok(Math.abs(step(every, "Young") - 20) < 2, "no targets: every unit, as before");
});

test("the offset older unit steps under a flat cover; the block agrees", async () => {
  const specs = [unit("Young", 80, 80), unit("Old", 50, 30)];
  const r = await runLayerCake(specs, EXT, [10, 10, 10], { faults: [F(["Old"])], evalPts: [[45, 50, 40], [55, 50, 40]] });
  assert.ok(Math.abs(step(r, "Old") - 20) < 2, `${step(r, "Old")}`);
  assert.deepEqual(r.evaluated, [3, 2]); // at 40 m: under Old (50) in the west, above it (30) in the east
});

test("a fault-to-fault link with no evidence on one side and no step is not modelled by the layer-cake: said in the report; the pane offers the link", async () => {
  const G = { meshName: "G", points: [60, 80, 100].map((x) => ({ x, y: 50, z: 50 })), orientations: [{ dip: 90, azimuth: 0 }] };
  const r = await runLayerCake([unit("Young", 80, 80), unit("Old", 50, 30)], EXT, [10, 10, 10], { faults: [F(["G"]), G] });
  assert.deepEqual(r.report.faultLinksIgnored, [{ fault: "F", faults: ["G"] }]);
  const moved = await runLayerCake([unit("Young", 80, 80), unit("Old", 50, 30)], EXT, [10, 10, 10], { faults: [F(["Old", "G"]), G] }); // #5275
  assert.deepEqual(moved.report.faultsSplit, [{ fault: "G", by: "F", movedM: 20 }]);
  const pane = readFileSync(new URL("../src/modules/viewer/panes/StackPane.jsx", import.meta.url), "utf8");
  assert.match(pane, /\{later\.map\(\(g\) =>/);
  assert.doesNotMatch(pane, /stackMethod !== "layercake" && later\.map/);
});
