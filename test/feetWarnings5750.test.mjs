// TASKS.csv #5750 — three places that did not say a file looks like feet: the assay dialog before the import, a log with one Depth column (in its dialog, after
// its import and in Data QC), and any table imported after a survey in feet had gone in as metres. SYNTHETIC holes, samples and readings.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { depthUnitOf } from "../src/lib/depthUnitHint.js";
import { importCheckSummary, runDataQC } from "../src/lib/dataQC.js";
import { drop, runImport, said } from "./helpers/importPipeline.mjs";

const FT = 3.28084, collars = [1, 2, 3].map((n) => ({ hole_id: `DH-23-00${n}`, x: 500000 + n * 50, y: 6200000, z: 1000, length: 100, azimuth: 0, dip: -60 }));
const each = (f) => collars.flatMap((c) => Array.from({ length: 20 }, (_, i) => f(c.hole_id, i * 5, i * 5 + 5)));
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("#5750 the assay dialog compares the samples' depths with the holes'", () => {
  const rows = (k) => [...each((h, a, b) => ({ Hole: h, F: String(a * k), T: String(b * k), Au: "1" })), { Hole: "STD-1", F: "", T: "", Au: "2" }];
  const map = { hole_id: "Hole", from: "F", to: "T" };
  assert.deepEqual(depthUnitOf("assay", map, rows(FT), collars), { kind: "feet", ratio: FT, holes: 3, total: 3 });
  assert.equal(depthUnitOf("assay", map, rows(1), collars), null);
  const src = read("../src/components/AssayImportModal.jsx");
  assert.match(src, /depthUnitOf\("assay"/); assert.match(src, /depthHintText\(/);
  assert.match(read("../src/modules/GeochemModule.jsx"), /<AssayImportModal[^>]*collars=\{collars\}/);
});

test("#5750 a log with one Depth column: its dialog has the hint", async () => {
  const csv = (k) => ["hole_id,depth,magsusc", ...each((h, a, b) => `${h},${(b * k).toFixed(2)},1.5`)].join("\n");
  let S = await drop({ "magsusc.csv": csv(FT) }, { collars }, (s) => s.asked.length > 0);
  assert.equal(S.asked[0]?.target, "magsusc"); assert.equal(S.asked[0].depthUnitHint?.kind, "feet");
  S = await drop({ "magsusc.csv": csv(1) }, { collars }, (s) => s.asked.length > 0);
  assert.equal(S.asked[0].depthUnitHint, undefined);
});

const logOf = async (k) => {
  const rows = each((h, a, b) => ({ hole_id: h, depth: String(b * k), gamma_api: String(60 + (a % 35)) }));
  const modal = { target: "custom", headers: ["hole_id", "depth", "gamma_api"], mapping: { hole_id: "hole_id", depth: "depth" }, allRows: rows, file: new File([""], "gamma.csv"), fileName: "gamma.csv" };
  return runImport({ collars, modal }, async (P) => { await P.commitImport(); await new Promise((r) => setTimeout(r, 300)); });
};
test("#5750 a gamma log in feet: said after its import, and Data QC lists the holes", async () => {
  const S = await logOf(FT);
  assert.equal(S.customLayers.length, 1); assert.match(said(S), /look like FEET/);
  const qc = (s) => runDataQC({ project: s.project, collars, survey: [], layers: {}, boundaries: [], assays: [], customLayers: s.customLayers }).issues.filter((i) => /past hole end/i.test(i.message));
  assert.deepEqual(qc(S).map((i) => i.holeId), collars.map((c) => c.hole_id), "one line a hole, not one a reading");
  assert.match(qc(S)[0].message, /14.*114\.8/); // 35 ft... 328 ft in fives of 5 m: 14 of the 20 are below 100 m, the first at 114.8
  const M = await logOf(1);
  assert.equal(M.customLayers.length, 1); assert.doesNotMatch(said(M), /FEET/); assert.equal(qc(M).length, 0);
});

test("#5750 after a survey in feet went in as metres, a table in feet is still said to be in feet", () => {
  const survey = collars.flatMap((c) => [0, 100, 200, 328].map((d) => ({ hole_id: c.hole_id, depth: d, azimuth: 0, dip: -60 })));
  const rows = (k) => each((h, a, b) => ({ hole_id: h, from: a * k, to: b * k }));
  assert.match(importCheckSummary(rows(FT), collars, survey), /look like FEET/);
  assert.match(importCheckSummary(rows(FT), collars, []), /look like FEET/);
  assert.equal(importCheckSummary(rows(1), collars, survey), "", "metre tables on the same holes: nothing");
  assert.equal(importCheckSummary(rows(1), collars, []), "");
});
