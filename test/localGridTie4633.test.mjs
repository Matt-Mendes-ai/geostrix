// TASKS.csv #4633 (audit GS-13) — control points whose CRS coordinates coincide gave a tie of scale 0: every local point landed on one
// place, the inverse was NaN, and tieOf accepted the saved tie. A tie must be invertible to be fitted, saved, used on import or read
// from a project; a stored singular tie is reported and not used, its control points kept for the user to fix.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tieFromControlPoints, tieFromOrigin, tieOf, singularTieOf, tieInvertible, worldToLocal, localToWorld, fileToLocal } from "../src/lib/localGridTie.js";
import { fitSimilarity, FEET } from "../src/lib/localGrid.js";
import { mineGridOf } from "../src/lib/mineGrid.js";

const SAME_PLACE = "0 0 500000 5500000\n100 0 500000 5500000";

test("control points that land on one place in the CRS are refused, not fitted to scale 0", () => {
  assert.throws(() => tieFromControlPoints(SAME_PLACE, 32610), /: Control points coincide\.$/);
  assert.throws(() => fitSimilarity([{ lx: 0, ly: 0, wx: 1, wy: 1 }, { lx: 10, ly: 0, wx: 1, wy: 1 }, { lx: 0, ly: 10, wx: 1, wy: 1 }]), /: Control points coincide\.$/);
  assert.throws(() => tieFromControlPoints("0 0 5 5\n0 0 9 9", 32610), /coincide on the local grid/); // the old check still comes first
  assert.throws(() => tieFromOrigin({ lx: 0, ly: 0, wx: 1, wy: 1, rotationDeg: 0, scale: 1e-12, epsg: 32610 }), /scale/);
});

test("a singular tie stored in a project is not used, and is reported with its control points", () => {
  const tie = { epsg: 32610, mode: "points", controlText: SAME_PLACE, a: 0, b: 0, tx: 500000, ty: 5500000, scale: 0, rotationDeg: 0, rmsM: 0, n: 2, residuals: [0, 0] };
  const project = { crsSet: false, localGrid: { name: "Mine grid", tie } };
  assert.equal(tieInvertible(tie), false);
  assert.equal(tieOf(project), null);
  assert.equal(singularTieOf(project), tie);
  assert.equal(singularTieOf(project).controlText, SAME_PLACE);
  assert.equal(mineGridOf({ crsSet: true, epsg: 32610, mineGrid: { name: "MG", tie } }), null);
  // the inverse says it failed instead of handing back numbers
  const l = worldToLocal(tie, 500010, 5500010);
  assert.ok(Number.isNaN(l.x) && Number.isNaN(l.y));
  assert.equal(fileToLocal(tie, 500010, 5500010, 32610), null);
});

test("a valid tie: rotated 30°, local grid in feet, three control points round-trip", () => {
  const s = FEET, t = (30 * Math.PI) / 180, a = s * Math.cos(t), b = s * Math.sin(t), tx = 431200.5, ty = 6512345.25;
  const w = (lx, ly) => [a * lx - b * ly + tx, b * lx + a * ly + ty];
  const pts = [[1000, 2000], [4000, 2500], [2500, 6000]];
  const text = pts.map(([lx, ly]) => [lx, ly, ...w(lx, ly)].join(" ")).join("\n");
  const tie = tieFromControlPoints(text, 32610);
  assert.ok(Math.abs(tie.scale - FEET) < 1e-12);
  assert.ok(Math.abs(tie.rotationDeg - 30) < 1e-9);
  assert.ok(tie.rmsM < 1e-6);
  assert.equal(tieInvertible(tie), true);
  assert.equal(tieOf({ crsSet: false, localGrid: { tie } }), tie);
  assert.equal(singularTieOf({ crsSet: false, localGrid: { tie } }), null);
  const W = localToWorld(tie, 3210, 4321), L = worldToLocal(tie, W.x, W.y);
  assert.ok(Math.abs(L.x - 3210) < 1e-6 && Math.abs(L.y - 4321) < 1e-6);
  const F = fileToLocal(tie, W.x, W.y, 32610);
  assert.ok(Math.abs(F.x - 3210) < 1e-6 && Math.abs(F.y - 4321) < 1e-6);
});

const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
test("the panel keeps a singular tie's control points in the form and says it is not used; opening a project says so", () => {
  const panel = src("components/LocalGridPanel.jsx");
  assert.match(panel, /singularTieOf\(project\)/);
  assert.match(panel, /useState\(stored\?\.controlText \|\| ""\)/);
  assert.match(src("lib/store.jsx"), /tieSingular: !!singularTieOf\(data\.project\)/);
  assert.match(src("App.jsx"), /openNotes\(res\)/); // TASKS.csv #5763: called for every file opened, and it reads res.tieSingular
  assert.match(src("lib/SaveRecoveredText.js"), /res\.tieSingular/);
});
