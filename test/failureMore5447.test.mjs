// TASKS.csv #5447 — a file that could not be read in a Maps pane showed "[object Object]" behind More: readFailure's details are a React
// element, and the pane joined it to the damaged-parts text as a string (#5418), so the reason ("set the Source CRS") was lost.
import test from "node:test";
import assert from "node:assert/strict";
import { isValidElement } from "react";
import { readFileSync } from "node:fs";
import { withFailures } from "../src/lib/importErrors.js";

// every string a tree of elements holds, its props included (the details are behind a lazy component: nothing to render here)
const said = (n) => (typeof n === "string" ? [n] : Array.isArray(n) ? n.flatMap(said) : n && typeof n === "object" ? Object.values(isValidElement(n) ? n.props : n).flatMap(said) : []);
const bad = [{ file: "tie.geojson", error: new Error('Unknown CRS "LOCAL_GRID": set the Source CRS.') }];

test("the reason stays behind More, with and without damaged parts", () => {
  for (const extra of ["", "a.geojson\n1 ring left out"]) {
    const r = withFailures("", bad, false, extra);
    assert.equal(r.info, false);
    assert.match(r.text, /tie\.geojson/);
    const words = said(r.more).join("|");
    assert.ok(words.includes('Unknown CRS "LOCAL_GRID": set the Source CRS.'), words);
    assert.ok(!words.includes("[object Object]"), words);
    if (extra) assert.ok(words.includes(extra), words);
  }
});

test("nothing failed: the message as it was", () => {
  assert.deepEqual(withFailures("Imported 1.", [], true, "x"), { info: true, text: "Imported 1.", more: "x" });
});

test("the Maps panes use it", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.match(g, /import \{ (readFailure, )?withFailures \} from "\.\.\/lib\/importErrors\.js"/);
});
