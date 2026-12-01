// TASKS.csv #1771 / #1772 (review #1645, Copley) — collar table stars only the value taken from the survey; the atlas uses the same fallback
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const s = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");

test("each orientation value has its own source flag, starred on its own; the azimuth column says grid", () => {
  assert.ok(readFileSync(new URL("../src/lib/collarTable.js", import.meta.url), "utf8").includes("azFromSurvey: azS, dipFromSurvey: dipS, orientFromSurvey: azS || dipS")); // moved to lib/collarTable.js by #2133
  assert.ok(s.includes("star(f(c.azimuth, 0), c.azFromSurvey ?? c.orientFromSurvey)"));
  assert.ok(s.includes("azimuthHeading(azLabels.grid)")); // #4299 — the heading says grid when a north was recorded
});

test("the atlas gets the collars with the survey fallback", () => {
  assert.ok(s.includes("collars={tableCollars} /* #1772"));
});
