// TASKS.csv #5900, #5918, #5919 (review of 2026-12-27) — Layout's side panel: a number typed for one element belongs to that element, also when the next one is pressed before Enter; the
// arrow keys on the panel's tabs leave the element where it is; a legend set to "— none —" stays so, also when its rows are a drill plan's. The whole module is drawn, on the real store.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules/.cache");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const heard = { keydown: new Set() }, onWindow = { addEventListener: (k, f) => (heard[k] ||= new Set()).add(f), removeEventListener: (k, f) => heard[k]?.delete(f) };
const mock = () => ({ style: {}, dataset: {}, scrollTop: 0, clientWidth: 900, clientHeight: 700, offsetWidth: 900, offsetHeight: 700, getBoundingClientRect: () => ({ left: 0, top: 0, right: 900, bottom: 700, width: 900, height: 700 }), addEventListener() {}, removeEventListener() {}, contains: () => true, matches: () => false, querySelector: () => null, querySelectorAll: () => [], focus() {}, blur() {}, setAttribute() {}, removeAttribute() {}, closest: () => null });
Object.assign(globalThis, onWindow, { window: globalThis, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, requestAnimationFrame: (f) => setTimeout(f, 0), cancelAnimationFrame: clearTimeout, getComputedStyle: () => ({ getPropertyValue: () => "" }), matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} }; globalThis.IntersectionObserver ||= globalThis.ResizeObserver; globalThis.MutationObserver ||= globalThis.ResizeObserver;
const document = globalThis.document = { ...mock(), documentElement: { ...mock(), dir: "ltr", lang: "en" }, body: mock(), head: mock(), activeElement: null, createElement: () => ({ ...mock(), getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? (s) => ({ width: String(s).length * 6 }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } }) }), createTextNode: mock, getElementById: () => null, fonts: { ready: Promise.resolve(), load: async () => [], addEventListener() {}, removeEventListener() {} } };
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-layout5900-")), out = path.join(dir, "m.mjs");
test.after(() => rmSync(dir, { recursive: true, force: true }));
writeFileSync(out, (await build({ stdin: { contents: 'export { default as Layout } from "./src/modules/LayoutModule.jsx"; export { StoreProvider, useStore } from "./src/lib/store.jsx";', resolveDir: root, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".jpg": "dataurl", ".webp": "dataurl", ".css": "empty", ".wasm": "empty", ".woff2": "empty", ".ttf": "empty" },
  logLevel: "error", define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } })).outputFiles[0].contents);
const M = await import(pathToFileURL(out)), h = React.createElement;

const PX = 96 / 25.4, plan = { id: "plan", type: "drillplan", x: 300, y: 60, w: 300, h: 200, scale: 5000, centre: { x: 500, y: 500 } };
const key5 = [["Hole trace", "#111111"], ["Collar", "#222222"]];
const sheet = () => [{ id: "title", type: "title", text: "A", x: 40, y: 40, w: 200 }, { id: "leg", type: "legend", x: 60, y: 300, items: key5, title: "Legend" }, { id: "leg2", type: "legend", x: 400, y: 300, items: key5, title: "Other" }, { id: "bar", type: "scale", x: 60, y: 600, w: 200, meters: 100 }, { id: "bar2", type: "scale", x: 400, y: 600, w: 200, meters: 100 }];
const opened = []; test.afterEach(() => { document.activeElement = null; while (opened.length) opened.pop()(); }); // the store's timers
async function open(elements) {
  const store = {}; function Probe() { store.now = M.useStore(); return null; }
  let r; await act(async () => { r = TestRenderer.create(h(M.StoreProvider, null, h(Probe), h(M.Layout, { active: true })), { createNodeMock: mock }); });
  opened.push(() => act(() => r.unmount()));
  const wait = () => act(async () => { await new Promise((f) => setTimeout(f, 60)); });
  await wait();
  let id; await act(async () => { [id] = store.now.addLayoutPages([{ name: "P", elements }]); store.now.switchLayoutPage(id); }); await wait();
  const el = (k) => store.now.layoutPages.find((p) => p.id === id).elements.find((e) => e.id === k);
  const page = () => r.root.find((n) => n.type === "div" && n.props.className === "ge-layout-page"), on = (k) => (k ? r.root.find((n) => typeof n.type === "string" && n.props["data-el-id"] === k) : page());
  const box = (name) => r.root.findAll((n) => n.type === "input" && String(n.props["aria-label"]).startsWith(name))[0];
  // the browser's order: the press goes down through the page and up from the element, what it changed is drawn, and only then the box that had the cursor loses it
  const press = async (k, more = {}) => {
    const e = { button: 0, clientX: 5, clientY: 5, ctrlKey: false, metaKey: false, target: {}, currentTarget: {}, preventDefault() {}, stopPropagation() {}, ...more };
    await act(async () => { page().props.onMouseDownCapture?.(e); }); await act(async () => { on(k).props.onMouseDown(e); });
    const a = document.activeElement; if (a) await act(async () => { a.blur(); });
    await act(async () => { for (const f of [...(heard.mouseup || [])]) f({ clientX: 5, clientY: 5 }); });
  };
  const typeIn = async (name, v) => {
    await act(async () => { box(name).props.onChange({ target: { value: v } }); });
    const at = { tagName: "INPUT", blur() { document.activeElement = null; const b = box(name); b?.props.onBlur({ target: { value: b.props.value } }); } }; document.activeElement = at; // a box taken off the page writes nothing
  };
  return { el, press, typeIn, box, r, wait };
}
const mm = (px) => Math.round((px / PX) * 10) / 10;

test("#5900 a number typed for an element, then a press on another: the first has it, the other is as it was", async () => {
  const L = await open([plan, ...sheet()]);
  for (const [from, name, k, to] of [["leg", "Legend width (mm)", "w", "leg2"], ["leg2", "Legend height (mm)", "h", "title"], ["title", "X (mm)", "x", "bar"], ["bar", "X (mm)", "x", "plan"], ["plan", "W (mm)", "w", "bar2"], ["bar2", "Y (mm)", "y", "leg"]]) {
    await L.press(from); const other = L.el(to);
    await L.typeIn(name, "77"); await L.press(to);
    assert.equal(mm(L.el(from)[k]), 77, `${name} of ${from}`); assert.deepEqual(L.el(to), other, `${to} is as it was`);
  }
  await L.press("bar"); await L.typeIn("Scale length", "250"); await L.press("bar2"); assert.deepEqual([L.el("bar").meters, L.el("bar2").meters], [250, 100], "the boxes under the place too");
});

test("#5900 a press on the empty page, or Ctrl+click on a second element, keeps the number typed too", async () => {
  const L = await open(sheet());
  await L.press("leg"); await L.typeIn("Legend width (mm)", "81"); await L.press(null); assert.equal(mm(L.el("leg").w), 81);
  await L.press("title"); await L.typeIn("Y (mm)", "33"); await L.press("bar", { ctrlKey: true }); assert.equal(mm(L.el("title").y), 33); assert.equal(L.el("bar").y, 600);
});

test("#5900 an entry that is no number stays with the element it was typed for: the next one's box is clean", async () => {
  const L = await open(sheet().map((e) => (e.id === "leg2" ? { ...e, x: 60 } : e))); // the same X: the box has no new number to show
  await L.press("leg"); await L.typeIn("X (mm)", "12 mm"); await L.press("leg2");
  assert.equal(L.box("X (mm)").props.value, String(mm(60))); assert.equal(L.box("X (mm)").props["aria-invalid"], undefined); assert.equal(L.el("leg").x, 60);
});

test("#5918 an arrow key that the panel's tabs have taken does not move the element; one that nobody took does", async () => {
  const L = await open(sheet()); await L.press("title"); document.activeElement = { tagName: "BUTTON" };
  const key = (more) => act(async () => { for (const f of [...heard.keydown]) f({ key: "ArrowRight", preventDefault() {}, target: {}, ...more }); });
  await key({ defaultPrevented: true }); assert.equal(L.el("title").x, 40);
  await key({ defaultPrevented: false }); assert.equal(mm(L.el("title").x - 40), 1);
 
});

test("#5919 a legend whose rows are the drill plan's follows it until it is set to none; none stays, and the plan can be chosen again", async () => {
  const L = await open([plan, { ...sheet()[1], items: [] }]);
  const list = () => L.r.root.findAll((n) => n.type === "select" && n.props.className === "tl-source")[0], pick = (v) => act(async () => { list().props.onChange({ target: { value: v } }); });
  await L.press("leg"); await pick("plan:plan"); assert.equal(list().props.value, "plan:plan");
  const load = L.r.root.findAllByType("button").find((b) => /Reload|rows/i.test(JSON.stringify(b.children.map((c) => (typeof c === "string" ? c : ""))) + (b.props.title || "") + (b.props["aria-label"] || "")));
  assert.ok(load, "the button that takes the plan's rows"); await act(async () => { load.props.onClick({}); }); await L.wait();
  assert.ok(L.el("leg").items.length, "the plan's rows");
  await pick("plan:plan"); await pick(""); assert.equal(list().props.value, "", "none holds"); assert.equal(L.el("leg").planId, null);
  await L.press("plan"); await L.press("leg"); assert.equal(list().props.value, "", "and after another element was looked at");
  await pick("plan:plan"); assert.equal(list().props.value, "plan:plan");
});
