// TASKS.csv #4747 — the store's undo history itself, rendered: the first edit after an Undo ends the old Redo branch at once. Made-up values.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-undo4747-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
const entry = path.join(dir, "entry.jsx"), out = path.join(dir, "bundle.mjs");
writeFileSync(entry, `export { StoreProvider, useStore } from ${abs("src/lib/store.jsx")};\n`);
writeFileSync(out, buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent", loader: { ".json": "json" } }).outputFiles[0].text);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { StoreProvider, useStore } = await import(pathToFileURL(out).href);
const React = (await import("react")).default, { create, act } = (await import("react-test-renderer")).default;

async function mount() {
  const ref = { store: null };
  const Probe = () => { ref.store = useStore(); return null; };
  let tree;
  await act(async () => { tree = create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
  const run = async (fn) => { await act(async () => { fn(ref.store); }); };
  const name = () => ref.store.collars[0]?.hole_id ?? null;
  const set = (id) => run((s) => s.setCollars([{ hole_id: id, x: 0, y: 0, z: 0 }]));
  return { ref, wait, run, name, set, close: () => act(async () => tree.unmount()) };
}
const SETTLE = 650; // past the 500 ms quiet period

// A -> B committed, undone to A, then C
async function branched(t) {
  await t.set("A"); await t.wait(SETTLE); await t.set("B"); await t.wait(SETTLE);
  await t.run((s) => s.undo()); await t.wait(20);
  assert.equal(t.name(), "A");
  await t.set("C");
}

test("#4747 a new edit ends the Redo branch before and after the quiet period", async () => {
  const t = await mount();
  await branched(t);
  assert.equal(t.ref.store.canRedo, false, "at once");
  await t.run((s) => s.redo()); assert.equal(t.name(), "C");
  await t.wait(SETTLE); await t.run((s) => s.redo()); assert.equal(t.name(), "C");
  await t.close();
});

test("#4747 undone at once, Redo brings back the new edit and not the abandoned one", async () => {
  const t = await mount();
  await branched(t);
  await t.run((s) => s.undo()); await t.wait(20); assert.equal(t.name(), "A");
  await t.run((s) => s.redo()); await t.wait(20); assert.equal(t.name(), "C");
  await t.run((s) => s.redo()); await t.wait(20); assert.equal(t.name(), "C");
  assert.equal(t.ref.store.canRedo, false);
  await t.close();
});

// TASKS.csv #4748 — an update that lands right after an Undo / Redo (before any timer turn) is an edit of its own, not part of the replay
async function abc(t) { for (const id of ["A", "B", "C"]) { await t.set(id); await t.wait(SETTLE); } }
for (const [when, how] of [["in the same tick", (f) => f()], ["from a promise callback", (f) => Promise.resolve().then(f)]]) {
  for (const after of ["Undo", "Redo"]) {
    test(`#4748 an update ${when} right after ${after}: one Undo goes back to what ${after} showed`, async () => {
      const t = await mount();
      await abc(t);
      // Undo shows B from C; for Redo, go back to A first so that Redo shows B too
      if (after === "Redo") { for (let i = 0; i < 2; i++) { await t.run((s) => s.undo()); await t.wait(20); } }
      // both inside one act: the second update is there before any timer turn
      await act(async () => { t.ref.store[after.toLowerCase()](); await how(() => t.ref.store.setCollars([{ hole_id: "D", x: 0, y: 0, z: 0 }])); });
      await t.wait(SETTLE);
      assert.equal(t.name(), "D");
      assert.equal(t.ref.store.canRedo, false);
      await t.run((s) => s.undo()); await t.wait(20);
      assert.equal(t.name(), "B");
      await t.close();
    });
  }
}

test("#4748 a replay alone is no step: Undo and Redo walk A, B, C", async () => {
  const t = await mount();
  await abc(t);
  const seen = [];
  for (const op of ["undo", "undo", "redo", "redo"]) { await t.run((s) => s[op]()); await t.wait(SETTLE); seen.push(t.name()); }
  assert.deepEqual(seen, ["B", "A", "B", "C"]);
  await t.close();
});

// TASKS.csv #4749 — the first edit can be undone from the moment it is made, and the button says so
test("#4749 Undo is available at the first edit, at once; a new project has nothing to undo", async () => {
  const t = await mount();
  await t.wait(SETTLE);
  assert.equal(t.ref.store.canUndo, false);
  await t.set("A");
  assert.equal(t.ref.store.canUndo, true, "before the quiet period ends");
  await t.run((s) => s.undo()); await t.wait(20);
  assert.equal(t.name(), null);
  assert.equal(t.ref.store.canUndo, false);
  await t.set("B");
  assert.equal(t.ref.store.canUndo, true, "after undoing everything, a new branch too");
  await t.wait(SETTLE);
  assert.equal(t.ref.store.canUndo, true);
  await t.close();
});
