// TASKS.csv #4932 (Codex audit 29, GS-284) — the gravity reductions took every finite z as the station's elevation, whatever the survey said z
// was: with z set to height above ground (a 50 m clearance over 1,000 m terrain), the GRS67 free-air anomaly at 45° came out 308.6 mGal low.
// The stations are now read by the survey's z meaning: elevation as before; height above ground only once converted (z = terrain + height,
// the height kept in zAgl), a station the terrain did not cover left out; "no z" has no stations. Synthetic stations.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gravityStations, grs67FreeAir } from "../src/lib/gravityReduction.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

const raw = [{ x: 0, y: 0, z: 50, value: 980000 }, { x: 1, y: 0, z: 60, value: 980001 }];
const converted = [{ x: 0, y: 0, z: 1050, zAgl: 50, value: 980000 }, { x: 1, y: 0, z: null, zAgl: 60, value: 980001 }];

test("height above ground, not converted: no station has an elevation", () => {
  const s = gravityStations(raw, "agl");
  assert.equal(s.length, 0);
});

test("converted: the elevation (terrain + height) is used once, an uncovered station left out", () => {
  const s = gravityStations(converted, "agl");
  assert.deepEqual(s.map((r) => r.z), [1050]);
  assert.equal(+(grs67FreeAir(980000, 45, s[0].z) - grs67FreeAir(980000, 45, 50)).toFixed(1), 308.6);
});

test("elevation, or not stated: every z, as before (the control); no z: none", () => {
  assert.equal(gravityStations(raw, "elevation").length, 2);
  assert.equal(gravityStations(raw, null).length, 2);
  assert.equal(gravityStations(raw, "none").length, 0);
});

test("wired: the box reads its stations through it, given the survey's z meaning", () => {
  const box = readFileSync(new URL("../src/components/GravityReductionBox.jsx", import.meta.url), "utf8");
  assert.match(box, /gravityStations\(pts, zMeaning\)/);
  const g = geophysicsSource();
  assert.match(g, /<GravityReductionBox [^>]*zMeaning=\{meta\.zMeaning \|\| null\}/);
});
