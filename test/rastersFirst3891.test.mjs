// TASKS.csv #3891 — 'Rasters & terrain' first in the 3D View's sidebar (above Geometry), moved out of ViewerModule.jsx into
// viewer/RastersTerrainSection.jsx. The order is the order of the JSX (nothing is saved, so nothing to migrate).
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#3891 the section is the layer list's first, once", () => {
  const v = viewerWithSidebar();
  const sec = v.indexOf("<RastersTerrainSection "), geo = v.indexOf('<Group id="holes">'); // #5945: the drillholes' group (it was called Geometry)
  assert.ok(sec > 0 && geo > sec, "Rasters & terrain before Geometry");
  assert.equal(v.split("<RastersTerrainSection ").length, 2, "rendered once");
  assert.ok(geo - sec < 480, "right above it");
  assert.doesNotMatch(v, /tr\("Rasters & terrain"\)/, "the block is no longer in ViewerModule");
  assert.match(v, /\(rasters\.length > 0 \|\| terrain\) && <RastersTerrainSection /);
});

test("#3891 the section: shown only with a raster or a terrain, its heading first (no top margin), the terrain card, the rows and legends", () => {
  const s = read("../src/modules/viewer/RastersTerrainSection.jsx");
  assert.match(s, /if \(!\(rasters\.length > 0 \|\| terrain\)\) return null;/);
  assert.match(s, /<div className="sp-group" data-layer-group="rasters">\{tr\("Rasters & terrain"\)\}<\/div>/);
  const at = (t) => s.indexOf(t);
  assert.ok(at('tr("Rasters & terrain")') < at("<TerrainCard ") && at("<TerrainCard ") < at("rasters.map(") && at("rasters.map(") < at("<RasterLegend "));
  assert.match(s, /const RasterLegend = lazyPart\(\(\) => import\("\.\.\/\.\.\/components\/RasterLegend\.jsx"\)\);/, "the legend stays out of startup");
  assert.match(s, /tr\("Edit drape mode \/ elevation for this raster in the Raster tab"\)/); // #5945: each card's Maps button says it; the line under the list is gone
});
