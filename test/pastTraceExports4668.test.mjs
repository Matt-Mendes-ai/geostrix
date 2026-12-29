// TASKS.csv #4668 — follow-up of #4631: a depth past a hole's trace. The hole-value grid no longer places it on the end point; geoh5 / OMF
// (which write the hole down to its deepest interval, continuing the last attitude) flag it. KMZ only draws and keeps holding the end.
import test from "node:test";
import assert from "node:assert/strict";
import { holeSamplesAt } from "../src/lib/holeValueGrid.js";
import { drillholeElements } from "../src/lib/geoh5Export.js";

const c = { hole_id: "V", x: 0, y: 0, z: 100, azimuth: 90, dip: 45, length: 100 };
const at = (from, to, opts = {}, col = c, survey = []) => holeSamplesAt([col], new Map([["V", from]]), new Map([["V", { from, to }]]), { survey, ...opts });

test("#4668 grid: an intercept inside the trace is placed down the hole", () => {
  const r = at(40, 60);
  assert.ok(Math.abs(r.samples[0].x - 50 * Math.SQRT1_2) < 1e-6);
  assert.equal(r.atCollar, 0);
  assert.equal(at(95, 105).atCollar, 0, "its midpoint is at the end of the hole");
});

test("#4668 grid: past the trace it stays at the collar and is counted, not put on the end point", () => {
  for (const r of [at(150, 160), at(150, 160, {}, { hole_id: "V", x: 0, y: 0, z: 100 }, [{ hole_id: "V", depth: 0, azimuth: 90, dip: 45 }])]) {
    assert.deepEqual([r.samples[0].x, r.samples[0].y, r.atCollar], [0, 0, 1], JSON.stringify(r));
  }
});

test("#4668 grid: a top past the trace has no RL and no vertical depth: left out and counted", () => {
  for (const opts of [{ rl: true }, { verticalDepth: true }]) {
    const past = at(150, 160, opts);
    assert.deepEqual([past.samples.length, past.noRl], [0, 1], JSON.stringify(opts));
    const inside = at(40, 60, opts);
    assert.deepEqual([inside.samples.length, inside.noRl], [1, 0]);
  }
});

test("#4668 geoh5: intervals and readings past the hole's length are flagged, the others are not", () => {
  const make = (col, litho, struct = []) => drillholeElements({ collars: [col], survey: [], layers: { litho, structure: struct } }).elements[0];
  const el = make(c, [{ hole_id: "V", from: 10, to: 20, value: "A" }, { hole_id: "V", from: 95, to: 100.005, value: "B" }, { hole_id: "V", from: 150, to: 160, value: "C" }], [{ hole_id: "V", depth: 130, value: "vein" }, { hole_id: "V", depth: 50, value: "vein" }]);
  const col = (n) => el.data.find((d) => d.name === n);
  assert.deepEqual(col("past_eoh").values, [undefined, undefined, "yes"]);
  assert.equal(col("past_eoh").association, "cell");
  assert.deepEqual(col("reading_past_eoh").values.slice(0, 2), ["yes", undefined]);
  assert.deepEqual([el.endOfHole, el.deepest], [100, 160], "the recorded length stays, the deepest data is beside it (#6030)");
  const clean = make(c, [{ hole_id: "V", from: 10, to: 20, value: "A" }]);
  assert.ok(!clean.data.some((d) => /past_eoh/.test(d.name)));
  const noLength = make({ ...c, length: undefined }, [{ hole_id: "V", from: 150, to: 160, value: "A" }]);
  assert.ok(!noLength.data.some((d) => /past_eoh/.test(d.name)), "no recorded length, nothing to be past");
});
