// TASKS.csv #5076 (Codex audit 37, GS-422) — with OB at 0-1 m, rock at 1-2 m and OB again at 2-3 m (the toe) in each hole, the guide took the deepest
// end of OB, the toe, and found no contact there, while the run (lib/modellingCodes.js overburdenBases) has four valid bases at 1 m. The guide now
// reads the bases as the run does, for its preflight and for Follow the terrain. Synthetic logs.
import test from "node:test";
import assert from "node:assert/strict";
import { COVER } from "../src/modules/viewer/guided/guidedTools.js";

const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
const ctxOf = (rows) => ({ rows, roleOf: () => "stratigraphic", isCover: (v) => v === "OB", hasTerrain: true,
  intercepts: () => rows.filter((r) => r.from > 0).map((r) => ({ hole_id: r.hole_id, from: r.from, to: r.to, unit: r.value, layerKey: "litho" })) });

test("cover again at the toe: the base where the first cover ends; a hole of cover only has none", () => {
  const rows = HOLES.flatMap((hole_id) => [{ hole_id, from: 0, to: 1, value: "OB" }, { hole_id, from: 1, to: 2, value: "AND" }, { hole_id, from: 2, to: 3, value: "OB" }]);
  const bases = COVER.contacts(ctxOf(rows), "OB");
  assert.deepEqual(bases.map((c) => [c.hole_id, c.from]), HOLES.map((h) => [h, 1]));
  assert.equal(COVER.actions[0].when(ctxOf(rows), "OB"), true); // Follow the terrain is offered on them
  const onlyCover = [...rows, { hole_id: "DH-23-005", from: 0, to: 30, value: "OB" }];
  assert.equal(COVER.contacts(ctxOf(onlyCover), "OB").length, 4);
  // a single cover interval on rock: the base where it ends, as before
  const plain = HOLES.flatMap((hole_id) => [{ hole_id, from: 0, to: 4, value: "OB" }, { hole_id, from: 4, to: 50, value: "AND" }]);
  assert.deepEqual(COVER.contacts(ctxOf(plain), "OB").map((c) => c.from), [4, 4, 4, 4]);
});
