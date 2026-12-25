// TASKS.csv #5540 — a withheld shell volume in the row as in the pane; Grade × thickness says what lies outside the holes, and its metal to three figures; the shell
// pane's settings stay with their project; the Save dialog proposes a name no open tab has. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planGrid, planSummary, outsideHoles, metalAmount } from "../src/lib/accumulation.js";
import { closedShellsOf } from "../src/modules/viewer/estimationShells.js";
import { shellBlockModel } from "../src/lib/lastShellCells.js";
import { settingsFor } from "../src/modules/viewer/usePerProject.js";
import { freeProjectName } from "../src/lib/freeProjectName.js";
import { volumeWithheld, shellResult } from "../src/lib/paneSteps.js";
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("the shell's row withholds the volume and the tonnage where the pane does", () => {
  assert.equal(volumeWithheld({ closure: "artificial", params: { wallShare: 0.6, wallAreaShare: 0.7 } }), true);
  const s = src("modules/viewer/ModellingModelPart.jsx"), at = s.indexOf(") : volumeWithheld(s) ? (");
  assert.ok(at > 0 && at < s.indexOf("{expandedSurfaceVolume.watertight && <div") && at < s.indexOf("<SurfaceTonnage"));
});

test("the plan's volume outside the holes, against a count of the nodes", () => {
  const holes = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) holes.push({ hole_id: `DH-${i}-${j}`, x: 50 * i, y: 50 * j, gt: 4, thicknessM: 5 });
  const g = planGrid(holes, { cell: 12.5, radius: 125, pad: 62.5 }), r = outsideHoles(g, 0.5, holes);
  let all = 0, out = 0;
  for (let k = 0; k < g.gt.length; k++) { const x = g.x0 + (k % g.nx) * g.cell, y = g.y0 + Math.floor(k / g.nx) * g.cell; if (!Number.isFinite(g.gt[k])) continue; all++; if (x < 0 || x > 250 || y < 0 || y > 250) out++; }
  assert.ok(Math.abs(r.share - out / all) < 1e-9 && r.share > 0.3 && r.share < 0.7, String(r.share));
  assert.ok(r.farM > 60 && r.farM < 62.5 * Math.SQRT2 + 1);
  assert.equal(outsideHoles(planGrid(holes, { cell: 12.5, radius: 125, pad: 0 }), 0.5, holes).share, 0);
  assert.equal(outsideHoles(g, 1e9, holes), null);
  assert.ok(planSummary(g, 0.5, 1.6, "%").tonnes > 0);
});

test("metal: tonnes, kilograms and grams at three figures", () => {
  assert.deepEqual(metalAmount(2043000, "g"), { v: 2.04, u: "t" });
  assert.deepEqual(metalAmount(912345, "g"), { v: 912, u: "kg" });
  assert.deepEqual(metalAmount(512.3, "g"), { v: 512, u: "g" });
  assert.deepEqual(metalAmount(67730.4, "t"), { v: 67730, u: "t" });
  assert.equal(metalAmount(null, "g"), null);
});

test("pane settings: each tab keeps its own, another project starts from the defaults", () => {
  const kept = new Map(), D = [50, false];
  assert.deepEqual(settingsFor(kept, "a", "b", [10, true], D), D);
  assert.deepEqual(settingsFor(kept, "b", "a", [25, false], D), [10, true]);
  assert.deepEqual(settingsFor(kept, "a", "b", [10, true], D), [25, false]);
  assert.deepEqual(settingsFor(kept, "b", "b", [25, false], D), D); // New or Open in the same tab
  assert.equal(kept.has("b"), false);
  assert.match(src("modules/ViewerModule.jsx"), /usePerProject\(viewerUiStateSeq, store\.activeTabId, \[\[numericCellSize, setNumericCellSize, NUMERIC_CELL_DEFAULT\]/);
});

test("the Save dialog's name: free of the other tabs' files", () => {
  assert.equal(freeProjectName("Untitled project", [null, "C:\\work\\Other.geostrix.json"]), "Untitled project.geostrix.json");
  assert.equal(freeProjectName("Untitled project", ["C:\\work\\untitled project.geostrix.json"]), "Untitled project (2).geostrix.json");
  assert.equal(freeProjectName("A", ["/x/A.geostrix.json", "/y/A (2).geostrix.json"]), "A (3).geostrix.json");
  assert.match(src("lib/store.jsx"), /suggestedName: freeProjectName\(/);
});

test("a withheld volume is given nowhere else: the tooltip, the exported file, the two lists of solids; under the limit the pane says it depends on the radius", () => {
  const shell = (wall, closure = "artificial") => ({ closure, params: { wallShare: wall } }), vol = { watertight: true, volumeM3: 8.9e6 };
  assert.deepEqual([0.204, 0.19].map((w) => { const r = shellResult(shell(w), vol); return [r.volumeM3, r.partly]; }), [[null, false], [8.9e6, true]]);
  assert.equal(shellResult(shell(0, "natural"), vol).partly, false);
  assert.equal(shellResult({ closure: "artificial", params: {} }, vol).partly, true, "an envelope's shell keeps no wall share");
  assert.match(src("modules/viewer/panes/GradeShellPane.jsx"), /res\.partly && <div[^>]*>\{tr\("Partly closed at the search radius: the volume depends on it\."\)\}/);
  assert.ok(src("modules/viewer/modellingRuns.js").includes('${volumeWithheld({ closure, params }) ? "\\n(no volume: closed at the search radius)"'));
  assert.ok(src("modules/viewer/modellingRuns.js").includes('v9: volumeWithheld({ closure, params }) ? tr(", closed at the search radius: no volume") :'), "the run's own message");
  assert.match(src("modules/viewer/exportSurface.js"), /volumeM3: vol\.watertight && !volumeWithheld\(surf\)[^?]*\? vol\.volumeM3 : null/);
  const mesh = { geometry: { attributes: { position: { array: new Float32Array(9), version: 0 } }, index: { array: Uint32Array.of(0, 1, 2) } } };
  const [listed] = closedShellsOf([{ id: "s", name: "S", type: "mineralization_envelope", ...shell(0.204) }], { s: mesh }, { x: 0, y: 0, z: 0 });
  assert.equal(volumeWithheld(listed), true, "the lists of solids carry how the shell was closed");
  for (const f of ["components/GradeEstimationModal.jsx", "components/UndrilledZonesPane.jsx"]) assert.match(src(f), /volumeWithheld\((v|s)\) \? \1\.name : tr\("\{name\} — \{v\}"/, f);
});

test("the shell's cells as a block model keep how it was closed, and Grade-tonnage says it", () => {
  const rec = { surfaceId: "s", name: "S", element: "Ni", unit: "%", cutoff: 0.3, boxes: [{ nx: 2, ny: 1, nz: 1, origin: { x: 0, y: 0, z: 0 }, cellSize: { dx: 5, dy: 5, dz: 5 }, idx: [0, 1], value: [0.4, 0.5] }] };
  const of = (closure) => shellBlockModel(rec, { surfaces: [{ id: "s", name: "S", closure }] }).model.params.closedAtSearch;
  assert.equal(of("artificial"), true);
  assert.equal(of("natural"), undefined);
  assert.match(src("components/GradeTonnageModal.jsx"), /model\.params\?\.closedAtSearch && <div[^>]*>\{tr\("Partly closed at the search radius: the volume depends on it\."\)\}/);
});
