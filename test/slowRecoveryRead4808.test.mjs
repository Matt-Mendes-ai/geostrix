// TASKS.csv #4808 (audit GS-170) — the recovery copy is not written over or removed while it is still being read, or when it could not be.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar } from "./helpers/saveHarness.mjs";

const OLD = JSON.stringify({ project: { name: "Before the crash" }, collars: collar("OLD"), activeDirty: true, autosavedAt: 1 });
const edit = (m, id) => m.run(() => m.s.setCollars(collar(id)));

test("a slow first read: a tick and a save meanwhile leave the copy alone, and it is offered when read", { timeout: 30000 }, async () => {
  reset(); fake.autosave = OLD;
  let release; fake.readGate = new Promise((ok) => { release = ok; });
  const m = await mount();
  try {
    let found; await m.run(() => { m.s.checkAutosave().then((r) => { found = r; }); }, 100);
    await edit(m, "new"); await m.tick(250); await m.tick(250);
    const p = await m.save(); await answer(m, { filePath: "C:/p/new.geostrix.json" }); await p.done;
    assert.deepEqual([fake.autosave, fake.writes, fake.clears], [OLD, 0, 0]);
    await m.run(() => release(), 300);
    assert.equal(found.projectName, "Before the crash");
  } finally { await m.unmount(); }
});

test("a failed read: the copy is still there at the next start, after ticks and a save", { timeout: 30000 }, async () => {
  reset(); fake.autosave = OLD;
  const read = window.desktop.autosaveRead;
  window.desktop.autosaveRead = async () => ({ ok: false, error: "EIO: read failed" });
  let m = await mount();
  try {
    await m.run(async () => { await m.s.checkAutosave(); }, 200);
    await edit(m, "new"); await m.tick(250);
    const p = await m.save(); await answer(m, { filePath: "C:/p/new.geostrix.json" }); await p.done;
    assert.deepEqual([fake.autosave, fake.clears], [OLD, 0]);
  } finally { window.desktop.autosaveRead = read; await m.unmount(); }
  m = await mount();
  try {
    let found; await m.run(async () => { found = await m.s.checkAutosave(); }, 300);
    assert.equal(found.projectName, "Before the crash");
  } finally { await m.unmount(); }
});
