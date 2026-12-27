// TASKS.csv #5779 group 17 (Matt, 2026-12-27) — Group as Mineralization in one window: the layers, what Merge and Replace each give, and both actions in the foot.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-mn5779-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "mn.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/components/GroupMineralsModal.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse", "three"], logLevel: "silent", loader: { ".js": "jsx", ".css": "empty" } }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { default: Modal } = await import(pathToFileURL(out).href);

const off = () => {}, words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const layer = (id, name, unit, rows) => ({ id, name, unit, color: "#888", rows: rows.map(([hole_id, from, to, value]) => ({ hole_id, from, to, value })) });
const PY = layer("a", "Pyrite", "%", [["H1", 0, 5, 3], ["H1", 5, 10, 1], ["H2", 0, 5, 2]]), SP = layer("b", "Sphalerite", "%", [["H1", 0, 5, 4]]), ZERO = layer("c", "Galena", "%", [["H1", 0, 5, 0]]), PPM = layer("d", "Barite", "ppm", [["H1", 0, 5, 20]]);
const draw = (customLayers, mnlgy = [], more = {}) => renderToStaticMarkup(React.createElement(Modal, { customLayers, mnlgy, ids: null, ctx: {}, onClose: off, ...more }));
const foot = (html) => [...html.matchAll(/<button[^>]*class="(gs-btn[^"]*)"[^>]*>([^<]*)<\/button>/g)].map(([tag, cls, name]) => [name, /--primary/.test(cls), / disabled=""/.test(tag)]).filter(([name]) => /^(Cancel|Replace|Merge|Group)$/.test(name));

test("with a Mineralization layer: a box for Merge, one for Replace, and both in the foot with Merge in gold", () => {
  const html = draw([PY, SP], [{ hole_id: "H3", from: 0, to: 5, value: "GN", extra: 2 }]), said = words(html);
  assert.match(said, /Layers Pyrite % Sphalerite % Merge with the Mineralization layer Minerals 3 Intervals 4 Holes 3 Replace the Mineralization layer Minerals 2 Intervals 3 Holes 2 The layers, afterwards Hide Remove Cancel Replace Merge$/);
  assert.deepEqual(foot(html), [["Cancel", false, false], ["Replace", false, false], ["Merge", true, false]]);
  assert.match(html, /aria-pressed="true"[^>]*>Hide</);
  assert.ok(!html.includes('role="tab"'), "no steps");
});

test("one mineral under two names is one in Merge's count, and is named (#5892)", () => {
  const said = words(draw([PY, SP], [{ hole_id: "H1", from: 0, to: 5, value: "py", extra: 2 }]));
  assert.match(said, /Merge with the Mineralization layer Minerals 2 /);
  assert.match(said, /Holes 2 Read as one mineral: py = Pyrite\. Merge · One mineral, two per cents: the larger kept in 1 intervals\. The layers, afterwards/);
});

test("with no Mineralization layer: one box and one gold button", () => {
  const html = draw([PY, SP]);
  assert.match(words(html), /Sphalerite % Mineralization Minerals 2 Intervals 3 Holes 2 The layers, afterwards Hide Remove Cancel Group$/);
  assert.deepEqual(foot(html), [["Cancel", false, false], ["Group", true, false]]);
});

test("what is wrong with the pick stands under the list, the figures wait and so do the actions", () => {
  const html = draw([PY, PPM], [{ hole_id: "H3", from: 0, to: 5, value: "GN", extra: 2 }]), said = words(html);
  assert.match(said, /Barite ppm Per cent layers only; not in per cent: ppm\. Merge with the Mineralization layer Minerals — Intervals — Holes —/);
  assert.deepEqual(foot(html), [["Cancel", false, false], ["Replace", false, true], ["Merge", true, true]]);
  assert.match(words(draw([PY, SP], [], { ids: ["a"] })), /Tick at least two layers\. Mineralization Minerals —/);
  assert.match(words(draw([ZERO, { ...ZERO, id: "e", name: "Pyrite" }])), /No mineral above zero\./);
});

test("one mineral with two per cents: said under the figures, for Merge alone when only the older layer brings the second (#5892)", () => {
  const LINE = "One mineral, two per cents: the larger kept in 1 intervals\\.", PY2 = layer("f", "py", "%", [["H1", 0, 5, 7]]), html = (...a) => words(draw(...a));
  assert.match(html([PY, SP], [{ hole_id: "H1", from: 0, to: 5, value: "py", extra: 2 }]), new RegExp(`Read as one mineral: py = Pyrite\\. Merge · ${LINE} The layers, afterwards`));
  assert.match(html([PY, PY2]), new RegExp(`Read as one mineral: [^.]*\\. ${LINE} The layers, afterwards`), "no Mineralization layer: no action to name");
  assert.match(html([PY, PY2], [{ hole_id: "H3", from: 0, to: 5, value: "GN", extra: 2 }]), new RegExp(`\\. ${LINE} The layers, afterwards`), "the same for both: said once");
  assert.doesNotMatch(html([PY, SP], [{ hole_id: "H3", from: 0, to: 5, value: "GN", extra: 2 }]), /two per cents/);
  assert.doesNotMatch(html([PY, PPM, PY2]), /two per cents/, "nothing while the pick cannot be grouped");
});
