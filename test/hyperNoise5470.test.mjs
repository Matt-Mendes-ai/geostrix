// TASKS.csv #5470 — the depth that noise alone reaches, estimated from the cube itself. SYNTHETIC spectra only.
import test from "node:test";
import assert from "node:assert/strict";
import { noiseDepth, featureMap } from "../src/lib/hyperspectral.js";

let seed = 7;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());
const wlOf = (m) => Array.from({ length: m }, (_, i) => 2200 - ((m - 1) * 7.4) / 2 + i * 7.4);
// mode 0: every pixel the same feature; 1: its depth varies; 2: its position too; 3: two minerals
const cube = (wl, { depth, fwhm = 35, noise, mode = 0, n = 1000 }) => {
  const bands = wl.map(() => new Float32Array(n)), sig = fwhm / 2.355;
  for (let p = 0; p < n; p++) {
    const d = mode === 0 ? depth : depth * rnd(), c = 2200 + (mode === 2 ? (rnd() - 0.5) * 20 : mode === 3 ? (rnd() < 0.5 ? -15 : 15) : 0), bright = 0.6 + 0.8 * rnd();
    wl.forEach((l, i) => { bands[i][p] = bright * 0.4 * (1 + 0.0004 * (l - 2200)) * (1 - d * Math.exp(-((l - c) ** 2) / (2 * sig * sig))) * (1 + noise * gauss()); });
  }
  return bands;
};

test("#5470 the noise is found within 30 %, with and without real absorptions", () => {
  for (const m of [14, 18, 27]) for (const mode of [0, 1, 2, 3]) for (const depth of [0, 0.02, 0.05, 0.1, 0.15]) for (const fwhm of [20, 35, 60]) for (const noise of [0.001, 0.005, 0.01]) {
    const wl = wlOf(m), r = noiseDepth(cube(wl, { depth, fwhm, noise, mode }), wl, { trials: 10 });
    assert.ok(r.sigma > noise * 0.7 && r.sigma < noise * 1.3, `${m} bands, mode ${mode}, ${depth} deep, ${fwhm} nm, noise ${noise}: ${r.sigma}`);
  }
});

test("#5470 noise alone rarely passes the suggested depth; a real feature twice as deep does", () => {
  const wl = wlOf(18);
  for (const noise of [0.002, 0.005, 0.01]) {
    const flat = cube(wl, { depth: 0, noise }), r = noiseDepth(flat, wl);
    const over = featureMap(flat, wl, { minDepth: 0 }).depth.filter((d) => d > r.depth).length / 1000;
    assert.ok(over < 0.09, `${noise}: ${over} of featureless pixels pass ${r.depth}`);
    const real = featureMap(cube(wl, { depth: 2 * r.depth + 0.01, noise }), wl, { minDepth: 0 }).depth.filter((d) => d > r.depth).length / 1000;
    assert.ok(real > 0.95, `${noise}: only ${real} kept`);
  }
});

test("#5470 too few bands, or too few pixels: nothing is said", () => {
  assert.equal(noiseDepth(cube(wlOf(13), { depth: 0, noise: 0.01 }), wlOf(13)), null);
  assert.equal(noiseDepth(cube(wlOf(18), { depth: 0, noise: 0.01, n: 30 }), wlOf(18)), null);
});

test("#5470 a scene of many spectra in changing shares: their differences are not read as noise", () => {
  const wl = wlOf(30);
  for (const N of [6, 8, 12]) for (const noise of [0.0015, 0.003, 0.007, 0.012]) {
    const ends = Array.from({ length: N }, (_, k) => ({ c: wl[0] + (wl.at(-1) - wl[0]) * (0.1 + (0.8 * k) / (N - 1)), f: 18 + 9 * (k % 4), d: 0.05 + 0.03 * (k % 5) }));
    const bands = wl.map(() => new Float32Array(2000));
    for (let p = 0; p < 2000; p++) {
      const a = ends.map(() => (-Math.log(rnd() || 1e-12)) ** 3), sum = a.reduce((x, y) => x + y), bright = 0.6 + 0.8 * rnd();
      wl.forEach((l, i) => { bands[i][p] = bright * 0.35 * ends.reduce((s, e, k) => s + (a[k] / sum) * (1 - e.d * Math.exp(-((l - e.c) ** 2) / (2 * (e.f / 2.355) ** 2))), 0) * (1 + noise * gauss()); });
    }
    const r = noiseDepth(bands, wl, { trials: 10 });
    assert.ok(r && r.sigma < noise * 1.3 && r.sigma > noise * 0.7, `${N} spectra, noise ${noise}: ${r?.sigma}`);
  }
});

test("#5470 a scene too varied for the window gets no figure", () => {
  // twelve independent spectral shapes across 14 bands: nothing is left to read the noise from
  const wl = wlOf(14), shapes = Array.from({ length: 12 }, () => wl.map(() => 0.3 + 0.2 * rnd())), bands = wl.map(() => new Float32Array(2000));
  for (let p = 0; p < 2000; p++) {
    const a = shapes.map(() => rnd()), sum = a.reduce((x, y) => x + y);
    wl.forEach((_, i) => { bands[i][p] = shapes.reduce((t, e, k) => t + (a[k] / sum) * e[i], 0) * (1 + 0.001 * gauss()); });
  }
  assert.deepEqual(noiseDepth(bands, wl), { sigma: null, depth: null });
});

test("#5470 noise that differs between bands, or is shared by neighbouring bands, gets no figure", () => {
  const wl = wlOf(24);
  const make = (rho, grow) => {
    const bands = wl.map(() => new Float32Array(1500));
    for (let p = 0; p < 1500; p++) { let e = gauss(); wl.forEach((_, i) => { if (i) e = rho * e + Math.sqrt(1 - rho * rho) * gauss(); bands[i][p] = 0.35 * (1 + 0.005 * (grow ? 1 + (2 * i) / 23 : 1) * e); }); }
    return bands;
  };
  assert.ok(noiseDepth(make(0, false), wl).depth > 0, "even and independent: said");
  for (const [rho, grow] of [[0, true], [0.3, false], [0.6, false], [0.6, true]]) assert.ok(noiseDepth(make(rho, grow), wl)?.depth == null, `r ${rho}, growing ${grow}`);
});
