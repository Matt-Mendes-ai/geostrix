// TASKS.csv #5037 (Codex audit 35, GS-383) — the long section carries the sampled grade x thickness: a 4 m intercept with 2 m sampled at
// 3 g/t is GT 6 in the plan totals and was 12 on the section
import test from "node:test";
import assert from "node:assert/strict";
import { sectionFrame, projectPierces, sectionGrids, pierceRows } from "../src/lib/longSection.js";
import { holeTotals } from "../src/lib/accumulation.js";

const east = { x: 1, y: 0, z: 0 };
const frame = sectionFrame([{ x: 0, y: 0, z: 0 }, { x: 0, y: 50, z: 0 }], { mode: "azimuth", azimuthDeg: 0 }); // a north-striking plane
// holes drilled 60 degrees off the normal: true thickness is half the downhole length
const dir = { x: 0.5, y: 0, z: -Math.sqrt(0.75) };
const totals = (unsampledM) => holeTotals([{ hole_id: "A", from: 0, to: 4, length: 4, avgGrade: 3, unsampledM }], (h, md) => ({ x: dir.x * md, y: 0, z: 100 + dir.z * md }));

test("plan, section and pierce CSV agree on the metal of a partly sampled intercept", () => {
  for (const [unsampled, gt] of [[2, 6], [0, 12]]) {
    const [hole] = totals(unsampled);
    assert.equal(hole.gt, gt);
    const [down] = projectPierces([hole], frame, "downhole");
    assert.equal(down.thick, 4); assert.equal(down.gt, gt); assert.equal(down.grade, 3);
    const [tru] = projectPierces([hole], frame, "true");
    assert.ok(Math.abs(tru.thick - 2) < 1e-9); assert.ok(Math.abs(tru.gt - gt / 2) < 1e-9);
    const [row] = pierceRows([tru], { gradeLabel: "g/t", gtLabel: "m.g/t", kind: "true" });
    assert.equal(row.thickness_used_true_m, 2);
    assert.equal(row.sampled_used_true_m, unsampled ? 1 : 2);
    assert.equal(row.gt_m_g_t, gt / 2);
    assert.equal(row.grade_g_t * row.sampled_used_true_m, row.gt_m_g_t);
  }
});

test("the grids take the sampled metal, over the whole thickness", () => {
  const holes = [0, 40, 80].flatMap((y) => [0, 40].map((z) => ({ hole_id: `H${y}_${z}`, x: 0, y, z, thicknessM: 4, sampledM: 2, gt: 6, meanGrade: 3, dir: east })));
  const pts = projectPierces(holes, frame, "true");
  const g = sectionGrids(pts, { cell: 10, radius: 100 });
  const k = g.gt.findIndex(Number.isFinite);
  assert.ok(Math.abs(g.gt[k] - 6) < 1e-9 && Math.abs(g.thickness[k] - 4) < 1e-9 && Math.abs(g.grade[k] - 1.5) < 1e-9, `${g.gt[k]} ${g.thickness[k]} ${g.grade[k]}`);
});
