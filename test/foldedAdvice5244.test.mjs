// TASKS.csv #5244 — fold-aware advice. On a folded pile every notice read the fold's repeats as a flat pile's interbeds, a steep body
// (Closed body / Veins) or enclosed bodies (geoML). Repeats down the holes with bedding dipping both ways (or overturned) now say
// 'folded layers' and Conformable. Made-up holes and synthetic attitudes; the coal-like and flat cases must give no fold.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beddingBothWays, foldedLayers, isBeddingType, beddingPlanes } from "../src/lib/foldedLayers.js";
import { stackRepeats } from "../src/lib/stackOrderFromHoles.js";
import { suggestShape } from "../src/lib/geomlBodies.js";

const limb = (n, dip, dd, extra = {}) => Array.from({ length: n }, (_, i) => ({ dip: dip + (i % 3) - 1, dipDir: (dd + 4 * (i % 5) - 8 + 360) % 360, ...extra }));

test("#5244 bedding dips both ways on two limbs, not on a homocline or a flat pile", () => {
  assert.equal(beddingBothWays([...limb(6, 45, 85), ...limb(4, 35, 262)]).both, true);
  assert.equal(beddingBothWays([...limb(6, 45, 355), ...limb(4, 35, 178)]).both, true); // the axis wraps through north
  assert.equal(beddingBothWays(limb(12, 30, 90)).both, false);
  assert.equal(beddingBothWays([...limb(6, 5, 85), ...limb(6, 4, 265)]).both, false); // gentle dips both ways: a flat pile
  assert.equal(beddingBothWays([...limb(12, 40, 90), ...limb(1, 40, 270)]).both, false); // one stray pick is not a limb
  assert.equal(beddingBothWays([...limb(6, 40, 90), ...limb(6, 40, 180)]).both, false); // square to each other: not opposite limbs
});

// six made-up holes through a fold: SST / LST / MDS down the upper limb, then back up through LST and SST on the overturned one
const foldRows = [];
for (let i = 0; i < 6; i++) {
  const h = `DH-23-${String(i + 1).padStart(3, "0")}`, seq = i < 4 ? ["SST", "LST", "MDS", "LST", "SST"] : ["SST", "LST", "MDS"];
  seq.forEach((u, k) => foldRows.push({ hole_id: h, from: 30 * k, to: 30 * (k + 1), value: u }));
}
const kOf = new Map(["SST", "LST", "MDS"].map((u, k) => [u, k]));

test("#5244 repeats down the holes with two limbs of bedding are folded layers", () => {
  const rep = stackRepeats(foldRows, kOf, 3);
  assert.equal(rep.repeating, 4);
  const f = foldedLayers(rep, [...limb(6, 40, 90), ...limb(5, 50, 270)]);
  assert.equal(f.folded, true);
  assert.equal(f.by, "dips");
  assert.equal(foldedLayers(rep, limb(10, 40, 90)).folded, false); // repeats but one dip direction: a steep body or sheets, as before
  assert.equal(foldedLayers(rep, [...limb(8, 40, 90), ...limb(3, 40, 95, { overturned: true })]).by, "overturned");
});

test("#5244 no fold notice on a coal-like pile (no repeats) or with no bedding", () => {
  const coal = [];
  for (let i = 0; i < 12; i++) ["OB", "SST", "SA", "IB1", "SB", "IB2"].forEach((u, k) => coal.push({ hole_id: `DH-23-${100 + i}`, from: 10 * k, to: 10 * k + 9, value: u }));
  const ck = new Map(["SST", "SA", "IB1", "SB", "IB2"].map((u, k) => [u, k]));
  assert.equal(foldedLayers(stackRepeats(coal, ck, 5), [...limb(6, 40, 90), ...limb(5, 50, 270)]).folded, false);
  assert.equal(foldedLayers(stackRepeats(foldRows, kOf, 3), []).folded, false);
});

test("#5244 bedding planes: bedding-named types and outcrop rows; overturned as the import marks it", () => {
  assert.deepEqual(["BED", "bd", "S0", "Bedding", "bedding_s0", "FLT", "VN", "FOL"].map(isBeddingType), [true, true, true, true, true, false, false, false]);
  const planes = beddingPlanes([{ value: "BED", dip: 40, azimuth: 90, overturned: "Y" }, { value: "FLT", dip: 80, azimuth: 10 }], [{ dip: 30, dipDir: 270 }], (v) => v === "Y");
  assert.deepEqual(planes, [{ dip: 40, dipDir: 90, overturned: true }, { dip: 30, dipDir: 270 }]);
});

test("#5244 geoML: a unit cut twice in most holes is layers when bedding dips both ways", () => {
  const spans = [], points = [];
  for (let i = 0; i < 6; i++) for (const z of [400, 340]) { spans.push({ hole_id: `DH-23-${i}`, start: points.length, count: 2, from: 20 }); points.push([i * 50, 0, z], [i * 50, 0, z - 10]); }
  assert.equal(suggestShape(spans, points, 6).reason, "several");
  const s = suggestShape(spans, points, 6, { foldedBedding: true });
  assert.equal(s.shape, "layers");
  assert.equal(s.reason, "folded");
});

test("#5244 the stack says it once, leaves out the steep-body advice and the repeats question, and passes the reading on", () => {
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(runs, /gatherLithoSurfaceSpec\(target, traces, \{ silent: true, pileOrder, underOverburden: under, extraBases,.* stackPile, folded: !!fold \}\)/);
  assert.match(runs, /if \(multi\.length && !folded\)/);
  assert.match(runs, /if \(folded\) \{ \/\* #5244[^}]*\} else if \(per\.size >= 4/);
  assert.match(runs, /if \(!fold && rep\.holes >= 3/);
  assert.match(runs, /stackOpts\.folded \? FOLD_EXPLAIN_FOLDED : FOLD_EXPLAIN/);
  assert.match(runs, /if \(r\?\.conflicts && stackOpts\.folded\) r = r\.duplicates \|\| r\.close \|\| r\.orientations \? \{ \.\.\.r, conflicts: 0 \} : null;/, "the pick check leaves the fold's stacked picks to the fold notice");
  const keys = [
    "Folded layers: units repeat down {r} of {h} holes and bedding dips both ways. Conformable, one surface per unit, models them.",
    "Folded layers: units repeat down {r} of {h} holes and {n} bedding picks are overturned. Conformable, one surface per unit, models them.",
    "Folded layers: a top folding back is expected.",
    "Repeats; bedding dips both ways."];
  for (const l of ["es", "pt", "fr", "ar"]) { const j = JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")); keys.forEach((k) => assert.ok(k in j, `${l}: ${k}`)); }
});
