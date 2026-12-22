// TASKS.csv #5324 (data-loss review, finding 9) — excluded contact picks came back when the log was re-imported with a From corrected by 0.1 m or a code corrected:
// the id (layer, hole, From, code) matched nothing and said nothing. Exclusions, soft picks and named sets follow the overlapping interval in the same hole.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { followIntercepts } from "../src/lib/interceptMove.js";
import { interceptId } from "../src/lib/viewer/modelHelpers.js";

const row = (hole_id, from, to, value) => ({ hole_id, from, to, value });
const log = [row("DH-1", 0, 50, "SST"), row("DH-1", 50, 55, "LST"), row("DH-1", 55, 90, "SST"), row("DH-2", 10, 20, "LST")];
const id = (r, k = "litho") => interceptId(k, r);
const fixed = [row("DH-1", 0, 50.1, "SST"), row("DH-1", 50.1, 55, "LST"), row("DH-1", 55, 90, "SHL"), row("DH-2", 10, 20, "LST")];
const lists = () => ({ excluded: [id(log[1])], soft: [id(log[2])], sets: [{ id: "s", name: "upper", ids: [id(log[1]), id(log[3])] }] });

test("#5324 a corrected From or code: exclusions, soft picks and sets follow the interval", () => {
  const r = followIntercepts(lists(), "litho", log, fixed);
  assert.deepEqual(r.excluded, [id(fixed[1])]);
  assert.deepEqual(r.soft, [id(fixed[2])]);
  assert.deepEqual(r.sets[0].ids, [id(fixed[1]), id(fixed[3])]);
  assert.equal(r.lost, 0);
});
test("#5324 an identical re-import changes nothing", () => {
  const l = lists(), r = followIntercepts(l, "litho", log, log.map((x) => ({ ...x })));
  assert.equal(r.excluded, l.excluded); assert.equal(r.soft, l.soft); assert.equal(r.sets, l.sets); assert.equal(r.lost, 0);
});
test("#5324 a pick with no interval over it is counted, and kept as it was; other layers and already stale ids are left alone", () => {
  const l = { excluded: [id(log[1]), id(log[1], "alt"), "litho:DH-9:3:X"], soft: [], sets: [{ id: "s", ids: [id(log[1])] }] };
  const r = followIntercepts(l, "litho", log, [row("DH-1", 0, 50, "SST"), row("DH-1", 80, 90, "SST"), log[3]]);
  assert.equal(r.lost, 1, "the same pick in the list and a set counts once");
  assert.deepEqual(r.excluded, l.excluded);
});
test("#5324 a split interval: the pick goes to the part that overlaps most", () => {
  const r = followIntercepts({ excluded: [id(log[1])], soft: [], sets: [] }, "litho", log, [row("DH-1", 50, 51, "A"), row("DH-1", 51, 55, "B")]);
  assert.deepEqual(r.excluded, [id(row("DH-1", 51, 55, "B"))]);
});
test("#5324 an interval removed and absorbed by a thick neighbour of another code is counted, not handed the pick", () => {
  const r = followIntercepts({ excluded: [id(log[1])], soft: [], sets: [] }, "litho", log, [row("DH-1", 0, 90, "SST"), log[3]]);
  assert.deepEqual(r.excluded, [id(log[1])]); assert.equal(r.lost, 1);
});
test("#5324 the log import applies it and says what was lost", () => {
  const src = readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(src, /followIntercepts\(/);
  assert.match(src, /Unmatched picks: \{n\}\./);
});
