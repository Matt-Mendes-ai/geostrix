// TASKS.csv #4799 (Codex audit 19, GS-161) — a GeoJSON whose old-style "crs" member names a CRS GeoStrix cannot resolve (LOCAL_GRID) was
// converted for Boundaries as if it were WGS 84 longitude / latitude (layersToBoundaryPolylines: l.epsg || 4326). The name is now kept
// (crsUnknown); the boundary converter never reads such a layer as degrees, and the Boundaries import uses the pane's Source CRS or stops,
// naming it. Missing CRS, an EPSG code, projected numbers with no CRS and plain longitude / latitude are as before. Made-up coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseGeoJSON, layersToBoundaryPolylines } from "../src/lib/gpxGeojson.js";

const line = (coords, crs) => ({ type: "FeatureCollection", ...(crs ? { crs: { type: "name", properties: { name: crs } } } : {}), features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } }] });
const local = line([[500000, 5100000], [500100, 5100050]], "LOCAL_GRID");

test("an unresolved CRS name is kept, not taken as WGS 84", () => {
  const r = parseGeoJSON(local);
  assert.equal(r.epsg, null);
  assert.equal(r.crsUnknown, "LOCAL_GRID");
  assert.equal(r.layers[0].crsUnknown, "LOCAL_GRID");
  assert.equal(r.notDegrees, false);
});

test("as before: an EPSG name, CRS84, no crs member in degrees, and projected numbers with no crs member", () => {
  const e = parseGeoJSON(line([[500000, 5100000], [500100, 5100050]], "urn:ogc:def:crs:EPSG::32609"));
  assert.equal(e.epsg, 32609); assert.equal(e.crsUnknown, null);
  const c = parseGeoJSON(line([[-128.5, 54.1], [-128.4, 54.2]], "urn:ogc:def:crs:OGC:1.3:CRS84"));
  assert.equal(c.epsg, 4326); assert.equal(c.crsUnknown, null);
  const d = parseGeoJSON(line([[-128.5, 54.1], [-128.4, 54.2]]));
  assert.equal(d.epsg, 4326); assert.equal(d.crsUnknown, null);
  const p = parseGeoJSON(line([[500000, 5100000], [500100, 5100050]]));
  assert.equal(p.notDegrees, true); assert.equal(p.crsUnknown, null);
});

test("the boundary converter never reprojects such a layer from 4326: its points fail instead", () => {
  const calls = [];
  const reproject = (x, y, from, to) => { calls.push(from); return { x: x + 1, y: y + 1, to }; };
  const r = layersToBoundaryPolylines(parseGeoJSON(local).layers, 32609, reproject);
  assert.deepEqual(calls, [], "no transform from WGS 84");
  assert.equal(r.polylines.length, 0);
  assert.equal(r.failed, 2);
  const tie = layersToBoundaryPolylines(parseGeoJSON(local).layers, null, reproject, (x, y, from) => { calls.push(from); return { x, y }; });
  assert.deepEqual(calls, [], "nor through a local grid's tie as degrees");
  assert.equal(tie.failed, 2);
  const asNumbers = layersToBoundaryPolylines(parseGeoJSON(local).layers.map((l) => ({ ...l, notDegrees: true })), 32609, reproject);
  assert.deepEqual(asNumbers.polylines, [[{ x: 500000, y: 5100000 }, { x: 500100, y: 5100050 }]], "taken as its numbers, for the Source CRS to place");
});

test("wired: the Boundaries import uses the pane's Source CRS for such a file, or stops naming it", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(g, /const placedEarly = gj\?\.crsUnknown \? await plainSourceTransform\(batch\) : null;/);
  assert.match(g, /if \(gj\?\.crsUnknown && !placedEarly\) throw new Error\(tr\("Unknown CRS \\"\{name\}\\": set the Source CRS\.", \{ name: gj\.crsUnknown \}\)\);/);
  assert.match(g, /if \(gj\?\.notDegrees \|\| gj\?\.crsUnknown\) \{\n\s+const placed = placedEarly \|\| await plainSourceTransform\(batch\);/);
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const loc = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"));
    assert.ok(loc["Unknown CRS \"{name}\": set the Source CRS."], lang);
  }
});
