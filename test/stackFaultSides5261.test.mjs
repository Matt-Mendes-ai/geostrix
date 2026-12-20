// TASKS.csv #5261 (study #5256) — GemPy Erode with faults lost the tops of a fault block: under Erode each top is a series of its own, and a
// fault offset a top whose picks all lay on one side of it, so its offset on the other side was unconstrained; the youngest top went deep
// there and, being erosional, cut away the units below (73 % of logged metres; 96 % with this rule). The Strat. stack now applies Model from
// map's rule (#4021): a fault offsets only the series with picks on both of its sides. Made-up faults and tops only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stackOffsetsBySides } from "../src/lib/faultSides.js";
import { implicitRequestRecord } from "../src/lib/gempyInputs.js";

// an east-west fault through y = 0 at z 0, dipping 40 to the north (000): points on the plane, as a Faults-pane sheet gives them
const t40 = Math.tan((40 * Math.PI) / 180);
const fault = (offsets) => ({ meshName: "Fault: F", points: [-500, 0, 500].map((x) => ({ x, y: 0, z: 0 })).concat([{ x: 0, y: 200, z: -200 * t40 }]),
  orientations: [{ x: 0, y: 0, z: 0, dip: 40, azimuth: 0 }], ...(offsets ? { offsets } : {}) });
const pts = (ys, z = 100) => ys.map((y, i) => ({ x: i * 50, y, z }));
const south = [-900, -800, -700, -600, -500];
const both = [-900, -800, -700, 700, 800, 900];
const tops = { A: { meshName: "A", points: pts(south) }, B: { meshName: "B", points: pts(both) }, C: { meshName: "C", points: pts(both, 0) } };

test("Erode (a series per top): a top with all its picks on one side is not offset by that fault", () => {
  const f = fault();
  const r = stackOffsetsBySides([f], [[tops.A], [tops.B], [tops.C]]);
  assert.deepEqual(r["Fault: F"], { offsets: ["B", "C"], oneSided: ["A"] });
});

test("when every series has picks on both sides, nothing changes (GemPy's default stays)", () => {
  const r = stackOffsetsBySides([fault()], [[tops.B], [tops.C]]);
  assert.equal(r["Fault: F"], null);
});

test("the user's own choice is kept: units from one down, and a fault it also offsets", () => {
  const r = stackOffsetsBySides([fault(["A", "B", "Fault: G"])], [[tops.A], [tops.B], [tops.C]]);
  assert.deepEqual(r["Fault: F"], { offsets: ["B", "Fault: G"], oneSided: ["A"] });
});

test("a package (between marked unconformities) is judged whole: GemPy offsets a group whole", () => {
  const r = stackOffsetsBySides([fault()], [[tops.A, tops.B], [tops.C]]);
  assert.equal(r["Fault: F"], null, "A and B together have picks on both sides");
  const one = stackOffsetsBySides([fault()], [[tops.A, { meshName: "D", points: pts(south, 50) }], [tops.C]]);
  assert.deepEqual(one["Fault: F"], { offsets: ["C"], oneSided: ["A", "D"] });
});

test("the stack applies it to GemPy Erode and package runs, not to the layer-cake", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /if \(faultSpecs\.length && !cake && \(breakAt\.size \|\| stackRelation === "erode"\)\) \{/);
  assert.match(src, /const \{ stackOffsetsBySides \} = await import\("\.\.\/\.\.\/lib\/faultSides\.js"\);/);
});

test("a top with no picks at all keeps today's behaviour (offset as before)", () => {
  const r = stackOffsetsBySides([fault()], [[{ meshName: "E", points: [] }], [tops.B]]);
  assert.equal(r["Fault: F"], null);
});

test("the run record keeps the offsets sent and the ones dropped, so a replay matches", () => {
  const f = { ...fault(), fault: true, offsets: ["B", "C"], offsetsDropped: ["A"] };
  const rec = implicitRequestRecord({ specs: [f, tops.B], relation: "erode" });
  assert.deepEqual(rec.surfaces[0].offsets, ["B", "C"]);
  assert.deepEqual(rec.surfaces[0].offsetsDropped, ["A"]);
  assert.equal("offsetsDropped" in rec.surfaces[1], false, "nothing on a top");
  const plain = implicitRequestRecord({ specs: [{ ...fault(), fault: true }], relation: "erode" });
  assert.equal("offsetsDropped" in plain.surfaces[0], false, "nothing when nothing was dropped");
});

test("one short line per fault names the fault as shown and the tops it no longer offsets", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /notice\("\{fault\} does not offset \{tops\}: under 3 picks on one side\.", \{ fault: f\.meshName, tops: sd\.oneSided\.join\(", "\) \}\)/); // #5270: the one-sided tops of offsetsDropped
});
