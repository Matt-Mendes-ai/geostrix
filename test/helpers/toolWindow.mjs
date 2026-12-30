// TASKS.csv #5779 — a tool's window mounted in a test: the real component on a small store (state the test gives; any setX(v | fn) writes it), without focus trap or Escape.
import React from "react";
import TestRenderer from "react-test-renderer";
import { build, stop } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkTemp } from "./mkTemp.mjs";

globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "..", "src"), cache = path.join(here, "..", "..", "node_modules", ".cache");
const STORE = `const g = (globalThis.__toolStore ??= { s: {}, l: new Set() });
  const put = (k, v) => { g.s = { ...g.s, [k]: typeof v === "function" ? v(g.s[k]) : v }; g.l.forEach((f) => f()); };
  export const useStartProjectJob = () => null, useSetTaskProgress = () => () => {};
  export function useStore() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => { g.l.add(f); return () => g.l.delete(f); }, []);
    return new Proxy(g.s, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? (v) => put(k[3].toLowerCase() + k.slice(4), v) : k === "getProjectToken" ? () => ({ key: 1 }) : undefined) }); }`;
// #6044: the report's zips land in __reports, its emails in __mails as [subject, body], what is copied in __copies
const MAIL = ` export const SUPPORT_EMAIL = "support@geostrix.com"; export const problemReportInfo = async () => ({ app: "9.9.9" }); export const showReportFile = async () => ({ ok: true });
  export const saveProblemReport = async (bytes, name) => { globalThis.__reports.push({ bytes, name }); return { ok: true, path: "C:/Downloads/" + name, name }; }; export const emailSupport = async (...m) => { if (globalThis.__mailFails) return { ok: false, error: "The email is too long to open." }; globalThis.__mails.push(m); return { ok: true }; };
  export const copyText = async (t) => { if (globalThis.__copyFails) return { ok: false, error: "The clipboard is locked." }; (globalThis.__copies ??= []).push(t); return { ok: true }; };`;
const NONE = "export const useFocusTrap = () => {}; export const useEscapeKey = () => {}; export const useTouchedDraft = () => [() => {}, () => {}]; export const keptFor = async () => false; export const useProjectDraft = () => {}; export const useLeaveGuard = (close) => close;";

// file: under src/components; saved: calls to saveFile land in saves as { name, text }
export async function loadWindow(file) {
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-window-")), "w.mjs");
  const r = await build({ entryPoints: [path.join(src, "components", file)], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent",
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
    plugins: [{ name: "parts", setup(b) {
      b.onResolve({ filter: /\.wasm\?url$/ }, (x) => ({ path: x.path, namespace: "wasm" })); b.onLoad({ filter: /./, namespace: "wasm" }, () => ({ loader: "js", contents: "export default \"\";" }));
      b.onLoad({ filter: /[\\/]lib[\\/]store\.jsx$/ }, () => ({ loader: "jsx", contents: STORE }));
      b.onLoad({ filter: /[\\/]lib[\\/](useFocusTrap|useEscapeKey|leaveGuard)\.js$/ }, () => ({ loader: "js", contents: NONE }));
      b.onLoad({ filter: /[\\/]lib[\\/]desktop\.js$/ }, () => ({ loader: "js", contents: "export const safeFileName = (s) => String(s); export const saveFile = async (o) => { (globalThis.__saves ??= []).push(o); return { ok: true, path: o.name }; }; export const desktop = null; export const canReadGpkgInPlace = () => false, tabSiblingShapefile = async () => null, gpkgIndex = async () => null, gpkgRead = async () => null, EXPORT_RESULT_EVENT = 'geostrix-export-result'; export const isDesktop = () => false; export const fetchWebLayerUrl = (u) => globalThis.__webFetch(u), cancelledError = () => new Error(\"cancelled\"), isCancelledError = () => false;" + MAIL }));
    } }] });
  writeFileSync(out, r.outputFiles[0].text);
  await stop();
  return import(pathToFileURL(out).href);
}

const mounted = new Set();
export function closeWindows() { for (const r of mounted) TestRenderer.act(() => r.unmount()); mounted.clear(); } // for test.afterEach: a window left open keeps its timers
export const wait = (ms = 20) => TestRenderer.act(async () => { await new Promise((q) => setTimeout(q, ms)); });
export async function openWindow(element, store = {}) {
  globalThis.__toolStore ??= { s: {}, l: new Set() }; globalThis.__toolStore.s = store; globalThis.__saves = [];
  let r; await TestRenderer.act(async () => { r = TestRenderer.create(typeof element === "function" ? React.createElement(element) : element); }); mounted.add(r);
  await wait();
  const words = (n) => (typeof n === "string" ? n : (n?.children || []).map(words).join("")), norm = (s) => s.replace(/\s+/g, " ").trim();
  const host = (f) => r.root.findAll((n) => typeof n.type === "string" && f(n));
  const nameOf = (n) => n.props["aria-label"] || norm(words(n)) || "";
  const named = (type, name) => { // a control by its own name, else by the label around it
    const all = host((n) => n.type === type && (name instanceof RegExp ? name.test(nameOf(n)) : nameOf(n) === name)); if (all.length) return all;
    return host((n) => n.type === "label" && (name instanceof RegExp ? name.test(norm(words(n))) : norm(words(n)).startsWith(name))).flatMap((l) => l.findAll((x) => x.type === type));
  };
  const one = (type, name) => { const l = named(type, name); if (!l.length) throw new Error(`no ${type} "${name}" in: ${words(r.root).slice(0, 900)}`); return l[0]; };
  return {
    root: r.root, text: () => norm(words(r.root)), host, named, one, words: (n) => norm(words(n)), store: () => globalThis.__toolStore.s, saves: () => globalThis.__saves,
    has: (attr, value) => host((n) => attr in n.props && (value === undefined || n.props[attr] === value)),
    click: async (name, type = "button") => { const b = one(type, name); if (b.props.disabled) throw new Error(`"${name}" is disabled`); await TestRenderer.act(async () => { b.props.onClick({ preventDefault() {}, stopPropagation() {} }); }); await wait(); },
    tick: async (name) => { const b = one("input", name); await TestRenderer.act(async () => { b.props.onChange({ target: { checked: !b.props.checked, value: b.props.value } }); }); await wait(); },
    set: async (name, value, type = "select") => { const b = one(type, name); await TestRenderer.act(async () => { b.props.onChange({ target: { value }, currentTarget: { value } }); }); await TestRenderer.act(async () => { b.props.onBlur?.({ target: { value } }); }); await wait(); },
    act: async (fn) => { await TestRenderer.act(async () => { fn(); }); await wait(); },
  };
}
