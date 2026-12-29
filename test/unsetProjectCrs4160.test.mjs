// TASKS.csv #4160 (from #4151's live check) — while the project's CRS is not chosen (crsSet false), project.epsg holds the placeholder EPSG:3156,
// and the start dialog's place picker reprojected the terrain into it (the project stayed 'CRS not set') instead of taking the code typed. The
// same reading of the placeholder as the project's CRS was in the import paths (the WA-gold class, #2287): an unset project now takes a file's
// declared CRS without a question (#615), or the metric CRS of a latitude / longitude file's place, and otherwise keeps the file's coordinates.
// Synthetic files and places only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { writeArrayBuffer } from "geotiff";
import { unsetProjectCrs, askAdoptCrs, projectEpsgChooser } from "../src/lib/adoptCrs.js";
import { parseDEMFiles } from "../src/lib/raster.js";
import { isGeographicCrs, installEpsgRegistry } from "../src/lib/reproject.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
installEpsgRegistry(JSON.parse(read("../src/lib/epsgRegistry.json"))); // 22709 is a registry code

test("#4160: an unset project takes the declared CRS, or the metric CRS of a place in degrees; nothing else", () => {
  assert.equal(unsetProjectCrs(32610), 32610);
  assert.equal(unsetProjectCrs("22709"), 22709);
  assert.equal(unsetProjectCrs(4326), null, "degrees with no place: nothing");
  const wa = unsetProjectCrs(4326, { lon: 121.5, lat: -30.7 });
  assert.ok(wa && wa !== 3156 && !isGeographicCrs(wa), `a metric CRS in Western Australia: ${wa}`);
  assert.equal(unsetProjectCrs(null), null);
  assert.equal(unsetProjectCrs(999999), null, "a code GeoStrix doesn't know");
});

test("#4160: askAdoptCrs and the chooser ask nothing of an unset project, and never answer with the placeholder", async () => {
  const asked = [];
  const confirm = (m) => { asked.push(m); return true; };
  assert.equal(await askAdoptCrs({ isEmpty: false, currentEpsg: 3156, declaredEpsg: 32610, fileName: "a.tif", crsUnset: true }, confirm), 32610, "not empty either: still taken (#615)");
  assert.equal(await askAdoptCrs({ isEmpty: true, currentEpsg: 3156, declaredEpsg: 32610, fileName: "a.tif", crsUnset: true, crsSet: true }, confirm), null, "a chosen CRS wins");
  assert.equal(asked.length, 0, "no 'its CRS is NAD83(CSRS) / UTM zone 9N' question");
  let set = null;
  const f = projectEpsgChooser({ isEmpty: false, setEpsg: (c) => { set = c; }, fileName: "a.tif", crsUnset: true }, confirm);
  assert.equal(await f(32610, null), 32610); assert.equal(set, 32610);
  set = null;
  assert.equal(await f(4326, null, [121.2, -31, 121.8, -30.4]), unsetProjectCrs(4326, { lon: 121.5, lat: -30.7 }), "a box in degrees: its place");
  assert.equal(await f(4326, null, [400000, 6600000, 410000, 6610000]), null, "tagged degrees, numbers in metres: nothing (#2678)");
  assert.equal(asked.length, 0);
});

test("#4160: a tagged terrain read into an unset project takes its CRS and keeps its numbers (it went into the placeholder)", async () => {
  const N = 21, v = new Float32Array(N * N).map((_, i) => 400 + i);
  const buf = writeArrayBuffer(v, { width: N, height: N, ModelPixelScale: [50, 50, 0], ModelTiepoint: [0, 0, 0, 499975, 5500025, 0], GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: 32610 });
  const file = { name: "ground.tif", arrayBuffer: async () => buf };
  let set = null;
  const t = await parseDEMFiles([file], null, null, { gridMax: 21, chooseProjectEpsg: projectEpsgChooser({ isEmpty: false, setEpsg: (c) => { set = c; }, fileName: "ground.tif", crsUnset: true }) });
  assert.equal(set, 32610);
  assert.equal(t.reprojectedTo, null, "not reprojected");
  assert.deepEqual(t.bbox, [500000, 5499000, 501000, 5500000]);
});

test("#4160: the start dialog and the import paths read the project's CRS through crsSet", () => {
  const sd = read("../src/components/StartDialogs.jsx");
  assert.match(sd, /const epsg = projectTargetEpsg\(project\);/, "the place picker adopts the typed code; 'make one for me' says the project has no CRS");
  assert.match(sd, /projectEpsgChooser\(\{ isEmpty: projectIsEmpty, setEpsg, fileName: tifs\[0\]\.name, live: job\.isLive, crsUnset: project\?\.crsSet === false \}\)/);
  const g = read("../src/modules/GeophysicsModule.jsx");
  assert.equal((g.match(/crsUnset: project\?\.crsSet === false/g) || []).length, 5, "raster, terrain, lidar and the two .xyz imports");
  assert.match(g, /parseDEMFiles\(files, tie \? null : projectTargetEpsg\(project\)/, "Maps > Terrain");
  assert.match(g, /let toEpsg = projectTargetEpsg\(project\);\n\s+if \(!mineSrc && !toEpsg && srcEpsg && project\?\.crsSet === false\)/, "a point-survey CSV");
  assert.match(g, /let ptsTo = projectTargetEpsg\(project\);/, "terrain from points in degrees");
  assert.match(g, /const targetEpsg = adopted \|\| projectTargetEpsg\(project\);/);
  assert.match(g, /let target = projectTargetEpsg\(project\) \/\* #4160 \*\//);
  assert.match(g, /const target = await boundaryTarget\(\{ project, batch, points: features[^\n]*\n[^\n]*kmlToProjectPolylines\(features, target,/, "KML boundaries");
  assert.match(g, /const target = await boundaryTarget\(\{ project, batch, src: [^\n]*\n[^\n]*layersToBoundaryPolylines\(layers, target,/, "GPX / GeoJSON boundaries");
  assert.match(read("../src/modules/RasterModule.jsx"), /crsUnset: project\?\.crsSet === false/);
  assert.match(read("../src/modules/GeochemModule.jsx"), /let toEpsg = projectTargetEpsg\(project\) \? Number\(project\.epsg\) : null;/, "surface samples");
  const sm = read("../src/components/SurfaceMappingPanel.jsx");
  assert.match(sm, /let dst = Number\(projectTargetEpsg\(project\)\) \|\| askedEpsg/, "structures");
  assert.equal((sm.match(/sourceEpsg: projectTargetEpsg\(project\) \? String\(project\.epsg\) : ""/g) || []).length, 3, "the structures' Source CRS default");
  assert.match(read("../src/modules/viewer/importPipelineImpl.js"), /if \(!d \|\| !live\.setEpsg\) \{ const t = projectTargetEpsg\(live\.project\); return t == null \? null : Number\(t\); \}/);
});
