// TASKS.csv #5385 (Codex audit 2, A2-005) — deleting the recovery copy after a save: the answer was not looked at, and the one later tick
// forgot there was a copy whether it went or not. A save's work was then offered again at the next start.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar } from "./helpers/saveHarness.mjs";

const savedWithACopy = async (m, failClears) => {
  await m.run(() => m.s.setCollars(collar("A")));
  await m.tick();
  assert.ok(fake.autosave, "there is a recovery copy");
  fake.failClears = failClears;
  const p = await m.save();
  await answer(m, { filePath: "C:/p/one.geostrix.json" });
  assert.equal((await p.done).ok, true);
};

test("a delete that fails is tried again at later ticks until the copy is gone, then no more", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await savedWithACopy(m, 3);
    assert.ok(fake.autosave, "the delete after the save failed");
    await m.tick(); await m.tick();
    assert.ok(fake.autosave, "still locked");
    await m.tick();
    assert.equal(fake.autosave, null, "gone at the first tick that could delete it");
    const clears = fake.clears;
    await m.tick(); await m.tick();
    assert.equal(fake.clears, clears, "nothing left to delete");
  } finally { await m.unmount(); }
});

test("an edit while the delete still fails is written to the copy as usual", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await savedWithACopy(m, 2);
    await m.tick();
    await m.run(() => m.s.setCollars(collar("B")));
    await m.tick();
    assert.equal(JSON.parse(fake.autosave).collars[0].hole_id, "B");
  } finally { await m.unmount(); }
});
