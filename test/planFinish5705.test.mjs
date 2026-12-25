// TASKS.csv #5705 — the framed plan map as approved: notes in the box, results along the traces, an inset for crowded drilling, section lines,
// a collar and trace key, and names that never touch. Made-up holes and assays only.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { planSheet } from "../src/lib/layoutSheets.js";
import { sheetFrameRects } from "../src/lib/sheetFrame.js";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkdtempSync(path.join(here, "..", "node_modules", ".cache", "gs-plan5705-"));
const out = path.join(dir, "dpe.bundle.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "DrillPlanElement.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "js", ".jsx": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const M = await import(pathToFileURL(out).href);
const React = (await import("react")).default;
const { renderToStaticMarkup } = await import("react-dom/server");
test.after(() => rmSync(dir, { recursive: true, force: true }));

const presets = [500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
const A4 = { size: "a4", orientation: "landscape" };
// two ids far apart and a knot of twelve holes too tight to name
const spread = [{ hole_id: "DH-001", x: 500000, y: 6000900 }, { hole_id: "DH-002", x: 500900, y: 6000000 }];
const knot = Array.from({ length: 40 }, (_, i) => ({ hole_id: `KNOT-${100 + i}`, x: 500100 + (i % 8) * 3, y: 6000100 + Math.floor(i / 8) * 3 }));
const collars = [...spread, ...knot].map((c) => ({ z: 100, length: 60, azimuth: 90, dip: -60, ...c }));
const sheet = (over = {}) => planSheet({ format: A4, credit: "Made-up data.", collars, presets, stamp: 7, framed: 2, ...over }).elements;
const svg = (el, more = {}) => renderToStaticMarkup(React.createElement(M.default, { el, collars, gridCaption: "UTM 9N", ...more }));

test("#5705 (1) a framed plan's notes are not on the map: they are the box's, with the count in full", () => {
  const el = sheet().find((e) => e.type === "drillplan"), drawn = svg(el);
  for (const words of ["hole(s) without a label", "Grid ", "Traces "]) assert.ok(!drawn.includes(words), `"${words}" is drawn over the map`);
  const d = M.planDrawingOf(el, collars), notes = M.planNotes(el, d);
  const missing = d.labels.missed.length;
  assert.ok(missing > 10, `the knot leaves names out (${missing})`);
  assert.match(notes, /^Grid \d[\d,]* m$/m);
  assert.match(notes, /Traces straight from each collar/);
  assert.ok(notes.includes(`${missing} hole(s) without a label: `), notes);
  // a page saved before has no `framed`: its notes stay on its map
  const { framed, ...old } = el;
  const before = svg(old);
  for (const words of ["hole(s) without a label", "Grid ", "Traces "]) assert.ok(before.includes(words), `the older plan lost "${words}"`);
});

test("#5705 (1) the box has a text for the notes, above the facts and below the key, and the page fills it", () => {
  for (const orientation of ["landscape", "portrait"]) {
    const format = { size: "a4", orientation }, els = sheet({ format, legendItems: [["Au (g/t)", "#000"], ["1", "#999"], ["2", "#900"]] });
    const notes = els.find((e) => e.id === "sheetnotes_7"), facts = els.find((e) => e.id === "sheetfacts_7"), key = els.find((e) => e.id === "legend_7"), north = els.find((e) => e.id === "north"), { box } = sheetFrameRects(format);
    assert.equal(notes.text, "{plannotes}");
    assert.ok(notes.x >= box.x && notes.x + notes.w <= box.x + box.w && notes.y >= box.y && notes.y + 50 <= box.y + box.h, `${orientation}: the notes stand in the box`);
    if (orientation === "landscape") { assert.ok(key.y + key.h <= notes.y, "the key runs into the notes"); assert.ok(notes.y + 8 * 14 <= facts.y, "eight lines of notes stay above the facts"); }
    else assert.ok(notes.x + notes.w <= key.x && notes.x >= north.x + 54, "a strip holds the notes beside the arrow");
  }
  const el = sheet().find((e) => e.type === "drillplan");
  assert.match(M.planNotesFor({ els: [el], collars }), /without a label/);
  assert.equal(M.planNotesFor({ els: [], collars }), "");
});

// two inclined holes with made-up gold: one with a high interval, one all low
const two = [{ hole_id: "G1", x: 500000, y: 6000000, z: 100, length: 100, azimuth: 90, dip: -45 }, { hole_id: "G2", x: 500000, y: 6000300, z: 100, length: 100, azimuth: 90, dip: -45 }];
const rows = [["G1", 0, 10, 0.1], ["G1", 10, 20, 0.2], ["G1", 20, 30, 8], ["G1", 30, 40, 1], ["G2", 0, 50, 0.05]].map(([hole_id, from, to, Au]) => ({ hole_id, from, to, values: { Au } }));
const assayElements = [{ symbol: "Au", unit: "g/t" }];
const ui = { assayVisible: true, assayDisplayElements: ["Au"], assayStyle: { Au: { breaks: [{ max: 0.5, color: "#112233" }, { max: 5, color: "#445566" }, { max: 8, color: "#aa0000" }] } } };

test("#5705 (2) the results lie along the traces in the 3D View's classes, and the key lists them", () => {
  const results = M.planResultsChoice(ui);
  assert.deepEqual(results, { sym: "Au", breaks: ui.assayStyle.Au.breaks });
  const el = planSheet({ format: A4, collars: two, presets, stamp: 7, framed: 2, results }).elements.find((e) => e.type === "drillplan");
  assert.deepEqual(el.results, results);
  const d = M.planDrawingOf(el, two, rows, assayElements);
  assert.deepEqual(d.results.map((r) => r.colour), ["#112233", "#445566", "#aa0000"], "low classes first, so the high ones lie on top");
  assert.equal((d.results[0].d.match(/M/g) || []).length, 2, "two low intervals that touch are one mark, per hole");
  const drawn = svg(el, { collars: two, assays: rows, assayElements });
  for (const colour of ["#112233", "#445566", "#aa0000"]) assert.ok(drawn.includes(`stroke="${colour}"`), `no mark in ${colour}`);
  const items = M.planResultItems(el, d, rows, assayElements);
  assert.equal(items[0][0], "Au (g/t)");
  assert.deepEqual(items.slice(1).map((i) => i[1]), ["#112233", "#445566", "#aa0000"]);
});

test("#5705 (2) no element chosen, none shown, no classes or no assays: plain traces and no key lines", () => {
  for (const state of [null, {}, { ...ui, assayVisible: false }, { ...ui, assayDisplayElements: [] }, { ...ui, assayStyle: {} }]) assert.equal(M.planResultsChoice(state), null, JSON.stringify(state));
  const el = planSheet({ format: A4, collars: two, presets, stamp: 7, framed: 2, results: M.planResultsChoice(ui) }).elements.find((e) => e.type === "drillplan");
  const d = M.planDrawingOf(el, two);
  assert.deepEqual(d.results, []);
  assert.deepEqual(M.planResultItems(el, d, null, assayElements), []);
  // a cut-off under which the 3D View hides values hides them here too
  const cut = { ...el, results: { ...el.results, minCutoff: 0.5 } };
  assert.deepEqual(M.planDrawingOf(cut, two, rows, assayElements).results.map((r) => r.colour), ["#445566", "#aa0000"]);
});
