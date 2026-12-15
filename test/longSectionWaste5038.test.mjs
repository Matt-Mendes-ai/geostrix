// TASKS.csv #5038 (Codex audit 35, GS-384) — each intercept crosses the plane by its own two contacts: one direction from the first top to
// the last base let the barren metres between two intercepts turn the ore's thickness (2 m became 0.392 m)
import test from "node:test";
import assert from "node:assert/strict";
import { sectionFrame, projectPierces } from "../src/lib/longSection.js";
import { holeTotals } from "../src/lib/accumulation.js";

const frame = sectionFrame([{ x: 0, y: 0, z: 0 }, { x: 0, y: 50, z: 0 }], { mode: "azimuth", azimuthDeg: 0 }); // across it: east
// 1 m of ore drilled east, `waste` metres of barren hole drilled north, 1 m of ore drilled east
const path = (waste) => (h, md) => ({ x: Math.min(md, 1) + Math.max(0, md - 1 - waste), y: Math.max(0, Math.min(md - 1, waste)), z: 0 });
const holes = (waste) => holeTotals([{ hole_id: "A", from: 0, to: 1, length: 1, avgGrade: 4 }, { hole_id: "A", from: 1 + waste, to: 2 + waste, length: 1, avgGrade: 2 }], path(waste));

test("the barren path between two intercepts does not change what the ore gives the section", () => {
  for (const waste of [0, 10, 100]) {
    const [p] = projectPierces(holes(waste), frame, "true");
    assert.ok(Math.abs(p.true - 2) < 1e-9, `waste ${waste}: true ${p.true}`);
    assert.ok(Math.abs(p.thick - 2) < 1e-9);
    assert.ok(Math.abs(p.gt - 6) < 1e-9, `gt ${p.gt}`);
    assert.equal(p.downhole, 2);
  }
});

test("intercepts crossing at different angles each take their own", () => {
  // 1 m of 4 drilled east (across the plane), 1 m of 2 drilled north (along it)
  const [p] = projectPierces(holeTotals([{ hole_id: "A", from: 0, to: 1, length: 1, avgGrade: 4 }, { hole_id: "A", from: 5, to: 6, length: 1, avgGrade: 2 }], (h, md) => ({ x: Math.min(md, 1), y: Math.max(0, md - 1), z: 0 })), frame, "true");
  assert.ok(Math.abs(p.true - 1) < 1e-9); assert.ok(Math.abs(p.gt - 4) < 1e-9, String(p.gt));
});

test("an intercept without a direction keeps its downhole length and the hole is counted", () => {
  const pts = projectPierces(holeTotals([{ hole_id: "A", from: 0, to: 1, length: 1, avgGrade: 4 }], () => ({ x: 0, y: 0, z: 0 })), frame, "true");
  assert.equal(pts.noDir, 1); assert.equal(pts[0].thick, 1); assert.equal(pts[0].true, null);
});
