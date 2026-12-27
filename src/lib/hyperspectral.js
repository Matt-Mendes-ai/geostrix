import { t as tr } from "./i18n.js"; // TASKS.csv #786
import { emptyBands } from "./spectralMatch.js"; // TASKS.csv #5929
// TASKS.csv #807 — absorption-feature maps from a hyperspectral GeoTIFF (EMIT, or any sensor with many narrow bands).
// Matt chose option (c) of the #805 / #807 review: no HDF5 / NetCDF reader in GeoStrix; the user cuts the EMIT L2A
// reflectance granule to the area as a multiband GeoTIFF with NASA's own tools, and GeoStrix maps the features.
// Broadband Sentinel-2 / Landsat see "a 2.2 micron absorption"; a hyperspectral sensor resolves WHERE it sits: the
// Al-OH minimum moves from ~2160-2180 nm (kaolinite, alunite, paragonite) through ~2200 (muscovite / sericite) to
// ~2210-2225 nm (phengite, Al-poor white mica) - the classic white-mica chemistry vector around porphyry systems.
//
// Method (standard; e.g. van der Meer 2004, ITC; the hull approach in Clark & Roush 1984): per pixel, over a window
// around the feature, divide the reflectance by its upper convex hull (continuum removal), take the depth 1 - min(CR)
// and the wavelength of the minimum refined by a parabola through it and its two neighbours. A depth under minDepth
// is "no feature": the wavelength is left blank there (a wavelength of noise would colour the map as strongly as a
// real one). Written from the method; pyGMI's GPL code (rsense/hyperspec.py) was not used.

export const FEATURES = {
  aloh2200: { label: "Al-OH 2200 nm (white mica, clays)", lo: 2120, hi: 2260, what: "Depth: absorption strength. Wavelength: ≈ 2165 kaolinite / alunite, ≈ 2195-2205 muscovite (sericite), 2210-2225 phengitic (Al-poor) mica - a porphyry vector." },
  mgoh2330: { label: "Mg-OH / carbonate 2330 nm (chlorite, epidote, calcite)", lo: 2270, hi: 2390, what: "Depth: absorption strength. Wavelength: ≈ 2250 + 2330-2340 chlorite / epidote, ≈ 2335-2345 calcite, ≈ 2315-2325 dolomite / talc." },
  ferric900: { label: "Ferric iron 900 nm (hematite, goethite, jarosite)", lo: 750, hi: 1100, what: "Depth: absorption strength. Wavelength: ≈ 860-880 hematite, ≈ 900-930 goethite / jarosite." },
};

// TASKS.csv #5469 — {v, um} entries (um: true / false as written, null when no unit is given) to nm. Bare numbers all under 20 are
// micrometres; bare numbers under 20 beside others over 300 are two units in one list, which nothing can settle: refused, by band.
const MICRO = /^(u|µ|μ|micro)/i;
function toNm(list) {
  const nm = list.map(({ v, um }) => (um ? v * 1000 : v));
  if (list.every((x) => x.um === null) && nm.every((v) => v < 20)) return nm.map((v) => v * 1000);
  const low = list.flatMap((x, i) => (x.um === null && x.v < 20 ? [i + 1] : []));
  if (low.length && nm.some((v) => v > 300)) throw new Error(tr("µm mixed with nm in bands {list}.", { list: low.slice(0, 8).join(", ") + (low.length > 8 ? "…" : "") }));
  return nm;
}

// Wavelengths in nm from an ENVI header ("wavelength = { 381.0, 388.4, ... }"), or any comma / space separated list; an entry's own unit
// ("2.12 um"), else the header's "wavelength units". Returns [] when nothing numeric is found.
export function parseWavelengths(text) {
  const s = String(text || "");
  const m = s.match(/wavelength\s*=\s*\{([^}]*)\}/i);
  const units = m && s.match(/wavelength[ _]units\s*=\s*([^\r\n]+)/i)?.[1].trim();
  const def = units && /meter|metre|^[nuµμ]m$/i.test(units) ? MICRO.test(units) : null;
  const out = [];
  for (const t of (m ? m[1] : s).split(/[\s,;]+/).filter(Boolean)) {
    const u = t.match(/^(.*?)(nm|um|µm|μm)$/i);
    const v = u ? Number(u[1] || NaN) : Number(t);
    if (Number.isFinite(v)) out.push({ v, um: u ? MICRO.test(u[2]) : def });
    else if (u && !u[1] && out.length) out[out.length - 1].um = MICRO.test(u[2]); // "2.12 um"
  }
  return out.length ? toNm(out) : [];
}

// Per-band wavelengths from the GeoTIFF's GDAL metadata (what GDAL / rioxarray write): an item whose name contains
// "wavelength", else a number in the band description ("2201.6 nm", "Band 120 (2201.6)"). meta = [per band object].
// TASKS.csv #4993 — a description's number is a wavelength only with a unit, in parentheses after a label, or alone: "Band 1" ... "Band 10"
// were read as micrometres (1,000 to 10,000 nm); and a list of band numbers (1..N or 0..N-1) is not wavelengths
const descWavelength = (v) => {
  const s = String(v).trim();
  const unit = s.match(/(\d+(?:\.\d+)?)\s*(nm|um|µm)\b/i);
  if (unit) return parseFloat(unit[1]) * (/u|µ/i.test(unit[2]) ? 1000 : 1);
  const n = s.match(/\((\d+(?:\.\d+)?)\)\s*$/) || s.match(/^(\d+(?:\.\d+)?)$/);
  return n ? parseFloat(n[1]) : NaN;
};
export function wavelengthsFromGdalMetadata(meta) {
  const out = meta.map((m) => {
    if (!m) return { v: NaN };
    for (const [k, v] of Object.entries(m)) {
      if (!/wavelength/i.test(k) || !Number.isFinite(parseFloat(v))) continue;
      const u = String(v).match(/(nm|um|µm|μm|met(er|re)s?)\s*$/i)?.[1] || Object.entries(m).find(([n]) => /wavelength.*unit/i.test(n))?.[1];
      return { v: parseFloat(v), um: u ? MICRO.test(String(u).trim()) : null }; // #5469 — this band's unit
    }
    for (const [k, v] of Object.entries(m)) if (/desc/i.test(k)) { const w = descWavelength(v); if (Number.isFinite(w)) return { v: w, um: /(nm|um|µm)\b/i.test(v) ? false : null }; }
    return { v: NaN };
  });
  if (!out.every((x) => Number.isFinite(x.v))) return null;
  if (out.length > 1 && out.every((x, i) => x.um === null && x.v === i + out[0].v) && (out[0].v === 0 || out[0].v === 1)) return null; // band numbers (#4993)
  return toNm(out);
}

// The bands (0-based) inside the feature's window, in wavelength order
export function featureBands(wavelengths, feature) {
  const f = typeof feature === "string" ? FEATURES[feature] : feature;
  return wavelengths.map((w, i) => [w, i]).filter(([w]) => w >= f.lo && w <= f.hi).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
}

// Upper convex hull of (x, y) (x ascending), evaluated at every x
function hullAt(x, y) {
  const h = [];
  for (let i = 0; i < x.length; i++) {
    while (h.length >= 2) {
      const a = h[h.length - 2], b = h[h.length - 1];
      // drop b when it lies on or under the line a -> i
      if ((y[b] - y[a]) * (x[i] - x[a]) <= (y[i] - y[a]) * (x[b] - x[a])) h.pop(); else break;
    }
    h.push(i);
  }
  const out = new Float64Array(x.length);
  for (let s = 0; s < h.length - 1; s++) {
    const a = h[s], b = h[s + 1];
    for (let i = a; i <= b; i++) out[i] = y[a] + ((y[b] - y[a]) * (x[i] - x[a])) / (x[b] - x[a]);
  }
  return out;
}

// the distinct wavelengths in order, and the bands at each
function distinctBands(wlIn) {
  const order = Array.from(wlIn, (w, i) => [w, i]).filter(([w]) => Number.isFinite(w)).sort((a, b) => a[0] - b[0]);
  const wl = [], groups = [];
  for (const [w, i] of order) { if (wl.length && w === wl[wl.length - 1]) groups[groups.length - 1].push(i); else { wl.push(w); groups.push([i]); } }
  return { wl, groups };
}

// eigenvalues and eigenvectors (vectors[i] goes with values[i]) of a small symmetric matrix, by Jacobi rotations
function symmetricEigen(M) {
  const n = M.length, A = M.map((r) => Float64Array.from(r)), V = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0, diag = 0;
    for (let i = 0; i < n; i++) { diag += A[i][i] ** 2; for (let j = i + 1; j < n; j++) off += A[i][j] ** 2; }
    if (off <= 1e-20 * diag) break;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      if (!A[p][q]) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.hypot(th, 1)), c = 1 / Math.hypot(t, 1), s = t * c;
      for (let i = 0; i < n; i++) { const a = A[i][p], b = A[i][q]; A[i][p] = c * a - s * b; A[i][q] = s * a + c * b; }
      for (let i = 0; i < n; i++) { const a = A[p][i], b = A[q][i]; A[p][i] = c * a - s * b; A[q][i] = s * a + c * b; }
      for (let i = 0; i < n; i++) { const a = V[p][i], b = V[q][i]; V[p][i] = c * a - s * b; V[q][i] = s * a + c * b; }
    }
  }
  return { values: A.map((r, i) => r[i]), vectors: V };
}

// TASKS.csv #5470 — the noise of the window's bands, from the cube itself, and the depth it alone reaches. Each sampled spectrum is divided by
// its mean; what the mean spectrum and the ways the spectra really differ (depth, position, other minerals) leave
// over is noise. A second difference along the spectrum was tried first: a sharp real absorption read as many times the noise.
// Noise shared between neighbouring bands is read low. -> { sigma (relative), depth (97th percentile on featureless spectra) } | null
export const NOISE_MIN_BANDS = 14, NOISE_MIN_PIXELS = 100;
const NOISE_MIN_LEFT = 6;
export function noiseDepth(bands, wlIn, { isNoData = () => false, samples = 2000, trials = 1000 } = {}) {
  const { wl, groups } = distinctBands(wlIn), m = wl.length;
  if (m < NOISE_MIN_BANDS) return null;
  const n = bands[0].length, step = Math.max(1, Math.floor(n / samples)), X = [], pairs = [];
  const spectrum = (p) => { // a pixel's window divided by its mean, or null
    const y = new Float64Array(m);
    let ok = true, mean = 0;
    for (let b = 0; b < m && ok; b++) {
      for (const k of groups[b]) { const v = bands[k][p]; if (!(v > 0) || !Number.isFinite(v) || isNoData(v)) { ok = false; break; } y[b] += v / groups[b].length; }
      mean += y[b] / m;
    }
    return ok ? y.map((v) => v / mean) : null;
  };
  for (let p = 0; p < n && X.length < samples; p += step) {
    const x = spectrum(p);
    if (!x) continue;
    const next = p + 1 < n ? spectrum(p + 1) : null;
    if (next) { const e = x.map((v, i) => (v - next[i]) * Math.SQRT1_2); if (e.some((v) => v !== 0)) pairs.push(e); }
    X.push(x);
  }
  if (X.length < NOISE_MIN_PIXELS) return null;
  const mu = new Float64Array(m);
  for (const x of X) for (let i = 0; i < m; i++) mu[i] += x[i] / X.length;
  for (const x of X) for (let i = 0; i < m; i++) x[i] -= mu[i];
  const C = Array.from({ length: m }, () => new Float64Array(m));
  for (const x of X) for (let i = 0; i < m; i++) for (let j = i; j < m; j++) C[i][j] += x[i] * x[j];
  for (let i = 0; i < m; i++) for (let j = 0; j < i; j++) C[i][j] = C[j][i];
  // how many differences are real: the eigenvalues of pure noise lie close together (their top is (1 + sqrt(m / n))^2 of the middle one),
  // so every one standing above that is taken out. A scene so varied that fewer than NOISE_MIN_LEFT remain gets no figure.
  const { values, vectors } = symmetricEigen(C);
  const order = values.map((_, i) => i).sort((a, b) => values[b] - values[a]).slice(0, m - 1); // the last is the level the mean took out
  const edge = 1.15 * (1 + Math.sqrt(m / X.length)) ** 2;
  let k = 0;
  while (k < order.length && values[order[k]] > edge * values[order[k + ((order.length - k) >> 1)]]) k++;
  if (order.length - k < NOISE_MIN_LEFT) return { sigma: null, depth: null };
  const res = new Float64Array(X.length * m);
  X.forEach((x, p) => {
    for (let c = 0; c < k; c++) { const u = vectors[order[c]]; let d = 0; for (let i = 0; i < m; i++) d += u[i] * x[i]; for (let i = 0; i < m; i++) x[i] -= d * u[i]; }
    for (let i = 0; i < m; i++) res[p * m + i] = Math.abs(x[i]);
  });
  res.sort();
  const sigma = 1.4826 * res[res.length >> 1] * Math.sqrt(m / (m - k - 1)); // -1: the level taken out by the mean
  // featureless spectra through the map's own hull: the depth 97 in 100 of them stay under
  let seed = 5470;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const reach = (L) => { // L: the lower triangle that gives white noise the shape of the noise
    const flat = wl.map(() => new Float32Array(trials)), z = new Float64Array(m);
    for (let t = 0; t < trials; t++) {
      for (let i = 0; i < m; i++) z[i] = gauss();
      for (let i = 0; i < m; i++) { let v = 1; for (let j = 0; j <= i; j++) v += L[i][j] * z[j]; flat[i][t] = v; }
    }
    const d = featureMap(flat, wl, { minDepth: 0 }).depth.sort();
    return d[Math.floor(0.97 * (d.length - 1))];
  };
  const depth = reach(wl.map((_, i) => Float64Array.from({ length: m }, (__, j) => (i === j ? sigma : 0))));
  // the estimate above takes the noise as equal in every band and independent; where it is not, the figure comes out far too low. Neighbouring
  // pixels say what it really is (their ground mostly the same): a figure from their differences well above ours means say nothing. Ground
  // that changes from pixel to pixel reads the same way, and is silence too.
  return { sigma, depth: pairs.length >= NOISE_MIN_PIXELS && reach(cholesky(covariance(pairs, m))) * 0.9 <= depth ? depth : null };
}
// covariance of the pairs' differences, the twentieth that differ most left out (edges on the ground)
function covariance(pairs, m) {
  const size = pairs.map((e) => e.reduce((s, v) => s + v * v, 0)), top = Float64Array.from(size).sort()[Math.floor(0.95 * (size.length - 1))];
  const C = Array.from({ length: m }, () => new Float64Array(m));
  let k = 0;
  pairs.forEach((e, p) => { if (size[p] > top) return; k++; for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) C[i][j] += e[i] * e[j]; });
  for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) { C[i][j] /= k; C[j][i] = C[i][j]; }
  return C;
}
// lower-triangular L with L L^T = C (C positive semi-definite: a direction with nothing in it gets a zero column)
function cholesky(C) {
  const n = C.length, L = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let v = C[i][j];
    for (let k = 0; k < j; k++) v -= L[i][k] * L[j][k];
    L[i][j] = i === j ? Math.sqrt(Math.max(0, v)) : L[j][j] > 1e-12 ? v / L[j][j] : 0;
  }
  return L;
}

// bands: the window's bands (arrays, same order as wl); returns { depth, wavelength, valid, noFeature }
// TASKS.csv #4994 — bands at the same wavelength are averaged into one, in wavelength order (five bands all at 2,200 nm made the hull divide by a
// zero span: depth -Infinity, counted valid); the window needs five DISTINCT wavelengths, and only a finite depth counts as valid
export function featureMap(bands, wlIn, { isNoData = () => false, minDepth = 0.02 } = {}) {
  const { wl, groups } = distinctBands(wlIn);
  if (wl.length < 5) throw new Error(tr("Only {n} band(s) fall inside this feature's window: a hyperspectral file needs several (EMIT has ≈ 18 around 2200 nm).", { n: wl.length }));
  const n = bands[0].length, m = wl.length;
  const depth = new Float32Array(n), wavelength = new Float32Array(n);
  const y = new Float64Array(m);
  let valid = 0, noFeature = 0;
  for (let p = 0; p < n; p++) {
    let ok = true;
    for (let b = 0; b < m && ok; b++) {
      let s = 0;
      for (const k of groups[b]) { const v = bands[k][p]; if (!(v > 0) || !Number.isFinite(v) || isNoData(v)) { ok = false; break; } s += v; }
      y[b] = s / groups[b].length;
    }
    if (!ok) { depth[p] = NaN; wavelength[p] = NaN; continue; }
    const hull = hullAt(wl, y);
    let iMin = 0, cMin = Infinity;
    for (let b = 0; b < m; b++) { const c = y[b] / hull[b]; if (c < cMin) { cMin = c; iMin = b; } }
    const d = 1 - cMin;
    if (!Number.isFinite(d)) { depth[p] = NaN; wavelength[p] = NaN; continue; } // #4994
    depth[p] = d; valid++;
    if (d < minDepth || iMin === 0 || iMin === m - 1) { wavelength[p] = NaN; noFeature++; continue; }
    // parabola through the minimum and its neighbours (continuum-removed)
    const x0 = wl[iMin - 1], x1 = wl[iMin], x2 = wl[iMin + 1];
    const c0 = y[iMin - 1] / hull[iMin - 1], c1 = cMin, c2 = y[iMin + 1] / hull[iMin + 1];
    const den = (x0 - x1) * (x0 - x2) * (x1 - x2);
    const A = (x2 * (c1 - c0) + x1 * (c0 - c2) + x0 * (c2 - c1)) / den;
    const B = (x2 * x2 * (c0 - c1) + x1 * x1 * (c2 - c0) + x0 * x0 * (c1 - c2)) / den;
    const xv = A > 0 ? -B / (2 * A) : x1;
    wavelength[p] = xv >= x0 && xv <= x2 ? xv : x1;
  }
  return { depth, wavelength, valid, noFeature };
}

// TASKS.csv #5929 — the bands with no data (lib/spectralMatch.js), told from 64 x 64 pixels at three to five places of the file: enough to say
// what a reference covers before the map is made, which then goes by every pixel. A file that cannot be sampled has none
const SPOTS = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.75], [0.75, 0.25], [0.25, 0.75]];
export async function sampleEmptyBands(image, bands) {
  try {
    const W = image.getWidth(), H = image.getHeight(), noData = image.getGDALNoData(), parts = [];
    let lit = 0;
    for (let s = 0; s < SPOTS.length && (s < 3 || lit < 500); s++) {
      const at = (f, size) => Math.min(Math.max(0, size - 64), Math.floor(f * size)), x = at(SPOTS[s][0], W), y = at(SPOTS[s][1], H);
      const r = await image.readRasters({ window: [x, y, Math.min(W, x + 64), Math.min(H, y + 64)] });
      parts.push(r);
      for (let i = 0; i < r[0].length; i++) for (let b = 0; b < bands; b++) if (r[b][i] > 0) { lit++; break; }
    }
    return emptyBands(Array.from({ length: bands }, (_, b) => Float32Array.from(parts.flatMap((r) => Array.from(r[b])))), { isNoData: (v) => v === noData });
  } catch { return []; }
}

// TASKS.csv #4987 — a chosen cube's band count and wavelengths, read from the file: { bands, width, height, wl (nm per band, or null), empty (#5929) }
export async function readCubeInfo(f) {
  const { fromArrayBuffer } = await import("geotiff");
  const image = await (await fromArrayBuffer(await f.arrayBuffer())).getImage();
  const bands = image.getSamplesPerPixel() || 1, meta = [];
  if (bands >= 10) for (let b = 0; b < bands; b++) { let m = null; try { m = await image.getGDALMetadata(b); } catch { /* none */ } meta.push(m); }
  let wl = null, wlError = null;
  if (bands >= 10) try { wl = wavelengthsFromGdalMetadata(meta); } catch (e) { wlError = e.message; } // #5469 — a readable cube, a list to give by hand
  return { bands, width: image.getWidth(), height: image.getHeight(), wl, wlError, empty: bands >= 10 ? await sampleEmptyBands(image, bands) : [] };
}
// TASKS.csv #4987 — each read belongs to the pick that started it: choosing cube A, then B before A's read ended, left B selected with A's
// wavelengths. pick(f) reads it and calls onDone(f, info) / onError(e, f) only if no other file was picked meanwhile; guard() -> () => boolean,
// true while the file picked when it was called is still the one (a header file read for it)
export function cubePicker({ read, onDone, onError }) {
  let n = 0;
  return {
    pick: async (f) => { const mine = ++n; try { const info = await read(f); if (mine === n) onDone(f, info); } catch (e) { if (mine === n) onError(e, f); } },
    guard: () => { const mine = n; return () => mine === n; },
  };
}
