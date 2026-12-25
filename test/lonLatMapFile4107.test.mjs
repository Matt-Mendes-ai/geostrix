// TASKS.csv #4107 — the 3D view's import dialog offered "Add to Map layers" for a KML and then said "couldn't read — no rows found": its pipeline
// read only shapefiles, GeoPackages and zips there. A KML / KMZ / GPX / GeoJSON now goes through the readers the Geological Mapping importer
// uses; synthetic files only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { lonLatMapLayers, LONLAT_MAP_FILE, lonLatSourceName } from "../src/lib/lonLatMapFile.js";

const KML = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<Placemark><name>contact</name><LineString><coordinates>-136.31,66.31,0 -136.27,66.33,0 -136.21,66.34,0</coordinates></LineString></Placemark>
<Placemark><name>unit</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-136.30,66.31,0 -136.22,66.31,0 -136.22,66.34,0 -136.30,66.34,0 -136.30,66.31,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
<Placemark><name>chip</name><Point><coordinates>-136.26,66.325,0</coordinates></Point></Placemark></Document></kml>`;
const GJ = JSON.stringify({ type: "FeatureCollection", features: [
  { type: "Feature", properties: { name: "a line" }, geometry: { type: "LineString", coordinates: [[-136.30, 66.30], [-136.25, 66.33], [-136.20, 66.32]] } },
  { type: "Feature", properties: { name: "a point" }, geometry: { type: "Point", coordinates: [-136.25, 66.32] } }] });
const GPX = `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="66.32" lon="-136.25"><name>w1</name></wpt><wpt lat="66.33" lon="-136.24"><name>w2</name></wpt></gpx>`;
const file = (name, text) => new File([text], name);

test("a KML gives one map layer per geometry kind, in degrees, each marked with the CRS the file declares", async () => {
  const layers = await lonLatMapLayers(file("t.kml", KML));
  assert.deepEqual(layers.map((l) => l.geomType).sort(), ["point", "polygon", "polyline"]);
  for (const l of layers) { assert.equal(l.declaredEpsg, 4326); assert.ok(l.features.length >= 1); }
  const [lon, lat] = layers.find((l) => l.geomType === "polyline").features[0].parts[0][0];
  assert.ok(Math.abs(lon + 136.31) < 1e-9 && Math.abs(lat - 66.31) < 1e-9, "the vertices are longitude, latitude");
});

test("GeoJSON and GPX go the same way (the dialog's button is offered for all of them)", async () => {
  const g = await lonLatMapLayers(file("t.geojson", GJ));
  assert.deepEqual(g.map((l) => l.geomType).sort(), ["point", "polyline"]);
  assert.ok(g.every((l) => l.declaredEpsg === 4326));
  const p = await lonLatMapLayers(file("t.gpx", GPX));
  assert.equal(p.length, 1); assert.equal(p[0].features.length, 2); assert.equal(p[0].declaredEpsg, 4326);
  assert.equal(p[0].name, null, "one layer: named from the file by the builder, as in the Geology map importer");
});

test("a file with nothing drawable gives no layers (the caller says so), not a throw", async () => {
  assert.deepEqual(await lonLatMapLayers(file("e.geojson", JSON.stringify({ type: "FeatureCollection", features: [] }))), []);
});

test("the file-name helpers", () => {
  for (const n of ["a.kml", "A.KMZ", "b.gpx", "c.geojson", "d.json"]) assert.ok(LONLAT_MAP_FILE.test(n), n);
  assert.ok(!LONLAT_MAP_FILE.test("x.shp") && !LONLAT_MAP_FILE.test("x.csv"));
  assert.equal(lonLatSourceName("walk.GPX"), "walk");
  assert.equal(lonLatSourceName("claims.shp"), "claims");
});

test("the pipeline's importAsMapLayer reaches it, and sendToMapLayers takes the file's own CRS where a shapefile has a .prj", () => {
  const pipe = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(pipe, /if \(LONLAT_MAP_FILE\.test\(file\.name\)\) \{ addLonLatFile\(file\); return; \}/);
  assert.match(pipe, /const addLonLatFile = async \(file, batched = false\) => \{\r?\n\s+try \{\r?\n\s+const gone = startBatch\(\);[^\n]*\n\s+const layers = await lonLatMapLayers\(file\);[\s\S]*?for \(const l of layers\) \{ if \(gone\(batched\) \|\| await sendToMapLayers\(file, l\) === false\) return false; \}/);
  assert.doesNotMatch(pipe, /tr\("no points, lines or polygons in this file"\)/, "no new words in the notices (the word ceiling, #3899): the existing 'no usable line / polygon features' notice is reused");
  assert.match(pipe, /const declared = parsed\.declaredEpsg \?\? guessEpsgFromPrjWkt\(parsed\.prjWkt\);/);
  assert.match(pipe, /buildLayer\(\{ \.\.\.parsed, epsg: declared \}/);
});

// TASKS.csv #4127 — a .gpx / .geojson dropped on the 3D View went to "Not imported from this drop"; it goes to Map layers like a KML
test("a dropped .gpx / .geojson is read as map layers and counted as handled (not skipped, no refusal notice)", () => {
  const pipe = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(pipe, /const lonLatFiles = grouped\.files\.filter\(\(f\) => DROP_LONLAT\.test\(f\.name\)\);/);
  assert.match(fs.readFileSync(new URL("../src/lib/dropFormats.js", import.meta.url), "utf8"), /DROP_LONLAT = \/\\\.\(gpx\|geojson\)\$\/i;/, "a .json is not taken for GeoJSON"); // #5652
  assert.match(pipe, /for \(const f of lonLatFiles\) \{ if \(gone\(\)\) return; if \(await addLonLatFile\(f, true\) !== false\) gone\.took\?\.\(\); if \(gone\(\)\) return; \}/);
  assert.match(pipe, /- lonLatFiles\.length \/\* #4127 \*\//, "not counted among the skipped");
  assert.match(pipe, /lonLatFiles\.includes\(f\)/, "not named as unrecognized");
  assert.match(pipe, /!omfFiles\.length && !lonLatFiles\.length\) setNotices/, "no 'Not imported' notice for a drop that was read");
});
