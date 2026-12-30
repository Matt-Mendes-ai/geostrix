// TASKS.csv #6046 (3) — on a strip log a track's heading does not touch the range under it, and the highest grades are written whole inside their
// track: the white box behind the number covers the bar's end (a sliver of the bar right of "53" looked like a cut number). Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import TestRenderer from "react-test-renderer";
import { build, stop } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkTemp } from "./helpers/mkTemp.mjs";

globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
const saved = {};
globalThis.localStorage = { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = String(v); }, removeItem: (k) => { delete saved[k]; } };
const watching = new Set();
globalThis.ResizeObserver = class { constructor(f) { this.f = f; } observe() { watching.add(this); } disconnect() { watching.delete(this); } };

const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "src"), cache = path.join(here, "..", "node_modules", ".cache");
const STUBS = {
  "store.jsx": "const s = { customLayers: [], codeDictionary: undefined, project: {} }; export const useStore = () => s;",
  "useFocusTrap.js": "export const useFocusTrap = () => {};",
  "useEscapeKey.js": "export const useEscapeKey = () => {};",
  "thumbs.js": "export const loadThumb = (r) => { (globalThis.__loads ??= []).push(r.rel); return Promise.resolve(); }; export const peekThumb = () => null;",
  "rootAccess.js": "const ok = () => 'ok'; export const useRootAccess = () => ok; export const grantFolder = () => {}; export const locateFolder = () => {};",
};
async function load(file) {
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-sl6046-")), "c.mjs");
  const r = await build({ entryPoints: [path.join(src, "components", file)], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent",
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
    plugins: [{ name: "parts", setup(b) { // the modules that need a real page
      for (const [name, code] of Object.entries(STUBS)) b.onLoad({ filter: new RegExp("[\\\\/]" + name.replace(".", "\\.") + "$") }, () => ({ loader: "js", contents: code }));
    } }] });
  writeFileSync(out, r.outputFiles[0].text);
  await stop();
  return import(pathToFileURL(out).href);
}
const act = TestRenderer.act;

const log = (more = {}) => ({ holeId: "DH-1", collars: [{ hole_id: "DH-1", x: 0, y: 0, z: 100, length: 200 }], layers: {}, assays: [], assayElements: [], colorFor: () => "#888", onClose: () => {}, ...more });

import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";

const WIDE = 0.62; // Exo 2's equal-width digit, em
const assays = [[0, 2, 0.02], [2, 4, 0.4], [50, 52, 3], [100, 102, 263], [140, 141, 120]].map(([from, to, v]) => ({ hole_id: "DH-1", from, to, values: { Au: v } }));
const sg = [[0, 10, 2.7], [10, 20, 6.918], [20, 30, 1.8]].map(([from, to, value]) => ({ hole_id: "DH-1", from, to, value }));

test("#6046 (3) the window's log, which the sheet prints: headings clear of the ranges, the top grades whole", async () => {
  const { default: StripLog } = await load("StripLog.jsx");
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(StripLog, log({ layers: { sg }, assays, assayElements: [{ symbol: "Au", unit: "g/t" }] }))); });
  const texts = r.root.findAll((n) => n.type === "text"), said = (n) => (typeof n === "string" ? n : (n?.children || []).filter((c) => c.type !== "title").map(said).join(""));
  const heads = texts.filter((n) => n.props.fontWeight === "600" && n.props.textAnchor === "middle"), density = heads.find((n) => said(n).startsWith("Density"));
  assert.ok(density, "the density track is drawn");
  const range = texts.filter((n) => n.props.x === density.props.x && /^[\d.]+–6\.918$/.test(said(n))).sort((p, q) => p.props.y - q.props.y)[0];
  const lines = density.findAll((n) => n.type === "tspan").length, last = density.props.y + (lines - 1) * (density.props.fontSize + 1);
  assert.ok(last + 0.24 * density.props.fontSize + 1 <= range.props.y - 0.73 * range.props.fontSize, "the heading touches its range");
  for (const h of heads) assert.ok(h.props.y - 0.75 * h.props.fontSize >= 1, `${said(h)}: over the top`);
  for (const value of ["263", "120"]) {
    const g = r.root.find((n) => n.type === "g" && n.children.length === 2 && n.children[0].type === "rect" && said(n.children[1]) === value), [box, text] = g.children.map((c) => c.props);
    const frame = r.root.findAll((n) => n.type === "rect" && n.props.fill === "none" && n.props.stroke === "#dde1e6").map((n) => n.props).find((f) => f.x < text.x && f.x + f.width > text.x), edge = frame.x + frame.width;
    assert.ok(edge - (Number(box.x) + box.width) <= 0.01 && box.x + box.width <= edge + 0.01, `${value}: the bar shows right of the number`);
    assert.ok(edge - text.x >= 3, `${value}: against the track's edge`);
    assert.ok(text.x - value.length * 10 * WIDE >= box.x, `${value}: wider than its box`);
  }
  await act(async () => r.unmount());
});

test("#6046 (3) the atlas log's top grades cover the bar's end too", () => {
  const { svg } = buildStripLogSvgMarkup({ holeId: "DH-1", collars: [{ hole_id: "DH-1", x: 0, y: 0, z: 100, length: 200 }], layers: {}, assays, assaySymbols: ["Au"], elementUnits: { Au: "g/t" } });
  const m = /<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="12" fill="#ffffff" fill-opacity="0.85"\/><text x="([\d.]+)"[^>]*>263</.exec(svg), end = Number(m[1]) + Number(m[2]);
  const bars = [...svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"[^>]*fill="#c9863d"/g)].map((b) => Number(b[1]) + Number(b[2]));
  assert.ok(end >= Math.max(...bars), "the bar shows right of the number");
  assert.ok(end - Number(m[3]) >= 3);
});
