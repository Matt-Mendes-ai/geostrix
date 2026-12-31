// TASKS.csv #6109 — an unconformity marked under a unit that gets no surface of its own (overburden, the unit right under the cover, a youngest unit that starts at the collar, one left out
// of the model) was dropped without a word, and each unit then eroded the older ones. The mark is kept: the top of the first unit below it with a surface is the unconformity, and every
// contact across it lies on it. The real run, up to the request it sends. Made-up holes, 900 m of ground: a flat unconformity at 650 m over A, B and C, whose tops rise east at 1 in 2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contactSurface, movePointsToUnconformities, placeBreaks, surfacePackages } from "../src/lib/viewer/stackPackages.js";
import { CAP, COVER, FULL, OVB, UNC, collars, run, topB, topC, COLLAR } from "./helpers/stackRun.mjs";

const packages = (r) => (r.request?.surfaces || []).map((s) => [s.meshName, s.package ?? null]);
const DROPPED = /unconformit(y|ies) marked/;

// every hole crosses the unconformity once: its contact is a point of the unconformity's surface; the older tops keep the holes that reach them under it
function exact(r, first, what) {
  assert.deepEqual(packages(r), [[first, 0], ["B", 1], ["C", 1]], what);
  assert.equal(r.of[first].points.length, 55, `${what}: a contact of each hole on the unconformity`);
  assert.ok(r.of[first].points.every((p) => Math.abs(p.z - UNC) < 1e-6), `${what}: all of them at ${UNC} m`);
  for (const [u, top] of [["B", topB], ["C", topC]]) { const under = collars.filter((c) => top(c.x) < UNC); assert.equal(r.of[u].points.length, under.length, `${what}: ${u}`); assert.ok(r.of[u].points.every((p) => Math.abs(p.z - top(p.x)) < 1e-6 && p.z < UNC), `${what}: ${u}'s own top, never the unconformity`); }
  assert.ok(!r.said.some((s) => DROPPED.test(s)), r.said.join("\n"));
}

test("under overburden, under the unit right below the cover, under a youngest unit that starts at the collar: the mark is kept", async () => {
  exact(await run(OVB, ["OVERBURDEN", "A", "B", "C"], ["OVERBURDEN"]), "A", "overburden");
  exact(await run(COVER, ["CAP", "A", "B", "C"], ["CAP"]), "A", "right under the cover");
  exact(await run(CAP, ["CAP", "A", "B", "C"], ["CAP"]), "A", "starts at the collar");
  exact(await run(CAP, ["CAP", "A", "B", "C"], ["CAP"], { stackRelation: "onlap" }), "A", "a conformable stack");
});

test("under a unit left out of the model: kept, and nothing is said of it", async () => {
  const r = await run(CAP, ["CAP", "A", "B", "C"], ["CAP"], { modellingCodes: { codes: [{ name: "CAP", role: "stratigraphic", leftOut: true }], assign: {}, ties: [] } });
  assert.deepEqual(packages(r).map(([, p]) => p), [0, 1, 1]); assert.ok(!r.said.some((s) => DROPPED.test(s)), r.said.join("\n"));
});

test("a middle unit without a surface: the marks above and under it fall on the next top, and two of them are said to be one", async () => {
  const units = ["CAP", "GONE", "A", "B", "C"];
  for (const marks of [["CAP"], ["GONE"]]) { const r = await run(FULL, units, marks); assert.deepEqual(packages(r), [["CAP", 0], ["A", 0], ["B", 1], ["C", 1]]); assert.ok(!r.said.some((s) => DROPPED.test(s))); }
  const two = await run(FULL, units, ["CAP", "GONE"]); assert.deepEqual(packages(two), [["CAP", 0], ["A", 0], ["B", 1], ["C", 1]]);
  assert.ok(two.said.includes("The unconformities marked under CAP, GONE are one surface here: the top of A."), two.said.join("\n"));
});

// a sill under CAP in every hole: M, right under it, is logged and never has a top of its own
const SILL = [["TUFF", COLLAR], ["CAP", 850], ["DOLERITE DYKE", 700], ["M", 690]];
test("a middle unit logged without a top it can use, marked: the older units right under it take the unconformity, the others keep their own tops", async () => {
  const r = await run(SILL, ["CAP", "M", "A", "B", "C"], ["M"]); assert.deepEqual(packages(r), [["CAP", 0], ["A", 0], ["B", 1], ["C", 1]]);
  assert.equal(r.of.A.points.length, 55); assert.ok(r.of.A.points.every((p) => Math.abs(p.z - UNC) < 1e-6));
  const west = collars.filter((c) => topB(c.x) < UNC); assert.equal(r.of.B.points.length, west.length, "where A lies between M and B, B keeps its top"); assert.ok(r.of.B.points.every((p) => Math.abs(p.z - topB(p.x)) < 1e-6 && p.z < UNC));
  assert.equal(r.of.C.points.length, 55); assert.ok(r.of.C.points.every((p) => Math.abs(p.z - topC(p.x)) < 1e-6), "C never touches M");
  // the mark above M instead: M over B crosses no unconformity, and B keeps that contact
  const over = await run(SILL, ["CAP", "M", "A", "B", "C"], ["CAP"]); assert.equal(over.of.B.points.length, 55); assert.equal(over.of.A.points.length, west.length);
  // unmarked: as it was
  const none = await run(SILL, ["CAP", "M", "A", "B", "C"], []); assert.deepEqual(packages(none).map(([, p]) => p), [null, null, null, null]); assert.equal(none.of.B.points.length, 55);
});

test("no surface under the mark: said, with the unit; right above the last surface: the shorter message it had", async () => {
  const gone = await run(FULL, ["CAP", "A", "B", "GONE"], ["B"]); assert.deepEqual(packages(gone).map(([, p]) => p), [null, null, null]);
  assert.ok(gone.said.includes("The unconformity marked under B was left out: no unit under it has a surface."), gone.said.join("\n"));
  const last = await run(FULL, ["CAP", "A", "B", "GONE"], ["A"]); assert.ok(last.said.some((s) => s.startsWith("The unconformity marked above the last unit (B) was left out: no unit under B has a surface.")), last.said.join("\n"));
  // the unit it goes with came last in the holes' order
  const moved = await run(FULL, ["CAP", "A", "B", "C"], ["C"]); assert.ok(moved.said.includes("The unconformity marked under C was left out: no unit under it has a surface."));
  // one surface under the mark: it is the unconformity, solved on its own: nothing was left out
  const one = await run(CAP, ["CAP", "A"], ["CAP"]); assert.equal(one.request.surfaces.length, 1); assert.ok(!one.said.some((s) => DROPPED.test(s)), one.said.join("\n"));
});

test("two surfaces under the mark are two packages; a second mark lower down keeps its place", async () => {
  const r = await run(CAP, ["CAP", "A", "B"], ["CAP"]); assert.deepEqual(packages(r), [["A", 0], ["B", 1]]);
  const units = ["CAP", "A", "B", "C"], two = await run(CAP, units, ["CAP", "A"]); assert.deepEqual(packages(two), [["A", 0], ["B", 1], ["C", 2]]); assert.ok(!two.said.some((s) => DROPPED.test(s)));
});

test("the rules alone", () => {
  const at = (units, marks, have) => { const of = new Map(have.map((u) => [u, {}])), r = placeBreaks({ units, marks, of, n: have.length }); return { ...r, at: [...r.at] }; };
  assert.deepEqual(at(["O", "A", "B", "C"], ["A"], ["O", "A", "B", "C"]), { at: [1], under: [], same: [], bare: [] }); // as before
  assert.deepEqual(at(["O", "P", "A", "B"], ["O"], ["A", "B"]), { at: [-1], under: [], same: [], bare: [["O", -1], ["P", 0]] }); // P is under the mark: a contact under it crosses none
  assert.deepEqual(at(["O", "A"], ["GONE"], ["O", "A"]).at, []); assert.deepEqual(at(["O", "A"], undefined, ["O", "A"]).at, []); assert.deepEqual(at(["O", "A"], ["O"], []), { at: [], under: [], same: [], bare: [["O", 0], ["A", 0]] });
  assert.deepEqual(at(["O", "M", "P", "A", "B", "C"], ["M", "A"], ["O", "A", "B", "C"]), { at: [0, 1], under: [], same: [], bare: [["M", 0], ["P", 1]] });
  assert.deepEqual(surfacePackages(3, new Set([-1])), [0, 1, 1]); assert.deepEqual(surfacePackages(4, new Set([-1, 1])), [0, 1, 1, 2]);
  assert.equal(contactSurface(-1, 2, new Set([-1])), 0); assert.equal(contactSurface(-1, 2, new Set([-1, 0])), 0, "the youngest one crossed"); assert.equal(contactSurface(0, 2, new Set([-1])), 2);
  const specs = [{ meshName: "A", points: [] }, { meshName: "B", points: [{ hole_id: "H", contactMd: 10 }] }]; assert.deepEqual(movePointsToUnconformities(specs, [{ hole_id: "H", to: 10, value: "O" }], new Set([-1]), [["O", -1]]), [1, 0]); assert.equal(specs[0].points.length, 1);
});
