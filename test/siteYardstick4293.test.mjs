// TASKS.csv #4293 — one spacing yardstick (the Kendal review's root 1: 5 holes on 3 pads gave 250 m cells, a 1.5 km collar reach, 'interpolated' support; each caller was fixed on its own). Eight functions
// measured 'the drill spacing' with a pad of 2 m, 5 m or none, so a 2 m fan at each of five pads 300 m apart read 2.2 m in one tool and 300 m in the next. They all go through lib/siteYardstick.js now,
// on the pad rule of #2545 (a tenth of the nearest-collar distance, 3 to 25 m). SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { siteYardstick, siteSpacingM, reachM, SPARSE_SITES } from "../src/lib/siteYardstick.js";
import { holeSpacingSummary, padRuleM } from "../src/lib/holeSpacing.js";
import { medianSiteSpacing as evidenceSpacing } from "../src/lib/evidenceSources.js";
import { medianSiteSpacing as trendSpacing } from "../src/lib/trendThin.js";
import { medianCollarSpacing, autoHaloParams } from "../src/lib/viewer/geomathModelling.js";
import { siteSpacing } from "../src/lib/auto/autoCommon.js";
import { defaultReach } from "../src/lib/subcropOutlines.js";
import { drillSitesOf } from "../src/lib/estimation.js";
import { drillSiteSpacing } from "../src/lib/drillSpacing.js";

const col = (pts) => pts.map(([x, y], i) => ({ hole_id: "H" + i, x, y }));
const FANS = col([0, 1, 2, 3, 4].flatMap((k) => [[k * 300, 0], [k * 300 + 2, 1]])); // 10 holes: a 2 m fan at each of 5 pads 300 m apart
const KENDAL = col([[0, 0], [0, 0], [500, 0], [505, 5], [250, 430]]); // 5 holes on 3 pads: a pair at one collar, a pair 7 m apart
const GRID = col(Array.from({ length: 100 }, (_, i) => [(i % 10) * 25, Math.floor(i / 10) * 25])); // 25 m grid

test("every caller reads the same spacing: the fans' 300 m, the 3 pads' 497 m, the grid's 25 m", () => {
  for (const [name, c, want] of [["fans", FANS, 300], ["Kendal-like", KENDAL, 497], ["grid", GRID, 25]]) {
    const y = siteYardstick(c);
    assert.ok(Math.abs(y.spacingM - want) < 1, `${name}: ${y.spacingM}`);
    for (const [who, v] of [["holeSpacingSummary", holeSpacingSummary(c).medianM], ["evidence", evidenceSpacing(c)], ["trendThin", trendSpacing(c)], ["autoCommon.siteSpacing", siteSpacing(c).spacing], ["halo / reach scale", medianCollarSpacing(c)], ["siteSpacingM", siteSpacingM(c)]]) {
      assert.equal(v, y.spacingM, `${name}: ${who}`);
    }
  }
  assert.equal(siteYardstick(FANS).sites, 5);
  assert.equal(siteYardstick(KENDAL).sites, 3);
  assert.equal(siteYardstick(GRID).sites, 100);
});

test("the sparse flag, the reach helper and the old 2 m reading", () => {
  assert.equal(SPARSE_SITES, 5);
  assert.equal(siteYardstick(KENDAL).sparse, true);
  assert.equal(siteYardstick(FANS).sparse, false, "five sites is not sparse");
  assert.equal(siteYardstick(GRID).sparse, false);
  assert.equal(siteYardstick([{ x: 0, y: 0 }]), null);
  const y = siteYardstick(KENDAL);
  assert.equal(Math.round(reachM(y, { mult: 2.5, floorM: 10 })), 1241, "no ceiling: as before");
  assert.equal(reachM(y, { mult: 2.5, floorM: 10, ceilM: 1000 }), 1000);
  assert.equal(reachM(y, { mult: 2.5, ceilM: 1000, sparseCeilM: 300 }), 300, "the lower ceiling when sparse");
  assert.equal(reachM(siteYardstick(GRID), { mult: 2.5, ceilM: 1000, sparseCeilM: 300 }), 62.5, "not sparse: the ordinary ceiling");
  assert.equal(reachM(siteYardstick(GRID), { mult: 0.1, floorM: 10 }), 10, "the floor");
  assert.equal(reachM(null, { mult: 2 }), null);
  // the two-metre pad of drillSiteSpacing read the fans as 2.2 m; the pad rule reads 300 m
  assert.equal(padRuleM(FANS), 3, "a tenth of the 2.2 m nearest-collar distance, kept to 3 m: the fans merge");
});

test("the defaults taken from the spacing no longer disagree on fans", () => {
  const h = autoHaloParams(FANS);
  assert.equal(h.spacing, 300);
  assert.equal(h.radius, 360, "1.2 x 300 m: it sat on its 15 m floor while Estimation's search was 750 m");
  assert.equal(defaultReach(FANS), 250, "twice the spacing (600 m) at the 250 m ceiling of part b: it was 5 m");
  assert.equal(siteSpacing(FANS).sites, 5);
});

test("estimation's drill-site count takes the same pad: a pair of holes a few metres apart is one site", () => {
  const byHole = new Map([
    ["A", [{ x: 0, y: 0, z: 100 }]], ["B", [{ x: 6, y: 0, z: 100 }]], // 6 m apart: one pad
    ["C", [{ x: 500, y: 0, z: 100 }]], ["D", [{ x: 250, y: 430, z: 100 }]], ["E", [{ x: 500, y: 430, z: 100 }]],
  ]);
  const s = drillSitesOf(byHole);
  assert.equal(s.get("A"), s.get("B"));
  assert.equal(new Set(s.values()).size, 4);
  const src = fs.readFileSync(new URL("../src/lib/estimation.js", import.meta.url), "utf8");
  assert.match(src, /const padM = padRuleM\(tops\);/);
});

test("scan: no other file measures the drill spacing", () => {
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|jsx)$/.test(e.name)) files.push(p); } };
  walk(path.join(process.cwd(), "src"));
  const rel = (f) => path.relative(process.cwd(), f).replace(/\\/g, "/");
  // the two-metre pad of drillSiteSpacing stays for the section window's default buffer only (#2517's 25 m grid case relies on it); holeSpacing.js holds the pad rule and the all-sites search
  const calls = files.filter((f) => /\bdrillSiteSpacing\(|\bsitesAndNearest\(/.test(fs.readFileSync(f, "utf8"))).map(rel).sort();
  assert.deepEqual(calls, ["src/lib/drillSpacing.js", "src/lib/holeSpacing.js", "src/modules/viewer/ViewerParts.jsx"]);
  const pads = files.filter((f) => /Math\.min\(25, Math\.max\(3,/.test(fs.readFileSync(f, "utf8"))).map(rel);
  assert.deepEqual(pads, ["src/lib/holeSpacing.js"], "the pad rule is written once");
  // each former measure is a one-line door onto the yardstick
  for (const [f, re] of [["src/lib/trendThin.js", /export const medianSiteSpacing = \(collars, padM = null\) => siteSpacingM\(collars, padM\);/], ["src/lib/evidenceSources.js", /export const medianSiteSpacing = \(collars, padM = null\) => siteSpacingM\(collars, padM\);/],
    ["src/lib/viewer/geomathModelling.js", /export const medianCollarSpacing = \(collarList\) => siteSpacingM\(collarList\);/], ["src/lib/auto/autoCommon.js", /const r = siteYardstick\(pts\);/], ["src/lib/subcropOutlines.js", /reachM\(siteYardstick\(points\), \{ mult: 2, floorM: 5, ceilM: SUBCROP_REACH_CEIL_M \}\)/]]) {
    assert.match(fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), re, f);
  }
  assert.match(fs.readFileSync(new URL("../src/modules/viewer/ViewerParts.jsx", import.meta.url), "utf8"), /TASKS\.csv #4293 — the section window's own 2 m pad/);
});

test("collars on a line do not hang the search: 3 collars 5 km apart took 94 s (a cell the size of the pad, a ring search of a million rings)", () => {
  const line = col([[0, 0], [5000, 0], [10000, 0]]);
  const t0 = Date.now();
  assert.equal(siteYardstick(line).spacingM, 5000);
  assert.equal(holeSpacingSummary(line).medianM, 5000);
  assert.equal(evidenceSpacing(line), 5000);
  assert.equal(siteSpacing(line).spacing, 5000);
  assert.equal(drillSiteSpacing(line, { siteM: 0.01, minBuffer: 0, maxBuffer: Infinity }).spacing, 5000);
  assert.equal(siteYardstick(col(Array.from({ length: 50 }, (_, i) => [1000, i * 25]))).spacingM, 25);
  assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
});
