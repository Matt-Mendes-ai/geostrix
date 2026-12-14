// TASKS.csv #4641 (audit GS-21) — two saves of one project could be written at once, and the older one could land last: the file held
// the old state and the tab read as saved. The saves of a tab are now written one after the other, in the order asked (and the main
// process serializes writes per file, test/saveWriter4647).
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar, holeIn } from "./helpers/saveHarness.mjs";

const named = async (m, file) => {
  await m.run(() => m.s.setCollars(collar("start")));
  const p = await m.save();
  await answer(m, { filePath: file });
  await p.done;
};

test("the second save waits for the first; the file ends with the later state", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await named(m, "C:/p/one.geostrix.json");
    await m.run(() => m.s.setCollars(collar("first")));
    const p1 = await m.save();
    await m.run(() => m.s.setCollars(collar("second")));
    const p2 = await m.save();
    assert.equal(fake.pending.length, 1, "one write at a time for one project");
    await answer(m);
    assert.equal(m.s.activeTabDirty, true, "the file does not hold 'second' yet");
    assert.equal(fake.pending.length, 1);
    await answer(m);
    await p1.done; await p2.done;
    assert.equal(holeIn(fake.disk.get("C:/p/one.geostrix.json")), "second");
    assert.equal(m.s.activeTabDirty, false);
  } finally { await m.unmount(); }
});

test("a failed second save leaves the tab unsaved and does not block the next", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await named(m, "C:/p/one.geostrix.json");
    await m.run(() => m.s.setCollars(collar("first")));
    const p1 = await m.save();
    await m.run(() => m.s.setCollars(collar("second")));
    const p2 = await m.save();
    await answer(m);
    await answer(m, { ok: false, error: "disk full" });
    assert.equal((await p1.done).ok, true); assert.deepEqual([(await p2.done).ok, (await p2.done).error], [false, "disk full"]);
    assert.equal(holeIn(fake.disk.get("C:/p/one.geostrix.json")), "first");
    assert.equal(m.s.activeTabDirty, true);
    const p3 = await m.save();
    await answer(m); await p3.done;
    assert.equal(holeIn(fake.disk.get("C:/p/one.geostrix.json")), "second"); assert.equal(m.s.activeTabDirty, false);
  } finally { await m.unmount(); }
});

test("two projects are written independently", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await named(m, "C:/p/one.geostrix.json");
    await m.run(() => m.s.setCollars(collar("one-b")));
    const p1 = await m.save();
    await m.run(() => m.s.newWorkspaceTab());
    await m.run(() => m.s.setCollars(collar("two")));
    const p2 = await m.save();
    assert.equal(fake.pending.length, 2, "the other project does not wait");
    await answer(m, { i: 1, filePath: "C:/p/two.geostrix.json" });
    await answer(m);
    await p1.done; await p2.done;
    assert.equal(holeIn(fake.disk.get("C:/p/one.geostrix.json")), "one-b"); assert.equal(holeIn(fake.disk.get("C:/p/two.geostrix.json")), "two");
    assert.equal(m.s.activeTabDirty, false); assert.equal(m.s.workspaceTabs.some((t) => t.id !== m.s.activeTabId && t.dirty), false);
  } finally { await m.unmount(); }
});

test("a project never saved, saved twice before the first answers: one Save As, then the chosen file", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("first")));
    const p1 = await m.save();
    await m.run(() => m.s.setCollars(collar("second")));
    const p2 = await m.save();
    const w1 = await answer(m, { filePath: "C:/p/new.geostrix.json" });
    const w2 = await answer(m);
    await p1.done; await p2.done;
    assert.deepEqual([w1.via, w2.via, w2.filePath], ["saveFile", "saveFileTo", "C:/p/new.geostrix.json"]);
    assert.equal(holeIn(fake.disk.get("C:/p/new.geostrix.json")), "second"); assert.equal(m.s.activeTabDirty, false);
  } finally { await m.unmount(); }
});
