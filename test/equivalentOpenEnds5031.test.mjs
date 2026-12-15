// TASKS.csv #5031 (Codex audit 34, GS-377) — a printed equivalent intercept is open where the EQUIVALENT's coverage ends, not the base metal's
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withMetalEquivalent, computeBestIntercepts, interceptOpenEnds } from "../src/lib/geochem.js";

// gold over three metres, silver only in the middle one: the equivalent exists only there
const assays = [[0, 1, {}], [1, 2, { Ag: 20 }], [2, 3, {}]].map(([from, to, more]) => ({ hole_id: "H1", from, to, values: { Au: 3, ...more } }));
const metals = [{ symbol: "Au", unit: "ppm", price: 2000, recovery: 1 }, { symbol: "Ag", unit: "ppm", price: 25, recovery: 1 }];

test("#5031 the equivalent intercept is open at both ends; the base metal's marks neither", () => {
  const eq = withMetalEquivalent(assays, metals, { Au: "ppm", Ag: "ppm" });
  const hits = computeBestIntercepts(eq.rows, eq.symbol, "ppm", eq.units, { cutoff: 1 });
  assert.deepEqual([hits[0].from, hits[0].to], [1, 2]);
  assert.deepEqual(interceptOpenEnds(hits, eq.rows, eq.symbol), [{ top: true, bottom: true }]);
  assert.deepEqual(interceptOpenEnds(hits, assays, "Au"), [{ top: false, bottom: false }], "the base metal's coverage marks neither end");
});

test("#5031 the Layout table asks with the rows and symbol the intercepts were cut on", () => {
  const s = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8");
  assert.match(s, /interceptOpenEnds\(results\.slice\(0, printed\), eqData \? eqData\.rows : reportAssays, gradeSym, collars\)/);
});
