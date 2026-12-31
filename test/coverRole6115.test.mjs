// TASKS.csv #6115 — an Overburden role set under Modelling codes was not followed by the Implicit surface on a logged code (it built the top of the cover, or nothing) nor for a
// lithology group in a Strat. stack (the contacts at its base went to no unit), nor by the stack list's OB tag. The real runs, up to the request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { UNC, collars, run, topB, topC } from "./helpers/stackRun.mjs";
import { isCoverUnit } from "../src/lib/modellingCodes.js";

const CODE = "LIMEST", G = { id: "g", name: "COVERS", codes: [CODE] };
const roles = (o) => ({ codes: Object.entries(o).map(([name, role]) => ({ name, role })), assign: {}, ties: [] });
const resolveLithoTarget = (k) => (k === "group:g" ? G : k.startsWith("mcode:") ? { kind: "mcode", name: k.slice(6) } : k);
const go = (over, units, marks, o, more = {}) => run(over, units, marks, { modellingCodes: roles(o), resolveLithoTarget, ...more });
const pts = (s) => s.points.map((p) => [p.hole_id, p.x, p.y, Math.round(p.z * 1e6) / 1e6]).sort((a, b) => String(a).localeCompare(String(b)));
const west = collars.filter((c) => topB(c.x) < UNC).length;

test("Implicit surface: a logged code set to Overburden gives its base, from the collar or under another rock, as its modelling code does", async () => {
  for (const over of [[[CODE, 900]], [["TUFF", 900], [CODE, 850]]]) {
    const raw = await go(over, CODE, [], { [CODE]: "overburden" }, { tool: "implicit" }), code = await go(over, `mcode:${CODE}`, [], { [CODE]: "overburden" }, { tool: "implicit" });
    const [s] = raw.request.surfaces, [m] = code.request.surfaces;
    assert.equal(s.name, `Base of ${CODE}`); assert.equal(s.points.length, collars.length); assert.ok(s.points.every((p) => Math.abs(p.z - UNC) < 1e-6));
    assert.deepEqual(pts(s), pts(m)); assert.deepEqual(raw.said.filter((t) => /set its role/.test(t)), []);
  }
});

test("Strat. stack: a group with the role set on it gives its base to the unit under it, with and without a marked unconformity", async () => {
  for (const marks of [[], ["group:g"]]) {
    const r = await go([[CODE, 900]], ["group:g", "A", "B", "C"], marks, { COVERS: "overburden" }, { lithoGroups: [G] });
    assert.deepEqual(r.request.surfaces.map((s) => [s.meshName, s.points.length]), [["A", collars.length], ["B", west], ["C", collars.length]]);
    assert.ok(r.of.A.points.every((p) => Math.abs(p.z - UNC) < 1e-6)); assert.ok(r.of.B.points.every((p) => Math.abs(p.z - topB(p.x)) < 1e-6)); assert.ok(r.of.C.points.every((p) => Math.abs(p.z - topC(p.x)) < 1e-6));
    assert.ok(r.said.includes("COVERS: not a surface of its own in the stack. Its base is the top of A, the unit under it: the contact every hole shares."));
    assert.deepEqual(r.said.filter((t) => /directly under overburden were not used/.test(t)), []);
  }
});

test("the rule: the role set wins over the name, for a code, its group, a group and a modelling code", () => {
  const def = (n) => (n === "TILL" ? "overburden" : "stratigraphic"), of = (v) => (v === CODE ? "COVERS" : null), is = (t, o) => isCoverUnit(t, roles(o), of, def);
  assert.equal(is("TILL", {}), true); assert.equal(is("TILL", { TILL: "stratigraphic" }), false); assert.equal(is("A", { A: "overburden" }), true);
  assert.equal(is(CODE, { COVERS: "overburden" }), true); assert.equal(is(G, { COVERS: "overburden" }), true); assert.equal(is({ kind: "mcode", name: "A" }, { A: "overburden" }), true);
  assert.equal(is(null, {}), false); assert.equal(isCoverUnit("A", null, null, undefined), false);
});

test("the stack list's OB tag and the runs read that one rule", () => {
  const src = (f) => readFileSync(new URL(`../src/modules/viewer/${f}`, import.meta.url), "utf8");
  assert.match(src("panes/StackPane.jsx"), /\{isCover\(u\) && <span title=\{tr\("Overburden/); assert.match(src("ModellingPanes.jsx"), /isCover: \(u\) => isCoverUnit\(resolveLithoTarget\(u\), modellingCodes, mcGroupOf, mcodeDefaultRole\)/);
});
