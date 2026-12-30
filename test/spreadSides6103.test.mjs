// TASKS.csv #6103 — "Build with spread" names the side of the surface the unit is on, as the run itself does: through the real run, a flat contact 12 m below flat ground on
// made-up holes. Before, 12 m of cover took all the rock below it (15.7 Mm³ for 1.8, 50.4 in a deeper box), and a dyke, vein or breccia everything under its top.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spreadRuns } from "./helpers/spreadRun6103.mjs";
import { surfaceRole } from "../src/lib/surfaceRole.js";
import { trendBasis, trendScales } from "../src/lib/trend.js";

const cover = { unit: "OVB", above: "OVB", below: "SST" }, K = await spreadRuns(); test.after(() => K.done());
const mm3 = (m) => m.cells.reduce((t, c) => t + c.value * c.dx * c.dy * c.dz, 0) / 1e6, zs = (m) => [Math.min(...m.cells.map((c) => c.z)), Math.max(...m.cells.map((c) => c.z))];
const p50 = (r, unit) => Number(r.uncertain.match(new RegExp(`${unit} P10 .*?, P50 ([\\d.]+) Mm³`))?.[1]), near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a}, wanted ${b} ± ${tol}`);
const base = await K.run(cover), top = await K.run({ unit: "SST", above: "SHL", below: "SST" }), FOOT = 390 * 390 / 1e6; // the box: 300 m of holes and 15 % a side

test("the cover is the ground above its base: its share, its volume, and none of the rock or the air", () => {
  assert.equal(base.p.name, "P(OVB): share of 6 realizations"); near(mm3(base.p), 12 * FOOT, 0.3); near(p50(base, "OVB"), 12 * FOOT, 0.4);
  const [lo, hi] = zs(base.p); assert.ok(lo > 480 && hi < 500, `${lo} to ${hi} m; base at 488, ground at 500`);
  assert.equal(base.p.cells.find((c) => c.z > 495).value, 1, "just under the ground: cover in every realization");
  assert.match(base.check, /model box \(OVB 1\.8 Mm³\)/); assert.match(base.p.params.value, /above its base and below the ground/);
});
test("a top over the same contact: everything below it, as before; entropy and the spread surface are the same for both", () => {
  assert.equal(top.p.name, "P(SST): share of 6 realizations"); near(p50(top, "SST"), 103 * FOOT, 0.6); assert.ok(zs(top.p)[0] < 390); assert.doesNotMatch(top.p.params.value, /above its base/);
  assert.ok(base.entropy.cells.length > 1000); assert.deepEqual(base.entropy.cells, top.entropy.cells);
  const spread = (r) => r.surfaces.find((s) => s.type === "sensitivity"); assert.deepEqual(spread(base).spread, spread(top).spread); assert.ok(spread(base).spread.some((v) => v > 0));
});
test("a deeper box adds no cover; a lower terrain takes some off", async () => {
  const deep = await K.run({ ...cover, length: 300 }), low = await K.run({ ...cover, terrain: 494 });
  near(p50(deep, "OVB"), 12 * FOOT, 0.7); assert.ok(zs(deep.p)[0] > 480);
  assert.ok(mm3(low.p) < 0.8 * mm3(base.p), `${mm3(low.p)} of ${mm3(base.p)}`); assert.ok(zs(low.p)[1] < 494);
});
test("with a trend (the block is solved in a stretched frame) the same", async () => {
  const t = { name: "T", dip: 0, dipAzimuth: 90, pitch: 0, ratios: { max: 2, int: 2, min: 1 } }, r = await K.run({ ...cover, trend: { enabled: true, trend: t, basis: trendBasis(t), scales: trendScales(t), params: { trend: "T" } } });
  near(mm3(r.p), 12 * FOOT, 0.4); near(p50(r, "OVB"), 12 * FOOT, 0.7); assert.ok(zs(r.p)[0] > 480 && zs(r.p)[1] < 500);
});
test("no ground to cap the cover, and a dyke, vein or breccia known by its top only: no share and no volume, and the message says why", async () => {
  for (const [o, unit] of [[{ ...cover, clip: false }, "OVB"], [{ unit: "DYKE", above: "SST", below: "DYKE" }, "DYKE"], [{ unit: "QV", above: "SST", below: "QV" }, "QV"], [{ unit: "BRECCIA", above: "SST", below: "BRECCIA" }, "BRECCIA"]]) {
    const r = await K.run(o); assert.deepEqual(r.models, [`Entropy (bits): ${unit === "OVB" ? "Base" : "Top"} of ${unit}, 6 realizations`]); assert.deepEqual(r.entropy.cells, base.entropy.cells);
    assert.match(r.uncertain, new RegExp(`No "P\\(\\.\\.\\.\\)" or volume: only one side of ${unit} is modelled\\.$`)); assert.doesNotMatch(r.uncertain, /Mm³|P50/); assert.match(r.check, /model box \(none/);
  }
});
test("one place says the side: a stack keeps the engine's names", () => {
  const b = { labels: [null, "A", "B"], ids: [1] }, two = surfaceRole([{ type: "overburden_base", meshName: "A" }, { type: "stratigraphic_contact", meshName: "B" }]);
  assert.equal(two.block(b), b); assert.ok(two.bounded(null)); assert.deepEqual(surfaceRole([{ type: "overburden_base", meshName: "A" }]).block({ labels: [null, "A"] }).labels, ["A", null]);
  const s = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8"); assert.equal(s.match(/role\.block\(/g).length, 2); assert.doesNotMatch(s, /blockMeta = r\.block;/);
});
