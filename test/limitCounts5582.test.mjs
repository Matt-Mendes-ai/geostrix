// TASKS.csv #5582 (Codex Predictive review, ML04) — a geoML grade run and a block estimate say how many results lie beyond the lab's limits, and keep the
// counts in the model's record: '<' results go in at half the limit and '>' at the limit, as plain grades, and nothing said so. Made-up results.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { limitCounts, limitText, limitParams } from "../src/lib/limitCounts.js";
import { applyFloorModes, floorElements } from "../src/lib/floorShare.js";
import { blockModelParamLines } from "../src/lib/blockModelExport.js";
import { provenanceLines } from "../src/lib/meshExport.js";
import { MEMBER_OWN_KEYS } from "../src/lib/estimateSet.js";
import { parseAssayValue, assayQualifier } from "../src/lib/geochem.js";

const row = (from, raw, extra = {}) => { const q = assayQualifier(raw); return { hole_id: "DH-23-001", from, to: from + 2, values: { Au: parseAssayValue(raw) }, ...(q ? { qualifiers: { Au: q } } : {}), ...extra }; };
const rows = [row(0, "<0.01"), row(2, "<0.01"), row(4, ">10"), row(6, "1.2"), row(8, "0.4")], U = { Au: "ppm" };

test("the results are read as before, and each kind counted once", () => {
  assert.deepEqual(rows.map((r) => r.values.Au), [0.005, 0.005, 10, 1.2, 0.4]);
  assert.deepEqual(limitCounts(rows, "Au", "ppm", U), { below: 2, above: 1, of: 5 });
  assert.deepEqual(limitCounts([...rows, { ...rows[0] }, { ...rows[2], to: 4 }, { ...rows[3], from: 20, to: 22, values: { Au: -1 } }], "Au", "ppm", U), { below: 2, above: 1, of: 5 }); // a duplicate, an empty interval, a lab code
  assert.deepEqual(limitCounts([{ hole_id: "S", from: 0, to: 1, values: { Au: 0.005 }, bdl: ["Au"] }], "Au", "ppm", U), { below: 1, above: 0, of: 1 });
  assert.deepEqual(limitCounts([], "Au", "ppm", U), { below: 0, above: 0, of: 0 });
});

test("the line names what there is, and only that", () => {
  assert.equal(limitText({ below: 2, above: 1 }), "Below the lab's limit, used at half: 2. Above the limit, used at it: 1.");
  assert.equal(limitText({ below: 0, above: 1 }), "Above the limit, used at it: 1.");
  assert.equal(limitText({ below: 0, above: 0 }), "");
  assert.equal(limitText({ below: 2, above: 0, belowSet: 2, setTo: "0 ppm" }), ""); // its own box says so
});

test("the '<' results left out or set to a value are not said to be at half the limit", () => {
  const many = Array.from({ length: 8 }, (_, i) => row(i * 2, i < 4 ? "<0.01" : "1.5")), found = floorElements(many, ["Au"], U);
  assert.equal(found[0].kind, "flagged");
  assert.equal(limitCounts(applyFloorModes(many, found, { Au: { mode: "out" } }), "Au", "ppm", U).below, 0);
  const set = limitCounts(applyFloorModes(many, found, { Au: { mode: "set", value: "0.001" } }), "Au", "ppm", U, 0.001);
  assert.deepEqual(set, { below: 4, above: 0, of: 8, belowSet: 4, setTo: "0.001 ppm" });
  assert.equal(limitText(set), ""); assert.equal(limitParams(set).resultsBelowLimitUsedAt, "0.001 ppm, as set in the dialog (4 of them)");
  // a refused value (negative) changes nothing: still half the limit
  const no = limitCounts(applyFloorModes(many, found, { Au: { mode: "set", value: "-1" } }), "Au", "ppm", U, -1);
  assert.equal(limitParams(no).resultsBelowLimitUsedAt, "half the lab's limit"); assert.match(limitText(no), /used at half: 4\.$/);
  // a file with its own unflagged floor beside '<' results at another limit: only the ones on the floor are set
  assert.equal(limitParams({ below: 5, above: 0, belowSet: 2, setTo: "0 ppm" }).resultsBelowLimitUsedAt, "half the lab's limit; 0 ppm, as set in the dialog (2 of them)");
});

test("the counts are in the record after a save and load, and in the exports of blocks and shells", () => {
  const params = JSON.parse(JSON.stringify({ tool: "geoML grade model", element: "Au", unit: "ppm", ...limitParams(limitCounts(rows, "Au", "ppm", U)) }));
  assert.equal(params.resultsBelowLimit, 2); assert.equal(params.resultsAboveLimit, 1);
  const csv = blockModelParamLines({ name: "m", source: "geoml", cells: [{ x: 0, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: 1 }], params }).join("\n");
  assert.match(csv, /resultsBelowLimit: 2\n/); assert.match(csv, /resultsBelowLimitUsedAt: half the lab's limit/);
  assert.match(csv, /resultsAboveLimit: 1\n/); assert.match(csv, /resultsAboveLimitUsedAt: the lab's limit/);
  const mesh = provenanceLines("shell", { ...params, tool: "geoML grade shell", cutoff: 1 }).join("\n");
  assert.match(mesh, /resultsBelowLimit = 2/); assert.match(mesh, /resultsAboveLimit = 1/);
  assert.deepEqual(limitParams({ below: 0, above: 0 }), { resultsBelowLimit: 0, resultsAboveLimit: 0 });
});

test("both tools say it before the run and record it; a set's member keeps its own counts", () => {
  const read = (p) => fs.readFileSync(new URL(`../src/components/${p}`, import.meta.url), "utf8"), G = read("GradeEstimationModal.jsx"), P = read("PredictivePanel.jsx");
  // #5779 — a number in view, its words in the tooltip: with the element's below-detection share, or on its own when it has none; in full under Fine-tune
  const chips = G.slice(G.indexOf("const numbers = "), G.indexOf("// what can be taken in one click"));
  assert.match(chips, /title=\{\[floorNote\(f\), limitLines\.find\(/); assert.match(chips, /limitLines\.filter\(\(\[el\]\) => !floorsFound\.some\([^\n]*value=\{\(limits\.get\(el\)\.below \+ limits\.get\(el\)\.above\)/);
  assert.match(G, /limitLines\.map\(\(\[el, text\]\) => <div key=\{el\} data-lab-limits=""/);
  assert.match(G, /\.\.\.limitRecord\(symbol\)/); assert.match(G, /\.\.\.limitRecord\(el\)/);
  assert.match(P, /gradePlan\?\.limits && /); assert.match(P, /\.\.\.limitParams\(limitCounts\(regular, element/);
  for (const k of Object.keys(limitParams({ below: 1, above: 1 }))) assert.ok(MEMBER_OWN_KEYS.includes(k), k);
});
