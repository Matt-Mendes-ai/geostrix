// TASKS.csv #5058 (audit 36, GS-404) — the grade run's typed cut-offs were one piece of state for every element: a 500 typed for copper in ppm
// stayed in the box when the element changed, and could be sent as 500 per cent for another element. The typed text is now kept per element
// and stored unit (shellCutoffKey): another element, or the same element whose unit changed, starts blank (its suggestion), and coming back
// to the first element shows what was typed for it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { shellCutoffKey } from "../src/lib/geomlBodies.js";

test("typed cut-offs belong to one element and unit", () => {
  let by = {};
  const type = (el, unit, text) => { by = { ...by, [shellCutoffKey(el, unit)]: text }; };
  const shown = (el, unit) => by[shellCutoffKey(el, unit)] ?? "";
  type("Cu", "ppm", "500");
  assert.equal(shown("Cu", "ppm"), "500");
  assert.equal(shown("Zn", "%"), "");         // another element, in per cent: blank, so the suggestion
  assert.equal(shown("Cu", "%"), "");         // the same element after its unit changed: blank too
  type("Zn", "%", "2");
  assert.equal(shown("Cu", "ppm"), "500");    // back to copper in ppm: what was typed for it
  assert.equal(shown("Zn", "%"), "2");
  assert.notEqual(shellCutoffKey("Cu", "ppm"), shellCutoffKey("Cu", ""));
});

test("the panel reads and writes the cut-offs under the element's key", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(s, /const \[cutoffText, setCutoffText\] = useState\(""\)/);
  assert.match(s, /const cutKey = shellCutoffKey\(element, /);
  assert.match(s, /const cutoffText = cutoffsBy\[cutKey\] \?\? "";/);
});
