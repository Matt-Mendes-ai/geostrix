// TASKS.csv #4782 — a horizontal bed has no strike and no dip direction: it is left out of both roses (its placeholder dipDir 0 drew a peak), and counted.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { roseDiagramBins } from "../src/lib/stereonet.js";
import { stereonetFurniture } from "../src/lib/figureFurniture.js";

const flat = () => Array.from({ length: 6 }, () => ({ dip: 0, azimuth: 0 }));
const north = { dip: 30, azimuth: 0 };
const filled = (r) => r.bins.filter((b) => b.count > 0).map((b) => [b.from, b.count]);

for (const mode of ["strike", "dipdir"]) {
  test(`#4782 ${mode} rose: flat beds only give no rose`, () => assert.equal(roseDiagramBins(flat(), { mode }), null));
}
test("#4782 mixed: only the dipping plane is counted, and the flat ones are reported", () => {
  const s = roseDiagramBins([...flat(), north], { mode: "strike" });
  assert.deepEqual([s.n, s.flat, filled(s)], [1, 6, [[90, 1], [270, 1]]]);
  const d = roseDiagramBins([...flat(), north], { mode: "dipdir" });
  assert.deepEqual([d.n, d.flat, filled(d)], [1, 6, [[0, 1]]]);
});
test("#4782 the dialog and the exported caption say how many were left out", () => {
  const base = { view: "rose", roseMode: "strike", roseBin: 10, roseMinDip: 0, plotted: 7, filtered: 7, total: 7, source: "surface", typeFilter: "all", stats: null, roseN: 1, date: "2026-12-14" };
  assert.ok(stereonetFurniture({ ...base, roseFlat: 6 }).caption.some((c) => c.includes("6 horizontal plane(s) left out")));
  assert.ok(!stereonetFurniture({ ...base, roseFlat: 0 }).caption.some((c) => c.includes("horizontal")));
  const s = readFileSync(new URL("../src/components/StereonetModal.jsx", import.meta.url), "utf8");
  assert.match(s, /tr\("· \{n\} flat left out", \{ n: roseFlat\.toLocaleString\(\) \}\)/);
  assert.match(s, /roseFlat, /);
  for (const l of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"))["· {n} flat left out"], l);
});
