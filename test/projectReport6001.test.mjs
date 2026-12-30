// TASKS.csv #6001 (Matt, 2026-12-29: "as drawn") — the project report's Models and Planned holes: where a hole came from and its reason, what happened since to its model, each model's own checks,
// the match with the logs kept with a stack, the CSV and the Layout page with cells that wrap. Made-up models and ids only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { build } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = mkTemp(path.join(tmpdir(), "report6001-"));
await build({ stdin: { resolveDir: root, loader: "jsx", contents: `
  export * as O from "./src/lib/plannedOrigin.js"; export * as M from "./src/lib/projectReportModels.js"; export * as T from "./src/lib/projectReportText.js"; export * as S from "./src/lib/reportSheet.js";
  export * as W from "./src/components/PlannedHoleWhy.jsx"; export { withLogsMatch } from "./src/lib/modelCheck.js"; export { wrappedTable } from "./src/lib/collarTable.js"; export { useDictionary } from "./src/lib/i18n.js";
  export { sheetSources } from "./src/lib/layoutSheets.js"; export { rigRows, rigKML, rigGPX } from "./src/lib/rigExport.js"; export { plannedHolesFromRows } from "./src/lib/plannedImport.js"; export { planGeometryKey } from "./src/lib/plannedHoleChecks.js";
  import React from "react"; import { renderToStaticMarkup } from "react-dom/server"; import ReportTab from "./src/components/ProjectReportModels.jsx";
  export const tab = (p) => renderToStaticMarkup(<ReportTab {...p} />);` },
  bundle: true, format: "esm", platform: "node", outfile: path.join(dir, "b.mjs"), jsx: "automatic", loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".woff2": "dataurl" }, logLevel: "error", define: { "import.meta.env": "{}" }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
const { O, M, T, S, W, withLogsMatch, wrappedTable, useDictionary, sheetSources, rigRows, rigKML, rigGPX, plannedHolesFromRows, planGeometryKey, tab } = await import(pathToFileURL(path.join(dir, "b.mjs")).href);

const DAY = "2026-12-28T10:00:00.000Z", LATER = "2026-12-29T10:00:00.000Z";
const shell = (more = {}, params = {}) => ({ id: "s1", name: "Au > 1 g/t shell", type: "mineralization_envelope", color: 0xc7cbd0, params: { tool: "numeric grade shell", assayStamp: "9:aa", element: "Au", unit: "ppm", cutoff: 1, method: "idw2", cellSizeM: 20, composited: true, compositeLengthM: 2, capValue: 4.76, samplePoints: 6451,
  compositesInShell: { above: 285, inside: 156 }, surfaceSupportCounts: { interpolated: 144, extrapolated: 6, unsupported: 0 }, alongHoles: { oneHoleVolumeShare: 0.216 }, reachLimit: { fromCompositesAtCutoffM: 30 }, meanGradeInShell: 1.66, generatedAt: DAY, ...params }, ...more });
const envelope = { id: "e1", name: "Envelope: SCH", type: "alteration_envelope", params: { tool: "alteration halo (indicator envelope)", target: "SCH", sourceLayer: "Lithology", method: "idw2", cellSizeM: 17.0859375, reachLimitM: 21, samplesInside: { inside: 3894, of: 5258 }, volumeM3: 2700000, generatedAt: DAY } };
const estimate = (params = {}) => ({ id: "v1", name: "Au estimate", source: "estimate-idw2", params: { tool: "Grade estimation", assayStamp: "9:aa", element: "Au", unit: "ppm", method: "idw2", cellSizeM: 10, searchRadiusM: 60, composited: true, compositeLengthM: 2, capValue: 4.76, samplePoints: 6451, capAudit: { pctMetalRemoved: 30.58 },
  holeOutCheck: { holesScored: 40, holes: 62, compositesScored: 1184, composites: 6451, rmse: 0.6154, averageRmse: 0.6548 }, generatedAt: DAY, ...params } });
const hole = (more = {}) => ({ id: "h1", name: "PLAN-1", x: 458091.5, y: 6562892.2, z: 310, azimuth: 271, dip: -60, length: 68, ...more });
const said = (h, ctx = {}) => { const o = O.originOfHole(h, ctx.programs); return { hole: h, origin: o, kind: o?.kind, states: O.originStates(h, o, ctx.models, ctx.stamp), text: W.originText(h, ctx) }; };

test("a gap's origin is kept on the hole in the shape agreed, and read back in words", () => {
  const o = O.undrilledOrigin(shell(), { number: 3, count: 8, distance: 10, date: LATER });
  assert.deepEqual(o, { kind: "undrilled", modelId: "s1", name: "Au > 1 g/t shell", element: "Au", cutoff: 1, unit: "ppm", number: 3, count: 8, distance: 10, modelDate: DAY, date: LATER });
  const t = W.originText(hole({ origin: o }), { models: [shell()], stamp: "9:aa" });
  assert.deepEqual([t.line, t.sub, t.states], ["Gap 3 of 8 in “Au > 1 g/t shell”", ["Over 10 m from any hole"], []]);
});

test("the origin follows the target only while it is that target; a typed or picked hole is 'Placed by hand' and an older one 'Origin not kept'", () => {
  const h = { x: "100.5", y: "200", z: "" };
  assert.equal(O.sameTarget({ x: "100.5", y: "200", z: "50" }, h), true, "a place with no elevation: typing it changes nothing");
  assert.equal(O.sameTarget({ x: "101", y: "200", z: "" }, h), false); assert.equal(O.sameTarget({ x: "100.5", y: "200", z: "51" }, { ...h, z: "50" }), false); assert.equal(O.sameTarget({ x: "1", y: "1", z: "1" }, null), false);
  assert.equal(W.originText(hole({ origin: O.handOrigin() })).line, "Placed by hand"); assert.equal(W.originText(hole()).line, "Origin not kept"); assert.equal(W.originText(hole({ origin: O.fileOrigin("holes.csv") })).line, "From holes.csv");
  assert.equal(W.originText(hole({ parentId: "p", kickoffMd: 120 }), { holes: [{ id: "p", name: "DH-01" }] }).line, "Kick-off 120 m on DH-01");
});

test("the Evidence overlay's origin (side 4's shape) is read: a removed block model is said, drill data is no model and never called gone", () => {
  const o = { kind: "overlay", modelId: "grade:Au", name: "Au grade", element: "Au", unit: "g/t", number: 2, count: 14, date: "2026-12-29", score: 0.8, backed: "4 of 4" }, h = hole({ origin: o });
  const t = W.originText(h, { models: [shell()] }); assert.deepEqual([t.line, t.sub, t.states], ["Evidence overlay, place 2 of 14", ["“Au grade”"], []]);
  for (const k of ["pxrf:Au", "num:custom:7:TSA", 'num@{"l":"lithology"}', 'numcw:{"id":"7"}']) assert.deepEqual(W.originText(hole({ origin: { ...o, modelId: k } }), { models: [] }).states, [], k);
  const m = hole({ origin: { ...o, modelId: "v1", name: "Au estimate", modelDate: DAY } }), states = (models) => W.originText(m, { models, stamp: "9:aa" }).states;
  assert.deepEqual([states([estimate()]), states([]), states([estimate({ generatedAt: LATER })])], [[], ["That model is no longer in the project."], ["That model was run again since: check the hole."]]);
  assert.deepEqual(W.originText(hole({ origin: { kind: "overlay", number: 1, count: 1 } })).sub, [], "every field is optional");
});

test("what happened since: removed, run again, edited by hand, assays changed, hole moved", () => {
  const o = O.undrilledOrigin(shell(), { number: 1, count: 2, distance: 10, date: LATER }), h = hole({ origin: o }), at = (models, stamp = "9:aa") => W.originText(h, { models, stamp }).states;
  assert.deepEqual(at([]), ["That shell is no longer in the project."]);
  assert.deepEqual(at([shell(), shell({ id: "s2", supersedes: "s1" })]), ["That shell was run again since: check the hole."]);
  assert.deepEqual(at([shell({}, { generatedAt: "2026-12-30T00:00:00Z" })]), ["That shell was run again since: check the hole."]);
  assert.deepEqual(at([shell({}, { lastManualEditAt: "2026-12-30T00:00:00Z" })]), ["That shell was run again since: check the hole."]); assert.deepEqual(at([shell({}, { lastManualEditAt: DAY })]), [], "edited before the hole: that is the shell it was planned on");
  assert.deepEqual(at([shell()], "10:bb"), ["Assays changed since."]);
  const p = O.programOrigin({ model: estimate(), element: "Au", unit: "ppm", cutoff: 0.09, number: 1, count: 2 }, LATER);
  assert.deepEqual(W.originText(hole({ origin: p }), { models: [], stamp: "9:aa" }).states, ["That model is no longer in the project."]);
  assert.deepEqual(W.originText(hole({ origin: O.handOrigin(), prediction: { geometry: "another place" } })).states, ["Hole moved since."]);
});

test("a drill program's hole says its place, its cut-off and its count; one planned before origins were kept finds its place in the program", () => {
  const prediction = { source: "Au estimate", element: "Au", unit: "ppm", rules: { cutoff: 0.09, minLength: 4 }, realizations: 200, pHit: 1, date: DAY };
  const o = O.programOrigin({ name: "Au estimate", element: "Au", unit: "ppm", cutoff: 0.09, number: 1, count: 2 }, DAY), t = W.originText(hole({ origin: o, prediction }));
  assert.deepEqual([t.line, t.sub], ["Drill program, hole 1 of 2", ["“Au estimate”", "≥ 0.09 g/t over 4 m in 200 of 200 simulations"]]);
  const programs = [{ id: "g", versions: [{ holes: [{ order: 1, plannedId: "h0" }, { order: 2, plannedId: "h1" }] }] }], old = hole({ programId: "g", prediction });
  assert.equal(W.originText(old, { programs }).line, "Drill program, hole 2 of 2"); assert.equal(W.originText(hole({ programId: "gone" }), { programs }).line, "Drill program");
});

test("each model's own checks, its limit, and what was not checked where none was run; no volume, tonnage or mean grade anywhere", () => {
  const { models } = M.reportModels({ generatedSurfaces: [shell(), envelope], voxelModels: [estimate(), { ...estimate({ holeOutCheck: undefined, capAudit: undefined, capValue: null, assayStamp: "1:old" }), id: "v2", name: "Second" }], stamp: "9:aa" });
  assert.deepEqual(models.map((m) => [m.name, T.kindText(m), T.madeFrom(m).join(" · "), T.limitText(m), m.stale]), [
    ["Au > 1 g/t shell", "Grade shell", "Au ≥ 1 g/t · 6,451 composites of 2 m · cap 4.76 g/t · IDW² · cells 20 m", "Kept within 30 m of its composites ≥ 1 g/t", false],
    ["Envelope: SCH", "Rock unit", "Lithology log, code SCH · IDW² · cells 17 m", "Stops 21 m from the logged SCH", false],
    ["Au estimate", "Block model", "6,451 composites of 2 m · cap 4.76 g/t · IDW² · search 60 m · blocks 10 m", "", false],
    ["Second", "Block model", "6,451 composites of 2 m · IDW² · search 60 m · blocks 10 m", "", true]]);
  assert.deepEqual(models.map((m) => T.checkLines(m).map((c) => [c.check, c.result, c.of])), [
    [["Composites ≥ 1 g/t inside it", "156", "285 composites ≥ 1 g/t"], ["Surface with samples on every side", "96 %", "Its surface"], ["Volume that rests on one hole", "22 %", "Its volume"]],
    [["SCH samples inside it", "3,894", "5,258 SCH samples"]],
    [["Hole-out check, typical error", "0.615 g/t", "1,184 of 6,451 composites, 40 of 62 holes"], ["Plain average of the other holes", "0.655 g/t", "The same composites"]],
    [["Hole-out check: not done", "", ""]]]);
  const html = tab({ tab: "models", facts: { models, earlier: 1, inversions: 3, ctx: { holes: [] } } });
  assert.ok(html.indexOf("Not a resource estimate") < html.indexOf("Au &gt; 1 g/t shell"), "said at the top"); assert.match(html, /156 of 285/); assert.match(html, /Earlier runs not listed: 1\./); assert.match(html, /Geophysical inversions not listed: 3\./); assert.match(html, /Assays changed since/); assert.match(html, />Hole-out check: not done</); assert.doesNotMatch(html, />Not checked</);
  const bare = M.reportModels({ generatedSurfaces: [shell({ params: { ...shell().params, gradeShellCheck: undefined } }), { id: "h", name: "Horizon", params: { tool: "explicit surface" } }], voxelModels: [{ id: "g", name: "geoML", source: "geoml", params: {} }], stamp: "9:aa" }).models.map((m) => T.checkLines(m)[0]?.check);
  assert.deepEqual(bare.slice(1), ["Not checked", "Not checked"], "another model has no hole-out check: the general words stay");
  assert.doesNotMatch(html, /1\.66|2,?700,?000|m³|tonnes [^o]/);
});

test("which models: the last run of one run again, one card for a stack and for a vein's walls, a file by its name; no mine design, undrilled zones or by-products", () => {
  const stack = (id, unit, runId, more = {}) => ({ id, name: `Top ${unit}`, type: "stratigraphic_contact", params: { tool: "stratigraphic stack (GemPy)", surface: unit, runId, stack: "k", sourcePoints: 20, contactFit: { typicalMissM: 1.5 }, ...more } });
  const vein = (id, type) => ({ id, name: `QV ${type}`, type, params: { tool: "vein/dyke (midplane + thickness field)", target: "QV", intercepts: 12, contactResidualRmsM: 0.4, midplaneLooRmsM: 2.1, generatedAt: DAY } });
  const g = [shell(), shell({ id: "s2", name: "Again", supersedes: "s1" }), stack("a1", "A", "r1"), stack("b1", "B", "r1"), stack("a2", "A", "r2"), stack("b2", "B", "r2"), vein("w1", "vein_footwall"), vein("w2", "vein_hangingwall"), vein("w3", "vein_solid"),
    { id: "i", name: "Pit survey", params: { tool: "imported solid", sourceFile: "pit.dxf" } }, { id: "p", name: "Pit", params: { tool: "conceptual pit shell (maximum closure, exact)" } }, { id: "u", name: "Gaps", params: { tool: "undrilled zones (#1139)" } }];
  const matched = withLogsMatch(g, "r2", [{ unit: "A", logged: 100.4, matched: 80, called: 90, loggedAs: 80 }, { unit: "B", logged: 50, matched: 30, called: 60, loggedAs: 30 }]);
  assert.equal(matched[2], g[2], "another run's surface is the same object"); assert.deepEqual(matched[4].params.logsMatch, { unit: "A", logged: 100, matched: 80, called: 90, loggedAs: 80 }); assert.equal(withLogsMatch(g, "r2", []), g);
  const { models, earlier } = M.reportModels({ generatedSurfaces: matched, voxelModels: [{ id: "k", name: "KV", source: "kriging-variance" }, { id: "f", name: "Blocks", source: "csv", params: { file: "blocks.csv" } }, { id: "z", name: "Inversion", source: "simpeg", params: {} }] });
  assert.deepEqual([models.map((m) => [m.name, m.names?.length ?? 1]), earlier], [[["Again", 1], ["Top A", 2], ["QV vein_solid", 1], ["Pit survey", 1], ["Blocks", 1]], 2]);
  assert.deepEqual(T.checkLines(models[1]).map((c) => [c.check, c.result, c.of]), [["Logged as A, B", "73 %", "150 m"], ["Modelled as A, B", "73 %", "150 m"], ["Typical miss", "1.5 m", ""]]);
  assert.deepEqual(T.checkLines(models[2]).map((c) => [c.check, c.result]), [["Typical miss", "0.4 m"], ["Typical miss at a point left out", "2.1 m"]]);
  assert.deepEqual([T.checkLines(models[3]), T.madeFrom(models[3]), T.madeFrom(models[4])], [[], ["pit.dxf"], ["blocks.csv"]], "a file: its name only, and not 'Not checked'");
});

test("the line under the page's title: read from the right in Arabic, its full stop at the end of it; no mark in any other language", () => {
  const under = (line) => S.reportPages({ tables: [], line: () => line, format: { size: "a4", orientation: "landscape" }, from: "r", measure: (x, px) => x.length * px * 0.55 })[0]?.elements.find((e) => e.type === "text").text;
  assert.equal(under("Models and planned holes."), "Models and planned holes.");
  useDictionary("ar", {}); const ar = under("النماذج والثقوب المخططة."); useDictionary("en", null);
  assert.equal(ar, "\u2068النماذج والثقوب المخططة.\u2069", "on a page laid out from the left the sentence keeps its own direction");
});

test("the CSV: plain English in any language, one line per check and per hole", () => {
  const { models } = M.reportModels({ generatedSurfaces: [shell()], voxelModels: [estimate()], stamp: "9:aa" }), ctx = { models: [shell()], stamp: "9:aa" };
  const holes = [hole({ origin: O.undrilledOrigin(shell(), { number: 3, count: 8, distance: 10, date: LATER }), reason: "Is it continuous?" }), hole({ id: "h2", name: "PLAN-2", origin: O.handOrigin() })];
  useDictionary("fr", JSON.parse(readFileSync(path.join(root, "src/locales/fr.json"), "utf8")));
  assert.equal(said(holes[1], ctx).text.line, "Placé à la main");
  useDictionary("en", null);
  const rows = T.reportCsvRows({ models, holes: holes.map((h) => said(h, ctx)), earlier: 2, inversions: 1 }).map((r) => r.join(",")), line = (s) => rows.find((r) => r.startsWith(s));
  assert.ok(rows.includes("[MODELS (not a resource estimate)]")); assert.equal(line("Au > 1 g/t shell,Grade"), "Au > 1 g/t shell,Grade shell,Au >= 1 g/t; 6451 composites of 2 m; cap 4.76 g/t; IDW2; cells 20 m,Kept within 30 m of its composites >= 1 g/t,2026-12-28,current");
  assert.equal(line("Au > 1 g/t shell,Composites"), "Au > 1 g/t shell,Composites >= 1 g/t inside it,156,composites,285 composites >= 1 g/t"); assert.equal(line("Au estimate,Hole-out typ"), "Au estimate,Hole-out typical error,0.615,g/t,1184 of 6451 composites, 40 of 62 holes");
  assert.equal(line("PLAN-1"), "PLAN-1,458091.5,6562892.2,310,271,-60,68,Gap 3 of 8 over 10 m from any hole,Au > 1 g/t shell,current,Is it continuous?,,,,,,,,,"); assert.equal(line("PLAN-2"), "PLAN-2,458091.5,6562892.2,310,271,-60,68,Placed by hand,,,,,,,,,,,,"); assert.ok(line("Earlier runs not listed: 2")); assert.ok(line("Geophysical inversions not listed: 1"));
});

const measure = (s, px, bold) => String(s).length * px * (bold ? 0.6 : 0.5); // a plain ruler
test("the Layout page: its tables with the holes' easting, northing and elevation; a long reason wraps and the text keeps its size; a long list goes on on the next page", () => {
  const { models } = M.reportModels({ generatedSurfaces: [shell()], stamp: "9:aa" }), long = "Is the shell continuous between these holes, and does the footwall contact hold at depth where the two older holes stopped short of it? ".repeat(2);
  const ctx = { models: [shell()], stamp: "9:aa" }, one = hole({ origin: O.undrilledOrigin(shell(), { number: 3, count: 8, distance: 10, date: LATER }), reason: long });
  const tables = T.reportTables({ models, holes: [said(one, ctx)] });
  assert.deepEqual(tables.map((t) => t.title), ["Models", "Their own checks", "Planned holes: Local grid (no coordinate system set), metres", "Targets and reasons: Local grid (no coordinate system set), metres"]);
  assert.deepEqual(tables[2].columns, ["Hole", "Easting", "Northing", "Elevation", "Elevation from", "Azimuth", "Dip", "Length (m)"]); assert.deepEqual(tables[3].columns, ["Hole", "Target easting", "Northing", "Elevation", "Read first", "From", "Geologist's reason"]);
  assert.deepEqual(tables[2].rows[0], ["PLAN-1", "458,091.5", "6,562,892.2", "310.0", "Not recorded", "271", "-60", "68"]); assert.deepEqual(tables[3].rows[0].slice(0, 6).map((s) => s.replace(/\u00a0/g, " ")), ["PLAN-1", "No target", "-", "-", "-", "Gap 3 of 8 in “Au > 1 g/t shell”, over 10 m from any hole"]); assert.equal(tables[3].rows[0][6], long.trim(), "whole, not cut");
  const w = wrappedTable({ ...tables[3], fsPx: 9.3, widthPx: 1029, measure }); assert.equal(w.shrunk, false); assert.ok(Math.abs(w.widths.reduce((a, b) => a + b, 0) - 1029) < 1);
  const short = S.tableHeights({ ...tables[3], rows: [tables[3].rows[0].map((v, j) => (j === 6 ? "-" : v))] }, 1043, measure), tall = S.tableHeights(tables[3], 1043, measure); assert.ok(tall.rows[0] > 1.8 * short.rows[0], "the row is as tall as its lines");
  const pages = S.reportPages({ tables, line: () => "x", format: { size: "a4", orientation: "landscape" }, credit: "© Somebody", from: "Project report", measure });
  assert.equal(pages.length, 1); assert.deepEqual(pages[0].elements.map((e) => e.type), ["title", "text", "table", "table", "table", "table"]); const els = pages[0].elements.filter((e) => e.type === "table"); for (let i = 1; i < 4; i++) assert.ok(els[i].y > els[i - 1].y + 40);
  const many = T.reportTables({ models: [], holes: Array.from({ length: 90 }, (_, i) => said({ ...one, id: `h${i}`, name: `PLAN-${i}` }, ctx)) }), more = S.reportPages({ tables: many, line: () => "x", format: { size: "a4", orientation: "landscape" }, from: "r", measure }), all = more.flatMap((p) => p.elements.filter((e) => e.type === "table"));
  assert.ok(more.length > 2); assert.equal(all.reduce((n, e) => n + e.rows.length, 0), 180, "no row lost, in either table"); for (const e of all) { const h = S.tableHeights(e, 1043, measure); assert.ok(e.y + h.head + h.rows.reduce((a, b) => a + b, 0) <= 794 - 40, "inside the page"); }
  assert.equal(sheetSources([{ elements: els }]).intercepts, null, "the ribbon's Intercepts table does not take these");
});

test("the reason goes with the planned holes' own exports and comes back from the CSV", () => {
  const rows = rigRows([hole({ reason: "Test the <gap>", notes: "n" }), hole({ id: "h2", name: "PLAN-2" })], 28351, "2026-12-29", () => []);
  assert.deepEqual(rows.map((r) => r.reason), ["Test the <gap>", ""]); assert.match(rigKML(rows, "d"), / n Reason: Test the &lt;gap&gt;</); assert.match(rigGPX(rows), /[^.]\. Reason: Test the &lt;gap&gt;<\/desc>/); assert.equal((rigGPX(rows).match(/Reason/g) || []).length, 1);
  const back = plannedHolesFromRows(rows.map((r) => ({ ...r })), Object.keys(rows[0])); assert.deepEqual(back.holes.map((h) => h.reason), ["Test the <gap>", undefined]);
});

test("typing a reason does not run the planned holes' checks again", () => {
  assert.equal(planGeometryKey([hole()]), planGeometryKey([hole({ reason: "typed", origin: O.handOrigin() })])); assert.notEqual(planGeometryKey([hole()]), planGeometryKey([hole({ dip: -61 })]));
});

test("every way to plan a hole writes its origin", () => {
  const src = (f) => readFileSync(path.join(root, "src", f), "utf8");
  for (const [f, re] of [["components/UndrilledZonesPane.jsx", /origin: undrilledOrigin\(/], ["components/EndInOreList.jsx", /origin: endInOreOrigin\(/], ["components/DrillProgramSection.jsx", /origin: programOrigin\(/], ["lib/drillPlanner/mcpPlanner.js", /origin: programOrigin\(/], ["components/PlannedHoleDeciding.jsx", /origin: decidingOrigin\(/],
    ["components/PlannedHolePattern.jsx", /origin: handOrigin\(\)/], ["components/SectionWindow.jsx", /origin: handOrigin\(\)/], ["components/PlannedHoleParts.jsx", /origin: from \|\| handOrigin\(\)/]]) assert.match(src(f), re, f);
  assert.equal((src("modules/ViewerModule.jsx").match(/setPlanTarget\(\{ x: c\.x, y: c\.y, z: c\.z, origin: c\.origin \}\)/g) || []).length, 2);
});

test("one form in the whole report, in five languages: every cell and line starts with a capital, and a percentage is written '96 %'", () => {
  const stack = (id, unit, tool = "stratigraphic stack (GemPy)", runId = "r") => ({ id, name: `Top ${unit}`, params: { tool, surface: unit, runId, stack: runId, sourcePoints: 20, contactFit: { typicalMissM: 1.5 } } });
  const g = withLogsMatch([shell(), envelope, stack("a", "A"), stack("b", "B"), stack("c", "C", "stratigraphic stack (layer-cake)", "q")], "r", [{ unit: "A", logged: 100, matched: 46, called: 90, loggedAs: 46 }, { unit: "B", logged: 0, matched: 0, called: 0, loggedAs: 0 }]);
  const older = estimate({ samplePoints: null, holeOutCheck: undefined }); older.id = "v2"; older.name = "Older";
  const { models } = M.reportModels({ generatedSurfaces: g, voxelModels: [estimate(), older], stamp: "9:aa" });
  const holes = [hole({ origin: O.handOrigin(), target: { x: 1, y: 2, z: 3 } }), hole({ id: "h2", origin: O.undrilledOrigin(shell(), { number: 3, count: 8, distance: 10, date: LATER }), target: { x: 1, y: 2, z: 3 } })];
  for (const code of ["en", "es", "pt", "fr", "ar"]) {
    try {
      useDictionary(code, code === "en" ? null : JSON.parse(readFileSync(path.join(root, `src/locales/${code}.json`), "utf8")));
      const cells = [...models.map(T.kindText), ...T.reportTables({ models, holes: holes.map((h) => said(h)) }).flatMap((t) => [t.title, ...t.columns, ...t.rows.flat()])];
      const html = tab({ tab: "models", facts: { models, earlier: 1, inversions: 2, ctx: { holes: [] } } }) + tab({ tab: "planned", facts: { models: [], ctx: { holes } } }), lines = html.replace(/<(b|bdi|small|span)\b[^>]*>|<\/(b|bdi|small|span)>/g, "\n").replace(/<[^>]*>/g, "\n").split("\n").map((s) => s.trim()).filter(Boolean);
      for (const s of [...cells, ...lines]) { assert.doesNotMatch(s, /^[⁦-⁩]?\p{Ll}/u, `${code}: ${s}`); assert.doesNotMatch(s, /\d%/, `${code}: ${s}`); }
      assert.ok(lines.some((s) => /46\s%/.test(s)), `${code}: the match with the logs`); assert.ok(cells.some((s) => /96\s%/.test(s)), code);
    } finally { useDictionary("en", null); }
  }
  assert.deepEqual(models.map(T.kindText).slice(2, 4), ["Stratigraphic stack", "Stratigraphic stack (layer-cake)"]);
});

test("the match's metres are whole in the table and the CSV, thousands too, in five languages; none is '0 m'", () => {
  const checks = (match) => T.checkLines({ checks: [{ id: "match", match }] }), big = [{ unit: "A", logged: 1450, matched: 667, called: 12300, loggedAs: 667 }];
  for (const code of ["en", "es", "pt", "fr", "ar"]) try { useDictionary(code, code === "en" ? null : JSON.parse(readFileSync(path.join(root, `src/locales/${code}.json`), "utf8"))); assert.deepEqual(checks(big).map((c) => [c.value, c.of.replace(/\D/g, "")]), [[46, "1450"], [5, "12300"]], code); } finally { useDictionary("en", null); }
  assert.deepEqual(checks(big).map((c) => c.of), ["1,450 m", "12,300 m"]);
  assert.deepEqual(checks([{ unit: "A", logged: 0, matched: 0, called: 50, loggedAs: 0 }]).map((c) => [c.check, c.result, c.of]), [["Logged as A", "", "0 m"]]);
  const row = T.reportCsvRows({ models: [{ name: "Top A", kind: "stack", made: {}, checks: [{ id: "match", match: big }], limit: null }], holes: [] }).find((r) => r[1] === "Logged as A"); assert.deepEqual(row, ["Top A", "Logged as A", 46, "%", "1450 m"]);
});

test("#6001 a miss has its unit once: with the value on the page, in the Unit column of the CSV, in five languages", () => {
  const m = { name: "Top A", kind: "stack", made: {}, checks: [{ id: "fit", m: 1.5 }, { id: "out", m: 2.1 }], limit: null };
  for (const code of ["en", "es", "pt", "fr", "ar"]) try { useDictionary(code, code === "en" ? null : JSON.parse(readFileSync(path.join(root, `src/locales/${code}.json`), "utf8"))); for (const c of T.checkLines(m)) { assert.ok(c.check && !/[()]/.test(c.check), `${code}: ${c.check}`); assert.match(c.result, / m$/); } } finally { useDictionary("en", null); }
  assert.deepEqual(T.reportCsvRows({ models: [m], holes: [] }).slice(-2), [["Top A", "Typical miss", 1.5, "m", ""], ["Top A", "Typical miss at a point left out", 2.1, "m", ""]]);
});
