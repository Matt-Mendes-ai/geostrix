// TASKS.csv #5927 — a hyperspectral GeoTIFF looked at before anything is imported: a picture of it, and the spectrum of a pixel read from the
// file itself, so a click is a column and a row of the original. Columns and rows here are north-up (col 0 west, row 0 north) whichever way
// the file runs (#4734). Read by parts: the picture row of tiles by row of tiles, a pixel from its own tile. In a worker (cubeClient).
import { openTiff, rasterAreaBbox, tiffTurn, epsgFromGeoKeys } from "./raster.js";
import { wavelengthsFromGdalMetadata, sampleEmptyBands } from "./hyperspectral.js";
import { currentLanguage, currentDictionary } from "./i18n.js";

const attempt = (f, or) => { try { return f(); } catch { return or; } };

// what the file says: { bands, width, height, wl, wlError, bbox (null: not placed), epsg (null: not said) }
export async function openCube(file) {
  const image = await (await openTiff(file)).getImage(), bands = image.getSamplesPerPixel() || 1, meta = [];
  if (bands >= 10) for (let b = 0; b < bands; b++) { let m = null; try { m = await image.getGDALMetadata(b); } catch { /* none */ } meta.push(m); }
  let wl = null, wlError = null;
  if (bands >= 10) try { wl = wavelengthsFromGdalMetadata(meta); } catch (e) { wlError = e.message; } // #5469 — a readable cube, a list to give by hand
  const box = attempt(() => rasterAreaBbox(image), null), noData = attempt(() => image.getGDALNoData(), null);
  const info = { bands, width: image.getWidth(), height: image.getHeight(), wl, wlError, bbox: box?.every(Number.isFinite) ? box : null, epsg: attempt(() => epsgFromGeoKeys(image.getGeoKeys()), null) };
  return { image, info, turn: attempt(() => tiffTurn(image), {}), missing: (v) => !Number.isFinite(v) || v === noData };
}

export const VIEWS = { natural: [660, 560, 480], swir: [2200, 1650, 860] };
const NEAR = 60; // nm: a band further off is another colour
// the three bands of a view (indices), none of them empty; null when the file has no such bands
export function viewBands(wl, view, empty = []) {
  const no = new Set(empty);
  const near = VIEWS[view].map((w) => wl.reduce((best, v, i) => (!no.has(i) && (best < 0 || Math.abs(v - w) < Math.abs(wl[best] - w)) ? i : best), -1));
  return near.every((i, k) => i >= 0 && Math.abs(wl[i] - VIEWS[view][k]) <= NEAR) ? near : null;
}

// the pictures of both views from one pass of the file, at most `side` pixels long, each { data: RGBA, width, height, step: file pixels to one of its own } or null. A colour runs from its
// band's 2nd to its 98th percentile; a pixel with no reading in any of the three is clear.
export async function cubePictures(cube, wl, empty = [], side = 900) {
  const { image, turn, missing } = cube, { width: W, height: H } = cube.info;
  const views = Object.keys(VIEWS).map((v) => viewBands(wl, v, empty)), want = [...new Set(views.flatMap((v) => v || []))];
  if (!want.length) return Object.fromEntries(Object.keys(VIEWS).map((v) => [v, null]));
  const step = Math.max(1, Math.ceil(Math.max(W, H) / side)), w = Math.ceil(W / step), h = Math.ceil(H / step), half = step >> 1;
  const colOf = Array.from({ length: w }, (_, i) => { const c = Math.min(W - 1, i * step + half); return turn.flipX ? W - 1 - c : c; }), rowOf = Array.from({ length: h }, (_, j) => { const r = Math.min(H - 1, j * step + half); return turn.flipY ? H - 1 - r : r; }); // the file's column and row of each of the picture's
  const bands = want.map(() => new Float32Array(w * h).fill(NaN)), rows = Math.max(1, image.getTileHeight() || 1), deep = rows * Math.max(1, Math.ceil(64 / rows));
  for (let y0 = 0; y0 < H; y0 += deep) {
    const y1 = Math.min(H, y0 + deep), at = rowOf.flatMap((y, j) => (y >= y0 && y < y1 ? [[j, y]] : []));
    if (!at.length) continue;
    const got = await image.readRasters({ window: [0, y0, W, y1], samples: want });
    got.forEach((a, k) => at.forEach(([j, y]) => { for (let i = 0; i < w; i++) { const v = a[(y - y0) * W + colOf[i]]; bands[k][j * w + i] = missing(v) ? NaN : v; } }));
  }
  const drawn = new Map(want.map((b, k) => {
    const s = Float32Array.from(bands[k].filter(Number.isFinite)).sort(), lo = s[Math.floor(0.02 * (s.length - 1))], hi = s[Math.floor(0.98 * (s.length - 1))];
    return [b, { a: bands[k], lo, hi, none: -Math.max(1e-6, Math.abs(hi)) }]; // none: a "no data" the file does not declare (-9999)
  }));
  return Object.fromEntries(Object.keys(VIEWS).map((name, n) => {
    if (!views[n]) return [name, null];
    const rgb = views[n].map((b) => drawn.get(b)), data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      if (rgb.every((c) => !(c.a[i] > c.none))) continue;
      rgb.forEach((c, k) => { data[i * 4 + k] = 255 * Math.min(1, Math.max(0, ((c.a[i] || 0) - c.lo) / (c.hi - c.lo || 1))) ** 0.85; });
      data[i * 4 + 3] = 255;
    }
    return [name, { data, width: w, height: h, step }];
  }));
}

// the k x k pixels round (col, row), k 1 or 3 -> { asked: k * k, spectra: one Float32Array per pixel with data }. A reading that is missing, or in an empty band, is NaN
export async function cubePixels(cube, col, row, k = 1, empty = []) {
  const { image, turn, missing } = cube, { width: W, height: H, bands } = cube.info, r = k >> 1, no = new Set(empty);
  const c = turn.flipX ? W - 1 - col : col, y = turn.flipY ? H - 1 - row : row;
  const got = await image.readRasters({ window: [Math.max(0, c - r), Math.max(0, y - r), Math.min(W, c + r + 1), Math.min(H, y + r + 1)] }), spectra = [];
  for (let i = 0; i < got[0].length; i++) {
    const s = Float32Array.from({ length: bands }, (_, b) => (no.has(b) || missing(got[b][i]) ? NaN : got[b][i]));
    if (s.some((v) => v > 0)) spectra.push(s);
  }
  return { asked: k * k, spectra };
}
// band by band over the pixels -> { mean, lo, hi } (NaN where none has a reading)
export function spectraMean(spectra) {
  const n = spectra[0]?.length || 0, mean = new Float32Array(n).fill(NaN), lo = mean.slice(), hi = mean.slice();
  for (let b = 0; b < n; b++) {
    let s = 0, m = 0;
    for (const p of spectra) { const v = p[b]; if (!Number.isFinite(v)) continue; s += v; m++; if (!(lo[b] <= v)) lo[b] = v; if (!(hi[b] >= v)) hi[b] = v; }
    if (m) mean[b] = s / m;
  }
  return { mean, lo, hi };
}

// one file's reader: what the worker runs, and the page without one
export function cubeReader(file) {
  let cube = null;
  return {
    open: async () => { cube = await openCube(file); return cube.info; },
    empty: async () => (cube.info.bands >= 10 ? sampleEmptyBands(cube.image, cube.info.bands) : []),
    pictures: async (wl, empty) => cubePictures(cube, wl, empty),
    pixels: async (col, row, k, empty) => cubePixels(cube, col, row, k, empty),
  };
}
// the same calls answered by a worker (makeWorker: tests); close() stops whatever it is doing, and its calls are never answered
export function cubeClient(file, { makeWorker = null } = {}) {
  let w = null, here = null, n = 0;
  const wait = new Map(), page = () => (here ||= cubeReader(file));
  try { w = makeWorker ? makeWorker() : new Worker(new URL("./cubeView.worker.js", import.meta.url), { type: "module" }); } catch { w = null; }
  if (w) {
    w.onmessage = ({ data: d }) => { const p = wait.get(d.id); wait.delete(d.id); if (d.error) p?.reject(new Error(d.error)); else p?.resolve(d.res); };
    w.onerror = (e) => { // it could not run: the page does what is still asked for
      e?.preventDefault?.();
      const left = [...wait.values()]; w.terminate?.(); w = null; wait.clear();
      (async () => { if (left.length && left[0].op !== "open") await page().open(); for (const p of left) await page()[p.op](...p.args).then(p.resolve, p.reject); })();
    };
    w.postMessage({ file, lang: { code: currentLanguage(), dict: currentDictionary() } });
  }
  const call = (op) => async (...args) => (w ? new Promise((resolve, reject) => { wait.set(++n, { op, args, resolve, reject }); w.postMessage({ id: n, op, args }); }) : page()[op](...args));
  return { open: call("open"), empty: call("empty"), pictures: call("pictures"), pixels: call("pixels"), close: () => { w?.terminate?.(); wait.clear(); } };
}
