// TASKS.csv #5358 — the new ground lies on the old terrain wherever nothing was dug, and the two drawn together stripe. The old terrain is hidden
// with the merge (only when it showed), Undo shows it again and Redo hides it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { terrainAfter } from "../src/modules/viewer/surfaceUndo.js";

const ground = { id: "g", params: { hidTerrain: true } }, other = { id: "o", params: {} };

test("Undo of the merge shows the terrain again, Redo hides it", () => {
  assert.equal(terrainAfter([ground], []), true);
  assert.equal(terrainAfter([], [ground]), false);
});

test("any other surface leaves the terrain as it is", () => {
  assert.equal(terrainAfter([other], []), null);
  assert.equal(terrainAfter([], [other, { id: "x" }, undefined]), null);
});

test("the merge hides the terrain, marks the ground and says so", () => {
  const m = readFileSync(new URL("../src/components/SolidToolsModal.jsx", import.meta.url), "utf8");
  assert.match(m, /const hide = terrain\.visible !== false;/);
  assert.match(m, /if \(hide\) onHideTerrain\?\.\(\);/);
  assert.match(m, /tr\("Old terrain hidden"\)/);
});
