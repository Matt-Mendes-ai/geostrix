// TASKS.csv #5040 (Codex audit 35, GS-386) — the level plan's assay text keeps what the result is: '<', '>' and pXRF. It was rebuilt from
// the stored number, so a pXRF '>9' read 'Au: 9 g/t'
import test from "node:test";
import assert from "node:assert/strict";
import { planAssayLayers, slabRuns, piercePoints } from "../src/lib/levelPlan.js";
import { resultText } from "../src/lib/detectionLimit.js";
import { sectionAssayPoints } from "../src/lib/sectionAssayPoints.js";

test("a result as written: '<' twice the stored half, '>' the ceiling", () => {
  const row = (v, q) => ({ values: { Au: v }, ...(q ? { qualifiers: { Au: q } } : {}) });
  assert.equal(resultText(row(0.5, "<"), "Au"), "<1");
  assert.equal(resultText(row(9, ">"), "Au"), ">9");
  assert.equal(resultText(row(9), "Au"), "9");
});

test("the plan's interval and pierce labels: '<', '>', lab and pXRF", () => {
  const trace = [{ md: 0, x: 0, y: 0, z: 1500 }, { md: 100, x: 0, y: 0, z: 1400 }];
  const cases = [[{}, "Au: 9 g/t"], [{ q: ">" }, "Au: >9 g/t"], [{ q: "<" }, "Au: <18 g/t"], [{ q: ">", pxrf: true }, "Au: >9 g/t (pXRF)"], [{ pxrf: true }, "Au: 9 g/t (pXRF)"]];
  for (const [extra, want] of cases) {
    const hole = { hole_id: "H", trace, runs: slabRuns(trace, 1460, 1470), pierce: piercePoints(trace, 1465) };
    const { intervals } = planAssayLayers([{ hole_id: "H", color: "#111111", assay: { sym: "Au", value: 9, from: 30, to: 40, u: "ppm", ...extra } }], [hole], [], null);
    assert.equal(intervals[0].label, want);
    assert.equal(hole.pierce[0].logs[0].label, want);
  }
});

test("the points the viewer sends carry both", () => {
  const { points } = sectionAssayPoints([{ hole_id: "H", from: 0, to: 1, source: "pXRF", values: { Au: 9 }, qualifiers: { Au: ">" } }], { sym: "Au", idx: 0, u: "ppm", style: undefined, color: () => "#000", label: (a) => `Au: ${resultText(a, "Au")}` });
  assert.equal(points[0].label, "Au: >9"); assert.equal(points[0].assay.q, ">"); assert.equal(points[0].assay.pxrf, true);
});

// TASKS.csv #5021 (the rest of it) — the section's per-sample grade labels are the result as written too
test("the section window's floating grade labels keep '<' and '>'", async () => {
  const s = (await import("node:fs")).readFileSync("src/components/SectionWindow.jsx", "utf8");
  assert.doesNotMatch(s, /gradeText\(a\.value\)/);
  assert.match(s, /const shown = resultText\(\{ values: \{ \[a\.sym\]: a\.value \}, qualifiers: \{ \[a\.sym\]: a\.q \} \}, a\.sym, gradeText\);/);
});
