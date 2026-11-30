// TASKS.csv #4236 (Kendal review) — with no terrain a box clicked round a rock sample missed it by 87 m: the samples are drawn at their own elevations (813-835 m)
// while the ground a click lands on and the map is drawn on was the surface through the collars (555 m), and a click on a sample symbol took its own elevation.
// Synthetic points only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { mapGroundRows, MAP_GROUND_SAMPLES_MAX } from "../src/lib/mapGround.js";
import { collarGround } from "../src/lib/collarGround.js";
import { groundToolPoint, groundCollarsFor, worldPointOnGround } from "../src/modules/viewer/worldPoint.js";
import { symbolObjectOf } from "../src/modules/viewer/pickGround.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const collars = [{ hole_id: "A", x: 0, y: 0, z: 555 }, { hole_id: "B", x: 400, y: 0, z: 555 }, { hole_id: "C", x: 0, y: 400, z: 555 }];
const samples = [{ x: 700, y: 700, z: 820 }, { x: 750, y: 700, z: 822 }, { x: 700, y: 750, z: 818 }, { x: 750, y: 750, z: 825 }, { x: 725, y: 725, z: null }];

test("the samples that carry an elevation join the collars in the ground, so it passes through them", () => {
  const rows = mapGroundRows(collars, samples, null);
  assert.equal(rows.length, 3 + 4, "the sample with no elevation adds nothing");
  assert.ok(Math.abs(collarGround(collars)(725, 725) - 555) < 1e-9, "the collars alone: 555 under the samples");
  const z = collarGround(rows)(725, 725);
  assert.ok(z > 815 && z < 826, `through the samples: ${z}`);
  assert.equal(mapGroundRows(collars, samples, null), rows, "one array for every caller of the same arrays (the caches key on it)");
});

test("nothing changes with a terrain, with no sample elevation, or on a project drilled from underground", () => {
  assert.equal(mapGroundRows(collars, samples, { id: "t" }), collars);
  assert.equal(mapGroundRows(collars, [{ x: 1, y: 1, z: null }], null), collars);
  assert.equal(mapGroundRows(collars, [], null), collars);
  const up = [{ hole_id: "U1", x: 0, y: 0, z: 100, dip: -60 }, { hole_id: "U2", x: 50, y: 0, z: 100, dip: -60 }, { hole_id: "U3", x: 0, y: 50, z: 100, dip: -60 }];
  assert.equal(mapGroundRows(up, samples, null), up, "upward holes: the map lies flat, no sample ground");
});

test("a big sample set is thinned evenly", () => {
  const many = Array.from({ length: 7000 }, (_, i) => ({ x: i, y: i % 50, z: 800 + (i % 7) }));
  const rows = mapGroundRows(collars, many, null);
  assert.ok(rows.length - 3 <= MAP_GROUND_SAMPLES_MAX && rows.length - 3 > MAP_GROUND_SAMPLES_MAX / 2);
});

test("a ground tool's click on a sample or outcrop symbol goes on to the ground, with or without a terrain", () => {
  const origin = { x: 0, y: 0, z: 0 };
  const ray = new THREE.Ray(new THREE.Vector3(725, 1500, -725), new THREE.Vector3(0, -1, 0)); // straight down at 725 E / 725 N
  const root = { name: "root", parent: null };
  const symbol = { name: "sample", userData: {}, material: { visible: true }, visible: true, parent: { name: "surface_samples", parent: root, visible: true } };
  const struct = { name: "disc", userData: {}, material: { visible: true }, visible: true, parent: { name: "surfaceStructures", parent: root, visible: true } };
  const terrainHit = { name: "terrain", userData: {}, material: { visible: true }, visible: true, parent: { name: "terrain", parent: root, visible: true } };
  assert.ok(symbolObjectOf(symbol) && symbolObjectOf(struct) && !symbolObjectOf(terrainHit));
  const hits = [{ object: symbol, point: new THREE.Vector3(725, 820, -725), distance: 680 }];
  assert.equal(worldPointOnGround(ray, hits, origin, null).z, 820, "Pick on view / the status bar still read the symbol");
  const g = groundCollarsFor(null, mapGroundRows(collars, samples, null));
  const tool = groundToolPoint(ray, hits, origin, g);
  assert.ok(tool.onCollarSurface && tool.z > 815 && tool.z < 826 && !tool.on, JSON.stringify(tool)); // the ground under the cursor, on the surface through the samples
  const t2 = groundToolPoint(ray, [{ object: struct, point: new THREE.Vector3(725, 820, -725), distance: 680 }, { object: terrainHit, point: new THREE.Vector3(725, 700, -725), distance: 800 }], origin, null);
  assert.equal(t2.z, 700, "with a terrain the ray goes through the symbol to the terrain");
});

test("wiring: the click ground, the drawn map layers, the lines and the unit polygons read the same rows", () => {
  const v = src("modules/ViewerModule.jsx");
  assert.match(v, /groundCollarsRef\.current = groundCollarsFor\(terrain, mapGround\);/);
  assert.match(v, /collars: mapGround \/\* #2768; #4236 \*\/ \}\)/);
  assert.match(src("components/InterpretPane.jsx"), /interpretationOnCollars\(layer \|\| \{ interpretation: true \}, terrain, groundRows\)/);
  assert.match(src("components/UnitPolygonPane.jsx"), /mapLayerOnCollars\(layer \|\| \{ drapeMode: "terrain" \}, terrain, mapGroundRows\(collars, surfaceSamples, terrain\)\)/);
  assert.match(src("modules/viewer/useSurfacePlacement.js"), /noTerrainGround\(mapGroundRows\(collars, surfaceSamples, terrain\), underground\)/);
});

test("#4234 a ground tool's click over a flat raster sheet goes on through it to the ground, with a terrain or without; a draped raster is not flat and is hit", () => {
  const origin = { x: 0, y: 0, z: 0 };
  const ray = new THREE.Ray(new THREE.Vector3(100, 1500, -100), new THREE.Vector3(0, -1, 0));
  const root = { name: "root", parent: null };
  const sheet = (flat) => ({ name: "raster", userData: { flatRaster: flat }, material: { visible: true }, visible: true, parent: { name: "rasters", parent: root, visible: true } });
  const ground = { name: "terrain", userData: {}, material: { visible: true }, visible: true, parent: { name: "terrain", parent: root, visible: true } };
  const hits = (r) => [{ object: r, point: new THREE.Vector3(100, 574, -100), distance: 926 }, { object: ground, point: new THREE.Vector3(100, 290, -100), distance: 1210 }];
  assert.equal(groundToolPoint(ray, hits(sheet(true)), origin, null).z, 290, "the flat sheet at RL 574 is skipped: the ground at 290");
  assert.equal(groundToolPoint(ray, hits(sheet(false)), origin, null).z, 574, "a raster draped on the terrain is hit, as before");
  assert.equal(worldPointOnGround(ray, hits(sheet(true)), origin, null).z, 574, "the status bar's hover still reads what is drawn");
  assert.match(src("modules/viewer/worldPoint.js"), /!h\.object\?\.userData\?\.flatRaster/);
});
