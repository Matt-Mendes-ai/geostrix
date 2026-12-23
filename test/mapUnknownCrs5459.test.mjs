// TASKS.csv #5459 — a GeoJSON naming a CRS GeoStrix does not know (LOCAL_GRID) came into the map layers as a file with no CRS ("assumed
// EPSG:...") and could land in the wrong place. The map importers stop and name it, as Boundaries do (#4799); a chosen Source CRS still reads it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geojsonImportLayers } from "../src/lib/gpxGeojson.js";
import { lonLatMapLayers } from "../src/lib/lonLatMapFile.js";

const gj = (crs) => JSON.stringify({ type: "FeatureCollection", ...(crs ? { crs: { type: "name", properties: { name: crs } } } : {}), features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[100, 50], [110, 60]] } }] });
const file = (text) => ({ name: "g.geojson", text: async () => text });

test("the reader says which name it does not know", () => {
  assert.equal(geojsonImportLayers(gj("LOCAL_GRID")).crsUnknown, "LOCAL_GRID");
  for (const ok of [null, "urn:ogc:def:crs:EPSG::32610", "urn:ogc:def:crs:OGC:1.3:CRS84"]) assert.equal(geojsonImportLayers(gj(ok)).crsUnknown, null, String(ok));
});

test("the 3D view's map import stops and names it", async () => {
  await assert.rejects(lonLatMapLayers(file(gj("LOCAL_GRID"))), /LOCAL_GRID/);
  assert.equal((await lonLatMapLayers(file(gj(null)))).length, 1);
});

test("Geological Mapping stops unless a Source CRS is chosen", () => {
  const src = readFileSync(new URL("../src/components/SurfaceMappingPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /if \(layers\.crsUnknown && !mapSourceEpsg\) throw unknownCrsError\(layers\.crsUnknown\);/);
});
