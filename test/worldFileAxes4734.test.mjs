// TASKS.csv #4734 — a world file whose columns run east to west, or rows south to north, was drawn mirrored: the extent was sorted and
// the pixels left in file order. Made-up 3 x 2 TIFF with no georeferencing of its own.
import test from "node:test";
import assert from "node:assert/strict";

const ctx2d = () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), putImageData() {} });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: ctx2d, toDataURL: () => "data:image/png;base64,AA==" }) };
const { parseGeoTIFF, parseWorldFile } = await import("../src/lib/raster.js");
const { b64ToF32 } = await import("../src/lib/inversion.js");

// a little-endian float32 TIFF, one strip, no GeoTIFF tags unless `extra` adds a ModelTransformation
function plainTiff(values, w, h, transform = null) {
  const n = 9 + (transform ? 1 : 0), ifd = 8, dataAt = ifd + 2 + n * 12 + 4, tAt = dataAt + values.length * 4;
  const buf = new DataView(new ArrayBuffer(tAt + (transform ? 16 * 8 : 0)));
  buf.setUint16(0, 0x4949, true); buf.setUint16(2, 42, true); buf.setUint32(4, ifd, true); buf.setUint16(ifd, n, true);
  let at = ifd + 2;
  const tag = (id, type, count, v) => { buf.setUint16(at, id, true); buf.setUint16(at + 2, type, true); buf.setUint32(at + 4, count, true); if (type === 3) buf.setUint16(at + 8, v, true); else buf.setUint32(at + 8, v, true); at += 12; };
  tag(256, 4, 1, w); tag(257, 4, 1, h); tag(258, 3, 1, 32); tag(262, 3, 1, 1); tag(273, 4, 1, dataAt); tag(277, 3, 1, 1); tag(278, 4, 1, h); tag(279, 4, 1, values.length * 4); tag(339, 3, 1, 3);
  if (transform) { tag(34264, 12, 16, tAt); transform.forEach((v, i) => buf.setFloat64(tAt + i * 8, v, true)); }
  values.forEach((v, i) => buf.setFloat32(dataAt + i * 4, v, true));
  return new File([buf.buffer], "plain.tif");
}
const tif = () => plainTiff([1, 2, 3, 4, 5, 6], 3, 2);
const read = async (world, file = tif()) => { const r = await parseGeoTIFF(file, { worldFile: world && parseWorldFile(world, "w.tfw") }); return { bbox: r.bbox, values: Array.from(b64ish(r.grid.values)), red: Array.from(r.pixels.data).filter((_, i) => i % 4 === 0) }; };
const b64ish = (v) => (typeof v === "string" ? b64ToF32(v) : v);

test("north-up, east-to-west columns and south-to-north rows all land where the world file says", async () => {
  const plain = await read("1\n0\n0\n-1\n0\n1");
  assert.deepEqual(plain.values, [1, 2, 3, 4, 5, 6]);
  const west = await read("-1\n0\n0\n-1\n2\n1");
  assert.deepEqual(west.bbox, plain.bbox);
  assert.deepEqual(west.values, [3, 2, 1, 6, 5, 4]);
  const up = await read("1\n0\n0\n1\n0\n0");
  assert.deepEqual(up.bbox, plain.bbox);
  assert.deepEqual(up.values, [4, 5, 6, 1, 2, 3]);
  const both = await read("-1\n0\n0\n1\n2\n0");
  assert.deepEqual(both.values, [6, 5, 4, 3, 2, 1]);
  assert.deepEqual(west.red, [2, 1, 0, 5, 4, 3].map((i) => plain.red[i]), "the picture is turned with the values");
});

test("the TIFF's own ModelTransformation with a reversed axis is turned too", async () => {
  const r = await read(null, plainTiff([1, 2, 3, 4, 5, 6], 3, 2, [-1, 0, 0, 3, 0, -1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 1]));
  assert.deepEqual(r.values, [3, 2, 1, 6, 5, 4]);
});
