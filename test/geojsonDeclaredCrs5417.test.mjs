// TASKS.csv #5417 (Codex review 2, A2-011 / A2-012) — a GeoJSON boundary naming its CRS, in a project whose CRS was never chosen, left the project
// with no CRS and its note said it was reprojected; and a versioned EPSG name gave the version as the code. Synthetic squares only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseGeoJSON, epsgOfCrsName, layersToBoundaryPolylines } from "../src/lib/gpxGeojson.js";
import { boundaryTarget, boundaryCrsTransform } from "../src/lib/boundaryImport.js";
import { reprojectXY, installEpsgRegistry } from "../src/lib/reproject.js";
import { metresPerUnit } from "../src/lib/metreUnits.js";
import { geojsonImportLayers } from "../src/lib/gpxGeojson.js";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8"))); // the app loads it on demand
const sq = (x, y, d) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]];
const file = (ring, crs) => JSON.stringify({ type: "FeatureCollection", ...(crs ? { crs: { type: "name", properties: { name: crs } } } : {}), features: [{ type: "Feature", properties: { name: "SYNTH" }, geometry: { type: "Polygon", coordinates: [ring] } }] });
// what the Boundaries import does with one file (GeophysicsModule shapeFileToPolylines)
async function bring(text, project, batch = {}) {
  const gj = parseGeoJSON(text), src = gj.epsg || 4326; let set = null;
  const target = await boundaryTarget({ project, batch, src: gj.notDegrees ? null : src, points: gj.layers[0].features[0].parts[0].map(([x, y]) => ({ x, y })), fileName: "a.geojson", setEpsg: (e) => { set = e; } });
  const { polylines, failed } = layersToBoundaryPolylines(gj.layers, target, reprojectXY);
  return { set, target, failed, p: polylines[0]?.[0], note: (await boundaryCrsTransform({ src, dst: target })).note };
}
const NEW = { epsg: 3156, crsSet: false }; // the placeholder code of a project whose CRS was never chosen

test("the EPSG code in every usual spelling of a CRS name, never the version", () => {
  for (const n of ["EPSG:32610", "epsg:32610", "EPSG::32610", "urn:ogc:def:crs:EPSG::32610", "urn:ogc:def:crs:EPSG:6.6:32610", "urn:ogc:def:crs:EPSG:9.8.15:32610", "EPSG:0:32610", "http://www.opengis.net/def/crs/EPSG/0/32610", "https://www.opengis.net/def/crs/EPSG/9.9.1/32610", "http://www.opengis.net/gml/srs/epsg.xml#32610", "urn:ogc:def:crs,crs:EPSG::32610,crs:EPSG::5703"]) assert.equal(epsgOfCrsName(n), 32610, n);
  for (const n of ["", null, "LOCAL_GRID", "urn:ogc:def:crs:OGC:1.3:CRS84", "EPSG:", "EPSG:6.6"]) assert.equal(epsgOfCrsName(n), null, String(n));
});

test("a versioned name is read as its code on both routes, not as degrees", () => {
  const t = file(sq(500000, 5500000, 1000), "urn:ogc:def:crs:EPSG:6.6:32610");
  assert.equal(parseGeoJSON(t).epsg, 32610); assert.equal(parseGeoJSON(t).crsUnknown, null);
  assert.equal(geojsonImportLayers(t)[0].epsg, 32610, "the map layer route");
});

test("a new project takes the CRS the file names, and the note says so", async () => {
  const r = await bring(file(sq(500000, 5500000, 1000), "EPSG:32610"), NEW);
  assert.equal(r.set, 32610); assert.deepEqual(r.p, { x: 500000, y: 5500000 });
  assert.equal(r.note, "in WGS 84 / UTM zone 10N (EPSG:32610), the project's coordinate system");
});

test("a second file in another CRS lines up: after the project was given its CRS, and within the same import", async () => {
  const ll = reprojectXY(500000, 5500000, 32610, 4326), z9 = reprojectXY(500000, 5500000, 32610, 32609);
  for (const [text, tol] of [[file(sq(ll.x, ll.y, 0.01)), 0.01], [file(sq(z9.x, z9.y, 1000), "EPSG:32609"), 0.01]]) {
    for (const [project, batch] of [[{ epsg: 32610, crsSet: true }, {}], [NEW, { epsg: 32610 }]]) {
      const r = await bring(text, project, batch);
      assert.equal(r.set, null, "the project keeps its CRS");
      assert.ok(Math.hypot(r.p.x - 500000, r.p.y - 5500000) < tol, JSON.stringify(r.p));
      assert.match(r.note, /was reprojected to the project's WGS 84 \/ UTM zone 10N/);
    }
  }
  const batch = {}; await bring(file(sq(500000, 5500000, 1000), "EPSG:32610"), NEW, batch); assert.equal(batch.epsg, 32610, "the first file tells the second");
});

test("degrees go to the metric CRS of their place, feet to metres (#5334), a chosen CRS and a local grid are kept", async () => {
  const d = await bring(file(sq(-123, 49.6, 0.01), "EPSG:4269"), NEW);
  assert.ok(d.set && d.set !== 4269 && d.p.x > 1000, "NAD83 degrees are not the project's CRS");
  const f = await bring(file(sq(1300000, 300000, 1000), "EPSG:2285"), NEW); // Washington North, US survey feet
  assert.ok(f.set && f.set !== 2285 && metresPerUnit(f.set) === 1, "feet converted");
  const kept = await bring(file(sq(500000, 5500000, 1000), "EPSG:32610"), { epsg: 3156, crsSet: true });
  assert.equal(kept.set, null); assert.ok(Math.abs(kept.p.x - 500000) > 1000);
  const grid = await bring(file(sq(500000, 5500000, 1000), "EPSG:32610"), { ...NEW, localGrid: true });
  assert.equal(grid.set, null); assert.deepEqual(grid.p, { x: 500000, y: 5500000 }); assert.match(grid.note, /kept as they are/);
});

test("a file with no CRS and not in degrees gives the project none", async () => {
  const r = await bring(file(sq(500000, 5500000, 1000)), NEW);
  assert.equal(r.set, null); assert.equal(r.target, null);
});
