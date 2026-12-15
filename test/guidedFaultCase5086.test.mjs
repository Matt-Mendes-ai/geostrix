// TASKS.csv #5086 (Codex audit 37, GS-432) — two 'Fault' and two 'fault' picks at four sites: the fault plan and the Structural run read them as one
// type (case-insensitive), but the guide offered two choices and refused each for 'only 2 picks'. The guide now groups by the run's key (the type in
// upper case), counts and offers one choice, and shows the spelling logged most. Synthetic picks.
import test from "node:test";
import assert from "node:assert/strict";
import { FAULTS } from "../src/modules/viewer/guided/guidedTools.js";

const pick = (hole_id, value, depth) => ({ hole_id, value, depth, dip: 70, azimuth: 120 });
const ctxOf = (structures) => ({ structures, collars: [] });

test("Fault and fault are one choice with four picks in four holes", () => {
  const ctx = ctxOf([pick("DH-23-001", "Fault", 40), pick("DH-23-002", "Fault", 45), pick("DH-23-003", "fault", 50), pick("DH-23-004", "fault", 55)]);
  assert.equal(FAULTS.choices(ctx).length, 1);
  const s = FAULTS.suggest(ctx);
  assert.match(s.reason, /has 4 measured picks in 4 holes/);
  assert.doesNotMatch(JSON.stringify(FAULTS.auto(ctx, s.value).verdict || []), /Only 2/);
  // the spelling shown: the one logged most; on a tie, the same whatever the row order
  const more = ctxOf([...ctx.structures, pick("DH-23-001", "fault", 60)]);
  assert.deepEqual(FAULTS.choices(more), ["fault"]);
  assert.deepEqual(FAULTS.choices(ctxOf([...ctx.structures].reverse())), FAULTS.choices(ctx));
});
