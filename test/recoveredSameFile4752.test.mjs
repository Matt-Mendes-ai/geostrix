// TASKS.csv #4752 — through the real store: a tab restored from the recovery copy took the file it had been working on even when another
// tab had that file open, so both tabs saved over each other (a plain Save was never checked against the other tabs).
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar, activeTab, tabOf, holeIn } from "./helpers/saveHarness.mjs";

const P = "C:/p/P.geostrix.json";
const file = (hole) => JSON.stringify({ project: { name: "P" }, collars: collar(hole) });
const copy = (extra) => ({ project: { name: "P" }, collars: collar("R"), activeDirty: true, activeFilePath: "c:\\P\\p.geostrix.json", autosavedAt: 1, ...extra });
const openP = (m) => m.run(async () => { await m.s.openProject({ ok: true, content: file("A"), filePath: P }); }, 200);
const offered = async (m) => { let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 200); return r.data; };
const paths = (m) => m.s.workspaceTabs.filter((t) => t.filePath).map((t) => t.filePath);
// a plain Save of the shown tab goes to the dialog, which is told the other tab's file
async function savesAsNew(m) {
  const p = await m.save();
  assert.equal(m.s.saveChoice, null, "no 'save over it?' for a file it does not have");
  assert.deepEqual([fake.pending[0].via, fake.pending[0].avoid], ["saveFile", [P]]);
  await answer(m, { filePath: "C:/p/R.geostrix.json" }); await p.done;
  assert.equal(activeTab(m).filePath, "C:/p/R.geostrix.json");
  assert.equal(fake.disk.has(P), false, "P is not written");
}

test("restored beside the tab that has its file open: no file, and the first Save asks where", { timeout: 30000 }, async () => {
  reset(); fake.autosave = JSON.stringify(copy({ activeDirty: false }));
  const m = await mount();
  try {
    const data = await offered(m);
    await openP(m);
    await m.run(() => m.s.restoreAutosave(data), 150);
    assert.deepEqual(paths(m), [P]);
    const back = m.s.workspaceTabs.find((t) => /^Recovered/.test(t.name));
    assert.deepEqual([back.dirty, !!back.recovered], [true, false], "not saved anywhere, so it says so");
    await m.run(() => m.s.switchToTab(back.id), 150);
    await savesAsNew(m);
  } finally { await m.unmount(); }
});

test("restored into an untouched tab while another tab has the file: the same", { timeout: 30000 }, async () => {
  reset(); fake.autosave = JSON.stringify(copy({ activeDirty: false }));
  const m = await mount();
  try {
    const data = await offered(m);
    await openP(m);
    await m.run(() => m.s.newWorkspaceTab(), 150);
    await m.run(() => m.s.restoreAutosave(data), 150);
    assert.deepEqual([paths(m), m.s.collars[0].hole_id, m.s.activeTabDirty, !!activeTab(m).recovered], [[P], "R", true, false]);
    await savesAsNew(m);
  } finally { await m.unmount(); }
});

test("new work while the question waits: the recovered tab is added without the file another tab has", { timeout: 30000 }, async () => {
  reset(); fake.autosave = JSON.stringify(copy());
  const m = await mount();
  try {
    await offered(m);
    await openP(m);
    await m.run(() => m.s.setCollars(collar("A2")));
    await m.tick(250);
    assert.equal(m.s.workspaceTabs.length, 2);
    assert.deepEqual(paths(m), [P]);
  } finally { await m.unmount(); }
});

test("two tabs of one copy on the same file: only the first keeps it", { timeout: 30000 }, async () => {
  reset(); fake.autosave = JSON.stringify(copy({ backgroundTabs: [{ name: "B", filePath: P, payload: JSON.parse(file("B")) }] }));
  const m = await mount();
  try {
    const data = await offered(m);
    await m.run(() => m.s.restoreAutosave(data), 150);
    assert.deepEqual(paths(m), ["c:\\P\\p.geostrix.json"]);
    assert.equal(activeTab(m).filePath, "c:\\P\\p.geostrix.json");
  } finally { await m.unmount(); }
});

test("a restored tab whose file no other tab has keeps it, and asks before writing over it", { timeout: 30000 }, async () => {
  reset(); fake.autosave = JSON.stringify(copy());
  const m = await mount();
  try {
    const data = await offered(m);
    await m.run(() => m.s.restoreAutosave(data), 150);
    assert.deepEqual([activeTab(m).filePath, activeTab(m).recovered], ["c:\\P\\p.geostrix.json", true]);
  } finally { await m.unmount(); }
});

test("a plain Save never writes a file another tab holds, however it came to", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await openP(m);
    const a = m.s.activeTabId;
    await m.run(() => m.s.newWorkspaceTab(), 150);
    await m.run(() => m.s.setCollars(collar("B")));
    // the fake dialog ignores `avoid`: both tabs now hold P
    let p = await m.save(); await answer(m, { filePath: P }); await p.done;
    await m.run(() => m.s.switchToTab(a), 150);
    await m.run(() => m.s.setCollars(collar("A2")));
    p = await m.save();
    assert.equal(fake.pending.length, 0, "nothing is written");
    assert.deepEqual(await p.done, { ok: false, inUse: true, filePath: P });
    assert.deepEqual([holeIn(fake.disk.get(P)), m.s.activeTabDirty, tabOf(m, a).filePath], ["B", true, P]);
  } finally { await m.unmount(); }
});
