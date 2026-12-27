// TASKS.csv #5779 group 17 (Matt, 2026-12-27) — the Sculpt panel: the push, two boxes and the slider, the volume change in view, Apply, then Discard, Undo and Done; an edited surface says so in a short amber box.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-sc5779-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "sc.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/components/SculptPanel.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent", loader: { ".js": "jsx" } }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { default: Panel } = await import(pathToFileURL(out).href);

const off = () => {}, words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const sculpt = (more = {}) => ({ targetId: "s1", radius: 25, offset: 0, axis: "normal", anchorInfo: null, historyDepth: 0, begin: off, end: off, setRadius: off, setOffset: off, setAxis: off, apply: off, cancelAnchor: off, undo: off, ...more });
const at = (more = {}) => ({ world: { x: 458169.64, y: 6562104.61, z: 269.5 }, vertices: 26, totalVertices: 900, triangles: 40, buildMs: 2, dV: 2112.4, flipped: 0, ...more });
const draw = (surface, s) => renderToStaticMarkup(React.createElement(Panel, { surface: { id: "s1", ...surface }, sculpt: s }));
const square = (html, id) => new RegExp(`<button[^>]*data-square="${id}"[^>]*>`).exec(html)[0], box = (html, name) => new RegExp(`<input[^>]*aria-label="${name.replace(/[()]/g, "\\$&")}"[^>]*>`).exec(html)[0];

test("before the brush is placed: the offset, Apply, Discard and Undo wait; Done does not", () => {
  const html = draw({}, sculpt());
  assert.match(words(html), /^Sculpt Click the surface in the 3D view\. Push Outward Up Brush m Offset m Apply Discard Undo Done Undo lasts this session only\.$/);
  assert.doesNotMatch(box(html, "Brush (m)"), /disabled/);
  assert.match(box(html, "Offset (m)"), /disabled/);
  assert.match(html, /<button[^>]*gs-btn--primary[^>]*disabled=""/);
  assert.match(square(html, "discard"), /disabled/); assert.match(square(html, "undo"), /disabled/); assert.doesNotMatch(square(html, "done"), /disabled/);
});

test("the brush placed: where it is and the volume change in view, how it was made in the tooltip; a negative offset is allowed", () => {
  const html = draw({}, sculpt({ anchorInfo: at(), offset: "-4", historyDepth: 3 }));
  assert.match(words(html), /458,169\.6 E \/ 6,562,104\.6 N \/ 269\.5 m Push .* Volume change \+2,112 m³ Apply/);
  assert.match(html, /title="26 of 900 vertices under the brush \(40 triangles\)\./);
  assert.match(html, /title="Click elsewhere on the surface to move it\."/);
  assert.match(box(html, "Offset (m)"), /value="-4"/);
  assert.match(html, /<button[^>]*aria-label="Offset \(m\) −"(?![^>]*disabled)/, "− still steps down below zero");
  assert.match(square(html, "undo"), /title="Undo \(3\): /);
  assert.doesNotMatch(html, /<button[^>]*gs-btn--primary[^>]*disabled=""/);
});

test("triangles inside out are said above Apply; a surface with no volume shows none, the vertices then with the place", () => {
  const said = words(draw({}, sculpt({ anchorInfo: at({ flipped: 2 }), offset: "9" })));
  assert.ok(said.indexOf("2 triangles are now inside out.") > 0 && said.indexOf("2 triangles are now inside out.") < said.indexOf("Apply"));
  const held = draw({ params: { volumeWithheld: true } }, sculpt({ anchorInfo: at() }));
  assert.doesNotMatch(held, /Volume change|2,112/);
  assert.match(held, /title="Click elsewhere on the surface to move it\. 26 of 900 vertices/);
});

test("an edited surface: the count and the change in the amber box, the last edit and the rest under Details", () => {
  const edits = [{ at: "2026-12-27T09:00:00Z", axis: "normal", offsetM: 6, radiusM: 25, verticesMoved: 27, volumeBeforeM3: 146229, volumeAfterM3: 148344 }];
  const html = draw({ editCount: 1, edits }, sculpt({ targetId: null })), [seen, under] = html.split("<details");
  assert.match(words(seen), /^Sculpt Edited by hand Edits 1 Volume change \+2,115 m³$/);
  assert.match(words("<x" + under), /Details 1 manual edit after generation, so its parameters no longer describe it alone; every mesh export says so\. Last edit .* \(6 m along the normal, 25 m brush, 27 vertices\)\. .* from 146,229 m³ as generated\. The volume and tonnage are the edited mesh's\. Sculpt this surface$/);
  const piece = words(draw({ editCount: 1, edits: [{ at: "2026-12-27T09:00:00Z", kind: "piece" }] }, sculpt({ targetId: null })));
  assert.match(piece, /Volume change — Details .*\(a separate piece removed or split off\)\./);
  assert.doesNotMatch(words(draw({ editCount: 1, edits, params: { volumeWithheld: true } }, sculpt({ targetId: null }))), /Volume change|m³/);
});
