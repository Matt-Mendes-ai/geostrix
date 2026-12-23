// TASKS.csv #5210 (figure standard, pilot: Draw a section) — the Buffer read-out: the distance each side, the total width and the live count of
// holes in range, counted by the section's OWN selection (lib/sectionHoles.js, the function the section payload uses), so deviated traces that
// enter the band count and hidden holes do not; an empty result says why (hidden / no traces / distance); a wider buffer is offered only when it
// would help, with its own exact count.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { selectSectionTraces } from "../src/lib/sectionHoles.js";
import { sectionReadout, widerBuffer } from "../src/lib/sectionReadout.js";

// a trace in the shape ViewerModule's tracesRef holds: { hole_id, pts: [{ md }], wx, wy, wz }
const trace = (hole_id, pts) => ({ hole_id, pts: pts.map((p, i) => ({ md: i * 10 })), wx: pts.map((p) => p[0]), wy: pts.map((p) => p[1]), wz: pts.map((p) => p[2] ?? 0) });
const a = { x: 0, y: 0 }, b = { x: 100, y: 0 };
const traces = [
  trace("ON", [[50, 5, 0], [50, 5, -100]]),                    // 5 m off the line, vertical
  trace("DEV", [[50, 80, 0], [50, 40, -60], [50, 10, -120]]),  // collar 80 m off, drilled toward the line: enters a 25 m band at depth
  trace("FAR", [[50, 200, 0], [50, 200, -100]]),               // 200 m off
  trace("HID", [[20, -3, 0], [20, -3, -100]]),                 // in range but hidden in the Holes list
];
const vis = { HID: false };

test("#5210 the selection counts a deviated trace by where it goes, and keeps hidden holes apart", () => {
  const s = selectSectionTraces(traces, a, b, 25, { visibleHoles: vis });
  assert.deepEqual(s.inRange.map((x) => x.t.hole_id), ["ON", "DEV"]);
  assert.deepEqual(s.hidden, ["HID"]);
  assert.ok(selectSectionTraces(traces, a, b, 25, { visibleHoles: vis, holeAsked: "HID" }).inRange.some((x) => x.t.hole_id === "HID"), "a hole asked for by name is drawn");
  assert.deepEqual(selectSectionTraces(traces, a, b, 5, { visibleHoles: vis }).inRange.map((x) => x.t.hole_id), ["ON"], "the collar-only test would have said DEV and ON at 80 / 5 m: the runs decide");
});

test("#5210 each side, total width and the live count; hidden holes named separately", () => {
  const r = sectionReadout({ traces, a, b, buffer: 25, visibleHoles: vis });
  assert.equal(r.each, 25); assert.equal(r.total, 50);
  assert.equal(r.inRange, 2); assert.equal(r.hidden, 1);
  assert.equal(r.reason, null); assert.equal(r.wider, null, "no wider buffer is offered when holes are in range");
});

test("#5210 before the first click there is no line: the width only", () => {
  const r = sectionReadout({ traces, a: null, b: null, buffer: 30, visibleHoles: vis });
  assert.deepEqual([r.each, r.total, r.inRange, r.reason], [30, 60, null, null]);
});

test("#5210 empty, and why: hidden, no traces, distance (with the nearest hole and a wider buffer that would help)", () => {
  const allHidden = sectionReadout({ traces: [traces[0]], a, b, buffer: 25, visibleHoles: { ON: false } });
  assert.deepEqual([allHidden.inRange, allHidden.reason, allHidden.hidden], [0, "hidden", 1]);
  const none = sectionReadout({ traces: [], a, b, buffer: 25, visibleHoles: {}, collarCount: 7 });
  assert.deepEqual([none.inRange, none.reason, none.noTrace], [0, "no-traces", 7]);
  const far = sectionReadout({ traces: [traces[2]], a, b, buffer: 25, visibleHoles: {} });
  assert.equal(far.reason, "distance");
  assert.equal(Math.round(far.nearest), 200);
  assert.deepEqual(far.wider, { buffer: 200, inRange: 1 });
});

test("#5210 a wider buffer: the next round value that reaches a hole, counted by the same selection; none beyond the field's 5,000 m", () => {
  assert.deepEqual(widerBuffer(traces, a, b, { visibleHoles: vis, from: 1 }), { buffer: 5, inRange: 1 });
  assert.equal(widerBuffer([trace("X", [[50, 9000, 0], [50, 9000, -10]])], a, b, { visibleHoles: {}, from: 25 }), null);
});

test("#5210 the section payload takes its holes from that same function", () => {
  const src = readFileSync(new URL("../src/modules/viewer/sectionPayload.js", import.meta.url), "utf8");
  assert.match(src, /\|\| selectSectionTraces\)\(/); // #3678: a bent line brings its own selection, else this one
  assert.doesNotMatch(src, /const nearBox =/);
});
