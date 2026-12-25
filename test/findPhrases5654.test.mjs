// TASKS.csv #5654 (usability review of v0.2.40) — Find gave nothing for 16 everyday phrases, and "import csv" offered only assays.
// Action words are left out when nothing matches with them; a general file request goes to Add data; zoom, samples, redo and the
// interface mode are entries; with no match the Help search is offered.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { allCommands, rank } from "../src/lib/startChecklistFind.js";
import { helpOwner } from "../src/lib/help.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ALL = allCommands();
const names = (q, o = {}) => rank(q, ALL, o).map((c) => c.name);

test("the phrases that worked still give the same first answer", () => {
  for (const [q, want] of [["import my drillholes", "Import drilling"], ["import assays", "Import assays"], ["check my data", "Data QC"], ["draw section", "Draw section"],
    ["save project", "Save project"], ["undo", "Undo"], ["add data", "Add data"], ["manual", "GeoStrix Help"], ["coordinate system", "Project CRS"]]) assert.equal(names(q)[0], want, q);
});

test("the everyday phrases find their tool", () => {
  for (const [q, want] of [["load assay file", "Import assays"], ["zoom to holes", "Zoom to the holes"], ["fit to screen", "Zoom to the holes"],
    ["set coordinate system", "Project CRS"], ["set EPSG", "Project CRS"], ["use my own files", "Add data"], ["load a sample", "Try an example"],
    ["find missing holes", "Data QC"], ["why are my holes missing", "Data QC"], ["import excel", "Add data"], ["import csv", "Add data"],
    ["All tools", "All tools"], ["Basic tools", "Basic tools"], ["open manual", "GeoStrix Help"], ["redo", "Redo"]]) assert.equal(names(q)[0], want, q);
  assert.ok(names("show gold grades").length, "show gold grades");
  assert.ok(names("import csv").includes("Import assays"));
  assert.ok(names("export a cross section").slice(0, 3).some((n) => n === "Draw section" || n === "Make sections"), String(names("export a cross section")));
});

test("action words in the four other languages", () => {
  for (const [lang, q] of [["es", "abrir manual"], ["pt", "abrir manual"], ["fr", "ouvrir manual"], ["ar", "فتح manual"]]) assert.equal(names(q, { lang })[0], "GeoStrix Help", q);
  for (const [lang, q] of [["es", "configurar epsg"], ["pt", "definir epsg"], ["fr", "définir epsg"], ["ar", "تعيين epsg"]]) assert.equal(names(q, { lang })[0], "Project CRS", q);
});

// Find ranks the open tab's tools a little higher: the phrase has to hold from every tab (the app look: "set EPSG" led with By coordinates on StrixViewer)
test("setting the CRS leads to Project CRS from every tab, in every language", () => {
  for (const current of [null, ...new Set(ALL.map((c) => c.tab).filter(Boolean))]) {
    for (const [lang, q] of [["en", "set EPSG"], ["en", "set coordinate system"], ["es", "configurar epsg"], ["pt", "definir epsg"], ["fr", "définir epsg"], ["ar", "تعيين epsg"]]) assert.equal(names(q, { lang, current })[0], "Project CRS", `${current}: ${q}`);
  }
});

test("the new entries are wired, and no match offers the Help search", () => {
  const app = read("src/App.jsx");
  for (const a of ["samples", "tools-all", "zoom-holes"]) assert.ok((a === "zoom-holes" ? read("src/modules/ViewerModule.jsx") : app).includes(a), a);
  assert.match(read("src/components/StartDialogsFind.jsx"), /openHelp\(null, q/);
  assert.match(read("src/lib/help.js"), /export function openHelp\(id = null, query/);
  assert.match(read("src/components/HelpPane.jsx"), /useState\(initialQuery\)/);
});

// seen in the app: the Find popup is itself role="dialog", and Help closes with the dialog it was opened from, so "Search the help" shut in a quarter second
test("Help opened from Find does not belong to the Find popup", () => {
  const dialog = (find) => ({ hasAttribute: (a) => find && a === "data-find" });
  const inside = (d) => ({ closest: (sel) => (sel === '[role="dialog"]' ? d : null) });
  const other = dialog(false);
  assert.equal(helpOwner(inside(dialog(true))), null);
  assert.equal(helpOwner(inside(other)), other);
  assert.equal(helpOwner(inside(null)), null);
  assert.equal(helpOwner(null), null);
  assert.match(read("src/App.jsx"), /helpOwner\(document\.activeElement\)/);
});

// seen in the app: with the empty view's card closed, "load a sample" opened a blank view (the list of samples lives in that card)
test("load a sample reopens the card that lists the samples", () => {
  assert.match(read("src/App.jsx"), /requestModuleAction\("samples"\)/);
  assert.match(read("src/modules/ViewerModule.jsx"), /useModuleAction\(\["samples"\], \(\) => setEmptyCardClosed\(false\)\)/);
});
