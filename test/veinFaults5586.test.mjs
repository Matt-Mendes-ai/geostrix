// TASKS.csv #5586 step 2 — a vein across a built fault (lib/veinFaults.js): one piece per side, ended on the fault. The pass marks and the 20-seed
// measurement are in docs/ideas/vein-across-a-fault.md and scripts/studies/vein-faults.mjs; this holds the rule to a few of those made-up veins, and
// the volume code (lib/veinExtent.js) to the cut solid's own mesh. The run itself is tested in modellingRuns4107.test.mjs. Synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { faultBlocks, cutVein } from "../src/lib/veinFaults.js";
import { buildVeinModel } from "../src/lib/vein.js";
import { veinVolumeParts, crossingsOf, veinPlaneHoles } from "../src/lib/veinExtent.js";
import { runCase, make, b2, sheetsOf, meshOf, caseOf, volumeOf, poleOf, CUT, UNCHANGED } from "../scripts/studies/vein-faults.mjs";

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

test("every made-up fault that cuts the vein meets the marks: walls on the true vein and the picks, the volume, nothing past the fault", () => {
  for (const kind of CUT) {
    const r = runCase(kind, 6000);
    assert.equal(r.cut, true, kind);
    assert.equal(r.pieces, kind === "two faults" ? 3 : 2, kind);
    assert.ok(r.wall <= 1, `${kind}: walls ${r.wall} m off the true vein`);
    assert.ok(r.b2.rms <= 0.5 && r.b2.max <= 1, `${kind}: misfit ${r.b2.rms} / ${r.b2.max} m`);
    assert.ok(Math.abs(r.b2.volume / r.twin - 1) <= 0.1, `${kind}: volume ${r.b2.volume} against ${r.twin} unfaulted`);
    assert.ok(r.past <= 0.5 && r.missed === 0 && r.sampled > 0, `${kind}: ${r.past} m past the fault, ${r.missed} of ${r.sampled} points beside it not covered`);
    assert.ok(r.once, kind);
  }
  assert.ok(runCase("strike-slip", 6000).today.max > 10, "and one sheet misses that vein by more than 10 m");
});

test("a fault that does not cut the vein changes nothing, and neither does one that dies out among the holes", () => {
  for (const kind of UNCHANGED) {
    const r = runCase(kind, 6000);
    assert.equal(r.cut, false, kind);
    assert.equal(r.same, true, kind);
  }
});

test("the walls end on the fault surface itself", () => {
  const { c, intercepts } = make("oblique", 6001), res = b2(intercepts, c.faults.map((f) => f.mesh)), f = c.faults[0].f;
  for (const p of res.pieces) {
    const sides = [...p.model.hangingwall.positions, ...p.model.footwall.positions].map((x) => Math.sign(p.keep(x)) * Math.abs(f.side(x)));
    assert.ok(Math.min(...sides) > -0.01, `${Math.min(...sides)} m past the fault`);
    assert.ok(sides.filter((d) => Math.abs(d) < 0.01).length >= 10, "and there is an edge of wall points on it");
  }
});

test("the volume in two parts adds up to the cut solid's own volume, and a hole past the fault is not in the sheet", () => {
  const { c, intercepts } = make("strike-slip", 6000), res = b2(intercepts, c.faults.map((f) => f.mesh));
  for (const p of res.pieces) {
    const parts = veinVolumeParts(p.model), solid = volumeOf(p.model.solid);
    near(parts.total, solid, solid * 0.005, "total");
    near(parts.between + parts.past, parts.total, 1e-6, "between and past");
    assert.ok(parts.between > 0 && parts.between < parts.total);
  }
  // a vertical hole through this piece's plane just past the fault: the whole sheet would have held it, the cut one does not
  const p = res.pieces[0], f = p.model.field, whole = buildVeinModel(p.ids.map((i) => intercepts[i]), { searchRadius: p.model.grid.searchRadius, cellSize: p.model.grid.cellSize, planar: true });
  const q = f.toLocal(p.model.midplane.positions.reduce((a, x) => (p.keep(x) < p.keep(a) ? x : a)));
  const into = p.keep(f.toWorld(q.u + 5, q.v, q.w)) < 0 ? 5 : -5, past = f.toWorld(q.u + into, q.v, q.w);
  assert.ok(p.keep(past) < -2);
  const trace = [{ md: 0, x: past.x, y: past.y, z: past.z + 20 }, { md: 40, x: past.x, y: past.y, z: past.z - 20 }];
  assert.equal(crossingsOf(whole, trace).length, 1, "the whole sheet holds it");
  assert.equal(crossingsOf(p.model, trace).length, 0, "the cut sheet does not");
  const holes = (m) => veinPlaneHoles(m, [{ hole_id: "B", pts: trace }], { used: p.ids.map((i) => intercepts[i]), veinRows: [], loggedRows: [{ hole_id: "B", from: 0, to: 40 }] }).filter((h) => !h.hit).length;
  assert.deepEqual([holes(whole), holes(p.model)], [1, 0]);
});

test("a fault is found by its surface, not its extension, and one along the vein is left alone", () => {
  const { c, intercepts } = make("strike-slip", 6000), pole = poleOf(sheetsOf(intercepts).whole), f = c.faults[0].f;
  assert.equal(faultBlocks(intercepts, [meshOf(f)], pole).length, 2);
  assert.equal(faultBlocks(intercepts, [meshOf(f, 600, (p) => p.x > 200)], pole), null, "the surface lies off to one side");
  const along = caseOf("along the vein").faults[0].mesh, plain = make("no fault", 6000).intercepts;
  assert.equal(faultBlocks(plain, [along], poleOf(sheetsOf(plain).whole)), null);
  assert.equal(faultBlocks(intercepts, [], pole), null);
  // two copies of one fault make two sides, not slivers
  assert.equal(faultBlocks(intercepts, [meshOf(f), meshOf(f)], pole).length, 2);
});

test("each sheet names the faults it stops on, not every fault through the vein", () => {
  const { c, intercepts } = make("two faults", 6000), pole = poleOf(sheetsOf(intercepts).whole);
  const blocks = faultBlocks(intercepts, c.faults.map((f, i) => ({ ...f.mesh, name: "AB"[i] })), pole), sizes = { ...sheetsOf(intercepts).whole.grid };
  const ends = blocks.map((b) => cutVein(buildVeinModel(b.ids.map((i) => intercepts[i]), { cellSize: sizes.cellSize, searchRadius: sizes.searchRadius, planar: true }), b.keep, b.by).endedOnFaults);
  assert.deepEqual(ends.map(String).sort(), ["A", "A,B", "B"]); // the block between them stops on both
});

test("a cut model keeps its whole-vein record: cutting changes the walls, not the intercepts or the fit", () => {
  const { intercepts } = make("no fault", 6000), m = buildVeinModel(intercepts, { planar: true }), c = cutVein(m, () => 1);
  // a cut that takes nothing off gives the same solid, triangle for triangle (its points are numbered in the order they are met)
  const tris = (q) => q.faces.map((f) => f.map((k) => `${q.positions[k].x},${q.positions[k].y},${q.positions[k].z}`).join(";")).sort();
  assert.deepEqual(tris(c.solid), tris(m.solid));
  assert.equal(c.intercepts, m.intercepts);
  assert.equal(c.checks, m.checks);
});
