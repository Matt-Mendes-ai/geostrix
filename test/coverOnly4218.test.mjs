// TASKS.csv #4218 (Kendal review) — the Implicit surface on the one rock under the cover ended on 'No lithology intervals found for "X" — nothing to model.' for a unit of
// 5 intervals; the reason (every top is the base of the cover) was one message up. And the guided Rock layers card proposed the cover and that rock as two layers,
// and built nothing. Synthetic log.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROCK_LAYERS } from "../src/modules/viewer/guided/guidedTools.js";
import { guidedCtx } from "../src/modules/viewer/guided/guidedRun.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const holes = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
const oneRock = holes.flatMap((h) => [{ hole_id: h, from: 0, to: 15, value: "UNS" }, { hole_id: h, from: 15, to: 400, value: "ROCK" }]);
const twoRocks = holes.flatMap((h) => [{ hole_id: h, from: 0, to: 15, value: "UNS" }, { hole_id: h, from: 15, to: 200, value: "ROCKA" }, { hole_id: h, from: 200, to: 400, value: "ROCKB" }]);
const cover = { modellingCodes: { codes: [{ name: "UNS", role: "overburden" }] } };

test("#4218 Rock layers: a cover over one rock is not two layers", () => {
  const ctx = guidedCtx({ layers: { litho: oneRock }, ...cover }, () => []);
  const s = ROCK_LAYERS.suggest(ctx);
  assert.deepEqual(s.value, ["ROCK"]);
  assert.match(s.reason, /^Fewer than two rocks lie in a steady order/);
  assert.equal(ROCK_LAYERS.check(ctx, ["UNS", "ROCK"]), "UNS is the cover, so one rock is left to layer: build the cover's base with Cover and weathering.");
  // two rocks under the cover: as before
  const two = guidedCtx({ layers: { litho: twoRocks }, ...cover }, () => []);
  assert.deepEqual(ROCK_LAYERS.suggest(two).value, ["UNS", "ROCKA", "ROCKB"]);
  assert.equal(ROCK_LAYERS.check(two, ["UNS", "ROCKA", "ROCKB"]), null);
  // with no cover role set, nothing changes
  assert.equal(ROCK_LAYERS.check(guidedCtx({ layers: { litho: oneRock } }, () => []), ["UNS", "ROCK"]), null);
});

test("#4218 the Implicit surface's last word is the reason when every start lies under the cover", () => {
  const r = read("../src/modules/viewer/modellingRuns.js");
  assert.ok(r.includes(': underOvbSkipped ? notice("{unitName} has no top of its own: in every hole it starts right under the cover ({n} interval start(s)). That contact is the cover\'s base: build it with Cover and weathering.", { unitName, n: underOvbSkipped })'));
  // the counter it reads is the one #1684 fills, in the same function
  const f = r.slice(r.indexOf("const gatherLithoSurfaceSpec = "), r.indexOf("const gatherLithoSurfaceSpec = ") + 30000);
  assert.ok(f.includes("underOvbSkipped = skipped.underOverburden;") && f.indexOf("underOvbSkipped = 0") < f.indexOf(": underOvbSkipped ? notice("));
});
