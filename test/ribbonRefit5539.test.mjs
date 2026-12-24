// TASKS.csv #5539 / #5517 — the ribbon ran under Find / Tasks / Basic tools: it re-fitted only when its labels, the text size or the mode changed.
// Draw section adds controls beside its button with no label of their own, and a tab shown again draws a new band with the old labels.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ribbonFitKey, ribbonNeedsFit } from "../src/lib/overflowFit.js";

const band = (labels, inside) => ({ querySelectorAll: (sel) => (sel === ".ge-ribbon-label" ? labels.map((textContent) => ({ textContent })) : Array.from({ length: inside })) });

test("a new control beside a button fits the band again, labels unchanged", () => {
  const before = ribbonFitKey(band(["Draw section"], 3), "advanced", "large"), after = ribbonFitKey(band(["Draw section"], 9), "advanced", "large");
  assert.notEqual(before, after);
  assert.equal(before, ribbonFitKey(band(["Draw section"], 3), "advanced", "large"));
});

test("only what sits in a slot counts: a popover inside a tool's cell does not", () => {
  const seen = [];
  ribbonFitKey({ querySelectorAll: (sel) => { seen.push(sel); return []; } }, "advanced", "large");
  assert.deepEqual(seen.sort(), [".ge-ribbon-label", ".ge-ribbon-slot > *"]);
});

test("a band drawn again (back from another tab) is fitted though nothing in it changed", () => {
  const first = band(["Top"], 3), again = band(["Top"], 3), key = ribbonFitKey(first, "simple", "default");
  assert.equal(ribbonNeedsFit(null, first, key), true);
  assert.equal(ribbonNeedsFit({ el: first, key }, first, key), false);
  assert.equal(ribbonNeedsFit({ el: first, key }, again, key), true);
});

test("the ribbon uses both, and a resize fits with the current text size", () => {
  const src = readFileSync(new URL("../src/components/Ribbon.jsx", import.meta.url), "utf8");
  assert.match(src, /ribbonNeedsFit\(fitted\.current, el, key\)/);
  assert.match(src, /fitRef\.current = fit;/);
  assert.match(src, /new ResizeObserver\([^\n]*fitRef\.current\?\.\(\)/);
});
