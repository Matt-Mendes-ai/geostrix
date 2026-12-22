// TASKS.csv #5368 — the 3D View's start card leaves once there is something to see, and stays on a truly empty project.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { nothingToShow } from "../src/modules/viewer/nothingToShow.js";

const view = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
const call = view.match(/!emptyCardClosed && nothingToShow\(\{ ([^}]*) \}\)/)?.[1].split(", ");
const empty = () => Object.fromEntries(call.map((k) => [k, k === "terrain" ? null : k === "layers" ? { lith: [], geophys_pts: [] } : []]));

test("a truly empty project shows the card", () => {
  assert.equal(nothingToShow(empty()), true);
  assert.equal(nothingToShow({}), true);
});

test("any one thing on its own takes it away", () => {
  for (const k of call) {
    const one = k === "terrain" ? { elevations: [1] } : k === "layers" ? { lith: [], geophys_pts: [{}] } : [{}];
    assert.equal(nothingToShow({ ...empty(), [k]: one }), false, k);
  }
});

test("the view asks about everything it draws without a hole", () => {
  for (const k of ["collars", "terrain", "layers", "rasters", "mapLayers", "surfaceStructures", "surfaceSamples", "voxelModels",
    "implicitSurfaces", "generatedSurfaces", "explicitSurfaces", "omfObjects", "boundaries", "plannedHoles", "designLines", "designStrings", "sections"]) assert.ok(call.includes(k), k);
});
