// TASKS.csv #6012 — a pick whose dip was worked out from alpha / beta and no longer can be (hole too steep, no survey, no collar) kept that dip in every plot,
// mean and model. It now keeps its readings and the old dip on record, has no dip in use, is listed by Data QC, and comes back with a survey that allows it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { orientFromAlphaBeta, reorientAlphaBetaPicks, settledPicks } from "../src/lib/coreOrientation.js";
import { surveyAzimuthDipAt } from "../src/lib/desurvey.js";
import { runDataQC, staleAlphaBetaPicks, unorientedAlphaBetaPicks } from "../src/lib/dataQC.js";
import { typePicks } from "../src/lib/structurePicks.js";
import { loggedVeinAttitude } from "../src/lib/veinOrientations.js";
import { structureGisAttributes } from "../src/lib/structureAttrs.js";
import { layerTableRows } from "../src/lib/drillholeTables.js";
import { foldAxis } from "../src/lib/foldTrend.js";
import { strongGirdle } from "../src/lib/foldedLayers.js";
import { guideFacts, clearGuideFacts } from "../src/lib/guide/guideFacts.js";
import { inspectorColumns } from "../src/lib/inspectorColumns.js";

const collar = { hole_id: "DH-23-001", x: 0, y: 0, z: 0, azimuth: 90, dip: 60, length: 300 }, sv = (dip, azimuth = 90) => [{ hole_id: "DH-23-001", depth: 0, azimuth, dip }];
const o = orientFromAlphaBeta({ alphaDeg: 40, betaDeg: 120, holeAzDeg: 90, holeDipDeg: 60 }), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} against ${b}`);
const row = (extra) => ({ hole_id: "DH-23-001", depth: 100, value: "Vein", alpha: 40, beta: 120, ...extra });
const derived = row({ dip: o.dipDeg, azimuth: o.dipDirDeg, abRef: "bottom", orientedFrom: "alpha/beta, bottom-of-hole line" });
const logged = row({ depth: 101, dip: 12, azimuth: 34 }), calc = row({ depth: 102, dip: 30, azimuth: 40, hole_az_used: 90, hole_dip_used: 60, orientedFrom: "alpha/beta calibrated on REF 100°/50°" });
const redo = (st, survey, c = collar) => reorientAlphaBetaPicks(st, () => c, new Map(survey.length ? [["DH-23-001", survey]] : []), null, surveyAzimuthDipAt);
const qc = (structure, survey, collars = [collar]) => runDataQC({ project: {}, collars, survey, layers: { structure }, boundaries: [], assays: [] }).issues.filter((i) => /alpha\/beta/.test(i.message));

test("a hole made vertical: the derived pick has no dip in use and keeps its readings and the old one; logged and calculator picks are the same rows", () => {
  const r = redo([derived, logged, calc], sv(90)); const [a, b, c] = r.rows;
  assert.deepEqual([a.dip, a.azimuth, a.orientedFrom, a.alpha, a.beta, a.abRef], [null, null, undefined, 40, 120, "bottom"]); assert.deepEqual(a._dipWas, { dip: o.dipDeg, azimuth: o.dipDirDeg });
  assert.equal(b, logged); assert.equal(c, calc); assert.deepEqual([r.held, r.changed, r.failed.length], [1, 0, 1]);
  assert.equal(derived.dip, o.dipDeg, "the row given is not written to");
  assert.equal(redo(r.rows, sv(90)).rows, r.rows, "again: the same rows");
});

test("a mixed batch, then the survey back: the same dip as before, and nothing left of the hold", () => {
  const two = { ...derived, hole_id: "DH-23-002" }, collarOf = (h) => ({ ...collar, hole_id: h }), by = (d1) => new Map([["DH-23-001", sv(d1)], ["DH-23-002", sv(60, 100)]]);
  const r = reorientAlphaBetaPicks([derived, two], collarOf, by(90), null, surveyAzimuthDipAt); assert.deepEqual([r.held, r.changed], [1, 1]); assert.equal(r.rows[0].dip, null); assert.ok(Number.isFinite(r.rows[1].dip) && r.rows[1].azimuth !== two.azimuth);
  const back = reorientAlphaBetaPicks(r.rows, collarOf, by(60), new Set(["DH-23-001"]), surveyAzimuthDipAt); near(back.rows[0].dip, o.dipDeg); near(back.rows[0].azimuth, o.dipDirDeg);
  assert.equal(back.newlyOriented, 1); assert.ok(!("_dipWas" in back.rows[0])); assert.equal(back.rows[0].orientedFrom, derived.orientedFrom);
});

test("no collar, and a collar with no direction and no survey, hold it too; a project saved and opened keeps it held", () => {
  assert.equal(redo([derived], sv(60), null).rows[0].dip, null); const r = redo([derived], [], { hole_id: "DH-23-001", x: 0, y: 0, z: 0 }); assert.equal(r.rows[0].dip, null);
  const saved = JSON.parse(JSON.stringify(r.rows)); near(redo(saved, sv(60)).rows[0].dip, o.dipDeg);
});

test("plots, means, the vein tool and the exports leave a held pick out", () => {
  const [h] = redo([derived], sv(90)).rows;
  assert.deepEqual([typePicks([h], "Vein").n, typePicks([h], "Vein").picks.length], [1, 0]); assert.equal(loggedVeinAttitude([{ holeId: "DH-23-001", from: 99, to: 101 }], [h]).n, 0);
  const g = structureGisAttributes(h, 0); assert.deepEqual([g.dip, g.dipdir_grid, g.strike_rhr, g.alpha, g.beta], [null, null, null, 40, 120]); assert.ok(!Object.keys(g).some((k) => /was/i.test(k)));
  const [t] = layerTableRows("structure", [h]); assert.ok((t.dip ?? "") === "" && (t.dip_direction ?? "") === ""); assert.equal(t.alpha, 40); assert.ok(!Object.keys(t).some((k) => /was/i.test(k)));
  assert.ok(!inspectorColumns("structure", [h]).some((c) => /was/i.test(c.label)));
});

test("Data QC lists them per hole with the reason: held ones, and in an older project those whose old dip is still used", () => {
  const held = redo([derived, { ...derived, depth: 110 }], sv(90)).rows, [q] = qc(held, sv(90)); assert.match(q.message, /^No dip from alpha\/beta \(2\): hole too close to vertical/); assert.equal(q.holeId, "DH-23-001");
  const older = [derived, logged, calc], [w, ...rest] = qc(older, sv(90)).filter((i) => i.category === "Structure"); assert.equal(rest.length, 0); assert.match(w.message, /^1 alpha\/beta pick\(s\) predate this direction \(hole too close to vertical[^)]*\): re-import the survey/); assert.equal(w.severity, "warning");
  assert.equal(derived.dip, o.dipDeg, "and it is not changed"); assert.deepEqual(staleAlphaBetaPicks([collar], sv(90), older), []);
  assert.deepEqual(unorientedAlphaBetaPicks([], sv(60), [derived]), [{ hole_id: "DH-23-001", why: "no collar/survey for this hole", n: 1, inUse: true }]); assert.equal(qc([derived], sv(60)).length, 0);
});

test("an edit of the collars or the stations, and the desurvey method: held or brought back, and a pick that still has a dip is left as it is", () => {
  const at = (survey, collars = [collar]) => ({ collars, survey, method: undefined });
  const { rows: h, held, says } = settledPicks([derived, logged], at(sv(90))); assert.equal(h[0].dip, null); assert.equal(h[1], logged); assert.equal(held, 1); assert.match(says, /^No dip from alpha\/beta \(1\): hole too close to vertical/); near(settledPicks(h, at(sv(60))).rows[0].dip, o.dipDeg);
  const st = [derived]; assert.equal(settledPicks(st, at(sv(60, 200))).rows, st, "a turned hole: Data QC names it, as before"); assert.equal(settledPicks(st, at([], [])).rows[0].dip, null); assert.equal(settledPicks(undefined, at([])).rows, undefined);
  // each of those places asks for it
  const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8"), vm = read("../src/modules/ViewerModule.jsx"), store = read("../src/lib/store.jsx");
  assert.equal((vm.match(/settle\(\{ (collars|survey): /g) || []).length, 4, "both tables' edits, both removals"); assert.match(store, /const setDesurveyMethod = useCallback\(\(m\) => \{ [^\n]*settlePicks\(\{ method \}\)/);
  assert.match(read("../src/modules/viewer/importPipelineImpl.js"), /if \(res\.changed \|\| res\.held\) setLayers/);
});

test("a held pick's old direction is turned with the grid", async () => {
  const src = readFileSync(new URL("../src/lib/projectReproject.js", import.meta.url), "utf8"); assert.match(src, /_dipWas: \{ \.\.\.r\._dipWas, azimuth: holeAz\(r\.hole_id, r\._dipWas\.azimuth\) \}/);
});

test("a pick with no dip is not a flat bed: the fold's axis, the hinge and the guide's count leave it out", () => {
  const beds = Array.from({ length: 24 }, (_, k) => ({ dip: 40 + (k % 5), dipDir: k % 2 ? 90 : 270 })), held = Array.from({ length: 30 }, () => ({ dip: null, dipDir: null }));
  assert.deepEqual(foldAxis([...beds, ...held]), foldAxis(beds)); assert.equal(strongGirdle(beds), false, "nothing across the hinge"); assert.equal(strongGirdle([...beds, ...held]), false);
  clearGuideFacts(); const f = guideFacts({ collars: [collar], survey: [], layers: { structure: [{ hole_id: "H", depth: 1, value: "BED", dip: 30, azimuth: 90 }, { hole_id: "K", depth: 2, value: "BED", dip: null, azimuth: null }] } }); clearGuideFacts();
  assert.deepEqual([f.picks.oriented, f.picks.holes], [1, 1]);
});
