// TASKS.csv #5664 (Codex error guidance review EG03) — a save for a close whose backup failed offered Save As, but did not wait for what that
// gave: a second failure was not said.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, answer, activeTab } from "./helpers/saveHarness.mjs";

// a project on a file, changed since; Save on close, whose write fails for want of a backup (the harness answers the Save As question yes)
async function closing() {
  reset();
  const m = await mount();
  await m.run(() => m.s.setCollars(collar("A")));
  const saved = await m.save(); await answer(m, { filePath: "C:/p/A.geostrix.json" }); await saved.done;
  await m.run(() => m.s.setCollars(collar("B")));
  let done, result;
  await m.run(() => { done = m.s.saveAllForClose().then((v) => { result = v; }); }, 150);
  const next = async () => { for (let i = 0; i < 100 && !fake.pending.length && result === undefined; i++) await m.run(() => {}, 50); return fake.pending[0]; };
  assert.equal((await next()).via, "saveFileTo");
  const first = fake.pending.shift();
  await m.run(() => first.resolve({ ok: false, backupFailed: true, filePath: first.filePath, error: "Backup failed" }), 60);
  assert.equal((await next()).via, "saveFile", "Save As is offered");
  return { m, result: async () => { await m.run(() => done, 60); return result; }, retry: async (res) => { const w = fake.pending.shift(); await m.run(() => w.resolve(res), 100); } };
}

test("the Save As fails too: said, and the work stays open and unsaved", { timeout: 60000 }, async () => {
  const { m, result, retry } = await closing();
  try {
    await retry({ ok: false, error: "No space left on device" });
    assert.equal(await result(), false);
    assert.ok(fake.log.some((t) => String(t).includes("No space left on device")), "the second error is said");
    assert.equal(m.s.activeTabDirty, true);
  } finally { await m.unmount(); }
});

test("the Save As is cancelled: the close does not go on, and nothing more is said", { timeout: 60000 }, async () => {
  const { m, result, retry } = await closing();
  try {
    const said = fake.log.length;
    await retry({ ok: false, canceled: true });
    assert.equal(await result(), false);
    assert.equal(fake.log.length, said);
    assert.equal(m.s.activeTabDirty, true);
  } finally { await m.unmount(); }
});

test("the Save As works: the project is on disk and the close goes on", { timeout: 60000 }, async () => {
  const { m, result, retry } = await closing();
  try {
    await retry({ ok: true, filePath: "C:/q/A.geostrix.json" });
    assert.equal(await result(), true);
    assert.equal(activeTab(m).filePath, "C:/q/A.geostrix.json");
    assert.equal(m.s.activeTabDirty, false);
  } finally { await m.unmount(); }
});

test("changed again while the Save As was open: not closed", { timeout: 60000 }, async () => {
  const { m, result, retry } = await closing();
  try {
    await m.run(() => m.s.setCollars(collar("C")));
    await retry({ ok: true, filePath: "C:/q/A.geostrix.json" });
    assert.equal(await result(), false);
    assert.equal(m.s.activeTabDirty, true);
  } finally { await m.unmount(); }
});
