// TASKS.csv #4735 (Codex audit 14, GS-107) — reprojectImageRGBA treated an image's bounds as if they ran through its outer pixels' CENTRES (the
// node convention of a value grid): the output was sampled from its box's edges, and a sample a rounding error past the source edge was dropped.
// A fully opaque 4 x 4 image, EPSG 32610 -> 32611, kept 4 of 16 pixels opaque although every output pixel centre lies inside the source; a
// one-row image (height - 1 = 0) came out empty. An image's bounds are its pixels' outer edges: each output pixel is sampled at its centre
// and takes the source pixel whose AREA holds that point. Numeric grids (reprojectGrid) keep the node convention.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectImageRGBA, reprojectGrid } from "../src/lib/reprojectMore.js";
import { getProj4DefSync, reprojectXY } from "../src/lib/reproject.js";

const d10 = getProj4DefSync(32610), d11 = getProj4DefSync(32611);
const image = (w, h, x0 = 500000, y0 = 5400000, px = 10) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = (i * 37) % 256; data[i * 4 + 1] = (i * 91) % 256; data[i * 4 + 2] = i; data[i * 4 + 3] = 255; }
  return { xmin: x0, ymin: y0, xmax: x0 + w * px, ymax: y0 + h * px, width: w, height: h, data };
};
const opaque = (r) => { let k = 0; for (let i = 3; i < r.data.length; i += 4) if (r.data[i]) k++; return k; };
const px = (r, c, row) => Array.from(r.data.slice((row * r.width + c) * 4, (row * r.width + c) * 4 + 4));

test("#4735 a fully opaque 4 x 4 image moved to the next zone stays opaque where it lands (the audit's case)", () => {
  const src = image(4, 4), r = reprojectImageRGBA(src, d10, d11, 4, 4);
  // every output pixel centre maps inside the source here (Codex): so all 16 are opaque
  const [bx0, by0, bx1, by1] = r.bbox;
  let inside = 0;
  for (let row = 0; row < 4; row++) for (let c = 0; c < 4; c++) {
    const p = reprojectXY(bx0 + (c + 0.5) * (bx1 - bx0) / 4, by1 - (row + 0.5) * (by1 - by0) / 4, 32611, 32610);
    if (p.x >= src.xmin && p.x <= src.xmax && p.y >= src.ymin && p.y <= src.ymax) inside++;
  }
  assert.equal(inside, 16);
  assert.equal(opaque(r), 16);
  // the corners keep the source's corner colours
  assert.deepEqual(px(r, 0, 0), px(src, 0, 0));
  assert.deepEqual(px(r, 3, 0), px(src, 3, 0));
  assert.deepEqual(px(r, 0, 3), px(src, 0, 3));
  assert.deepEqual(px(r, 3, 3), px(src, 3, 3));
});

test("#4735 the same CRS is an identity: every pixel, its colour and the bounds", () => {
  for (const [w, h] of [[4, 4], [7, 3], [5, 1], [1, 5]]) {
    const src = image(w, h), r = reprojectImageRGBA(src, d10, d10, w, h);
    assert.deepEqual(Array.from(r.data), Array.from(src.data), `${w} x ${h}`);
    r.bbox.forEach((v, i) => assert.ok(Math.abs(v - [src.xmin, src.ymin, src.xmax, src.ymax][i]) < 1e-6));
  }
});

test("#4735 a one-row image moved to the next zone is not empty", () => {
  const r = reprojectImageRGBA(image(6, 1), d10, d11, 6, 1);
  assert.ok(opaque(r) >= 5, `${opaque(r)} of 6`);
});

test("#4735 real transparency outside the turned footprint is kept", () => {
  const src = image(40, 40, 500000, 6100000), r = reprojectImageRGBA(src, d10, d11, 40, 40);
  assert.equal(r.data[3], 0, "the box's north-west corner is outside the turned image");
  const share = opaque(r) / 1600;
  assert.ok(share > 0.8 && share < 0.97, `opaque share ${share}`);
});

test("#4735 numeric grids keep the node convention (reprojectGrid unchanged: a same-CRS call returns the nodes)", () => {
  const band = Float32Array.from({ length: 16 }, (_, i) => i);
  const g = reprojectGrid({ xmin: 500000, ymin: 5400000, xmax: 500030, ymax: 5400030, gridW: 4, gridH: 4, band }, d10, d10, 4, 4);
  assert.deepEqual(Array.from(g.elevations).map((v) => Math.round(v * 1e6) / 1e6), Array.from(band));
});
