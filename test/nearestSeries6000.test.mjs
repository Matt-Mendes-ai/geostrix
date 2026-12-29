// TASKS.csv #6000 — a planned hole was named after the project's commonest hole series wherever it stood: FCRC20 beside PDH004 and PDH005. It takes the series of
// the holes nearest to it. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { holeSeries, nextHoleId, namedHoles, programNames } from "../src/lib/holeSeries.js";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const row = (prefix, n, x0, width = 3) => Array.from({ length: n }, (_, i) => ({ hole_id: `${prefix}${String(i + 1).padStart(width, "0")}`, x: x0 + i * 50, y: 0 }));
const collars = [...row("NRC", 9, 0, 2), ...row("PDH", 5, 5000), { hole_id: "W7", x: 3000, y: 0 }];

test("the nearest holes' series, wherever the commonest is", () => {
  const all = namedHoles(collars, []);
  assert.equal(nextHoleId(all, { x: 5100, y: 40 }), "PDH006");
  assert.equal(nextHoleId(all, { x: 100, y: 40 }), "NRC10");
  assert.equal(nextHoleId(all, { x: "5100", y: "40" }), "PDH006", "as typed in the form");
  assert.deepEqual(holeSeries(all, { x: 5100, y: 40 }), { prefix: "PDH", next: 6, width: 3 });
});

test("a lone id gives no series; planned holes count, for the number and for the place", () => {
  assert.equal(nextHoleId(namedHoles(collars, []), { x: 3010, y: 0 }), "PDH006", "past W7, to the nearest series");
  assert.equal(nextHoleId(namedHoles(collars, [{ name: "PDH006", x: 5300, y: 0 }]), { x: 5100, y: 0 }), "PDH007");
  assert.equal(nextHoleId(namedHoles(collars, [{ name: "NRC10", x: 5110, y: 0 }]), { x: 5111, y: 0 }), "NRC11");
});

test("one pad with two series, no place, or no series of two: as before", () => {
  const pad = [...collars, { hole_id: "PDH006", x: 100, y: 0 }]; // on NRC03's pad
  assert.equal(nextHoleId(namedHoles(pad, []), { x: 100.004, y: 0 }), "NRC10", "equally near: the commonest");
  for (const at of [null, {}, { x: "", y: "" }, { x: "abc", y: 1 }, { x: 5100, y: "" }]) assert.equal(nextHoleId(namedHoles(collars, []), at), "NRC10", JSON.stringify(at));
  assert.equal(nextHoleId(namedHoles([{ hole_id: "A1", x: 0, y: 0 }, { hole_id: "B7", x: 500, y: 0 }], []), { x: 1, y: 0 }), "B8", "lone ids: the highest number");
  assert.equal(nextHoleId(["NRC01", "NRC02", "PDH1"], { x: 5, y: 5 }), "NRC03", "names with no place");
  assert.equal(nextHoleId([], { x: 1, y: 1 }), null);
});

test("a program's holes: each by its own place, one after another; PLAN-n with no numbered hole", () => {
  assert.deepEqual(programNames([{ x: 5000, y: 60 }, { x: 0, y: 60 }, { x: 5010, y: 60 }], collars, []), ["PDH006", "NRC10", "PDH007"]);
  assert.deepEqual(programNames([{ x: 0, y: 0 }, { x: 1, y: 0 }], [{ hole_id: "Central", x: 0, y: 0 }], [{ name: "PLAN-2x", x: 0, y: 0 }]), ["PLAN-2", "PLAN-3"]);
});

test("every place that names a planned hole gives the hole's own place", () => {
  assert.match(read("src/components/PlannedHoleParts.jsx"), /nextHoleId\(namedHoles\(collars, plannedSoFar\), draft\).*\[collars, plannedSoFar, draft\.x, draft\.y\]\);/);
  assert.match(read("src/components/PlannedHolePattern.jsx"), /holeSeries\(namedHoles\(collars, plannedHoles\), start\).*\[collars, plannedHoles, start\.x, start\.y\]\);/);
  assert.match(read("src/components/PlannedHoleDeciding.jsx"), /nextHoleId\(namedHoles\(collars, plannedHoles\), r\.c\)/);
  assert.match(read("src/components/DrillProgramSection.jsx"), /programNames\(rows\.map\(\(\{ h \}\) => h\), collars, plannedHoles\)/);
  assert.match(read("src/lib/drillPlanner/mcpPlanner.js"), /programNames\(want, s\.collars, s\.plannedHoles\)/);
});
