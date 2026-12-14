// TASKS.csv #4857 — a set's other kriged elements ask about a weak automatic fit too, each on its own, and can be left out or estimated another way.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");

test("#4857 the member run asks unless that element was already answered, and the question names it", () => {
  assert.match(m, /mMethod === "ok" && !weakOkMembers\.current\.has\(el\) \? \{ askOnWeakFit: true \} : \{\}/);
  assert.match(m, /if \(err\.weakFit\) throw Object\.assign\(err, \{ weakFit: \{ \.\.\.err\.weakFit, element: el, unit: u \} \}\);/);
  assert.match(m, /weakFitAsk\.element \? `\$\{weakFitAsk\.element\}: ` : ""/);
});
test("#4857 the three answers act on that element only, and answers last only for the runs they started", () => {
  assert.match(m, /n\[weakFitAsk\.element\] = "idw2"/);
  assert.match(m, /setSetPicked\(setPicked\.filter\(\(s\) => s !== weakFitAsk\.element\)\)/);
  assert.match(m, /weakOkMembers\.current\.add\(weakFitAsk\.element\)/);
  assert.match(m, /if \(seenRerun\.current === rerun\) \{ weakFitAccepted\.current = false; weakOkMembers\.current\.clear\(\); \}/);
});
