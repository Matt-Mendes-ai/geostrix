// TASKS.csv #5251 (Matt's decision, 2026-12-19, from the #5249 study) — a fold trend offered when the bedding forms a girdle: the axis from the
// girdle, the axial plane's dip and side set by the geologist (vertical by default, with range x0.5), ratios 5 : 3 : 1, never applied unasked.
// Synthetic attitudes only: a made-up cylindrical fold about 000/05, a homocline and a flat pile.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { foldAxis, foldTrend, FOLD_RATIOS, VERTICAL_RANGE } from "../src/lib/foldTrend.js";
import { trendBasis } from "../src/lib/trend.js";
import { trendPlungeToVec } from "../src/lib/stereonet.js";

const rad = Math.PI / 180, deg = 180 / Math.PI;
// bedding of a cylindrical fold: upward normals at right angles to the axis, limbs from -lim to +lim degrees off the hinge
function foldBedding(axisTrend, axisPlunge, lim = 60, step = 8) {
  const a = trendPlungeToVec(axisTrend, axisPlunge), A = [a.x, a.y, a.z];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const nrm = (p) => { const l = Math.hypot(...p); return p.map((v) => v / l); };
  const e1 = nrm(cross(A, [0, 0, 1])), e2 = nrm(cross(e1, A)), out = [];
  for (let t = -lim; t <= lim; t += step) {
    let n = e1.map((v, i) => Math.sin(t * rad) * v + Math.cos(t * rad) * e2[i]);
    if (n[2] < 0) n = n.map((v) => -v);
    out.push({ dip: Math.acos(n[2]) * deg, dipDir: ((Math.atan2(n[0], n[1]) * deg) + 360) % 360 });
  }
  return out;
}
const angle = (u, v) => Math.acos(Math.min(1, Math.abs(u.x * v.x + u.y * v.y + u.z * v.z))) * deg;

test("#5251 the fold axis comes from a bedding girdle; a homocline or a flat pile gives none", () => {
  const ax = foldAxis(foldBedding(0, 5));
  assert.ok(ax, "a girdle gives an axis");
  assert.ok(Math.min(ax.trend, 360 - ax.trend) < 1 && Math.abs(ax.plunge - 5) < 1, `${ax.trend} / ${ax.plunge}`);
  const ax2 = foldAxis(foldBedding(140, 20));
  assert.ok(Math.abs(ax2.trend - 140) < 1 && Math.abs(ax2.plunge - 20) < 1, `${ax2.trend} / ${ax2.plunge}`);
  const homocline = Array.from({ length: 14 }, (_, i) => ({ dip: 30 + (i % 3), dipDir: 60 + (i % 5) }));
  assert.equal(foldAxis(homocline), null);
  const flat = Array.from({ length: 14 }, (_, i) => ({ dip: 3 + (i % 3), dipDir: (i * 47) % 360 }));
  assert.equal(foldAxis(flat), null);
  assert.equal(foldAxis([]), null);
  // a trend just west of north reads 0, never 360 (the live offer said "5° → 360°")
  const nw = foldAxis(foldBedding(359.98, 5));
  assert.ok(nw.trend >= 0 && nw.trend < 360, String(nw.trend));
  assert.ok(!/360/.test(foldTrend({ trend: 359.97, plunge: 5 }).name), foldTrend({ trend: 359.97, plunge: 5 }).name);
});

test("#5251 the fold trend's major axis is the fold axis, in the chosen axial plane, 5 : 3 : 1", () => {
  const axis = { trend: 0, plunge: 5 };
  const v = foldTrend(axis); // vertical by default
  assert.equal(v.dip, 90);
  assert.deepEqual(v.ratios, FOLD_RATIOS);
  assert.deepEqual(FOLD_RATIOS, { max: 5, int: 3, min: 1 });
  assert.equal(v.fold.range, VERTICAL_RANGE);
  assert.equal(VERTICAL_RANGE, 0.5);
  const b = trendBasis(v);
  assert.ok(angle(b.major, trendPlungeToVec(0, 5)) < 0.5, "major = the fold axis");
  assert.ok(Math.abs(b.minor.z) < 1e-6, "a vertical axial plane has a horizontal normal");
  // the plane dipping 60 west (the geologist's choice): the axis stays the major axis, the minor is the plane's normal, the range is GemPy's own
  const w = foldTrend(axis, { axialDip: 60, side: -1 });
  assert.equal(w.dip, 60);
  // the plane holds the axis, so it dips a little off due west: cos(beta) = tan 5 / tan 60, beta = 87.1
  assert.ok(Math.abs(w.dipAzimuth - 272.9) < 0.15, String(w.dipAzimuth));
  assert.equal(w.fold.range, undefined);
  const bw = trendBasis(w);
  assert.ok(angle(bw.major, trendPlungeToVec(0, 5)) < 0.5);
  const nW = { x: Math.sin(60 * rad) * Math.sin(272.9 * rad), y: Math.sin(60 * rad) * Math.cos(272.9 * rad), z: Math.cos(60 * rad) };
  assert.ok(angle(bw.minor, nW) < 0.5, "the minor axis is the axial plane's normal");
  assert.ok(Math.abs(foldTrend(axis, { axialDip: 60, side: 1 }).dipAzimuth - 87.1) < 0.15);
  // a plane cannot dip less than the axis plunges: it is raised to hold the axis
  const steep = foldTrend({ trend: 140, plunge: 40 }, { axialDip: 20, side: 1 });
  assert.equal(steep.dip, 40);
  assert.ok(angle(trendBasis(steep).major, trendPlungeToVec(140, 40)) < 0.5);
});

test("#5251 wiring: the stack run offers it on folded layers with a girdle; the pane, the run's range and the stereonet use it", () => {
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(runs, /foldAxis\(/, "the stack run reads the girdle axis");
  assert.match(runs, /setFoldOffer\(/, "and offers the fold trend");
  assert.match(runs, /fold\?\.range/, "a vertical fold trend runs at its own range when the range is Auto");
  const pane = readFileSync(new URL("../src/modules/viewer/panes/StackPane.jsx", import.meta.url), "utf8");
  assert.match(pane, /<FoldTrendOffer/);
  const offer = readFileSync(new URL("../src/modules/viewer/panes/FoldTrendOffer.jsx", import.meta.url), "utf8");
  assert.match(offer, /foldTrend\(/);
  assert.match(offer, /use: \{ \.\.\.\(s\.use \|\| \{\}\), implicit: /, "added and used for geology models on the click only");
  assert.match(offer, /if \(!offer \|\| inUse\?\.fold \|\|/, "offered again once no fold trend is in use");
  const net = readFileSync(new URL("../src/components/StereonetModal.jsx", import.meta.url), "utf8");
  assert.match(net, /useFoldOffer\(/, "the stereonet draws the fold trend's axial plane and axis");
});
