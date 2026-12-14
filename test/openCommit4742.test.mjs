// TASKS.csv #4742 (audit GS-114) — through the real store: Open waits (the picker, the decode) and then put the project beside the tabs as they
// were when it was asked, so a tab changed meanwhile could vanish, or a new edit came back marked saved.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar, wait } from "./helpers/saveHarness.mjs";

let picked;
globalThis.window.desktop.openFile = () => new Promise((ok) => { picked = ok; });
const file = (name, id = name) => ({ ok: true, filePath: `C:/p/${name}.geostrix.json`, name: `${name}.geostrix.json`, content: JSON.stringify({ project: { name }, collars: collar(id) }) });
// what each tab holds: the shown one from the live state, the others from their stored payload
const tabs = (m) => m.s.workspaceTabs.map((t) => [t.id === m.s.activeTabId ? m.s.collars[0]?.hole_id : t.payload?.collars?.[0]?.hole_id, t.id === m.s.activeTabId ? m.s.activeTabDirty : !!t.dirty]);

test("a new tab edited while the picker is up: every tab keeps its own work", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    let p; await m.run(() => { p = m.s.openProject(); });
    await m.run(() => m.s.newWorkspaceTab(), 60);
    await m.run(() => m.s.setCollars(collar("B")));
    await m.run(() => picked(file("D")), 300);
    await p;
    assert.deepEqual(tabs(m), [["A", true], ["B", true], ["D", false]]);
  } finally { await m.unmount(); }
});

test("a saved project edited while the picker is up stays unsaved", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    const s = await m.save(); await answer(m, { filePath: "C:/p/A.geostrix.json" }); await s.done;
    let p; await m.run(() => { p = m.s.openProject(); });
    await m.run(() => m.s.setCollars(collar("A2")));
    await m.run(() => picked(file("D")), 300);
    await p;
    assert.deepEqual(tabs(m), [["A2", true], ["D", false]]);
  } finally { await m.unmount(); }
});

test("two opens at once: the unsaved project and both files are there; the same file twice is one tab", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    let p; await m.run(() => { p = Promise.all([m.s.openProject(file("D")), m.s.openProject(file("E"))]); }, 400);
    await m.run(async () => wait(50)); await p;
    assert.deepEqual(tabs(m), [["A", true], ["D", false], ["E", false]]);
    let q; await m.run(() => { q = Promise.all([m.s.openProject(file("F")), m.s.openProject(file("F"))]); }, 400);
    await m.run(async () => wait(50));
    assert.deepEqual((await q).map((r) => !!r.alreadyOpen), [false, true]);
    assert.equal(m.s.workspaceTabs.length, 4);
  } finally { await m.unmount(); }
});
