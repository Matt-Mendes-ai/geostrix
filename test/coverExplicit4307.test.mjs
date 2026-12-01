// TASKS.csv #4307 (remainder of #4258) — guided Cover and weathering offers the 'Follow the terrain' Explicit surface with the cover bases as picks. Synthetic holes only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coverBasePicks, coverExplicitDef } from "../src/lib/coverExplicit.js";
import { COVER } from "../src/modules/viewer/guided/guidedTools.js";

const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
// cover (code OB) from 0 to 6 m in five holes, then rock; contacts as ctx.intercepts() gives them (the top of the rock under the cover)
const rows = ["H1", "H2", "H3", "H4", "H5"].flatMap((h, i) => [{ hole_id: h, from: 0, to: 4 + i, value: "OB" }, { hole_id: h, from: 4 + i, to: 40, value: "BR" }]);
const contacts = ["H1", "H2", "H3", "H4", "H5"].map((h, i) => ({ hole_id: h, unit: "BR", from: 4 + i, x: 1000 + i * 50, y: 2000 + (i % 2) * 40, z: 500 - (4 + i) }));
const ctx = (cs = contacts) => ({ rows, intercepts: () => cs, isCover: (c) => c === "OB" });

test("the picks: one per hole, the shallowest, with the contact's own coordinates and depth", () => {
  const p = coverBasePicks([...contacts, { ...contacts[0], from: 30, z: 400 }, { hole_id: "H9", from: NaN, x: 1, y: 2, z: 3 }], 7);
  assert.equal(p.length, 5);
  assert.deepEqual(p[0], { id: "pk_7_0", x: 1000, y: 2000, z: 496, hole_id: "H1", md: 4, src: "boundary", seeded: true });
});

test("the def: an Explicit surface with the 'ground' shape, the base of the cover unit, named in English, unique, first colour free; null under three holes", () => {
  const d = coverExplicitDef({ code: "OB", contacts, defs: [], stamp: 1, rand: () => "abcd" });
  assert.equal(d.shape, "ground"); assert.equal(d.contact, "lower"); assert.equal(d.unit, "OB"); assert.equal(d.name, "Base of OB");
  assert.equal(d.picks.length, 5); assert.equal(d.cutAtTerrain, true); assert.equal(d.id, "expl_1_abcd"); assert.equal(d.surfaceId, "impl_1_explicit_abcd");
  assert.equal(coverExplicitDef({ code: "OB", contacts, defs: [d] }).name, "Base of OB (2)");
  assert.equal(coverExplicitDef({ code: "OB", contacts: contacts.slice(0, 2) }), null);
});

test("the card: the Follow the terrain button is offered for a cover with three or more holes, and hands the def to the Explicit pane", () => {
  const a = COVER.actions[0];
  assert.equal(a.label, "Follow the terrain");
  assert.equal(a.when(ctx(), "OB"), true);
  assert.equal(a.when(ctx(contacts.slice(0, 2)), "OB"), false);
  assert.equal(a.when(ctx(), "BR"), false, "a rock is not the cover");
  assert.equal(a.when(ctx(), ""), false);
  const calls = [];
  a.run({ explicitDefs: [], prefillExplicit: (d) => calls.push(["prefill", d.shape, d.picks.length]), openPane: (p) => calls.push(["open", p]) }, "OB", ctx());
  assert.deepEqual(calls, [["prefill", "ground", 5], ["open", "explicit"]]);
});

test("wiring: the card reads when / value / ctx, the viewer's guided api prefills the surface first in the list", () => {
  assert.match(rd("../src/modules/viewer/guided/GuidedTool.jsx"), /\(!feedWhy && a\.when\(ctx, value\)\)[\s\S]*a\.run\(api, value, ctx\)/);
  assert.match(rd("../src/modules/ViewerModule.jsx"), /prefillExplicit: \(def\) => setExplicitSurfaces\(\(p\) => \[def, \.\.\.\(p \|\| \[\]\)\]\)/);
});
