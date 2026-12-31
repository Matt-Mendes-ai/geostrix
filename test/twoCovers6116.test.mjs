// TASKS.csv #6116 — cover in a Strat. stack: (a) with two covers (till over gravel) the contacts under the lower one went to no unit, and the unit below lost its top; (b) a code NAMED
// like overburden but set to Stratigraphic counted twice: its base went to the unit under it and each unit under it kept its own start there. The real run, up to its request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { UNC, collars, run, topB, topC } from "./helpers/stackRun.mjs";

const roles = (o) => ({ codes: Object.entries(o).map(([name, role]) => ({ name, role })), assign: {}, ties: [] });
const G = { id: "g", name: "COVERS", codes: ["TILL", "GRAVEL"] }, west = collars.filter((c) => topB(c.x) < UNC).length, all = collars.length;
const resolveLithoTarget = (k) => (k === "group:g" ? G : k.startsWith("mcode:") ? { kind: "mcode", name: k.slice(6) } : k);
const go = (over, units, marks, o = {}, more = {}) => run(over, units, marks, { modellingCodes: roles(o), resolveLithoTarget, ...more });
const counts = (r) => Object.fromEntries((r.request?.surfaces || []).map((s) => [s.meshName, s.points.length]));
const pts = (r) => r.request.surfaces.map((s) => [s.meshName, s.package ?? null, s.points.map((p) => [p.hole_id, p.x, p.y, Math.round(p.z * 1e6) / 1e6]).sort((a, b) => String(a).localeCompare(String(b)))]);
const at = (s, z) => s.points.filter((p) => Math.abs(p.z - (typeof z === "function" ? z(p.x) : z)) < 1e-6).length;
const two = (c) => (c.y < 200 ? [["TILL", 900]] : c.y > 800 ? [["GRAVEL", 900]] : [["TILL", 900], ["GRAVEL", 850]]); // the gravel, or the till, is missing in a row of holes

function exact(r) {
  assert.deepEqual(counts(r), { A: all, B: west, C: all });
  assert.equal(at(r.of.A, UNC), all, "the base of the covers, in every hole"); assert.equal(at(r.of.B, topB), west); assert.equal(at(r.of.C, topC), all);
}

test("two covers, by name, by role or as modelling codes, marked or not: the unit under both takes the base of each", async () => {
  const U = ["TILL", "GRAVEL", "A", "B", "C"], M = U.map((u) => `mcode:${u}`), named = {}, set = { TILL: "overburden", GRAVEL: "overburden" };
  for (const over of [[["TILL", 900], ["GRAVEL", 850]], two]) for (const [units, o] of [[U, named], [U, set], [M, set], [["LOOSE", ...U.slice(1)], { LOOSE: "overburden" }]]) for (const mark of [false, true]) {
    const ov = units[0] === "LOOSE" ? (c) => (typeof over === "function" ? over(c) : over).map(([u, z]) => [u === "TILL" ? "LOOSE" : u, z]) : over;
    const r = await go(ov, units, mark ? [units[1]] : [], o); exact(r);
    assert.deepEqual(r.request.surfaces.map((s) => s.package ?? null), mark ? [0, 1, 1] : [null, null, null]);
    assert.ok(r.said.includes(`${units.slice(0, 2).map((u) => u.replace("mcode:", "")).join(", ")}: not a surface of its own in the stack. Its base is the top of A, the unit under it: the contact every hole shares.`));
    assert.deepEqual(r.said.filter((t) => /directly under overburden were not used/.test(t)), []);
  }
});

test("the same contacts as one cover: the two logged as one code, and the two in one group", async () => {
  const a = pts(await go(two, ["TILL", "GRAVEL", "A", "B", "C"], ["GRAVEL"]));
  assert.deepEqual(a, pts(await go([["OVERBURDEN", 900]], ["OVERBURDEN", "A", "B", "C"], ["OVERBURDEN"])));
  assert.deepEqual(a, pts(await go(two, ["group:g", "A", "B", "C"], ["group:g"], {}, { lithoGroups: [G] })));
});

test("a cover further down the pile: each contact goes to the unit under its own cover, once", async () => {
  const over = (c) => (c.y < 200 ? [["TILL", 900]] : [["TILL", 900], ["CAP", 800], ["SAPROLITE", 700]]), south = collars.filter((c) => c.y < 200).length;
  const r = await go(over, ["TILL", "CAP", "SAPROLITE", "A", "B", "C"], [], { SAPROLITE: "overburden" });
  assert.deepEqual(counts(r), { CAP: all, A: all - south, B: west, C: all });
  assert.deepEqual([at(r.of.CAP, 800), at(r.of.CAP, UNC), at(r.of.A, UNC)], [all - south, south, all - south]);
});

test("a code named like overburden but set to Stratigraphic is a layer: no contact counts twice, as for any other name", async () => {
  const r = await go([["TILL", 900]], ["TILL", "A", "B", "C"], [], { TILL: "stratigraphic" }), other = await go([["ROCK", 900]], ["ROCK", "A", "B", "C"], [], {});
  assert.deepEqual(counts(r), { A: west, B: all, C: all }); assert.deepEqual(pts(r), pts(other));
  const s = (await go([["TUFF", 900], ["TILL", 850]], "TILL", [], { TILL: "stratigraphic" }, { tool: "implicit" })).request.surfaces[0];
  assert.deepEqual([s.name, s.points.length, at(s, 850)], ["Top of TILL", all, all]);
});

test("up-holes: a unit's upper contact is the end of its interval, so a start under the cover given to another unit does not take it away", async () => {
  const traces = collars.map((c) => ({ hole_id: c.hole_id, pts: [0, 850].map((md) => ({ md, x: c.x, y: 100 + md, z: -c.y })), wx: [c.x, c.x], wy: [100, 950], wz: [c.y, c.y] }));
  const r = await go([["TILL", 900]], ["TILL", "A", "B", "C"], [], {}, { tracesRef: { current: traces } });
  assert.equal(counts(r).B, all);
});
