// TASKS.csv #4123 (#4107 sweep) — a stack's youngest unit has no top of its own, so 'Build the blocks' gave it no blocks and no volume: a stack
// of two units came out as one. With a ground (the terrain, or the ground through the collars when none is loaded) it now fills the space
// between the highest top and the ground. Synthetic geometry only.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surfacesToBlock } from "../src/lib/surfaceSolids.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// a flat square at height z over [x0, x1] x [y0, y1]
const plane = (name, z, [x0, x1, y0, y1], extra = {}) => ({ name, unit: name.replace(/^Top of /, ""), role: "top", ...extra,
  positions: new Float64Array([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
const extent = [0, 100, 0, 100, -100, 100]; // 10 m blocks: 10 x 10 x 20
const count = (r, label) => r.counts[label] || 0;

test("with a ground, the unit above the highest top fills up to it", () => {
  const r = surfacesToBlock({ tops: [plane("Top of UNIT-B", 0, [0, 100, 0, 100])], extent, cell: 10, ground: () => 50, topUnit: "UNIT-A" });
  assert.equal(r.block.labels[0], "UNIT-A");
  assert.equal(count(r, "UNIT-A"), 10 * 10 * 5); // 0 to 50 m
  assert.equal(count(r, "UNIT-B"), 10 * 10 * 10); // -100 to 0 m
});

test("without a ground, or with no top in a column, the space above stays unmodelled, as before", () => {
  const noGround = surfacesToBlock({ tops: [plane("Top of UNIT-B", 0, [0, 100, 0, 100])], extent, cell: 10, topUnit: "UNIT-A" });
  assert.equal(noGround.block.labels[0], null);
  assert.equal(count(noGround, "UNIT-A"), 0);
  // the top covers only x < 50 and is not extended: the columns beyond it say nothing about the unit above
  const half = surfacesToBlock({ tops: [plane("Top of UNIT-B", 0, [0, 50, 0, 100])], extent, cell: 10, ground: () => 50, topUnit: "UNIT-A", extend: false });
  assert.equal(count(half, "UNIT-A"), 5 * 10 * 5);
  // the ground unknown in a column (NaN): nothing there either
  const holes = surfacesToBlock({ tops: [plane("Top of UNIT-B", 0, [0, 100, 0, 100])], extent, cell: 10, ground: (x) => (x < 50 ? 50 : NaN), topUnit: "UNIT-A" });
  assert.equal(count(holes, "UNIT-A"), 5 * 10 * 5);
});

test("no unit above when not asked, when a lower contact is in use, or when the unit already has a top", () => {
  const plain = surfacesToBlock({ tops: [plane("Top of UNIT-B", 0, [0, 100, 0, 100])], extent, cell: 10, ground: () => 50 });
  assert.equal(plain.block.labels[0], null);
  const withBase = surfacesToBlock({ tops: [plane("Top of UNIT-B", 0, [0, 100, 0, 100]), plane("Base of UNIT-C", -50, [0, 100, 0, 100], { unit: "UNIT-C", role: "base" })], extent, cell: 10, ground: () => 50, topUnit: "UNIT-A" });
  assert.equal(withBase.block.labels[0], null);
  const own = surfacesToBlock({ tops: [plane("Top of UNIT-A", 20, [0, 100, 0, 100]), plane("Top of UNIT-B", 0, [0, 100, 0, 100])], extent, cell: 10, ground: () => 50, topUnit: "UNIT-A" });
  assert.equal(own.block.labels[0], null);
});

test("wiring: the stack run names its youngest unit on its contacts; the panel uses it with the terrain or the collars' ground, and says so", () => {
  const runs = src("modules/viewer/modellingRuns.js");
  assert.match(runs, /\.\.\.\(stackOpts\.unitAbove && spec\.type !== "fault" \? \{ unitAbove: stackOpts\.unitAbove \} : \{\}\)/);
  assert.match(runs, /\.\.\.\(youngestSkipped \? \{ unitAbove: youngestName \} : \{\}\) \/\* #4123 \*\//);
  const p = src("components/SurfaceSolidsPanel.jsx");
  assert.match(p, /const topUnit = tops\.length && roleOf\(tops\[0\]\) === "top" && tops\[0\]\.unitAbove/);
  assert.match(p, /const worldGround = cutGround && terrain \? sampleGround : !terrain && upUnit && collarG \? collarG : null;/);
  assert.match(p, /surfacesToBlock\(\{ tops: tops\.map\(toApi\), solids: solids\.map\(toApi\), extent, cell, cellZ, ground, extend, topUnit, coverUnit \}\)/);
  const v = viewerWithSidebar();
  assert.match(v, /collars=\{collars\} survey=\{survey\} \/\* #4123 \*\/ onBuilt=\{surfaceSolidsBuilt\}/);
  assert.match(v, /if \(sum\.topUnit\?\.ground === "collars"\) say\(notice\("\{unit\} reaches up to the ground through the collars: no terrain is loaded\."/);
});
