// TASKS.csv #1973 — Targeting / 3D View / Surface mapping texts match the app: a block model's range is on its card (#5955; it was Targeting > Voxel ranges),
// Slice series covers the drilling (block models only when asked or with no holes), the style button is labelled .qml, and the
// map and structure importers name every format they read
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("#1973 no stale text", () => {
  const ph = read("components/PlannedHoleParts.jsx"), vm = viewerWithSidebar(), sm = read("components/SurfaceMappingPanel.jsx");
  assert.doesNotMatch(ph, /range above \(in \\"Geophysical voxel ranges\\"\)/);
  assert.match(ph, /range in 3D Modelling > Block models/); // #5955
  assert.doesNotMatch(vm, /Cuts the visible voxel model\(s\)\/drilling/);
  assert.match(vm, /Also cover the visible block models\\" is ticked, or when there are no drillholes/);
  assert.doesNotMatch(sm, /Style button/);
  // the import buttons name every format they read (the info pop-ups no longer list them: #3899)
  assert.match(sm, /Formats: GeoPackage, shapefile \(\.zip \/ \.shp\), MapInfo \.tab \/ \.mif, \.gpx, \.geojson, \.kml/);
  assert.match(sm, /Formats: \.csv, \.xlsx, MapInfo \.tab \/ \.mif/);
  assert.match(read("help/pages/surface.js"), /from a CSV, an \.xlsx or a MapInfo point table/); // #5779: the pop-up's text is the "?" page
  for (const p of ["maps", "surface", "targeting"]) assert.doesNotMatch(read(`help/pages/${p}.js`), /Style button|range above \(in/);
});
