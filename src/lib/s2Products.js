// TASKS.csv #4826-#4828 — Sentinel-2 products ported from Grant Boxer, Sent2_Processing_Plugin v1.23.0 (used with his permission).
// Iron minerals after the Acid-MD Sentinel-2 study (Remote Sens. 2026, 18, 2240): the B4 / B3 ratio (Cudahy's limits) and the wavelength
// of the reflectance peak from a parabola through B3, B6 and B8A (Van der Werff & Van der Meer), with vegetation and water masked.
// Pure (no DOM) and loaded on demand. Bands are reflectance, NaN = no value.
import { t as tr } from "./i18n.js";
import { compileExpression, FE_LIMITS } from "./spectralIndices.js"; // FE_LIMITS: #4666
import { symmetricEigen } from "./geochemDomains.js";

export const FE_CLASSES = [
  { code: 0, name: "Unclassified", color: [200, 200, 200] },
  { code: 1, name: "Goethite", color: [255, 215, 0] },
  { code: 2, name: "Jarosite", color: [255, 140, 0] },
  { code: 3, name: "Hematite", color: [215, 25, 28] },
];
export const NO_CLASS = 255; // masked or no value
// TASKS.csv #5468 — the peak product only: the bands are there, but no peak can be read from them
export const NO_PEAK = { code: 4, name: "No peak", color: [96, 125, 139] };
const CLASS_CODE = { goethite: 1, jarosite: 2, hematite: 3 }; // the limits: FE_LIMITS (spectralIndices.js, #4666), the user's for a run

// {role: Float32Array} from a file's bands: mapping = {role: 1-based band}, conv converts a stored value to reflectance
export function reflectanceBands(bands, mapping, roles, { isNoData = () => false, conv = null } = {}) {
  const out = {};
  for (const r of roles) {
    const k = Number(mapping[r]) - 1;
    if (!(k >= 0 && k < bands.length)) throw new Error(tr("Band {r} is mapped to band {v}, but the file has {bands}.", { r, v: mapping[r], bands: bands.length }));
    const src = bands[k], a = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) {
      const raw = src[i];
      const v = raw > 0 && Number.isFinite(raw) && !isNoData(raw) ? (conv ? conv(raw) : raw) : NaN;
      a[i] = v > 0 ? v : NaN;
    }
    out[r] = a;
  }
  return out;
}

// The wavelength of the peak of the parabola through (560, a), (740, b), (865, c) nm, or NaN: TASKS.csv #5468.
// Only a curve that opens downward, with its vertex within x1-x3, is a peak. Grant Boxer's plugin v1.23.0 leaves out the curvature test by
// design; GeoStrix differs on purpose, so that a trough or an extrapolated wavelength is never named a mineral.
// Downward means b stands above the line from a to c by more than PEAK_DN: with reflectance stored in steps of 1/10000, rounding alone can
// move b against that line by one step (half for b, half for the line).
const PEAK_DN = 1e-4 + 1e-7; // the second term: a float32 value of exactly one step is still one step
export function parabolaPeak(a, b, c, x1 = 560, x2 = 740, x3 = 865) {
  if (!(b - (a + ((c - a) * (x2 - x1)) / (x3 - x1)) > PEAK_DN)) return NaN;
  const d1 = (x1 - x2) * (x1 - x3), d2 = (x2 - x1) * (x2 - x3), d3 = (x3 - x1) * (x3 - x2);
  const curve = a / d1 + b / d2 + c / d3;
  const x = ((a * (x2 + x3)) / d1 + (b * (x1 + x3)) / d2 + (c * (x1 + x2)) / d3) / (2 * curve);
  return x >= x1 && x <= x3 ? x : NaN;
}

export const IRON_ROLES = { ratio: ["B3", "B4"], peak: ["B3", "B6", "B8A"], mask: ["B3", "B4", "B8"] };

// -> { values (ratio, or peak nm; NaN = masked, no value or no peak), classes, masked, invalid, noPeak }; limits: FE_LIMITS's shape (#4666)
export function ironMinerals(b, { method = "ratio", mask = true, limits = FE_LIMITS } = {}) {
  const n = b.B3.length, values = new Float32Array(n), classes = new Uint8Array(n);
  const ranges = Object.entries(limits[method === "peak" ? "peak" : "ratio"]).map(([k, [lo, hi]]) => [lo, hi, CLASS_CODE[k]]);
  const [ndviLo, ndviHi] = limits.ndvi, ndwiMax = limits.ndwiMax;
  let masked = 0, invalid = 0, noPeak = 0;
  for (let i = 0; i < n; i++) {
    let v = method === "peak" ? parabolaPeak(b.B3[i], b.B6[i], b.B8A[i]) : b.B4[i] / b.B3[i];
    const bent = method === "peak" && !Number.isFinite(v) && Number.isFinite(b.B3[i] + b.B6[i] + b.B8A[i]); // #5468: bands there, no peak
    let why = Number.isFinite(v) || bent ? null : "invalid";
    if (!why && mask) {
      const nir = b.B8[i], red = b.B4[i], green = b.B3[i];
      const ndvi = (nir - red) / (nir + red), ndwi = (green - nir) / (green + nir);
      if (!Number.isFinite(ndvi) || !Number.isFinite(ndwi)) why = "invalid";
      else if (ndvi < ndviLo || ndvi > ndviHi || ndwi > ndwiMax) why = "masked";
    }
    if (why) { if (why === "masked") masked++; else invalid++; values[i] = NaN; classes[i] = NO_CLASS; continue; }
    values[i] = v;
    if (bent) { noPeak++; classes[i] = NO_PEAK.code; continue; }
    const f = Math.fround(v); // the limits are compared at the values' own precision: 0.9 in the file is 0.9
    classes[i] = ranges.find(([lo, hi]) => f >= Math.fround(lo) && f <= Math.fround(hi))?.[2] ?? 0;
  }
  return { values, classes, masked, invalid, noPeak };
}

// -> [r, g, b, alpha] Float32Arrays for the raster path
export function classPicture(classes) {
  const n = classes.length, out = [0, 1, 2, 3].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    const c = classes[i] === NO_PEAK.code ? NO_PEAK : FE_CLASSES[classes[i]];
    if (!c) continue; // NO_CLASS: transparent
    out[0][i] = c.color[0]; out[1][i] = c.color[1]; out[2][i] = c.color[2]; out[3][i] = 255;
  }
  return out;
}

// TASKS.csv #4827 — three channels as 8-bit red, green, blue, each stretched between its own 0.05 and 99.5 percentiles (the plugin's), alpha 0
// where a channel has no value. -> [r, g, b, alpha] Float32Arrays
export function rgbComposite(channels, lo = 0.05, hi = 99.5) {
  const n = channels[0].length, alpha = new Float32Array(n).fill(255);
  const out = channels.map((c) => {
    const step = Math.max(1, Math.floor(n / 1e6)), sample = [];
    for (let i = 0; i < n; i += step) if (Number.isFinite(c[i])) sample.push(c[i]);
    const s = Float32Array.from(sample).sort();
    const at = (p) => { const x = (p / 100) * (s.length - 1), k = Math.floor(x); return s.length ? s[k] + (x - k) * (s[Math.min(s.length - 1, k + 1)] - s[k]) : 0; };
    const a = at(lo), span = at(hi) - a, byte = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(c[i])) { alpha[i] = 0; continue; }
      byte[i] = Math.round(Math.min(255, Math.max(0, ((c[i] - a) / (span > 0 ? span : 1)) * 255)));
    }
    return byte;
  });
  for (let i = 0; i < n; i++) if (!alpha[i]) for (const c of out) c[i] = 0;
  return [...out, alpha];
}

// TASKS.csv #4828 — covariance PCA of the bands (the plugin's: statistics from at most ~2048 x 2048 pixels, those with every band).
export const PCA_BANDS = ["B2", "B3", "B4", "B6", "B8", "B8A", "B11", "B12"];

export function pcaFit(bands, { maxSample = 2048 * 2048 } = {}) {
  const d = bands.length, n = bands[0].length, step = Math.max(1, Math.floor(n / maxSample));
  const mean = new Array(d).fill(0), C = Array.from({ length: d }, () => new Array(d).fill(0)), x = new Array(d);
  let used = 0;
  const read = (i) => { for (let k = 0; k < d; k++) { x[k] = bands[k][i]; if (!Number.isFinite(x[k])) return false; } return true; };
  for (let i = 0; i < n; i += step) if (read(i)) { used++; for (let k = 0; k < d; k++) mean[k] += x[k]; }
  if (used < d * 10) throw new Error(tr("Too few pixels with every band ({n}).", { n: used }));
  for (let k = 0; k < d; k++) mean[k] /= used;
  for (let i = 0; i < n; i += step) if (read(i)) for (let p = 0; p < d; p++) for (let q = p; q < d; q++) C[p][q] += (x[p] - mean[p]) * (x[q] - mean[q]);
  for (let p = 0; p < d; p++) for (let q = p; q < d; q++) { C[p][q] /= used - 1; C[q][p] = C[p][q]; }
  const { values, vectors } = symmetricEigen(C);
  const eigenvalues = values.map((v) => Math.max(0, v)), total = eigenvalues.reduce((s, v) => s + v, 0);
  const percent = eigenvalues.map((v) => (total > 0 ? (100 * v) / total : 0));
  let sum = 0;
  const cumulative = percent.map((v) => (sum += v));
  // a component's sign is arbitrary: its largest loading is made positive
  const loadings = vectors.map((v) => { const top = v.reduce((b, c) => (Math.abs(c) > Math.abs(b) + 1e-9 ? c : b), 0); return top < 0 ? v.map((c) => -c) : v.slice(); });
  return { mean, loadings, eigenvalues, percent, cumulative, used };
}

// -> [PC1 values, ... PCk values]; NaN where a band has no value
export function pcaScores(bands, fit, k) {
  const d = bands.length, n = bands[0].length;
  return Array.from({ length: k }, (_, c) => {
    const out = new Float32Array(n), v = fit.loadings[c];
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let b = 0; b < d; b++) s += (bands[b][i] - fit.mean[b]) * v[b];
      out[i] = s; // a missing band makes the sum NaN
    }
    return out;
  });
}

// the table's rows (export text stays English)
export function pcaCsvRows(pca) {
  const names = pca.bands || PCA_BANDS;
  return [["component", "eigenvalue", "variance %", "cumulative %", ...names],
    ...pca.eigenvalues.map((e, i) => [`PC${i + 1}`, +e.toPrecision(6), +pca.percent[i].toFixed(3), +pca.cumulative[i].toFixed(3), ...pca.loadings[i].map((l) => +l.toFixed(5))])];
}

// the rasters a product preset makes: { suffix (of the raster's name), make(bands) -> values or { rgba }, legend }
export function productOutputs(preset, { mask = true, components = 4, limits = FE_LIMITS } = {}) {
  if (preset.pca) { // TASKS.csv #4828 — one fit, on the first read; each component is its own raster
    const k = Math.min(PCA_BANDS.length, Math.max(2, Math.round(Number(components) || 4)));
    let fit = null;
    const cols = (b) => PCA_BANDS.map((r) => b[r]);
    return Array.from({ length: k }, (_, i) => ({
      suffix: `PC${i + 1}`,
      make: (b) => { fit ||= pcaFit(cols(b)); return pcaScores(cols(b), fit, i + 1)[i]; },
      meta: () => ({ pca: { bands: PCA_BANDS, mean: fit.mean, loadings: fit.loadings, eigenvalues: fit.eigenvalues, percent: fit.percent, cumulative: fit.cumulative } }),
    }));
  }
  if (preset.rgb) { // TASKS.csv #4827 — three ratios or bands as red, green, blue
    const fns = preset.rgb.map((x) => compileExpression(x, preset.uses).fn);
    return [{ suffix: "", make: (b) => {
      const n = b[preset.uses[0]].length, env = {}, channels = fns.map(() => new Float32Array(n));
      for (let i = 0; i < n; i++) { for (const r of preset.uses) env[r] = b[r][i]; fns.forEach((fn, k) => { channels[k][i] = fn(env); }); }
      return { rgba: rgbComposite(channels) };
    } }];
  }
  if (!preset.femin) return [];
  const run = (b) => ironMinerals(b, { method: preset.femin, mask, limits });
  // #4666 — what this run's classes used, kept on the raster (spectralIndex.limits)
  const method = preset.femin === "peak" ? "peak" : "ratio";
  const used = () => ({ limits: { [method]: JSON.parse(JSON.stringify(limits[method])), ...(mask ? { ndvi: [...limits.ndvi], ndwiMax: limits.ndwiMax } : {}) } });
  const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  return [
    { suffix: preset.femin === "peak" ? "nm" : "B4 / B3", make: (b) => run(b).values, meta: used },
    { suffix: "classes", make: (b) => ({ rgba: classPicture(run(b).classes) }), legend: { units: (method === "peak" ? [...FE_CLASSES, NO_PEAK] : FE_CLASSES).map((c) => ({ name: c.name, color: hex(c.color) })) }, meta: used },
  ];
}
