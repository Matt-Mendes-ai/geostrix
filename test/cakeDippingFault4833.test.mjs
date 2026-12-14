// TASKS.csv #4833 — with a dipping fault the layer-cake chose each mesh node's fault block at the top's median elevation, while the block model
// and the model check use each point's own elevation: in a 100 m cube cut by a fault dipping 45 east through (50, z 50), with the top at 75 m
// west and 25 m east, the drawn 25 m surface near x = 65 lay in the west block, where the volume's top is 75 m (24, 26 and 30 m all read
// unit 2). Each block's surface is now kept only where it lies in that block at its own elevation, so a drawn contact always has the unit
// above it on top and the unit below it underneath, by the volume's own reckoning.
import { test } from "node:test";
import assert from "node:assert/strict";
import { layerCake } from "../src/lib/layerCake.js";

const EXT = [0, 100, 0, 100, 0, 100];
const picks = (xs, z) => xs.flatMap((x, i) => [20, 50, 80].map((y, j) => ({ x, y, z, hole_id: `DH-23-${x}-${j}` })));
const fault = (dip) => ({ meshName: "F", points: [0, 50, 100].map((y) => ({ x: 50, y, z: 50 })), orientations: [{ dip, azimuth: 90 }] });

function checkSides(westZ, eastZ, dip) {
  const top = { meshName: "Top", points: [...picks([5, 15], westZ), ...picks([85, 95], eastZ)] };
  const f = fault(dip), pl = { n: [Math.sin((dip * Math.PI) / 180), 0, Math.cos((dip * Math.PI) / 180)] };
  const first = layerCake([top], EXT, [10, 10, 10], { faults: [f] });
  const s = first.surfaces.find((m) => m.name === "Top"), used = [...new Set(s.faces.flat())];
  assert.ok(used.length > 50);
  const evalPts = [];
  for (const i of used) {
    const [x, y, z] = s.vertices[i];
    if (Math.abs((x - 50) * pl.n[0] + (z - 50) * pl.n[2]) < 1.5) continue; // at the fault itself either side is fair
    evalPts.push([x, y, z + 0.5], [x, y, z - 0.5]);
  }
  const r = layerCake([top], EXT, [10, 10, 10], { faults: [f], evalPts });
  let bad = 0;
  for (let q = 0; q < evalPts.length; q += 2) if (r.evaluated[q] !== 1 || r.evaluated[q + 1] !== 2) bad++;
  assert.equal(bad, 0, `${bad} of ${evalPts.length / 2} drawn vertices do not separate the unit above from the unit below`);
}

test("a 45 degree fault, west block up: the drawn top separates the units everywhere", () => checkSides(75, 25, 45));
test("the same fault, west block down", () => checkSides(25, 75, 45));
test("a vertical fault (control)", () => checkSides(75, 25, 90));

test("the drawn top reaches the fault (split on its plane, no gap)", () => {
  const top = { meshName: "Top", points: [...picks([5, 15], 75), ...picks([85, 95], 25)] };
  const s = layerCake([top], EXT, [10, 10, 10], { faults: [fault(45)] }).surfaces.find((m) => m.name === "Top");
  const n = [Math.SQRT1_2, 0, Math.SQRT1_2], on = new Set(s.faces.flat().filter((i) => Math.abs((s.vertices[i][0] - 50) * n[0] + (s.vertices[i][2] - 50) * n[2]) < 1e-6));
  assert.ok(on.size >= 20, `${on.size} vertices on the fault`);
});

test("two crossing faults, four blocks: every drawn vertex separates the units", () => {
  const pts = [];
  for (const [x, y, z] of [[10, 10, 80], [20, 20, 80], [15, 30, 80], [80, 10, 40], [90, 20, 40], [85, 30, 40], [10, 80, 60], [20, 90, 60], [15, 70, 60], [80, 80, 20], [90, 90, 20], [85, 70, 20]]) pts.push({ x, y, z, hole_id: `DH-23-${x}-${y}` });
  const faults = [fault(45), { meshName: "G", points: [0, 50, 100].map((x) => ({ x, y: 50, z: 50 })), orientations: [{ dip: 70, azimuth: 0 }] }];
  const top = { meshName: "Top", points: pts };
  const s = layerCake([top], EXT, [10, 10, 10], { faults }).surfaces.find((m) => m.name === "Top");
  const used = [...new Set(s.faces.flat())], evalPts = [];
  const far = (v) => Math.abs((v[0] - 50) * Math.SQRT1_2 + (v[2] - 50) * Math.SQRT1_2) > 1.5 && Math.abs((v[1] - 50) * Math.sin(70 * Math.PI / 180) + (v[2] - 50) * Math.cos(70 * Math.PI / 180)) > 1.5;
  for (const i of used) { const [x, y, z] = s.vertices[i]; if (far([x, y, z])) evalPts.push([x, y, z + 0.5], [x, y, z - 0.5]); }
  assert.ok(evalPts.length > 100);
  const r = layerCake([top], EXT, [10, 10, 10], { faults, evalPts });
  assert.equal(r.report.blocks.blocks, 4);
  let bad = 0;
  for (let q = 0; q < evalPts.length; q += 2) if (r.evaluated[q] !== 1 || r.evaluated[q + 1] !== 2) bad++;
  assert.equal(bad, 0, `${bad} of ${evalPts.length / 2}`);
});
