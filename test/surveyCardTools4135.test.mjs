// TASKS.csv #4135 — Grid with equivalent sources and Gravity reductions were inside the survey card's closed Fine-tune fold (#4102), so a
// geologist with a gravity or magnetic survey did not find them (the #4107 review only found them by opening it). They sit on the card now,
// above the fold, under the same conditions; their long tooltips are gone (Help has the same text).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");

test("#4135: the two tools come before the survey card's Fine-tune fold, not inside it", () => {
  const fold = src.indexOf('<MoreFold summary={!noValue && !meta.method ? tr("Fine-tune: method not set…") : tr("Fine-tune…")} data-fine-tune="survey"');
  const foldEnd = src.indexOf("</MoreFold>", fold);
  const eqs = src.indexOf("<EqsGridBox survey={sv.key}"), grav = src.indexOf("<GravityReductionBox survey={sv.key}");
  assert.ok(fold > 0 && foldEnd > fold, "the fold is there");
  assert.ok(eqs > 0 && eqs < fold, "equivalent sources above the fold");
  assert.ok(grav > 0 && grav < fold, "gravity reductions above the fold");
  assert.ok(!src.slice(fold, foldEnd).includes("setEqsFor(") && !src.slice(fold, foldEnd).includes("setGravFor("), "neither left inside it");
  assert.match(src.slice(eqs - 1500, fold), /\{!noValue && <>/, "still not for a survey with no measured value (#3511)");
});
