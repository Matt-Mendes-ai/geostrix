// TASKS.csv #5792 — the bars beside the hole (assays, minerals, numeric custom layers) drew on holes that were switched off.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { traceBarsMesh, shownLooks } from "../src/lib/viewer/traceBars.js";
import { assayBars } from "../src/lib/traceBarsData.js";

const pts = (x) => [{ x, y: 0, z: 0, md: 0 }, { x, y: -100, z: 0, md: 100 }];
const traces = [{ hole_id: "A", pts: pts(0) }, { hole_id: "B", pts: pts(50) }];
const assays = [["A", 1], ["A", 2], ["B", 4], ["C", 8]].map(([hole_id, Au], i) => ({ hole_id, from: i * 10, to: i * 10 + 5, values: { Au } }));
const drawn = (holes) => { const { bars } = assayBars(assays, ["Au"]); return traceBarsMesh(bars, shownLooks(traces, holes), () => "#336699")?.userData.barPick.bars || []; };

test("a hole that is switched off has no bars, and its bars come back with it", () => {
  assert.deepEqual(drawn({}).map((b) => b.hole_id), ["A", "A", "B"]); // C has no trace
  assert.deepEqual(drawn({ A: false }).map((b) => b.hole_id), ["B"]);
  assert.deepEqual(drawn({ A: true, B: false }).map((b) => b.hole_id), ["A", "A"]);
  assert.deepEqual(drawn({ A: false, B: false }), []);
  assert.equal(drawn(undefined).length, 3); // no choice made yet: every hole
});

test("the bar's length does not change when another hole is switched off (one scale for the project)", () => {
  assert.deepEqual(drawn({ A: false })[0], drawn({})[2]);
});

test("the 3D View draws the bars again when a hole is switched on or off, and only while bars are drawn", () => {
  const hook = fs.readFileSync(new URL("../src/lib/viewer/useTraceBars.js", import.meta.url), "utf8");
  assert.match(hook, /const lookOf = shownLooks\(tracesRef\.current, holes\);/);
  assert.match(hook, /drawn && holes\]\);/);
  assert.match(fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8"), /useTraceBars\(\{[^\n]*holes: visibleHoles/);
});
