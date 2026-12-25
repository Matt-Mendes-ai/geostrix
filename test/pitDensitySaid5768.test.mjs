// TASKS.csv #5768 — the pit tools take the density kept with a block, else the typed one, and did not say which: kept 3.0, typed 2.5 gave 96,000 t where 80,000 was expected. Which one
// should win is not settled here; the result says what it used
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { densitySource } from "../src/lib/densityByCode.js";
import { PitDensity, pitDensityText } from "../src/components/PitShellDensity.js";

const cells = (...rho) => rho.map((density, n) => ({ x: 10 * n, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: 2, ...(density ? { density } : {}) }));

const run = (before, after = before) => ({ before, model: { cells: after } });

test("typed only, kept with every block, kept with some", () => {
  assert.equal(pitDensityText(null, densitySource(run(cells(0, 0)), 2.5)), "Density: 2.5 t/m³, typed.");
  assert.equal(pitDensityText(null, densitySource(run(cells(3, 3)), 2.5)), "Density: 3 t/m³, kept with the blocks; typed outside them.");
  assert.equal(pitDensityText(null, densitySource(run(cells(2.6, 4.1, 0)), 2.5)), "Density: 2.6–4.1 t/m³, kept with 2 of 3 blocks; typed for the rest.");
});

test("by code: the blocks with no code are said to take the typed density only when they do", () => {
  const typed = cells(0, 0, 0), kept = cells(0, 3, 3), coded = (list) => list.map((c, n) => (n ? c : { ...c, density: 1.3 }));
  const by = { layer: "litho", used: [{ code: null, n: 2, rho: null }, { code: "LIG", n: 1, rho: 1.3 }] };
  assert.equal(pitDensityText(by, densitySource(run(typed, coded(typed)), 2.5)), "Density by Lithology: LIG 1.3 t/m³ (1 blocks); 2 other blocks took the density above.");
  assert.equal(pitDensityText(by, densitySource(run(kept, coded(kept)), 2.5)), "Density by Lithology: LIG 1.3 t/m³ (1 blocks). Density: 3 t/m³, kept with the blocks; typed outside them.");
});

const drawn = (res, inDetails) => PitDensity({ res, inDetails })?.props.children ?? null;

test("with the result when the blocks' own density stood in for the typed one, else in Details", () => {
  const own = { densityUsed: null, densityFrom: densitySource(run(cells(3, 3)), 2.5) }, typed = { densityUsed: null, densityFrom: densitySource(run(cells(0, 0)), 2.5) };
  assert.match(drawn(own, false), /^Density: 3 t/);
  assert.equal(drawn(own, true), null);
  assert.equal(drawn(typed, false), null);
  assert.match(drawn(typed, true), /typed\.$/);
  assert.equal(drawn({ densityUsed: null }, true), null);
});

test("the three pit panes show it", () => {
  for (const f of ["PitShellPane", "PitDesignPane", "NestedPitsPane"]) {
    const s = readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
    assert.match(s, /densityFrom: densitySource\(/, f);
    assert.match(s, /<PitDensity res=\{res\} style=\{note\} \/>[^\n]*\n\s*<MoreFold summary=\{tr\("Details"\)\}/, f);
    assert.match(s, /<PitDensity res=\{res\} style=\{note\} inDetails \/>/, f);
  }
});
