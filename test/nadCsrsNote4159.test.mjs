// TASKS.csv #4159 — original NAD83 (e.g. 26909) and NAD83(CSRS) (e.g. 3156) meet through WGS 84 by two approximations (about 1.3 m in BC);
// a conversion between them now says the shift is approximate. The transform itself is unchanged. Synthetic coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reprojectXY, nadCsrsNote, datumNote, installEpsgRegistry } from "../src/lib/reproject.js";
import { buildLayer } from "../src/lib/mapLayerBuild.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const NOTE = "The NAD83 to NAD83(CSRS) shift is approximate (about 1 m).";

test("#4159 NAD83 <-> NAD83(CSRS), either way and in any of their CRSs, says the shift is approximate", () => {
  for (const [a, b] of [[26909, 3156], [3156, 26909], [4269, 4617], [3005, 3156], [26910, 4617], [4269, 3157]]) assert.equal(nadCsrsNote(a, b), NOTE, `${a} -> ${b}`);
  for (const [a, b] of [[26909, 26910], [3156, 3157], [3156, 4617], [26909, 32609], [3156, 32609], [4326, 26909], [26909, 26909]]) assert.equal(nadCsrsNote(a, b), null, `${a} -> ${b}`);
  assert.equal(datumNote(26909, 3156), NOTE);
  assert.equal(datumNote(26909), null, "alone, no note: it is the pair");
});

test("#4159 with the full EPSG registry: a CSRS realization (v7) counts as CSRS, NAD83(HARN) is neither", () => {
  installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
  assert.equal(nadCsrsNote(26909, 22709), NOTE);
  assert.equal(nadCsrsNote(3156, 22709), null);
  assert.equal(nadCsrsNote(26909, 2926), null, "NAD83(HARN) / Washington North (ftUS)");
});

test("#4159 the transform is unchanged (about 1.3 m at a synthetic point in zone 9)", () => {
  const r = reprojectXY(540000, 6050000, 26909, 3156), d = Math.hypot(r.x - 540000, r.y - 6050000);
  assert.ok(d > 1 && d < 1.6, `${d} m`);
});

test("#4159 a map layer converted from NAD83 into a CSRS project says it", () => {
  const parsed = { epsg: 26909, geomType: "point", features: [{ parts: [[[540000, 6050000]]], attributes: {} }] };
  const layer = buildLayer(parsed, { sourceName: "syn.shp", projectEpsg: 3156 });
  assert.ok(String(layer.crsNote).endsWith(NOTE), layer.crsNote);
  const same = buildLayer(parsed, { sourceName: "syn.shp", projectEpsg: 26910 });
  assert.ok(!String(same.crsNote).includes("NAD83(CSRS)"), same.crsNote);
});

test("#4159 wiring: collars, rasters, boundaries and Reproject all", () => {
  assert.ok(src("modules/viewer/importPipelineImpl.js").includes("okEpsgs.map((e) => nadCsrsNote(e, toEpsg)).find(Boolean)"));
  assert.equal((src("lib/raster.js").match(/nadCsrsNote\(srcEpsg, projEpsg\) \?/g) || []).length, 2);
  assert.ok(src("lib/boundaryImport.js").includes("datumNote(codes[0], codes[1])"));
  const c = src("modules/CartographyModule.jsx");
  assert.ok(c.includes("datumNote(objFrom, project.epsg)") && c.includes("const nc = nadCsrsNote(from, to);"));
});
