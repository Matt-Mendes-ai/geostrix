// TASKS.csv #5215 B5 (usability phase 4) — path 5, "publication map": the bundled Rouyn-Noranda sample (SIGEOM CC BY 4.0 + the Canadian DEM) taught as a map for a report, in
// seven steps that each open a tool that already exists: the coordinate system, the terrain, the geology layers, the holes, a Layout page (Plan map), its data credit, the PDF.
// The path is plain data (src/lib/learn/map.js); the sentences are the Help pages' when / needs / result and the manual's tutorials. No BC sample anywhere.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEARN_PATHS, learnPath, pathForTask, learnStatus } from "../src/lib/learn/paths.js";
import { pageById } from "../src/help/content.js";
import { SAMPLE_RANK } from "../src/lib/sampleCards.js";
import { RIBBON_COMMANDS } from "../src/lib/commandList.js";
import { TUTORIALS } from "../scripts/manual/tutorials.js";
import { ROUYN_CREDIT } from "../src/lib/sampleCreditsQc.js";
import { REGIONAL_SAMPLES } from "../src/lib/sampleRegional.js";
import { creditOf } from "../src/lib/learn/lazy.js"; // also installs READ.credits, the credit rule the Data credit step reads
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const p = learnPath("map");
test("path 5 is plain data: seven steps, each with a real action, a Help page and a manual tutorial; it hangs on Make maps and Export", () => {
  assert.ok(p && LEARN_PATHS.includes(p), "src/lib/learn/map.js is listed in LEARN_PATHS");
  assert.equal(p.title, "Publication map");
  assert.deepEqual(p.steps.map((s) => s.label), ["Project CRS", "Terrain", "Map layers", "Holes", "Plan map", "Data credit", "Export PDF"], "each label is a tool's own: no new words");
  assert.deepEqual(p.task, ["maps", "export"]);
  assert.equal(pathForTask("maps"), p); assert.equal(pathForTask("export"), p);
  const ids = new Set(TUTORIALS.map((t) => t.id));
  for (const s of p.steps) {
    assert.ok(pageById(s.help), `${s.id}: Help page ${s.help}`);
    assert.ok(ids.has(s.tutorial), `${s.id}: tutorial ${s.tutorial}`);
    assert.ok(Array.isArray(s.act) || (s.act && s.act.tool) || s.act === null, `${s.id}: act`);
  }
  assert.equal(new Set(p.steps.map((s) => s.id)).size, p.steps.length, "step ids are distinct");
});
test("every ribbon button a step opens exists on its tab (Find's route), and the labels are keys in every language", () => {
  for (const s of p.steps) if (s.act?.tool) assert.ok(RIBBON_COMMANDS.some(([n, tab]) => n === s.act.tool[1] && tab === s.act.tool[0]), `${s.act.tool.join(" > ")}`);
  assert.deepEqual(localeMissing([...p.steps.map((s) => s.label), p.title]), []);
});
test("the sample is Rouyn-Noranda with its credit word for word: SIGEOM CC BY, the Canadian DEM, 'the coordinates are indicative'; no BC sample", () => {
  assert.equal(p.sample.id, "qc_rouyn_noranda"); assert.ok(SAMPLE_RANK.includes("qc_rouyn_noranda"));
  assert.equal(p.sample.credit, undefined, "a path file carries no credit (the frame's rule): lazy.js creditOf does"); assert.equal(creditOf("qc_rouyn_noranda"), ROUYN_CREDIT);
  for (const w of ["SIGEOM", "Creative Commons Attribution 4.0", "the coordinates are indicative", "Canadian Digital Elevation Model", "Open Government Licence", "endorses GeoStrix"]) assert.ok(ROUYN_CREDIT.includes(w), w);
  assert.ok(!/harry|silvertip|perk.?rocky|woodjam/i.test(JSON.stringify(p) + readSrc("src/lib/learn/map.js")), "no BC sample (their terms do not let GeoStrix redistribute them, #3100)");
  // the manual's tutorial credit is the same words, from the same place
  assert.ok(readFileSync(new URL("../scripts/manual/tutorials.js", import.meta.url), "utf8").includes("ROUYN_CREDIT") && TUTORIALS.find((t) => t.id === "terrain-and-map").credit === ROUYN_CREDIT);
});
test("the sample carries its credit with the project (like Macpass's, #3496), so the Layout page prints it", () => {
  assert.equal(REGIONAL_SAMPLES.qc_rouyn_noranda.credit, ROUYN_CREDIT);
  assert.ok(/S\.credit[^\n]*setProjectDataCredit|setProjectDataCredit[^\n]*S\.credit/.test(readSrc("src/lib/sampleRegional.js")), "loadRegionalSample keeps the sample's credit on the project");
  assert.ok(REGIONAL_SAMPLES.fi_lapland.credit.includes("Geological Survey of Finland"), "the Finnish sample names its own holder (#5712)");
});
test("found live: the sample opener hands loadRegionalSample the store's setProjectDataCredit (it passes a subset of the store, so the credit never reached the project)", () => {
  const s = readSrc("src/modules/viewer/sampleExtras.js"), i = s.indexOf("loadRegionalSample(which");
  assert.ok(i > 0 && s.slice(i, i + 700).includes("setProjectDataCredit: store.setProjectDataCredit"));
});
test("learnStatus: done is read from the project (CRS, terrain, map layers, holes, a plan page, the credit); the rest are done once passed", () => {
  const empty = learnStatus(p, { project: { crsSet: false } }, new Set());
  assert.equal(empty.at, 0); assert.equal(empty.steps[0].state, "next");
  const sample = { project: { crsSet: true, epsg: 26917, dataCredit: ROUYN_CREDIT }, terrain: { name: "T" }, mapLayers: [{ id: "g" }], collars: [{ hole_id: "FD-1" }], layoutPages: [] };
  const a = learnStatus(p, sample, new Set());
  assert.deepEqual(a.steps.map((s) => s.state), ["done", "done", "done", "done", "next", "waiting", "waiting"], "the sample leaves the Layout page to do");
  const page = { id: "pg", elements: [{ type: "drillplan" }, { type: "legend" }] };
  const b = learnStatus(p, { ...sample, layoutPages: [page] }, new Set());
  assert.deepEqual(b.steps.map((s) => s.state), ["done", "done", "done", "done", "done", "done", "next"]);
  assert.equal(learnStatus(p, { ...sample, layoutPages: [page] }, new Set(["export"])).allDone, true);
  const noCredit = learnStatus(p, { ...sample, project: { crsSet: true, epsg: 26917 }, layoutPages: [page] }, new Set());
  assert.equal(noCredit.steps[5].state, "next", "a map with no credit line is not done");
});
test("Help carries when / needs / result for the pages this path opens", () => {
  for (const s of p.steps) { const page = pageById(s.help); for (const k of ["when", "needs", "result"]) assert.ok(typeof page[k] === "string" && page[k].length > 20, `${s.help}.${k}`); }
});
test("the other paths' hooks still hold: Make maps and Export offer Guide me, and path 1's Export is not a Tasks row of its own", () => {
  assert.equal(pathForTask("sections"), learnPath("first")); assert.equal(pathForTask("import"), learnPath("first"));
  assert.ok(LEARN_PATHS.map((x) => x.id).includes("map"));
});
test("Export PDF has no project state to read: it is done once passed (Open or Next), like path 1's no-state steps", () => {
  const store = { project: { crsSet: true, epsg: 26917, dataCredit: ROUYN_CREDIT }, terrain: { name: "T" }, mapLayers: [{ id: "g" }], collars: [{ hole_id: "FD-1" }], layoutPages: [{ id: "pg", elements: [{ type: "drillplan" }, { type: "legend" }] }] };
  const last = p.steps.at(-1); assert.equal(last.id, "export"); assert.equal(last.done, null);
  const before = learnStatus(p, store, new Set()); assert.equal(before.steps.at(-1).state, "next"); assert.equal(before.allDone, false);
  const after = learnStatus(p, store, new Set(["export"])); assert.equal(after.steps.at(-1).state, "done"); assert.equal(after.allDone, true);
  const host = readSrc("src/components/LearnHost.jsx"); assert.ok(/onOpen=\{\(\) => \{[^}]*pass\(\)/.test(host), "Open passes the step, so the last step can tick");
});
