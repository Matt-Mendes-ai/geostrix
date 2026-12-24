// TASKS.csv #5515 — terrain tiles with different height references were merged without a word, and the reference was lost in the terrain
// and its export. Made-up tiles.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fromArrayBuffer } from "geotiff";
import { parseDEMFiles, terrainToGeoTIFFArrayBuffer } from "../src/lib/raster.js";
import { tiff, X0 } from "./helpers/demTiff.mjs";

const pair = (a, b) => [tiff({ w: 3, h: 2, vcs: a, name: "a.tif" }), tiff({ w: 3, h: 2, x0: X0 + 20, vcs: b, name: "b.tif" })];
const read = async (files, answer = true) => {
  const asked = [];
  const t = await parseDEMFiles(files, 32755, null, { askMerge: async (names) => { asked.push(names); return answer; } });
  return { t, asked };
};
const keysOf = async (t) => (await (await fromArrayBuffer(terrainToGeoTIFFArrayBuffer(t, 32755))).getImage()).getGeoKeys();

test("#5515 one reference for all: kept with the terrain and its export, in metres", async () => {
  const { t, asked } = await read(pair(5703, 5703));
  assert.deepEqual(asked, []);
  assert.equal(t.verticalEpsg, 5703);
  assert.ok(!t.verticalNote);
  const keys = await keysOf(t);
  assert.equal(keys.VerticalCSTypeGeoKey, 5703);
  assert.equal(keys.VerticalUnitsGeoKey, 9001);
  assert.equal((await read([tiff({ w: 3, h: 2, vcs: 8228 })])).t.verticalEpsg, 5703); // NAVD88 in feet, converted: NAVD88 in metres
  assert.equal((await read(pair(5703, 8228))).asked.length, 0); // the same reference in two units
  assert.equal((await read([tiff({ w: 3, h: 2, vcs: 5715 })])).t.verticalEpsg, 5714); // MSL depth, read as MSL height
});

test("#5515 different references: both named and asked; no answer, nothing imported; merged, none is claimed", async () => {
  const { t, asked } = await read(pair(5703, 5714));
  assert.equal(asked.length, 1);
  assert.match(asked[0], /NAVD88 height/);
  assert.match(asked[0], /MSL height/);
  assert.equal(t.verticalEpsg ?? null, null);
  assert.equal((await keysOf(t)).VerticalCSTypeGeoKey, undefined);
  assert.equal((await read(pair(5703, 5714), false)).t, null);
});

test("#5515 a GeoTIFF 1.0 datum code is the same reference; its unit is still asked", async () => {
  const asked = [];
  const t = await parseDEMFiles(pair(5103, 5703), 32755, null, { askUnit: async () => "m", askMerge: async (n) => { asked.push(n); return true; } });
  assert.deepEqual(asked, []);
  assert.equal(t.verticalEpsg, 5703);
});

test("#5515 a tile with no reference: merged and said; no reference at all: nothing new", async () => {
  const one = await read(pair(5703, null));
  assert.deepEqual(one.asked, []);
  assert.equal(one.t.verticalEpsg ?? null, null);
  assert.match(one.t.verticalNote, /height reference/);
  const none = await read(pair(null, null));
  assert.ok(!none.t.verticalNote && !none.t.verticalEpsg);
});

test("#5515 the import paths ask, keep the reference and say it", () => {
  const geo = fs.readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  const start = fs.readFileSync(new URL("../src/components/StartDialogs.jsx", import.meta.url), "utf8");
  assert.match(geo, /askMerge: askMergeHeights/);
  assert.match(geo, /verticalEpsg: parsed\.verticalEpsg/);
  assert.equal(start.match(/askMerge: askMergeHeights/g)?.length, 2);
  assert.equal(start.match(/verticalEpsg: parsed\.verticalEpsg/g)?.length, 2);
  assert.match(geo, /terrainHeightNote\(parsed\)/);
  assert.equal(start.match(/terrainHeightNote\(parsed\)/g)?.length, 2);
});
