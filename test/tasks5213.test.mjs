// TASKS.csv #5213 (usability phase 2) — the Tasks list: ten goals (#5217 B5 added two), each row says what the project holds and its button does a real action
// the app already has (the same module-action / menu routes, so Basic tools stays Basic); a missing need turns the button into the recovery;
// the chosen task is kept across module changes (objective) and cleared by a project switch; all of it behind a lazy import.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { TASKS, taskRows, exportChoices, objective, setObjective, clearObjective, onObjective, objectiveRow } from "../src/lib/startChecklistTasks.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const rows = (s) => Object.fromEntries(taskRows(s).map((r) => [r.id, r]));
const EMPTY = { collars: [], survey: [], layers: {}, assays: [], assayElements: [], project: {} };
const FULL = { collars: [{ hole_id: "A" }, { hole_id: "B" }], survey: [{}, {}, {}], layers: { litho: [{ value: "BAS" }, { value: "GRN" }], geophys_pts: [{ _src: "g.csv" }] }, assays: [{}], assayElements: [{ symbol: "Au" }, { symbol: "Cu" }], project: { crsSet: true } };

test("ten tasks, in Matt's order, with the approved names", () => {
  assert.deepEqual(TASKS.map((t) => t.label), ["Import drilling", "View holes", "Make sections", "Build a model", "Analyse geochemistry", "Estimate grade", "Work with geophysics", "Plan drilling", "Make maps", "Export"]);
  assert.deepEqual(taskRows(EMPTY).map((r) => r.id), TASKS.map((t) => t.id));
});

test("an empty project: every task that needs data turns its button into the recovery, and says what is missing", () => {
  const r = rows(EMPTY);
  assert.equal(r.import.ok, true); assert.equal(r.import.btn, "Add");
  for (const id of ["view", "sections", "model", "export"]) { assert.equal(r[id].ok, false, id); assert.deepEqual(r[id].act, r.import.act, `${id} recovers through Add data`); assert.equal(r[id].btn, "Add"); }
  assert.equal(r.view.status, "None yet");
  assert.equal(r.geochem.status, "No assays"); assert.deepEqual(r.geochem.act, [["menu", "import-assays"]]);
  assert.equal(r.grade.status, "No assays"); assert.deepEqual(r.grade.act, [["menu", "import-assays"]]);
});

test("a full project: each task opens its real tool by an existing route", () => {
  const r = rows(FULL);
  assert.deepEqual(r.import.act, [["module", "open-start-dialog"]]);
  assert.deepEqual(r.view.act, [["menu", "module-viewer"]]);
  assert.deepEqual(r.sections.act, [["menu", "section-guide"]]);
  assert.deepEqual(r.model.act, [["menu", "module-viewer"], ["module", "guided-open", { tool: "start" }]]);
  assert.deepEqual(r.geochem.act, [["menu", "module-geochem"]]);
  assert.deepEqual(r.grade.act, [["menu", "module-modelling"], ["module", "open-pane", { pane: "gradeEst" }]]);
  assert.deepEqual(r.maps.act, [["menu", "module-maps"]]);
  assert.equal(r.view.status, "2 holes"); assert.equal(r.geochem.status, "2 elements");
  assert.equal(r.sections.btn, "Draw"); assert.equal(r.view.btn, "Open");
  for (const x of Object.values(r)) assert.equal(x.ok, true, x.id);
});

test("logs and CRS: model mentions missing rock logs; maps asks for the coordinate system only when it is unset", () => {
  const noLogs = { ...FULL, layers: {} };
  assert.equal(rows(noLogs).model.ok, true, "the Model guide says what a model lacks; it also builds from assays alone"); assert.equal(rows(noLogs).model.status, "No logs"); assert.equal(rows(noLogs).model.btn, "Open");
  const noCrs = { ...FULL, project: { crsSet: false } };
  assert.equal(rows(noCrs).maps.status, "No CRS"); assert.deepEqual(rows(noCrs).maps.act, [["menu", "set-epsg"]]);
  assert.equal(rows({ ...FULL, project: { crsSet: false, localGrid: true } }).maps.ok, true);
  assert.equal(rows({ ...FULL, project: {} }).maps.ok, true); // an older project with no flag
});

test("no route changes the mode, switches a tab on its own or writes anything: only menu / module-action steps", () => {
  for (const s of [EMPTY, FULL]) for (const r of taskRows(s)) for (const st of r.act) { assert.ok(st[0] === "menu" || st[0] === "module", r.id); assert.ok(!/ui-?mode|simple|advanced/i.test(JSON.stringify(st))); }
  const src = read("src/lib/startChecklistTasks.js");
  assert.ok(!/setUiMode|saveUiMode|localStorage\.setItem|fetch\(|writeFile/.test(src));
});

test("Export lists the four existing export actions", () => {
  assert.deepEqual(exportChoices().map((c) => c.act), ["export-pdf", "export-omf", "export-kmz", "export-geoh5"]);
});

test("the objective is kept until cleared; a row to go back to exists", () => {
  clearObjective(); assert.equal(objective(), null);
  const seen = []; const off = onObjective((o) => seen.push(o));
  setObjective("sections"); assert.equal(objective(), "sections");
  assert.equal(objectiveRow("sections", FULL).id, "sections");
  assert.equal(objectiveRow("sections", EMPTY).ok, false);
  assert.equal(objectiveRow("nope", FULL), null);
  clearObjective(); off();
  assert.deepEqual(seen, ["sections", null]);
  setObjective("nope"); assert.equal(objective(), null); // an unknown task is not kept
});

test("lazy and wired: the UI is a lazy chunk; App has the button, the menu case and the start card opens it; main.js has View > Tasks", () => {
  const app = read("src/App.jsx"), main = read("electron/main.js"), start = read("src/components/StartDialogs.jsx");
  assert.match(app, /React\.lazy\(\(\) => import\("\.\/components\/StartDialogsHost\.jsx"\)\)/);
  assert.ok(read("src/components/StartDialogsHost.jsx").includes('import("./StartDialogsTasks.jsx")'));
  assert.ok(!/import .* from "\.\/lib\/tasks\.js"/.test(app) && !/import .* from "\.\/components\/StartDialogsTasks\.jsx"/.test(app), "no eager import");
  assert.ok(app.includes('action === "tasks"'));
  assert.ok(app.includes("`data-${k}-btn`") && app.includes('["tasks", setTasksSeq'));
  assert.ok(main.includes('sendMenuWithGesture("tasks")') || main.includes('send("menu", "tasks")'));
  assert.ok(start.includes("data-start-tasks") && !start.includes("Model: the green Model button") && !start.includes("Sheet: Layout > Sheets"));
});

test("every new string has es, pt, fr and ar", () => {
  const keys = ["Tasks", "Task: {name}", "None yet", "No logs", "No assays", "No CRS", "{n} elements", "Import drilling", "View holes", "Make sections", "Build a model", "Analyse geochemistry", "Estimate grade", "Make maps", "Export"];
  for (const l of ["es", "pt", "fr", "ar"]) { const j = JSON.parse(read(`src/locales/${l}.json`)); for (const k of keys) assert.ok(j[k], `${l}: ${k}`); }
});

test("rock logs held as a columnar Table count without building rows", () => {
  const t = { ...FULL, layers: { litho: { __table: 1, length: 5, keys: [], cols: {}, nested: null } } };
  assert.equal(rows(t).model.status, "2 holes");
  assert.equal(rows({ ...FULL, layers: { litho: { __table: 1, length: 0, keys: [], cols: {}, nested: null } } }).model.status, "No logs");
});

test("a module action sent after a tab switch waits for the switch (the 3D view resets its pane when its mode changes)", async () => {
  const { runSteps, SETTLE_MS } = await import("../src/lib/startChecklistTasks.js");
  const got = [];
  globalThis.window = { dispatchEvent: (e) => { got.push(e.type + ":" + (e.detail?.action ?? e.detail)); return true; } };
  globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  runSteps([["module", "open-start-dialog"]]);
  assert.deepEqual(got, ["geostrix-module-action:open-start-dialog"]); // no switch: at once
  got.length = 0;
  runSteps([["menu", "module-modelling"], ["module", "open-pane", { pane: "gradeEst" }]]);
  assert.deepEqual(got, ["geostrix-menu-gesture:module-modelling"]);
  await new Promise((r) => setTimeout(r, SETTLE_MS + 60));
  assert.deepEqual(got, ["geostrix-menu-gesture:module-modelling", "geostrix-module-action:open-pane"]);
  delete globalThis.window; delete globalThis.CustomEvent;
});
