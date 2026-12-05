// TASKS.csv #4311 / #4312 (re-test of #4265 and #3818): with no terrain, an Elev the app filled ('Use it', an earlier 'Solve collar') was read back as 'the typed Elev', so the next
// far solve skipped the 100 / 200 m rule and put a collar a kilometre from any collar at the elevation interpolated beside a pad. Only a typed Elev is trusted now. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { elevKind, typedElevOf, collarFillSource, judgedCollarZ } from "../src/lib/collarFill.js";
import { solveCollarForTarget } from "../src/lib/holePlanning.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ground = Object.assign(() => 700, { near: (x) => ({ nearestM: Math.abs(x), zMin: 690, zMax: 720 }) });

test("whose Elev is in the box: typed, a collar's own, or one the app read off the ground", () => {
  assert.equal(elevKind("typed"), "typed");
  assert.equal(elevKind("solved at the typed elevation"), "typed", "the solve at the user's own number leaves it theirs");
  assert.equal(elevKind("collar SYN-A-001"), "collar");
  for (const s of [collarFillSource(judgedCollarZ(null, ground, 500, 50, 0).f), `solved on ${collarFillSource(null)}`, "solved on the terrain", "the terrain at the typed E / N", "the terrain at the target's E / N", "the terrain", "picked on the view (the terrain)"])
    assert.equal(elevKind(s), "ground", s);
});

test("a solve stands only on a typed Elev", () => {
  assert.equal(typedElevOf("700", "typed"), 700);
  assert.equal(typedElevOf(812, "solved at the typed elevation"), 812);
  assert.ok(Number.isNaN(typedElevOf(700, "solved on the ground interpolated between the nearest collars (no terrain)")), "#4312: an earlier solve's ground");
  assert.ok(Number.isNaN(typedElevOf(703, collarFillSource(null))), "#4311: 'Use it'");
  assert.ok(Number.isNaN(typedElevOf(709, "collar SYN-A-001")));
  assert.ok(Number.isNaN(typedElevOf("", "typed")));
  assert.ok(Number.isNaN(typedElevOf("abc", "typed")));
});

test("a near solve then a far one, nothing typed between: the near one's Elev is not carried over (#4312)", () => {
  const flat = Object.assign(() => 700, { near: (x, y) => ({ nearestM: Math.hypot(x, y), zMin: 690, zMax: 720 }) });
  const solve = (ty) => { const r = solveCollarForTarget({ x: 0, y: ty, z: 500 }, 0, -60, { groundAt: flat }); return { r, j: judgedCollarZ(null, flat, 500, r.x, r.y) }; };
  const near = solve(230);
  assert.equal(near.j.far, false);
  const zSource = `solved on ${near.j.source}`; // what the form keeps with the Elev it filled
  assert.equal(solve(1230).j.far, true);
  assert.ok(Number.isNaN(typedElevOf(near.r.z, zSource)), "nothing to fall back on: refused, as from an empty form");
});

test("wiring: Solve collar, an edit of E / N and the line / grid pattern read it", () => {
  const p = read("src/components/PlannedHoleParts.jsx");
  assert.match(p, /const typedElev = typedElevOf\(draft\.z, zSource\);/);
  assert.match(p, /surfaceZ: typedElev \}\); \/\/ ground: #2100/);
  assert.match(p, /if \(Number\.isFinite\(typedElev\)\) \{ r = solveCollarForTarget\(/);
  assert.doesNotMatch(p, /surfaceZ: draft\.z === "" \? NaN : Number\(draft\.z\)/, "the box is not read as typed any more");
  assert.match(p, /if \(elevKind\(zSource\) === "ground" && String\(v\) !== String\(draft\[k\]\)\) \{ set\("z", ""\); setZSource\("typed"\); \}/);
  for (const k of ["x", "y"]) assert.match(p, new RegExp(`dropGroundElev\\("${k}", v\\); editCollar\\("${k}", v\\)`));
  assert.match(p, /if \(String\(v\) !== String\(draft\.z\)\) setZSource\("typed"\); editCollar\("z", v\);/, "tabbing through the Elev box types nothing");
  assert.match(p, /<PlannedHolePattern start=\{\{ x: draft\.x, y: draft\.y, z: elevKind\(zSource\) === "ground" \? "" : draft\.z \}\}/);
  assert.match(read("src/components/PlannedHolePattern.jsx"), /zSource: startSource \}/);
});
