// TASKS.csv #6077, #6078, #6079, #6093 (Matt, 2026-12-30: "Build as drawn") — the project report says first what an estimate rests on, where a planned hole's elevation came from, and what the Evidence
// overlay knew of its place; what was not recorded is said, never guessed. Made-up models and ids only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { build } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = mkTemp(path.join(tmpdir(), "report6077-"));
await build({ stdin: { resolveDir: root, loader: "jsx", contents: `
  export * as M from "./src/lib/projectReportModels.js"; export * as T from "./src/lib/projectReportText.js"; export * as P from "./src/lib/reportPlace.js"; export { useDictionary } from "./src/lib/i18n.js";
  export { farShares, farShare, farRecord } from "./src/lib/estimateVolumes.js"; export { originOf } from "./src/lib/evidenceDepth.js"; export { padsFromCollars, padZSource } from "./src/lib/drillPlanner/program.js"; export { drilledRecord, meanRecord } from "./src/lib/estimateSet.js";
  export { textLines } from "./src/lib/creditLine.js"; export { installEpsgRegistry } from "./src/lib/crsDefs.js"; export { originText } from "./src/components/PlannedHoleWhy.jsx";
  import React from "react"; import { renderToStaticMarkup } from "react-dom/server"; import ReportTab from "./src/components/ProjectReportModels.jsx";
  export const tab = (p) => renderToStaticMarkup(<ReportTab {...p} />);` },
  bundle: true, format: "esm", platform: "node", outfile: path.join(dir, "b.mjs"), jsx: "automatic", loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".woff2": "dataurl" }, logLevel: "error", define: { "import.meta.env": "{}" }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
const { M, T, P, useDictionary, farShares, farShare, farRecord, originOf, padsFromCollars, padZSource, drilledRecord, meanRecord, installEpsgRegistry, textLines, originText, tab } = await import(pathToFileURL(path.join(dir, "b.mjs")).href);
const clean = (s) => String(s).replace(/\u00a0/g, " ");

const DAY = "2026-12-20T12:00:00.000Z";
const cells = (between, beyond, oneSided = 0) => [...Array(between).fill({ support: "interpolated" }), ...Array(oneSided).fill({ support: "interpolated", oneSided: true }), ...Array(beyond).fill({ support: "extrapolated" })];
const estimate = (params = {}, c = cells(40, 50, 10)) => ({ id: "v1", name: "Au estimate", source: "estimate-idw2", cells: c, params: { element: "Au", unit: "ppm", assayStamp: "9:aa", method: "idw2", generatedAt: DAY, capValue: 5, capAudit: { pctMetalRemoved: 31 },
  estimateCheck: { departPct: -12.34 }, drilledBlocks: { holes: 20, holesWithNone: 3 }, farShare: { share: 0.82, spacingM: 95.9 }, ...params } });
const model = (v, stamp = "9:aa") => M.reportModels({ generatedSurfaces: [], voxelModels: [v], stamp }).models[0];
const facts = (m) => T.factLines(m).map((l) => [l.id, l.value && clean(l.value), l.warn]);

test("an estimate's facts, each from its own record, with the ones that need care marked and the strongest first", () => {
  const m = model(estimate());
  assert.deepEqual(facts(m), [["between", "40 of 100", true], ["mean", "−12.3 %", true], ["far", "82 % over 95.9 m", true], ["empty", "3 of 20", true], ["cap", "31 %", true]], "a one-sided block is not between holes");
  assert.deepEqual(m.warnings, ["between", "mean", "far", "empty", "cap"]); assert.equal(clean(T.warningTexts(m)[0]), "Blocks between holes: 40 of 100");
  const calm = model(estimate({ estimateCheck: { departPct: 9.9 }, drilledBlocks: { holes: 20, holesWithNone: 0 }, farShare: { share: 0.49, spacingM: 50 }, capAudit: { pctMetalRemoved: 9.9 } }, cells(50, 50)));
  assert.deepEqual(calm.warnings, [], "just inside every limit"); assert.equal(clean(facts(calm)[1][1]), "+9.9 %");
});

test("what was not recorded is said, not guessed: an older model, a cap whose metal was not kept, blocks without a class; no cap is no gap in the record", () => {
  const old = model(estimate({ estimateCheck: undefined, drilledBlocks: undefined, farShare: undefined, capAudit: undefined }, [{}, { support: "interpolated" }]));
  assert.deepEqual(facts(old).map(([, v]) => v), [null, null, null, null, null]); assert.deepEqual(old.warnings, []);
  assert.equal(facts(model(estimate({ capValue: null, capAudit: undefined })))[4][1], "No cap");
  const row = T.reportTables({ models: [old], holes: [] }).find((t) => t.part === "estimates").rows[0]; assert.deepEqual(row.slice(1, 6), Array(5).fill("Not recorded")); assert.equal(row[9], "Not recorded");
  const html = tab({ tab: "models", facts: { models: [old], ctx: { holes: [] } } }); assert.match(html, /Not recorded: blocks between holes, mean against nearest neighbour, blocks far from samples, holes with no block along them, metal the cap takes\./);
});

test("the other elements of a set saved before #6077 kept the first one's checks: not shown as theirs", () => {
  const ag = (more) => model(estimate({ element: "Ag", set: { primary: "Au", elements: ["Au", "Ag"] }, ...more })), of = (m) => Object.fromEntries(facts(m).map(([k, v]) => [k, v]));
  assert.deepEqual([of(ag({ farShare: undefined })).mean, of(ag({ farShare: undefined })).empty], [null, null]); assert.deepEqual([of(ag({ ownChecks: true })).mean, of(ag({ ownChecks: true })).empty], ["−12.3 %", "3 of 20"]);
  assert.equal(of(model(estimate({ set: { primary: "Au", elements: ["Au", "Ag"] } }))).empty, "3 of 20", "the first element's are its own");
  const src = readFileSync(path.join(root, "src/components/GradeEstimationModal.jsx"), "utf8"); assert.match(src, /estimateCheck: meanRecord\(mCheck\)/); assert.match(src, /drilledBlocks: mPierced/); assert.match(src, /farRecord\(shares\?\.all, spacingM\)/);
  assert.deepEqual(drilledRecord({ blocks: 5, estimated: 4, holes: 3, holesEmpty: ["a"] }), { blocks: 5, estimated: 4, holes: 3, holesWithNone: 1 });
  assert.deepEqual(meanRecord({ estimate: { mean: 1.23456, n: 9 }, nn: { mean: 1.1 }, departPct: 12.234 }), { estimateMean: 1.235, nearestNeighbourMean: 1.1, departPct: 12.2, blocks: 9 }); assert.equal(meanRecord(null), null);
});

test("the share far from samples that is kept is of ALL blocks, whatever the cut-off the run's window counts from", () => {
  const block = (x, value) => ({ x, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value }), blocks = [block(0, 5), block(10, 5), block(200, 5), block(300, 0.1), block(400, 0.1), block(500, 0.1)], samples = [{ x: 0, y: 0, z: 0 }];
  const s = farShares(blocks, samples, 50, 1);
  assert.ok(Math.abs(s.all - 4 / 6) < 1e-9, String(s.all)); assert.ok(Math.abs(s.above - 1 / 3) < 1e-9, String(s.above)); assert.equal(farShare(blocks, samples, 50, 1), s.above);
  assert.deepEqual(farRecord(s.all, 50.12345), { farShare: { share: 0.6667, spacingM: 50.12 } }); assert.deepEqual(farRecord(undefined, 50), {}); assert.equal(farShares(blocks, samples, 0), null);
});

test("the date of a model and whether its assays are still those; one without a stamp of its assays says so, one made from logs has its date only", () => {
  const of = (v, stamp) => clean(T.madeText(model(v, stamp)));
  assert.equal(of(estimate()), "Dec 20, 2026; current"); assert.equal(of(estimate(), "8:bb"), "Dec 20, 2026; assays changed"); assert.equal(of(estimate({ assayStamp: undefined })), "Dec 20, 2026; state not recorded"); assert.equal(of(estimate({ generatedAt: undefined })), "Not recorded; current");
  const halo = M.reportModels({ generatedSurfaces: [{ id: "e", name: "SCH", params: { tool: "alteration halo (indicator envelope)", target: "SCH", generatedAt: DAY } }], voxelModels: [], stamp: "9:aa" }).models[0]; assert.equal(clean(T.madeText(halo)), "Dec 20, 2026");
});

test("inversions are counted, not listed; the limit on a page is no warning", () => {
  assert.equal(M.inversionCount([{ source: "simpeg" }, { source: "ubc" }, { source: "res3dinv" }, { source: "kriging-variance" }, { source: "csv" }, null]), 3);
  assert.equal(T.limitText({ limit: { id: "cap", pct: 31 } }), "");
});

test("where a collar's elevation came from, for every way the app writes it", () => {
  const cases = { typed: "Typed", "solved at the typed elevation": "Typed", "collar DH-01": "Collar DH-01", "collar DH-01 (+2)": "Collar DH-01 (+2)", "the terrain under the hole": "Terrain", "the terrain at the typed E / N": "Terrain",
    "the ground interpolated between the nearest collars (no terrain; nearest collar 71 m away, 12 collars)": "Between collars, nearest 71 m away", "picked on the view (terrain)": "Picked", "imported from holes.csv": "From holes.csv",
    "survey GPS (as written in holes.csv)": "survey GPS", "the terrain under the hole (Elev blank in holes.csv)": "Terrain", "typed (the pattern's start Elev)": "Typed" };
  for (const [z, said] of Object.entries(cases)) assert.equal(P.elevFrom({ zSource: z }).replace(/[\u2066-\u2069]/g, ""), said, z);
  assert.equal(P.elevFrom({}), "Not recorded");
  // the words themselves come from these files: a new one has to be read here too
  const src = ["lib/collarFill.js", "components/PlannedHoleParts.jsx", "components/PlannedHolePattern.jsx", "lib/plannedImport.js"].map((f) => readFileSync(path.join(root, "src", f), "utf8")).join("\n");
  for (const w of ["typed", "the terrain", "the ground interpolated", "imported from", "as written in", "Elev blank in"]) assert.ok(src.includes(w), w);
});

test("a drill program's hole from a drilled pad says the pad's collar; a new pad keeps its own words", () => {
  const pads = padsFromCollars([{ hole_id: "DH-01", x: 0, y: 0, z: 300 }, { hole_id: "DH-02", x: 3, y: 0, z: 300 }, { hole_id: "DH-09", x: 500, y: 0, z: 310 }]);
  assert.deepEqual(pads.map(padZSource).sort(), ["collar DH-01 (+1)", "collar DH-09"]); assert.equal(padZSource({ isNew: true, zSource: "typed" }), "typed"); assert.equal(padZSource({ isNew: true }), null);
  for (const f of ["components/DrillProgramSection.jsx", "lib/drillPlanner/mcpPlanner.js"]) assert.match(readFileSync(path.join(root, "src", f), "utf8"), /padZSource\(/, f);
});

test("the coordinate system and units are said once; with none set it is a local grid, never the placeholder", () => {
  const of = (p, c = []) => P.coordsText(p, c).replace(/[\u2066-\u2069]/g, "");
  assert.match(of({ crsSet: true, epsg: 3156 }), /EPSG:3156\), metres$/); assert.equal(of({ crsSet: false, epsg: 3156 }), "Local grid (no coordinate system set), metres"); assert.equal(of({ crsSet: false, epsg: 3156, localGrid: { name: "Mine 1" } }), "Local grid Mine 1 (no coordinate system set), metres");
  assert.match(of({ epsg: 26910 }), /EPSG:26910/, "a project saved before the flag had chosen its own"); installEpsgRegistry(JSON.parse(readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8"))); assert.match(of({ crsSet: true, epsg: 2285 }), /EPSG:2285\), feet; elevations in metres$/);
});

test("the overlay's place: ties are read first, the evidences that agree and the area scored are said; an older hole says that they were not recorded", () => {
  const o = originOf({ name: "Au", element: "Au" }, { number: 2, count: 14, score: 1, backs: 3, of: 4, tied: [1, 3, 4], scoredShare: 0.0612, drilledM: 50 }), n = P.holeNotes({ origin: o });
  assert.deepEqual(n.warn, ["Same score as place 1, 3, 4"]); assert.deepEqual(n.facts, ["evidences: 3 of 4", "6.1 % of the area scored, within 50 m of holes"]);
  assert.deepEqual(P.holeNotes({ origin: { ...o, tied: [3, 4, 5] } }).warn, ["Same score as place 3–5"]); assert.deepEqual(P.holeNotes({ origin: { ...o, tied: [] } }).warn, []);
  assert.deepEqual(P.holeNotes({ origin: originOf({}, { number: 1, count: 2, score: 1, backs: 1, of: 1 }) }).facts, ["evidences: 1", "ties: not recorded"]); assert.deepEqual(P.holeNotes({ origin: { kind: "hand" } }), { warn: [], facts: [] });
});

test("the hole card: collar, elevation and target; what needs care stands at the top, once", () => {
  const origin = originOf({ modelId: "gone", name: "Au estimate" }, { number: 2, count: 14, score: 1, backs: 1, of: 1, tied: [1], scoredShare: 0.5 }), h = { id: "h", name: "PLAN-1", x: 100.5, y: 200, z: 310, azimuth: 1, dip: -60, length: 50, zSource: "typed", target: { x: 90, y: 210, z: 250 }, origin };
  const ctx = { holes: [h], models: [], stamp: "9:aa" }, state = originText(h, ctx).states[0].replace(/[.]$/, ""), html = tab({ tab: "planned", facts: { project: { crsSet: false }, collars: [], models: [], ctx } });
  assert.equal(html.split(state).length, 2, "said once"); assert.ok(html.indexOf(state) < html.indexOf("Same score as place 1") && html.indexOf("Same score as place 1") < html.indexOf("Evidence overlay"));
  assert.match(html, /100\.5 E, 200\.0 N, 310\.0 m/); assert.match(html, /90\.0 E, 210\.0 N, 250\.0 m/); assert.match(html, />Typed</); assert.match(html, /Local grid \(no coordinate system set\), metres\./);
  assert.match(tab({ tab: "planned", facts: { project: {}, collars: [], models: [], ctx: { ...ctx, holes: [{ ...h, target: undefined }] } } }), />No target</);
});

test("the CSV: each figure of an estimate on its line, with an empty result where it was not recorded, and a hole's elevation source, target and place", () => {
  const h = { id: "h", name: "PLAN-1", x: 1, y: 2, z: 3, azimuth: 1, dip: -60, length: 50, zSource: "the terrain under the hole", target: { x: 9, y: 8, z: 7 }, pastTargetM: 30, origin: originOf({ name: "Au" }, { number: 2, count: 14, score: 1, backs: 1, of: 2, tied: [1, 3], scoredShare: 0.0612, drilledM: 50 }) };
  const rows = T.reportCsvRows({ models: [model(estimate({ drilledBlocks: undefined }))], holes: [{ hole: h, origin: h.origin, kind: "overlay", states: [], text: originText(h, { models: [] }) }] }), of = (c) => rows.find((r) => r[1] === c)?.slice(2);
  assert.deepEqual(of("Blocks between holes"), [40, "blocks", "100 blocks"]); assert.deepEqual(of("Blocks beyond the holes"), [60, "blocks", "100 blocks"]); assert.deepEqual(of("Blocks over 95.9 m from samples"), [82, "%", "all blocks, by volume"]);
  assert.deepEqual(of("Mean against nearest neighbour"), [-12.34, "%", ""]); assert.deepEqual(of("Holes with no block along them"), ["", "holes", "not recorded"]); assert.deepEqual(of("Metal the cap takes"), [31, "%", ""]);
  assert.equal(T.reportCsvRows({ models: [model(estimate({ capAudit: { pctMetalRemoved: 13.778038441682515 } }))], holes: [] }).find((r) => r[1] === "Metal the cap takes")[2], 13.8, "one decimal, as the other checks");
  const head = rows.find((r) => r[0] === "hole_id"), row = rows.find((r) => r[0] === "PLAN-1"); assert.equal(head.length, row.length); const at = (c) => row[head.indexOf(c)];
  assert.deepEqual(["z_source", "target_x", "target_y", "target_z", "past_target_m", "tied_with_places", "evidences_backing", "area_scored_pct", "scored_within_m_of_holes"].map(at), ["the terrain under the hole", 9, 8, 7, 30, "1 3", "1 of 2", 6.12, 50]);
});

test("a no-break space keeps a number and its unit on one line, as on the page", () => {
  const w = (s) => 10 * s.length; assert.equal(textLines("aaa 82 %", 60, 1, w), 2); assert.equal(textLines("aa 82\u00a0% bbbb", 60, 1, w), 3, "82 % goes to the next line whole"); assert.equal(textLines("aa 82 % bbbb", 60, 1, w), 2); assert.equal(textLines("1\u202f234\u202f567", 60, 1, w), 1);
});

test("the report's tables in five languages: a whole phrase in every cell, none left in English", () => {
  const h = { id: "h", name: "PLAN-1", x: 1, y: 2, z: 3, azimuth: 1, dip: -60, length: 50, zSource: "typed", origin: originOf({}, { number: 2, count: 14, score: 1, backs: 1, of: 2, tied: [1, 3], scoredShare: 0.06, drilledM: 50 }) };
  const cellsIn = (code) => { try { useDictionary(code, code === "en" ? null : JSON.parse(readFileSync(path.join(root, `src/locales/${code}.json`), "utf8"))); return T.reportTables({ models: [model(estimate({ farShare: undefined }))], holes: [{ hole: h, kind: "overlay", text: originText(h, { models: [] }) }], project: { crsSet: false } }).flatMap((t) => [t.title, ...t.columns, ...t.rows.flat()]).map(clean); } finally { useDictionary("en", null); } };
  const en = cellsIn("en"); for (const code of ["es", "pt", "fr", "ar"]) { const l = cellsIn(code); assert.equal(l.length, en.length); for (const s of ["Read first", "Made on", "Elevation from", "Not recorded", "Typed", "Block estimates", "No target"]) assert.ok(!l.includes(s), `${code}: ${s}`); assert.doesNotMatch(l.join(" "), /\{\w+\}/, code); }
});
