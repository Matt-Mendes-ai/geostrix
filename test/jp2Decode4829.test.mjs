// TASKS.csv #4829 — the real OpenJPEG wasm (@cornerstonejs/codec-openjpeg): a SYNTHETIC 16-bit band encoded losslessly by its full
// build, wrapped in a JP2 container, then read back through decoderFrom and readS2Files exactly as a Sentinel-2 band is.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { decoderFrom } from "../src/lib/jp2Decode.js";
import { readS2Files } from "../src/lib/sentinel2Read.js";

const require = createRequire(import.meta.url);
const D = path.dirname(require.resolve("@cornerstonejs/codec-openjpeg/decodewasmjs"));
const load = (js, wasm) => require(path.join(D, js))({ wasmBinary: fs.readFileSync(path.join(D, wasm)), print: () => {}, printErr: () => {} });

const encode = (mod, px, width, height) => {
  const enc = new mod.J2KEncoder();
  enc.setDecompositions(Math.min(5, Math.floor(Math.log2(Math.min(width, height))))); // a small test image takes fewer levels than the default 5
  const buf = enc.getDecodedBuffer({ width, height, bitsPerSample: 16, componentCount: 1, isSigned: false, isUsingColorSpace: false });
  new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength).set(new Uint8Array(px.buffer));
  enc.encode();
  const cs = enc.getEncodedBuffer().slice();
  enc.delete();
  return cs;
};
const box = (type, body) => { const b = new Uint8Array(8 + body.length); new DataView(b.buffer).setUint32(0, b.length); for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i); b.set(body, 8); return b; };
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; };
const file = (p, body) => { const f = new File([body], p.split("/").pop()); Object.defineProperty(f, "webkitRelativePath", { value: p }); return f; };

test("#4829 the OpenJPEG wasm decodes a 16-bit JPEG 2000 band losslessly, and a second band on the same decoder", async () => {
  const [full, dec] = await Promise.all([load("openjpegwasm.js", "openjpegwasm.wasm"), load("openjpegwasm_decode.js", "openjpegwasm_decode.wasm")]);
  const w = 40, h = 30, px = new Uint16Array(w * h).map((_, i) => (i * 37) % 12000 + 1);
  const decode = decoderFrom(dec);
  const r = decode(encode(full, px, w, h));
  assert.deepEqual([r.width, r.height, r.data.constructor.name], [w, h, "Uint16Array"]);
  assert.deepEqual([...r.data], [...px]);
  const px2 = new Uint16Array(9).fill(65535);
  assert.deepEqual([...decode(encode(full, px2, 3, 3)).data], [...px2]);
  assert.deepEqual([...r.data.slice(0, 3)], [...px.slice(0, 3)], "the first band's pixels were copied out of the wasm heap");
});

test("#4829 a .SAFE folder of real JPEG 2000 bands: offset, quantification and B11 resampled to 10 m", async () => {
  const [full, dec] = await Promise.all([load("openjpegwasm.js", "openjpegwasm.wasm"), load("openjpegwasm_decode.js", "openjpegwasm_decode.wasm")]);
  const jp2 = (px, w, h) => cat(box("jP  ", Uint8Array.from([0x0d, 0x0a, 0x87, 0x0a])), box("jp2c", encode(full, px, w, h)));
  const S = "S2A_MSIL2A_20240701T190911_N0510_R056_T09VUE_20240701T230001.SAFE", G = `${S}/GRANULE/L2A_T09VUE_A047000_20240701T191000`;
  const MTD = `<a:x xmlns:a="y"><PROCESSING_BASELINE>05.10</PROCESSING_BASELINE><BOA_QUANTIFICATION_VALUE>10000</BOA_QUANTIFICATION_VALUE>`
    + `<BOA_ADD_OFFSET band_id="3">-1000</BOA_ADD_OFFSET><BOA_ADD_OFFSET band_id="11">-1000</BOA_ADD_OFFSET></a:x>`;
  const TL = `<a:t xmlns:a="y"><HORIZONTAL_CS_CODE>EPSG:32609</HORIZONTAL_CS_CODE><Size resolution="10"><NROWS>4</NROWS><NCOLS>4</NCOLS></Size>`
    + `<Size resolution="20"><NROWS>2</NROWS><NCOLS>2</NCOLS></Size><Geoposition resolution="10"><ULX>400000</ULX><ULY>6300040</ULY></Geoposition>`
    + `<Geoposition resolution="20"><ULX>400000</ULX><ULY>6300040</ULY></Geoposition></a:t>`;
  const b4 = new Uint16Array(16).fill(4000), b11 = Uint16Array.from([2000, 4000, 2000, 4000]);
  const files = [file(`${S}/MTD_MSIL2A.xml`, MTD), file(`${G}/MTD_TL.xml`, TL),
    file(`${G}/IMG_DATA/R10m/T09VUE_20240701T190911_B04_10m.jp2`, jp2(b4, 4, 4)), file(`${G}/IMG_DATA/R20m/T09VUE_20240701T190911_B11_20m.jp2`, jp2(b11, 2, 2))];
  const r = await readS2Files(files, ["B4", "B11"], { decodeJ2k: decoderFrom(dec) });
  assert.deepEqual([r.out.width, r.out.height, r.out.scaleX, r.out.epsg], [4, 4, 10, 32609]);
  assert.ok(r.out.bands[0].every((v) => Math.abs(v - 0.3) < 1e-6), "B4 (4000 - 1000) / 10000");
  const row = [...r.out.bands[1].slice(0, 4)].map((v) => +v.toFixed(4));
  assert.deepEqual(row, [0.1, 0.15, 0.25, 0.3], "B11 20 m -> 10 m bilinear, edges clamped, offset applied first");
});

test("#4829 the decoder's licence text ships (the npm package has none): its MIT and OpenJPEG's BSD-2; the wasm stays out of the startup chunk", () => {
  const t = fs.readFileSync(new URL("../scripts/licence-texts/@cornerstonejs__codec-openjpeg.txt", import.meta.url), "utf8");
  assert.match(t, /MIT License[\s\S]*Open Health Imaging Foundation/);
  assert.match(t, /OpenJPEG[\s\S]*2-clauses\s+\*?\s*BSD License/);
  assert.match(fs.readFileSync(new URL("../vite.config.js", import.meta.url), "utf8"), /@cornerstonejs\[\\\/\]codec-openjpeg\[\\\/\]\/\.test\(id\)\) return undefined/);
});

test("#4829 only the area's crop is copied out of the wasm heap, pixel for pixel", async () => {
  const [full, dec] = await Promise.all([load("openjpegwasm.js", "openjpegwasm.wasm"), load("openjpegwasm_decode.js", "openjpegwasm_decode.wasm")]);
  const w = 40, h = 30, px = new Uint16Array(w * h).map((_, i) => (i * 37) % 12000 + 1);
  const r = decoderFrom(dec)(encode(full, px, w, h), [5, 7, 12, 10]);
  assert.deepEqual([r.width, r.height, r.data.length, r.crop], [40, 30, 21, [5, 7, 12, 10]]);
  for (let y = 7; y < 10; y++) for (let x = 5; x < 12; x++) assert.equal(r.data[(y - 7) * 7 + (x - 5)], px[y * w + x], `${x},${y}`);
});
