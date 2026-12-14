// TASKS.csv #4639 / #4640 (audit GS-19, GS-20) — a save that finishes later than it was asked: an edit made meanwhile was marked saved
// (and the recovery copy cleared), and another tab, shown by then, was renamed and marked clean. A save now belongs to the tab it was
// asked in, and marks it saved only if nothing changed in it since the text was taken.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar, activeTab, tabOf, holeIn } from "./helpers/saveHarness.mjs";

test("an edit made while the file is being written stays unsaved and keeps its recovery copy", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    const p = await m.save();
    await m.run(() => m.s.setCollars(collar("B")));
    const w = await answer(m, { filePath: "C:/p/one.geostrix.json" });
    assert.equal((await p.done).ok, true);
    assert.equal(holeIn(w.content), "A");
    assert.equal(m.s.activeTabDirty, true, "B is not in the file");
    assert.equal(fake.clears, 0, "the recovery copy is kept");
    assert.equal(activeTab(m).filePath, "C:/p/one.geostrix.json"); assert.equal(activeTab(m).name, "one"); assert.equal(m.s.project.name, "one");
    await m.tick();
    assert.equal(holeIn(fake.autosave), "B");
    const p2 = await m.save();
    const w2 = await answer(m);
    await p2.done;
    assert.equal(holeIn(w2.content), "B"); assert.equal(w2.via, "saveFileTo");
    assert.equal(m.s.activeTabDirty, false); assert.equal(fake.autosave, null, "nothing unsaved: the copy goes");
  } finally { await m.unmount(); }
});

test("a save answered after another tab is shown lands on its own tab; the shown one is untouched", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    const a = m.s.activeTabId;
    const p = await m.save();
    await m.run(() => m.s.newWorkspaceTab());
    await m.run(() => m.s.setCollars(collar("B")));
    const b = m.s.activeTabId;
    await answer(m, { filePath: "C:/p/SavedA.geostrix.json" });
    assert.equal((await p.done).ok, true);
    assert.equal(m.s.project.name, "Untitled project"); assert.equal(tabOf(m, b).name, "Untitled project"); assert.equal(tabOf(m, b).filePath, undefined);
    assert.equal(m.s.activeTabDirty, true); assert.equal(fake.clears, 0, "B is unsaved");
    assert.deepEqual([tabOf(m, a).name, tabOf(m, a).filePath, tabOf(m, a).dirty], ["SavedA", "C:/p/SavedA.geostrix.json", false]);
    await m.run(() => m.s.switchToTab(a), 80);
    assert.deepEqual([m.s.project.name, m.s.activeTabDirty, m.s.collars[0].hole_id], ["SavedA", false, "A"]);
  } finally { await m.unmount(); }
});

test("an edit in the saved tab, then a switch away: it stays unsaved in the background", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    const a = m.s.activeTabId;
    const p = await m.save();
    await m.run(() => m.s.setCollars(collar("A2")));
    await m.run(() => m.s.newWorkspaceTab());
    await answer(m, { filePath: "C:/p/SavedA.geostrix.json" });
    await p.done;
    assert.deepEqual([tabOf(m, a).name, tabOf(m, a).dirty], ["SavedA", true]);
    assert.equal(fake.clears, 0);
    await m.run(() => m.s.switchToTab(a), 80);
    assert.deepEqual([m.s.activeTabDirty, m.s.collars[0].hole_id], [true, "A2"]);
  } finally { await m.unmount(); }
});

test("a tab closed while it is being saved: the answer changes no other tab", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    const a = m.s.activeTabId;
    const p = await m.save();
    await m.run(() => m.s.newWorkspaceTab());
    await m.run(() => m.s.setCollars(collar("B")));
    const b = m.s.activeTabId;
    await m.run(() => m.s.closeWorkspaceTab(a), 60);
    await answer(m, { filePath: "C:/p/SavedA.geostrix.json" });
    await p.done;
    assert.deepEqual(m.s.workspaceTabs.map((t) => t.id), [b]);
    assert.equal(m.s.project.name, "Untitled project"); assert.equal(m.s.activeTabDirty, true); assert.equal(fake.clears, 0);
  } finally { await m.unmount(); }
});

test("away and back before the answer, unchanged: saved", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    const a = m.s.activeTabId;
    const p = await m.save();
    await m.run(() => m.s.newWorkspaceTab());
    await m.run(() => m.s.switchToTab(a), 80);
    await answer(m, { filePath: "C:/p/SavedA.geostrix.json" });
    await p.done;
    assert.deepEqual([m.s.project.name, m.s.activeTabDirty, activeTab(m).filePath], ["SavedA", false, "C:/p/SavedA.geostrix.json"]);
    assert.equal(fake.clears, 1);
  } finally { await m.unmount(); }
});

test("another tab shown while a save's question is up: nothing is written", { timeout: 30000 }, async () => {
  reset();
  fake.autosave = JSON.stringify({ project: { name: "Rec" }, collars: collar("R"), activeFilePath: "C:/p/rec.geostrix.json", autosavedAt: 1 });
  const m = await mount();
  try {
    let rec; await m.run(async () => { rec = await m.s.checkAutosave(); }, 200);
    await m.run(() => m.s.restoreAutosave(rec.data), 80);
    const a = m.s.activeTabId;
    const p = await m.save();
    assert.ok(m.s.saveChoice, "the recovered tab asks");
    await m.run(() => m.s.newWorkspaceTab());
    await m.run(() => m.s.setCollars(collar("B")));
    await m.run(() => m.s.answerSaveChoice("over"), 200);
    assert.deepEqual([(await p.done).ok, (await p.done).cancelled], [false, true]);
    assert.equal(fake.pending.length, 0);
    assert.equal(tabOf(m, a).dirty, true);
  } finally { await m.unmount(); }
});
