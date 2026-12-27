// TASKS.csv #1836 — sample occurrences of one medium, a surface element by default, and the circular warning beside the weights
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("the occurrences' medium, the element family on a source change, the circular note in the result and on the posterior", () => {
  const p = fs.readFileSync("src/components/EvidenceOverlayPane.jsx", "utf8");
  assert.match(p, /if \(t\.medium && \(s\.medium \|\| ""\) !== t\.medium\) return false;/);
  assert.match(p, /aria-label=\{tr\("Sample medium of the occurrences"\)\}/);
  assert.match(p, /trainEls\("collars", labElements\)[\s\S]*trainEls\("samples", surfaceElements\)/ /* #5779: source and element are one list, so an element is always of its source */);
  assert.match(p, /out\.circular = circular;/);
  assert.match(p, /\{result\.circular && <div style=\{warnNote\} title=\{circularText\(\)\}>\{tr\("Circular: the same samples are evidence and occurrences\."\)\}/ /* #5779 */);
  assert.match(p, /const circularText = \(\) => tr\("Circular: the same samples are evidence and occurrences/); // one string since #5288
  assert.match(p, /which === "posterior" && result\.circular \? " " \+ circularText\(\)/);
});
