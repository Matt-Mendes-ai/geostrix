// TASKS.csv #1235 collars in degrees; #1270 every field in SQL; #1178 significant figures; #1183 the table keeps its rows; #1233 the structure table
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { lonLatForCollars } from "../src/lib/projectCrs.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("#1235 longitude and latitude map to a collar file's X and Y, in WGS 84", () => {
  const rows = [{ Longitude: "-121.49", Latitude: "52.23" }, { Longitude: "-121.50", Latitude: "52.24" }];
  const r = lonLatForCollars("collars", { hole_id: "Hole" }, ["Hole", "Longitude", "Latitude"], rows);
  assert.equal(r.mapping.x, "Longitude");
  assert.equal(r.mapping.y, "Latitude");
  assert.equal(r.mapping.hole_id, "Hole");
  assert.equal(r.sourceEpsg, "4326");
});

test("#1235 nothing changes when X and Y matched, for other tables, or for values that are not degrees", () => {
  const rows = [{ Longitude: "-121.49", Latitude: "52.23" }];
  assert.equal(lonLatForCollars("collars", { x: "E" }, ["E", "Longitude", "Latitude"], rows), null);
  assert.equal(lonLatForCollars("survey", {}, ["Longitude", "Latitude"], rows), null);
  assert.equal(lonLatForCollars("collars", {}, ["Longitude", "Latitude"], [{ Longitude: "615006.5", Latitude: "5789576.4" }]), null);
});

test("#1270 the SQL snapshot has every stored field of a layer", () => {
  const s = read("src/lib/sqlTables.js"); // #1516 — the table builders moved
  assert.match(s, /extraCols\.forEach\(\(e\) => cols\.push/); // #5193 — one column per field in any case (fieldColumns); sqlFieldCase5193 tests the rows
  assert.match(s, /extraCols\.forEach\(\(e\) => \{ const v = fieldValue\(r, keysOf\(e\), skip\)/);
});

test("#1178 #1183 #1233 readouts and tables", () => {
  const g = geophysicsSource();
  assert.match(g, /<VoxelRangeRow compact bins=\{bins\} model=\{model\} onUpdate=\{onUpdate\} onShell=\{onShell\}( others=\{others\})? \/>/); // others: #1808 // TASKS.csv #1780 — the one-sided cutoff slider became the Min / Max range row (typed values, three significant figures in VoxelRangeNumber)
  assert.match(g, /min: sigFigs\(model\.min\)/);
  assert.match(read("src/components/BestIntercepts.jsx"), /minHeight: 180, flex: "1 1 auto"/);
  assert.match(read("src/lib/inspectorColumns.js"), /key: "dip", label: "Dip"[^\n]*key: "azimuth"[^\n]*key: "alpha"[^\n]*key: "beta"/); // #1402 — the columns moved to a helper
});
