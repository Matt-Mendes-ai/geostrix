// TASKS.csv #5254 (Matt, 2026-12-19) — outcrop bedding stations count toward the fold (#5244) and its axis (#5251), never in the model's field:
// a few core picks plus the stations find the fold and its axis; the run's notice says what the stations were used for; the stereonet opened
// beside a fold trend offer shows both sets. Synthetic planes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { foldAxis } from "../src/lib/foldTrend.js";
import { foldedLayers } from "../src/lib/foldedLayers.js";

const rad = Math.PI / 180;
// bedding of a cylindrical fold about the axis (trend, plunge), rotated `theta` degrees about it from the bed square to the axis
function bed(theta, trend = 0, plunge = 5) {
  const a = [Math.cos(plunge * rad) * Math.sin(trend * rad), Math.cos(plunge * rad) * Math.cos(trend * rad), -Math.sin(plunge * rad)];
  const h = [Math.cos(trend * rad), -Math.sin(trend * rad), 0]; // horizontal, square to the axis
  const n0 = [a[1] * h[2] - a[2] * h[1], a[2] * h[0] - a[0] * h[2], a[0] * h[1] - a[1] * h[0]]; // the pole of the bed at theta = 0
  const c = Math.cos(theta * rad), s = Math.sin(theta * rad), k = a[0] * n0[0] + a[1] * n0[1] + a[2] * n0[2];
  const cr = [a[1] * n0[2] - a[2] * n0[1], a[2] * n0[0] - a[0] * n0[2], a[0] * n0[1] - a[1] * n0[0]];
  let n = n0.map((v, i) => v * c + cr[i] * s + a[i] * k * (1 - c));
  if (n[2] < 0) n = n.map((v) => -v);
  return { dip: Math.acos(Math.min(1, n[2])) / rad, dipDir: ((Math.atan2(n[0], n[1]) / rad) + 360) % 360 };
}
const off = (ax) => { const v = (t, p) => [Math.cos(p * rad) * Math.sin(t * rad), Math.cos(p * rad) * Math.cos(t * rad), -Math.sin(p * rad)]; const x = v(ax.trend, ax.plunge), y = v(0, 5); return Math.acos(Math.min(1, Math.abs(x[0] * y[0] + x[1] * y[1] + x[2] * y[2]))) / rad; };
const reps = { holes: 12, repeating: 5 };

test("#5254 a few core picks plus outcrop stations find the fold and its axis", () => {
  const core = [40, 52, -45].map((t) => ({ ...bed(t) })); // two on one limb, one on the other: not 'both ways' alone
  const stations = [-18, -24, -30, 20, 26, 9, -6, 14].map((t) => bed(t));
  assert.equal(foldedLayers(reps, core).folded, false, "core alone: too sparse for the fold");
  const both = [...core, ...stations];
  assert.equal(foldedLayers(reps, both).folded, true, "the stations complete it");
  const ax = foldAxis(both);
  assert.ok(ax, "a girdle");
  assert.ok(off(ax) < 3, `axis ${ax.plunge}/${ax.trend} within a few degrees of 000/05`);
});

test("#5254 no fold and no axis on a gently dipping pile with stations", () => {
  let seed = 5254; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
  const planes = Array.from({ length: 30 }, () => ({ dip: 12 + 4 * rnd(), dipDir: (60 + 12 * rnd() + 360) % 360 }));
  assert.equal(foldAxis(planes), null);
  assert.equal(foldedLayers(reps, planes).folded, false);
});

test("#5254 wiring: the stations feed the fold check, the notice says so, the stereonet beside an offer shows both sets", () => {
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(runs, /const outcrop = outcropBeddingRows\(surfaceStructures\)/); assert.match(runs, /planes = bed\.planes;\r?\n\s*outcropNear = bed\.outcrop;\r?\n\s*const reps = stackRepeats\(rows, kOf, targets\.length\), f = foldedLayers\(reps, planes\);/); // #6107
  assert.match(runs, /axis: foldAxis\(planes\)/);
  const key = "{n} of {all} outcrop bedding measurement(s), those near the stack's holes, helped find folds and their axis; none are in the surfaces.";
  assert.ok(runs.includes(`notice("${key}"`));
  assert.ok(!runs.includes("were not used: the stack takes its orientations"), "the old wording is gone");
  for (const l of ["es", "pt", "fr", "ar"]) {
    const j = JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));
    assert.ok(key in j, l);
  }
  const net = readFileSync(new URL("../src/components/StereonetModal.jsx", import.meta.url), "utf8");
  assert.match(net, /useState\(downholePicks\.length \? \(foldOffer && surfacePicks\.length \? "both" : "downhole"\) : "surface"\)/);
  assert.ok(net.indexOf("const foldOffer = useFoldOffer()") < net.indexOf("const [source, setSource]"));
});
