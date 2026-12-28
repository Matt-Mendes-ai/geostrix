// TASKS.csv #5929 — an EMIT file keeps its water-vapour bands at about -0.01, not as "no data". Taken for reflectance they gave every pixel a
// matched filter of 0, the target too, and an angle of 24 degrees between a mica pixel and mica; a file with those bands blank scored nothing.
// Made-up scenes of 285 bands: no real EMIT file was at hand.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { matchMap, emptyBands, comparedBands, EMPTY_SHARE } from "../src/lib/spectralMatch.js";
import { featureBands, FEATURES } from "../src/lib/hyperspectral.js";
import { cubeReader } from "../src/lib/cubeView.js";
import { multibandTiff } from "./helpers/multibandTiff.mjs";

const random = (seed) => { const u = () => (seed = (seed * 16807) % 2147483647) / 2147483647; return { u, g: () => (u() + u() + u() + u() - 2) * 1.73 }; };
const wl = Array.from({ length: 285 }, (_, i) => 381 + i * 7.43), gap = wl.map((w) => (w > 1320 && w < 1440) || (w > 1770 && w < 1970)), gaps = gap.flatMap((g, i) => (g ? [i] : []));
const dip = (w, at, wide, deep) => deep * Math.exp(-(((w - at) / wide) ** 2));
const mica = wl.map((w) => 0.55 - dip(w, 2200, 25, 0.25) - dip(w, 2350, 25, 0.1) - dip(w, 500, 150, 0.2)), rock = wl.map((w) => 0.2 + (0.08 * (w - 381)) / 2100), iron = wl.map((w) => 0.3 - dip(w, 880, 80, 0.15) - dip(w, 450, 120, 0.15));
const N = 1000, MICA = 10;
const pixels = (() => { const { u, g } = random(7); return Array.from({ length: N }, (_, p) => { const k = u(), light = 0.7 + 0.6 * u(); return wl.map((_, b) => light * (p < MICA ? mica[b] : k * rock[b] + (1 - k) * iron[b]) + 0.003 * g()); }); })();
const cube = (fill = null, scale = 1, px = pixels) => wl.map((_, b) => Float32Array.from(px, (s, p) => (gap[b] && fill ? fill(p) : s[b] * scale)));
const mean = (a, i, j) => a.slice(i, j).reduce((s, v) => s + v, 0) / (j - i);

const FILLS = { "about -0.01": () => -0.01 + 1e-9, "-0.1": () => -0.1, "0": () => 0, "blank": () => NaN, "a declared -9999": () => -9999 }, isNoData = (v) => v === -9999;
for (const [name, fill] of Object.entries(FILLS)) test(`water-vapour bands at ${name}: mica is found, as if the bands were not in the file`, () => {
  const c = cube(fill), without = c.filter((_, b) => !gap[b]), ref = mica.filter((_, b) => !gap[b]);
  const angle = matchMap(c, "sam", mica, { isNoData }), mf = matchMap(c, "mf", mica, { isNoData }), rx = matchMap(c, "rx", null, { isNoData });
  assert.deepEqual(angle.empty, gaps);
  assert.ok(mean(angle.map, 0, MICA) < 1 && mean(angle.map, MICA, N) > 5, `angle ${mean(angle.map, 0, MICA)} / ${mean(angle.map, MICA, N)}`);
  assert.ok(mean(mf.map, 0, MICA) > 0.7 && Math.abs(mean(mf.map, MICA, N)) < 0.05, `matched filter ${mean(mf.map, 0, MICA)}`);
  for (const r of [angle, mf, rx]) assert.equal(r.scored, N);
  assert.deepEqual(angle.map, matchMap(without, "sam", ref).map);
  assert.deepEqual(rx.map, matchMap(without, "rx").map);
});

test("integers: reflectance x 10,000 with -100 in those bands", () => {
  const r = matchMap(cube(() => -100, 10000).map((a) => Int16Array.from(a)), "mf", mica);
  assert.deepEqual(r.empty, gaps);
  assert.equal(r.refScale, 10000);
  assert.ok(mean(r.map, 0, MICA) > 0.7);
});

test("a dark pixel's negative readings cost neither the band nor the pixel; a full cube loses nothing", () => {
  const c = cube();
  for (let p = 100; p < 300; p++) for (const b of [150, 200, 284]) c[b][p] = -0.002;
  const r = matchMap(c, "sam", mica);
  assert.deepEqual(r.empty, []);
  assert.equal(r.scored, N);
});

// the share: what a good band and an empty one reach in hard scenes
function shares({ shade = 0, wet = 0, bias = 0, filled = 0, outside = 0 }) {
  const { u, g } = random(11);
  const px = Array.from({ length: 2400 }, (_, p) => {
    if (p < outside * 2400) return wl.map(() => -9999);
    const dark = u() < shade, water = u() < wet, f = u() < filled;
    return wl.map((w, b) => (gap[b] ? (f ? 0.02 : -0.01) : (water ? (w < 700 ? 0.05 : 0) : rock[b] * (dark ? 0.02 : 1)) - (dark || water ? bias : 0) + 0.004 * (w > 2350 ? 2 : 1) * g()));
  });
  return emptyBands(wl.map((_, b) => Float32Array.from(px, (s) => s[b])));
}
test("nine tenths in shadow, nearly all water, over-corrected shade, filled-in pixels, no-data margins: only the water-vapour bands go", () => {
  assert.equal(EMPTY_SHARE, 0.9);
  for (const o of [{}, { shade: 0.9 }, { shade: 0.9, bias: 0.003 }, { shade: 0.6, bias: 0.02 }, { wet: 0.7 }, { wet: 0.97 }, { filled: 0.05 }, { outside: 0.6 }]) assert.deepEqual(shares(o), gaps, JSON.stringify(o));
});
test("most bands empty: they are still told; nothing lit: none", () => {
  const c = Array.from({ length: 20 }, (_, b) => new Float32Array(50).fill(b < 6 ? 0.3 : -0.01));
  assert.deepEqual(emptyBands(c), Array.from({ length: 14 }, (_, i) => i + 6));
  assert.deepEqual(emptyBands([new Float32Array(5), new Float32Array(5)]), []);
  assert.deepEqual(emptyBands([]), []);
});

test("the 80 % is of the bands with data", () => {
  const value = wl.map((w) => (w > 1300 && w < 2000 ? NaN : 0.4)); // a reference that skips more than the gaps
  const all = comparedBands(value), some = comparedBands(value, gaps);
  assert.ok(all.share < 0.8 && some.share > 0.75 && some.share > all.share);
  assert.equal(some.used.length / (285 - gaps.length), some.share);
  assert.equal(comparedBands(mica, gaps).share, 1);
  assert.equal(comparedBands([NaN], [0]).share, 0);
});

test("the file says which bands are empty as soon as it is chosen", async () => {
  const third = (c) => c.filter((_, b) => b % 3 === 0); // the test's own writer stops short of 200 bands
  const want = Array.from({ length: 95 }, (_, k) => k).filter((k) => gap[k * 3]);
  const told = async (c) => { const r = cubeReader(multibandTiff(third(c), 40, 25)); await r.open(); return r.empty(); };
  assert.deepEqual(await told(cube(() => -0.01)), want);
  assert.deepEqual(await told(cube()), []);
});

test("the tab counts what was used, says what was left out and keeps it with the raster; the three feature windows lie clear of the water vapour", () => {
  const s = fs.readFileSync(new URL("../src/components/HyperspectralTab.jsx", import.meta.url), "utf8");
  assert.match(s, /n: used\.length, valid/);
  assert.match(s, /bands: used\.length, \.\.\.\(left\.size \? \{ bandsLeftOut: left\.size \} : \{\}\)/);
  assert.match(s, /if \(share < 0\.8\) throw/);
  assert.match(s, /used\.length < LEAST_BANDS\) throw/);
  for (const f of Object.keys(FEATURES)) assert.equal(featureBands(wl, f).filter((i) => gap[i]).length, 0, f);
});
