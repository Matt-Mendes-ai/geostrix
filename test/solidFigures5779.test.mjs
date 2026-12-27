// TASKS.csv #5779 — Solid blocks from surfaces: a build as one volume per unit with its ±, and what weakens it (lib/solidFigures.js)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { surfacesToBlock } from "../src/lib/surfaceSolids.js";
import { solidFigures } from "../src/lib/solidFigures.js";

// two flat tops over a 100 m square, A at 90 m and B at 50 m, in a box from 0 to 100 m
const plate = (name, z, size = 100) => ({ name, unit: name, role: "top", positions: new Float64Array([0, 0, z, size, 0, z, size, size, z, 0, size, z]), indices: [0, 1, 2, 0, 2, 3] });
const build = (tops) => surfacesToBlock({ tops, solids: [], extent: [0, 100, 0, 100, 0, 100], cell: 10, extend: true });

test("each unit's volume with its ±, the block's size, and where the box cuts it", () => {
  const f = solidFigures({ r: build([plate("A", 90), plate("B", 50)]), extended: true, originZ: 200 });
  assert.deepEqual(f.tiles.map((t) => t.slice(0, 2)).sort(), [["A", "0.40 Mm³"], ["B", "0.50 Mm³"]]); // 100 × 100 × 40 m and × 50 m
  assert.ok(f.tiles.every((t) => /^± \d/.test(t[2])));
  assert.equal(f.size, "10 × 10 × 10 m");
  assert.deepEqual(f.cautions.map((c) => c.replace(/^(Cut by the box: )(.+)\.$/, (m, a, l) => a + l.split(/, (?=[AB] )/).sort().join(" | "))), ["Cut by the box: A (sides) | B (sides, base at 200 m)"]); // the base in the project's elevations
});

test("the worst first: columns that cross, then surfaces mostly extrapolated, then thin units, the box, and a contact left as drawn", () => {
  const r = { ...build([plate("A", 90), plate("B", 50)]), inverted: { crossingTops: 3, columns: 100 }, notExtended: ["A"], coverage: { A: 0.04, B: 1 } };
  const inputs = [{ type: "explicit_surface_top", name: "Top of A", params: { extrapolatedPct: 72 } }, { type: "explicit_surface_top", name: "Top of B", params: { extrapolatedPct: 20 } }, { type: "imported", name: "C", params: {} }];
  const c = solidFigures({ r, extended: true, inputs, thinner: ["B"] }).cautions;
  assert.match(c[0], /^In 3 of 100 columns the tops cross/);
  assert.equal(c[1], "Mostly extrapolated: 72 % of Top of A."); // under half is not named
  assert.match(c[2], /^Thinner than one block: B\./);
  assert.equal(c.at(-1), "A not extended: 4 % of the box.");
  assert.ok(!solidFigures({ r, extended: false }).cautions.some((t) => t.includes("not extended")), "not asked to extend: nothing to say");
});

test("Arabic: a unit's name is set apart from the next share, or \"TCLY, 52\" runs left to right and reads as 67 % of 52", () => {
  const ar = JSON.parse(fs.readFileSync(new URL("../src/locales/ar.json", import.meta.url), "utf8"));
  assert.match(ar["{p} % of {name}"], /\u2068\{name\}\u2069/);
});
