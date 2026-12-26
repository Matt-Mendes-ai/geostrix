// The real store (esbuild bundle, react-test-renderer) over a fake desktop bridge whose writes are held until the test answers them
// (TASKS.csv #4639-#4646, audit 04). After test/recoveredTab3638.test.mjs.
import { mkTemp } from "./mkTemp.mjs"; // #5782
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// disk: path -> text; autosave: the recovery file's text (kept over mount(), as over a restart)
export const fake = { pending: [], log: [], disk: new Map(), autosave: null, clears: 0, writes: 0, failWrites: 0, failClears: 0, readGate: null, kept: [] };
const held = (entry) => new Promise((resolve) => fake.pending.push({ ...entry, resolve }));
globalThis.window = globalThis;
// the save text is built a field per task (projectPartsSliced): a 0 ms timer waits 15 ms on Windows, so a whole build takes seconds
const timeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => (ms ? timeout(fn, ms, ...a) : setImmediate(fn, ...a));
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window.confirm = () => true;
// the app's own confirm dialog (lib/confirmDialog.js): answered yes, and what it asked is kept
globalThis.__geostrixConfirm = { host: (req) => { fake.log.push(req.message); req.resolve(req.kind === "confirm" ? true : req.choices?.some((c) => c.value === "discard") ? "discard" : null); }, waiting: [], started: false, expired: false };
// the desktop's parts write (electron/main.js "autosave-write-parts"): switched on by a test
const parts = new Map();
export const writeParts = async ({ order, changed, reset }) => {
  if (reset) parts.clear();
  for (const [k, v] of Object.entries(changed || {})) parts.set(k, v);
  const missing = order.filter((k) => !parts.has(k));
  if (missing.length) return { ok: false, missing };
  fake.writes++; fake.autosave = `{${order.map((k) => `${JSON.stringify(k)}:${parts.get(k)}`).join(",")}}`;
  return { ok: true };
};
globalThis.window.desktop = {
  saveFile: (o) => held({ via: "saveFile", ...o }),
  saveFileTo: (o) => held({ via: "saveFileTo", ...o }),
  autosaveWrite: async ({ content }) => { fake.writes++; if (fake.failWrites > 0) { fake.failWrites--; return { ok: false, error: "ENOSPC: no space left" }; } fake.autosave = content; return { ok: true }; },
  autosaveRead: async () => { await fake.readGate; return fake.autosave != null ? { ok: true, content: fake.autosave } : { ok: false }; },
  autosaveClear: async () => { fake.clears++; if (fake.failClears > 0) { fake.failClears--; return { ok: false, error: "EPERM: the file is in use" }; } fake.autosave = null; parts.clear(); return { ok: true }; },
  autosaveQuarantine: async (o) => { if (fake.autosave == null) return { ok: false }; fake.kept.push(fake.autosave); if (!o?.keep) fake.autosave = null; return { ok: true, unreadable: `C:/userData/autosave.unreadable-${fake.kept.length}.json` }; },
  setDirtyState: () => {},
};

const here = path.dirname(fileURLToPath(import.meta.url));
const cache = path.join(here, "..", "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-save4639-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "store.bundle.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "..", "src", "lib", "store.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform",
  external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { StoreProvider, useStore } = await import(pathToFileURL(out).href);

// the autosave's 60 s timer, taken so a test fires it itself
const timers = [];
const realSetInterval = globalThis.setInterval;
export async function mount() {
  const ref = { s: null };
  function Probe() { ref.s = useStore(); return null; }
  let r, tick = null;
  globalThis.setInterval = (fn, ms, ...a) => { if (ms === 60000) { tick = fn; timers.push(fn); return 0; } return realSetInterval(fn, ms, ...a); };
  try {
    await act(async () => { r = TestRenderer.create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
    await act(async () => { await wait(20); });
  } finally { globalThis.setInterval = realSetInterval; }
  const run = async (fn, ms = 30) => { let v; await act(async () => { v = fn(); await wait(ms); }); return v; };
  const m = {
    get s() { return ref.s; },
    run,
    // a save asked for and left waiting (run() would await its promise): { done }
    save: async (opts) => {
      let p, answered = false; const before = fake.pending.length;
      await run(() => { p = m.s.saveProject(opts); p.then(() => { answered = true; }, () => { answered = true; }); }, 150);
      // on a loaded machine the text may not be built yet: wait for the write (or the save's own answer), 5 s at most
      for (let i = 0; i < 100 && !answered && fake.pending.length === before; i++) await run(() => {}, 50);
      return { done: p };
    },
    tick: (ms = 120) => run(() => tick(), ms),
    tickNow: () => tick(), // without waiting: the build goes on a piece at a time
    unmount: () => act(() => r.unmount()),
  };
  return m;
}

export const collar = (id) => [{ hole_id: id, x: 1, y: 2, z: 3, azimuth: 0, dip: 60, length: 50 }];
export const tabOf = (m, id) => m.s.workspaceTabs.find((t) => t.id === id);
export const activeTab = (m) => tabOf(m, m.s.activeTabId);
export const holeIn = (content) => JSON.parse(content).collars[0]?.hole_id;
// answer the oldest held write (or the i-th): ok writes the text to the fake disk
export async function answer(m, { ok = true, filePath, error, i = 0 } = {}) {
  const [w] = fake.pending.splice(i, 1);
  if (!w) throw new Error("no write is waiting");
  const dest = filePath || w.filePath;
  if (ok) fake.disk.set(dest, w.content);
  await m.run(() => w.resolve(ok ? { ok: true, filePath: dest } : { ok: false, error: error || "disk full" }), 60);
  return w;
}
export function reset() { fake.pending.length = 0; fake.log.length = 0; fake.disk.clear(); fake.autosave = null; fake.clears = 0; fake.writes = 0; fake.failWrites = 0; fake.failClears = 0; fake.readGate = null; fake.kept.length = 0; parts.clear(); delete globalThis.window.desktop.autosaveWriteParts; }
