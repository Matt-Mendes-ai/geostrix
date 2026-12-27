// TASKS.csv #5429 — closing with unsaved changes offered only Quit Without Saving and Cancel; closing a project tab only OK (lose it) and Cancel. Save is offered on both, through the real store.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mount, fake, reset, answer, collar, holeIn } from "./helpers/saveHarness.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const until = async (m, ok) => { for (let i = 0; i < 100 && !ok(); i++) await m.run(() => {}, 50); assert.ok(ok(), "waited 5 s"); };
const choose = (value) => { const asked = []; globalThis.__geostrixConfirm.host = (req) => { asked.push(req); req.resolve(req.kind === "choice" ? value : undefined); }; return asked; };
const holeOf = (m, t) => (t.id === m.s.activeTabId ? m.s.collars[0]?.hole_id : t.payload?.collars?.[0]?.hole_id);
const dirty = (m) => m.s.workspaceTabs.filter((t) => (t.id === m.s.activeTabId ? m.s.activeTabDirty : t.dirty)).map((t) => holeOf(m, t));

// two changed projects, neither saved yet: B is shown
async function twoTabs() {
  reset(); choose(null);
  const m = await mount();
  await m.run(() => m.s.setCollars(collar("A")));
  await m.run(() => m.s.newWorkspaceTab(), 60);
  await m.run(() => m.s.setCollars(collar("B")));
  assert.deepEqual(dirty(m), ["A", "B"]);
  return m;
}
// the answer of a Save As dialog the person closed
const dismiss = async (m) => { const [w] = fake.pending.splice(0, 1); await m.run(() => w.resolve({ ok: false, canceled: true }), 60); };

test("Save on close saves every changed tab, each shown as it is saved", { timeout: 30000 }, async () => {
  const m = await twoTabs();
  try {
    let done, p; await m.run(() => { p = m.s.saveAllForClose(); p.then((v) => { done = v; }); });
    await until(m, () => fake.pending.length === 1);
    assert.equal(holeIn(fake.pending[0].content), "B");
    await answer(m, { filePath: "C:/p/B.geostrix.json" });
    await until(m, () => fake.pending.length === 1);
    assert.equal(holeIn(fake.pending[0].content), "A");
    assert.equal(m.s.collars[0].hole_id, "A", "the project being named is the one on screen");
    await answer(m, { filePath: "C:/p/A.geostrix.json" });
    await until(m, () => done !== undefined);
    assert.equal(done, true);
    assert.deepEqual(dirty(m), []);
  } finally { await m.unmount(); }
});

test("a dismissed Save As leaves that project unsaved and says so: the app must stay open", { timeout: 30000 }, async () => {
  const m = await twoTabs();
  try {
    let done, p; await m.run(() => { p = m.s.saveAllForClose(); p.then((v) => { done = v; }); });
    await until(m, () => fake.pending.length === 1);
    await answer(m, { filePath: "C:/p/B.geostrix.json" });
    await until(m, () => fake.pending.length === 1);
    await dismiss(m);
    await until(m, () => done !== undefined);
    assert.equal(done, false);
    assert.deepEqual(dirty(m), ["A"]);
  } finally { await m.unmount(); }
});

test("a failed write answers no", { timeout: 30000 }, async () => {
  const m = await twoTabs();
  try {
    let done, p; await m.run(() => { p = m.s.saveAllForClose(); p.then((v) => { done = v; }); });
    await until(m, () => fake.pending.length === 1);
    await answer(m, { ok: false, filePath: "C:/p/B.geostrix.json" });
    await until(m, () => done !== undefined);
    assert.equal(done, false);
    assert.equal(fake.pending.length, 0, "no further save is started");
  } finally { await m.unmount(); }
});

for (const [value, kept, writes] of [["save", ["A"], 1], ["discard", ["A"], 0], [null, ["A", "B"], 0], ["cancel", ["A", "B"], 0]]) {
  test(`closing a changed project tab: ${value ?? "Escape"}`, { timeout: 30000 }, async () => {
    const m = await twoTabs();
    try {
      const asked = choose(value);
      let p; await m.run(() => { p = m.s.closeWorkspaceTab(m.s.activeTabId); }, 200);
      assert.deepEqual(asked[0].choices.map((c) => c.value), ["cancel", "discard", "save"]);
      let written = 0;
      if (value === "save") { await until(m, () => fake.pending.length === 1); written = 1; await answer(m, { filePath: "C:/p/B.geostrix.json" }); }
      await until(m, () => m.s.workspaceTabs.length === kept.length);
      await p;
      assert.equal(written, writes);
      assert.equal(fake.pending.length, 0);
      assert.deepEqual(m.s.workspaceTabs.map((t) => holeOf(m, t)), kept);
    } finally { await m.unmount(); }
  });
}

test("Save from a tab's close that is dismissed keeps the tab", { timeout: 30000 }, async () => {
  const m = await twoTabs();
  try {
    choose("save");
    let p; await m.run(() => { p = m.s.closeWorkspaceTab(m.s.activeTabId); }, 200);
    await until(m, () => fake.pending.length === 1);
    await dismiss(m);
    await p;
    assert.deepEqual(dirty(m), ["A", "B"]);
  } finally { await m.unmount(); }
});

test("the app's close: Save is the main button, not offered from the OS box, and the window closes only on a yes", () => {
  const main = read("electron/main.js");
  assert.match(main, /\{ label: "Save", value: "save", primary: true, needsWindow: true \}/);
  assert.match(main, /const buttons = spec\.buttons\.filter\(\(b\) => !b\.needsWindow\)/);
  assert.match(main, /if \(answer === "save"\) \{ if \(!mainWindow \|\| mainWindow\.isDestroyed\(\) \|\| !\(await saveForClose\(mainWindow\)\)\) return; \}\s+else if \(answer !== "quit"\) return;/);
  assert.match(main, /const onDone = \(e, ok\) => \{ if \(e\.sender === wc\) done\(ok === true\); \};/);
  assert.match(read("electron/preload.js"), /ipcRenderer\.send\("saved-for-close", !!ok\)/);
  const app = read("src/App.jsx");
  assert.match(app, /ok = \(await saveAllForClose\(\)\) && !unsavedHeld\(\) && !\(unfinishedDrawings\(\) && await keptFor\(\[unfinishedDrawings\(\)\]\)\) [^\n]*; \} finally \{ savedForClose\(ok\); \}/);
  assert.match(app, /else if \(action === "save-for-close"\) doSaveForClose\(\)/);
  assert.match(app, /if \(go\) menuRef\.current\(action\); else if \(action === "save-for-close"\) savedForClose\(false\);/, "a table that can't be applied answers no");
});
