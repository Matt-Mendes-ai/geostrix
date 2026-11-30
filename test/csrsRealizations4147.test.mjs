// TASKS.csv #4147 (review #4143) — NAD83(CSRS)v7 / UTM 9N (22709) and NAD83(CSRS) / UTM 9N (3156) were 1.29 m apart: the v6 to v8 codes took
// the registry's null shift to WGS 84 and 3156 takes EPSG:1946, so a v7 file moved on its way into a 3156 project (and back). The CSRS
// realizations are one frame here (centimetres apart, and a file has no epoch); a .prj naming v7 is read as the v7 code. Synthetic points.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { installEpsgRegistry, reprojectXY, getProj4DefSync, datumNote } from "../src/lib/reproject.js";
import { guessEpsgFromPrjWkt } from "../src/lib/reprojectMore.js";

installEpsgRegistry(JSON.parse(fs.readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const X = 540000, Y = 6050000;
const moved = (a, b) => { const r = reprojectXY(X, Y, a, b); return Math.hypot(r.x - X, r.y - Y); };

test("#4147: the CSRS realizations make no change between each other", () => {
  for (const [a, b] of [[22709, 3156], [3156, 22709], [22609, 3156], [22809, 22709], [22209, 3156], [22309, 22709]]) {
    assert.ok(moved(a, b) < 0.001, `${a} -> ${b}: ${moved(a, b)} m`);
  }
  assert.ok(Math.abs(moved(32609, 22709) - moved(32609, 3156)) < 0.001, "WGS 84 to v7 is the same as to 3156 (EPSG:1946)");
  assert.ok(moved(32609, 3156) > 0.5, "and that is still a datum shift");
  assert.match(getProj4DefSync(22709), /\+towgs84=-0\.991,1\.9072,0\.5129,/);
  assert.doesNotMatch(datumNote(22209) || "", /publishes no datum shift/, "v2 no longer says EPSG publishes no shift");
});

test("#4147: a .prj that names NAD83(CSRS)v7 UTM 9N is 22709; the plain CSRS name stays 3156", () => {
  const body = 'GEOGCS["GCS_NAD83(CSRS)v7",DATUM["D_NAD83_CSRS_v7",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],'
    + 'PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",-129.0],'
    + 'PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';
  assert.equal(guessEpsgFromPrjWkt(`PROJCS["NAD83(CSRS)v7_UTM_Zone_9N",${body}`), 22709);
  assert.equal(guessEpsgFromPrjWkt(`PROJCS["NAD_1983_CSRS_v6_UTM_Zone_9N",${body}`), 22609);
  assert.equal(guessEpsgFromPrjWkt(`PROJCS["NAD_1983_CSRS_UTM_Zone_9N",${body.replace("(CSRS)v7", "_CSRS").replace("_CSRS_v7", "_CSRS")}`), 3156);
  assert.equal(guessEpsgFromPrjWkt('GEOGCS["NAD83(CSRS)v7",DATUM["NAD83_CSRS_v7",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'), 8255);
});
