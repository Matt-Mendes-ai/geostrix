import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { median } from "./arrayStats.js"; // TASKS.csv #1988 — worms; tilt-depth: #4943
// TASKS.csv #373 — potential-field grid filters on a raster's kept values (#326): reduction to the pole,
// first vertical derivative, upward continuation (Fourier domain), and the tilt derivative and analytic
// signal built from those derivatives. These, not inversion, are how most mag grids are read day to day;
// tilt and analytic signal are the honest choice where remanence or a low inclination breaks RTP.
//
// Conventions (x east, y north, z DOWN, observation plane above the sources; FFT kernel e^(-i k.x), so
// d/dx <-> i kx):
//   upward continuation by h      exp(-|k| h)
//   vertical derivative (1VD)     |k|           (= -dT/dz_up: positive over a shallow positive source)
//   RTP (induced, field I, D)     1 / Theta^2,  Theta = sin I + i cos I (kx sin D + ky cos D) / |k|
//                                  (D measured from GRID north: the caller converts true -> grid)
// Checked in test/core.test.mjs against the closed-form field of a buried dipole computed in space (not
// against this file's own maths): RTP of a 60° field vs the same dipole's field at the pole, continuation
// vs the field 50 m higher, 1VD vs a finite difference of two heights.
//
// Edge handling: the grid's mean plane is removed (and put back by upward continuation, and its TILT by the reductions RTP / RTE / low-latitude RTP, #4240), no-data nodes are filled from their neighbours, the
// grid is extended by mirroring to at least twice its size (next power of two) with a cosine taper on the
// extension, filtered, cropped back, and no-data nodes are put back as NaN.

// ---------------- FFT (iterative radix-2, in place) ----------------
function fft1(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
function fft2(re, im, W, H, inverse) {
  const rr = new Float64Array(W), ri = new Float64Array(W);
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) { rr[x] = re[o + x]; ri[x] = im[o + x]; }
    fft1(rr, ri, inverse);
    for (let x = 0; x < W; x++) { re[o + x] = rr[x]; im[o + x] = ri[x]; }
  }
  const cr = new Float64Array(H), ci = new Float64Array(H);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) { cr[y] = re[y * W + x]; ci[y] = im[y * W + x]; }
    fft1(cr, ci, inverse);
    for (let y = 0; y < H; y++) { re[y * W + x] = cr[y]; im[y * W + x] = ci[y]; }
  }
}
const nextPow2 = (n) => { let p = 1; while (p < n) p <<= 1; return p; };

// ---------------- preparation ----------------
// values: row 0 = NORTH (as raster.grid stores them). Returns the padded working grid, row 0 = SOUTH
// (so +y is north, matching ky), plus what is needed to undo it.
function detrend(values, nx, ny) {
  const mask = new Uint8Array(nx * ny);
  const v = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const src = values[(ny - 1 - j) * nx + i]; // flip to south-first
    const k = j * nx + i;
    if (Number.isFinite(src)) { v[k] = src; mask[k] = 1; } else v[k] = NaN;
  }
  // least-squares plane through the valid nodes (removed, added back where the filter keeps level)
  let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const z = v[j * nx + i]; if (!Number.isFinite(z)) continue;
    n++; sx += i; sy += j; sz += z; sxx += i * i; syy += j * j; sxy += i * j; sxz += i * z; syz += j * z;
  }
  if (n < 16) throw new Error(tr("Too few valid grid values to filter."));
  const A = [[n, sx, sy], [sx, sxx, sxy], [sy, sxy, syy]], b = [sz, sxz, syz];
  const plane = solve3(A, b) || [sz / n, 0, 0];
  const ci = sx / n, cj = sy / n; // the valid nodes' centroid: a restored slope is taken about it, so the grid keeps a zero mean (#4240)
  for (let k = 0; k < v.length; k++) if (Number.isFinite(v[k])) v[k] -= plane[0] + plane[1] * (k % nx) + plane[2] * Math.floor(k / nx);
  // fill no-data by repeated neighbour averaging (gaps become smooth, level-0 patches)
  let holes = 0; for (let k = 0; k < v.length; k++) if (!mask[k]) holes++;
  for (let pass = 0; holes && pass < 4 * Math.max(nx, ny); pass++) {
    const next = v.slice();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (Number.isFinite(v[k])) continue;
      let s = 0, c = 0;
      if (i > 0 && Number.isFinite(v[k - 1])) { s += v[k - 1]; c++; }
      if (i < nx - 1 && Number.isFinite(v[k + 1])) { s += v[k + 1]; c++; }
      if (j > 0 && Number.isFinite(v[k - nx])) { s += v[k - nx]; c++; }
      if (j < ny - 1 && Number.isFinite(v[k + nx])) { s += v[k + nx]; c++; }
      if (c) { next[k] = s / c; holes--; }
    }
    v.set(next);
  }
  for (let k = 0; k < v.length; k++) if (!Number.isFinite(v[k])) v[k] = 0;
  return { v, mask, plane, ci, cj };
}
function prepare(values, nx, ny, dx, dy) {
  const { v, mask, plane, ci, cj } = detrend(values, nx, ny);
  // mirror-extend to W x H (>= 2x, power of two), cosine taper to 0 over the extension
  const W = nextPow2(2 * nx), H = nextPow2(2 * ny);
  const ox = Math.floor((W - nx) / 2), oy = Math.floor((H - ny) / 2);
  const re = new Float64Array(W * H);
  const reflect = (i, n) => { const p = 2 * n; i = ((i % p) + p) % p; return i < n ? i : p - 1 - i; };
  const taper = (i, n, o, N) => { const d = i < o ? o - i : i >= o + n ? i - (o + n - 1) : 0; const m = i < o ? o : N - o - n; return d === 0 ? 1 : 0.5 * (1 + Math.cos(Math.PI * Math.min(1, d / Math.max(1, m)))); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = reflect(x - ox, nx), j = reflect(y - oy, ny);
    re[y * W + x] = v[j * nx + i] * taper(x, nx, ox, W) * taper(y, ny, oy, H);
  }
  return { re, W, H, ox, oy, mask, plane, ci, cj, dx, dy };
}
function solve3(A, b) {
  const m = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k]; }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
}

// apply a wavenumber operator op(kx, ky, k) -> [re, im]; return the cropped grid, row 0 = NORTH
function applyOperator(P, nx, ny, op, { keepLevel }) {
  const re = P.re.slice(), im = new Float64Array(re.length);
  fft2(re, im, P.W, P.H, false);
  for (let y = 0; y < P.H; y++) {
    const ky = (2 * Math.PI * (y <= P.H / 2 ? y : y - P.H)) / (P.H * P.dy);
    for (let x = 0; x < P.W; x++) {
      const kx = (2 * Math.PI * (x <= P.W / 2 ? x : x - P.W)) / (P.W * P.dx);
      const k = Math.hypot(kx, ky);
      const [or, oi] = op(kx, ky, k);
      const q = y * P.W + x, a = re[q], b = im[q];
      re[q] = a * or - b * oi; im[q] = a * oi + b * or;
    }
  }
  fft2(re, im, P.W, P.H, true);
  const out = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const kS = j * nx + i;
    let val = re[(j + P.oy) * P.W + (i + P.ox)];
    if (keepLevel === "slope") val += P.plane[1] * (i - P.ci) + P.plane[2] * (j - P.cj); // #4240 — the regional tilt, not its constant
    else if (keepLevel) val += P.plane[0] + P.plane[1] * i + P.plane[2] * j;
    out[(ny - 1 - j) * nx + i] = P.mask[kS] ? val : NaN;
  }
  return out;
}
// horizontal gradients by central differences on a north-first grid (units per metre)
function horizontalGradient(g, nx, ny, dx, dy) {
  const gx = new Float64Array(nx * ny), gy = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    // TASKS.csv #4941 (Codex audit 29, GS-293) — a missing cell has no gradient: the central difference across it from its two valid neighbours
    // put a worm crest on a hole (grid G, index 17: a crest at 20 m)
    if (!Number.isFinite(g[k])) { gx[k] = NaN; gy[k] = NaN; continue; }
    const l = i > 0 ? g[k - 1] : NaN, r = i < nx - 1 ? g[k + 1] : NaN;
    const up = j > 0 ? g[k - nx] : NaN, dn = j < ny - 1 ? g[k + nx] : NaN; // row 0 north: j-1 is north
    gx[k] = Number.isFinite(l) && Number.isFinite(r) ? (r - l) / (2 * dx) : Number.isFinite(r) ? (r - g[k]) / dx : Number.isFinite(l) ? (g[k] - l) / dx : NaN;
    gy[k] = Number.isFinite(up) && Number.isFinite(dn) ? (up - dn) / (2 * dy) : Number.isFinite(up) ? (up - g[k]) / dy : Number.isFinite(dn) ? (g[k] - dn) / dy : NaN;
  }
  return { gx, gy };
}

export const FILTERS = {
  rtp: { label: "Reduction to the pole (RTP)", unitsOut: (u) => u, needsField: true },
  vd1: { label: "First vertical derivative (1VD)", unitsOut: (u) => `${u}/m` },
  upward: { label: "Upward continuation", unitsOut: (u) => u, needsHeight: true },
  tilt: { label: "Tilt derivative", unitsOut: () => "degrees" },
  as: { label: "Analytic signal (3D)", unitsOut: (u) => `${u}/m` },
  tiltdepth: { label: "Tilt-depth (contact depths)", unitsOut: () => "m" }, // TASKS.csv #808
  // TASKS.csv #1988 — the stable reductions at low magnetic latitude, and worms
  rtpa: { label: "RTP for low latitudes (amplitude-corrected)", unitsOut: (u) => u, needsField: true },
  rte: { label: "Reduction to the equator (RTE)", unitsOut: (u) => u, needsField: true },
  worms: { label: "Worms (edges at several heights)", unitsOut: () => "m" },
};

// TASKS.csv #2837 / #2843 (GSC geophysics review) — the unit of a filter's result. RasterModule passed only r.units (a gridded survey's unit), so
// an imported grid whose unit was typed ('Values are', r.unit) gave products with no unit, and a tilt never said degrees. The parent's unit is
// now the one rasterUnitOf reads, a unit that does not depend on the parent (tilt: degrees) is always written, and a GRAVITY derivative
// (mGal or µGal) is given per kilometre, x 1,000, the unit Bouguer derivatives are published in (the per-metre 1VD of a GSC Bouguer grid read
// ~780 x smaller than the published grid beside it). Magnetic derivatives stay per metre (nT/m, as published). -> { units, scale }
const PER_KM = new Set(["vd1", "as"]);
// TASKS.csv #2947 — per: the gravity derivative's unit the user chose: "km" (the default, as published), "m", or "E" (Eötvös, 1e-9 s^-2: 1 mGal/m =
// 10,000 E and 1 µGal/m = 10 E); a magnetic or other filter ignores it
export const GRAVITY_UNITS = /^(mgal|µgal|μgal|ugal)$/i;
export function filterOutputUnits(kind, parentUnit, per = "km") {
  const f = FILTERS[kind];
  const u = String(parentUnit || "").trim();
  if (!f) return { units: undefined, scale: 1 };
  const probe = "\u0000";
  if (!f.unitsOut(probe).includes(probe)) return { units: f.unitsOut(""), scale: 1 }; // a unit of its own
  if (!u) return { units: undefined, scale: 1 };
  if (PER_KM.has(kind) && GRAVITY_UNITS.test(u)) {
    if (per === "m") return { units: `${u}/m`, scale: 1 };
    if (per === "E") return { units: "E", scale: /^m/i.test(u) ? 10000 : 10 };
    return { units: `${u}/km`, scale: 1000 };
  }
  return { units: f.unitsOut(u), scale: 1 };
}

// TASKS.csv #1988 — the amplitude-correction inclination of the low-latitude RTP: the one entered (never shallower than the
// field's own), else the field's own when it is 20 degrees or steeper, else 20 degrees with the field's sign
export function amplitudeInclination(I, entered = null) {
  const e = entered === "" || entered == null ? NaN : Number(entered);
  const sgn = I < 0 ? -1 : 1;
  if (Number.isFinite(e)) return sgn * Math.max(Math.abs(I), Math.min(90, Math.abs(e)));
  return sgn * Math.max(Math.abs(I), 20);
}

// grid: { nx, ny, dx, dy, values (north-first array) }. Returns { values: Float64Array (north-first, NaN =
// no data), warning? }.
// TASKS.csv #4934 — the pole reductions drop the zero wavenumber, which leaves the padding's constant in the grid: taken off over the valid
// nodes, so the output has the zero mean the app has always given (at the pole, the input less its mean; the restored slope is about the
// centroid, #4240)
function zeroMean(out) {
  let s = 0, c = 0;
  for (const v of out) if (Number.isFinite(v)) { s += v; c++; }
  if (c) { const m = s / c; for (let k = 0; k < out.length; k++) out[k] -= m; }
  return out;
}
export function applyGridFilter(grid, kind, opts = {}) {
  const { nx, ny, dx, dy, values } = grid;
  const P = prepare(values, nx, ny, dx, dy);
  const vd = () => applyOperator(P, nx, ny, (kx, ky, k) => [k, 0], { keepLevel: false });
  if (kind === "upward") {
    const h = Number(opts.height);
    if (!(h > 0)) throw new Error(tr("Enter the height to continue upward (m)."));
    return { values: applyOperator(P, nx, ny, (kx, ky, k) => [Math.exp(-k * h), 0], { keepLevel: true }) };
  }
  if (kind === "vd1") return { values: vd() };
  // TASKS.csv #1988 — at low inclination RTP divides by Theta^2, which nearly vanishes for wavenumbers across the declination.
  // RTE (Leu 1982, Geophysics 47, 445) reduces to the equator instead: Theta_eq^2 / Theta^2, Theta_eq = i cos(D - theta), which
  // stays bounded (by 1 / cos^2 I) at any inclination; magnetic bodies then show as LOWS. The amplitude-corrected RTP
  // (MacLeod, Jones & Dai 1993, Exploration Geophysics 24, 679) keeps RTP's phase but takes its amplitude from a steeper
  // pseudo-inclination Ia: conj(Theta)^2 / (|Theta_a|^2 |Theta|^2), bounded by 1 / sin^2 Ia; with Ia = I it is RTP exactly.
  if (kind === "rtpa" || kind === "rte") {
    const Id = Number(opts.inclination), I = (Id * Math.PI) / 180, D = (Number(opts.declination) * Math.PI) / 180;
    if (!Number.isFinite(I) || !Number.isFinite(D)) throw new Error(tr("Enter the field inclination and (grid) declination."));
    const Ia = kind === "rtpa" ? (amplitudeInclination(Id, opts.amplitudeInclination) * Math.PI) / 180 : null;
    const sI = Math.sin(I), cI = Math.cos(I), sD = Math.sin(D), cD = Math.cos(D);
    const out = applyOperator(P, nx, ny, (kx, ky, k) => {
      if (k === 0) return [0, 0]; // #4934 — the constant, dropped (zeroMean below)
      const dir = (kx * sD + ky * cD) / k; // cos(D - theta)
      const tr_ = sI, ti = cI * dir, mod2 = tr_ * tr_ + ti * ti; // |Theta|^2
      if (mod2 < 1e-12) return [0, 0];
      const cr = tr_ * tr_ - ti * ti, ci = -2 * tr_ * ti; // conj(Theta)^2
      if (kind === "rtpa") {
        const a2 = Math.sin(Ia) ** 2 + (Math.cos(Ia) * dir) ** 2;
        return [cr / (a2 * mod2), ci / (a2 * mod2)];
      }
      const f = -(dir * dir) / (mod2 * mod2); // Theta_eq^2 = -cos^2(D - theta)
      return [cr * f, ci * f];
    }, { keepLevel: "slope" }); // #4240 — RTP / RTE / low-latitude RTP keep the regional tilt the grid had (its constant is dropped, as before)
    return { values: zeroMean(out), amplitudeInclination: Ia != null ? +((Ia * 180) / Math.PI).toFixed(2) : null };
  }
  if (kind === "rtp") {
    const I = (Number(opts.inclination) * Math.PI) / 180, D = (Number(opts.declination) * Math.PI) / 180;
    if (!Number.isFinite(I) || !Number.isFinite(D)) throw new Error(tr("Enter the field inclination and (grid) declination."));
    const warning = Math.abs(opts.inclination) < 20
      ? tr("At an inclination of {inclination}° RTP is unstable: use RTP for low latitudes, RTE, the tilt derivative or the analytic signal instead.", { inclination: opts.inclination }) : null; // #1988
    const sI = Math.sin(I), cI = Math.cos(I), sD = Math.sin(D), cD = Math.cos(D);
    // TASKS.csv #4934 (Codex audit 29, GS-286) — the zero wavenumber took 1 / sin^2 I before any guard: on a 16 x 16 grid within +-2, inclination 0
    // gave no finite cell and 0.1 deg gave 15,927-15,947 (the padding's constant times 3e5), and at 2 deg the near-singular wavenumbers that
    // slipped past the d < 1e-6 guard reached +-500. The constant is now dropped outright (it always was, at the end) and the gain |1 / Theta^2|
    // is capped at 1 / sin^2 20 deg (8.5), the phase kept: from 20 deg up |Theta|^2 >= sin^2 I never reaches the cap, so RTP is unchanged there;
    // under 20 deg (the warning's threshold) it stays bounded.
    const capGain = 1 / Math.sin((20 * Math.PI) / 180) ** 2;
    const out = applyOperator(P, nx, ny, (kx, ky, k) => {
      if (k === 0) return [0, 0];
      const thr = sI, ti = (cI * (kx * sD + ky * cD)) / k; // Theta
      const t2r = thr * thr - ti * ti, t2i = 2 * thr * ti; // Theta^2
      const d = t2r * t2r + t2i * t2i, gain = 1 / Math.sqrt(d); // |1 / Theta^2|
      const f = gain > capGain ? capGain / gain : 1;
      return d === 0 ? [0, 0] : [(f * t2r) / d, (-f * t2i) / d]; // 1 / Theta^2, its amplitude capped
    }, { keepLevel: "slope" }); // #4240
    return { values: zeroMean(out), warning };
  }
  if (kind === "tilt" || kind === "as") {
    const z = vd();
    // horizontal gradients of the DETRENDED grid (a regional slope would otherwise bias every tilt value)
    const detrended = applyOperator(P, nx, ny, () => [1, 0], { keepLevel: false });
    const { gx, gy } = horizontalGradient(detrended, nx, ny, dx, dy);
    // TASKS.csv #4942 (Codex audit 29, GS-294) — on an exact plane the detrended grid is roundoff (~1e-14), and the tilt's angle made full-range
    // angles of it (five tilt-depth contacts on a 5 x 5 plane). A node whose gradient is negligible has no tilt; the analytic signal, an
    // amplitude, is near zero there anyway and is kept.
    // TASKS.csv #5490 — negligible was a millionth of the largest VALUE per cell, so a 50,000 nT background blanked quiet ground. It is now
    // a millionth of the detrended grid's own half-range, plus twice the step the values are stored in (a Float32 plane's roundoff reads
    // as up to 1.4 steps per cell).
    let big = 0, single = true, lo = Infinity, hi = -Infinity;
    for (const v of grid.values) if (Number.isFinite(v)) { if (Math.abs(v) > big) big = Math.abs(v); if (single && Math.fround(v) !== v) single = false; }
    for (const v of detrended) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const stored = big ? 2 ** (Math.floor(Math.log2(big)) - (single ? 23 : 52)) : 0;
    const negligible = (1e-6 * Math.max(0, (hi - lo) / 2) + 2 * stored) / Math.min(dx, dy);
    const out = new Float64Array(nx * ny);
    for (let k = 0; k < out.length; k++) {
      const h = Math.hypot(gx[k], gy[k]);
      out[k] = !Number.isFinite(z[k]) || !Number.isFinite(h) ? NaN : kind === "tilt" ? (Math.hypot(h, z[k]) <= negligible ? NaN : (Math.atan2(z[k], h) * 180) / Math.PI) : Math.hypot(h, z[k]);
    }
    return kind === "tilt" && !out.some(Number.isFinite) ? { values: out, warning: tr("No tilt: the grid is flat.") } : { values: out };
  }
  throw new Error(tr("Unknown filter \"{kind}\".", { kind }));
}

// ---------------- TASKS.csv #1988 — worms (multiscale edges) ----------------
// Hornby, Boschetti & Horowitz 1999 (Geophys. J. Int. 137, 175): continue the field upward to a ladder of heights, take the
// total horizontal gradient at each, and keep its ridge crests: over a vertical contact the crests stay put as the height
// grows, over a dipping one they walk down-dip, so where an edge still shows at a great height says how deep-rooted it is.
// Crests by the Blakely & Simpson 1986 (Geophysics 51, 1494) test: a node greater than both neighbours along at least two of
// the four directions (E-W, N-S and the diagonals), and above the median gradient of its level (the weak ones are noise).
// Read on a gravity or a pseudo-gravity field: integrate = true takes the vertical integral of an RTP magnetic grid first
// (1 / |k|, the pseudo-gravity up to a constant), since a magnetic field's own gradient crests sit off the edges.
// heights: metres above the observation level; default the cell size doubling up to a quarter of the grid's smaller side
// (at most 8 levels). Returns { values (north-first: the greatest height at which the node is a crest, NaN elsewhere),
// levels: [{ h, count }], count }.
export function wormHeights(cell, maxH) {
  const hs = [];
  for (let h = cell; h <= maxH && hs.length < 8; h *= 2) hs.push(+h.toPrecision(4));
  return hs;
}
export function worms(grid, { heights = null, integrate = false } = {}) {
  const { nx, ny, dx, dy, values } = grid;
  const P = prepare(values, nx, ny, dx, dy);
  const hs = heights && heights.length ? heights : wormHeights(Math.max(dx, dy), 0.25 * Math.min(nx * dx, ny * dy));
  if (!hs.length) throw new Error(tr("The grid is too small for worms: it needs at least four cells across."));
  const dkMin = (2 * Math.PI) / Math.min(P.W * P.dx, P.H * P.dy);
  const out = new Float64Array(nx * ny).fill(NaN);
  const levels = [];
  const steps = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (const h of hs) {
    const g = applyOperator(P, nx, ny, (kx, ky, k) => {
      const a = Math.exp(-k * h);
      return [integrate ? (k > 0 ? a / Math.max(k, dkMin) : 0) : a, 0];
    }, { keepLevel: false });
    const { gx, gy } = horizontalGradient(g, nx, ny, dx, dy);
    const t = new Float64Array(nx * ny);
    for (let k = 0; k < t.length; k++) t[k] = Math.hypot(gx[k], gy[k]);
    const mid = median(t), floor = Number.isFinite(mid) ? mid : Infinity; // #1114 — the one median
    let count = 0;
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i, v = t[k];
      if (!(v > floor)) continue;
      let dirs = 0;
      for (const [si, sj] of steps) {
        const a = t[(j + sj) * nx + i + si], b = t[(j - sj) * nx + i - si];
        if (v > a && v > b) dirs++;
      }
      if (dirs >= 2) { out[k] = h; count++; } // the loop runs upward, so a node keeps the greatest height it is a crest at
    }
    levels.push({ h, count });
  }
  return { values: out, levels, count: out.reduce((a, v) => a + (Number.isFinite(v) ? 1 : 0), 0) };
}

// ---------------- TASKS.csv #808 — depth estimates (from the #805 pyGMI review; written from the papers) ----------------

// Tilt-depth (Salem, Williams, Fairhead, Ravat & Smith 2007, The Leading Edge 26, 1502): over a vertical contact the
// tilt of the RTP field is theta = atan(h / z) with h the horizontal distance from the contact, so along the zero
// contour d(theta)/dh = 1 / z: the depth to the contact's top is 1 / |grad theta| (theta in radians). Equivalently
// half the distance between the -45 and +45 degree contours. Returns the depth at every node next to a sign change of
// the tilt (NaN elsewhere): drawn as a raster it traces the contacts coloured by depth. Depths beyond half the grid's
// width are dropped (a flat tilt there says "no contact", not "a deep one"). Meaningful on an RTP (or pole) grid.
// Checked on a synthetic vertical contact at 60 m: found on every row, ~9 % shallow (the mean plane is removed before
// the gradients, as for the tilt itself); the same plane removal can add a few weak crossings far from any contact.
export function tiltDepth(grid) {
  const { nx, ny, dx, dy } = grid;
  const t = applyGridFilter(grid, "tilt").values; // degrees, north-first
  const th = new Float64Array(t.length);
  for (let k = 0; k < t.length; k++) th[k] = (t[k] * Math.PI) / 180;
  const { gx, gy } = horizontalGradient(th, nx, ny, dx, dy);
  const out = new Float64Array(nx * ny).fill(NaN);
  const maxDepth = 0.5 * Math.min(nx * dx, ny * dy);
  const depths = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, a = th[k];
    if (!Number.isFinite(a)) continue;
    // a zero crossing between this node and its east or south neighbour: keep the node nearer zero
    let crossing = false;
    for (const q of [i < nx - 1 ? k + 1 : -1, j < ny - 1 ? k + nx : -1, i > 0 ? k - 1 : -1, j > 0 ? k - nx : -1]) {
      if (q < 0 || !Number.isFinite(th[q])) continue;
      if ((a <= 0) !== (th[q] <= 0) && Math.abs(a) <= Math.abs(th[q])) { crossing = true; break; }
    }
    if (!crossing) continue;
    const g = Math.hypot(gx[k], gy[k]);
    const d = g > 0 ? 1 / g : Infinity;
    if (d > 0 && d <= maxDepth) { out[k] = d; depths.push(d); }
  }
  // TASKS.csv #4943 (Codex audit 29, GS-295) — the shared median (the mean of the middle pair for an even count): depths[n >> 1] was the upper
  // middle (8.15260 m for 7.48161 / 8.15260)
  return { values: out, count: depths.length, median: depths.length ? median(depths) : null };
}

// Radially averaged power spectrum (Spector & Grant 1970, Geophysics 35, 293): for an ensemble of sources whose tops
// sit at depth h below the observation plane, ln P(k) falls as -2 h k (k in radians per metre), so h = -slope / 2.
// Returned per ring of width dk from the first ring to 90 % of Nyquist: { k, lnP, n }.
// TASKS.csv #5317 — NOT the filters' mirrored grid: its edges bend sharply, and that slow tail read as a shallow layer that is not there. The grid
// itself is tapered to zero at its edges (Hann) and padded with zeros.
export function radialSpectrum(grid) {
  const { nx, ny, dx, dy, values } = grid;
  const { v } = detrend(values, nx, ny);
  const P = { W: nextPow2(2 * nx), H: nextPow2(2 * ny), dx, dy };
  const re = new Float64Array(P.W * P.H), im = new Float64Array(re.length);
  const hann = (i, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n);
  for (let j = 0; j < ny; j++) { const wj = hann(j, ny); for (let i = 0; i < nx; i++) re[j * P.W + i] = v[j * nx + i] * wj * hann(i, nx); }
  fft2(re, im, P.W, P.H, false);
  const dk = 2 * Math.PI / Math.min(P.W * P.dx, P.H * P.dy);
  const kmax = 0.9 * Math.min(Math.PI / P.dx, Math.PI / P.dy);
  const nb = Math.max(4, Math.floor(kmax / dk));
  const sum = new Float64Array(nb), cnt = new Uint32Array(nb);
  for (let y = 0; y < P.H; y++) {
    const ky = (2 * Math.PI * (y <= P.H / 2 ? y : y - P.H)) / (P.H * P.dy);
    for (let x = 0; x < P.W; x++) {
      const kx = (2 * Math.PI * (x <= P.W / 2 ? x : x - P.W)) / (P.W * P.dx);
      const b = Math.round(Math.hypot(kx, ky) / dk);
      if (b < 1 || b >= nb) continue;
      const q = y * P.W + x;
      sum[b] += re[q] * re[q] + im[q] * im[q]; cnt[b]++;
    }
  }
  const k = [], lnP = [], n = [];
  for (let b = 1; b < nb; b++) if (cnt[b] && sum[b] > 0) { k.push(b * dk); lnP.push(Math.log(sum[b] / cnt[b])); n.push(cnt[b]); }
  return { k, lnP, n };
}

const lineFit = (x, y, a, b) => { // least squares over [a, b)
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = a; i < b; i++) { n++; sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; sxy += x[i] * y[i]; }
  const d = n * sxx - sx * sx;
  if (n < 2 || !d) return null;
  const m = (n * sxy - sx * sy) / d, c = (sy - m * sx) / n;
  let sse = 0; for (let i = a; i < b; i++) sse += (y[i] - (c + m * x[i])) ** 2;
  return { m, c, sse };
};
// TASKS.csv #5317 — a grid under about ten depths across reads the deep sources too shallow (measured: over 10 % low below that, with any taper)
export const gridSmallForDepth = (side, depth) => side > 0 && depth > 0 && side < 10 * depth;

// Two straight segments on ln P(k): the low-wavenumber (deep) one steeper than the shallow one, both falling. The
// break minimizes the total squared misfit; the tail within e^4 of the noise floor is left out. Depths
// are below the OBSERVATION level (subtract the sensor height for depth below ground). Returns
// { deep: { h, c, k0, k1 }, shallow: { ... } | null } or null when the spectrum does not fall.
export function fitSpectrumDepths(spec) {
  const { k, lnP } = spec;
  // the noise floor: the median of the last quarter; the fit stops where the spectrum comes within e^4 of it (the knee into the floor included) (white
  // noise, or round-off, flattens the tail and would otherwise read as a "shallow" source)
  const tail = lnP.slice(Math.floor(lnP.length * 0.75)).sort((a, b) => a - b);
  const floor = tail[tail.length >> 1];
  let end = lnP.length;
  while (end > 12 && lnP[end - 1] < floor + 4) end--;
  let best = null;
  for (let b = 6; b <= end - 6; b++) { // at least 6 rings per segment
    const d = lineFit(k, lnP, 0, b), s = lineFit(k, lnP, b, end);
    if (!d || !s || !(d.m < 0) || !(s.m < 0) || !(d.m < s.m)) continue;
    if (!best || d.sse + s.sse < best.sse) best = { sse: d.sse + s.sse, d, s, b };
  }
  const seg = (f, a, b) => ({ h: -f.m / 2, c: f.c, k0: k[a], k1: k[b - 1] });
  const one = lineFit(k, lnP, 0, end);
  // a second segment only when it earns its place: well under half the single line's misfit and slopes at least 1.5x
  // apart (a single ensemble otherwise grows a spurious "shallow" one from the noise tail: 150 m data gave 151 + 60 m)
  if (best && (!one || (best.sse < 0.4 * one.sse && best.d.m < 1.5 * best.s.m))) return { deep: seg(best.d, 0, best.b), shallow: seg(best.s, best.b, end) };
  return one && one.m < 0 ? { deep: seg(one, 0, end), shallow: null } : null;
}

// Matched filter (Spector & Grant 1970; Syberg 1972; Phillips 2001): split the grid by the two fitted ensembles. Each
// component keeps the share its ensemble's power predicts at that wavenumber:
// w_i(k) = P_i(k) / (P_deep(k) + P_shallow(k)), P_i(k) = exp(c_i - 2 h_i k). The weights sum to 1, so the two add back to the input (#5317).
export function matchedFilter(grid, fit) {
  if (!fit?.deep || !fit?.shallow) throw new Error(tr("The spectrum has only one depth segment: there is nothing to separate."));
  const { nx, ny, dx, dy, values } = grid;
  const P = prepare(values, nx, ny, dx, dy);
  // TASKS.csv #5491 — the larger log power is taken off first: on 2 m cells over deep sources both powers rounded to 0, and 0 / 0 blanked the grid
  const lp = (s, k) => s.c - 2 * s.h * k;
  const w = (which) => (kx, ky, k) => { const la = lp(fit.deep, k), lb = lp(fit.shallow, k), top = Math.max(la, lb), a = Math.exp(la - top), b = Math.exp(lb - top); return [(which === "deep" ? a : b) / (a + b), 0]; };
  return { deep: applyOperator(P, nx, ny, w("deep"), { keepLevel: true }), shallow: applyOperator(P, nx, ny, w("shallow"), { keepLevel: false }) };
}
