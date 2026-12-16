// TASKS.csv #5225 — a Sentinel-2 JPEG 2000 band decoded at a reduced resolution when the output cell is coarser (a whole 10 m band at level 1 is
// a quarter of the memory and time), its pixels placed where the wavelet puts them, and a warning before a read that may not fit in free memory.
// The real OpenJPEG wasm on SYNTHETIC bands; the reader's level choice through a stub. SYNTHETIC files only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { s2DecodeLevel, jp2DecodeMB } from "../src/lib/sentinel2Safe.js";
import { decoderFrom } from "../src/lib/jp2Decode.js";
import { readS2Files, memoryNote } from "../src/lib/sentinel2Read.js";

const require = createRequire(import.meta.url);
const D = path.dirname(require.resolve("@cornerstonejs/codec-openjpeg/decodewasmjs"));
const load = (js, wasm) => require(path.join(D, js))({ wasmBinary: fs.readFileSync(path.join(D, wasm)), print: () => {}, printErr: () => {} });
const encode = (mod, px, width, height) => {
  const enc = new mod.J2KEncoder();
  enc.setDecompositions(Math.min(5, Math.floor(Math.log2(Math.min(width, height)))));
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
const ramp = (w, h) => new Uint16Array(w * h).map((_, i) => 1000 + 10 * (i % w) + 4 * Math.floor(i / w)); // smooth: the lowpass keeps it

test("#5225 the decode level: the coarsest the output cell allows, never past 5", () => {
  assert.equal(s2DecodeLevel(10, 10), 0);
  assert.equal(s2DecodeLevel(10, 19.9), 0);
  assert.equal(s2DecodeLevel(10, 20), 1);
  assert.equal(s2DecodeLevel(10, 30), 1, "a whole tile kept to 4,000 px: 30 m");
  assert.equal(s2DecodeLevel(20, 30), 0);
  assert.equal(s2DecodeLevel(10, 40), 2);
  assert.equal(s2DecodeLevel(60, 30), 0);
  assert.equal(s2DecodeLevel(10, 1e5), 5);
});

test("#5225 the memory a decode takes, from the file size and the pixels at the level (measured 2026-12-15 on a synthetic 10980² band)", () => {
  const l0 = jp2DecodeMB(109e6, 10980, 10980, 0), l1 = jp2DecodeMB(109e6, 10980, 10980, 1), l2 = jp2DecodeMB(109e6, 10980, 10980, 2);
  assert.ok(l0 > 1300 && l0 < 1600, `level 0: ${l0} MB (the app's renderer peaked at 1,507 MB)`);
  assert.ok(l1 < l0 / 2 && l2 < l1, `${l1}, ${l2}`);
  assert.equal(memoryNote(1500, 0.9), "Memory: about 1.5 GB needed, 0.9 GB free.");
  assert.equal(memoryNote(500, 4), null);
  assert.equal(memoryNote(1500, null), null, "free memory not known (the browser build): no warning");
});

test("#5225 a sub-resolution decode on the real wasm: the reduced frame, its crop, and each pixel at the even full-resolution sample", async () => {
  const [full, dec] = await Promise.all([load("openjpegwasm.js", "openjpegwasm.wasm"), load("openjpegwasm_decode.js", "openjpegwasm_decode.wasm")]);
  const w = 64, h = 48, px = ramp(w, h), decode = decoderFrom(dec);
  const r = decode(encode(full, px, w, h), (L, wL, hL) => [2, 1, wL - 3, hL], 1);
  assert.deepEqual([r.width, r.height, r.level, r.crop, r.data.length], [64, 48, 1, [2, 1, 29, 24], 27 * 23]);
  for (const [cx, cy] of [[2, 1], [10, 5], [28, 23]]) assert.ok(Math.abs(r.data[(cy - 1) * 27 + (cx - 2)] - px[2 * cy * w + 2 * cx]) <= 1, `${cx},${cy}`);
  const z = decode(encode(full, px, w, h), [0, 0, 64, 48]);
  assert.equal(z.level, 0);
  const big = decode(encode(full, px, w, h), null, 9);
  assert.deepEqual([big.level, big.crop], [5, [0, 0, 2, 2]], "past 5: the file's coarsest");
  assert.deepEqual([...z.data], [...px], "level 0 is the lossless frame, as before");
});

test("#5225 the reader decodes a 10 m band one level down when the window is coarsened to 20 m, placed exactly, and plans its memory first", async () => {
  const [full, dec] = await Promise.all([load("openjpegwasm.js", "openjpegwasm.wasm"), load("openjpegwasm_decode.js", "openjpegwasm_decode.wasm")]);
  const w = 64, px = ramp(w, w), real = decoderFrom(dec), asked = [], got = [], plans = [];
  const decodeJ2k = (cs, crop, level) => { asked.push(level); const p = real(cs, crop, level); got.push([p.level, p.data.length]); return p; };
  const S = "S2B_MSIL2A_20240710T190919_N0510_R056_T09UUU_20240710T220000.SAFE", G = `${S}/GRANULE/L2A_T09UUU_A000001_20240710T191000`;
  const TL = `<a:t xmlns:a="y"><HORIZONTAL_CS_CODE>EPSG:32609</HORIZONTAL_CS_CODE><Size resolution="10"><NROWS>64</NROWS><NCOLS>64</NCOLS></Size>`
    + `<Geoposition resolution="10"><ULX>400000</ULX><ULY>6300640</ULY></Geoposition></a:t>`;
  const files = [file(`${G}/MTD_TL.xml`, TL), file(`${G}/IMG_DATA/R10m/T09UUU_20240710T190919_B04_10m.jp2`, cat(box("jP  ", Uint8Array.from([0x0d, 0x0a, 0x87, 0x0a])), box("jp2c", encode(full, px, w, w))))];
  const r = await readS2Files(files, ["B4"], { decodeJ2k, maxPx: 32, onPlan: async (p) => { plans.push({ ...p, decoded: asked.length }); } });
  assert.deepEqual(asked, [1]);
  assert.deepEqual(got, [[1, 32 * 32]], "decoded at 20 m: the whole frame is 32 × 32 there (the window's margin clipped at its edges), not 64 × 64");
  assert.deepEqual([r.out.width, r.out.scaleX, r.out.x0, r.out.y1], [32, 20, 400000, 6300640]);
  // output cell (i, j) is centred on full-resolution column 2i + 0.5, row 2j + 0.5: the ramp's value there (raw DN, no metadata)
  for (const [i, j] of [[3, 4], [16, 16], [29, 27]]) {
    const want = 1000 + 10 * (2 * i + 0.5) + 4 * (2 * j + 0.5);
    assert.ok(Math.abs(r.out.bands[0][j * 32 + i] - want) <= 1.5, `${i},${j}: ${r.out.bands[0][j * 32 + i]} not ${want}`);
  }
  assert.equal(plans.length, 1);
  assert.equal(plans[0].decoded, 0, "planned before the first decode");
  assert.deepEqual(plans[0].levels, { B4: 1 });
  assert.ok(plans[0].needMB > 0);
  const n = await readS2Files(files, ["B4"], { decodeJ2k, onPlan: (p) => plans.push(p) });
  assert.equal(asked.at(-1), 0, "not coarsened: full resolution, as before");
  assert.equal(n.out.bands[0][5 * 64 + 7], 1000 + 70 + 20);
});

test("#5225 the dialog says the reader's warning while it reads", () => {
  const m = fs.readFileSync("src/components/SpectralIndexModal.jsx", "utf8");
  assert.match(m, /onPlan: async \(\{ needMB \}\) => \{[^}]*problemReportInfo\(\)[\s\S]{0,200}setMemWarn\(memoryNote\(needMB, /);
  assert.match(m, /\{memWarn && <div role="status"[^>]*>\{memWarn\}<\/div>\}/);
});
