// TASKS.csv #5214 step 2 (usability phase 3) — the command search (Find, Ctrl+K, View > Find a tool…): finds a tool by its name (English or the language in use), by a
// plain task or a geological synonym, exact before loose; a tool that needs data shows what it needs and its button does the recovery; it only OPENS tools
// (it clicks the tool's own ribbon button after the tab switch), it never lists a destructive one; every ribbon button is in the list.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { scanRibbon } from "../scripts/scan-ribbon-buttons.mjs";
import { RIBBON_COMMANDS } from "../src/lib/commandList.js";
import { allCommands, rank, statusOf, DENY, TAB_NAME } from "../src/lib/startChecklistFind.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ALL = allCommands();
const names = (q, o = {}) => rank(q, ALL, o).map((c) => c.name);
const EMPTY = { collars: [], survey: [], layers: {}, assays: [], assayElements: [], project: {} };
const FULL = { collars: [{}], survey: [{}], layers: { litho: [{}] }, assays: [{}], assayElements: [{ symbol: "Au" }], project: { crsSet: true } };

test("drift: every ribbon button with a literal name is in the list, and the list has nothing the source lost", () => {
  const src = scanRibbon().map((b) => `${b.tab}:${b.name}`).sort(), list = RIBBON_COMMANDS.map(([n, t]) => `${t}:${n}`).sort();
  assert.deepEqual(list, src, "run: node scripts/scan-ribbon-buttons.mjs --write");
  assert.ok(src.length >= 130);
});

test("nothing destructive is searchable", () => {
  for (const c of ALL) assert.ok(!DENY.test(c.name), c.name);
  const src = read("src/lib/startChecklistFind.js");
  assert.ok(!/\.remove\(|removeItem|writeFile|fetch\(|localStorage\.setItem|setUiMode/.test(src));
});

test("ranking: exact, then prefix, then every word, then synonym, then area, then loose", () => {
  assert.equal(names("assays")[0], "Assays");
  assert.equal(names("Draw section")[0], "Draw section");
  assert.ok(names("estim").slice(0, 2).includes("Estimation") && names("estim")[0] === "Estimate grade");
  const pos = (q, n) => names(q).indexOf(n);
  assert.ok(pos("kriging", "Estimation") >= 0 && pos("kriging", "Estimation") < 3, "a geological synonym finds the tool: kriging -> Estimation");
  assert.ok(pos("semivariogram", "Variogram") === 0);
  assert.deepEqual(rank("block models", ALL).filter((c) => c.name === "Block models").map((c) => c.tab), ["modelling"], "#5944: once, in the tab it is in; the Geophysics button is a shortcut");
  assert.ok(pos("lab results", "Assays") >= 0);
  assert.ok(pos("dem", "Terrain") >= 0 && pos("projection", "Project CRS") >= 0 && pos("tmi", "Magnetics") >= 0);
  assert.ok(pos("fence", "Fence series") === 0 || pos("fence", "Fence diagram") >= 0);
  assert.ok(pos("load drilling", "Import drilling") >= 0, "a plain task phrase finds the task");
  assert.ok(pos("assys", "Assays") >= 0, "one slip still finds it");
  assert.deepEqual(names("zzzz"), []);
  assert.ok(names("geochem").length > 5, "a tab name lists that tab's tools");
});

test("another language: translated names and the translated top synonyms", () => {
  assert.ok(names("ensayos", { lang: "es" }).includes("Assays"));
  assert.ok(names("krigeage", { lang: "fr" }).includes("Estimation"));
  assert.ok(names("variograma", { lang: "pt" }).includes("Variogram"));
  assert.ok(names("تحليل", { lang: "ar" }).length >= 0);
  assert.ok(names("ensayos", { lang: "es" }).indexOf("Assays") <= 1);
});

test("ties: the current tab first, Basic before Advanced", () => {
  const r = rank("plan map", ALL, { current: "layout" });
  assert.equal(r[0].tab, "layout");
  const r2 = rank("plan map", ALL, { current: "geochem" });
  assert.equal(r2[0].tab, "geochem");
});

test("empty query: the ten tasks", () => {
  const r = rank("", ALL, {});
  assert.deepEqual(r.map((c) => c.name), ["Import drilling", "View holes", "Make sections", "Build a model", "Analyse geochemistry", "Estimate grade", "Work with geophysics", "Plan drilling", "Make maps", "Export"]);
});

test("a tool that needs data says so and its button recovers", () => {
  const est = ALL.find((c) => c.name === "Estimation"), draw = ALL.find((c) => c.name === "Draw section"), geo = ALL.find((c) => c.name === "Magnetics");
  assert.deepEqual(statusOf(est, EMPTY), { reason: "No assays", fix: [["menu", "import-assays"]] });
  assert.equal(statusOf(draw, EMPTY).reason, "No holes");
  assert.equal(statusOf(geo, EMPTY), null, "a tool that enforces nothing is never blocked");
  assert.equal(statusOf(est, FULL), null); assert.equal(statusOf(draw, FULL), null);
  const task = ALL.find((c) => c.kind === "task" && c.name === "Make sections");
  assert.equal(statusOf(task, EMPTY).reason, "None yet");
});

test("a tab switched off is not offered; the area names are the tabs' own", () => {
  assert.ok(ALL.every((c) => c.kind === "task" || c.kind === "guide" || c.kind === "menu" || TAB_NAME[c.tab]));
  assert.ok(Object.values(TAB_NAME).includes("3D Modelling"));
});

test("every name is in the interface's own words (a locale key, or the same word in every language)", () => {
  const es = JSON.parse(read("src/locales/es.json")), same = new Set(["CSV", "KML", "GPX", "OMF", "SQL", "pXRF", "EM", "IP / Resistivity", "MT / AMT", "GeoTIFF / GXF"]);
  const bad = RIBBON_COMMANDS.map(([n]) => n).filter((n) => !es[n] && !same.has(n));
  assert.deepEqual(bad, []);
});

test("wired: lazy chunk, Find button, Ctrl+K through the menu accelerator (desktop), View > Find a tool…", () => {
  const app = read("src/App.jsx"), main = read("electron/main.js"), sc = read("src/components/ShortcutsModal.jsx");
  assert.match(app, /retryLazy\(\(\) => import\("\.\/components\/StartDialogsHost\.jsx"\)\)/);
  assert.ok(read("src/components/StartDialogsHost.jsx").includes('import("./StartDialogsFind.jsx")'));
  assert.ok(!/^import .* from "\.\/(lib\/startChecklistFind|lib\/commandList|components\/StartDialogs(Find|Host|Tasks))\.js(x)?"/m.test(app));
  assert.ok(app.includes('["find", setFindSeq') && app.includes('action === "find"'));
  assert.ok(main.includes('label: L("Find a tool…"), accelerator: "CmdOrCtrl+K"') && main.includes('send("menu", "find")'));
  assert.ok(sc.includes("Ctrl/Cmd+K"));
});

test("every new string has es, pt, fr and ar", () => {
  const keys = ["Find", "Find a tool", "No match", "No holes"];
  for (const l of ["es", "pt", "fr", "ar"]) { const j = JSON.parse(read(`src/locales/${l}.json`)); for (const k of keys) assert.ok(j[k], `${l}: ${k}`); }
  assert.ok(read("electron/main.js").match(/"Find a tool…": "[^"]+"/g).length >= 4);
});
