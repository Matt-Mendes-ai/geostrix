// TASKS.csv #4726 (Codex audit 13, GS-98) — section clipping tested vertices and interpolated the unsigned distance between them, so a hole that
// crosses the corridor between two trace points was dropped or shortened. Section (0,0)-(100,0), 1 m corridor: a straight 3 m trace at x 50 from
// y -1.5 to +1.5 gave no runs (0.5-2.5 m expected); from -0.5 to +2.5 gave 0-0.75 (0-1.5 expected); a crossing at x 109.95 with a 10 m corridor
// vanished at the rounded end. Each segment is now clipped against the corridor itself (a band along the line with round ends).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { corridorRuns } from "../src/lib/sectionCorridor.js";
import { runTool } from "../src/lib/mcpTools.js";

const A = { x: 0, y: 0 }, B = { x: 100, y: 0 };
const seg = (x0, y0, x1, y1, len = Math.hypot(x1 - x0, y1 - y0)) => [{ md: 0, x: x0, y: y0 }, { md: len, x: x1, y: y1 }];
const runsClose = (got, want, tol = 1e-9) => got.length === want.length && got.every((r, i) => Math.abs(r[0] - want[i][0]) < tol && Math.abs(r[1] - want[i][1]) < tol);

test("#4726 the audit's three traces", () => {
  let r = corridorRuns(seg(50, -1.5, 50, 1.5), A, B, 1);
  assert.ok(runsClose(r.runs, [[0.5, 2.5]]), JSON.stringify(r));
  assert.ok(Math.abs(r.minOffset + 1) < 1e-9 && Math.abs(r.maxOffset - 1) < 1e-9, JSON.stringify(r));
  r = corridorRuns(seg(50, -0.5, 50, 2.5), A, B, 1);
  assert.ok(runsClose(r.runs, [[0, 1.5]]), JSON.stringify(r));
  // past the end at x 100: a crossing at x 109.95 is inside the 10 m round end between y -0.999 and +0.999 (sqrt(100 - 9.95^2) = 0.99875)
  r = corridorRuns(seg(109.95, -2, 109.95, 2), A, B, 10);
  const h = Math.sqrt(100 - 9.95 * 9.95);
  assert.ok(runsClose(r.runs, [[2 - h, 2 + h]]), JSON.stringify(r));
});

test("#4726 reversed travel gives the same depths; a near miss gives none", () => {
  assert.ok(runsClose(corridorRuns(seg(50, 1.5, 50, -1.5), A, B, 1).runs, [[0.5, 2.5]]));
  assert.ok(runsClose(corridorRuns(seg(50, 2.5, 50, -0.5), A, B, 1).runs, [[1.5, 3]]));
  assert.equal(corridorRuns(seg(-5, -1.5, 105, -1.5), A, B, 1).runs.length, 0, "parallel, 1.5 m off");
  assert.equal(corridorRuns(seg(101.2, -2, 101.2, 2), A, B, 1).runs.length, 0, "past the round end");
  assert.equal(corridorRuns(seg(100.5, 1.2, 101.2, 0.5), A, B, 1).runs.length, 0, "a diagonal just outside the round end");
});

test("#4726 runs join across vertices; a trace that leaves and comes back has two runs; the old cases hold", () => {
  const trace = [{ md: 0, x: 50, y: -0.5 }, { md: 1, x: 50, y: 0.5 }, { md: 3, x: 50, y: 2.5 }, { md: 5, x: 50, y: 0.5 }];
  assert.ok(runsClose(corridorRuns(trace, A, B, 1).runs, [[0, 1.5], [4.5, 5]]), JSON.stringify(corridorRuns(trace, A, B, 1)));
  assert.deepEqual(corridorRuns([{ md: 0, x: 0, y: 5 }, { md: 50, x: 10, y: -5 }], { x: -500, y: 0 }, { x: 500, y: 0 }, 25).runs, [[0, 50]]);
  assert.deepEqual(corridorRuns([{ md: 0, x: 50, y: 0.2 }], A, B, 1).runs, [[0, 0]], "a single point inside");
  assert.ok(runsClose(corridorRuns(seg(-3, 0, 3, 0), { x: 0, y: 0 }, { x: 0, y: 0 }, 1).runs, [[2, 4]]), "a zero-length section is a disc");
});

test("#4726 the MCP get_section takes a hole that crosses between trace points", () => {
  const snap = {
    project: { name: "t", epsg: 26909, crsSet: true },
    collars: [{ hole_id: "DH-23-001", x: 998.5, y: 2000, z: 300, azimuth: 90, dip: 0, length: 3 }],
    survey: [{ hole_id: "DH-23-001", depth: 0, azimuth: 90, dip: 0 }, { hole_id: "DH-23-001", depth: 3, azimuth: 90, dip: 0 }],
    layers: {}, assays: [], assayElements: [],
    sections: [{ id: "s1", name: "Line 1000E", ax: 1000, ay: 1900, bx: 1000, by: 2100, azimuth: 0, corridor: 1 }],
  };
  const g = runTool("get_section", { section: "Line 1000E" }, snap).data;
  assert.deepEqual(g.holes.map((x) => x.hole_id), ["DH-23-001"], JSON.stringify(g));
  assert.deepEqual(g.holes[0].depth_runs_in_corridor, [[0.5, 2.5]]);
});

test("#4726 the viewer admits holes and planned holes by their runs, not their vertices", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/sectionPayload.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /t\.wx\.some\(\(wx, i\) => distToSegment/);
  assert.doesNotMatch(src, /tr\.some\(\(p\) => distToSegment/);
});
