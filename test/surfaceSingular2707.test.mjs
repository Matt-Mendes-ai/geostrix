// TASKS.csv #2707 (split from #2201) — the surface-sample import dialog read '1 elements recognized'; the assay dialog already had its singular.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the surface-sample dialog counts its elements with no plural to get wrong, and its Import has a singular", () => { // #5779: "Elements (1 of 1)" replaced "1 element recognized"
  const src = readFileSync(new URL("../src/components/SurfaceImportModal.jsx", import.meta.url), "utf8");
  assert.match(src, /tr\("Elements \(\{checkedCount\} of \{elements\}\)", \{ checkedCount, elements: modal\.elements\.length \}\)/);
  assert.match(src, /tr\(checkedCount === 1 \? "Import \{checkedCount\} element" : "Import \{checkedCount\} elements"/);
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"));
    assert.ok(d["Elements ({checkedCount} of {elements})"] && d["Import {checkedCount} element"], lang);
  }
});
