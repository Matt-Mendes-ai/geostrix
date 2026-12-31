// TASKS.csv #6114 — a logged code whose Overburden role is set under Modelling codes, in a Strat. stack: the contacts at its base went to no unit (the contacts read that role, the stack
// read the role from the code's name). The unit under it takes them, as it does when the name says overburden and for a unit of Modelling codes. The real run, up to its request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { UNC, collars, run, topB, topC } from "./helpers/stackRun.mjs";

const COVER_CODE = "LIMEST", over = [[COVER_CODE, 900]], units = [COVER_CODE, "A", "B", "C"];
const roles = (o) => ({ codes: Object.entries(o).map(([name, role]) => ({ name, role })), assign: {}, ties: [] });
const resolveLithoTarget = (k) => (k.startsWith("mcode:") ? { kind: "mcode", name: k.slice(6) } : k);
const go = (u, marks, mc, more = {}, o = over) => run(o, u, marks, { modellingCodes: mc, resolveLithoTarget, ...more });
const counts = (r) => Object.fromEntries((r.request?.surfaces || []).map((s) => [s.meshName, s.points.length]));
const pts = (r) => (r.request?.surfaces || []).map((s) => [s.meshName, s.package ?? null, s.points.map((p) => [p.hole_id, p.x, p.y, Math.round(p.z * 1e6) / 1e6]).sort((a, b) => String(a).localeCompare(String(b)))]);
const UNUSED = /directly under overburden were not used/;
const west = collars.filter((c) => topB(c.x) < UNC).length; // the holes where A lies between the cover and B

function exact(r) {
  assert.deepEqual(counts(r), { A: collars.length, B: west, C: collars.length });
  assert.ok(r.of.A.points.every((p) => Math.abs(p.z - UNC) < 1e-6), "the base of the cover, in every hole");
  assert.ok(r.of.B.points.every((p) => Math.abs(p.z - topB(p.x)) < 1e-6)); assert.ok(r.of.C.points.every((p) => Math.abs(p.z - topC(p.x)) < 1e-6));
}

test("the base of the cover is the top of the unit under it, in every hole, with and without a marked unconformity", async () => {
  for (const marks of [[], [COVER_CODE]]) {
    const r = await go(units, marks, roles({ [COVER_CODE]: "overburden" })); exact(r);
    assert.deepEqual((r.request.surfaces).map((s) => s.package ?? null), marks.length ? [0, 1, 1] : [null, null, null]);
  }
});

test("the same contacts as when the name says overburden, and as with the units of Modelling codes", async () => {
  const mc = roles({ [COVER_CODE]: "overburden" }), raw = pts(await go(units, [COVER_CODE], mc));
  assert.deepEqual(raw, pts(await go(units.map((u) => `mcode:${u}`), [`mcode:${COVER_CODE}`], mc)));
  assert.deepEqual(raw, pts(await go(["OVERBURDEN", "A", "B", "C"], ["OVERBURDEN"], roles({}), {}, [["OVERBURDEN", 900]])));
});

test("the role set on the code's group counts, as it does for the contacts", async () => {
  exact(await go(units, [], roles({ COVERS: "overburden" }), { lithoGroups: [{ id: "g", name: "COVERS", codes: [COVER_CODE] }] }));
});

test("said as the run does it: where the base goes, and nothing is called unused; with the cover not in the stack it still is", async () => {
  for (const u of [units, units.map((x) => `mcode:${x}`)]) {
    const said = (await go(u, [], roles({ [COVER_CODE]: "overburden" }))).said;
    assert.ok(said.includes(`${COVER_CODE}: not a surface of its own in the stack. Its base is the top of A, the unit under it: the contact every hole shares.`));
    assert.ok(said.some((t) => t.startsWith(`Top of A is the base of ${COVER_CODE} in this stack: ${collars.length - west} contact(s)`)));
    assert.deepEqual(said.filter((t) => UNUSED.test(t)), []);
  }
  const out = await go(["A", "B", "C"], [], roles({ [COVER_CODE]: "overburden" }));
  assert.deepEqual(out.said.filter((t) => UNUSED.test(t)).map((t) => t.slice(0, 5)), ["A: 35", "B: 20"]);
});

test("a second cover, known by its name, under it: that one's base is still the top of the rock under it", async () => {
  const r = await go([COVER_CODE, "TILL", "A", "B", "C"], [], roles({ [COVER_CODE]: "overburden" }), {}, [[COVER_CODE, 900], ["TILL", 850]]); exact(r);
});

test("without the role nothing changes: the cover is the youngest unit, and each unit keeps its own tops", async () => {
  const none = await go(units, [], roles({})); assert.deepEqual(counts(none), { A: west, B: collars.length, C: collars.length });
  assert.deepEqual(pts(none), pts(await go(units, [], null)));
  assert.deepEqual(pts(none), pts(await go(units, [], roles({ A: "stratigraphic", B: "stratigraphic" }))));
});
