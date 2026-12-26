// TASKS.csv #5831 to #5835 and #5840 (c) — the strip log's window and the "⋯" menu, mounted: the menu stays inside what clips it, the enlarged
// drawing follows the window, a hidden choice is not counted as changed, the notice names the box, and the photos in sight load first.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import TestRenderer from "react-test-renderer";
import { build, stop } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
  const out = path.join(mkTemp(path.join(cache, "gs-sl5831-")), "c.mjs");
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
const words = (n) => (typeof n === "string" ? n : (n?.children || []).map(words).join(""));

const log = (more = {}) => ({ holeId: "DH-1", collars: [{ hole_id: "DH-1", x: 0, y: 0, z: 100, length: 200 }], layers: {}, assays: [], assayElements: [], colorFor: () => "#888", onClose: () => {}, ...more });

test("#5832 the enlarged drawing follows the window", async () => {
  const { default: StripLog } = await load("StripLog.jsx"), pane = { clientWidth: 1200, clientHeight: 900, scrollTop: 0 };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(StripLog, log()), { createNodeMock: (el) => (el.props.style?.overflow === "auto" && el.props.style?.flex === 1 ? pane : null) }); });
  const zoom = () => r.root.find((n) => n.type === "div" && n.props.style?.zoom != null).props.style.zoom;
  assert.equal(zoom(), 2);
  Object.assign(pane, { clientWidth: 600, clientHeight: 430 });
  await act(async () => { for (const o of watching) o.f(); });
  assert.equal(zoom(), 1);
  assert.equal(r.root.find((n) => n.props.style?.overflow === "auto" && n.props.style?.flex === 1).props.style.scrollbarGutter, "stable");
  await act(async () => r.unmount());
  assert.equal(watching.size, 0, "no observer is left");
});

test("#5833 Patterns is counted as changed only where the box is there", async () => {
  const { default: StripLog } = await load("StripLog.jsx");
  saved["geostrix.stripLog.patterns"] = "0";
  const summary = async (props) => { let r; await act(async () => { r = TestRenderer.create(React.createElement(StripLog, props)); }); const t = words(r.root.find((n) => n.type === "summary" && /Fine-tune/.test(words(n)))); await act(async () => r.unmount()); return t; };
  assert.doesNotMatch(await summary(log()), /changed/);
  assert.match(await summary(log({ layers: { litho: [{ hole_id: "DH-1", from: 0, to: 10, value: "BAS" }] } })), /1 changed: Patterns/);
  delete saved["geostrix.stripLog.patterns"];
});

test("#5834 the notice names the box by its own name", () => {
  const code = readFileSync(path.join(src, "components", "StripLog.jsx"), "utf8");
  assert.match(code, /lower Scale \(px\/m\) and send it again/);
  assert.match(code, /label=\{tr\("Scale \(px\/m\)"\)\}/);
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readFileSync(path.join(src, "locales", `${l}.json`), "utf8"));
    const notice = d["Sent to Layout. Labels print at about {pt} pt: lower Scale (px/m) and send it again."];
    assert.ok(notice?.includes(d["Scale (px/m)"]) && notice.includes("{pt}"), `${l}: ${notice}`);
  }
});

test("#5835 on an enlarged drawing the photos in sight load first", async () => {
  const { default: StripLogPhotos } = await load("StripLogPhotos.jsx");
  const rows = Array.from({ length: 30 }, (_, i) => ({ root: "r", rel: `p${i * 10}.jpg`, from: i * 10, to: i * 10 + 10 }));
  // 2 x: the pane shows 600 px, scrolled 2,000: its middle is at (2000 + 300 - 16) / 2 = 1142 figure px, 110 m down
  const scrollRef = { current: { scrollTop: 2000, clientHeight: 600 } };
  globalThis.__loads = [];
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement("svg", null, React.createElement(StripLogPhotos, { x0: 0, w: 80, sy: (d) => 40 + d * 10, rows, roots: [], scrollRef, zoom: 2 }))); });
  assert.equal(globalThis.__loads.length, 30);
  assert.equal(globalThis.__loads.at(-1), "p110.jpg", "the last asked for is served first");
  assert.match(readFileSync(path.join(src, "components", "StripLog.jsx"), "utf8"), /<StripLogPhotos [^\n]*zoom=\{zoom\}/);
  await act(async () => r.unmount());
});

test("#5831 the menu moves inside the window and whatever clips it", async () => {
  const { MoreMenu } = await load("toolParts.jsx");
  globalThis.getComputedStyle = (e) => ({ overflow: e.overflow || "visible" });
  globalThis.innerWidth = 1000;
  const open = async (left, clip = null) => {
    let r;
    await act(async () => { r = TestRenderer.create(React.createElement(MoreMenu, { title: "More" }, "x")); });
    const box = { style: {}, getBoundingClientRect: () => ({ left, right: left + 320 }) };
    const panel = clip && { overflow: "hidden", parentElement: null, getBoundingClientRect: () => ({ left: clip[0], right: clip[1] }) };
    const details = { open: true, lastChild: box, parentElement: panel };
    await act(async () => { r.root.findByType("details").props.onToggle({ currentTarget: details }); });
    await act(async () => r.unmount());
    return box.style.transform || "";
  };
  assert.equal(await open(100), "");
  assert.equal(await open(820), "translateX(-148px)"); // past the window's right edge: 1000 - 8 - 1140
  assert.equal(await open(700, [50, 940]), "translateX(-88px)"); // past the panel's
  assert.equal(await open(20, [50, 940]), "translateX(38px)"); // past its left, as in Arabic
});
