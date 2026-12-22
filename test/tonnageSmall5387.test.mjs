// TASKS.csv #5387 — Grade-tonnage: a small positive metal or tonnage is not shown as 0, in the cell or in its 'Exact' tooltip.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { threeFigures, exactFigure } from "../src/lib/tonnageFigures.js";

test("#5387 three significant figures, small values too", () => {
  assert.equal(threeFigures(0.000123456), "0.000123");
  assert.equal(threeFigures(0.00004), "0.00004");
  assert.equal(threeFigures(0.0456), "0.0456");
});

test("#5387 ordinary figures are shown as before", () => {
  assert.equal(threeFigures(9931925.8), "9,930,000");
  assert.equal(threeFigures(12.3456), "12.3");
  assert.equal(threeFigures(1.5), "1.5");
  assert.equal(threeFigures(0), "0");
  assert.equal(threeFigures(null), "—");
  assert.equal(threeFigures(NaN), "—");
});

test("#5387 the tooltip's exact figure", () => {
  assert.equal(exactFigure(0.000123456), "0.000123456");
  assert.equal(exactFigure(1.23456), "1.23456");
  assert.equal(exactFigure(7103093.25), "7,103,093.3"); // as before
  assert.equal(exactFigure(123.456), "123.5"); // as before
  assert.equal(exactFigure(0), "0");
});

test("#5387 the Grade-tonnage table uses them", () => {
  const m = fs.readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8");
  assert.match(m, /import \{ threeFigures as sig, exactFigure \} from "\.\.\/lib\/tonnageFigures\.js";/);
  assert.match(m, /tr\("Exact: \{v\}\. Shown to three significant figures: a conceptual figure; the CSV keeps it whole\.", \{ v: exactFigure\(v\) \}\)/);
});
