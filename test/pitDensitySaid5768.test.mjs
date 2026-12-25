// TASKS.csv #5768 / #5762 — a pit's result says which density weighed its blocks: the ones kept with them, or the one typed in the pit
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weighedModel } from "../src/lib/blockDensity.js";
import { PitDensity, pitDensityText } from "../src/components/PitShellDensity.js";

const cells = (...rho) => rho.map((density, n) => ({ x: 10 * n, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: 2, ...(density ? { density } : {}) }));
const from = (list, typed, more) => weighedModel({ cells: list }, typed, more).from;

test("typed, kept with every block, kept with some", () => {
  assert.equal(pitDensityText(null, from(cells(0, 0), 2.5)), "Density: 2.5 t/m³, typed.");
  assert.equal(pitDensityText(null, from(cells(3, 3), 2.5)), "Your density, not the blocks'.");
  assert.equal(pitDensityText(null, from(cells(3, 3), "")), "Block densities 3, mean 3.");
  assert.equal(pitDensityText(null, from(cells(2.6, 4.1, 0), "")), "Block densities 2.6–4.1, mean 3.35. 1 without one at the mean.");
  assert.equal(pitDensityText(null, from(cells(3, 3), "", { waste: 2.2 })), "Block densities 3, mean 3. Waste: 2.2 t/m³, typed.");
});

test("by code: the blocks with no code are said to take the typed density only when they do", () => {
  const typed = cells(0, 0, 0), kept = cells(0, 3, 3), coded = (list) => list.map((c, n) => (n ? c : { ...c, density: 1.3 }));
  const by = { layer: "litho", used: [{ code: null, n: 2, rho: null }, { code: "LIG", n: 1, rho: 1.3 }] };
  assert.equal(pitDensityText(by, from(typed, 2.5, { coded: coded(typed) })), "Density by Lithology: LIG 1.3 t/m³ (1 blocks); 2 other blocks took the density above.");
  assert.equal(pitDensityText(by, from(kept, "", { coded: coded(kept) })), "Density by Lithology: LIG 1.3 t/m³ (1 blocks). Block densities 3, mean 3.");
  assert.deepEqual(weighedModel({ cells: kept }, 2.5, { coded: coded(kept) }).model.cells.map((c) => c.density), [1.3, undefined, undefined]); // a code's density is typed too: it stands
});

const drawn = (res, inDetails) => PitDensity({ res, inDetails })?.props.children ?? null;

test("with the result when the blocks have their own density, taken or not, else in Details", () => {
  const own = { densityUsed: null, densityFrom: from(cells(3, 3), "") }, over = { densityUsed: null, densityFrom: from(cells(3, 3), 2.5) }, typed = { densityUsed: null, densityFrom: from(cells(0, 0), 2.5) };
  assert.match(drawn(own, false), /^Block densities 3/);
  assert.equal(drawn(own, true), null);
  assert.match(drawn(over, false), /^Your density/);
  assert.equal(drawn(typed, false), null);
  assert.match(drawn(typed, true), /typed\.$/);
  assert.equal(drawn({ densityUsed: null }, true), null);
});

test("the three pit panes show it, and run with the rule's density", () => {
  for (const f of ["PitShellPane", "PitDesignPane", "NestedPitsPane"]) {
    const s = readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
    assert.match(s, /densityFrom: coded\.from/, f);
    assert.match(s, /density: coded\.density/, f);
    assert.match(s, /<PitDensity res=\{res\} style=\{note\} \/>[^\n]*\n\s*<MoreFold summary=\{tr\("Details"\)\}/, f);
    assert.match(s, /<PitDensity res=\{res\} style=\{note\} inDetails \/>/, f);
  }
  const shell = readFileSync(new URL("../src/components/PitShellPane.jsx", import.meta.url), "utf8");
  assert.match(shell, /density: f\.density === "" \? null : value\("density"\)/); // an empty box is saved as empty, never as the mean shown in grey
});
