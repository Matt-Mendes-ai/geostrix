// TASKS.csv #4660 (Codex audit 06, GS-38) — the Maps plan's decoded raster pictures. The plan kept them in a Map that dropped the
// oldest entry past 64 and asked for every visible raster on each redraw: with 65 or more visible, each miss evicted the next one
// needed (260 loads in four draws, none ready) and every load asked for one more redraw, for ever. Here:
//   - only the rasters in view are asked for (the plan culls with inView);
//   - an entry asked for in the current frame is never evicted while the frame lasts; release() hands one back once it is composed;
//   - pictures not used in the frame are evicted, least recently used first, only while the decoded bytes exceed the budget;
//   - at most maxPending decodes run at once, and none starts while the frame's pictures already hold more than the budget;
//   - a picture still decoding counts at the size it will have (#5642): beside another decode, one starts only if all of them fit;
//   - when the visible pictures alone exceed the budget, planRasterFrame paints them in order into a staging canvas over several
//     frames, releasing each once painted, so memory stays near the budget and every picture still appears;
//   - a failed decode is not retried (until clear()); listeners are told once per finished decode and are removed by the function
//     subscribe() returns; clear() (a project closed) cancels the decodes still running.
// Pure: the decode is the injected load(url, keyColour, done(img, bytes), fail) -> cancel; loadPlanImage is the browser one.

import { b64ToBytes } from "./base64.js";

export const PLAN_IMAGE_BUDGET = 512 * 1024 * 1024; // decoded bytes (RGBA): 32 pictures of 2048 x 2048, 8 of 4096 x 4096
export const PLAN_IMAGE_PENDING = 6;

// a raster box [minX, minY, maxX, maxY] meets the view box (same form)
export const inView = (b, v) => !!b && !!v && b[0] <= v[2] && b[2] >= v[0] && b[1] <= v[3] && b[3] >= v[1];

// TASKS.csv #5642 — the decoded bytes (RGBA) of a PNG or WebP data URL, read from its header: null when it cannot be told
export function dataUrlBytes(url) {
  const m = typeof url === "string" ? /^data:image\/(png|webp);base64,/.exec(url.slice(0, 40)) : null;
  if (!m) return null;
  let b;
  try { b = b64ToBytes(url.slice(m[0].length, m[0].length + 40)); } catch { return null; }
  if (b.length < 30) return null;
  const n = (at, len, big = false) => { let v = 0; for (let i = 0; i < len; i++) v = v * 256 + b[at + (big ? i : len - 1 - i)]; return v; };
  const kind = String.fromCharCode(...b.subarray(12, 16));
  let w = 0, h = 0;
  if (m[1] === "png" && kind === "IHDR") { w = n(16, 4, true); h = n(20, 4, true); }
  else if (kind === "VP8X") { w = n(24, 3) + 1; h = n(27, 3) + 1; }
  else if (kind === "VP8L") { const v = n(21, 4); w = (v % 16384) + 1; h = (Math.floor(v / 16384) % 16384) + 1; }
  else if (kind === "VP8 ") { w = n(26, 2) % 16384; h = n(28, 2) % 16384; }
  return w > 0 && h > 0 ? w * h * 4 : null;
}

export function createPlanImageCache({ budget = PLAN_IMAGE_BUDGET, maxPending = PLAN_IMAGE_PENDING, load, sizeOf = dataUrlBytes } = {}) {
  const entries = new Map(); // key -> { state: "loading" | "ready" | "failed", img, bytes, used, cancel }
  const sizes = new Map(); // key -> decoded bytes, remembered after an eviction while the raster is still listed (the staging decision)
  const listeners = new Set();
  let frame = 0, pending = 0, pendingBytes = 0, largest = 0, bytes = 0, inUse = 0, loads = 0, refused = false, frameKeys = null;
  const notify = () => { for (const f of [...listeners]) f(); };
  const settle = (e) => { pending--; pendingBytes -= e.reserved; e.cancel = null; };
  // what a picture will take once decoded: as it was, else its header's word, else the largest seen (none yet: an eighth of the budget, 4096 x 4096)
  const expected = (key, url) => sizes.get(key) || sizeOf(url) || largest || budget / 8;

  function begin() { frame++; inUse = 0; refused = false; frameKeys = null; }
  // alone, a picture starts while what is held is within the budget (so one larger than the room left still comes); beside others, all must fit
  function canStart(key, url) { return pending < maxPending && inUse <= budget && (pending === 0 || inUse + pendingBytes + expected(key, url) <= budget); }
  const has = (key) => entries.has(key);
  function get(key, url, keyColour) {
    let e = entries.get(key);
    if (e) {
      if (e.used !== frame) { e.used = frame; if (e.state === "ready") inUse += e.bytes; }
      return e.state === "ready" ? e.img : null;
    }
    if (!canStart(key, url)) { refused = refused || inUse > budget; return null; } // asked again on a later frame
    e = { state: "loading", img: null, bytes: 0, used: frame, cancel: null, reserved: expected(key, url) };
    entries.set(key, e); pending++; pendingBytes += e.reserved; loads++;
    const live = () => entries.get(key) === e && e.state === "loading";
    e.cancel = load(url, keyColour, (img, b) => {
      if (!live()) return;
      settle(e);
      e.state = "ready"; e.img = img; e.bytes = Number.isFinite(b) && b > 0 ? b : 0; bytes += e.bytes; sizes.set(key, e.bytes); largest = Math.max(largest, e.bytes);
      notify();
    }, () => {
      if (!live()) return;
      settle(e);
      e.state = "failed";
      notify();
    }) || null;
    return null;
  }
  function failed(key) { return entries.get(key)?.state === "failed"; }
  // a picture composed into the staging canvas: no longer held for this frame
  function release(key) {
    const e = entries.get(key);
    if (e && e.used === frame) { e.used = frame - 1; if (e.state === "ready") inUse -= e.bytes; }
  }
  // the decoded bytes known for these keys (a key never decoded counts 0); remembers them as the frame's list
  function knownBytes(keys) {
    frameKeys = new Set(keys);
    let s = 0;
    for (const k of keys) s += sizes.get(k) || 0;
    return s;
  }
  function end() {
    if (bytes + pendingBytes > budget) { // #5642 — room is made for what is still decoding too
      const idle = [...entries].filter(([, e]) => e.state === "ready" && e.used !== frame).sort((a, b) => a[1].used - b[1].used);
      for (const [k, e] of idle) { if (bytes + pendingBytes <= budget) break; entries.delete(k); bytes -= e.bytes; }
    }
    if (frameKeys) for (const k of sizes.keys()) if (!entries.has(k) && !frameKeys.has(k)) sizes.delete(k);
  }
  function subscribe(f) { listeners.add(f); return () => { listeners.delete(f); }; }
  function clear() {
    for (const e of entries.values()) if (e.state === "loading") e.cancel?.();
    entries.clear(); sizes.clear();
    pending = 0; pendingBytes = 0; largest = 0; bytes = 0; inUse = 0;
  }
  const stats = () => ({ entries: entries.size, bytes, pending, loads, inUse, refused, listeners: listeners.size });
  return { budget, begin, canStart, has, get, failed, release, knownBytes, end, subscribe, clear, stats };
}

// One frame of raster pictures. list: the visible rasters in drawing order [{ key, url, keyColour }].
// -> { staged: false, images: Map key -> img, again } : draw each picture where it belongs (again: ask for one more frame now, the
//      budget was reached with nothing decoding, so the next frame stages)
// -> { staged: true, stage, complete } : the pictures are painted, in order, into stage.target by compose(r, img, target); draw the
//      target. stage carries over between frames while sig (the view and the rasters) stays the same.
export function planRasterFrame(cache, list, { sig = "", stage = null, makeStage = () => null, compose = () => {} } = {}) {
  cache.begin();
  const staged = list.length > 0 && cache.knownBytes(list.map((r) => r.key)) > cache.budget;
  if (!staged) {
    const images = new Map();
    const ask = (r) => { const img = cache.get(r.key, r.url, r.keyColour); if (img) images.set(r.key, img); };
    for (const r of list) if (cache.has(r.key)) ask(r); // #5642 — what is held is counted before anything new starts
    for (const r of list) if (!images.has(r.key)) ask(r);
    const st = cache.stats();
    cache.end();
    return { staged: false, images, stage: null, again: st.refused && st.pending === 0, complete: list.every((r) => images.has(r.key) || cache.failed(r.key)) };
  }
  const s = stage && stage.sig === sig ? stage : { sig, next: 0, target: makeStage() };
  while (s.next < list.length) {
    const r = list[s.next];
    const img = cache.get(r.key, r.url, r.keyColour);
    if (img) { compose(r, img, s.target); cache.release(r.key); s.next++; continue; }
    if (cache.failed(r.key)) { s.next++; continue; }
    // waiting for this one: start the next few too, within the budget
    for (let j = s.next + 1; j < list.length && (cache.has(list[j].key) || cache.canStart(list[j].key, list[j].url)); j++) cache.get(list[j].key, list[j].url, list[j].keyColour);
    break;
  }
  cache.end();
  return { staged: true, images: null, stage: s, again: false, complete: s.next >= list.length };
}

// the browser decode: an Image, keyed (#1623) when a transparent colour is set; bytes = width x height x 4. -> cancel
export function loadPlanImage(url, keyColour, done, fail, keyed) {
  const im = new Image();
  const off = () => { im.onload = null; im.onerror = null; };
  im.onload = () => {
    off();
    let img = im;
    try { if (keyColour && keyed) img = keyed(im, keyColour); } catch { fail(); return; }
    done(img, (img.naturalWidth || img.width || 0) * (img.naturalHeight || img.height || 0) * 4);
  };
  im.onerror = () => { off(); fail(); };
  im.src = url;
  return () => { off(); im.src = ""; };
}
