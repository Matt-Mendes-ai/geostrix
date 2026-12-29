// TASKS.csv #6031 — collars, surface samples and outcrop structures with degrees under x / y, in a project with no CRS: nothing asked, so 122.56, -31.06 went in as metres. Made-up places.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { degreesState } from "../src/lib/degreeCoords.js";
import { unsetProjectCrs, placeIn } from "../src/lib/adoptCrs.js";

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const none = { epsg: 3156, crsSet: false }, rows = [["122.5", "-31.05"], ["122.51", "-31.06"]].map(([x, y]) => ({ x, y }));
const at = (o) => degreesState({ project: none, rows, mapping: { x: "x", y: "y" }, ...o });

test("no CRS and no mine grid: degrees under x / y are asked about; an answer, a Source CRS or the file's own CRS column settles it", () => {
  assert.equal(at(), "ask");
  assert.equal(at({ metres: true }), null);
  assert.equal(at({ sourceEpsg: "4326" }), "set");
  assert.equal(at({ sourceEpsg: "28351" }), null);
  assert.equal(at({ rows: rows.map((r) => ({ ...r, epsg: "4283" })), perRowEpsgCol: "epsg" }), null);
});
test("a grid in small whole metres, or past 180 / 90, is not asked about", () => {
  assert.equal(at({ rows: [{ x: 0, y: 0 }, { x: 50, y: 25 }, { x: 100, y: 50 }] }), null);
  assert.equal(at({ rows: [{ x: 10.5, y: 20.5 }, { x: 200.5, y: 20.5 }] }), null);
});
test("one rule for every import: none of them leaves the case with no CRS out", () => {
  for (const f of ["components/ImportMappingModal.jsx", "components/SurfaceImportModal.jsx", "components/SurfaceMappingPanel.jsx", "modules/viewer/importPipelineImpl.js", "lib/surveyDegrees.js"]) assert.match(src(f), /degreesState\(\{ project/, f);
  assert.doesNotMatch(src("lib/degreeCoords.js"), /\bunset\b/);
});
test("structures read as degrees give the project the metric CRS of their place, found from the columns chosen (longitude / latitude columns stayed degrees too)", () => {
  assert.match(src("components/SurfaceMappingPanel.jsx"), /unsetProjectCrs\(src, placeIn\(src, out\.rows\)/);
  assert.equal(unsetProjectCrs(4326, placeIn(4326, rows.map((r) => ({ x: Number(r.x), y: Number(r.y) })))), 7851);
});
test("samples and structures past 84 degrees, where no metric CRS is offered, are refused and not kept as metres", () => {
  assert.match(src("modules/GeochemModule.jsx"), /if \(degreesUnplaced\(project, fromEpsg, toEpsg\)\) \{[^\n]*return; \}/);
  assert.match(src("components/SurfaceMappingPanel.jsx"), /if \(degreesUnplaced\(project, src, dst\)\) \{[^\n]*return; \}/);
});
