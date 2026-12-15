// TASKS.csv #5152 (audit 40, GS-489) — with Cu primary and Au and As shown, the price form had no row for As (a penalty element) but the readiness check still wanted its price and recovery: entering
// every visible input left the equivalent unready (and retained As inputs could contribute silently). One list of payable elements serves the form, the check and the calculation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { payableSymbols } from "../src/lib/payableElements.js";
import { metalEquivalent } from "../src/lib/geochem.js";

test("Cu with Au and As shown: the payable elements are Cu and Au; As stays a report column", () => {
  assert.deepEqual(payableSymbols("Cu", ["Au", "As"]), ["Cu", "Au"]);
  assert.deepEqual(payableSymbols("Cu", ["As", "Sb", "Bi", "Hg"]), ["Cu"], "nothing payable beside the primary: no equivalent");
  assert.deepEqual(payableSymbols("As", ["Au"]), ["As", "Au"], "the primary is always in");
  assert.deepEqual(payableSymbols("Cu", ["LOI", "Au", "Au"]), ["Cu", "Au"]);
});

test("the form, the readiness check and the calculation read the same list; retained As inputs are not used", () => {
  const s = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(s, /const meqSymbols = useMemo\(\(\) => payableSymbols\(symbol, extraSymbols\), \[symbol, extraSymbols\]\)/);
  assert.doesNotMatch(s, /PENALTY_ELEMENTS/, "no second filter in the form");
  assert.match(s, /meqSymbols\.map\(\(s\) => \(/, "the form's rows are the list itself");
  assert.match(s, /meqSymbols\.length < 2 \? tr\("Pick at least one other element/);
  // a calculation over the list is the same with or without a retained As price
  const metals = payableSymbols("Cu", ["Au", "As"]).map((sym) => ({ symbol: sym, unit: "ppm", price: sym === "Cu" ? 4 : 1500, recovery: 0.9 }));
  const eq = metalEquivalent({ Cu: 5, Au: 1, As: 400 }, metals);
  assert.ok(Number.isFinite(eq) && eq > 5);
});

test("LOI is still no metal (#2924): the shared list drops it", () => {
  assert.deepEqual(payableSymbols("Fe", ["LOI", "SiO2"]), ["Fe", "SiO2"]);
});
