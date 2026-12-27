// TASKS.csv #5876 — a 2D DC / IP section's depth of investigation comes from the readings, not from the cell size. A section saved before that holds the
// older support and must keep its own cut-off, until its line is inverted again. Made-up readings; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { oldSupport, sectionCut, slimDcipResult } from "../src/lib/dcip.js";
import { SEEN, supportRecord } from "../src/lib/dcip3d.js";

const READINGS = [];
for (let n = 1; n <= 4; n++) for (let x = 0; x + 100 + n * 50 <= 500; x += 50) READINGS.push([x, x + 50, x + 50 + n * 50, x + 100 + n * 50]);
// 10 columns of 4 cells of 25 m; support: what each row holds, from the top down
function result(support, more = {}) {
  const cells = { s: [], z: [], ds: [], dz: [], resistivity: [], support: [] };
  for (let col = 0; col < 10; col++) support.forEach((v, row) => { cells.s.push(25 + col * 50); cells.z.push(87.5 - row * 25); cells.ds.push(50); cells.dz.push(25); cells.resistivity.push(100 + col); cells.support.push(v); });
  return { kind: "dcip2d", cells, electrodes: Array.from({ length: 11 }, (_, i) => [i * 50, 100]), phi_d: 30, target: 30, reachedTarget: true, iterations: 5, history: [], predicted: READINGS.map(() => 100), standardDeviation: READINGS.map(() => 5), ...more };
}
const OLD = result([1, 0.1, 0.03, 0.01]), NEW = result([0.95, 0.8, 0.45, 0.2], { supportReference: { depthM: 48.3 } }); // seen to 75 m by the old measure, 50 m by the new

test("each section is cut by its own measure; the saved copy keeps which one it has", () => {
  const opts = { supportCutoff: "0.02", seenCutoff: SEEN };
  assert.deepEqual([sectionCut(OLD, opts), sectionCut(NEW, opts), sectionCut(null, opts), sectionCut(NEW, {})], [0.02, 0.5, 0.5, 0.5]);
  assert.deepEqual(slimDcipResult(NEW).supportReference, { depthM: 48.3 });
  assert.equal(slimDcipResult(OLD).supportReference, undefined);
  assert.equal(oldSupport({ ...OLD, mesh: { imported: "UBC" } }), false, "a contractor's model has no support to cut");
  assert.match(supportRecord(NEW, "area").supportMeasure, /sensitivity per area over that at 48\.3 m/);
  assert.deepEqual(supportRecord(OLD, "area"), {});
});

const runs = [];
globalThis.__engine = (request, o) => runs.push({ request, done: o.onDone });
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine(request, o); return { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {}; export const currentInversionJob = () => null;` }));
} };

test("in the pane: a section saved before opens as it was; its line inverted again has the new depth, in the section, the figure and the voxel", async () => {
  const B = await buildStore(`export { default as Dcip } from "./src/components/DcipPanel.jsx";`, { plugins: [fake] });
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  const line = { x0: "500000", y0: "6200000", x1: "500500", y1: "6200000", ground: "100", scale: "", stations: null }, opts = { cell: "50", depth: "100", pct: "5", floor: "", ipPct: "", ipFloor: "", maxIter: 20, supportCutoff: 0.02, voxObserved: true, voxExtrapolated: false };
  v.s.saveDcipLine({ name: "L1", readings: READINGS, rho: READINGS.map(() => 100), line, opts, savedAt: "2026-10-01T00:00:00Z", section: { result: slimDcipResult(OLD), line, opts, ranAt: "2026-10-01T00:00:00Z" } });
  await until(() => v.s.dcipLines.length === 1, "the saved line");
  v.put(() => React.createElement(B.Dcip, { numInput: {} })); await wait();
  const pick = v.root.find((n) => n.type === "select" && n.props["aria-label"] === "Lines saved in the project");
  pick.props.onChange({ target: { value: v.s.dcipLines[0].id } }); await wait();
  const hatched = () => { const svg = v.root.find((n) => n.type === "svg" && /^Inverted/.test(n.props["aria-label"] || "")); return svg.findAll((n) => n.type === "rect" && /^url\(/.test(n.props.fill || "")).length; };
  const box = () => v.root.find((n) => n.props?.["aria-label"] === "Support cut-off" && n.props.onChange && n.props.step != null).props;
  assert.deepEqual([hatched(), Number(box().value)], [10, 0.02], "one row of ten hatched, as it was saved");

  v.root.find((n) => n.props?.id === "dcip" && n.props.steps).props.action.onClick(); await until(() => runs.length === 1, "the run");
  runs[0].done(structuredClone(NEW)); await until(() => v.s.voxelModels.length === 1, "the voxel"); await wait();
  assert.deepEqual([hatched(), Number(box().value)], [20, 0.5], "two rows hatched: the new measure at its own cut-off");
  const m = v.s.voxelModels[0];
  assert.equal(m.supportCutoff, 0.5);
  assert.match(m.params.supportMeasure, /per area over that at 48\.3 m/);
  assert.deepEqual(v.s.dcipLines[0].section.result.supportReference, { depthM: 48.3 }, "saved with its measure");
  assert.equal(v.s.dcipLines[0].section.opts.seenCutoff, 0.5);
});
