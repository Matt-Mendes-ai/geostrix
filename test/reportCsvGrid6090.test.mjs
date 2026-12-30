// TASKS.csv #6090 — the project report's CSV names a coordinate system only when somebody chose one: project.epsg is the placeholder (3156) until crsSet.
import test from "node:test";
import assert from "node:assert/strict";
import { projectReportRows } from "../src/lib/analysisExports.js";
import { toExportCsv } from "../src/lib/tabular.js";
import { FIELDS } from "../src/lib/projectFields.js";

const field = FIELDS.find((f) => f.key === "project");
const collars = [{ hole_id: "CHECK01", x: 100, y: 200, z: 30, azimuth: 0, dip: 90, length: 20 }];
const report = { totalMetres: 20, layerCounts: [], assayStats: [], surfaceStats: [], mediumCounts: {}, qaqcExcluded: 0 };
const rowsOf = (project, holes = collars) => projectReportRows({ project, collars: holes, survey: [], surfaceSampleCount: 0, report, generated: "2026-12-30 09:00:00" });
const block = (project, holes) => { const r = rowsOf(project, holes); return r.slice(0, r.findIndex((x) => !x.length)); };
const said = (project, holes) => Object.fromEntries(block(project, holes).filter((r) => r.length === 2));
// a usable tie: 0,0 on the grid at 458000, 6562000 in EPSG:28351
const tie = { epsg: 28351, mode: "origin", a: 1, b: 0, tx: 458000, ty: 6562000, scale: 1, rotationDeg: 0 };

test("a new project: no EPSG, and the file says that none is set", () => {
  const s = said(field.empty());
  assert.equal(s.EPSG, "");
  assert.equal(s["Coordinate system"], "not set");
  const csv = toExportCsv(rowsOf(field.empty()));
  assert.doesNotMatch(csv, /3156/);
  assert.match(csv, /CHECK01,100,200,30/, "the coordinates are the project's own numbers");
});

test("the placeholder can be another number: the flag decides, not the number", () => {
  const s = said({ name: "P", epsg: 32609, crsSet: false });
  assert.equal(s.EPSG, "");
  assert.equal(s["Coordinate system"], "not set");
  assert.equal(said({ name: "P", epsg: 32609, crsSet: true }).EPSG, 32609);
});

test("a local grid: its name, and no EPSG", () => {
  const s = said({ ...field.empty(), localGrid: { name: "Lode grid" } });
  assert.equal(s.EPSG, "");
  assert.equal(s["Coordinate system"], "local grid: Lode grid");
  assert.equal("Grid tied to" in s, false);
  assert.equal(said({ ...field.empty(), localGrid: {} })["Coordinate system"], "local grid");
});

test("a local grid named only in the collars, as the Layout page names it", () => {
  assert.equal(said(field.empty(), [{ ...collars[0], attrs: { GRIDNAME: "Mine 1" } }])["Coordinate system"], "local grid: Mine 1");
});

test("a tied grid: the system it is tied to is on its own row, never as the project's EPSG", () => {
  const s = said({ ...field.empty(), localGrid: { name: "Lode grid", tie } });
  assert.equal(s.EPSG, "");
  assert.equal(s["Coordinate system"], "local grid: Lode grid");
  assert.equal(s["Grid tied to"], "EPSG:28351");
  // a tie that cannot be used places nothing: not named
  assert.equal("Grid tied to" in said({ ...field.empty(), localGrid: { name: "Lode grid", tie: { ...tie, a: 0, b: 0 } } }), false);
});

test("a chosen EPSG is written as before, the real 3156 too", () => {
  for (const epsg of [28355, 3156]) assert.deepEqual(block({ name: "P", epsg, crsSet: true }).slice(1, 4), [["Name", "P"], ["EPSG", epsg], ["Generated", "2026-12-30 09:00:00"]]);
  // a file from before the flag existed, as it is read
  assert.equal(said(field.load({ project: { name: "Old", epsg: 28355 } }, "Old")).EPSG, 28355);
  assert.equal(said(field.load({ project: { name: "Old", epsg: 3156 } }, "Old")).EPSG, "");
});
