// TASKS.csv #5779 (Matt, 2026-12-27: "yes, give the whole Correlation panel the new look") — Section correlation on light grey with a white card per step; the three steps,
// their questions, controls and order are the ones of before.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules/.cache"), h = React.createElement;
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-corr5779-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "m.mjs");
writeFileSync(out, (await build({ stdin: { contents: 'export { default as Pane } from "./src/modules/viewer/panes/CorrelationPane.jsx"; export { default as Contacts } from "./src/components/SurfaceGeologyProjection.jsx";', resolveDir: root, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "@phosphor-icons/react"], loader: { ".js": "jsx" }, logLevel: "error",
  define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' } })).outputFiles[0].contents);
const { Pane, Contacts } = await import(pathToFileURL(out).href);
const off = () => {}, ring = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]];
const map = { id: "m", name: "Map", geomType: "polygon", styleField: "UNIT", categories: [], features: [{ attributes: { UNIT: "A" }, parts: [ring] }, { attributes: { UNIT: "B" }, parts: [ring.map(([x, y]) => [x + 100, y])] }] };
const html = renderToStaticMarkup(h("div", null, h(Pane, { SurfaceGeologyProjection: Contacts, collars: [{ hole_id: "H1" }], emptyPaneHint: (s) => s, litho_units: ["A"], mapConstraint: null, mapLayers: [map], mcodesPane: (focus) => `jobs:${focus}`,
  paneHeader: (t) => t, projectMapContact: off, setFenceOpen: off, setMapConstraint: off, surfaceStructures: [], terrain: {}, toolPane: "correlation" })));

test("one white card per step on the grey ground, one shown at a time", () => {
  assert.match(html, /<div class="gs-steps" data-step-pane="correlation"[^>]* data-tiles=""/);
  assert.deepEqual([...html.matchAll(/data-step-body="(\w+)"( hidden="")? class="tl-card"/g)].map((m) => m[1] + (m[2] ? " hidden" : "")), ["fence", "intervals hidden", "contacts hidden"]);
});

test("the steps, their words and Map contacts' controls are those of before, in their order", () => {
  const words = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  const order = ["1 Fence", "Which panel?", "Fence / panel diagram…", "Connect intervals of one unit.", "jobs:correlate", "Take a mapped contact underground.", "Map (by UNIT)", "A | B — 100 m", "Snap tolerance", "Dip from outcrop measurements of type:", "Search radius", "Otherwise dip", "Depth below surface", "Project contact to depth", "Use this contact in the next implicit model run"];
  let at = -1; for (const w of order) { const i = words.indexOf(w, at + 1); assert.ok(i > at, `${w} after what stood before it`); at = i; }
  assert.doesNotMatch(html.slice(html.indexOf('data-step-body="contacts"')), /gs-btn--primary/);
});
