// TASKS.csv #5296 — a photo's small copy, made in the renderer (a sandboxed decode: decoding 12-megapixel photos in the main process grew it by 1.2 GB, design note section 6).
// The main process hands over the file's bytes (or its cached 256 px copy); this shrinks it with createImageBitmap and an OffscreenCanvas, applies the folder's stored
// rotation, hands the JPEG back to be cached on disk, and keeps the newest 300 as data URLs in memory. A data URL, not a blob URL, because the strip log's "Add to Layout"
// draws its SVG through an <img> and a blob URL is not readable there. Two jobs at a time, newest request first: scrolling past a hundred photos does not queue a hundred.
import { photoRead, photoCachePut } from "./bridge.js";

const SIZES = { thumb: 256, view: 2000 };
const MAX_KEEP = { thumb: 300, view: 6 };
const memo = { thumb: new Map(), view: new Map() }; // key -> { url } | { error }
const waiting = []; // { run, resolve }
const flying = new Map(); // key -> promise
let running = 0;
const LIMIT = 2;

export const thumbKey = (item, want = "thumb", rotate = 0) => `${item.root}|${item.rel}|${item.size ?? ""}|${item.mtime ?? ""}|${want}|${rotate}`;
export const peekThumb = (item, want = "thumb", rotate = 0) => memo[want].get(thumbKey(item, want, rotate)) || null;

function keep(want, key, value) {
  const m = memo[want]; m.delete(key); m.set(key, value);
  while (m.size > MAX_KEEP[want]) m.delete(m.keys().next().value);
}
const toDataUrl = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });

async function make(item, want, rotate) {
  const res = await photoRead({ id: item.root, rel: item.rel, want });
  if (!res?.ok) return { error: res?.error || "not read" };
  const bytes = res.bytes instanceof Uint8Array ? res.bytes : new Uint8Array(res.bytes);
  const blob = new Blob([bytes], { type: "image/jpeg" });
  if (res.cached && !rotate) return { url: await toDataUrl(blob) };
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  try {
    const long = SIZES[want], k = Math.min(1, long / Math.max(bmp.width, bmp.height));
    let w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const turn = rotate === 90 || rotate === 270, cw = turn ? h : w, ch = turn ? w : h;
    const cv = new OffscreenCanvas(cw, ch), g = cv.getContext("2d");
    if (rotate) { g.translate(cw / 2, ch / 2); g.rotate((rotate * Math.PI) / 180); g.drawImage(bmp, -w / 2, -h / 2, w, h); } else g.drawImage(bmp, 0, 0, w, h);
    const out = await cv.convertToBlob({ type: "image/jpeg", quality: want === "view" ? 0.85 : 0.8 });
    if (!res.cached && !rotate && res.key) photoCachePut({ key: res.key, want, bytes: new Uint8Array(await out.arrayBuffer()) }).catch(() => {}); // only the unrotated copy is kept on disk
    return { url: await toDataUrl(out), width: w, height: h };
  } finally { bmp.close?.(); }
}

function pump() {
  while (running < LIMIT && waiting.length) {
    const job = waiting.pop(); // newest first
    running++;
    job.run().then(job.resolve, (e) => job.resolve({ error: e?.message || String(e) })).finally(() => { running--; pump(); });
  }
}
// -> Promise<{ url } | { error }>; asked again while in flight or kept: the same answer
export function loadThumb(item, want = "thumb", rotate = 0) {
  const key = thumbKey(item, want, rotate), hit = memo[want].get(key);
  if (hit) { keep(want, key, hit); return Promise.resolve(hit); }
  if (flying.has(key)) return flying.get(key);
  const p = new Promise((resolve) => waiting.push({ run: () => make(item, want, rotate), resolve }))
    .then((v) => { flying.delete(key); keep(want, key, v); return v; });
  flying.set(key, p); pump();
  return p;
}
export const forgetThumbs = () => { memo.thumb.clear(); memo.view.clear(); };
