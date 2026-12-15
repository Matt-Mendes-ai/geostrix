// TASKS.csv #5177 (Codex audit 42, GS-512) — an intercept id was `${layerKey}:${hole_id}:${from}:${value}` and the hole was read as the text up to the next colon, so a hole
// called "H:2" (the id check accepts it) was read as "H": renaming H:2 left its flags alone and deleting H removed them. The hole part is now escaped (":" and "\"), a
// legacy id of a colon hole is resolved against the known collars when a saved project loads. Synthetic ids only.
import test from "node:test";
import assert from "node:assert/strict";
import { interceptId } from "../src/lib/viewer/modelHelpers.js";
import { renameInInterceptIds, deleteInInterceptIds, renameInInterceptSets, deleteInInterceptSets } from "../src/lib/holeEdit.js";
import { parseInterceptKey, migrateInterceptIds } from "../src/lib/interceptKey.js";

const idsOf = (rows) => rows.map(([k, h, f, v]) => interceptId(k, { hole_id: h, from: f, value: v }));

test("interceptId: a colon-free hole reads as before; a colon in the hole is escaped", () => {
  assert.equal(interceptId("litho", { hole_id: "A1", from: 0, value: "x" }), "litho:A1:0:x");
  assert.equal(interceptId("l", { hole_id: "H:2", from: 10, value: "Au" }), "l:H\\:2:10:Au");
  assert.equal(interceptId("l", { hole_id: "H", from: 2, value: "10:Au" }), "l:H:2:10:Au");
});
test("parseInterceptKey: the hole, whatever the value holds", () => {
  assert.equal(parseInterceptKey("l:H\\:2:10:Au").hole, "H:2");
  assert.equal(parseInterceptKey("l:H:2:10:Au").hole, "H");
  assert.equal(parseInterceptKey("l:a\\\\b:1:v").hole, "a\\b");
  assert.equal(parseInterceptKey("nonsense"), null);
});
test("H and H:2 together: rename and delete touch only their own flags", () => {
  const ids = idsOf([["l", "H", 2, "10:Au"], ["l", "H:2", 10, "Au"], ["l", "H:2", 4, "Cu"]]);
  assert.deepEqual(renameInInterceptIds(ids, "H:2", "K"), [ids[0], "l:K:10:Au", "l:K:4:Cu"]);
  assert.deepEqual(renameInInterceptIds(ids, "H", "K:9"), ["l:K\\:9:2:10:Au", ids[1], ids[2]]);
  assert.deepEqual(deleteInInterceptIds(ids, "H"), [ids[1], ids[2]]);
  assert.deepEqual(deleteInInterceptIds(ids, "H:2"), [ids[0]]);
  const sets = [{ id: "s", name: "S", ids }];
  assert.deepEqual(renameInInterceptSets(sets, "H:2", "K")[0].ids, [ids[0], "l:K:10:Au", "l:K:4:Cu"]);
  assert.deepEqual(deleteInInterceptSets(sets, "H:2")[0].ids, [ids[0]]);
  assert.equal(renameInInterceptSets(sets, "ZZ", "K"), sets);
});
test("a saved project's legacy ids of a colon hole are resolved against the known holes", () => {
  const legacy = ["litho:A1:0:x", "l:H:2:10:Au" /* hole H:2, from 10 */, "l:H:2:4:Cu"];
  // only H:2 is known: the second and third are its
  assert.deepEqual(migrateInterceptIds(legacy, ["A1", "H:2"]), ["litho:A1:0:x", "l:H\\:2:10:Au", "l:H\\:2:4:Cu"]);
  // both H and H:2 are known: an id both could own stays as it was (no guess), an unambiguous one moves
  assert.deepEqual(migrateInterceptIds(["l:H:2:10:Au"], ["H", "H:2"]), ["l:H:2:10:Au"]);
  assert.deepEqual(migrateInterceptIds(["l:H:x:3:Au"], ["H", "H:x"]), ["l:H\\:x:3:Au"], "'x' is not a depth, so H cannot own it");
  // no colon hole in the project: the same array
  const plain = ["litho:A1:0:x"];
  assert.equal(migrateInterceptIds(plain, ["A1", "A2"]), plain);
  assert.equal(migrateInterceptIds(undefined, ["A1"]), undefined);
  // already escaped ids are left alone
  const done = ["l:H\\:2:10:Au"];
  assert.deepEqual(migrateInterceptIds(done, ["H", "H:2"]), done);
});
test("save and reopen: a legacy file's ids of a colon hole are migrated by the field loader, and an escaped id round-trips", async () => {
  const { fieldsFromPayload } = await import("../src/lib/projectFields.js");
  const data = { collars: [{ hole_id: "A1" }, { hole_id: "H:2" }], excludedIntercepts: ["litho:A1:0:x", "l:H:2:10:Au"], softIntercepts: ["l:H\\:2:4:Cu"], interceptSets: [{ id: "s", name: "S", ids: ["l:H:2:10:Au"] }] };
  const v = fieldsFromPayload(data, "p");
  assert.deepEqual(v.excludedIntercepts, ["litho:A1:0:x", "l:H\\:2:10:Au"]);
  assert.deepEqual(v.softIntercepts, ["l:H\\:2:4:Cu"]);
  assert.deepEqual(v.interceptSets[0].ids, ["l:H\\:2:10:Au"]);
  assert.deepEqual(fieldsFromPayload({}, "p").excludedIntercepts, []);
  assert.deepEqual(fieldsFromPayload(JSON.parse(JSON.stringify(data)), "p").softIntercepts, ["l:H\\:2:4:Cu"]);
});
