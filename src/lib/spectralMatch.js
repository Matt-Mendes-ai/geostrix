// TASKS.csv #2003 (in part) — the matching algorithms of a hyperspectral cube, pure: the spectral angle mapper (Kruse et al. 1993), the matched
// filter (the target's score along the background's whitened direction) and the RX anomaly detector (Mahalanobis distance from the background).
// A cube is read as `pixels`: an array of Float32Array / number[] spectra of equal length (bands), NaN or null for a masked pixel. No dependencies;
// the covariance is regularised by a small ridge so a rank-deficient cube (fewer pixels than bands, a constant band) still inverts.

const finite = (s) => { for (let k = 0; k < s.length; k++) if (!Number.isFinite(s[k])) return false; return true; };

// the angle (radians, 0 = the same shape whatever the brightness) between a pixel spectrum and a reference; NaN when either has no length
export function spectralAngle(s, ref) {
  let dot = 0, a = 0, b = 0;
  for (let k = 0; k < s.length; k++) { dot += s[k] * ref[k]; a += s[k] * s[k]; b += ref[k] * ref[k]; }
  if (!(a > 0) || !(b > 0)) return NaN;
  return Math.acos(Math.min(1, Math.max(-1, dot / Math.sqrt(a * b))));
}
// per pixel angle to the reference (NaN for a masked pixel) -> Float32Array
export function sam(pixels, ref) {
  const out = new Float32Array(pixels.length);
  for (let i = 0; i < pixels.length; i++) out[i] = pixels[i] && finite(pixels[i]) ? spectralAngle(pixels[i], ref) : NaN;
  return out;
}

// mean and covariance of the finite pixels (at most `max` of them, evenly spread), and the covariance's inverse (ridge = ridgeFrac x the mean variance)
// TASKS.csv #4995 — sampled among the VALID pixels: every step-th pixel by position landed only on missing ones under an alternating mask (no
// background), and a step of 1 took 39,999 under a cap of 20,000
export function background(pixels, { max = 20000, ridgeFrac = 1e-6 } = {}) {
  const ok = new Int32Array(pixels.length);
  let m = 0;
  for (let i = 0; i < pixels.length; i++) if (pixels[i] && finite(pixels[i])) ok[m++] = i;
  const take = Math.min(m, Math.max(1, Math.floor(max)));
  const used = new Array(take);
  for (let j = 0; j < take; j++) used[j] = pixels[ok[Math.floor(((j + 0.5) * m) / take)]];
  const n = used.length, B = used[0]?.length || 0;
  if (n < 2 || !B) return null;
  const mean = new Float64Array(B);
  for (const s of used) for (let k = 0; k < B; k++) mean[k] += s[k] / n;
  const cov = Array.from({ length: B }, () => new Float64Array(B));
  for (const s of used) for (let a = 0; a < B; a++) { const da = s[a] - mean[a]; for (let b = a; b < B; b++) cov[a][b] += (da * (s[b] - mean[b])) / (n - 1); }
  let tr = 0;
  for (let a = 0; a < B; a++) { tr += cov[a][a]; for (let b = 0; b < a; b++) cov[a][b] = cov[b][a]; }
  const ridge = Math.max(1e-12, (ridgeFrac * tr) / B);
  for (let a = 0; a < B; a++) cov[a][a] += ridge;
  return { mean, inv: invert(cov), n, bands: B };
}
// Gauss-Jordan inverse of a small square matrix (rows: Float64Array[]), partial pivoting
function invert(m) {
  const n = m.length, a = m.map((r, i) => { const x = new Float64Array(2 * n); x.set(r); x[n + i] = 1; return x; });
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c] || 1e-300;
    for (let k = 0; k < 2 * n; k++) a[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c]; if (f) for (let k = 0; k < 2 * n; k++) a[r][k] -= f * a[c][k]; }
  }
  return a.map((r) => r.slice(n));
}
const mul = (inv, v) => { const n = v.length, o = new Float64Array(n); for (let a = 0; a < n; a++) { let s = 0; for (let b = 0; b < n; b++) s += inv[a][b] * v[b]; o[a] = s; } return o; };

// RX: (x - mean)' Sigma^-1 (x - mean) per pixel (NaN for a masked one); large = unlike the background
export function rx(pixels, bg = background(pixels)) {
  const out = new Float32Array(pixels.length).fill(NaN);
  if (!bg) return out;
  const d = new Float64Array(bg.bands);
  for (let i = 0; i < pixels.length; i++) {
    const s = pixels[i];
    if (!s || !finite(s)) continue;
    for (let k = 0; k < bg.bands; k++) d[k] = s[k] - bg.mean[k];
    const w = mul(bg.inv, d);
    let q = 0; for (let k = 0; k < bg.bands; k++) q += d[k] * w[k];
    out[i] = q;
  }
  return out;
}
// matched filter: (x - mean)' Sigma^-1 (t - mean) / (t - mean)' Sigma^-1 (t - mean): 0 for the background, 1 for the target, per pixel
export function matchedFilter(pixels, target, bg = background(pixels)) {
  const out = new Float32Array(pixels.length).fill(NaN);
  if (!bg) return out;
  const t = new Float64Array(bg.bands);
  for (let k = 0; k < bg.bands; k++) t[k] = target[k] - bg.mean[k];
  const w = mul(bg.inv, t);
  let norm = 0; for (let k = 0; k < bg.bands; k++) norm += t[k] * w[k];
  if (!(norm > 0)) return out;
  for (let i = 0; i < pixels.length; i++) {
    const s = pixels[i];
    if (!s || !finite(s)) continue;
    let q = 0; for (let k = 0; k < bg.bands; k++) q += (s[k] - bg.mean[k]) * w[k];
    out[i] = q / norm;
  }
  return out;
}

// TASKS.csv #5929 — the bands with no data in them, though the file does not say so: EMIT keeps its water-vapour bands (about 1,320-1,440 and
// 1,770-1,970 nm) at about -0.01, other files at 0, at -100 (scaled integers) or blank. Taken for reflectance, they gave every pixel a matched
// filter of 0, the target too, and an angle of 24 degrees to its own mineral. No one number is looked for: a band is empty when at least
// EMPTY_SHARE of the voting pixels are zero, negative or missing there. A pixel votes when it is positive in at least half as many bands as the
// scene's best pixels (the 99th percentile), so ground outside the image, and open water, do not. In made-up scenes nine tenths in shadow, or
// nearly all water, a good band was at most 50 % empty; a water-vapour band with one pixel in twenty filled in was 95 % (test/emptyBands5929).
export const EMPTY_SHARE = 0.9;
export function emptyBands(bands, { isNoData = () => false } = {}) {
  const n = bands[0]?.length || 0, count = new Uint16Array(n), has = (v) => v > 0 && Number.isFinite(v) && !isNoData(v);
  for (const a of bands) for (let i = 0; i < n; i++) if (has(a[i])) count[i]++;
  const least = Uint16Array.from(count).sort()[Math.floor(0.99 * (n - 1))] / 2;
  if (!(least > 0)) return [];
  let votes = 0; for (let i = 0; i < n; i++) if (count[i] >= least) votes++;
  return bands.flatMap((a, k) => { let empty = 0; for (let i = 0; i < n; i++) if (count[i] >= least && !has(a[i])) empty++; return empty >= EMPTY_SHARE * votes ? [k] : []; });
}
// the bands a reference can be compared on: value = the reference at the cube's bands (NaN where it has none), empty = the bands with no data.
// -> { used: their indices, share: of the bands with data }
export function comparedBands(value, empty = []) {
  const no = new Set(empty), used = [];
  for (let k = 0; k < value.length; k++) if (!no.has(k) && Number.isFinite(value[k])) used.push(k);
  return { used, share: value.length > no.size ? used.length / (value.length - no.size) : 0 };
}
export const LEAST_BANDS = 8; // 80 % of the ten a cube must have

// ---- TASKS.csv #2003 (UI step) — a reference spectrum from pasted text, and the three maps on a cube read as one array per band ----
// parseSpectrum: lines of 'wavelength reflectance' (comma, tab, semicolon or space; a header line is skipped); wavelengths in micrometres
// (largest under 10) become nanometres. -> { wl: number[] (ascending, nm), value: number[] }, or null when fewer than 3 pairs
// TASKS.csv #4988 — each field is checked BEFORE it becomes a number (Number("") is 0: a blank reflectance read as 0 made a false absorption
// feature): a row with a wavelength and a blank or unreadable reflectance is a gap (NaN), kept so no band is interpolated across it; fewer
// than three measured pairs is still no spectrum
const numberOf = (tok) => (tok != null && tok !== "" && /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(tok) ? Number(tok) : NaN);
export function parseSpectrum(text) {
  const wl = [], value = [];
  let measured = 0;
  for (const line of String(text || "").split(/\r?\n/)) {
    const p = line.trim().split(/[\s,;]+/), w = numberOf(p[0]);
    if (!Number.isFinite(w)) continue; // a header or an empty line
    const v = numberOf(p[1]);
    wl.push(w); value.push(v);
    if (Number.isFinite(v)) measured++;
  }
  if (measured < 3) return null;
  let top = -Infinity; for (const w of wl) if (w > top) top = w; /* no Math.max(...spread): #371 */
  const um = top < 10, idx = wl.map((_, i) => i).sort((a, b) => wl[a] - wl[b]);
  return { wl: idx.map((i) => wl[i] * (um ? 1000 : 1)), value: idx.map((i) => value[i]) };
}
// the spectrum at the cube's band wavelengths by linear interpolation: NaN outside its own range and across a gap (#4988). -> { value: Float64Array,
// covered: share of bands with a value }
export function resampleSpectrum(ref, wl) {
  const out = new Float64Array(wl.length).fill(NaN);
  let inside = 0;
  for (let k = 0; k < wl.length; k++) {
    const w = wl[k];
    if (w < ref.wl[0] || w > ref.wl[ref.wl.length - 1]) continue;
    let j = 0;
    while (j < ref.wl.length - 2 && ref.wl[j + 1] < w) j++;
    const a = ref.value[j], b = ref.value[j + 1];
    const v = w === ref.wl[j + 1] ? b : w === ref.wl[j] ? a : a + ((w - ref.wl[j]) / (ref.wl[j + 1] - ref.wl[j] || 1)) * (b - a); // NaN across a gap (#4988)
    if (!Number.isFinite(v)) continue;
    out[k] = v;
    inside++;
  }
  return { value: out, covered: wl.length ? inside / wl.length : 0 };
}
// bands: one array per band (same length = the pixels), kind 'sam' (the angle in DEGREES, low = like the reference) | 'mf' (matched filter, 0 background to 1
// target) | 'rx' (anomaly, high = unlike the background); ref: the reference at the bands (sam / mf). Bands with no data are left out (#5929); a pixel
// masked in any other band is masked (NaN). -> { map: Float32Array, valid, scored, refScale, empty: the bands left out (indices into `bands`) }
// TASKS.csv #4989 — the factor that puts a reference spectrum on the cube's scale: a cube stored as reflectance x 10,000 (or x 100) matched
// against a 0-1 reference made the matched filter meaningless (the target scored -0.556, not 1), and a reference in percent against a 0-1
// cube the same. When the medians of the cube's valid values and of the reference are more than 10^1.5 (~30) times apart, which a mineral
// and a scene in the same units never are, the factor is the nearest power of ten; else 1
export function referenceScale(bands, ref, isNoData = () => false) {
  const r = (ref ? Array.from(ref) : []).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  const s = [];
  for (const a of bands || []) { const step = Math.max(1, Math.floor((a?.length || 0) / 2000)); for (let i = 0; i < (a?.length || 0); i += step) { const v = a[i]; if (Number.isFinite(v) && v > 0 && !isNoData(v)) s.push(v); } }
  if (!r.length || !s.length) return 1;
  s.sort((a, b) => a - b);
  const e = Math.log10(s[s.length >> 1] / r[r.length >> 1]);
  return Math.abs(e) >= 1.5 ? 10 ** Math.round(e) : 1;
}

export function matchMap(all, kind, refAll = null, { isNoData = () => false } = {}) {
  const empty = emptyBands(all, { isNoData }), left = new Set(empty), kept = (_, k) => !left.has(k); // #5929
  const bands = all.filter(kept), ref = refAll && Array.from(refAll).filter(kept);
  const m = bands.length, n = all[0]?.length || 0;
  const pixels = new Array(n);
  let valid = 0;
  for (let p = 0; p < n; p++) {
    const s = new Float32Array(m);
    let ok = true;
    for (let b = 0; b < m; b++) { const v = bands[b][p]; if (!Number.isFinite(v) || isNoData(v)) { ok = false; break; } s[b] = v; }
    if (ok) { pixels[p] = s; valid++; } else pixels[p] = null;
  }
  const refScale = kind === "rx" ? 1 : referenceScale(bands, ref, isNoData); // #4989
  const target = refScale === 1 ? ref : Array.from(ref, (v) => v * refScale);
  let map;
  if (kind === "sam") map = sam(pixels, target).map((a) => a * (180 / Math.PI));
  else if (kind === "mf") map = matchedFilter(pixels, target);
  else map = rx(pixels);
  const out = map instanceof Float32Array ? map : Float32Array.from(map);
  let scored = 0; for (let i = 0; i < out.length; i++) if (Number.isFinite(out[i])) scored++; // #4996 — valid = accepted inputs, scored = finite results
  return { map: out, valid, scored, refScale, empty };
}
