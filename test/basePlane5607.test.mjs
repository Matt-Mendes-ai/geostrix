// TASKS.csv #5607 — the base level starts on what the Fit step advises: the best-fit plane for a raw total field
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("#5607 nothing chosen means the best-fit plane for a raw total field, else the mean; a choice is kept", () => {
  const src = readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /useKeptBy\(keptScope, "inversion\.baseLevel", method, ""\)/);
  assert.match(src, /usualBase = rawTotal \? "plane" : "mean", baseLevel = baseChoice \|\| usualBase;/);
  assert.match(src, /\["Remove base level", baseLevel, usualBase\]/);
});
