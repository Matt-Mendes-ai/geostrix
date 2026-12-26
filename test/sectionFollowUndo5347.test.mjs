// TASKS.csv #5347 — an open section window follows Undo / Redo of its own section, keeping the lines not saved yet
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the store counts each Undo and Redo", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs5347-")), out = path.join(dir, "s.mjs");
  const require = createRequire(import.meta.url);
  fs.writeFileSync(out, buildSync({ entryPoints: [fileURLToPath(new URL("../src/lib/store.jsx", import.meta.url))], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
    external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent", loader: { ".json": "json" } }).outputFiles[0].text
    .replace(/from "(react|react\/jsx-runtime|react-dom|lucide-react|papaparse)"/g, (_m, n) => `from ${JSON.stringify(pathToFileURL(require.resolve(n)).href)}`));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { StoreProvider, useStore } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default, { create, act } = (await import("react-test-renderer")).default;
  const ref = { s: null };
  const Probe = () => { ref.s = useStore(); return null; };
  let tree;
  await act(async () => { tree = create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  const run = async (fn) => { await act(async () => { await fn(ref.s); await new Promise((r) => setTimeout(r, 700)); }); };
  try {
    assert.equal(ref.s.historySeq, 0);
    await run((s) => s.upsertSection({ id: "s", name: "A", ax: 0, ay: 0, bx: 200, by: 0, contacts: [] }));
    await run((s) => s.setSectionContacts("s", [{ id: "c", points: [{ l: 1, z: 1, x: 1, y: 0 }] }]));
    assert.equal(ref.s.historySeq, 0, "ordinary edits are not history");
    await run((s) => s.undo());
    assert.equal(ref.s.historySeq, 1);
    assert.equal(ref.s.sections[0].contacts.length, 0);
    await run((s) => s.redo());
    assert.equal(ref.s.historySeq, 2);
  } finally { await act(async () => tree.unmount()); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the viewer refreshes the open windows of the sections a step changed; the window takes the lines only when it has none unsaved", () => {
  const v = read("src/modules/ViewerModule.jsx"), w = read("src/components/SectionWindow.jsx");
  assert.match(v, /reopenSection\(s, \{ quiet: true, history: true \}\)/);
  assert.match(v, /\.\.\.\(history \? \{ history: true \} : \{\}\)/);
  assert.match(w, /if \(d\.history\) \{ if \(!linesUnsavedRef\.current\) setContacts\(d\.contacts \|\| \[\]\); setSavedKey\(contactsKey\(d\.contacts\)\); \}/);
  assert.match(w, /linesUnsavedRef\.current = sectionHasUnsaved\(contacts, savedKey, \[\]\);/);
});
