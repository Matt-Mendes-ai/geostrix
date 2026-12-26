// TASKS.csv #5205 (a trial user: "the full details are truncated in the app along with the csv export") — a Data QC message that lists holes
// or values names every one of them: the export writes the message as it is, so a list cut to six ids and ", …" could never be read in full.
// The app gives every row the lines its longest message needs, up to five (#5779); clicking it shows the whole message under the list (since #5567: 20 names there, all in the CSV). SYNTHETIC ids and numbers only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coverageInfos } from "../src/lib/dataQcCoverage.js";
import { belowDetectionInfos } from "../src/lib/dataQcBelowDetection.js";
import { runDataQC, qcIssueRows } from "../src/lib/dataQC.js";
import { toExportCsv } from "../src/lib/tabular.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const id = (k) => `DH-23-${String(k).padStart(3, "0")}`;
const collarsOf = (n) => Array.from({ length: n }, (_, k) => ({ hole_id: id(k + 1), x: 500000 + k * 50, y: 6100000, z: 150, azimuth: 0, dip: -90, length: 200 }));
const lengths = (cs) => new Map(cs.map((c) => [c.hole_id, { length: c.length, source: "collar" }]));

test("#5205 twenty lithology logs ending short: the message and the CSV row name all twenty with their depths", () => {
  const collars = collarsOf(20);
  const litho = collars.map((c, k) => ({ hole_id: c.hole_id, from: 0, to: 150 + k, code: "AND" }));
  const issue = coverageInfos({ collars, layers: { litho }, lengths: lengths(collars) }).find((i) => /short of the hole's length/.test(i.message));
  assert.ok(issue, "the short-log line is raised");
  for (let k = 0; k < 20; k++) assert.ok(issue.message.includes(`${id(k + 1)} (${150 + k} of 200 m)`), `${id(k + 1)} is named`);
  assert.doesNotMatch(issue.message, /…/);
  const csv = toExportCsv(qcIssueRows([{ severity: "info", ...issue }]));
  assert.ok(csv.includes(`${id(20)} (169 of 200 m)`), "the CSV carries the last hole");
});

test("#5205 holes with no layer rows, holes with no assays, and assays with no density: every hole named", () => {
  const collars = collarsOf(50);
  const litho = collars.slice(0, 30).map((c) => ({ hole_id: c.hole_id, from: 0, to: 200, code: "AND" }));
  const assays = collars.slice(0, 30).flatMap((c) => [{ hole_id: c.hole_id, from: 0, to: 1, values: { Au: 1 } }, { hole_id: c.hole_id, from: 1, to: 2, values: { Au: 1 } }]);
  const sg = collars.slice(0, 30).map((c) => ({ hole_id: c.hole_id, from: 5, to: 6, sg: 2.8 }));
  const out = coverageInfos({ collars, layers: { litho, sg }, assays, lengths: lengths(collars) });
  const noLitho = out.find((i) => /have no Lithology rows/.test(i.message)), noAssay = out.find((i) => /have no assays/.test(i.message)), bare = out.find((i) => /no Specific gravity interval overlapping/.test(i.message));
  for (const m of [noLitho, noAssay]) { assert.ok(m); for (let k = 31; k <= 50; k++) assert.ok(m.message.includes(id(k)), `${id(k)} named`); assert.doesNotMatch(m.message, /…/); }
  assert.ok(bare);
  // #5567 — past 20 the message counts the rest; the CSV row, which #5205 is about, still names them all
  const [row] = qcIssueRows([{ severity: "info", ...bare }]);
  for (let k = 1; k <= 30; k++) assert.ok(row.message.includes(`${id(k)} 2`), `${id(k)} named with its count`);
  assert.doesNotMatch(row.message, /…/);
});

test("#5205 every element mostly below detection is named", () => {
  const els = ["Ag", "As", "Bi", "Cd", "Co", "Hg", "Mo", "Sb", "Se", "Te"].map((symbol) => ({ symbol, unit: "ppm" }));
  const assays = Array.from({ length: 10 }, (_, k) => ({ hole_id: id(1), from: k, to: k + 1, values: Object.fromEntries(els.map((e) => [e.symbol, 0.5])), qualifiers: Object.fromEntries(els.map((e) => [e.symbol, "<"])) }));
  const [m] = belowDetectionInfos(assays, els);
  for (const e of els) assert.ok(m.message.includes(`${e.symbol} 100%`), e.symbol);
  assert.doesNotMatch(m.message, /…/);
});

test("#5205 Data QC's own lists: survey ids with no collar, assumed stations, collars above or below the terrain, a custom layer's ids with no collar", () => {
  const collars = collarsOf(16).map((c, k) => ({ ...c, z: 150 + (k < 8 ? -5 : 5) }));
  const survey = [...collars.map((c) => ({ hole_id: c.hole_id, depth: 0, azimuth: 0, dip: -90, Surv_Type: "Assumed" })), ...Array.from({ length: 12 }, (_, k) => ({ hole_id: `TP-${k}`, depth: 0, azimuth: 0, dip: -90 }))];
  const N = 21, el = new Float32Array(N * N).fill(150);
  const terrain = { bbox: [499000, 6099000, 502000, 6102000], gridW: N, gridH: N, elevations: el, noDataMask: null, name: "Synthetic terrain" };
  const custom = { id: "c1", name: "Log", rows: Array.from({ length: 9 }, (_, k) => ({ hole_id: `X-${k}`, depth: 1, value: "a" })) };
  const qc = runDataQC({ project: {}, collars, survey, terrain, layers: {}, boundaries: [], assays: [], customLayers: [custom] });
  const find = (re) => qc.issues.find((i) => re.test(i.message));
  const noCollar = find(/survey hole ids have no matching collar/);
  for (let k = 0; k < 12; k++) assert.ok(noCollar.message.includes(`TP-${k}`), `TP-${k}`);
  const assumed = find(/only assumed survey stations/);
  for (const c of collars) assert.ok(assumed.message.includes(c.hole_id), c.hole_id);
  const terr = find(/compared with the terrain/);
  for (const c of collars) assert.ok(terr.message.includes(`${c.hole_id} (5.0 m)`), c.hole_id);
  const layer = find(/hole id\(s\) have no collar:/);
  for (let k = 0; k < 9; k++) assert.ok(layer.message.includes(`X-${k}`), `X-${k}`);
  for (const m of [noCollar, assumed, terr, layer]) assert.doesNotMatch(m.message, /…/);
});

test("#5205 the app: a row's message opens in full under its list on a click; the rows stay fixed-height and windowed", () => {
  const src = read("../src/components/DataQCModal.jsx");
  assert.match(src, /lines = Math\.max\(1, Math\.min\(5, Math\.ceil\(longest \/ perLine\)\)\), rowH = /);
  assert.match(src, /useVirtualRows\(issues\.length, rowH\)/);
  assert.match(src, /height: rowH, boxSizing: "border-box"/);
  assert.match(src, /aria-expanded=\{full === issue\}/);
  assert.match(src, /onClick=\{\(\) => setFull\(full === issue \? null : issue\)\}/);
  assert.match(src, /\{full && <div [^>]*role="note"[^>]*>\{full\.message\}<\/div>\}/);
  assert.match(src, /useEffect\(\(\) => setFull\(null\), \[issues\]\)/);
});
