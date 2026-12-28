// TASKS.csv #1434 — stale cross-tab text in Geophysics: an 'Also planned' .grd reader that shipped in v0.1.99, a voxel note pointing at a
// section that isn't there, and an empty state whose 'Import CSV…' opened the point-survey importer on the DC / IP pane.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944

const g = geophysicsSource();

test("no planned .grd reader; the voxel note names the import that exists", () => {
  assert.ok(!g.includes("Surfer 6 / 7 binary grids (.grd) — read as a raster drape"));
  assert.ok(!g.includes('tr("Also planned:")'));
  assert.match(g, /\(\.geosoft_voxel\) is not read: export it from Oasis montaj as a CSV\./);
});

test("the empty state matches the pane: no point importer on DC / IP", () => {
  assert.match(g, /actionLabel=\{geoPane === "dcip" \? null : geoPane === "points" \? tr\("Import CSV…"\) : tr\("Import a point survey \(CSV\)…"\)\}/);
  assert.match(g, /onAction=\{geoPane === "dcip" \? null : /);
  assert.match(g, /\{geoPane === "dcip" && <div [^>]*>\{tr\("A DC \/ IP line comes in through/);
});

test("the 3D View's terrain hint already names Maps > Terrain", () => {
  const v = readFileSync(new URL("../src/modules/viewer/SurfacePlacementNotices.jsx", import.meta.url), "utf8"); // moved out of ViewerModule: #2485
  assert.ok(!v.includes("(Geophysics tab) and they are placed on it"));
  assert.ok(v.includes("Load a terrain (Maps > Terrain) to place {n} surface sample(s) on the ground") /* #3899: the action first */);
});
