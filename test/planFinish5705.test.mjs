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
