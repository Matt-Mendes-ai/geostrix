// TASKS.csv #5262 (study #5256) — likely faults from the holes: steps in the tops between neighbouring holes, missing section (normal),
// repeats (reverse); fold repeats told apart; nothing added to the model unasked. Made-up holes on a grid; synthetic layers only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { faultSuggestions, stackHoleRuns } from "../src/lib/faultSuggest.js";

const THICK = 30, N = 5; // five units 30 m thick, the last one open below
// vertical holes on a 5 x 5 grid, 200 m apart; tops dip gently west; offset(x, y, z) lowers the stack's level (a fault)
function grid({ offset = () => 0, thick = () => THICK, depth = 220 } = {}) {
  const holes = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    const x = 100 + 200 * i, y = 100 + 200 * j, z0 = 500, id = `DH-23-${String(holes.length + 1).padStart(3, "0")}`;
    const levelAt = (z) => { // stratigraphic depth below the stack's first top at this elevation
      const top0 = 480 + 0.02 * x - offset(x, y, z);
      return top0 - z;
    };
    const unitAt = (z) => { let s = levelAt(z), k = 0; if (s < 0) return 0; while (k < N - 1 && s >= thick(k, x, y)) { s -= thick(k, x, y); k++; } return k; };
    const runs = [];
    for (let d = 0; d < depth; d += 0.5) {
      const z = z0 - d - 0.25, k = unitAt(z), l = runs[runs.length - 1];
      if (l && l.k === k) l.base = { x, y, z: z0 - d - 0.5 }; else runs.push({ k, top: { x, y, z: z0 - d }, base: { x, y, z: z0 - d - 0.5 } });
    }
    holes.push({ id, x, y, runs });
  }
  return holes;
}

test("a layer stack with no fault: nothing suggested", () => {
  const r = faultSuggestions({ holes: grid(), n: N });
  assert.deepEqual(r.faults, []);
  assert.equal(r.folded, false);
});

test("a north-south normal fault, east side down 40 m: one step fault between the columns, its strike, down side and throw", () => {
  const holes = grid({ offset: (x) => (x > 500 ? 40 : 0) });
  const r = faultSuggestions({ holes, n: N });
  assert.equal(r.faults.length, 1, JSON.stringify(r.faults.map((f) => [f.kind, f.strikeAz, f.downAz, f.throwM])));
  const f = r.faults[0];
  assert.equal(f.kind, "step");
  assert.ok(Math.min(f.strikeAz, 180 - f.strikeAz) < 10, `strike ${f.strikeAz}`);
  assert.ok(Math.abs(f.downAz - 90) < 10, `down ${f.downAz}`);
  assert.ok(Math.abs(f.throwM - 40) < 2, `throw ${f.throwM}`);
  const xOf = (id) => holes.find((h) => h.id === id).x;
  assert.ok(xOf(f.holes[0]) <= 500 && xOf(f.holes[1]) > 500, "the pair straddles the fault, the higher side first");
  assert.ok(f.steps.length >= 3);
});

test("a hole that loses a unit to a normal fault is a missing-section sign, joined to the fault's line", () => {
  // the fault dips 40 east: holes east of it cross it at depth, where 40 m of section goes missing
  const holes = grid({ offset: (x, y, z) => (x - 520 - (400 - z) * 1.2 > 0 ? 40 : 0), depth: 300 });
  const r = faultSuggestions({ holes, n: N });
  const f = r.faults.find((q) => q.kind === "step");
  assert.ok(f, "a step fault");
  assert.ok(f.signs.some((s) => s.kind === "missing"), JSON.stringify(f.signs));
  assert.equal(f.sign, "normal");
});

test("a reverse fault repeats units the same way up: a reverse sign", () => {
  // north of y = 500 the stack is 45 m higher above a fault dipping north; holes there pass back into the lower block at depth
  const holes = grid({ offset: (x, y, z) => ((y - 500) - (420 - z) / Math.tan(Math.PI / 5) > 0 ? -45 : 0), depth: 300 });
  const r = faultSuggestions({ holes, n: N });
  assert.ok(r.faults.some((f) => f.sign === "reverse" && f.signs.some((s) => s.kind === "repeat")), JSON.stringify(r.faults.map((f) => [f.kind, f.sign, f.signs.map((s) => s.kind)])));
  assert.equal(r.folded, false);
});

test("repeats in mirror order (3, 2, 1) in two holes, or bedding that dips both ways (#5244), are a fold: nothing suggested", () => {
  const holes = grid();
  const fold = (h) => { const z = 300; h.runs = [0, 1, 2, 3, 2, 1].map((k, i) => ({ k, top: { x: h.x, y: h.y, z: z - 30 * i }, base: { x: h.x, y: h.y, z: z - 30 * i - 30 } })); };
  fold(holes[6]); fold(holes[18]);
  const r = faultSuggestions({ holes, n: N });
  assert.equal(r.folded, true);
  assert.deepEqual(r.faults, []);
  assert.ok(r.foldRepeats >= 2);
  const thrust = grid({ offset: (x, y, z) => ((y - 500) - (420 - z) / Math.tan(Math.PI / 5) > 0 ? -45 : 0), depth: 300 });
  const b = faultSuggestions({ holes: thrust, n: N, foldedBedding: true });
  assert.equal(b.folded, true);
  assert.deepEqual(b.faults, [], "with bedding both ways the same repeats are folds");
});

test("a thin unit that pinches out, or a gap across a marked unconformity, is no fault", () => {
  const pinch = grid({ thick: (k, x) => (k === 1 ? Math.max(0, 6 - x / 150) : THICK) });
  assert.deepEqual(faultSuggestions({ holes: pinch, n: N }).faults, []);
  // units 1 and 2 cut out under an unconformity above unit 3 in the east (an erosional gap)
  const eroded = grid();
  for (const h of eroded.filter((q) => q.x > 500)) { const keep = h.runs.filter((r) => r.k === 0 || r.k >= 3); keep[0].base = keep[1].top; h.runs = keep; }
  const withBreak = faultSuggestions({ holes: eroded, n: N, packageOf: [0, 0, 0, 1, 1] });
  assert.ok(!withBreak.faults.some((f) => f.kind === "missing" || f.signs.some((s) => s.kind === "missing")), JSON.stringify(withBreak.faults));
});

test("stackHoleRuns: each hole's stack runs down the hole, touching runs of a unit merged, other units passed over", () => {
  const rows = [
    { hole_id: "DH-23-001", from: 0, to: 10, value: "A" }, { hole_id: "DH-23-001", from: 10, to: 12, value: "DYKE" },
    { hole_id: "DH-23-001", from: 12, to: 20, value: "A" }, { hole_id: "DH-23-001", from: 20, to: 35, value: "B" },
  ];
  const kOf = new Map([["A", 0], ["B", 1]]);
  const collars = [{ hole_id: "DH-23-001", x: 10, y: 20, z: 100 }];
  const trace = () => [{ md: 0, x: 10, y: 20, z: 100 }, { md: 50, x: 10, y: 20, z: 50 }];
  const pointOnTrace = (pts, md) => ({ x: 10, y: 20, z: 100 - md });
  const [h] = stackHoleRuns(rows, kOf, collars, trace, pointOnTrace);
  assert.deepEqual(h.runs.map((r) => [r.k, r.top.z, r.base.z]), [[0, 100, 80], [1, 80, 65]]);
  assert.equal(h.x, 10);
});

test("the stack's Faults step lists them on request and never adds one", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/panes/FaultHints.jsx", import.meta.url), "utf8");
  assert.match(src, /aria-expanded=\{open\}/);
  assert.doesNotMatch(src, /setStackFaults/);
  const pane = fs.readFileSync(new URL("../src/modules/viewer/panes/StackPane.jsx", import.meta.url), "utf8");
  assert.match(pane, /<FaultHints hints=\{faultHints\} \/>/);
  const panes = fs.readFileSync(new URL("../src/modules/viewer/ModellingPanes.jsx", import.meta.url), "utf8");
  assert.match(panes, /import\("\.\.\/\.\.\/lib\/faultSuggest\.js"\)/, "loaded on demand");
});
