// TASKS.csv #4826-#4828 — Sentinel-2 products ported from Grant Boxer, Sent2_Processing_Plugin v1.23.0 (used with his permission).
// Iron minerals after the Acid-MD Sentinel-2 study (Remote Sens. 2026, 18, 2240): the B4 / B3 ratio (Cudahy's limits) and the wavelength
// of the reflectance peak from a parabola through B3, B6 and B8A (Van der Werff & Van der Meer), with vegetation and water masked.
// Pure (no DOM) and loaded on demand. Bands are reflectance, NaN = no value.
import { t as tr } from "./i18n.js";
import { compileExpression } from "./spectralIndices.js";

export const FE_CLASSES = [
  { code: 0, name: "Unclassified", color: [200, 200, 200] },
  { code: 1, name: "Goethite", color: [255, 215, 0] },
  { code: 2, name: "Jarosite", color: [255, 140, 0] },
  { code: 3, name: "Hematite", color: [215, 25, 28] },
];
export const NO_CLASS = 255; // masked or no value
const RATIO_RANGES = [[0.6, 0.9, 1], [1.8, 2.1, 2], [3.3, 3.5, 3]];
const PEAK_RANGES = [[775, 785, 1], [730, 740, 2], [845, 855, 3]]; // 780, 735 and 850 nm, +- 5 nm
const NDVI_RANGE = [0, 0.3], NDWI_MAX = 0; // kept: bare or sparse ground that is not water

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

// the vertex of the parabola through (560, a), (740, b), (865, c) nm; NaN when the three are on a line
export function parabolaPeak(a, b, c, x1 = 560, x2 = 740, x3 = 865) {
  const d1 = (x1 - x2) * (x1 - x3), d2 = (x2 - x1) * (x2 - x3), d3 = (x3 - x1) * (x3 - x2);
  const curve = a / d1 + b / d2 + c / d3;
  if (!(Math.abs(curve) > 1e-10)) return NaN; // reflectance per nm^2: a real peak bends by ~1e-6
  return ((a * (x2 + x3)) / d1 + (b * (x1 + x3)) / d2 + (c * (x1 + x2)) / d3) / (2 * curve);
}

export const IRON_ROLES = { ratio: ["B3", "B4"], peak: ["B3", "B6", "B8A"], mask: ["B3", "B4", "B8"] };

// -> { values (ratio, or peak nm; NaN = masked or no value), classes, masked, invalid }
export function ironMinerals(b, { method = "ratio", mask = true } = {}) {
  const n = b.B3.length, values = new Float32Array(n), classes = new Uint8Array(n);
  const ranges = method === "peak" ? PEAK_RANGES : RATIO_RANGES;
  let masked = 0, invalid = 0;
  for (let i = 0; i < n; i++) {
    let v = method === "peak" ? parabolaPeak(b.B3[i], b.B6[i], b.B8A[i]) : b.B4[i] / b.B3[i];
    let why = Number.isFinite(v) ? null : "invalid";
    if (!why && mask) {
      const nir = b.B8[i], red = b.B4[i], green = b.B3[i];
      const ndvi = (nir - red) / (nir + red), ndwi = (green - nir) / (green + nir);
      if (!Number.isFinite(ndvi) || !Number.isFinite(ndwi)) why = "invalid";
      else if (ndvi < NDVI_RANGE[0] || ndvi > NDVI_RANGE[1] || ndwi > NDWI_MAX) why = "masked";
    }
    if (why) { if (why === "masked") masked++; else invalid++; values[i] = NaN; classes[i] = NO_CLASS; continue; }
    values[i] = v;
    const f = Math.fround(v); // the limits are compared at the values' own precision: 0.9 in the file is 0.9
    classes[i] = ranges.find(([lo, hi]) => f >= Math.fround(lo) && f <= Math.fround(hi))?.[2] ?? 0;
  }
  return { values, classes, masked, invalid };
}

// -> [r, g, b, alpha] Float32Arrays for the raster path
export function classPicture(classes) {
  const n = classes.length, out = [0, 1, 2, 3].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    const c = FE_CLASSES[classes[i]];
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

// the rasters a product preset makes: { suffix (of the raster's name), make(bands) -> values or { rgba }, legend }
export function productOutputs(preset, { mask = true } = {}) {
  if (preset.rgb) { // TASKS.csv #4827 — three ratios or bands as red, green, blue
    const fns = preset.rgb.map((x) => compileExpression(x, preset.uses).fn);
    return [{ suffix: "", make: (b) => {
      const n = b[preset.uses[0]].length, env = {}, channels = fns.map(() => new Float32Array(n));
      for (let i = 0; i < n; i++) { for (const r of preset.uses) env[r] = b[r][i]; fns.forEach((fn, k) => { channels[k][i] = fn(env); }); }
      return { rgba: rgbComposite(channels) };
    } }];
  }
  if (!preset.femin) return [];
  const run = (b) => ironMinerals(b, { method: preset.femin, mask });
  const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  return [
    { suffix: preset.femin === "peak" ? "nm" : "B4 / B3", make: (b) => run(b).values },
    { suffix: "classes", make: (b) => ({ rgba: classPicture(run(b).classes) }), legend: { units: FE_CLASSES.map((c) => ({ name: c.name, color: hex(c.color) })) } },
  ];
}
