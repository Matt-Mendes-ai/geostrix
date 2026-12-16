// TASKS.csv #4829 — JPEG 2000 (a Sentinel-2 band) decoded by OpenJPEG built as WebAssembly (@cornerstonejs/codec-openjpeg 1.3.6, MIT;
// OpenJPEG BSD-2; Matt's yes 2026-12-14). Its decode-only build (~56 KB of glue and a 260 KB wasm) loads on the first band, never at
// startup (vite.config.js keeps it out of the eager vendor chunk), and one decoder is reused for every band after that.

// a decoder from a ready OpenJPEG module: codestream (Uint8Array, J2K: FF4F...), crop [c0, r0, c1, r1] (pixels; whole when left out)
// -> { width, height (the whole frame's), data: the crop's pixels (Uint16Array | Uint8Array), crop }. Only the crop is copied out of the wasm
// heap: a whole 10 m band is 230 MB more, for an area that is usually a few kilometres (#4829, budget hardware)
export function decoderFrom(mod) {
  const dec = new mod.J2KDecoder();
  return (codestream, crop = null) => {
    dec.getEncodedBuffer(codestream.length).set(codestream);
    dec.decode();
    const fi = dec.getFrameInfo();
    if (fi.componentCount !== 1) throw new Error(`JPEG 2000: ${fi.componentCount} components, one expected`);
    const out = dec.getDecodedBuffer(); // a view of the wasm heap: copied out before the next band reuses it
    const T = fi.bitsPerSample > 8 ? (fi.isSigned ? Int16Array : Uint16Array) : (fi.isSigned ? Int8Array : Uint8Array);
    const all = new T(out.buffer, out.byteOffset, fi.width * fi.height);
    const [c0, r0, c1, r1] = crop || [0, 0, fi.width, fi.height], w = c1 - c0, data = new T(w * (r1 - r0));
    for (let r = r0; r < r1; r++) data.set(all.subarray(r * fi.width + c0, r * fi.width + c1), (r - r0) * w);
    return { width: fi.width, height: fi.height, data, crop: [c0, r0, c1, r1] };
  };
}

let pending = null;
// the app's decoder, loaded once (a load that fails is said as itself, not as a file that is not JPEG 2000)
export function loadJ2k() {
  // the wasm as Vite's new URL(..., import.meta.url) asset, not a "?url" import: the tests that bundle the dialog with esbuild follow imports
  const wasm = new URL("../../node_modules/@cornerstonejs/codec-openjpeg/dist/openjpegwasm_decode.wasm", import.meta.url).href;
  pending ||= import("@cornerstonejs/codec-openjpeg/decodewasmjs")
    .then((glue) => (glue.default || glue)({ locateFile: () => wasm, print: () => {} /* its [INFO] lines */ }))
    .then(decoderFrom)
    .catch((e) => { pending = null; throw e instanceof Error ? e : new Error(String(e)); });
  return pending;
}
export async function decodeJ2k(codestream) { return (await loadJ2k())(codestream); }
// the decoder dropped after a read: a wasm heap never shrinks, and a full 10 m band leaves it near a gigabyte (#4829, budget hardware)
export function releaseJ2k() { pending = null; }
