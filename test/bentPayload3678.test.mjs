// A bent section's holes as the straight builder gets them: unrolled, lifted at the bends, apparent dips per leg.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sectionPath } from "../src/lib/sectionPath.js";
import { unrolledState, buildBentPayload } from "../src/modules/viewer/bentSectionPayload.js";
import { apparentDipOn } from "../src/lib/sectionStructures.js";

const path = sectionPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }]); // east, north, east
// the section window's own reading of a depth (it takes 1 cm of slack, so the two copies at a lift must be further apart in the runs than that)
const interpTrace = new Function(`return ${/function interpTrace\(trace, md\) \{[\s\S]*?\r?\n\}/.exec(readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8"))[0]}`)();

test("an interval cut at a bend is read from its own leg's points on each side", () => {
  const { state, breaks } = unrolledState(c, path);
  const h1 = state.tracesRef.current[0];
  const drawn = h1.pts.map((p, i) => ({ md: p.md, x: h1.wx[i], y: h1.wy[i], z: h1.wz[i] }));
  const cut = breaks.get("H1")[0], [left, right] = drawn.filter((p) => p.md === cut);
  const { inRange } = state.selectTraces(state.tracesRef.current, { x: 0, y: 0 }, { x: path.length, y: 0 }, 50, {});
  const [[, end], [start]] = inRange.find((h) => h.t.hole_id === "H1").cr.runs;
  assert.ok(Math.abs(interpTrace(drawn, end).x - left.x) < 0.05, `${interpTrace(drawn, end).x} / ${left.x}`);
  assert.ok(Math.abs(interpTrace(drawn, start).x - right.x) < 0.05, `${interpTrace(drawn, start).x} / ${right.x}`);
  assert.ok(Math.abs(right.x - left.x) > 1, "the two are apart on the line");
});

const trace = (hole_id, rows) => ({ hole_id, pts: rows.map(([md]) => ({ md })), wx: rows.map((r) => r[1]), wy: rows.map((r) => r[2]), wz: rows.map((r) => r[3]) });
const c = {
  tracesRef: { current: [trace("H1", [[0, 80, 5, 100], [60, 105, 30, 50]]), trace("H2", [[0, 95, 60, 100], [100, 95, 60, 0]])] },
  layers: { geophys_pts: [1] }, terrain: { bbox: [-10, -10, 210, 110] },
  structurePicksWithHoleAttitude: [{ hole_id: "H2", depth: 50, dip: 60, azimuth: 0 }, { hole_id: "H2", depth: 60, alpha: 30 }],
};

test("the builder's state: unrolled traces, runs cut at each lift, picks turned to their leg, the rest left out", () => {
  const { state, breaks } = unrolledState(c, path);
  const [h1, h2] = state.tracesRef.current;
  assert.equal(breaks.get("H1").length, 1);
  assert.equal(breaks.get("H2").length, 0);
  assert.ok(Math.abs(h2.wx[0] - 160) < 1e-9 && Math.abs(h2.wy[0] - 5) < 1e-9, `H2 on the north leg, 5 m left: ${h2.wx[0]}, ${h2.wy[0]}`);
  assert.equal(h1.pts.length, h1.wx.length);
  const [pick] = state.structurePicksWithHoleAttitude;
  assert.equal(state.structurePicksWithHoleAttitude.length, 1, "alpha only is left out");
  // dipping north, read on the north leg: the full dip; the drawn line is 090
  assert.ok(Math.abs(Math.abs(apparentDipOn(pick.dip, pick.azimuth, 90)) - 60) < 1e-6);
  const { inRange } = state.selectTraces(state.tracesRef.current, { x: 0, y: 0 }, { x: path.length, y: 0 }, 50, {});
  const runs = inRange.find((h) => h.t.hole_id === "H1").cr.runs;
  assert.equal(runs.length, 2);
  assert.ok(runs[0][1] < breaks.get("H1")[0] && runs[1][0] > breaks.get("H1")[0]);
  assert.deepEqual([state.plannedHoles.length, state.layers.geophys_pts.length, state.terrain, state.sectionLegs], [0, 0, null, path.legs]);
});

test("the payload says it is bent: bends, each leg's azimuth, the true ends, the line unrolled", () => {
  let asked;
  const make = (state) => (a, b, corridor) => { asked = { a, b, corridor }; return { holes: [{ hole_id: "H1" }], compare: [1], section: null }; };
  const out = buildBentPayload(make, { ...c, terrain: null }, { vertices: path.points, corridor: 25 });
  assert.deepEqual(asked, { a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, corridor: 25 });
  assert.deepEqual(out.bent.bends, [100, 200]);
  assert.deepEqual(out.bent.azimuths, [90, 0, 90]);
  assert.deepEqual(out.bent.points, path.points);
  assert.equal(out.holes[0].breaks.length, 1);
  assert.equal(out.compare, null);
});
