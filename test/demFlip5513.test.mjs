// TASKS.csv #5513 — a terrain GeoTIFF whose ModelTransformation runs its rows south to north, or its columns east to west, came in mirrored:
// the picture reader's #4734 rule was missing from the terrain reader. Made-up terrain, 10 m nodes, value = 100 * row from the north + column.
import test from "node:test";
import assert from "node:assert/strict";
import { parseDEMFiles, terrainToGeoTIFFArrayBuffer, demNodeBbox, rasterAreaBbox } from "../src/lib/raster.js";
import { reprojectGeoTiff } from "../src/lib/fileReproject.js";
import { fromArrayBuffer } from "geotiff";
import { tiff, at, X0, YTOP } from "./helpers/demTiff.mjs";

const ORIENTATIONS = [{ flipY: true }, { flipX: true }, { flipX: true, flipY: true }];
const read = async (files, opts) => { const t = await parseDEMFiles(files, 32755, null, opts); return { bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: Array.from(t.elevations), mask: t.noDataMask ? String(t.noDataMask) : null, t }; };
const corners = (r) => [0, r.gridW - 1, r.elevations.length - r.gridW, r.elevations.length - 1].map((i) => r.elevations[i]);
// (assert's own diff of two large arrays takes minutes to build)
const equalArrays = (a, b, label) => { assert.equal(a.length, b.length, label); const i = a.findIndex((v, k) => !Object.is(v, b[k])); assert.equal(i, -1, `${label}: node ${i} is ${a[i]}, not ${b[i]}`); };
const same = async (spec, opts, label) => {
  const up = await read([tiff(spec)], opts);
  for (const o of ORIENTATIONS) {
    const got = await read([tiff({ ...spec, ...o })], opts);
    assert.deepEqual(got.bbox, up.bbox, `${label} ${JSON.stringify(o)}`);
    equalArrays(got.elevations, up.elevations, `${label} ${JSON.stringify(o)}`);
    assert.equal(got.mask, up.mask, `${label} ${JSON.stringify(o)}`);
  }
  return up;
};

test("#5513 south-up, east-to-west and both read as the north-up file does", async () => {
  const up = await same({ w: 4, h: 3 }, {}, "whole");
  assert.deepEqual(corners(up), [at(0, 0), at(3, 0), at(0, 2), at(3, 2)]);
});

test("#5513 an uneven crop, a void and a resampled read", async () => {
  const crop = await same({ w: 7, h: 6 }, { cropTo: [X0, YTOP - 20, X0 + 30, YTOP] }, "crop"); // the north-west corner
  assert.equal(corners(crop)[0], at(0, 0));
  const hole = await same({ w: 5, h: 4, nodata: -9999, value: (c, r) => (c === 1 && r === 0 ? -9999 : at(c, r)) }, {}, "void");
  assert.ok(hole.mask, "the void is kept as one");
  // resampled (over 800 px a side): the resampler steps from the file's first pixel, so a turned file is sampled a fraction of a source pixel
  // apart; a mirrored one would be hundreds off
  const wide = await read([tiff({ w: 1000, h: 4 })]);
  for (const o of ORIENTATIONS) {
    const got = await read([tiff({ w: 1000, h: 4, ...o })]);
    assert.deepEqual(got.bbox, wide.bbox);
    const worst = got.elevations.reduce((m, v, i) => Math.max(m, Math.abs(v - wide.elevations[i])), 0);
    assert.ok(worst < 50, `${JSON.stringify(o)}: ${worst}`); // under half a source row (100), with 4 rows read as 3
  }
});

test("#5513 two tiles of different orientation make one terrain; exported and read back it is the same", async () => {
  const west = { w: 4, h: 3, name: "w.tif" }, east = { w: 4, h: 3, x0: X0 + 30, value: (c, r) => at(c + 3, r), name: "e.tif" }; // the shared edge column, as map tiles have
  const up = await read([tiff(west), tiff(east)]);
  const mixed = await read([tiff({ ...west, flipY: true }), tiff({ ...east, flipX: true })]);
  equalArrays(mixed.elevations, up.elevations, "mixed");
  assert.deepEqual(mixed.bbox, up.bbox);
  const back = await read([new File([terrainToGeoTIFFArrayBuffer(mixed.t, 32755)], "back.tif")]);
  equalArrays(back.elevations, up.elevations, "read back");
});

test("#5513 PixelIsPoint: the nodes are where they are, whichever way the file runs", async () => {
  for (const o of [{}, ...ORIENTATIONS]) {
    const image = await (await fromArrayBuffer(await tiff({ w: 4, h: 3, point: true, ...o }).arrayBuffer())).getImage();
    assert.deepEqual(demNodeBbox(image), [X0, YTOP - 20, X0 + 30, YTOP], JSON.stringify(o));
    assert.deepEqual(rasterAreaBbox(image), [X0 - 5, YTOP - 25, X0 + 35, YTOP + 5], JSON.stringify(o));
  }
});

test("#5513 the file re-projector reads them the same way too", async () => {
  const out = async (o) => new Uint8Array((await reprojectGeoTiff(await tiff({ w: 6, h: 5, ...o }).arrayBuffer(), 32755, 4326)).bytes);
  const up = await out({});
  for (const o of ORIENTATIONS) assert.deepEqual(await out(o), up, JSON.stringify(o));
});

test("#5513 a rotated file is still refused", async () => {
  await assert.rejects(read([tiff({ w: 4, h: 3, rotate: 3 })]), /rotated|sheared/);
});
