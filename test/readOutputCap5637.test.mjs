// TASKS.csv #5637 — the read limit counted what a read decodes, not what it gives back: with an overview inside, a 15-band file was asked
// for at the full 4096 x 4096 (251 million values, 960 MB) against the 64-million limit. The output is now shrunk to fit, with or without
// overviews, and the grid still covers the file's own box. Made-up files: every tile is one shared tile, so they are a few MB.
import test from "node:test";
import assert from "node:assert/strict";
import { stubCanvas } from "./helpers/multibandTiff.mjs";
stubCanvas();
const { parseGeoTIFF, fitRead, readRastersCapped, MAX_DECODE_SAMPLES } = await import("../src/lib/raster.js");

// sizes: [[w, h], ...] — the image and its overviews; band b holds the value b + 1 everywhere
function cube(sizes, bands, { pixel = 10, pad = 0 } = {}) {
  const T = 256, tile = Buffer.alloc(T * T * bands);
  for (let i = 0; i < T * T; i++) for (let b = 0; b < bands; b++) tile[i * bands + b] = b + 1;
  const parts = [tile], tileAt = 8;
  let at = tileAt + tile.length;
  const push = (buf) => { const o = at; parts.push(buf); at += buf.length; return o; };
  const u16 = (a) => { const b = Buffer.alloc(a.length * 2); a.forEach((v, i) => b.writeUInt16LE(v, i * 2)); return b; };
  const u32 = (a) => { const b = Buffer.alloc(a.length * 4); a.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; };
  const f64 = (a) => { const b = Buffer.alloc(a.length * 8); a.forEach((v, i) => b.writeDoubleLE(v, i * 8)); return b; };
  const bits = push(u16(Array(bands).fill(8)));
  let next = 0; // written back to front, so each directory knows the one after it
  for (let n = sizes.length - 1; n >= 0; n--) {
    const [w, h] = sizes[n], tiles = Math.ceil(w / T) * Math.ceil(h / T);
    const offs = push(u32(Array(tiles).fill(tileAt))), cnts = push(u32(Array(tiles).fill(tile.length)));
    const E = [[254, 4, 1, n ? 1 : 0], [256, 4, 1, w], [257, 4, 1, h], [258, 3, bands, bits], [259, 3, 1, 1], [262, 3, 1, 1], [277, 3, 1, bands], [284, 3, 1, 1],
      [322, 3, 1, T], [323, 3, 1, T], [324, 4, tiles, offs], [325, 4, tiles, cnts]];
    if (!n) E.push([33550, 12, 3, push(f64([pixel, pixel, 0]))], [33922, 12, 6, push(f64([0, 0, 0, 500000, 6000000, 0]))], [34735, 3, 16, push(u16([1, 1, 0, 3, 1024, 0, 1, 1, 1025, 0, 1, 1, 3072, 0, 1, 32610]))]);
    const ifd = Buffer.alloc(2 + E.length * 12 + 4);
    ifd.writeUInt16LE(E.length, 0);
    E.forEach(([tag, type, count, value], i) => {
      const p = 2 + i * 12;
      ifd.writeUInt16LE(tag, p); ifd.writeUInt16LE(type, p + 2); ifd.writeUInt32LE(count, p + 4);
      if (type === 3 && count === 1) ifd.writeUInt16LE(value, p + 8); else ifd.writeUInt32LE(value, p + 8);
    });
    ifd.writeUInt32LE(next, 2 + E.length * 12);
    next = push(ifd);
  }
  if (pad) push(Buffer.alloc(pad));
  const head = Buffer.alloc(8);
  head.write("II", 0); head.writeUInt16LE(42, 2); head.writeUInt32LE(next, 4);
  return new File([Buffer.concat([head, ...parts])], "cube.tif");
}

test("#5637 a read's size is shrunk to the limit, both sides alike", () => {
  assert.deepEqual(fitRead(4096, 4096, 3), { width: 4096, height: 4096 });
  assert.deepEqual(fitRead(4000, 4000, 4), { width: 4000, height: 4000 }, "exactly the limit");
  for (const [w, h, b] of [[4096, 4096, 15], [4096, 4096, 5], [4096, 1000, 40], [2048, 2048, 224], [100_000_000, 1, 2], [1, 100_000_000, 2]]) {
    const r = fitRead(w, h, b);
    assert.ok(r.width * r.height * b <= MAX_DECODE_SAMPLES, `${w} x ${h} x ${b}`);
    assert.ok(r.width * r.height * b > 0.99 * MAX_DECODE_SAMPLES, `${w} x ${h} x ${b}: not shrunk more than it has to be`);
    if (w > 1 && h > 1) assert.ok(Math.abs(r.width / r.height / (w / h) - 1) < 0.01, "same shape");
  }
});

test("#5637 a reader asked for more than the limit refuses before it reads", async () => {
  let reads = 0;
  const image = { getWidth: () => 8192, getHeight: () => 8192, getSamplesPerPixel: () => 15, readRasters: async () => { reads++; return []; } };
  const overview = { getWidth: () => 1024, getHeight: () => 1024, getSamplesPerPixel: () => 15, getValue: () => 1, fileDirectory: {}, readRasters: async () => { reads++; return []; } };
  const tiff = { getImageCount: async () => 2, getImage: async () => overview };
  await assert.rejects(readRastersCapped(tiff, image, { width: 4096, height: 4096 }, "big.tif"), /million-value limit/);
  assert.equal(reads, 0);
});

for (const [how, sizes, opts] of [["with an overview", [[2100, 2100], [525, 525]], {}], ["without one", [[2100, 2100]], { pad: 1 << 20 }]]) {
  test(`#5637 a 15-band file ${how}: read inside the limit, and the grid keeps the file's box`, async () => {
    const got = [];
    const r = await parseGeoTIFF(cube(sizes, 15, opts), { bandFn: (bands) => { got.push(bands.length, bands[0].length); return Float32Array.from(bands[0], (v, i) => bands[14][i] - v); } });
    const side = fitRead(2100, 2100, 15).width;
    assert.deepEqual(got, [15, side * side], "one read, every band, inside the limit");
    assert.deepEqual(r.bbox, [500000, 6000000 - 21000, 500000 + 21000, 6000000]);
    assert.deepEqual([r.width, r.height], [2100, 2100], "the file's own size");
    const g = r.grid;
    assert.deepEqual(g.sourceSize, [2100, 2100]);
    assert.ok(Math.abs(g.x0 - g.dx / 2 - 500000) < 1e-6 && Math.abs(g.x0 - g.dx / 2 + g.nx * g.dx - 521000) < 1e-6, "west and east edges");
    assert.ok(Math.abs(g.yTop + g.dy / 2 - 6000000) < 1e-6 && Math.abs(g.yTop + g.dy / 2 - g.ny * g.dy - 5979000) < 1e-6, "north and south edges");
    assert.equal(g.averagedBy, Math.round(Math.ceil(side / 512) * (2100 / side)));
  });
}

test("#5637 chosen bands are what is counted", async () => {
  const got = [];
  await parseGeoTIFF(cube([[2100, 2100], [525, 525]], 15), { samples: [0, 1, 2, 3, 4], bandFn: (bands) => { got.push(bands.length, bands[0].length); return bands[0]; } });
  assert.deepEqual(got, [5, 2100 * 2100], "22 million values: read at the file's own size");
});
