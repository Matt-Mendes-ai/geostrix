// TASKS.csv #4683 (audit GS-56) — through the real store: a Save finishing while the recovery copy was being built or written
// left the pre-save project as the copy; and a restore beside open work marked a tab the copy says was saved as unsaved.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar, writeParts, wait } from "./helpers/saveHarness.mjs";

const statuses = [];
globalThis.addEventListener = globalThis.addEventListener || (() => {});
globalThis.dispatchEvent = (e) => { if (e.type === "geostrix:autosaved") statuses.push(e.detail); return true; };

test("a save finishing while the copy is being built: the old build is not written", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    const p = await m.save();
    const w = fake.pending.shift();
    await m.run(() => { m.tickNow(); w.resolve({ ok: true, filePath: "C:/p/one.geostrix.json" }); }, 250);
    await p.done;
    assert.equal(m.s.activeTabDirty, false);
    assert.equal(fake.autosave, null, "a restart now finds no copy of the unsaved past");
    await m.run(() => m.s.setCollars(collar("B")));
    await m.tick();
    assert.match(fake.autosave || "", /"B"/, "the next change is protected as ever");
  } finally { await m.unmount(); }
});

test("a write that lands after the save's clear is not reported as autosaved", { timeout: 30000 }, async () => {
  reset(); statuses.length = 0;
  let open; const gate = new Promise((r) => { open = r; });
  globalThis.window.desktop.autosaveWriteParts = async (o) => { const r = await writeParts(o); await gate; return r; };
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    await m.tick(150);
    assert.match(fake.autosave, /"A"/, "sent");
    const p = await m.save(); await answer(m, { filePath: "C:/p/one.geostrix.json" }); await p.done;
    assert.equal(fake.autosave, null);
    await m.run(async () => { open(); await wait(20); });
    assert.equal(statuses.some((s) => s.at), false, "no 'Autosaved' for a copy that is gone");
  } finally { delete globalThis.window.desktop.autosaveWriteParts; await m.unmount(); }
});

test("another tab's unsaved work is in the next copy after such a save", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    await m.run(() => m.s.newWorkspaceTab());
    await m.run(() => m.s.setCollars(collar("B")));
    const p = await m.save(); const w = fake.pending.shift();
    await m.run(() => { m.tickNow(); w.resolve({ ok: true, filePath: "C:/p/b.geostrix.json" }); }, 250);
    await p.done;
    await m.tick(150);
    const copy = JSON.parse(fake.autosave);
    assert.equal(copy.backgroundTabs[0].payload.collars[0].hole_id, "A"); assert.equal(copy.activeDirty, false, "B is saved");
  } finally { await m.unmount(); }
});
