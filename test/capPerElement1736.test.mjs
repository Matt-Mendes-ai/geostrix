// TASKS.csv #1736 / #1737 (review #1645, Copley) — a cap belongs to its element; a block model is named from its own result
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs"; // TASKS.csv #4070 — the panes in their own files

const est = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
const panes = modellingPanesSource();

test("Estimation: changing the element clears the cap and the old result; a capped run says so", () => {
  assert.ok(est.includes("onChange={(e) => { switchElement(e.target.value); setCapValue(NaN); setResult(null); }}")); // #4216: switchElement also keeps the variogram per element
  // TASKS.csv #3271 — in a set the line names the capped element; alone, as before
  assert.ok(est.includes('if (P.capValue != null) say(result.members?.length ? tr("{el} capped at {cap} {unit} before estimating."'));
  assert.ok(est.includes(': tr("Grades capped at {cap} {unit} before estimating."'));
});

test("Estimation: models are named from the result's own element / method / cell", () => {
  assert.ok(est.includes("p.element ? `${p.element} estimate (${p.method}, ${c}m${r}${a}${w}${h}${dn})`")) // ${dn}: ", by <domain layer>" for a hard boundary, #3014 // #2069: and the restricting solid / checked holes; // ${r}: the search radius, #1752; ${a}: the trend, #2423
  assert.equal(est.split("resultName()").length - 1, 3, "support index and kriging variance models, and the grade-tonnage table (#1577)");
  assert.ok(est.includes('const typed = own === resultName("") ? "" : own') || est.includes('typed = own === resultName("") ? "" : own'), "the grade model: the suggested name kept as it is, or the typed one");
});

test("Grade shell: the cap is cleared and the cutoff re-proposed (P90 of lab assays) on an element change", () => {
  assert.ok(panes.includes("setNumericSymbol(next); setNumericCapValue(NaN);"));
  // #3272 — the proposal is one function (the element change and the opening element), over the holes the run uses
  assert.ok(panes.includes("proposeShellCutoff(next); // #3272"));
  assert.ok(panes.includes('(numericIncludeQAQC ? inArea.filter((a) => a.source !== "pXRF") : excludeQAQC(inArea))')); // #1741 — a downhole log stands in for the assays; #2060 — QC left out (excludeQAQC drops pXRF too)
  assert.ok(panes.includes("rowsFor.map((a) => a.values?.[ns ? ns.symbol : next])"));
});

test("#1737 — the name question (#5779: asked when the result is added) suggests the name the result will get, not the form's current settings", () => {
  const src = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
  assert.ok(src.includes('ask(tr("Name of the block model"), resultName(""), '));
  assert.ok(!src.includes('placeholder={tr("{symbol} estimate ({method}, {cellSize}m)"'));
});
