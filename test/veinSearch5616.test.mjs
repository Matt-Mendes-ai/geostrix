// TASKS.csv #5616 — on a long unit the automatic vein Search is 1/20 of its length, far over 1.5 times the hole spacing: one line says both. No solid changes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildVeinModel } from "../src/lib/vein.js";
import { veinFarSearch, veinResult } from "../src/lib/paneSteps.js";
import { provenanceLines } from "../src/lib/meshExport.js";

const rows = (n, d) => Array.from({ length: n * 3 }, (_, k) => ({ holeId: `DH-${k}`, from: 99, to: 101, hw: { x: Math.floor(k / 3) * d, y: (k % 3) * d, z: 1 }, fw: { x: Math.floor(k / 3) * d, y: (k % 3) * d, z: -1 } }));
const grid = (list, o) => buildVeinModel(list, { planar: true, dip: 0, dipDir: 90, ...o }).grid;

test("the build gives the usual rule's figure beside the Search it used", () => {
  const long = grid(rows(101, 50)); assert.equal(long.searchRadius, 250); assert.equal(long.usualSearch, 75);
  const short = grid(rows(11, 50)); assert.equal(short.searchRadius, 75); assert.equal(short.usualSearch, 75);
  assert.equal(grid(rows(101, 50), { searchRadius: 250 }).usualSearch, null); // typed
});

const p = { tool: "vein/dyke (midplane + thickness field)", target: "LV", part: "solid", construction: "one midplane", volumeBetweenHolesM3: 100, volumePastHolesM3: 100, searchRadiusM: 250.4, searchUsualM: 75 };
test("the pane, the card and the export have both; not a solid edited or cut since, nor one with no such figure", () => {
  assert.deepEqual(veinFarSearch(p), { searchM: 250, usualM: 75 });
  assert.deepEqual(veinResult([{ params: p }]).far, { searchM: 250, usualM: 75 });
  assert.deepEqual(veinFarSearch({ ...p, holeGroups: 3, joinSearchM: 400 }), { searchM: 250, usualM: 75 });
  for (const q of [{ ...p, searchUsualM: undefined }, { ...p, manuallyEdited: true }]) assert.equal(veinFarSearch(q), null);
  assert.equal(veinFarSearch(p, 150), null);
  assert.match(provenanceLines("x", p).join("\n"), /1\/20 of the unit's length; 1\.5 times the median spacing of the intercepts would be 75 m/);
});

test("recorded from twice the usual on; one line, the hole groups first and the Search in their tooltip", () => {
  const read = (f) => readFileSync(new URL(`../src/modules/viewer/${f}`, import.meta.url), "utf8");
  assert.match(read("modellingRuns.js"), /searchRadius >= 2 \* usualM/);
  const parts = read("panes/VeinParts.jsx");
  assert.ok(parts.indexOf("hole groups apart") < parts.indexOf("usual rule {b}")); assert.match(parts, /title=\{lines\.slice\(1\)\.join/);
});
