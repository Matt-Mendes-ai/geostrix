// TASKS.csv #4107 — the 3D Modelling sweep: after "Add grade shells (closed)" in geoML models, opening "Estimate grade into block
// model…" closed the whole 3D view ("Spread syntax requires ...iterable"). geoML writes params.blockSizeM as ONE number, a unit
// volume as [dx, dy, dz] and a design-string solid as an "a × b × c" string; the closed-solid list spread it as an array.
import test from "node:test";
import assert from "node:assert/strict";
import { closedShellsOf, largestBlockSide } from "../src/modules/viewer/estimationShells.js";

const meshOf = (pts) => ({ geometry: { attributes: { position: { array: Float32Array.from(pts), version: 0 } }, index: null } });
const tri = [0, 0, 0, 10, 0, 0, 0, 5, -10];

test("largestBlockSide reads an array, a number, a '25 × 25 × 10' string, and nothing", () => {
  assert.equal(largestBlockSide([25, 25, 10]), 25);
  assert.equal(largestBlockSide(48.83), 48.83);
  assert.equal(largestBlockSide("25 × 25 × 12.5"), 25);
  assert.equal(largestBlockSide(null), null);
  assert.equal(largestBlockSide(undefined), null);
  assert.equal(largestBlockSide([]), null);
  assert.equal(largestBlockSide("n/a"), null);
});

test("every solid type keeps its world copy whatever shape its params.blockSizeM has", () => {
  const surfaces = [
    { id: "g", name: "geoML — Cu ≥ 72 ppm shell", type: "mineralization_envelope", params: { tool: "geoML", blockSizeM: 48.828125 } },
    { id: "u", name: "Unit A volume", type: "unit_volume", params: { blockSizeM: [25, 25, 10], cellVolumeM3: 6250 } },
    { id: "d", name: "Stope", type: "unit_volume", params: { blockSizeM: "20 × 20 × 5" } },
    { id: "n", name: "Old unit", type: "unit_volume", params: { cellVolumeM3: 1000 } },
  ];
  const meshes = Object.fromEntries(surfaces.map((s) => [s.id, meshOf(tri)]));
  const out = closedShellsOf(surfaces, meshes, { x: 0, y: 0, z: 0 }, null);
  assert.deepEqual(out.map((s) => s.id), ["g", "u", "d", "n"]);
  assert.equal(out[0].blockSizeM, undefined); // only a unit volume carries the block size it was counted at (#896)
  assert.equal(out[1].blockSizeM, 25);
  assert.equal(out[2].blockSizeM, 20);
  assert.equal(out[3].blockSizeM, 10);
});
