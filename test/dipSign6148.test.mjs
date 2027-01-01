// TASKS.csv #6148 — one dip without its minus sign: Data QC names the depth and the stations beside it, and the bend there is counted with its direction
import test from "node:test";
import assert from "node:assert/strict";
import { runDataQC, oddDipSigns } from "../src/lib/dataQC.js";
import { desurveyHole } from "../src/lib/desurvey.js";

const hole = (dips, { step = 50, az = 45, dip = dips[0], length = null, az2 = az } = {}) => ({
  collars: [{ hole_id: "H1", x: 0, y: 0, z: 0, azimuth: az, dip, length: length ?? (dips.length - 1) * step }],
  survey: dips.map((d, i) => ({ hole_id: "H1", depth: i * step, azimuth: i % 2 ? az2 : az, dip: d })),
});
const said = (h) => runDataQC({ project: {}, layers: {}, assays: [], ...h }).issues.filter((i) => i.category === "Survey").map((i) => ({ sev: i.severity, m: i.message }));
const has = (l, re) => l.some((i) => re.test(i.m)), UP = /^Points upward/, SIGN = /is a minus sign missing/;

test("one station without its minus sign is named with its depth and neighbours; no advice to re-import the good ones; its bend is an error", () => {
  const l = said(hole([70, 69, 68, 67, -66, 65, 64, 63]));
  assert.ok(l.some((i) => i.m === "Dip 66° at 200 m, beside −67° at 150 m, −65° at 250 m: is a minus sign missing or extra?"), JSON.stringify(l));
  assert.ok(!has(l, UP));
  const bend = l.find((i) => /^Dogleg/.test(i.m)); assert.equal(bend.sev, "error"); assert.match(bend.m, /^Dogleg 133\.0° over 50\.0 m between 150 m and 200 m/);
});
test("the bend it reports is the one the trace makes", () => {
  // the trace is a circular arc cut into n equal chords: two chords in a row turn by 1/n of its bend
  const h = hole([67, -66], { step: 50, length: 50 }), p = desurveyHole(h.collars[0], h.survey), dir = (i) => { const d = ["x", "y", "z"].map((k) => p[i + 1][k] - p[i][k]), n = Math.hypot(...d); return d.map((q) => q / n); };
  const a = dir(0), b = dir(1), deg = ((Math.acos(a.reduce((s, q, i) => s + q * b[i], 0)) * 180) / Math.PI) * (p.length - 1);
  const m = /Dogleg ([\d.]+)°/.exec(said(h).map((i) => i.m).join("\n")); assert.ok(Math.abs(deg - Number(m[1])) < 0.2, `${deg} ${m[1]}`);
});
test("a hole that points upward as a whole keeps the advice, with no bend and no sign question", () => {
  const l = said(hole([-60, -60.5, -61, -61.5])); assert.ok(has(l, UP)); assert.ok(!has(l, SIGN) && !has(l, /^Dogleg/));
  assert.ok(has(said({ collars: [{ hole_id: "H1", x: 0, y: 0, z: 0, azimuth: 0, dip: -50, length: 100 }], survey: [] }), UP));
});
test("a hole that really passes through horizontal is not asked about its sign", () => {
  for (const dips of [[12, 8, 4, 1, -2, -5, -8], [2, 1, -1, 1, -1, 2], [-9, -5, -1, 3, 6], [40, 30, 20, 10, 0, -10, -20, -30], [3, -2], [25, 10, -8, -20]]) assert.equal(oddDipSigns(hole(dips, { step: 50 }).survey), null, dips.join(" "));
  assert.ok(has(said(hole([12, 8, 4, 1, -2, -5, -8])), UP));
});
test("the top, the end, two in a row, near vertical, a shallow hole, an upward hole and two stations", () => {
  const odd = (dips, o = {}) => { const r = oddDipSigns(hole(dips, o).survey, o.collarDip); return r && [r.n, r.at.depth, r.beside.map((b) => b.depth).join()]; };
  assert.deepEqual(odd([-60, 60, 60.5, 61]), [1, 0, "50"]);
  assert.deepEqual(odd([60, 60, 60.5, -61]), [1, 150, "100"]);
  assert.deepEqual(odd([60, 60, 60.5, -61], { step: 300 }), [1, 900, "600"], "far apart");
  assert.deepEqual(odd([60, -60, -60.5, 61, 61]), [2, 50, "0,150"]);
  assert.deepEqual(odd([60, -60, 60.5, -61, 61]), [2, 50, "0,100"]);
  assert.deepEqual(odd([89, 89.5, -89.6, 89]), [1, 100, "50,150"]);
  assert.deepEqual(odd([8, 8, -8, 8]), [1, 100, "50,150"]);
  assert.deepEqual(odd([-50, 50, -50]), [1, 50, "0,100"]);
  assert.deepEqual(odd([60, -60]), [1, 50, "0"]); assert.deepEqual(odd([60, -60], { collarDip: -60 }), [1, 0, "50"]);
});
test("bends of a hole that only points down are as before, also with an azimuth that turns near vertical", () => {
  assert.ok(!has(said(hole([89, 89, 89, 89], { az2: 225 })), /^Dogleg [^12]/)); // 2° across the vertical
  assert.match(said(hole([60, 45], { step: 3 })).find((i) => /^Dogleg/.test(i.m)).m, /^Dogleg 15\.0°/);
});
