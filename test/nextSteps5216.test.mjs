// TASKS.csv #5216 (usability phase 5, slice 1) — project-aware next-step suggestions: local, deterministic checks of the actual project name ONE useful next
// action, with its evidence, what it assumes and what it cannot know; dismissible, and it changes with the project (import, Undo, a project switch).
// Design note: Review data\Usability phase 5 5216\design-note.md (Matt's answers 2026-12-20: the dot, "Not now" in memory + "Don't suggest this" in preferences,
// Estimate grade allowed last, start with S1 without "Save", terrain out, silence when nothing is pending).
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { CHECKS, GROUPS, nextSteps as nextStepsAll, clearNextFacts, MODEL_LINE } from "../src/lib/startChecklistNext.js";
import { rememberQc, clearQc } from "../src/lib/qcLast.js";
import { dotFor, suggestionFor } from "../src/lib/nextStepsNow.js";
import { nextPrefs } from "../src/lib/nextStepsPrefs.js";
import { createNextPrefs } from "../src/lib/nextStepsPrefs.js";
import { taskRows, TASKS } from "../src/lib/startChecklistTasks.js";
import { DENY } from "../src/lib/startChecklistFind.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const holes = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ hole_id: `H${i}`, x: 500000 + i, y: 5000000, z: 800, length: 100, azimuth: 90, dip: -60, ...extra }));
const base = (o = {}) => ({ collars: [], survey: [], layers: {}, assays: [], assayElements: [], sections: [], layoutPages: [{ id: "p1", name: "Page 1", elements: [{ type: "title" }, { type: "north" }, { type: "scale" }, { type: "text" }] }], rasters: [], mapLayers: [], boundaries: [], surfaceSamples: [], voxelModels: [], project: { crsSet: true, epsg: 26910 }, ...o });
// slice 1's tests read the five S1 checks on their own (a project with holes and no Data QC result also gets the S2 "Data QC" suggestion): the S2 tests below use nextStepsAll
const S1 = CHECKS.filter((c) => ["empty", "crs", "survey", "sections", "layout"].includes(c.id));
const nextSteps = (s, o = {}) => nextStepsAll(s, { checks: S1, ...o });
const nextStep = (s, o) => nextSteps(s, o).step;
const ids = (s, o) => nextSteps(s, o).pending.map((x) => x.id);

test("S1 has five checks (no Save: autosave exists, no terrain: it uses the network), in the four groups of the note", () => {
  assert.deepEqual(S1.map((c) => c.id), ["empty", "crs", "survey", "sections", "layout"]);
  assert.deepEqual(GROUPS, ["prerequisite", "hygiene", "task", "housekeeping"]);
  for (const c of CHECKS) assert.ok(GROUPS.includes(c.group), c.id);
});

test("empty: nothing loaded suggests Import drilling; anything loaded stops it", () => {
  assert.equal(nextStep(base()).id, "empty");
  assert.equal(nextStep(base()).evidence, "None yet");
  for (const k of ["rasters", "mapLayers", "boundaries", "surfaceSamples", "voxelModels"]) assert.notEqual(nextStep(base({ [k]: [{ name: "x" }] }))?.id, "empty", k);
  assert.notEqual(nextStep(base({ collars: holes(2) }))?.id, "empty");
});

test("crs: holes loaded, no coordinate system chosen and no local grid", () => {
  const s = base({ collars: holes(559), project: { crsSet: false, epsg: 3156 } });
  const n = nextStep(s);
  assert.equal(n.id, "crs"); assert.equal(n.evidence, "559 holes · No CRS");
  assert.equal(n.row, "maps"); assert.deepEqual(n.act, [["menu", "set-epsg"]]); assert.equal(n.btn, "Add");
  assert.notEqual(nextStep({ ...s, project: { crsSet: false, localGrid: { name: "mine" } } })?.id, "crs", "a local grid is a coordinate system");
  assert.notEqual(nextStep({ ...s, project: { crsSet: true, epsg: 26910 } })?.id, "crs");
  assert.notEqual(nextStep(base({ project: { crsSet: false, epsg: 3156 } }))?.id, "crs", "no holes: nothing to place");
});

test("survey: holes that have an azimuth and dip but no survey stations", () => {
  const s = base({ collars: holes(3) });
  assert.equal(nextStep(s).id, "survey"); assert.equal(nextStep(s).evidence, "3 holes · No survey");
  assert.deepEqual(nextStep(s).act, [["module", "open-start-dialog"]]); assert.equal(nextStep(s).row, "import");
  assert.notEqual(nextStep({ ...s, survey: [{ hole_id: "H0", depth: 0 }] })?.id, "survey");
  assert.notEqual(nextStep(base({ collars: holes(3, { azimuth: undefined, dip: undefined }) }))?.id, "survey", "holes with no attitude are drawn vertical on purpose: nothing to ask for");
});

test("sections: holes and no section yet; evidence is the Tasks words", () => {
  const s = base({ collars: holes(559), survey: [{}, {}] });
  const n = nextStep(s);
  assert.equal(n.id, "sections"); assert.equal(n.evidence, "559 holes · No section");
  assert.equal(n.row, "sections"); assert.equal(n.btn, "Draw"); assert.deepEqual(n.act, [["menu", "section-guide"]]);
  assert.equal(nextStep({ ...s, sections: [{ id: "s1" }] })?.id, "layout");
});

test("layout: a section exists and no Layout page holds anything but the starter elements", () => {
  const s = base({ collars: holes(2), survey: [{}, {}], sections: [{ id: "a" }, { id: "b" }] });
  const n = nextStep(s);
  assert.equal(n.id, "layout"); assert.equal(n.evidence, "2 sections · No page"); assert.deepEqual(n.act, [["menu", "module-layout"]]);
  assert.equal(nextStep({ ...s, sections: [{ id: "a" }] }).evidence, "1 section · No page");
  const withMap = { ...s, layoutPages: [{ id: "p", name: "Page 1", elements: [{ type: "title" }, { type: "viewport" }] }] };
  assert.equal(nextStep(withMap), null, "a page with a picture on it: nothing left to suggest");
  for (const type of ["image", "drillplan", "table"]) assert.equal(nextStep({ ...s, layoutPages: [{ elements: [{ type }] }] }), null, type);
});

test("a healthy project says nothing (silence is a result)", () => {
  const s = base({ collars: holes(10), survey: [{}], sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }] });
  assert.equal(nextStep(s), null);
  assert.deepEqual(nextSteps(s).pending, []);
});

test("the order: prerequisites first, then task steps; the chosen task pulls its own checks forward inside a group only", () => {
  const s = base({ collars: holes(5), sections: [], project: { crsSet: false, epsg: 3156 } }); // crs, survey, sections all pending
  assert.deepEqual(ids(s), ["crs", "survey", "sections"]);
  assert.equal(nextStep(s, { objective: "sections" }).id, "crs", "a prerequisite is not outranked by the task");
  const t = base({ collars: holes(5), survey: [{}], sections: [{ id: "a" }] }); // layout pending only
  assert.equal(nextStep(t, { objective: "maps" }).id, "layout");
  const both = base({ collars: holes(5), survey: [{}], sections: [] }); // sections pending; layout not (no section)
  assert.equal(nextStep(both, { objective: "maps" }).id, "sections", "no pending check of the task: the order carries on");
});

test("the chosen task pulls ITS check ahead of another task step, but never ahead of a prerequisite or in another group", () => {
  const mk = (id, group, tasks) => ({ id, group, row: "sections", tasks, fires: () => true, evidence: () => id, sig: () => id, why: () => ({}) });
  const checks = [mk("a", "task", ["sections"]), mk("b", "task", ["maps"]), mk("p", "prerequisite", ["import"]), mk("h", "housekeeping", ["maps"])];
  const s = base({ collars: holes(1) });
  assert.deepEqual(nextSteps(s, { checks }).pending.map((x) => x.id), ["p", "a", "b", "h"]);
  assert.deepEqual(nextSteps(s, { checks, objective: "maps" }).pending.map((x) => x.id), ["p", "b", "a", "h"], "b is the maps task's: ahead of a, behind the prerequisite, ahead of nothing in housekeeping");
  assert.deepEqual(nextSteps(s, { checks, objective: "import" }).pending.map((x) => x.id), ["p", "a", "b", "h"], "a prerequisite is not pulled and no task check names import");
});

test("one voice: while a guide bar is open this stays quiet", () => {
  assert.equal(nextStep(base({ collars: holes(3) }), { guideOpen: true }), null);
});

test("dismissed and switched-off checks are skipped, and counted as hidden", () => {
  const s = base({ collars: holes(5), project: { crsSet: false, epsg: 3156 } });
  const first = nextStep(s);
  const r = nextSteps(s, { hidden: (id, sig) => id === first.id && sig === first.sig });
  assert.equal(r.step.id, "survey"); assert.deepEqual(r.hidden, ["crs"]);
  const r2 = nextSteps(s, { off: new Set(["crs", "survey"]) });
  assert.equal(r2.step.id, "sections"); assert.deepEqual(r2.hidden.sort(), ["crs", "survey"]);
});

test("the Next row: one line with the evidence, the Tasks row's own button, Not now and a Why fold; nothing at all when nothing is pending; Hidden · Show when set aside", async () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
  const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-next5216-"));
  try {
    const out = path.join(dir, "next.mjs");
    const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
    writeFileSync(path.join(dir, "entry.jsx"), `export { default } from ${abs("src/components/StartDialogsNext.jsx")};\nexport { nextPrefs } from ${abs("src/lib/nextStepsPrefs.js")};\nexport { nextStep } from ${abs("src/lib/startChecklistNext.js")};\nexport { rememberQc } from ${abs("src/lib/qcLast.js")};`); // one bundle, one copy of the preferences
    buildSync({ entryPoints: [path.join(dir, "entry.jsx")], outfile: out, bundle: true, format: "esm", platform: "node", loader: { ".jsx": "jsx" }, jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], logLevel: "silent" });
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
    const mod = await import(pathToFileURL(out).href), NextRow = mod.default, { nextPrefs, nextStep, rememberQc: remember } = mod;
    const html = (s, o = {}) => renderToStaticMarkup(React.createElement(NextRow, { store: { ...s, getProjectToken: () => ({ key: "proj-A" }) }, ...o }));
    const s = base({ collars: holes(559), survey: [{}, {}] });
    remember(s, { error: 0, warning: 0 }); // Data QC was run on these tables: the S2 "Data QC" line stays quiet
    const h = html(s);
    for (const bit of ["data-next=", "Next: Make sections", "559 holes · No section", ">Draw<", ">Not now<", ">Why<", "Don&#x27;t suggest this", "Based on"]) assert.ok(h.includes(bit), bit);
    assert.ok(!h.includes("Hidden ("), "nothing set aside yet");
    const healthy = base({ collars: holes(10), survey: [{}], sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }] });
    remember(healthy, { error: 0, warning: 0 });
    assert.equal(html(healthy), "", "a healthy project: no element, no 'nothing to suggest'");
    remember(s, { error: 0, warning: 0 }); // the cache holds one project's result at a time
    nextPrefs.notNow("proj-A", "sections", nextStep(s).sig);
    const hid = html(s);
    assert.ok(!hid.includes("Next: Make sections") && hid.includes("Hidden (1)") && hid.includes(">Show<"), "Not now sets it aside and says so");
    assert.ok(html(s, {}).length > 0 && html({ ...s }, {}).includes("Hidden (1)"));
    nextPrefs.showAll("proj-A");
    assert.ok(html(s).includes("Next: Make sections"), "Show brings it back");
    nextPrefs.notNow("proj-B", "sections", nextStep(s).sig);
    assert.ok(html(s).includes("Next: Make sections"), "another project's Not now is not this project's");
    nextPrefs.showAll("proj-B");
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const src = read("src/components/StartDialogsNext.jsx");
  assert.match(src, /setObjective\(step\.row\); runAct\(step\.act, store\)/, "the button runs the check's own route: nothing else");
  assert.match(read("src/lib/startChecklistTasks.js"), /runAct = \(act, store\) => \(act\.tool \? import\("\.\/startChecklistFind\.js"\)[^\n]*: runSteps\(act\)\)/, "#5217: a control inside a pane goes by Find's route");
  assert.doesNotMatch(src, /autoFocus|\.focus\(|setTimeout|animation|role="alert"|aria-live/, "no focus taken, no motion, no announcement");
});

test("mounted at the top of the Tasks list, above the eight rows, quiet while a guide bar is open; the chip and the rows are unchanged", () => {
  const host = read("src/components/StartDialogsTasks.jsx");
  assert.match(host, /import NextRow from "\.\/StartDialogsNext\.jsx"/);
  assert.ok(host.indexOf("<NextRow ") > 0 && host.indexOf("<NextRow ") < host.indexOf("{rows.map("), "the suggestion is the first thing in the list");
  assert.match(host, /guideOpen=\{guideBarOpen\(\)\}/);
  assert.match(host, /document\.querySelector\("\[data-learn\]"\)/, "the guide bar is the one voice while it is open");
  assert.match(host, /data-task-chip=""/, "the phase 2 chip stays as it was");
});

test("an open Tasks list focuses the first Tasks row, as before phase 5: Enter does what it did; the suggestion is one Tab away", () => {
  const host = read("src/components/StartDialogsTasks.jsx");
  assert.match(host, /querySelector\("\[data-task\] button"\)\?\.focus\(\)/, "the first row's button gets the focus");
  assert.doesNotMatch(host, /querySelector\("button"\)\?\.focus\(\)/, "not the first button in the box (that is now the suggestion's)");
});

test("the answer follows the project: import, Undo, Redo, a project switch (every check reads the store's references only)", () => {
  const A = base(), B = base({ collars: holes(4), survey: [{}] });
  assert.equal(nextStep(A).id, "empty");
  assert.equal(nextStep(B).id, "sections");     // after an import
  assert.equal(nextStep(A).id, "empty");        // Undo gives the earlier references back
  assert.equal(nextStep(B).id, "sections");     // Redo
  const C = base({ collars: holes(2), project: { crsSet: false, epsg: 3156 } });
  assert.equal(nextStep(C).id, "crs");          // another project
  assert.equal(nextStep(B).id, "sections");     // and back
  assert.deepEqual(nextStep(B), nextStep(B), "same store, same answer");
});

test("an unchanged store is read once (memoized on the references), a changed table is read again", () => {
  clearNextFacts();
  let reads = 0;
  const collars = new Proxy(holes(50), { get(t, k, r) { if (typeof k === "string" && /^\d+$/.test(k)) reads++; return Reflect.get(t, k, r); } });
  const s = base({ collars });
  nextStep(s); const first = reads;
  assert.ok(first > 0 && first <= 2 * 50, `collars read ${first} times for 50 holes`);
  nextStep(s); nextStep(s, { objective: "maps" }); assert.equal(reads, first, "same references: no second pass");
  nextStep({ ...s, collars: holes(50) }); // a replaced table: read afresh (on the new array, not counted by this proxy)
  assert.equal(reads, first);
});

test("big project budget: 3,000 holes, 300,000 log rows, 750,000 assays: the log read once (about 5 ms warm, 45 ms the very first time in a fresh process, while the loop is still interpreted; the bound leaves room for a slow CI machine), and the big tables are never read row by row", () => {
  const touched = { survey: 0, litho: 0, assays: 0 };
  const watch = (arr, key) => new Proxy(arr, { get(t, k, r) { if (typeof k === "string" && /^\d+$/.test(k)) touched[key]++; return Reflect.get(t, k, r); } });
  const survey = watch(Array.from({ length: 31000 }, () => ({})), "survey"), litho = watch(Array.from({ length: 300000 }, () => ({})), "litho"), assays = watch(Array.from({ length: 750000 }, () => ({})), "assays");
  const plain = base({ collars: holes(3000), sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }], survey: Array.from({ length: 31000 }, () => ({})), layers: { litho: Array.from({ length: 300000 }, (_, i) => ({ hole_id: `H${Math.floor(i / 105)}`, from: 0, to: 1, value: "A" })) }, assays: Array.from({ length: 750000 }, () => ({})), assayElements: [{ symbol: "Cu" }] });
  clearNextFacts(); rememberQc(plain, { error: 0, warning: 0 });
  const a = performance.now(); const n = nextStepsAll(plain).step; const ms = performance.now() - a; // timed on plain arrays: a Proxy's own cost would be the measurement
  assert.equal(n.id, "model");
  const s = base({ collars: holes(3000), sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }], survey, layers: { litho }, assays, assayElements: [{ symbol: "Cu" }], geochemThresholds: [{ symbol: "Cu", source: "drill" }], voxelModels: [{ id: "bm" }] });
  clearNextFacts(); rememberQc(s, { error: 0, warning: 0 });
  nextStepsAll(s);
  assert.ok(ms < 150, `cold ${ms.toFixed(1)} ms`);
  assert.ok(touched.litho <= 300000, `the log is read in one pass at most (${touched.litho})`);
  assert.equal(touched.survey + touched.assays, 0, "the survey and the assays are never read row by row");
  const again = touched.litho; nextStepsAll(s); nextStepsAll(s, { objective: "geochem" }); assert.equal(touched.litho, again, "memoized per table: no second pass");
});

test("every check: a why with the three parts, a Tasks row, only routes the app already has, nothing that deletes", () => {
  const known = new Set(["menu:set-epsg", "menu:module-layout", "menu:section-guide", "module:open-start-dialog", "menu:module-maps", "menu:module-viewer"]);
  const rowIds = new Set(TASKS.map((t) => t.id));
  for (const c of CHECKS) {
    assert.ok(rowIds.has(c.row), `${c.id}: a Tasks row`);
    const w = c.why();
    for (const k of ["based", "assumes", "doesnt"]) assert.ok(typeof w[k] === "string" && w[k].length > 8 && w[k].split(/\s+/).length <= 16, `${c.id}.${k}: one short line`);
    assert.ok(Array.isArray(c.tasks) && c.tasks.every((t) => rowIds.has(t)), `${c.id}: tasks`);
  }
  const fixtures = { empty: base(), crs: base({ collars: holes(2), project: { crsSet: false } }), survey: base({ collars: holes(2) }), sections: base({ collars: holes(2), survey: [{}] }), layout: base({ collars: holes(2), survey: [{}], sections: [{}] }) };
  for (const [id, s] of Object.entries(fixtures)) {
    const n = nextStep(s); assert.equal(n.id, id);
    for (const [kind, a] of n.act) { assert.ok(known.has(`${kind}:${a}`), `${id}: ${kind}:${a}`); assert.ok(!DENY.test(a), `${id}: ${a}`); }
    assert.ok(["Add", "Open", "Draw"].includes(n.btn), `${id}: the Tasks verbs only`);
    assert.ok(n.evidence.split(/\s+/).length <= 7, `${id}: the line you see is short`);
  }
});

test("a check about a model or an estimate carries the fixed line (Build a model and Estimate grade)", () => {
  assert.deepEqual(CHECKS.filter((c) => c.model).map((c) => c.id), ["model", "grade"]);
  assert.equal(MODEL_LINE(), "A model is a hypothesis. A resource estimate needs a qualified person and a reporting standard.");
  for (const c of CHECKS) if (c.model) assert.ok(c.why().doesnt.includes(MODEL_LINE()), c.id);
});

test("every English key behind Why and in the evidence line has a translation in es, pt, fr and ar (they are drawn through tr(variable), which the i18n test cannot see)", () => {
  const keys = new Set([MODEL_LINE(), "Unchecked", "{n} issue", "{n} issues", "{n} of {m} hidden", "{n} of {m} logged", "Default cut-offs", "No model", "Data QC", "Next: {name}", "No survey", "No section", "No page", "{n} section", "{n} sections", "Don't suggest this", "Hidden ({n})", "Based on", "Assumes", "Doesn't cover"]);
  for (const c of CHECKS) for (const v of Object.values(c.why())) keys.add(v);
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`src/locales/${lang}.json`));
    for (const k of keys) assert.ok(typeof d[k] === "string" && d[k].length > 0, `${lang}: ${k}`);
  }
});

test("purity: no clock, no random, no network, no storage, no heavy library in the checks", () => {
  const src = read("src/lib/startChecklistNext.js").replace(/\/\/.*$/gm, "");
  for (const bad of [/\bfetch\s*\(/, /XMLHttpRequest/, /localStorage/, /sessionStorage/, /Date\.now|new Date/, /Math\.random/, /from "three"/, /worker_threads|new Worker/, /\bdocument\b|\bwindow\b/, /analytics|telemetry/i]) assert.ok(!bad.test(src), String(bad));
});

test("dismissals: Not now holds until the evidence changes, per project; Hidden · Show brings them back; Don't suggest this is a preference", () => {
  const store = new Map();
  const p = createNextPrefs({ get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v) });
  assert.equal(p.hidden("k1")("crs", "a"), false);
  p.notNow("k1", "crs", "a");
  assert.equal(p.hidden("k1")("crs", "a"), true);
  assert.equal(p.hidden("k1")("crs", "b"), false, "the evidence changed: it is back");
  assert.equal(p.hidden("k2")("crs", "a"), false, "another project starts clean");
  p.setOff("survey", true);
  assert.deepEqual([...p.off()], ["survey"]);
  assert.equal(store.has("geostrix.nextOff"), true, "the kind is a personal preference, kept on this computer");
  const q = createNextPrefs({ get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v) });
  assert.deepEqual([...q.off()], ["survey"], "it survives a restart");
  assert.equal(q.hidden("k1")("crs", "a"), false, "Not now does not: it is memory");
  p.notNow("k1", "empty", "x"); p.showAll("k1");
  assert.equal(p.hidden("k1")("empty", "x"), false); assert.deepEqual([...p.off()], [], "Show brings back the kinds too");
});

test("what the note verified in the code (pinned so a change shows here first)", () => {
  const fields = read("src/lib/projectFields.js"), toolkit = read("src/components/ThresholdToolkit.jsx"), store = read("src/lib/store.jsx");
  assert.match(fields, /key: "geochemThresholds", track: "undo"/, "check 9 (S2) reads an Undo-tracked field");
  assert.match(toolkit, /r\.source === "drill"/, "a drill threshold row says source: drill; none chosen = no such row");
  assert.match(fields, /key: "project", track: "view"/, "the CRS lives in a view-tracked field: choosing one is not an Undo step");
  assert.match(store, /setProject\(\(p\) => \(\{ \.\.\.p, epsg, crsSet: true, localGrid: null \}\)\);/, "choosing a CRS relabels (only the first one converts maps kept unconverted, #5461)");
  assert.match(store, /workspaceTabs, activeTabId, activeTabDirty/, "a never-saved project is a workspace tab with no filePath (S2 housekeeping, not in S1)");
});

test("evidence words are the Tasks words (no second vocabulary for the same fact)", () => {
  const r = Object.fromEntries(taskRows(base({ collars: holes(3), project: { crsSet: false } })).map((x) => [x.id, x]));
  assert.equal(r.view.status, "3 holes"); assert.equal(r.maps.status, "No CRS");
  assert.equal(nextStep(base({ collars: holes(3), project: { crsSet: false } })).evidence, `${r.view.status} · ${r.maps.status}`);
});

// ---- slice 2: the heavier checks ----
const all = (s, o) => nextStepsAll(s, o);
const quiet = (s) => { rememberQc(s, { error: 0, warning: 0 }); return s; }; // Data QC was run on these tables, clean
const logRows = (holeIds) => holeIds.flatMap((h) => [{ hole_id: h, from: 0, to: 10, value: "AND" }, { hole_id: h, from: 10, to: 20, value: "BAS" }]);

test("S2 adds the heavier checks in their groups, in the note's order (grade last of the task steps; no Save, no guide: Main's calls)", () => {
  assert.deepEqual(CHECKS.map((c) => c.id), ["empty", "crs", "survey", "gridCrs", "qc", "hidden", "sections", "layout", "model", "geochem", "grade", "surveyGrid", "targets"]); // #5217 B5 appended geophysics and targeting after the drilling steps
  const g = Object.fromEntries(CHECKS.map((c) => [c.id, c.group]));
  assert.deepEqual([g.qc, g.hidden, g.model, g.geochem, g.grade], ["hygiene", "hygiene", "task", "task", "task"]);
});

test("qc: holes with no Data QC result say 'Unchecked' and open the tool; a result with errors or warnings says how many; a clean result is silent; a replaced table clears it", () => {
  clearQc();
  const s = base({ collars: holes(3), survey: [{}] });
  const n = all(s).step;
  assert.equal(n.id, "qc"); assert.equal(n.label, "Data QC"); assert.equal(n.evidence, "Unchecked"); assert.equal(n.btn, "Open");
  assert.deepEqual(n.act, [["menu", "module-viewer"], ["module", "open-data-qc"]]);
  rememberQc(s, { error: 1, warning: 2, info: 9 });
  assert.equal(all(s).step.evidence, "3 issues", "info does not count");
  rememberQc(s, { error: 0, warning: 1 });
  assert.equal(all(s).step.evidence, "1 issue");
  rememberQc(s, { error: 0, warning: 0, info: 4 });
  assert.equal(all(s).step.id, "sections", "a clean result: silent, the next thing shows");
  assert.equal(all({ ...s, collars: holes(3) }).step.id, "qc", "the holes were replaced: the result no longer describes them");
  assert.equal(all({ ...s, assays: [{}] }).step.id, "qc", "so was an assay table");
  assert.equal(all(base()).step.id, "empty");
  assert.ok(!/dataQC|runDataQC/.test(read("src/lib/startChecklistNext.js").replace(/\/\/.*$/gm, "")), "the engine never imports or runs the check");
  assert.match(read("src/components/DataQCModal.jsx"), /rememberQc\(\{ collars/);
  assert.match(read("src/components/StartDialogs.jsx"), /rememberQc\(store, r\.summary\)/);
});

test("hidden: holes unchecked in the 3D View are named only while the person is on Maps or Layout", () => {
  const s = quiet(base({ collars: holes(3), survey: [{}] }));
  const vis = { H0: false, H1: false, H2: true, Other: false };
  const st = { ...s, holeVisibility: vis };
  assert.equal(all(st, { tab: "maps" }).step.id, "hidden");
  assert.equal(all(st, { tab: "layout" }).step.evidence, "2 of 3 hidden");
  assert.equal(all(st, { tab: "maps" }).step.act[0][1], "module-viewer");
  for (const tab of [null, "viewer"]) assert.notEqual(all(st, { tab }).step?.id, "hidden", `on ${tab}: the filter is in front of them`);
  assert.notEqual(all({ ...s, holeVisibility: { H0: true } }, { tab: "maps" }).step?.id, "hidden", "nothing unchecked");
  assert.notEqual(all({ ...s, holeVisibility: { Other: false } }, { tab: "maps" }).step?.id, "hidden", "an unchecked id that is not a hole here is not counted");
  const t = all({ ...s, holeVisibility: vis }, { tab: "maps" }); assert.ok(t.pending.some((p) => p.id === "hidden"));
});

test("model: logs in three or more holes and nothing built yet; counts holes, reads a columnar log by its codes (no rows built), once per table", async () => {
  const { tableFromCompact } = await import("../src/lib/rowTableBuild.js"), { compactTable } = await import("../src/lib/compactTable.js"), { rowsBuilt } = await import("../src/lib/rowTable.js");
  const s = quiet(base({ collars: holes(5), survey: [{}], sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }], layers: { litho: logRows(["H0", "H1", "H2"]) } }));
  const n = all(s).step;
  assert.equal(n.id, "model"); assert.equal(n.evidence, "3 of 5 logged"); assert.equal(n.btn, "Open");
  assert.ok(n.why().doesnt.includes(MODEL_LINE()));
  const two = quiet(base({ collars: holes(5), survey: [{}], sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }], layers: { litho: logRows(["H0", "H1"]) } }));
  assert.notEqual(all(two).step?.id, "model", "two logged holes: too few to start a model");
  quiet(s); // the cache holds one store at a time: the check below must not be the Data QC line
  for (const k of ["generatedSurfaces", "explicitSurfaces", "voxelModels"]) assert.notEqual(all({ ...s, [k]: [{ id: "x" }] }).step?.id, "model", `${k}: a model is already started`);
  const table = tableFromCompact(compactTable(logRows(["H0", "H1", "H2", "H3"]))); // as a project file decodes it: columns, no rows
  const t = quiet(base({ collars: holes(5), survey: [{}], sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }], layers: { litho: table } }));
  assert.equal(all(t).step.evidence, "4 of 5 logged");
  assert.equal(rowsBuilt(table), false, "the log's rows were never built");
});

test("geochem: assays loaded and no drill cut-off chosen; a surface cut-off is not a drill cut-off", () => {
  const s = quiet(base({ collars: holes(3), survey: [{}], sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }], assayElements: [{ symbol: "Cu" }, { symbol: "Au" }] }));
  const n = all(s).step;
  assert.equal(n.id, "geochem"); assert.equal(n.evidence, "2 elements · Default cut-offs"); assert.equal(n.btn, "Open");
  assert.equal(all({ ...s, geochemThresholds: [{ symbol: "Cu" }] }).step.id, "geochem", "a rule for surface samples (no source) is not for the drill assays");
  assert.equal(all({ ...s, geochemThresholds: [{ symbol: "Cu", source: "drill" }] }).pending.some((p) => p.id === "geochem"), false);
  assert.equal(all(base({ collars: holes(3), survey: [{}], sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }] })).pending.some((p) => p.id === "geochem"), false, "no assays: nothing to cut");
});

test("grade: assays and no block model; last of the task steps, ahead only when it is the chosen task; carries the model line", () => {
  const s = quiet(base({ collars: holes(3), survey: [{}], sections: [{ id: "a" }], layoutPages: [{ elements: [{ type: "image" }] }], assayElements: [{ symbol: "Cu" }], geochemThresholds: [{ symbol: "Cu", source: "drill" }] }));
  const n = all(s).step;
  assert.equal(n.id, "grade"); assert.equal(n.evidence, "1 elements · No model"); assert.ok(n.why().doesnt.includes(MODEL_LINE()));
  assert.deepEqual(n.act, [["menu", "module-modelling"], ["module", "open-pane", { pane: "gradeEst" }]]);
  assert.equal(all({ ...s, voxelModels: [{ id: "bm" }] }).pending.some((p) => p.id === "grade"), false);
  const both = { ...s, geochemThresholds: [] };
  assert.deepEqual(all(both).pending.map((p) => p.id), ["geochem", "grade"], "geochem before grade");
  assert.equal(all(both, { objective: "grade" }).step.id, "grade", "the chosen task pulls its own check forward inside the group");
  assert.equal(all({ ...both, collars: holes(3) }, { objective: "grade" }).step.id, "qc", "but never past a hygiene check (the new collars cleared the QC result)");
  assert.equal(all({ ...both, project: { crsSet: false } }, { objective: "grade" }).step.id, "crs", "nor past a prerequisite");
});

test("every S2 check's routes are ones the app already has, none deletes", () => {
  const known = new Set(["menu:module-viewer", "module:open-data-qc", "menu:module-modelling", "module:open-pane", "module:guided-open", "menu:module-geochem"]);
  const s = base({ collars: holes(3), survey: [{}], layers: { litho: logRows(["H0", "H1", "H2"]) }, assayElements: [{ symbol: "Cu" }], holeVisibility: { H0: false } });
  clearQc();
  const tab = { tab: "maps" }, p = Object.fromEntries(all(s, tab).pending.map((x) => [x.id, x]));
  assert.deepEqual(Object.keys(p).filter((k) => ["qc", "hidden", "model", "geochem", "grade"].includes(k)), ["qc", "hidden", "model", "geochem", "grade"]);
  for (const id of ["qc", "hidden", "model", "geochem", "grade"]) {
    for (const [kind, a] of p[id].act) { assert.ok(known.has(`${kind}:${a}`), `${id}: ${kind}:${a}`); assert.ok(!DENY.test(a), id); }
    assert.ok(p[id].evidence.split(/\s+/).length <= 7, `${id}: the line you see is short`);
  }
});

// ---- slice 3: the dot and Find's first line ----
const D = (x) => { rememberQc(x, { error: 0, warning: 0 }); return dotFor(x); }; // the cache holds one store at a time: say it again before each read
const proj = (key, o = {}) => ({ ...quiet(base({ collars: holes(3), survey: [{}], ...o })), getProjectToken: () => ({ key }) });

test("the dot: a suggestion not yet shown; none on an empty project; opening the list (seen) quiets it until the evidence changes; Not now and Don't suggest quiet it too", () => {
  clearNextFacts();
  const s = proj("dot-A");
  assert.equal(D(s).id, "sections");
  assert.equal(D({ ...proj("dot-E", { collars: [] }) }), null, "an empty project already says so: no dot for Import drilling");
  nextPrefs.markSeen("dot-A", "sections", D(s).sig);
  assert.equal(D(s), null, "seen: quiet");
  const t = proj("dot-A", { sections: [{ id: "x" }] });
  assert.equal(D(t).id, "layout", "another suggestion with other evidence: the dot is back");
  let tells = 0; const off = nextPrefs.subscribe(() => tells++);
  nextPrefs.markSeen("dot-A", "sections", "zz"); nextPrefs.markSeen("dot-A", "sections", "zz");
  assert.equal(tells, 1, "marking the same thing seen twice tells once (no render loop)");
  off();
  const u = proj("dot-B");
  nextPrefs.notNow("dot-B", "sections", D(u).sig); assert.equal(D(u), null, "Not now");
  nextPrefs.showAll("dot-B"); assert.equal(D(u).id, "sections", "Show brings it back");
  nextPrefs.setOff("sections", true); assert.equal(D(proj("dot-C")), null, "Don't suggest this");
  nextPrefs.setOff("sections", false);
  const w = proj("dot-C"); rememberQc(w, { error: 0, warning: 0 }); assert.equal(suggestionFor(w).step.id, "sections", "the list still shows what the dot has not: the dot is only an announcement");
});

test("the dot is lazy and quiet: asked for at idle after the first render, inside the Tasks button only, no text, no motion, no focus, never opens the list", () => {
  const app = read("src/App.jsx");
  assert.match(app, /const NextDot = lazyPart\(\(\) => new Promise\(\(go\) => \(window\.requestIdleCallback \|\| setTimeout\)\(\(\) => go\(import\("\.\/components\/NextDot\.jsx"\)\)/, "the chunk is asked for at idle time, when the lazy element first renders");
  assert.doesNotMatch(app, /^import .*NextDot|^import .*nextStepsNow/m, "never a static import: not startup JavaScript");
  assert.match(app, /k === "tasks" && <NextDot tab=\{active\} \/>/);
  const dot = read("src/components/NextDot.jsx").replace(/\/\/.*$/gm, "");
  assert.match(dot, /aria-label=\{tr\("Next step"\)\}/);
  assert.match(dot, /width: 6, height: 6/);
  assert.doesNotMatch(dot, /onClick|autoFocus|\.focus\(|animation|transition|setTimeout|setInterval|aria-live|role="alert"/);
  assert.match(read("src/styles/app.css"), /\.ge-tasks-btn \{ position: relative;/);
});

test("Find: the suggestion leads an empty box or a search for next / what now, the box still opens on the first found tool (Enter as before), and the line runs the Tasks row's own route", () => {
  const src = read("src/components/StartDialogsFind.jsx");
  assert.match(src, /const asks = !q\.trim\(\) \|\| \/\^\(next\|what now/);
  assert.match(src, /\(lead \? \[lead, \.\.\.ranked\] : ranked\)/, "the suggestion is the first line");
  assert.match(src, /const start = lead \? 1 : 0, sel = /, "the selection starts after it");
  assert.match(src, /go\(found\[sel\]\)/);
  assert.match(src, /if \(c\.kind === "next"\) \{ setObjective\(c\.step\.row\); runAct\(c\.step\.act, store\); setOpen\(false\); return; \}/);
  assert.match(src, /const need = c\.kind === "next" \? null : statusOf\(c, store\)/, "a suggestion is not a tool that needs data");
});
